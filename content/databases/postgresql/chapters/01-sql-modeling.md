# 01. SQL и моделирование данных

## Зачем это на собеседовании

Интервьюер проверяет не только знание синтаксиса, но и умение проектировать схему, которая корректно хранит данные, не ломается при росте и удобно запрашивается.

## 1. Типы данных (практический минимум)

| Категория | Типы | Когда использовать | Комментарий |
|---|---|---|---|
| Целые | `smallint`, `integer`, `bigint` | ID, счётчики, количества | Для ID часто `bigint`/`generated ... identity` |
| Точные числа | `numeric(p,s)` | Деньги, бухгалтерия | Не теряет точность, в отличие от float |
| Плавающие | `real`, `double precision` | Научные/приближённые расчёты | Возможны ошибки округления |
| Строки | `text`, `varchar(n)`, `char(n)` | Имена, email, статусы | В PostgreSQL `text` и `varchar` почти эквивалентны по производительности |
| Дата/время | `date`, `time`, `timestamp`, `timestamptz` | События, аудит | Для времени событий обычно `timestamptz` |
| Логический | `boolean` | Флаги | `true/false/null` |
| UUID | `uuid` | Глобальные идентификаторы | Удобно для распределённых систем |
| JSON | `jsonb`, `json` | Полуструктурированные данные | Почти всегда предпочитать `jsonb` |
| Массивы | `text[]`, `integer[]` и т.д. | Теги, простые списки | Удобно, но иногда лучше отдельная таблица |
| Enum | `create type ... as enum` | Фиксированный набор статусов | Строго, но изменение набора требует миграции |

### Пример DDL с типами

```sql
CREATE TABLE users (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email       text NOT NULL UNIQUE,
    full_name   text NOT NULL,
    is_active   boolean NOT NULL DEFAULT true,
    created_at  timestamptz NOT NULL DEFAULT now(),
    profile     jsonb NOT NULL DEFAULT '{}'::jsonb
);
```

## 2. DDL и DML

### DDL (Data Definition Language) — структура

- `CREATE` — создать объект (таблицу, индекс, схему).
- `ALTER` — изменить объект.
- `DROP` — удалить объект.
- `TRUNCATE` — быстро очистить таблицу.

```sql
ALTER TABLE users ADD COLUMN phone text;
ALTER TABLE users ALTER COLUMN phone SET NOT NULL; -- только если данных нет/все заполнены
DROP TABLE IF EXISTS temp_report;
```

### DML (Data Manipulation Language) — данные

- `INSERT` — вставка.
- `SELECT` — чтение.
- `UPDATE` — изменение.
- `DELETE` — удаление.

```sql
INSERT INTO users (email, full_name)
VALUES ('a@example.com', 'Alice');

UPDATE users
SET is_active = false
WHERE email = 'a@example.com';

DELETE FROM users
WHERE is_active = false AND created_at < now() - interval '1 year';

SELECT id, email FROM users WHERE is_active = true;
```

### Полезные приёмы PostgreSQL

```sql
-- upsert
INSERT INTO users (email, full_name)
VALUES ('a@example.com', 'Alice Updated')
ON CONFLICT (email)
DO UPDATE SET full_name = EXCLUDED.full_name;

-- вернуть изменённые строки
UPDATE users SET is_active = true
WHERE id = 10
RETURNING id, email, is_active;
```

## 3. Ключи и ограничения

| Ограничение | Назначение | Пример |
|---|---|---|
| `PRIMARY KEY` | Уникально идентифицирует строку | `id bigint PRIMARY KEY` |
| `FOREIGN KEY` | Ссылочная целостность | `user_id REFERENCES users(id)` |
| `UNIQUE` | Уникальность значения/набора | `UNIQUE(email)` |
| `NOT NULL` | Запрет пустого значения | `email text NOT NULL` |
| `CHECK` | Проверка условия | `CHECK (amount >= 0)` |
| `DEFAULT` | Значение по умолчанию | `DEFAULT now()` |

### Пример связанной схемы

