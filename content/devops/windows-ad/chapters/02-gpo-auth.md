# 02. GPO, пользователи/группы, аутентификация

## 1. Пользователи, группы, компьютеры

### Типы объектов

| Объект | Для чего | Важные атрибуты |
|---|---|---|
| User | Человек или сервисная учётка | `sAMAccountName`, `UPN`, `SID`, `memberOf`, lockout/pwd flags |
| Computer | Машина в домене; тоже имеет пароль и secure channel | `dNSHostName`, `operatingSystem` |
| Group | Группировка для прав и доступа | scope, type, members |

### Создание/управление (PowerShell)

```powershell
# OU для порядка
New-ADOrganizationalUnit -Name "Users" -Path "OU=HQ,DC=corp,DC=example,DC=com"

# Пользователь
$pwd = Read-Host -AsSecureString "Password"
New-ADUser -Name "Ivan Petrov" `
  -GivenName Ivan -Surname Petrov `
  -SamAccountName ipetrov `
  -UserPrincipalName ipetrov@corp.example.com `
  -Path "OU=Users,OU=HQ,DC=corp,DC=example,DC=com" `
  -AccountPassword $pwd `
  -Enabled $true `
  -ChangePasswordAtLogon $true

# Изменение/разблокировка
Set-ADUser ipetrov -Department "IT" -Title "DevOps Engineer"
Unlock-ADAccount -Identity ipetrov
Set-ADAccountPassword -Identity ipetrov -Reset -NewPassword (Read-Host -AsSecureString "New")

# Поиск заблокированных
Search-ADAccount -LockedOut | Select Name,SamAccountName,LastLogonDate
Get-ADUser ipetrov -Properties LockedOut,BadLogonCount,LastBadPasswordAttempt,PasswordLastSet
```

---

## 2. Группы: scope и type

### Тип

- **Security group** — для прав доступа (ACL) и членства в политиках. Можно использовать и как mail (в Exchange).
- **Distribution group** — только рассылки. Для прав доступа не подходит.

### Scope (область)

| Scope | Кого может содержать | Где можно назначать права | Типовой кейс |
|---|---|---|---|
| **Domain Local (DL)** | Users/computers/global/universal из любого домена леса; DL того же домена | Только в своём домене | Права на ресурс: `DL-FileShare-Read` |
| **Global (GG)** | Users/computers/GG своего домена | В любом домене | Роли: `GG-IT-Admins` |
| **Universal (UG)** | Объекты из любого домена леса | В любом домене леса | Multi-domain лес; членство реплицируется в GC |

### AGDLP (best practice)

**A**ccounts → **G**lobal → **D**omain **L**ocal → **P**ermissions

```text
ipetrov (user)
  -> GG-App-Admins (global, роль)
      -> DL-App-Server-RDP (domain local, право на ресурс)
          -> ACL на сервере: Allow RDP / Modify / Read
