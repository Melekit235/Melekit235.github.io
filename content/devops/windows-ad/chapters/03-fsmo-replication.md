# 03. FSMO, репликация, backup/restore

## 1. FSMO роли (Flexible Single Master Operations)

В AD большинство данных реплицируется multi-master, но есть 5 операций, где нужен единственный владелец.

### 5 ролей

| Роль | Область | Где одна | За что отвечает | Если недоступна |
|---|---|---|---|---|
| **Schema Master** | Forest | 1 на лес | Изменения схемы | Нельзя расширить схему (в обычной жизни почти незаметно) |
| **Domain Naming Master** | Forest | 1 на лес | Добавление/удаление доменов в лесу, partition management | Нельзя добавить/удалить домен |
| **RID Master** | Domain | 1 на домен | Выдаёт пулы RID DC; SID = domain SID + RID | Нельзя создавать security principals, когда пул закончился |
| **PDC Emulator** | Domain | 1 на домен | Источник времени домена; lockout/пароли обрабатываются приоритетно; совместимость; GPO edit по умолчанию | Lockout/смена пароля ведут себя странно; drift времени; проблемы legacy |
| **Infrastructure Master** | Domain | 1 на домен | Обновляет cross-domain ссылки объектов (phantoms) | Некорректные имена в cross-domain группах (актуально в multi-domain; в single-domain почти не видно) |

### Где смотреть / переносить

```powershell
# Текущие владельцы
netdom query fsmo

Get-ADForest | Select SchemaMaster, DomainNamingMaster
Get-ADDomain | Select RIDMaster, PDCEmulator, InfrastructureMaster

# Перенос (transfer) — когда исходный DC жив и доступен
Move-ADDirectoryServerOperationMasterRole -Identity "DC02" `
  -OperationMasterRole SchemaMaster,DomainNamingMaster,PDCEmulator,RIDMaster,InfrastructureMaster

# Или по отдельности
Move-ADDirectoryServerOperationMasterRole -Identity "DC02" -OperationMasterRole PDCEmulator
```

### Transfer vs Seize

| Действие | Когда | Риск |
|---|---|---|
| **Transfer** | Старый владелец жив, репликация здорова | Безопасно |
| **Seize** | Старый владелец умер навсегда | Старый DC **нельзя** возвращать в сеть; risk дублей/коррупции ролей |

```powershell
# Seize (ТОЛЬКО если старый DC не вернётся)
Move-ADDirectoryServerOperationMasterRole -Identity "DC02" -OperationMasterRole PDCEmulator -Force
```

После seize "мертвый" DC надо корректно удалить из AD (metadata cleanup), а не просто забыть.

### Практики размещения

- В малом домене все 5 ролей могут быть на одном DC, но нужен второй DC.
- PDC Emulator — на надёжном DC, синхронизировать его время с внешним NTP.
- Infrastructure Master — не на GC в multi-domain лесу (классическое правило; в современном лесу с GC на всех DC неактуально, но вопрос любят).
- Документировать владельцев ролей.

---

## 2. Репликация AD

### Что реплицируется

- **Domain partition** — пользователи/группы/компьютеры домена.
- **Configuration partition** — топология, сайты, сервисы (лес).
- **Schema partition** — схема (лес).
- **Application partitions** — например DNS zones (`ForestDnsZones`, `DomainDnsZones`).
- **SYSVOL** — скрипты/GPO templates (репликация через DFSR, ранее FRS).

### Внутрисайтовая и межсайтовая репликация

| Тип | Когда | Характер |
|---|---|---|
| Intra-site | DC в одном AD site | Быстро, notification-based (почти сразу, до секунд/минут) |
| Inter-site | Между сайтами | По расписанию (по умолчанию 180 мин, можно уменьшить), сжатие, можно через bridgehead |

### Sites and Services

Сайты отражают физическую/сетевую топологию (филиалы, DC).

```powershell
# Модули/оснастки
# GUI: Active Directory Sites and Services (dssite.msc)

