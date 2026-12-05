# 02. Zabbix: Items, Triggers, Actions, Templates

## 1. Базовая модель данных

```text
Host/Host group
  -> Items (что собирать)
    -> Triggers (когда считать проблемой)
      -> Events / Problems
        -> Actions (что делать: уведомить, команду, эскалировать)
```

Дополнительно:
- **Templates** — набор items/triggers/graphs/discovery rules для переиспользования.
- **Macros** — переменные (`{$CPU.WARN}`, `{$SNMP_COMMUNITY}`), упрощают настройку.

---

## 2. Hosts, Host groups, Templates

### Host

Host — объект мониторинга (сервер, VM, сетевое устройство, контейнерный узел).

Поля, которые важно не перепутать:
- **Host name** — уникальное имя в Zabbix (для active checks должно совпадать с `Hostname` в agent).
- **Visible name** — отображаемое имя.
- **Interfaces** — Agent/SNMP/JMX/IPMI endpoints.

### Host groups

Используются для организации и прав доступа (RBAC). Пример: `Linux servers`, `Prod/DB`.

### Templates

Практика: подключать готовые шаблоны, а не создавать всё вручную.
Примеры: `Linux by Zabbix agent`, `Nginx by HTTP`, `PostgreSQL by Zabbix agent 2`.

Порядок:
1. Подключить template к host.
2. Переопределить macros на уровне host.
3. При необходимости отключить лишние items/triggers (не удаляя из template).

---

## 3. Items (элементы данных)

Item = "что измеряем".

Основные поля:
- **Type** (Zabbix agent, Zabbix agent (active), SNMP, HTTP agent, Trapper, Dependent и др.)
- **Key** (например `system.cpu.util`)
- **Type of information** (numeric float/unsigned, text, log...)
- **Update interval**
- **History / Trends** storage periods
- **Preprocessing**

### Примеры item keys (Zabbix agent)

```text
agent.ping
system.uptime
system.cpu.util[,idle]
vm.memory.utilization
vfs.fs.size[/,pused]
vfs.fs.size[/var/log,pfree]
proc.num[nginx]
net.if.in["eth0"]
```

Проверка key локально на хосте:
```bash
zabbix_agent2 -t system.cpu.util
zabbix_agent2 -t 'vfs.fs.size[/,pused]'
```

### Пример custom UserParameter (agent)

Файл `/etc/zabbix/zabbix_agent2.d/app.conf`:
```ini
UserParameter=app.sessions.count,ss -Htan state established '( sport = :443 )' | wc -l
```

Проверка:
```bash
systemctl restart zabbix-agent2
zabbix_agent2 -t app.sessions.count
zabbix_get -s 127.0.0.1 -k app.sessions.count
```

Важно: команда должна выполняться быстро и без интерактива.

### Zabbix Trapper + zabbix_sender

Когда приложение само пушит метрику.

Item:
- Type: `Zabbix trapper`
- Key: `app.deploy.status`
- Type of information: Numeric (unsigned)

Отправка:
```bash
zabbix_sender -z 10.0.0.5 -p 10051 -s "web-01" -k app.deploy.status -o 1
```

Вывод `zabbix_sender` показывает accepted/failed; при `failed > 0` смотреть сеть/имя host/key.

---

## 4. Preprocessing (предобработка)

Preprocessing очищает/преобразует сырые данные перед сохранением.

Примеры:
- JSONPath (`$.data.cpu`)
- Regex / Replace
- Change per second (для counters)
- Discard unchanged
- In range / validation

Пример (HTTP agent возвращает JSON):
```json
{"status":"ok","db":{"latency_ms":12}}
```
Preprocessing:
1. JSONPath: `$.db.latency_ms`
2. Type: Numeric (unsigned)

Это удобнее, чем писать внешний скрипт ради одного поля.

---

## 5. Triggers (триггеры)

Trigger = логическое выражение над item history, создаёт problem.

### Пример: CPU высокая 5 минут

Item: `system.cpu.util` (в % использования; или использовать idle-инверсию по шаблону)

