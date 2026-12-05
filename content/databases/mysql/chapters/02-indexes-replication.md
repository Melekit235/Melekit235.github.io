# 02. Индексы, транзакции и репликация (MySQL/InnoDB)

## 1. Индексы B-tree

### Что такое индекс

Индекс — структура данных, которая ускоряет поиск строк по значениям столбцов ценой дополнительного места и замедления записей (`INSERT/UPDATE/DELETE`).

В InnoDB основной тип индекса — **B-tree** (точнее B+tree-подобная структура).

### Как мыслить о B-tree

- Данные в индексе отсортированы по ключу.
- Поиск идёт от корня к листу: сложность около `O(log N)`.
- Хорошо подходит для: `=`, диапазонов (`>`, `<`, `BETWEEN`), `ORDER BY`, префикса `LIKE 'abc%'`.
- Плохо подходит для: `LIKE '%abc'`, функций над колонкой в условии (без функционального индекса).

```sql
CREATE TABLE orders (
    id         BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    user_id    BIGINT UNSIGNED NOT NULL,
    status     VARCHAR(20) NOT NULL,
    total      DECIMAL(12,2) NOT NULL,
    created_at DATETIME NOT NULL,
    KEY idx_orders_user_id (user_id),
    KEY idx_orders_status_created (status, created_at)
) ENGINE=InnoDB;
```

### Clustered и secondary index в InnoDB

| Тип | Что хранит | Особенность |
|---|---|---|
| Clustered index (PRIMARY KEY) | Саму строку таблицы в листьях B-tree | В таблице InnoDB только один clustered index |
| Secondary index | Ключ индекса + значение PK | Для получения остальных колонок может понадобиться "обращение" к clustered index |

**Важно:** выбирайте короткий стабильный PK (обычно `BIGINT AUTO_INCREMENT` или аккуратный UUID-стратегия), потому что PK попадает во все secondary indexes.

## 2. Составные индексы и правило левого префикса

Составной индекс — индекс по нескольким колонкам: `(a, b, c)`.

### Правило левого префикса (leftmost prefix)

Индекс `(status, created_at)` может использоваться для:

- `WHERE status = 'paid'`
- `WHERE status = 'paid' AND created_at >= '2026-01-01'`
- `WHERE status = 'paid' ORDER BY created_at`

Но неэффективен/не используется как ожидается для:

- `WHERE created_at >= '2026-01-01'` (нет ведущего `status`)
- `WHERE status = 'paid' OR created_at >= ...` (часто план хуже)

```sql
-- Индекс: (status, created_at)
-- Использует индекс хорошо
EXPLAIN SELECT id FROM orders
WHERE status = 'paid' AND created_at >= '2026-12-01';

-- Обычно не использует этот индекс как основной фильтр по created_at
EXPLAIN SELECT id FROM orders
WHERE created_at >= '2026-12-01';
```

### Порядок колонок в составном индексе

Практическое правило:

1. Сначала колонки с равенством (`=`).
2. Потом колонки с диапазоном (`>`, `<`, `BETWEEN`).
3. Потом колонки для сортировки (если удаётся совместить).

```sql
-- Запрос
SELECT id FROM orders
WHERE status = 'paid' AND user_id = 10 AND created_at >= '2026-01-01'
ORDER BY created_at DESC;

-- Часто хороший кандидат (зависит от селективности):
CREATE INDEX idx_orders_user_status_created ON orders(user_id, status, created_at);
```

**На интервью:** не существует "идеального универсального порядка"; его выбирают под реальные запросы и селективность.

## 3. Покрывающий индекс (covering index)

Покрывающий индекс — индекс, в котором уже есть все колонки, нужные запросу (в фильтре, join, сортировке, select). MySQL может ответить только из индекса без чтения строки таблицы.

В `EXPLAIN` это видно как `Using index`.

```sql
-- Запрос
SELECT user_id, status, created_at
FROM orders
WHERE status = 'paid'
ORDER BY created_at DESC
LIMIT 20;

-- Покрывающий индекс для этого запроса
CREATE INDEX idx_orders_status_created_user ON orders(status, created_at, user_id);
```

