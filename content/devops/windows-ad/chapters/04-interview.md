# 04. Interview Q&A — Windows Server / Active Directory

Короткие ответы для собеседования. После каждого ответа полезно уметь назвать команду или пример.

---

### База AD

**1. Что такое Active Directory и AD DS?**  
AD — каталоговая служба Microsoft. AD DS (Domain Services) — роль Windows Server, которая хранит объекты (users/computers/groups), даёт LDAP-каталог, аутентификацию (Kerberos/NTLM), авторизацию и применение GPO.

**2. Чем домен отличается от рабочей группы?**  
Workgroup — локальные учётки на каждой машине, нет централизованных политик. Domain — централизованная БД в AD, SSO, GPO, централизованное управление доступом.

**3. Что такое лес, дерево, домен?**  
Домен — граница администрирования/репликации объектов. Дерево — домены с общим DNS-namespace. Лес — набор деревьев/доменов с общей схемой, конфигурацией и доверием; верхняя граница безопасности.

**4. Что такое OU и зачем она?**  
Organizational Unit — контейнер внутри домена для организации объектов, делегирования прав и линковки GPO. Это не security boundary (в отличие от домена).

**5. Чем OU отличается от контейнера CN=Users?**  
На OU можно линковать GPO и удобно делегировать права. CN=Users/Computers — системные контейнеры, GPO на них не линкуются.

**6. Что такое DC?**  
Domain Controller — сервер с AD DS, хранит копию `NTDS.dit`, обрабатывает логон, Kerberos, LDAP, DNS (обычно), репликацию.

**7. Почему рекомендуется минимум 2 DC?**  
Отказоустойчивость и сохранность домена. Один DC — single point of failure; потеря = потеря домена/долгий DR.

**8. Что такое Global Catalog?**  
GC хранит полный набор атрибутов объектов своего домена и частичный набор объектов всего леса. Нужен для forest-wide поиска, UPN logon в ряде сценариев, universal group membership в multi-domain.

**9. Что такое схема AD?**  
Определение классов и атрибутов объектов каталога. Общая на весь лес. Изменения чувствительны и фактически необратимы.

