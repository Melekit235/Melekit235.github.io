# 04. Администрирование и репликация

## 1. Роли и доступ

В PostgreSQL роль (role) — это и "пользователь", и "группа" (в зависимости от атрибутов).

### Основные команды

```sql
-- роль для входа
CREATE ROLE app_user LOGIN PASSWORD 'secret';

-- роль-группа без входа
CREATE ROLE app_readonly NOLOGIN;

-- выдать права
GRANT CONNECT ON DATABASE mydb TO app_user;
GRANT USAGE ON SCHEMA public TO app_readonly;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO app_readonly;
GRANT app_readonly TO app_user;

-- права по умолчанию для будущих таблиц
ALTER DEFAULT PRIVILEGES IN SCHEMA public
GRANT SELECT ON TABLES TO app_readonly;
```

### Важные атрибуты ролей

| Атрибут | Смысл |
|---|---|
| `LOGIN` / `NOLOGIN` | Можно ли подключаться |
| `SUPERUSER` | Полный доступ (опасно, избегать) |
| `CREATEDB` / `CREATEROLE` | Админские возможности |
| `REPLICATION` | Право на репликацию |
| `PASSWORD` | Пароль (или другой метод аутентификации) |

Практика: минимум привилегий, отдельная роль для приложения, отдельная для миграций, отдельная для чтения/аналитики.

## 2. pg_hba.conf (кто и как подключается)

`pg_hba.conf` управляет аутентификацией подключений (Host-Based Authentication). PostgreSQL проверяет правила сверху вниз — **первое совпавшее правило применяется**.

### Формат (упрощённо)

```
# TYPE  DATABASE  USER      ADDRESS         METHOD
local   all       postgres                  peer
host    all       all       127.0.0.1/32    scram-sha-256
host    mydb      app_user  10.0.0.0/24     scram-sha-256
host    replication repl     10.0.0.10/32    scram-sha-256
```

### Типовые методы

| Метод | Смысл | Когда использовать |
|---|---|---|
| `scram-sha-256` | Парольная аутентификация (современный вариант) | Рекомендуемый default для паролей |
| `md5` | Старый парольный метод | Legacy, лучше мигрировать на SCRAM |
| `peer` | Сопоставление с OS-пользователем (локально) | Локальные админские подключения на Linux |
| `trust` | Пускать без пароля | Только в изолированных dev-сценариях |
| `reject` | Явно запретить | Быстрый блок |
| `cert` | Клиентский сертификат | Повышенная безопасность/mTLS-сценарии |

### Частые ошибки

- Открыли `0.0.0.0/0` с `trust`.
- Забыли правило для `replication`.
- Поставили более широкое правило выше узкого.
- Изменили `pg_hba.conf`, но не сделали reload.

После изменений: `SELECT pg_reload_conf();` или `pg_ctl reload` (в зависимости от окружения).

## 3. Конфигурация и обслуживание (база)

### Важные файлы

| Файл | Назначение |
|---|---|
| `postgresql.conf` | Основные параметры сервера |
| `pg_hba.conf` | Правила аутентификации |
| `pg_ident.conf` | Маппинг пользователей (редко, но полезно) |

### Полезные настройки (понимать смысл)

| Параметр | Зачем |
|---|---|
| `shared_buffers` | Память буферов PostgreSQL (часть RAM) |
| `work_mem` | Память на операции сортировки/хеширования (на узел плана) |
| `maintenance_work_mem` | Память для VACUUM/CREATE INDEX |
| `max_connections` | Лимит подключений (часто используют пулер) |
| `wal_level` | Уровень WAL (для репликации обычно `replica` или `logical`) |
| `max_wal_senders` | Сколько процессов отправки WAL |
| `checkpoint_timeout` / `max_wal_size` | Поведение чекпоинтов |

Практика: не поднимать `max_connections` бесконтрольно; использовать пулер (например, PgBouncer).

## 4. Backup и restore

Нужны не "бэкапы", а **проверенная процедура восстановления**.

### Логический бэкап (pg_dump / pg_dumpall)

```bash
# дамп одной БД (custom format, удобно для pg_restore)
pg_dump -Fc -d mydb -f mydb.dump

# восстановление
pg_restore -d mydb_restored --clean --if-exists mydb.dump

# дамп всех ролей/глобальных объектов
pg_dumpall --globals-only > globals.sql
```

Плюсы: гибкость, перенос между версиями/частичный restore.  
Минусы: для больших БД может быть долго.

### Физический бэкап (pg_basebackup)

```bash
# базовая копия кластера (пример)
pg_basebackup -D /var/backups/pg/base -Fp -Xs -P -U repl
```

