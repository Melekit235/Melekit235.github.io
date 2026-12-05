# 03. Zabbix: Discovery & Ops

## 1. Low-Level Discovery (LLD)

**LLD** автоматически создаёт items/triggers/graphs/hosts из обнаруженных сущностей (диски, сетевые интерфейсы, контейнеры, БД и т.д.).

Зачем: не описывать руками каждый диск/интерфейс.

### Как работает

```text
Discovery rule (возвращает JSON с сущностями)
  -> Item prototypes / Trigger prototypes / Graph prototypes
    -> реальные items/triggers для каждого найденного объекта
```

### Пример LLD: файловые системы

Во встроенном шаблоне Linux обычно уже есть правило обнаружения FS.
Ключ агента (пример):
```text
vfs.fs.discovery
```

Результат (упрощённо):
```json
[
  {"{#FSNAME}": "/", "{#FSTYPE}": "ext4"},
  {"{#FSNAME}": "/var/log", "{#FSTYPE}": "xfs"}
]
```

Prototype item:
```text
Name: Free space on {#FSNAME} (%)
Key:  vfs.fs.size[{#FSNAME},pfree]
```

Prototype trigger:
```text
last(/host/vfs.fs.size[{#FSNAME},pused]) > {$VFS.FS.PUSED.MAX.WARN}
```

### Пример LLD: сетевые интерфейсы

```text
net.if.discovery
```
Макросы: `{#IFNAME}` и др. Прототипы строят метрики по трафику/ошибкам на каждый интерфейс.

### LLD фильтры и overrides

- **Filters** — отбрасывать мусор (`{#FSTYPE}` не `tmpfs`, `{#IFNAME}` не `lo`).
- **Overrides** — менять параметры для отдельных объектов (например, другой порог для `/var/lib/postgresql`).

Пример фильтра (идея): `{#FSTYPE}` matches `^(ext4|xfs|btrfs)$`.

### Типовые проблемы LLD

| Симптом | Причина | Что делать |
|---|---|---|
| Сущности не обнаружились | неверный key/права | `zabbix_agent2 -t vfs.fs.discovery` |
| Создаётся лишнее | нет фильтров | добавить LLD filter/override |
| Прототип не создаёт items | ошибка макроса/key | проверить prototype и Latest data |
| Старые сущности висят | keep lost resources period | настроить период удаления "потерянных" объектов |

---

## 2. Network Discovery

**Network discovery** сканирует сеть и находит устройства/сервисы.

Используется для:
- первичного обнаружения хостов в подсети;
- поиска устройств без агента (ICMP/TCP/SNMP).

Путь в UI: `Data collection -> Discovery`.

### Пример правила

```text
Name: Office LAN
IP range: 10.10.20.1-254
Checks:
  - ICMP ping
  - TCP 22
  - Zabbix agent "system.hostname"
Update interval: 1h
```

### Discovery actions (реакция на находки)

На основе discovery можно:
- добавить host;
- подключить к host group;
- связать template;
- отправить уведомление.

Пример логики:
```text
If service "Zabbix agent" is up and received hostname contains "linux"
  -> Add host
  -> Add to group "Linux servers"
  -> Link template "Linux by Zabbix agent"
```

Важно: network discovery сам по себе только находит; действия выполняет Action (Discovery action).

---

## 3. Autoregistration (авторегистрация)

Подходит, когда агент сам "приходит" к серверу (особенно active mode).

Сценарий:
1. Новый сервер ставит Zabbix Agent2 с `ServerActive=...`.
2. Агент подключается.
3. Action на autoregistration создаёт host и вешает template.

### Конфиг агента (на новом хосте)

```ini
Server=10.0.0.5
ServerActive=10.0.0.5
Hostname=prod-web-03
HostMetadata=linux nginx prod
```

### Action (Autoregistration)

Условия (пример):
- Host metadata contains `linux`
- Host metadata contains `prod`

Операции:
- Add host
- Add to host groups: `Prod/Linux`
- Link templates: `Linux by Zabbix agent`