```

В single-domain часто упрощают до AGP, но модель AGDLP масштабируется.

```powershell
New-ADGroup -Name "GG-IT-Admins" -GroupScope Global -GroupCategory Security -Path "OU=Groups,OU=HQ,DC=corp,DC=example,DC=com"
New-ADGroup -Name "DL-FS-Finance-Read" -GroupScope DomainLocal -GroupCategory Security -Path "OU=Groups,OU=HQ,DC=corp,DC=example,DC=com"
Add-ADGroupMember -Identity "GG-IT-Admins" -Members ipetrov
Add-ADGroupMember -Identity "DL-FS-Finance-Read" -Members "GG-IT-Admins"
Get-ADGroupMember "GG-IT-Admins" -Recursive
```

### Встроенные группы (осторожно)

`Domain Admins`, `Enterprise Admins`, `Schema Admins`, `Administrators` — минимальный состав, только по необходимости. Для повседневки — отдельные admin-аккаунты.

---

## 3. GPO (Group Policy Object)

### Что такое GPO

GPO — набор настроек Computer Configuration и User Configuration, который применяется к компьютерам/пользователям в Site/Domain/OU.

### Где живёт GPO

- **GPC (Group Policy Container)** — в AD.
- **GPT (Group Policy Template)** — в `\\<domain>\SYSVOL\<domain>\Policies\{GUID}`.

### Порядок применения (LSDOU)

1. **L**ocal
2. **S**ite
3. **D**omain
4. **OU** (от верхнего к нижнему; ближе к объекту — позже, значит переопределяет)

При конфликте побеждает последний применённый (если не Enforced/Block).

### Важные исключения

| Механизм | Эффект |
|---|---|
| **Enforced** (No Override) | Настройки этой GPO выигрывают даже ниже по OU; Enforced выше доминирует |
| **Block Inheritance** | OU не наследует GPO сверху (но Enforced всё равно пробивает) |
| **Security Filtering** | GPO применяется только тем, у кого есть Read + Apply Group Policy (по умолчанию Authenticated Users) |
| **WMI Filter** | Условие по WMI (например, только Windows 11 / только ноутбуки) |
| **Loopback (Merge/Replace)** | User-настройки из GPO компьютера применяются к пользователю, который логинится на этот ПК (RDS/киоски) |
| **Disabled (User/Computer part)** | Можно отключить неиспользуемую часть для скорости |

### Практика

```powershell
# Список GPO
Get-GPO -All | Select DisplayName, GpoStatus, CreationTime, ModificationTime

# Создать и слинковать
New-GPO -Name "SEC-Workstation-Baseline" | New-GPLink -Target "OU=Workstations,OU=HQ,DC=corp,DC=example,DC=com" -LinkEnabled Yes

# Отчёт
Get-GPOReport -Name "SEC-Workstation-Baseline" -ReportType Html -Path C:\temp\gpo.html

# Принудительное обновление
gpupdate /force

# Результирующие политики
gpresult /r
gpresult /h C:\temp\gpresult.html /f
gpresult /scope computer /r
```

### Типовые политики (собес/практика)

| Задача | Настройка (пример) |
|---|---|
| Парольная политика | Default Domain Policy: длина, сложность, возраст, lockout (или Fine-Grained Password Policy) |
| Ограничить локальных админов | Restricted Groups / GPP Local Users & Groups / LAPS |
| Запрет USB (частично) | Administrative Templates → Removable Storage Access |
| Firewall | Windows Defender Firewall with Advanced Security (Computer Config) |
| Маппинг дисков/принтеров | GPP Preferences (Drive Maps/Printers), Item-level targeting |
| Аудит логонов | Advanced Audit Policy Configuration |
| Запрет PowerShell v2 | Turn off PowerShell 2.0 Engine |
| RDP доступ | Allow log on through Remote Desktop Services + firewall rule |

### Fine-Grained Password Policy (PSO)

Когда нужно разные пароли для админов и обычных пользователей (Default Domain Policy — одна на домен).

```powershell
New-ADFineGrainedPasswordPolicy -Name "PSO-Admins" `
  -Precedence 10 `
  -MinPasswordLength 16 `
  -PasswordHistoryCount 24 `
  -MaxPasswordAge "30.00:00:00" `
  -MinPasswordAge "1.00:00:00" `
  -LockoutThreshold 5 `
  -LockoutDuration "00:30:00" `
  -LockoutObservationWindow "00:30:00" `
  -ComplexityEnabled $true

Add-ADFineGrainedPasswordPolicySubject -Identity "PSO-Admins" -Subjects "GG-IT-Admins"
Get-ADFineGrainedPasswordPolicy -Filter * 
Get-ADUserResultantPasswordPolicy -Identity ipetrov
```

### Типовые ошибки GPO

| Проблема | Причина | Проверка |
|---|---|---|
| GPO не применяется | Нет линка / link disabled | `Get-GPInheritance -Target <OU DN>` |
| GPO не применяется к пользователю | Security filtering не включает его | `gpresult /r`, delegation в GPMC |
| Computer-настройка не сработала | Применяется при загрузке/фоне, не мгновенно | `gpupdate /force`, reboot |
| Удивительное поведение на RDS | Loopback | Проверить Computer Policies → System/Group Policy → Loopback |
| Конфликт настроек | Несколько GPO | `gpresult /h`, посмотреть Winning GPO |
| Нет доступа к SYSVOL | DFSR/DNS/права | `\\domain\SYSVOL`, Event log DFSR |