| Плюс | Минус |
|---|---|
| Меньше чтений с диска/памяти, быстрее запрос | Индекс больше, дороже записи |

## 4. Когда индекс не поможет

- Низкая селективность (например, флаг `is_active`, где 99% = 1) — оптимизатор может выбрать full scan.
- Функция над колонкой: `WHERE DATE(created_at) = '2026-12-05'`.
- Неявное приведение типов: сравнение `VARCHAR` с числом/разной колlation может ломать использование индекса.
- `LIKE '%text'` (ведущий wildcard).
- Слишком много строк всё равно нужно вернуть.

```sql
-- Плохо: функция над колонкой
SELECT * FROM orders WHERE DATE(created_at) = '2026-12-05';

-- Лучше: диапазон
SELECT * FROM orders
WHERE created_at >= '2026-12-05 00:00:00'
  AND created_at <  '2026-12-06 00:00:00';
```

## 5. Транзакции InnoDB

Транзакция — логическая группа операций, которая выполняется как единое целое.

```sql
START TRANSACTION;

UPDATE accounts SET balance = balance - 100 WHERE id = 1;
UPDATE accounts SET balance = balance + 100 WHERE id = 2;

COMMIT; -- или ROLLBACK;
```

### ACID

| Свойство | Смысл | Как InnoDB обеспечивает (упрощённо) |
|---|---|---|
| Atomicity | Всё или ничего | Undo log + rollback |
| Consistency | Данные переходят из одного корректного состояния в другое | Ограничения, транзакции, логика приложения |
| Isolation | Параллельные транзакции не мешают некорректно | MVCC + locks |
| Durability | После COMMIT данные не теряются при сбое | Redo log (и fsync-настройки) |

## 6. Уровни изоляции и аномалии

### Аномалии

| Аномалия | Что происходит |
|---|---|
| Dirty read | Чтение незакоммиченных данных другой транзакции |
| Non-repeatable read | Повторное чтение той же строки даёт другой результат |
| Phantom read | Повторный запрос по диапазону возвращает другой набор строк |
| Lost update | Два обновления конкурируют, одно затирает другое |

### Уровни изоляции в InnoDB

| Уровень | Dirty read | Non-repeatable read | Phantom (в InnoDB) | Комментарий |
|---|---|---|---|---|
| READ UNCOMMITTED | Возможно | Возможно | Возможно | Почти не используют |
| READ COMMITTED | Нет | Возможно | Возможно | Каждое чтение видит свежий committed snapshot |
| REPEATABLE READ (default) | Нет | Нет | Обычно нет* | InnoDB использует MVCC + next-key locks |
| SERIALIZABLE | Нет | Нет | Нет | Максимальная изоляция, больше блокировок |

\* В InnoDB `REPEATABLE READ` обычно предотвращает фантомы благодаря next-key locks, но поведение всё равно стоит проверять под конкретный сценарий.

```sql
-- Посмотреть/установить уровень изоляции
SELECT @@transaction_isolation;
SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED;
```

## 7. Блокировки InnoDB (база для интервью)

| Тип | Что блокирует | Пример/комментарий |
|---|---|---|
| Shared (S) | Чтение, совместимо с другими S | `SELECT ... LOCK IN SHARE MODE` (устар.) / `FOR SHARE` |
| Exclusive (X) | Изменение, конфликтует с S и X | `SELECT ... FOR UPDATE`, `UPDATE`, `DELETE` |
| Record lock | Конкретную индексную запись | Блокировка строки по индексу |
| Gap lock | Промежуток между ключами | Защита от вставки фантомов |
| Next-key lock | Запись + промежуток перед ней | Типично для REPEATABLE READ |
| Intention locks (IS/IX) | Намерение на уровне таблицы | Внутренний механизм совместимости |

```sql
-- Явная блокировка строк для последующего обновления
START TRANSACTION;
SELECT id, balance FROM accounts WHERE id = 1 FOR UPDATE;
UPDATE accounts SET balance = balance - 100 WHERE id = 1;
COMMIT;
```

