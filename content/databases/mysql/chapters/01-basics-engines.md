# 01. Основы MySQL, движки и SQL

## Зачем это на собеседовании

На интервью обычно проверяют базу: чем MySQL отличается от других СУБД, какой движок выбрать, как писать корректный SQL и как понять, почему запрос медленный.

## 1. MySQL vs PostgreSQL (кратко)

| Критерий | MySQL | PostgreSQL |
|---|---|---|
| Фокус | Простота, скорость в типовых web-нагрузках, широкая распространённость | Строгая SQL-совместимость, расширяемость, сложные запросы |
| Движки хранения | Есть выбор (InnoDB, MyISAM и др.), фактически стандарт — InnoDB | Единый движок хранения |
| Типы/расширения | Базовый набор, JSON есть | Богатые типы (`jsonb`, массивы, range, гео и др.), расширения |
| Репликация | Binlog-based (logical/row/mixed), удобно и привычно | Streaming + logical replication, мощная экосистема |
| Поведение по умолчанию | Исторически было более "мягким" (зависит от SQL mode) | Более строгий по умолчанию |
| Когда часто выбирают | Веб-приложения, LAMP/LEMP, простые CRUD-сервисы | Сложная аналитика в OLTP, гео, расширенные типы, строгая целостность |

**Как отвечать на интервью:** "Обе СУБД зрелые. MySQL часто выбирают за простоту и привычность в web-стеках; PostgreSQL — за богатые возможности SQL/типов и расширяемость. Конкретный выбор зависит от команды, нагрузки и требований."

## 2. Движки хранения: InnoDB и MyISAM

### Сравнение

| Свойство | InnoDB | MyISAM |
|---|---|---|
| Транзакции | Да (ACID) | Нет |
| Блокировки | Строчные (row-level) | Табличные (table-level) |
| Внешние ключи (FK) | Да | Нет |
| Crash recovery | Надёжное восстановление (redo/undo logs) | Слабее, риск повреждений после сбоя |
| MVCC | Да | Нет |
| Полнотекстовый индекс | Да (современные MySQL) | Да (исторически раньше) |
| Типичное применение | Почти все OLTP-приложения | Устаревшие/специфические случаи, редко для нового проекта |

### Почему InnoDB — по умолчанию

- Поддерживает транзакции (`COMMIT`/`ROLLBACK`).
- Строчные блокировки дают лучшую конкуррентность при записи.
- Поддерживает внешние ключи и ограничения целостности.
- Лучше переживает сбои.

**На интервью:** "Для нового проекта почти всегда выбираю InnoDB. MyISAM сегодня — легаси."

```sql
-- Проверить движок таблицы
SHOW TABLE STATUS LIKE 'orders'\G

-- Создать таблицу с явным движком
CREATE TABLE orders (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    total DECIMAL(12,2) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
```

## 3. Типы данных (практический минимум)

| Категория | Типы | Когда использовать | Комментарий |
|---|---|---|---|
| Целые | `TINYINT`, `SMALLINT`, `INT`, `BIGINT` | ID, счётчики, статусы | `INT UNSIGNED` для неотрицательных |
| Точные числа | `DECIMAL(p,s)` | Деньги, суммы | Не использовать `FLOAT/DOUBLE` для денег |
| Плавающие | `FLOAT`, `DOUBLE` | Приближённые расчёты | Возможны ошибки округления |
| Строки | `CHAR(n)`, `VARCHAR(n)`, `TEXT` | Имена, email, описания | `VARCHAR` для переменной длины, `CHAR` для фиксированной |
| Дата/время | `DATE`, `TIME`, `DATETIME`, `TIMESTAMP` | Даты событий | `TIMESTAMP` хранит момент во времени (UTC-семантика), диапазон меньше |
| Логический | `BOOLEAN` / `TINYINT(1)` | Флаги | В MySQL это синонимы |
| Бинарные | `BINARY`, `VARBINARY`, `BLOB` | Файлы/байты | Обычно файлы хранят вне БД, в БД — метаданные |
| JSON | `JSON` | Полуструктурированные данные | Удобно, но не заменяет нормальную схему |
| Enum/Set | `ENUM`, `SET` | Фиксированный список | Удобно, но изменение списка = ALTER TABLE |

### Пример

