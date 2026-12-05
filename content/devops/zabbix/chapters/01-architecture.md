# 01. Zabbix: Архитектура

## 1. Компоненты

Zabbix — система мониторинга с централизованным сбором, оценкой триггеров и уведомлениями.

| Компонент | Роль |
|---|---|
| **Zabbix Server** | центральный процесс: принимает данные, считает триггеры, отправляет уведомления, хранит состояние |
| **Database** | хранение конфигурации, истории метрик, событий, трендов (PostgreSQL/MySQL и др.) |
| **Frontend** | веб-интерфейс (PHP) для настройки и просмотра |
| **Zabbix Agent / Agent2** | агент на хосте: собирает локальные метрики (CPU, RAM, FS, процессы, логи) |
| **Zabbix Proxy** | промежуточный сборщик для удалённых сетей/филиалов; буферизует данные |
| **Zabbix Sender/Get** | утилиты для отправки trapper-данных и ручной проверки agent item |

Типовая схема:
```text
[Hosts + Agent] --10050--> [Server/Proxy] --poll/checks--> metrics
[Agent active]  --10051--> [Server/Proxy] (agent сам подключается)
[Proxy]         --10051--> [Server] (proxy отправляет накопленные данные)
[Server] <--> [DB]
[User] <--> [Frontend] <--> [DB/Server API layer]
```

---

## 2. Порты и поток данных

| Направление | Порт (по умолчанию) | Описание |
|---|---:|---|
| Server/Proxy -> Agent (passive check) | 10050/TCP | опрос агента |
| Agent (active) -> Server/Proxy | 10051/TCP | агент запрашивает список active items и отправляет данные |
| Proxy -> Server | 10051/TCP | proxy подключается к серверу |
| Frontend -> User | 80/443 | веб-интерфейс |
| Server/Frontend -> DB | 5432/3306 | PostgreSQL/MySQL |

Важно: в firewall должны быть открыты именно нужные направления. Частая ошибка — открыт только 10050, а агент настроен как active.

---

## 3. Passive vs Active checks

Это ключевая тема на собеседовании.

### Passive check (пассивная)

Сервер/proxy инициирует подключение к агенту.

```text
Server/Proxy -> TCP 10050 -> Agent: "дай значение system.cpu.load"
Agent -> Server/Proxy: "0.42"
```

Конфиг агента (фрагмент):
```ini
# /etc/zabbix/zabbix_agent2.conf
Server=10.0.0.5,10.0.0.6         # кто имеет право опрашивать (passive)
ListenPort=10050
Hostname=web-01
```

Плюсы: просто понимать поток данных. Минусы: плохо работает за NAT/ограниченным firewall.

### Active check (активная)

Агент сам подключается к серверу/proxy, получает список active items и отправляет данные.

```text
Agent -> TCP 10051 -> Server/Proxy: "какие active items для web-01?"
Server/Proxy -> Agent: список
Agent -> Server/Proxy: батчи значений
```

Конфиг агента:
```ini
ServerActive=10.0.0.5        # куда подключаться (active)
Hostname=web-01              # должен совпадать с именем host в Zabbix
# Server=... можно оставить для passive проверок
```

Плюсы: удобно за NAT, меньше входящих соединений к хосту, обычно лучше масштабируется.  
Минусы: важно правильно настроить `Hostname` и доступ к 10051.

### Как выбрать

| Сценарий | Рекомендация |
|---|---|
| Хост за NAT/firewall, нельзя открыть входящий 10050 | Active |
| Нужен простой централизованный polling внутри LAN | Passive |
| Массовый мониторинг агентов | Чаще active |

В шаблонах Zabbix часто используют mix (часть active, часть passive).

---

## 4. Zabbix Server: что внутри (концептуально)

Server состоит из процессов/воркеров (pollers, trappers, preprocessors, alert managers и т.д.). Точная конфигурация зависит от версии/настроек.

