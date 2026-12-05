# 01. AD DS, домены, DNS

## Зачем это на собеседовании

Active Directory — это не "папка с пользователями", а распределённая система идентификации и политики для Windows-домена. На практике 80% проблем упираются в DNS, время и корректность доменной топологии.

---

## 1. Базовые понятия

| Термин | Что это | Пример/замечание |
|---|---|---|
| **AD DS** | Роль Windows Server, предоставляющая каталог (LDAP), аутентификацию (Kerberos/NTLM), авторизацию и GPO | Устанавливается через `Install-WindowsFeature AD-Domain-Services` |
| **Домен** | Логическая граница безопасности и репликации объектов (users, computers, groups) | `corp.example.com` |
| **Дерево (tree)** | Один или несколько доменов с непрерывным DNS-namespace и общим корнем | `corp.example.com`, `dev.corp.example.com` |
| **Лес (forest)** | Граница безопасности верхнего уровня; общие схема, конфигурация, Global Catalog | Trust между лесами — отдельная история |
| **DC (Domain Controller)** | Сервер с AD DS, хранит копию базы `NTDS.dit`, обслуживает логон/LDAP/Kerberos/DNS | Минимум 2 DC на домен |
| **OU (Organizational Unit)** | Контейнер для делегирования администрирования и линковки GPO | НЕ security boundary (граница — домен/лес) |
| **Объект** | Запись в каталоге: user, computer, group, OU, printer, GPO и т.д. | Имеет `objectGUID`, `SID` (для security principals) |
| **Схема (schema)** | Описание классов/атрибутов объектов; общая на весь лес | Расширения необратимы практически |
| **Global Catalog (GC)** | Частичная реплика всех объектов леса (подмножество атрибутов), порт 3268/3269 | Нужен для forest-wide поиска и UPN logon в некоторых сценариях |

### Домен vs Workgroup

| Критерий | Workgroup | Domain |
|---|---|---|
| Учётные записи | Локальные на каждом ПК | Централизованные в AD |
| Аутентификация | Локальная SAM | Kerberos/NTLM через DC |
| Политики | Local GPO вручную | Централизованные GPO |
| Масштаб | Несколько машин | Десятки/тысячи |
| SSO | Нет | Да (в пределах домена/леса) |

---

## 2. DNS — фундамент AD

AD критически зависит от DNS. DC регистрирует SRV-записи, по которым клиенты находят службы.

### Что должно быть

- Клиенты и сами DC используют DNS DC (не публичный DNS напрямую).
- Зона домена: `corp.example.com`.
- SRV-записи: `_ldap._tcp.dc._msdcs.<domain>`, `_kerberos._tcp.<domain>` и др.
- Для интернета — forwarders/conditional forwarders на DC.

### Проверка DNS

```powershell
# SRV-записи DC
Resolve-DnsName -Type SRV _ldap._tcp.dc._msdcs.corp.example.com
Resolve-DnsName -Type SRV _kerberos._tcp.dc._msdcs.corp.example.com

# A-запись DC
Resolve-DnsName dc01.corp.example.com

# Проверка с клиента (должен указывать на DC)
Get-DnsClientServerAddress -AddressFamily IPv4
nslookup -type=SRV _ldap._tcp.dc._msdcs.corp.example.com

# Перерегистрация записей DC
ipconfig /registerdns
Restart-Service Netlogon   # перерегистрирует SRV
```

### Типовые DNS-ошибки

| Симптом | Причина | Что делать |
|---|---|---|
| `SRV record not found` | Клиент смотрит на 8.8.8.8 / зона не создана | Указать DNS DC, проверить зону `_msdcs` |
| Join domain падает | Нет резолва DC | `nslookup dc01.corp.example.com`, проверить firewall/порт 53 |
| Логон долгий | Клиент находит "чужой" DC через DNS | Sites/Subnets, правильные SRV/weights |
| Дубликат A-записи DC | Старый DC не очищен | Удалить stale записи, scavenging |

---

## 3. Установка и повышение DC

### Подготовка

```powershell
# Имя, IP, DNS на себя (для первого DC) или на существующий DC
Rename-Computer -NewName "DC01" -Restart
New-NetIPAddress -InterfaceAlias "Ethernet" -IPAddress 192.168.10.10 -PrefixLength 24 -DefaultGateway 192.168.10.1
Set-DnsClientServerAddress -InterfaceAlias "Ethernet" -ServerAddresses 192.168.10.10

# Проверка времени (важно для Kerberos, skew по умолчанию 5 минут)
w32tm /query /status
```

### Новый лес

```powershell
Install-WindowsFeature AD-Domain-Services -IncludeManagementTools

Install-ADDSForest `
  -DomainName "corp.example.com" `
  -DomainNetbiosName "CORP" `
  -DomainMode "WinThreshold" `        # 2016+ functional level
  -ForestMode "WinThreshold" `
  -InstallDns:$true `
  -SafeModeAdministratorPassword (Read-Host -AsSecureString "DSRM") `
  -Force
# Сервер перезагрузится автоматически
```

### Дополнительный DC в существующий домен

```powershell
Set-DnsClientServerAddress -InterfaceAlias "Ethernet" -ServerAddresses 192.168.10.10  # на существующий DC

Install-WindowsFeature AD-Domain-Services -IncludeManagementTools
Install-ADDSDomainController `
  -DomainName "corp.example.com" `
  -InstallDns:$true `
  -Credential (Get-Credential CORP\Administrator) `
  -SafeModeAdministratorPassword (Read-Host -AsSecureString "DSRM") `
  -Force
```