```sql
CREATE TABLE orders (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id    bigint NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    status     text NOT NULL CHECK (status IN ('new', 'paid', 'shipped', 'cancelled')),
    total      numeric(12,2) NOT NULL CHECK (total >= 0),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE order_items (
    order_id   bigint NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id bigint NOT NULL,
    qty        integer NOT NULL CHECK (qty > 0),
    price      numeric(12,2) NOT NULL CHECK (price >= 0),
    PRIMARY KEY (order_id, product_id)
);
```

### ON DELETE/UPDATE действия

| Действие | Поведение |
|---|---|
| `RESTRICT` / `NO ACTION` | Не дать удалить родителя, если есть дети |
| `CASCADE` | Удалить/обновить дочерние строки автоматически |
| `SET NULL` | Проставить NULL в FK (колонка должна быть nullable) |
| `SET DEFAULT` | Проставить DEFAULT |

На собеседовании полезно добавить: `CASCADE` удобен, но опасен в проде без понимания графа зависимостей.

## 4. Связи между таблицами

| Связь | Как моделировать | Пример |
|---|---|---|
| Один-к-одному (1:1) | FK + `UNIQUE` на FK, либо общий PK | `users` ↔ `user_profiles` |
| Один-ко-многим (1:N) | FK в таблице "многие" | `users` → `orders` |
| Многие-ко-многим (M:N) | Таблица-связка (junction) | `students` ↔ `courses` через `enrollments` |

```sql
CREATE TABLE students (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name text NOT NULL
);

CREATE TABLE courses (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title text NOT NULL UNIQUE
);

CREATE TABLE enrollments (
    student_id bigint REFERENCES students(id) ON DELETE CASCADE,
    course_id  bigint REFERENCES courses(id) ON DELETE CASCADE,
    enrolled_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (student_id, course_id)
);
```

## 5. Нормализация и денормализация

### Нормальные формы (кратко)

| Форма | Суть | Что устраняет |
|---|---|---|
| 1NF | Атомарные значения, нет повторяющихся групп | "Массивы" смыслов в одной ячейке |
| 2NF | 1NF + неключевые атрибуты зависят от всего составного ключа | Частичные зависимости |
| 3NF | 2NF + нет транзитивных зависимостей от неключевых полей | Зависимости "поле зависит от другого неключевого" |
| BCNF | Более строгая 3NF | Аномалии при особых функциональных зависимостях |

### Когда нормализация полезна

- Меньше дублирования.
- Проще поддерживать целостность.
- Обновления безопаснее (нет расхождений копий).

### Когда уместна денормализация

- Тяжёлые отчёты/чтение, где JOIN слишком дорог.
- Предрасчитанные агрегаты (счётчики, витрины).
- Кэширование вычисляемых полей.

Компромисс: денормализация ускоряет чтение, но усложняет запись и консистентность. Нужно явно решать, кто "источник истины" и как синхронизировать данные (триггеры, джобы, транзакции).

## 6. JOIN

### Типы JOIN

| JOIN | Что вернёт |
|---|---|
| `INNER JOIN` | Только совпавшие строки с обеих сторон |
| `LEFT JOIN` | Все строки слева + совпавшие справа (иначе NULL) |
| `RIGHT JOIN` | Все строки справа + совпавшие слева |
| `FULL OUTER JOIN` | Все строки с обеих сторон, несовпавшие добиваются NULL |
| `CROSS JOIN` | Декартово произведение |

```sql
-- пользователи и их заказы (включая пользователей без заказов)
SELECT u.id, u.email, o.id AS order_id, o.total
FROM users u
LEFT JOIN orders o ON o.user_id = u.id;

-- найти пользователей без заказов
SELECT u.id, u.email
FROM users u
LEFT JOIN orders o ON o.user_id = u.id
WHERE o.id IS NULL;
```

### Ловушка с LEFT JOIN и фильтром

```sql
-- НЕПРАВИЛЬНО: условие в WHERE превращает LEFT JOIN в INNER JOIN
SELECT u.id, o.id
FROM users u
LEFT JOIN orders o ON o.user_id = u.id
WHERE o.status = 'paid';

-- ПРАВИЛЬНО: фильтр по правой таблице в ON
SELECT u.id, o.id
FROM users u
LEFT JOIN orders o ON o.user_id = u.id AND o.status = 'paid';
```