---

## 4. Аутентификация: Kerberos / NTLM / LDAP

### Kerberos (основной)

Работает на билетах, избегает передачи пароля по сети при каждом запросе.

Упрощённый поток:
1. Пользователь логинится → AS-REQ к KDC (DC).
2. KDC выдаёт **TGT** (Ticket Granting Ticket), зашифрованный ключом KRBTGT.
3. При доступе к сервису клиент предъявляет TGT → получает **TGS** (service ticket).
4. Клиент предъявляет TGS сервису (SPN).

```text
Client <-> KDC (AS) : TGT
Client <-> KDC (TGS): Service Ticket (for SPN)
Client <-> Service  : AP-REQ (ticket)
```

Важные условия:
- Синхронизация времени (по умолчанию допуск 5 минут).
- Корректные DNS/SPN.
- Порты: TCP/UDP 88 (Kerberos), 464 (kpasswd).

Полезные команды:

```powershell
klist                  # текущие билеты
klist purge            # очистить (для диагностики)
klist tgt              # показать TGT
setspn -L srv-app01    # SPN сервисного аккаунта
setspn -Q HTTP/app.corp.example.com  # поиск дубликата SPN
```

### NTLM (legacy/fallback)

- Challenge-response, пароль/хэш участвует иначе, но это слабее Kerberos.
- Используется когда: обращение по IP, нет SPN, старые системы, внешние workgroup-сценарии.
- Риски: NTLM relay, pass-the-hash.

На собесе: "Kerberos по умолчанию; NTLM остаётся как fallback/legacy — по возможности ограничивать и аудитить".

### LDAP / LDAPS

- **LDAP** (389) — каталоговый протокол (запросы к AD). Без TLS данные/бинды могут быть уязвимы.
- **LDAPS** (636) — LDAP over TLS, нужен сертификат на DC.
- **LDAP signing / channel binding** — защита от relay/downgrade.

```powershell
# Быстрая проверка LDAP
ldp.exe   # GUI
# Или PowerShell
Get-ADUser -Identity ipetrov  # под капотом ADWS/LDAP

# Проверка портов
Test-NetConnection dc01.corp.example.com -Port 389
Test-NetConnection dc01.corp.example.com -Port 636
Test-NetConnection dc01.corp.example.com -Port 88
```

### Порты (минимум помнить)

| Порт | Протокол | Для чего |
|---|---|---|
| 53 | TCP/UDP | DNS |
| 88 | TCP/UDP | Kerberos |
| 135 | TCP | RPC Endpoint Mapper |
| 389 | TCP/UDP | LDAP |
| 445 | TCP | SMB (SYSVOL, GPO) |
| 464 | TCP/UDP | Kerberos password change |
| 636 | TCP | LDAPS |
| 3268/3269 | TCP | Global Catalog / GC over SSL |
| 49152-65535 | TCP | RPC dynamic range (можно сузить) |

### Типовые ошибки аутентификации

| Симптом | Причина | Что делать |
|---|---|---|
| Kerberos fails, NTLM works | SPN дубликат/отсутствует, время, DNS | `setspn -Q/X`, `w32tm`, проверить имя сервиса |
| `Clock skew too great` | Разъехалось время > 5 мин | NTP на DC/PDC, `w32tm /resync` |
| Lockout пользователя | Старая сессия/маппинг/мобильник/служба | Event 4740 на DC (PDC), найти источник |
| LDAP bind fails после hardening | Нет LDAPS/signing mismatch | Проверить сертификат DC, политики LDAP signing |
| Доступ по IP работает странно | Kerberos не используется (нет SPN для IP) | Использовать FQDN, настроить SPN |
| Дублирующий SPN | Один SPN на двух аккаунтах | `setspn -X`, оставить на правильном service account |