```sql
CREATE TABLE users (
    id          BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    email       VARCHAR(255) NOT NULL UNIQUE,
    full_name   VARCHAR(200) NOT NULL,
    age         TINYINT UNSIGNED NULL,
    balance     DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    profile     JSON NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
```

**Важно:** для текста и emoji используйте `utf8mb4` (а не старый `utf8` в MySQL, который на самом деле 3-байтовый).

## 4. DDL и DML

### DDL — структура данных

- `CREATE` — создать объект.
- `ALTER` — изменить.
- `DROP` — удалить.
- `TRUNCATE` — быстро очистить таблицу.

```sql
ALTER TABLE users ADD COLUMN phone VARCHAR(30) NULL;
ALTER TABLE users MODIFY COLUMN full_name VARCHAR(255) NOT NULL;
CREATE INDEX idx_users_created_at ON users(created_at);
DROP INDEX idx_users_created_at ON users;
```

### DML — данные

```sql
INSERT INTO users (email, full_name, age)
VALUES ('a@example.com', 'Alice', 25);

UPDATE users
SET is_active = FALSE
WHERE email = 'a@example.com';

DELETE FROM users
WHERE is_active = FALSE AND created_at < '2025-01-01';

SELECT id, email, full_name
FROM users
WHERE is_active = TRUE
ORDER BY created_at DESC
LIMIT 20;
```

### Полезные приёмы MySQL

```sql
-- Вставка нескольких строк
INSERT INTO users (email, full_name) VALUES
('b@example.com', 'Bob'),
('c@example.com', 'Carol');

-- Upsert (MySQL)
INSERT INTO users (email, full_name)
VALUES ('a@example.com', 'Alice Updated')
ON DUPLICATE KEY UPDATE full_name = VALUES(full_name);

-- INSERT ... SELECT
INSERT INTO archive_users (id, email, full_name)
SELECT id, email, full_name FROM users WHERE is_active = FALSE;
```

## 5. Ограничения (constraints)

| Ограничение | Назначение | Пример |
|---|---|---|
| `PRIMARY KEY` | Уникальный идентификатор строки | `id BIGINT PRIMARY KEY` |
| `FOREIGN KEY` | Ссылочная целостность | `FOREIGN KEY (user_id) REFERENCES users(id)` |
| `UNIQUE` | Уникальность | `UNIQUE(email)` |
| `NOT NULL` | Запрет NULL | `email VARCHAR(255) NOT NULL` |
| `CHECK` | Проверка условия (MySQL 8.0+) | `CHECK (age >= 0)` |
| `DEFAULT` | Значение по умолчанию | `DEFAULT CURRENT_TIMESTAMP` |

```sql
CREATE TABLE orders (
    id         BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    user_id    BIGINT UNSIGNED NOT NULL,
    status     VARCHAR(20) NOT NULL DEFAULT 'new',
    total      DECIMAL(12,2) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users(id),
    CONSTRAINT chk_orders_total CHECK (total >= 0),
    CONSTRAINT chk_orders_status CHECK (status IN ('new','paid','shipped','cancelled'))
) ENGINE=InnoDB;
```

## 6. JOIN: как соединять таблицы

Тестовые данные (мысленно): `users` (id, name), `orders` (id, user_id, total).

| Тип JOIN | Что вернёт | Когда использовать |
|---|---|---|
| `INNER JOIN` | Только совпавшие строки | Нужны только пары, где есть связь |
| `LEFT JOIN` | Все строки слева + совпадения справа (иначе NULL) | Все пользователи, даже без заказов |
| `RIGHT JOIN` | Все строки справа + совпадения слева | Редко; обычно переписывают в LEFT JOIN |
| `CROSS JOIN` | Декартово произведение | Генерация комбинаций (осторожно) |
| `SELF JOIN` | Соединение таблицы с самой собой | Иерархии, сравнение строк одной таблицы |

```sql
-- INNER JOIN: только пользователи с заказами
SELECT u.id, u.full_name, o.id AS order_id, o.total
FROM users u
INNER JOIN orders o ON o.user_id = u.id;

-- LEFT JOIN: все пользователи, даже без заказов
SELECT u.id, u.full_name, o.id AS order_id
FROM users u
LEFT JOIN orders o ON o.user_id = u.id
ORDER BY u.id;

-- Найти пользователей БЕЗ заказов
SELECT u.id, u.full_name
FROM users u
LEFT JOIN orders o ON o.user_id = u.id
WHERE o.id IS NULL;

-- Агрегация + JOIN
SELECT u.id, u.full_name, COUNT(o.id) AS orders_count, COALESCE(SUM(o.total), 0) AS total_sum
FROM users u
LEFT JOIN orders o ON o.user_id = u.id
GROUP BY u.id, u.full_name
HAVING COUNT(o.id) >= 2;
```