### Дедлок (deadlock)

Дедлок — две транзакции ждут друг друга.

```text
T1: блокирует строку A, хочет B
T2: блокирует строку B, хочет A
=> InnoDB обнаруживает дедлок и откатывает одну транзакцию (victim)
```

Как уменьшать риск:
- Обновлять строки в одинаковом порядке.
- Делать транзакции короткими.
- Индексировать условия поиска (меньше лишних блокировок).
- Ловить deadlock и повторять транзакцию.

## 8. Репликация master-replica и binlog

### Binlog (binary log)

`binlog` — журнал изменений данных на master. Используется для репликации и point-in-time recovery.

Форматы binlog:

| Формат | Суть | Плюсы/минусы |
|---|---|---|
| STATEMENT | Записывает SQL-операцию | Компактно, но возможны недетерминированные эффекты |
| ROW | Записывает изменения строк | Предсказуемо, больше объём |
| MIXED | Комбинация | Компромисс |

### Как работает master-replica (упрощённо)

```text
Client -> Master: INSERT/UPDATE/DELETE
Master: пишет изменения в binlog
Replica IO thread: читает binlog master -> relay log
Replica SQL thread: применяет relay log -> данные на replica
```

### Зачем нужна репликация

- Масштабирование чтения (read replicas).
- Резервная копия "в онлайне" (но это не замена бэкапам).
- Аналитика/отчёты на реплике.
- Подготовка к failover (с оговорками).

### Риски и нюансы

- **Replication lag** — реплика отстаёт, чтение может быть устаревшим.
- После записи нельзя сразу читать с реплики, если нужна строгая свежесть (read-after-write проблема).
- Failover требует аккуратности (потеря/расхождение данных при async).
- Реплика не защищает от ошибочного `DELETE` на master (ошибка реплицируется).

```sql
-- На реплике (команды зависят от версии/настроек)
SHOW REPLICA STATUS\G
-- Смотреть: Replica_IO_Running, Replica_SQL_Running, Seconds_Behind_Source
```

## 9. Slow query log и диагностика

`slow_query_log` записывает запросы, которые выполнялись дольше порога (`long_query_time`). Это основной источник кандидатов на оптимизацию.

```sql
-- Проверить настройки
SHOW VARIABLES LIKE 'slow_query_log';
SHOW VARIABLES LIKE 'long_query_time';
SHOW VARIABLES LIKE 'log_queries_not_using_indexes';

-- Включить (на сессию/глобально, зависит от прав)
SET GLOBAL slow_query_log = 'ON';
SET GLOBAL long_query_time = 1; -- секунды
```

### Практический процесс оптимизации

1. Найти медленный запрос в slow log.
2. Посмотреть `EXPLAIN`/`EXPLAIN ANALYZE`.
3. Проверить индексы и форму условия (`DATE(col)`, типы, LIKE).
4. Добавить/изменить индекс или переписать запрос.
5. Проверить результат на реальных данных и метриках.

```sql
-- Пример: ищем последние заказы пользователя
SELECT id, status, created_at
FROM orders
WHERE user_id = 42
ORDER BY created_at DESC
LIMIT 20;

-- Кандидат на индекс
CREATE INDEX idx_orders_user_created ON orders(user_id, created_at);
```

## 10. Мини-шпаргалка для интервью

| Вопрос | Короткий ответ |
|---|---|
| Какой индекс в InnoDB основной? | B-tree |
| Что такое leftmost prefix? | Составной индекс работает слева направо по колонкам |
| Что такое covering index? | Индекс содержит все нужные запросу поля |
| Уровень изоляции по умолчанию? | REPEATABLE READ (InnoDB) |
| Что такое binlog? | Журнал изменений для репликации и восстановления |
| Почему реплика отстаёт? | Нагрузка, сеть, долгие запросы, однопоточное применение (в классической схеме) |
| Чем ловить медленные запросы? | slow_query_log + EXPLAIN |