# PowerShell
Get-ADReplicationSite -Filter *
Get-ADReplicationSubnet -Filter *
Get-ADReplicationSiteLink -Filter *

# Создать сайт/подсеть/линк (пример)
New-ADReplicationSite -Name "Branch-SPB"
New-ADReplicationSubnet -Name "10.20.0.0/24" -Site "Branch-SPB"
New-ADReplicationSiteLink -Name "HQ-SPB" -SitesIncluded "Default-First-Site-Name","Branch-SPB" -Cost 100 -ReplicationFrequencyInMinutes 15
```

### Зачем сайты

- Клиент находит ближайший DC (по subnet-to-site mapping).
- Контроль трафика репликации между филиалами.
- Корректный DFS/SYSVOL/логон.

### Проверка репликации

```powershell
# Сводка (самое полезное)
repadmin /replsummary

# Детально по партнёрам
repadmin /showrepl
repadmin /showrepl * /csv | ConvertFrom-Csv | Select "Source DSA","Naming Context","Destination DSA","Number of Failures","Last Failure Time","Last Success Time"

# Очередь
repadmin /queue

# Принудительная репликация
repadmin /syncall /AdeP
# /A all partitions, /d cross site, /e enterprise, /P push

# Проверка конкретного партнёра
repadmin /showrepl DC01 DC02
```

### Диагностика

```powershell
# Базовое здоровье DC
dcdiag /v
dcdiag /q                    # только ошибки
dcdiag /test:dns
dcdiag /test:replications
dcdiag /test:advertising
dcdiag /test:netlogons
dcdiag /test:services

# С конкретного DC
dcdiag /s:DC01 /v

# DFSR (SYSVOL)
dfsrdiag replicationstate
dfsrdiag backlog /rgname:"Domain System Volume" /rfname:"SYSVOL Share" /smem:DC01 /rmem:DC02

# События
Get-WinEvent -LogName "Directory Service" -MaxEvents 50
Get-WinEvent -LogName "DFS Replication" -MaxEvents 50
```

### Типовые проблемы репликации

| Симптом | Причина | Диагностика/фикс |
|---|---|---|
| Ошибки 1722 RPC | Сетевой/файрвол/DNS | Порты 135 + RPC dynamic, DNS, `Test-NetConnection` |
| Ошибки 8524 DNS lookup | DC не резолвит партнёра | Проверить DNS-записи DC, `dcdiag /test:dns` |
| Lingering objects | DC был offline дольше tombstone lifetime | `repadmin /removelingeringobjects` (осторожно) |
| USN rollback | Восстановили DC из снапшота/клона неправильно | Не "лечить" вручную; выводить DC, metadata cleanup, вводить заново |
| SYSVOL не реплицируется | DFSR backlog/journal wrap | `dfsrdiag`, события 2212/4012, authoritative/non-authoritative restore |
| Большая задержка между сайтами | Расписание site link | Проверить `ReplicationFrequencyInMinutes`, notification on link |

**Важно про снапшоты DC:** только поддерживаемые snapshot/restore с VM-GenerationID awareness (современный Hyper-V/VMware). Никогда не откатывать DC "как обычную VM" старым образом — риск USN rollback.

---

## 3. Backup и Restore AD

### Что бэкапить

System State DC: AD database (`NTDS.dit`), SYSVOL, registry, system files, COM+ и др. Для виртуалки — бэкап уровня DC-aware/ application-consistent.

### Windows Server Backup

```powershell
# Установка
Install-WindowsFeature Windows-Server-Backup

# Разовый бэкап System State на диск
wbadmin start systemstatebackup -backuptarget:E: -quiet

