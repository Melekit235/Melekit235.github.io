# Windows Server / Active Directory

Практический хаб для собеседования и реальной админки: AD DS, DNS, пользователи/группы, GPO, Kerberos, FSMO, репликация, backup/restore и диагностика.

## Как учить

1. Сначала понять доменную модель: лес/домен/OU, DC, DNS и SRV-записи.
2. Потом отработать идентификацию и доступ: пользователи, группы, AGDLP, GPO, Kerberos/NTLM.
3. Затем — эксплуатация: FSMO, репликация, Sites and Services, бэкапы и восстановление.
4. В конце пройти Q&A и проговорить ответы с командами и типовыми ошибками.

## Карта раздела

| Глава | Что внутри |
|---|---|
| [01. AD DS, домены, DNS](./chapters/01-ad-basics.md) | AD DS, лес/дерево/домен, DC, DNS/SRV, OU, схема, Global Catalog, join и базовые проверки |
| [02. GPO, пользователи, аутентификация](./chapters/02-gpo-auth.md) | GPO и порядок применения, AGDLP, локальные/доменные группы, Kerberos/NTLM/LDAP, типовые политики |
| [03. FSMO, репликация, backup](./chapters/03-fsmo-replication.md) | FSMO роли, seizure/transfer, репликация и сайты, SYSVOL/DFSR, backup/restore, dcdiag/repadmin |
| [04. Interview Q&A](./chapters/04-interview.md) | 30+ вопросов и ответов с командами, ловушками и короткими формулировками |

## Быстрая шпаргалка

```powershell
# Установка роли AD DS + управление
Install-WindowsFeature AD-Domain-Services -IncludeManagementTools

# Повышение первого DC в новом лесу
Install-ADDSForest `
  -DomainName "corp.example.com" `
  -DomainNetbiosName "CORP" `
  -InstallDns `
  -SafeModeAdministratorPassword (Read-Host -AsSecureString "DSRM password") `
  -Force

# Базовая проверка домена и DC
Get-ADDomain
Get-ADForest
Get-ADDomainController -Filter *
Resolve-DnsName -Type SRV _ldap._tcp.dc._msdcs.corp.example.com

# Пользователи/группы
New-ADOrganizationalUnit -Name "Servers" -Path "DC=corp,DC=example,DC=com"
New-ADUser -Name "Ivan Petrov" -SamAccountName ipetrov -Enabled $true `
  -Path "OU=Users,OU=HQ,DC=corp,DC=example,DC=com" `
  -AccountPassword (Read-Host -AsSecureString "Pass")
Add-ADGroupMember -Identity "GG-App-Admins" -Members ipetrov

# GPO
Get-GPO -All | Select DisplayName, GpoStatus
gpupdate /force
gpresult /r

# Репликация и здоровье
dcdiag /v
repadmin /replsummary
repadmin /showrepl * /csv | ConvertFrom-Csv | Out-GridView
```

## Частые проблемы (первым делом проверить)

| Симптом | Что проверить |
|---|---|
| Клиент не входит в домен | DNS клиента указывает на DC? `Resolve-DnsName` SRV, время (Kerberos), порт 53/88/389/445 |
| `The trust relationship failed` | Secure channel: `Test-ComputerSecureChannel -Verbose`, при необходимости `Reset-ComputerMachinePassword` |
| GPO не применяется | `gpresult /h report.html`, scope/link/enforced, security filtering, WMI filter, loopback |
| Репликация не идёт | `dcdiag`, `repadmin /replsummary`, DNS, связность RPC 135 + dynamic, время, USN rollback |
| SYSVOL не совпадает | DFSR состояние: `dfsrdiag replicationstate`, журналы DFS Replication, backlog |
| Account lockout | Источник: Event 4740 на PDC, `Get-ADUser -Properties LockedOut,BadPwdCount`, сохранённые пароли/службы |

## Мини-чеклист перед собесом

- [ ] Могу объяснить разницу лес/дерево/домен/OU и зачем OU.
- [ ] Понимаю, почему AD почти всегда "ломается через DNS".
- [ ] Знаю порядок применения GPO и разницу Enforced vs Block Inheritance.
- [ ] Могу рассказать про Kerberos TGT/TGS и когда виден NTLM.
- [ ] Знаю 5 FSMO ролей и что ломается при их недоступности.
- [ ] Умею назвать команды диагностики: `dcdiag`, `repadmin`, `gpresult`, `nltest`.