## 7. Агрегации, GROUP BY, HAVING

```sql
SELECT u.id, u.email, COUNT(o.id) AS orders_count, COALESCE(SUM(o.total), 0) AS total_sum
FROM users u
LEFT JOIN orders o ON o.user_id = u.id
GROUP BY u.id, u.email
HAVING COUNT(o.id) >= 2
ORDER BY total_sum DESC;
```

- `WHERE` фильтрует строки **до** группировки.
- `HAVING` фильтрует группы **после** агрегации.
- В `SELECT` при `GROUP BY` можно использовать только сгруппированные колонки или агрегатные функции.

## 8. CTE (WITH) и подзапросы

### CTE для читаемости

```sql
WITH paid_orders AS (
    SELECT user_id, SUM(total) AS paid_sum
    FROM orders
    WHERE status = 'paid'
    GROUP BY user_id
)
SELECT u.email, p.paid_sum
FROM users u
JOIN paid_orders p ON p.user_id = u.id
ORDER BY p.paid_sum DESC;
```

### Рекурсивный CTE (иерархии)

```sql
WITH RECURSIVE tree AS (
    SELECT id, parent_id, name, 1 AS depth
    FROM categories
    WHERE parent_id IS NULL
    UNION ALL
    SELECT c.id, c.parent_id, c.name, t.depth + 1
    FROM categories c
    JOIN tree t ON c.parent_id = t.id
)
SELECT * FROM tree;
```

Важно: в PostgreSQL CTE — это не всегда "оптимизационная граница" как раньше; планировщик может инлайнить CTE (зависит от версии/формы). Для материализации можно использовать `MATERIALIZED`/`NOT MATERIALIZED` (когда уместно).

## 9. Оконные функции

Оконные функции считают значение по "окну" строк, не схлопывая результат как `GROUP BY`.

```sql
SELECT
    user_id,
    id AS order_id,
    total,
    SUM(total) OVER (PARTITION BY user_id) AS user_total,
    ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY created_at DESC) AS rn,
    AVG(total) OVER () AS global_avg
FROM orders;
```

| Функция | Для чего |
|---|---|
| `ROW_NUMBER()` | Уникальный номер строки в окне |
| `RANK()` / `DENSE_RANK()` | Ранг с пропусками / без пропусков |
| `LAG()` / `LEAD()` | Предыдущее/следующее значение |
| `SUM() OVER (...)` | Накопительные/партиционные суммы |

### Типовой кейс: последний заказ пользователя

```sql
SELECT user_id, order_id, total
FROM (
    SELECT
        user_id,
        id AS order_id,
        total,
        ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY created_at DESC) AS rn
    FROM orders
) t
WHERE rn = 1;
```

## 10. NULL и трёхзначная логика

- `NULL` означает "неизвестно/нет значения", а не 0 и не пустую строку.
- Сравнение `= NULL` не работает; нужно `IS NULL` / `IS NOT NULL`.
- `NULL` в арифметике даёт `NULL`.
- `COUNT(*)` считает строки, `COUNT(col)` — только не-NULL значения.

```sql
SELECT NULL = NULL;      -- NULL (unknown)
SELECT NULL IS NULL;     -- true
SELECT COALESCE(NULL, 'fallback'); -- 'fallback'
```

## 11. Частые ошибки на собеседовании

- Путают `WHERE` и `HAVING`.
- Забывают про `NULL` в `NOT IN` (может дать неожиданный пустой результат).
- Делают `LEFT JOIN`, а потом фильтруют правую таблицу в `WHERE`.
- Хранят деньги во `float`.
- Используют `timestamp` без таймзоны для бизнес-событий.
- Не задают FK/ограничения, "потому что проверим в коде".

## Краткое резюме

- Модель данных начинается с сущностей, связей и ограничений.
- SQL нужно понимать на уровне семантики (NULL, JOIN, группировка), а не только синтаксиса.
- Нормализация — база; денормализация — осознанный компромисс.
- CTE и оконные функции делают сложные запросы читаемыми и выразительными.