Выражение (идея):
```text
min(/web-01/system.cpu.util,5m) > {$CPU.UTIL.WARN}
```

### Пример: мало места на диске

```text
last(/web-01/vfs.fs.size[/,pused]) > {$VFS.FS.PUSED.MAX.WARN}
```

### Пример: сервис недоступен

```text
max(/web-01/agent.ping,#3)=0
```
(3 последних значения = 0)

### Hysteresis (защита от флаппинга)

Problem expression:
```text
min(/web-01/vfs.fs.size[/,pused],5m) > 90
```
Recovery expression:
```text
max(/web-01/vfs.fs.size[/,pused],10m) < 85
```

Так алерт не будет "мигать" на границе 90%.

### Severity (важность)

Типично: Not classified / Information / Warning / Average / High / Disaster.
Выбирай по бизнес-влиянию, а не по "красиво".

---

## 6. Actions, Media, Notifications

Action реагирует на события (trigger/problem) и выполняет операции.

Компоненты:
- **Conditions** (когда срабатывать): host group, severity, tag, trigger name...
- **Operations** (что делать): отправить сообщение, выполнить команду, добавить host в группу.
- **Recovery operations** / **Update operations**.

### Media types

Email, Telegram, Slack, webhook, SMS-шлюз и т.д.

Пример логики:
```text
Если Problem severity >= High и host group = Prod
  -> отправить в Telegram on-call
Если не ack за 15 минут
  -> эскалировать Team Lead
При Recovery
  -> отправить "Recovered"
```

Частая ошибка: триггер сработал, но action не выполнился из-за условий (severity/tags/host group) или выключенного media у пользователя.

---

## 7. Macros (макросы)

Macros делают шаблоны переиспользуемыми.

Примеры:
```text
{$CPU.UTIL.WARN} = 85
{$CPU.UTIL.CRIT} = 95
{$VFS.FS.PUSED.MAX.WARN} = 90
{$SNMP_COMMUNITY} = public-ro
```

Уровни (приоритет от более специфичного к общему): host -> template -> global.

Пользовательские macros (user macros) подходят для параметров; secret macros — для паролей/токенов (значение скрывается в UI).

---

## 8. Tags и зависимости

### Tags

Теги помогают фильтровать и маршрутизировать алерты.
Примеры: `service:nginx`, `scope:availability`, `team:ops`.

### Trigger dependencies

Если упал роутер/хост, не надо получать 200 алертов от зависимых серверов.

```text
Trigger: "Host unreachable" on switch
  <- depends on: "Switch uplink down"
```

Практика: зависимость "доступность приложения" от "хост доступен".

---

## 9. Пример: быстрый мониторинг HTTPS endpoint (без агента)

Вариант 1: `web.page.get`/simple checks (зависит от конфигурации).  
Вариант 2 (гибче): HTTP agent item.

Item (HTTP agent):
- URL: `https://example.com/health`
- Request: GET
- Expected status preprocessing / JSONPath

Trigger:
```text
last(/web-01/web.test.fail[health])<>0
```
(конкретный key зависит от выбранного подхода/шаблона)

---

## 10. Troubleshooting items/triggers

| Проблема | Причина | Проверка |
|---|---|---|
| Item unsupported | неверный key/права/тип данных | Latest data -> error, `zabbix_agent2 -t <key>` |
| Нет данных (active) | hostname mismatch | сравнить `Hostname` и host name в UI |
| Триггер всегда OK/PROBLEM | неверное выражение/тип item | проверить Latest data и функцию (`last/min/max`) |
| Нет уведомлений | action conditions/media/maintenance | Audit/Actions log, media пользователя |
| Флаппинг | узкий порог | hysteresis, avg/min за период, зависимости |

Команды проверки:
```bash
zabbix_agent2 -t 'vfs.fs.size[/,pused]'
zabbix_get -s 10.0.0.10 -k 'vfs.fs.size[/,pused]'
zabbix_sender -z 10.0.0.5 -s web-01 -k app.deploy.status -o 1
```