Плюсы: быстрое восстановление большого кластера, база для PITR.  
Минусы: привязка к мажорной версии/архитектуре, копируется весь кластер.

### Что обязательно проверить

- Бэкап реально создаётся по расписанию.
- Restore регулярно тестируется.
- Известны RPO/RTO (сколько данных можно потерять / сколько времени на восстановление).
- Секреты и доступ к бэкапам защищены.

## 5. PITR (Point-In-Time Recovery)

PITR позволяет восстановиться на конкретный момент времени (например, "до ошибочного `DELETE`").

### Что нужно

1. Базовый физический бэкап.
2. Архив WAL-файлов (или непрерывный поток WAL).

### Идея процесса

- Разворачиваем базовый бэкап.
- Настраиваем восстановление WAL.
- Указываем точку остановки (`recovery_target_time`, `recovery_target_xid`, `recovery_target_name`).
- Запускаем PostgreSQL и доводим до нужного момента.

На собеседовании важно объяснить концепцию: **base backup + WAL = восстановление во времени**.

## 6. Репликация

### Зачем

- Отказоустойчивость (HA).
- Масштабирование чтения.
- Разгрузка бэкапов/аналитики на реплику (с осторожностью).

### Streaming replication (физическая)

- Реплика получает WAL от primary и применяет его.
- Реплика — физическая копия (те же структуры, те же данные).
- Обычно read-only (hot standby).

Плюсы: простая и надёжная модель для HA.  
Минусы: нельзя реплицировать только часть таблиц; версии/совместимость строже.

### Logical replication (логическая)

- Реплицируются логические изменения (на уровне таблиц/публикаций).
- Можно выбирать отдельные таблицы.
- Подходит для миграций, интеграций, selective replication.

Плюсы: гибкость.  
Минусы: сложнее (схемы, конфликты, sequence, DDL не всегда реплицируется автоматически).

### Сравнение

| Критерий | Streaming (physical) | Logical |
|---|---|---|
| Гранулярность | Весь кластер | Таблицы/публикации |
| Read-only реплика | Да | Зависит от схемы использования |
| Миграции версий | Ограниченно | Удобнее |
| Сложность | Ниже | Выше |

### Синхронная vs асинхронная репликация

- **Async**: primary не ждёт подтверждения реплики (быстрее, возможна потеря последних транзакций при failover).
- **Sync**: primary ждёт подтверждения (меньше риск потери, выше задержка записи).

Компромисс зависит от требований к durability/latency.

## 7. Мониторинг (база)

### Что мониторить

| Область | Метрики/сигналы |
|---|---|
| Доступность | Подключение к БД, ошибки аутентификации |
| Производительность | Latency запросов, TPS, slow queries |
| Ресурсы | CPU, RAM, disk I/O, disk space |
| PostgreSQL | Активные сессии, locks, replication lag, checkpoints, autovacuum |
| Надёжность | Успех/свежесть бэкапов, WAL archive status |

### Полезные представления

```sql
-- активные запросы
SELECT pid, usename, state, wait_event_type, wait_event, now() - query_start AS age, query
FROM pg_stat_activity
WHERE state <> 'idle'
ORDER BY age DESC;

-- блокировки
SELECT * FROM pg_locks WHERE NOT granted;

-- размер БД/таблиц
SELECT datname, pg_size_pretty(pg_database_size(datname)) FROM pg_database;

-- статистика по таблицам (последний vacuum/analyze, dead tuples)
SELECT relname, n_live_tup, n_dead_tup, last_vacuum, last_autovacuum, last_analyze
FROM pg_stat_user_tables
ORDER BY n_dead_tup DESC;

-- лаг репликации (на primary, пример)
SELECT client_addr, state, sync_state, write_lag, flush_lag, replay_lag
FROM pg_stat_replication;
```

## 8. Типовые эксплуатационные практики

- Отдельные пользователи/роли под сервисы, без `SUPERUSER` для приложения.
- Пароли/секреты хранить в secret manager, не в коде.
- Включить и тестировать бэкапы + PITR.
- Следить за autovacuum и bloat.
- Делать миграции схемы осторожно (lock impact).
- Использовать connection pooler.
- Документировать runbook: как восстановиться и как делать failover.

## Краткое резюме

- Администрирование начинается с доступа (roles + pg_hba) и принципа least privilege.
- Бэкап без теста восстановления — иллюзия безопасности.
- PITR = base backup + WAL.
- Streaming replication хороша для HA, logical — для гибкой выборочной репликации.
- Мониторинг должен покрывать и БД, и инфраструктуру, и бэкапы.