# Проверка версий бэкапа
wbadmin get versions
```

### Восстановление

#### Non-authoritative restore (обычный случай)

DC восстановлен и потом подтягивает актуальные данные репликацией с других DC.

Сценарий: сломался один DC, но в домене есть другие здоровые DC. Проще поднять новый DC, но restore тоже возможен.

#### Authoritative restore

Когда нужно "принудительно" вернуть удалённый объект/OU так, чтобы его восстановление победило репликацию.

Делается через DSRM + `ntdsutil` после non-authoritative restore.

Пример (концептуально):

```text
1. Загрузиться в DSRM (Directory Services Restore Mode).
2. Восстановить System State (wbadmin).
3. ntdsutil -> authoritative restore -> restore subtree "OU=Users,OU=HQ,DC=corp,DC=example,DC=com"
4. Перезагрузка; объект реплицируется как authoritative.
```

Команда в `ntdsutil` (пример):

```text
ntdsutil
activate instance ntds
authoritative restore
restore subtree "OU=Users,OU=HQ,DC=corp,DC=example,DC=com"
quit
quit
```

### DSRM

- Локальный пароль администратора режима восстановления.
- Задаётся при promotion DC.
- Сброс:

```powershell
ntdsutil "set dsrm password" "reset password on server null" quit quit
# или задать пароль, синхронизированный с доменным аккаунтом (осторожно)
```

### Recycle Bin

Включить до беды (однократно на лес):

```powershell
Enable-ADOptionalFeature 'Recycle Bin Feature' `
  -Scope ForestOrConfigurationSet `
  -Target (Get-ADForest).Name

# Восстановление удалённого объекта
Get-ADObject -Filter 'isDeleted -eq $true -and Name -like "*Ivan*"' -IncludeDeletedObjects
Get-ADObject -Filter 'SamAccountName -eq "ipetrov"' -IncludeDeletedObjects |
  Restore-ADObject
```

Recycle Bin спасает от случайного удаления объектов (проще, чем authoritative restore). Но не заменяет полноценный backup.

### Сценарии на собесе

| Сценарий | Правильный ответ |
|---|---|
| Один DC сломался, есть второй | Поднять новый DC / restore non-authoritative; не делать seizure ролей без нужды |
| Случайно удалили OU | AD Recycle Bin (если включён) или authoritative restore |
| Умер единственный DC | Restore из backup, проверить FSMO/DNS/время; это инцидент уровня DR |
| "Откатил DC снапшотом" | Плохо. Риск USN rollback. Правильный путь — system state / DC-aware backup |

---

## 4. Metadata cleanup (удаление мёртвого DC)

Когда DC физически уничтожен, его объект надо убрать аккуратно.

```powershell
# Современный способ: просто удалить объект DC в ADUC/ADAC, если это DC (Windows Server 2008+)
# Или через ntdsutil для старых сценариев

# Проверка stale DC
Get-ADDomainController -Filter * | Select Name, HostName

# ntdsutil metadata cleanup (интерактивно)
# ntdsutil -> metadata cleanup -> select operation target -> list servers -> remove selected server
```

Также проверить и почистить:
- DNS-записи (A, SRV, CNAME в `_msdcs`).
- Объект сервера в Sites and Services.
- FSMO роли (если умерший был владельцем — seize на живом).

---

## 5. Мини-Runbook: "домен нездоров"

```powershell
# 1. Кто я и какой DC рядом
whoami /all
echo $env:LOGONSERVER
nltest /dsgetdc:corp.example.com

# 2. Базовое здоровье
dcdiag /q
dcdiag /test:dns /v

# 3. Репликация
repadmin /replsummary
repadmin /showrepl * /errorsonly

# 4. DNS/SRV
Resolve-DnsName -Type SRV _ldap._tcp.dc._msdcs.corp.example.com
Resolve-DnsName -Type SRV _kerberos._tcp.dc._msdcs.corp.example.com

# 5. SYSVOL/DFSR
dfsrdiag replicationstate

# 6. Время
w32tm /query /status
w32tm /query /source

# 7. Сервисы
Get-Service ADWS,DNS,KDC,Netlogon,DFSR,W32Time | Select Name,Status,StartType

# 8. События
Get-WinEvent -LogName "Directory Service" -MaxEvents 30 | Format-List TimeCreated,Id,LevelDisplayName,Message
```

Если на собесе просят "с чего начать" — этот порядок показывает системность: identity/DNS → health → replication → SYSVOL → time → services → logs.