### Частая ловушка

Фильтр по правой таблице в `WHERE` после `LEFT JOIN` превращает его в фактический `INNER JOIN`:

```sql
-- Плохо (теряет смысл LEFT JOIN): 
SELECT u.id, o.id
FROM users u
LEFT JOIN orders o ON o.user_id = u.id
WHERE o.status = 'paid';

-- Правильно: условие в ON или явный INNER JOIN
SELECT u.id, o.id
FROM users u
LEFT JOIN orders o ON o.user_id = u.id AND o.status = 'paid';
```

## 7. Базовые запросы, которые спрашивают

```sql
-- DISTINCT
SELECT DISTINCT status FROM orders;

-- BETWEEN / IN / LIKE
SELECT * FROM orders WHERE created_at BETWEEN '2026-01-01' AND '2026-12-31';
SELECT * FROM orders WHERE status IN ('new', 'paid');
SELECT * FROM users WHERE email LIKE '%@example.com';

-- NULL: использовать IS NULL / IS NOT NULL
SELECT * FROM users WHERE phone IS NULL;

-- ORDER BY + LIMIT/OFFSET (пагинация)
SELECT id, email FROM users ORDER BY id DESC LIMIT 20 OFFSET 40;
```

## 8. EXPLAIN basics

`EXPLAIN` показывает, как MySQL планирует выполнять запрос: какие индексы используются, сколько строк будет просмотрено, есть ли сортировка/временные таблицы.

```sql
EXPLAIN SELECT u.id, u.full_name
FROM users u
JOIN orders o ON o.user_id = u.id
WHERE u.email = 'a@example.com';
```

### На что смотреть в первую очередь

| Поле EXPLAIN | Что значит | Хорошо / плохо |
|---|---|---|
| `type` | Тип доступа | Хорошо: `const`, `eq_ref`, `ref`, `range`. Плохо: `ALL` (full scan) |
| `possible_keys` | Какие индексы могли подойти | Пусто при фильтре — сигнал проверить индекс |
| `key` | Какой индекс реально выбран | `NULL` — индекс не используется |
| `rows` | Оценка числа просматриваемых строк | Чем меньше, тем лучше (оценка, не факт) |
| `filtered` | Доля строк после фильтра | Низкое значение при большом rows — плохо |
| `Extra` | Доп. информация | Плохо: `Using filesort`, `Using temporary`. Хорошо: `Using index` |

```sql
-- Более подробный вариант (MySQL 8.0+)
EXPLAIN ANALYZE SELECT * FROM orders WHERE user_id = 42;
```

`EXPLAIN ANALYZE` реально выполняет запрос и показывает фактическое время/строки (использовать осторожно на тяжёлых запросах).

### Типичный пример проблемы

```sql
-- Нет индекса по status -> возможен type=ALL
EXPLAIN SELECT * FROM orders WHERE status = 'paid';

-- Добавляем индекс
CREATE INDEX idx_orders_status ON orders(status);

-- Проверяем снова: ожидаем type=ref/range
EXPLAIN SELECT * FROM orders WHERE status = 'paid';
```

## 9. Частые ошибки

- Использовать `FLOAT/DOUBLE` для денег вместо `DECIMAL`.
- Хранить даты как строки.
- Делать `SELECT *` без необходимости (лишние данные, хуже покрывающие индексы).
- Забывать про индексы на FK/колонках фильтрации.
- Сравнивать `NULL` через `=` вместо `IS NULL`.
- Использовать MyISAM для транзакционных данных.

## Вопросы для самопроверки

1. Почему для денег нужен `DECIMAL`, а не `DOUBLE`?
2. Чем `INNER JOIN` отличается от `LEFT JOIN`?
3. Почему `WHERE o.status = ...` после `LEFT JOIN` может "сломать" join?
4. Что означает `type=ALL` в `EXPLAIN`?
5. Почему InnoDB выбирают по умолчанию?
