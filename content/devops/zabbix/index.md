# Zabbix

Практический хаб по Zabbix: архитектура, элементы мониторинга (items/triggers/actions), discovery и эксплуатация.

## Карта раздела

| Глава | Что внутри |
|---|---|
| [01. Архитектура](./chapters/01-architecture.md) | server/proxy/agent/frontend/db, active/passive checks, порты, поток данных |
| [02. Items & Triggers](./chapters/02-items-triggers.md) | hosts/items/triggers/actions/media/templates/macros, примеры |
| [03. Discovery & Ops](./chapters/03-discovery-ops.md) | LLD, network discovery, autoregistration, maintenance, troubleshooting |
| [04. Interview Q&A](./chapters/04-interview.md) | 25+ вопросов и ответов по Zabbix |

## Быстрая шпаргалка

```bash
# Статус сервисов
systemctl status zabbix-server zabbix-agent2 zabbix-proxy
systemctl restart zabbix-server

# Логи
tail -f /var/log/zabbix/zabbix_server.log
tail -f /var/log/zabbix/zabbix_agent2.log

# Проверка конфигурации сервера
zabbix_server -T

# Проверка доступности агента с сервера/proxy
zabbix_get -s 10.0.0.10 -k agent.ping
zabbix_get -s 10.0.0.10 -k system.uptime

# Отправка значения trapper-элементу
zabbix_sender -z zabbix.example.local -s "web-01" -k app.deploy.status -o 1
```

## Базовые правила

- Разделяй сбор метрик, хранение и отображение (server / DB / frontend).
- Используй templates и macros вместо ручной настройки каждого хоста.
- Для удалённых площадок/нестабильных сетей ставь Zabbix Proxy.
- Не мониторь "всё подряд": начинай с CPU/RAM/disk/network/availability/ключевых сервисов.
- Настраивай триггеры с порогами и гистерезисом, чтобы избежать alert flapping.
- Проверяй время (NTP) на сервере, proxy и агентах.

## Типовые проблемы

| Симптом | Что проверить |
|---|---|
| Host unavailable (ZBX icon red/gray) | agent status, порт 10050, firewall, Server/ServerActive, DNS |
| Нет данных по item | тип проверки (active/passive), ключ item, права, логи agent/server |
| Proxy не отправляет данные | связь proxy->server 10051, Proxy name/PSK, время, очередь proxy |
| Триггер не сработал | expression, last value, severity, dependencies, action conditions |
| Много ложных алертов | пороги, hysteresis, время оценки (`min/max/avg`), maintenance |
| БД разрослась | housekeeping, retention history/trends, partitioning |

## Мини-чеклист продакшн-настройки

- Server/Proxy/Agent версии совместимы.
- DB tuning и бэкапы настроены.
- Templates применены, macros вынесены на хост/группу.
- Actions проверены (кому, когда, как эскалировать).
- Maintenance окна настроены для плановых работ.