Пример настроек (`/etc/zabbix/zabbix_server.conf`):
```ini
DBHost=127.0.0.1
DBName=zabbix
DBUser=zabbix
DBPassword=secret

ListenPort=10051
CacheSize=64M
HistoryCacheSize=64M
TrendCacheSize=16M
ValueCacheSize=64M
Timeout=4
StartPollers=10
StartTrappers=5
```

Проверка конфига:
```bash
zabbix_server -T
# zabbix_server [1234]: test configuration ... OK
```

Проверка статуса/логов:
```bash
systemctl status zabbix-server
journalctl -u zabbix-server -e
tail -f /var/log/zabbix/zabbix_server.log
```

---

## 5. Zabbix Proxy

Proxy нужен, когда:
- удалённый офис/ЦОД с нестабильной связью;
- надо разгрузить центральный server;
- нельзя дать серверу прямой доступ ко всем агентам.

Режимы:
- **Active proxy** (рекомендуется чаще) — proxy сам подключается к server.
- **Passive proxy** — server подключается к proxy.

Фрагмент `zabbix_proxy.conf` (active proxy):
```ini
Server=10.0.0.5          # адрес Zabbix Server
Hostname=dc1-proxy       # имя proxy (должно совпадать в UI)
DBName=/var/lib/zabbix/zabbix_proxy.db  # SQLite пример
ConfigFrequency=3600
DataSenderFrequency=1
```

На сервере в UI: Administration -> Proxies -> Create proxy (имя точно как `Hostname`).

Поток:
```text
Agents (DC1) -> Proxy (DC1) --buffer--> Server (central)
```

Если канал до server пропал, proxy накопит данные локально и отправит позже (если хватает буфера/диска).

---

## 6. Agent / Agent2

**Agent2** — современная версия агента (Go, плагины, часто удобнее). Конфиг похож на классический agent.

Минимальный рабочий конфиг:
```ini
PidFile=/run/zabbix/zabbix_agent2.pid
LogFile=/var/log/zabbix/zabbix_agent2.log
Server=10.0.0.5
ServerActive=10.0.0.5
Hostname=web-01
Include=/etc/zabbix/zabbix_agent2.d/*.conf
```

Проверки:
```bash
systemctl status zabbix-agent2
ss -lntp | grep 10050
zabbix_agent2 -t system.hostname
zabbix_agent2 -t vfs.fs.size[/,pused]
```

Проверка с сервера/proxy:
```bash
zabbix_get -s 10.0.0.10 -p 10050 -k agent.ping
# 1 = OK
```

Типовая ошибка доступа:
```text
zabbix_get [123]: Check access restrictions in Zabbix agent configuration
```
Причина: IP сервера не указан в `Server=` (для passive) или неверный `Hostname/ServerActive` (для active).

---

## 7. Frontend и DB (операционный взгляд)

- Frontend показывает данные из DB и конфигурирует систему.
- Если DB медленная/переполнена, UI и обработка событий деградируют.
- Нужно следить за временем выполнения housekeeping, ростом history/trends, slow queries.

Проверка после установки:
```bash
# Пример для PostgreSQL
psql -h 127.0.0.1 -U zabbix -d zabbix -c "select count(*) from hosts;"
```

---

## 8. Быстрый troubleshooting архитектуры

| Симптом | Где смотреть | Что проверить |
|---|---|---|
| Agent unavailable | host status, agent log | `Server=`, порт 10050, firewall, DNS, agent запущен |
| Active checks не приходят | agent log, server log | `ServerActive=`, `Hostname`, порт 10051, proxy/server доступность |
| Proxy offline | UI proxies, proxy log | имя proxy, пароль/PSK, сеть до server 10051, время |
| Новые данные не видны в UI | server log, DB | очередь, ошибки SQL, preprocessing, value cache |
| Разные имена host | agent config + UI | точное совпадение `Hostname` (active) / host name в UI |

Полезные команды:
```bash
zabbix_server -R config_cache_reload
zabbix_proxy -R config_cache_reload
tail -f /var/log/zabbix/zabbix_server.log | grep -i error
```