Плюсы: zero-touch onboarding.  
Риски: нужно ограничивать, кто может подключиться (`Server/ServerActive`, сеть, PSK/encryption), иначе "левый" агент зарегистрируется.

---

## 4. Maintenance (окна обслуживания)

Maintenance подавляет оповещения/проблемы на время работ.

Типы:
- **With data collection** — данные собираем, но проблемы подавляем.
- **No data collection** — данные не собираем.

Когда использовать:
- плановый рестарт сервиса/ОС;
- обновление БД;
- сетевые работы.

Практика:
- заводить maintenance на host group или конкретные hosts;
- указывать понятное описание и точное окно;
- для разовых работ использовать one-time period.

Ошибка эксплуатации: забыли maintenance -> пачка ложных алертов ночью. Обратная ошибка: забыли снять/неверный период -> пропустили реальный инцидент.

---

## 5. Типовой operational workflow

### Добавление нового Linux-хоста

```bash
# На хосте
sudo apt install -y zabbix-agent2
sudoedit /etc/zabbix/zabbix_agent2.conf
# Server=..., ServerActive=..., Hostname=...
sudo systemctl enable --now zabbix-agent2
sudo systemctl status zabbix-agent2
```

Проверка с сервера:
```bash
zabbix_get -s 10.10.20.15 -k agent.ping
zabbix_get -s 10.10.20.15 -k system.hostname
```

В UI:
- создать host / дождаться autoregistration;
- привязать template;
- проверить Latest data;
- проверить Problems/Triggers.

---

## 6. Troubleshooting

### Host unavailable / серый ZBX

Проверить:
```bash
systemctl status zabbix-agent2
ss -lntp | grep 10050
tail -n 100 /var/log/zabbix/zabbix_agent2.log
```

Причины:
- агент не запущен;
- firewall блокирует 10050;
- неверный `Server=` (для passive);
- SELinux/AppArmor (редко, но бывает);
- DNS резолвится не туда.

### Active checks не работают

Проверить:
```bash
grep -E '^(ServerActive|Hostname)=' /etc/zabbix/zabbix_agent2.conf
tail -f /var/log/zabbix/zabbix_agent2.log
```

Типовые ошибки в логе:
```text
no active checks on server [10.0.0.5:10051]: host [web-01] not found
```
Причина: `Hostname` не совпадает с host name в UI.

```text
cannot connect to [[10.0.0.5]:10051]: connection refused
```
Причина: server/proxy не слушает, firewall, неверный адрес.

### Proxy не шлёт данные

На proxy:
```bash
systemctl status zabbix-proxy
tail -f /var/log/zabbix/zabbix_proxy.log
zabbix_proxy -R config_cache_reload
```

Проверить:
- имя proxy в конфиге и UI совпадает;
- proxy видит server на 10051;
- синхронизировано время (NTP);
- версия proxy совместима с server.

### Очередь/задержки

Симптом: данные приходят с задержкой.
Смотреть:
- `Administration -> Queue` (в UI);
- нагрузку на DB;
- количество pollers/preprocessors;
- медленные внешние проверки (scripts, HTTP, SNMP timeouts).

### Разрослась база

Причины: слишком длинный history/trends, много ненужных items, частый interval.

Действия:
- уменьшить history/trends там, где не нужно;
- использовать trends для долгого анализа, history — короче;
- включить/проверить housekeeping;
- рассмотреть partitioning для больших инсталляций.

---

## 7. Полезные команды

```bash
# Сервер
zabbix_server -T
zabbix_server -R config_cache_reload
zabbix_server -R housekeeper_execute

# Proxy
zabbix_proxy -T
zabbix_proxy -R config_cache_reload

# Agent2
zabbix_agent2 -t agent.ping
zabbix_agent2 -t system.hostname
zabbix_agent2 -p                  # список поддерживаемых items (может быть длинным)

# Диагностика сети
ss -lntp | grep -E '10050|10051'
nc -vz 10.0.0.5 10051
``` 

На собеседовании важно упомянуть: LLD = автоматизация внутри уже известного host, network discovery = поиск хостов в сети, autoregistration = self-onboarding агента.