### Проверка после повышения

```powershell
Get-ADDomain | Select DNSRoot, DomainMode, PDCEmulator
Get-ADForest | Select ForestMode, SchemaMaster, DomainNamingMaster
Get-ADDomainController -Filter * | Select Name, IPv4Address, IsGlobalCatalog, Site
Get-Service ADWS,KDC,Netlogon,DNS | Select Name, Status
dcdiag /v
```

---

## 4. OU, контейнеры, делегирование

### OU vs Container

- **OU** — можно линковать GPO, можно делегировать права; создаём осознанно.
- **Container** (`CN=Users`, `CN=Computers`) — системные, GPO не линкуются. Не складировать туда рабочие объекты.

### Типовая структура OU

```text
DC=corp,DC=example,DC=com
└── OU=HQ
    ├── OU=Users
    │   ├── OU=Admins
    │   └── OU=Employees
    ├── OU=Computers
    │   ├── OU=Workstations
    │   └── OU=Servers
    └── OU=Groups
```

```powershell
New-ADOrganizationalUnit -Name "HQ" -Path "DC=corp,DC=example,DC=com"
New-ADOrganizationalUnit -Name "Users" -Path "OU=HQ,DC=corp,DC=example,DC=com"
New-ADOrganizationalUnit -Name "Admins" -Path "OU=Users,OU=HQ,DC=corp,DC=example,DC=com"
New-ADOrganizationalUnit -Name "Workstations" -Path "OU=Computers,OU=HQ,DC=corp,DC=example,DC=com"

# Защита от случайного удаления
Get-ADOrganizationalUnit -Filter * | Set-ADObject -ProtectedFromAccidentalDeletion $true
```

### Делегирование (пример)

Через GUI: `Active Directory Users and Computers` → OU → Delegate Control.
Через PowerShell — через `dsacls` или модуль AD (сложнее, но воспроизводимо). На собесе достаточно объяснить: выдаём минимальные права на OU (например, reset password) группе helpdesk, а не делаем их Domain Admins.

---

## 5. Схема и Global Catalog

### Схема

- Единая на лес.
- Изменения реплицируются на все DC леса.
- Пример расширения: установка Exchange добавляет классы/атрибуты.
- Проверка версии:

```powershell
Get-ADObject (Get-ADRootDSE).schemaNamingContext -Property objectVersion
# 88 = Windows Server 2019/2022 (пример; зависит от подготовки схемы)
```

### Global Catalog

- Хранит полный набор атрибутов для объектов своего домена и частичный — для остальных доменов леса.
- По умолчанию первый DC в лесу — GC.
- Нужен для: поиска по лесу, UPN logon (когда нет DC домена пользователя под рукой), Universal group membership (в multi-domain лесу).

```powershell
# Какие DC являются GC
Get-ADDomainController -Filter * | Select Name, IsGlobalCatalog

# Включить GC на DC
Set-ADObject -Identity (Get-ADDomainController DC02).NTDSSettingsObjectDN -Replace @{options=1}
```

---

## 6. Join в домен и secure channel

```powershell
# На клиенте (DNS = DC)
Add-Computer -DomainName "corp.example.com" -Credential CORP\Administrator -Restart

# Проверка secure channel
Test-ComputerSecureChannel -Verbose
# Починка
Test-ComputerSecureChannel -Repair -Credential CORP\Administrator
# Или
Reset-ComputerMachinePassword -Server DC01 -Credential CORP\Administrator
```

### `The trust relationship between this workstation and the primary domain failed`

Причина: пароль machine account на клиенте и в AD разъехался (восстановили снапшот VM, переимпорт, долго offline и т.п.).

Решение:
1. `Test-ComputerSecureChannel -Repair` (если есть локальный admin и связь с DC).
2. `Reset-ComputerMachinePassword`.
3. Хуже — rejoin (теряются local profile привязки по SID в некоторых сценариях, SPN аккуратно).
4. Не удаляйте объект компьютера без понимания последствий (BitLocker recovery info, членства, SPN).

---

## 7. Полезные команды

```powershell
# Информация о домене/лесе
Get-ADDomain
Get-ADForest
(Get-ADRootDSE).defaultNamingContext

# Поиск DC и роли
nltest /dclist:corp.example.com
nltest /dsgetdc:corp.example.com
Get-ADDomainController -Filter * | Format-Table Name,Site,OperatingSystem,IsGlobalCatalog

# Объекты
Get-ADUser -Filter 'Name -like "*Ivan*"' -Properties LockedOut,LastLogonDate,PasswordLastSet
Get-ADComputer -Filter * -SearchBase "OU=Servers,OU=HQ,DC=corp,DC=example,DC=com"
Get-ADGroupMember "Domain Admins"

# Время (Kerberos критичен к рассинхрону > 5 мин)
w32tm /query /status
w32tm /query /source
```

### Частые ошибки новичка

- DNS клиента указывает на роутер/8.8.8.8 вместо DC.
- Один DC в проде (нет отказоустойчивости, риск потери домена).
- Все объекты в `CN=Users`/`CN=Computers` — нет GPO/делегирования.
- Плоская OU-структура без модели (по отделам/типам/гео) — боль при масштабировании.
- Расширение схемы "просто попробовать" в прод-лесу.
- Игнорирование времени (NTP) — потом загадочные ошибки Kerberos.