**10. Что хранится в `NTDS.dit`?**  
База данных AD: объекты, атрибуты, хэши паролей (защищены). Находится обычно в `C:\Windows\NTDS\`.

---

### DNS и join

**11. Почему AD зависит от DNS?**  
Клиенты находят DC и службы через DNS SRV-записи (`_ldap._tcp.dc._msdcs...`, `_kerberos...`). Без корректного DNS нет join, логона, репликации.

**12. Куда должны смотреть DNS-клиенты в домене?**  
На DNS-серверы DC (или внутренние DNS, которые корректно обслуживают зону AD). Не на публичный 8.8.8.8 как primary.

**13. Как проверить, что домен "виден" по DNS?**  
```powershell
Resolve-DnsName -Type SRV _ldap._tcp.dc._msdcs.corp.example.com
nltest /dsgetdc:corp.example.com
```

**14. Машина не вводится в домен. С чего начать?**  
DNS клиента → разрешение имени DC → доступность портов (53/88/389/445) → время → права учётки для join → логи `Netsetup.log`.

**15. Ошибка "trust relationship failed". Что делать?**  
Сломан secure channel. Проверить: `Test-ComputerSecureChannel -Verbose`. Починить: `Test-ComputerSecureChannel -Repair` или `Reset-ComputerMachinePassword`. Крайний вариант — rejoin.

---

### Пользователи и группы

**16. Чем Security group отличается от Distribution group?**  
Security — для ACL и авторизации. Distribution — только для рассылок.

**17. Разница Global / Domain Local / Universal?**  
Global — роли/членство внутри домена, можно использовать везде. Domain Local — назначение прав на ресурсы в своём домене. Universal — для multi-domain леса, членство реплицируется в GC.

**18. Что такое AGDLP?**  
Accounts → Global group → Domain Local group → Permissions. Пользователя кладём в глобальную роль, роль — в domain local группу, которой выданы права на ресурс.

**19. Почему не давать всем Domain Admins?**  
Нарушение least privilege, высокий blast radius при компрометации, сложно аудитить. Нужны отдельные admin-аккаунты и Just Enough Administration.

**20. Как найти заблокированного пользователя и причину?**  
```powershell
Search-ADAccount -LockedOut
Get-ADUser user -Properties LockedOut,BadLogonCount,LastBadPasswordAttempt
```
Источник lockout — Event ID 4740 на PDC Emulator (Security log).

**21. Что такое Fine-Grained Password Policy?**  
PSO — разные политики паролей/lockout для разных групп/пользователей в одном домене. Настраивается через `New-ADFineGrainedPasswordPolicy`, не через GPO (кроме Default Domain Policy для дефолта).

---

### GPO

**22. Что такое GPO?**  
Group Policy Object — объект с настройками компьютера/пользователя, применяемый к объектам в Site/Domain/OU.

**23. Порядок применения GPO?**  
LSDOU: Local → Site → Domain → OU (сверху вниз). Последний побеждает при конфликте.

**24. Enforced vs Block Inheritance?**  
Enforced — ссылка GPO не переопределяется ниже. Block Inheritance — OU игнорирует наследование сверху, но Enforced всё равно пробивает.

**25. GPO не применяется. Алгоритм?**  
`gpresult /h report.html` → проверить линк/включённость → security filtering (Read+Apply) → WMI filter → OU placement → loopback → доступ к SYSVOL → `gpupdate /force` / reboot.

**26. Что такое loopback processing?**  
Режим, когда user-настройки берутся из GPO, привязанных к компьютеру. Merge — объединяет с user-GPO; Replace — заменяет. Типично для терминальных серверов/киосков.

**27. Где физически лежат GPO?**  
В AD (GPC) и в `\\domain\SYSVOL\domain\Policies\{GUID}` (GPT). Поэтому проблемы SYSVOL/DFSR ломают GPO.

**28. Как ограничить локальных админов на рабочих станциях?**  
GPP Local Users and Groups / Restricted Groups, LAPS/Windows LAPS для локального пароля администратора, отдельные роли, фильтрация по OU.

---

### Аутентификация

**29. Как работает Kerberos в двух словах?**  
Клиент получает TGT у KDC (DC), затем по TGT получает service ticket (TGS) на конкретный SPN и предъявляет его сервису. Пароль по сети не ходит на каждый запрос.

**30. Когда используется NTLM вместо Kerberos?**  
Нет SPN/неверный SPN, обращение по IP, legacy-приложение, workgroup/внешний сценарий, проблемы DNS/времени. NTLM — fallback, но его лучше ограничивать.

**31. Почему важно время в домене?**  
Kerberos чувствителен к clock skew (по умолчанию 5 минут). PDC Emulator — источник времени домена; остальные DC синхронизируются с ним, клиенты — с DC.

**32. Что такое SPN и зачем?**  
Service Principal Name — имя сервиса, привязанное к аккаунту. По нему KDC понимает, для какого сервиса выпустить ticket. Дубликат SPN ломает Kerberos.

```powershell
setspn -L svc-sql
setspn -X   # поиск дублей
```

**33. LDAP vs LDAPS?**  
LDAP — 389, каталоговые запросы. LDAPS — 636, LDAP over TLS. Для безопасности включают signing/channel binding/LDAPS.

---

### FSMO и репликация

**34. Назови 5 FSMO ролей.**  
Forest: Schema Master, Domain Naming Master. Domain: RID Master, PDC Emulator, Infrastructure Master.

**35. Что делает PDC Emulator?**  
Источник времени домена, приоритетная обработка смены пароля/lockout, авторитетный источник GPO edits, совместимость со старыми клиентами.

**36. Transfer vs Seize — в чём разница?**  
Transfer — штатный перенос при живом источнике. Seize — аварийный захват, когда старый владелец мёртв навсегда; после seize его нельзя возвращать в сеть.

**37. Что такое репликация AD и какие разделы реплицируются?**  
Репликация копирует изменения между DC. Разделы: Domain, Configuration, Schema, Application (DNS), плюс SYSVOL через DFSR.

**38. Intra-site vs inter-site репликация?**  
Intra-site — быстрая, почти сразу (notification). Inter-site — по расписанию site link, сжатие, оптимизирована под WAN.

**39. Как проверить здоровье репликации?**  
```powershell
dcdiag /q
repadmin /replsummary
repadmin /showrepl * /errorsonly
dfsrdiag replicationstate
```

**40. Что делать при USN rollback?**  
Не чинить "вручную". Это признак неправильного отката DC из снапшота. Демотировать/вывести проблемный DC, metadata cleanup, развернуть новый DC из чистой установки.

**41. Зачем AD Sites and Services?**  
Привязать подсети к сайтам, чтобы клиенты находили ближайший DC, и управлять межсайтовой репликацией.

---

### Backup / DR

**42. Что нужно бэкапить у DC?**  
System State (NTDS.dit, SYSVOL, registry, boot files). Лучше DC-aware backup.

**43. Non-authoritative vs authoritative restore?**  
Non-authoritative — DC восстановлен и догоняет актуальное состояние репликацией. Authoritative — явно помечаем объект/поддерево как главный, чтобы восстановить удалённое.

**44. Что такое DSRM?**  
Directory Services Restore Mode — режим загрузки для восстановления AD. Есть отдельный пароль DSRM.

**45. Как безопасно восстановить случайно удалённую OU?**  
Если включён AD Recycle Bin — `Restore-ADObject`. Иначе — authoritative restore из system state backup.

**46. Почему нельзя просто откатывать снапшот DC?**  
Риск USN rollback/divergence. Допустимы только поддерживаемые VM-snapshot сценарии с корректной обработкой VM-GenerationID; лучше system state/AD-aware backup.

---

### Практические "сценарии"

**47. Пользователь жалуется, что не может войти. Твои шаги?**  
Проверить аккаунт (enabled/locked/expired/password), время на клиенте, DNS клиента, доступность DC, Event 4625/4740, `Test-ComputerSecureChannel` на ПК.

**48. После удаления DC домен ведёт себя странно. Что забыли?**  
Metadata cleanup, очистка DNS/SRV, проверка/захват FSMO ролей, удаление из Sites and Services.

**49. GPO настроена, но на части машин не работает. Почему?**  
Разные OU, security filtering, WMI filter, компьютер не перезагружен для computer-policy, нет связи с DC/SYSVOL, loopback, blocked inheritance.

**50. Как бы ты объяснил junior, почему "AD сломался из-за DNS"?**  
AD — не один сервер, а набор служб. Клиент ищет их по DNS SRV. Если DNS ведёт не туда или записи протухли, клиент "не видит" домен, хотя сами DC живы. Поэтому проверка DNS — первый шаг.
