# 01. Основы SQL Server и T-SQL

## Зачем это на собеседовании

Для MSSQL-собеседований важно понимать объектную модель SQL Server (база, схема, таблица, представление, процедура), уверенно писать T-SQL и знать практические отличия от "чистого" SQL.

## 1. Объекты SQL Server и схемы

### Основные объекты

| Объект | Назначение | Пример |
|---|---|---|
| Database | Контейнер данных и объектов | `CREATE DATABASE Shop;` |
| Schema | Логическое пространство имён внутри БД | `sales.Orders` |
| Table | Хранение строк данных | `dbo.Users` |
| View | Сохранённый запрос (виртуальная таблица) | `CREATE VIEW ...` |
| Stored Procedure | Сохранённый набор команд | `EXEC dbo.usp_CreateOrder` |
| Function | Возвращает значение/таблицу | scalar/table-valued |
| Trigger | Код, запускаемый на событие | `AFTER INSERT` |
| Index | Ускорение поиска | clustered/nonclustered |
| Synonym | Псевдоним объекта | удобен при интеграциях |

### Схемы (schema)

Схема — не то же самое, что пользователь. Это контейнер объектов внутри БД. По умолчанию часто используют `dbo`.

```sql
CREATE SCHEMA sales AUTHORIZATION dbo;
GO

CREATE TABLE sales.Customers (
    CustomerId INT IDENTITY(1,1) PRIMARY KEY,
    Email      NVARCHAR(255) NOT NULL UNIQUE,
    FullName   NVARCHAR(200) NOT NULL,
    CreatedAt  DATETIME2(3) NOT NULL DEFAULT SYSUTCDATETIME()
);
GO
```

**Зачем схемы:** разделение доменов (`sales`, `hr`), управление правами, порядок в больших БД.

## 2. Типы данных (практический минимум)

| Категория | Типы | Когда использовать | Комментарий |
|---|---|---|---|
| Целые | `TINYINT`, `SMALLINT`, `INT`, `BIGINT` | ID, счётчики | `INT` — самый частый выбор |
| Точные числа | `DECIMAL(p,s)` / `NUMERIC(p,s)` | Деньги, суммы | Точность важнее скорости "в байтах" |
| Денежные | `MONEY`, `SMALLMONEY` | Легаси/специфика | Часто предпочитают `DECIMAL` |
| Плавающие | `REAL`, `FLOAT` | Приближённые вычисления | Не для денег |
| Строки | `CHAR(n)`, `VARCHAR(n)`, `VARCHAR(MAX)` | ASCII/однобайтовые сценарии | `MAX` — осторожно, для больших текстов |
| Unicode-строки | `NCHAR(n)`, `NVARCHAR(n)`, `NVARCHAR(MAX)` | Кириллица, мультиязычность | Для имён/текста в РФ обычно `NVARCHAR` |
| Дата/время | `DATE`, `TIME`, `DATETIME2`, `DATETIMEOFFSET` | Даты/моменты времени | Обычно `DATETIME2`; `DATETIMEOFFSET` если важен часовой пояс |
| Логический | `BIT` | Флаги | 0/1 (и NULL) |
| Идентификаторы | `UNIQUEIDENTIFIER` | GUID | Удобно распределённо, но может фрагментировать clustered index |
| Бинарные | `VARBINARY(n)`, `VARBINARY(MAX)` | Байты/файлы | Часто лучше хранить файл вне БД |
| Полуструктурированные | `XML`, `JSON` (в строках + функции) | Спец. случаи | JSON в SQL Server хранится как текст (`NVARCHAR`) |

```sql
CREATE TABLE dbo.Users (
    UserId      INT IDENTITY(1,1) CONSTRAINT PK_Users PRIMARY KEY,
    Email       NVARCHAR(255) NOT NULL CONSTRAINT UQ_Users_Email UNIQUE,
    FullName    NVARCHAR(200) NOT NULL,
    IsActive    BIT NOT NULL CONSTRAINT DF_Users_IsActive DEFAULT (1),
    Balance     DECIMAL(12,2) NOT NULL CONSTRAINT DF_Users_Balance DEFAULT (0),
    CreatedAt   DATETIME2(3) NOT NULL CONSTRAINT DF_Users_CreatedAt DEFAULT (SYSUTCDATETIME())
);
```

**Совет:** в SQL Server строковые литералы Unicode пишут с префиксом `N`: `N'Иван'`.

## 3. DDL/DML в T-SQL (база)

### DDL

```sql
ALTER TABLE dbo.Users ADD Phone NVARCHAR(30) NULL;
GO

ALTER TABLE dbo.Users ALTER COLUMN FullName NVARCHAR(255) NOT NULL;
GO

DROP TABLE IF EXISTS dbo.TempReport;
GO
```

### DML

```sql
INSERT INTO dbo.Users (Email, FullName)
VALUES (N'a@example.com', N'Alice');

UPDATE dbo.Users
SET IsActive = 0
WHERE Email = N'a@example.com';

DELETE FROM dbo.Users
WHERE IsActive = 0 AND CreatedAt < '2025-01-01';

SELECT UserId, Email, FullName
FROM dbo.Users
WHERE IsActive = 1
ORDER BY CreatedAt DESC
OFFSET 0 ROWS FETCH NEXT 20 ROWS ONLY;
```

### Полезные T-SQL приёмы

```sql
-- Вставка и получение сгенерированных значений
INSERT INTO dbo.Users (Email, FullName)
OUTPUT inserted.UserId, inserted.CreatedAt
VALUES (N'b@example.com', N'Bob');

-- UPDATE + OUTPUT
UPDATE dbo.Users
SET IsActive = 1
OUTPUT deleted.UserId, deleted.IsActive AS OldValue, inserted.IsActive AS NewValue
WHERE UserId = 10;

-- MERGE (использовать осторожно, знать нюансы/ограничения)
MERGE dbo.Users AS t
USING (SELECT N'a@example.com' AS Email, N'Alice Updated' AS FullName) AS s
ON t.Email = s.Email
WHEN MATCHED THEN UPDATE SET FullName = s.FullName
WHEN NOT MATCHED THEN INSERT (Email, FullName) VALUES (s.Email, s.FullName);
```

## 4. SELECT, JOIN, GROUP BY

### Базовый порядок логической обработки (упрощённо)

`FROM/JOIN` -> `WHERE` -> `GROUP BY` -> `HAVING` -> `SELECT` -> `ORDER BY` -> `OFFSET/FETCH`.

Это объясняет, почему алиас из `SELECT` нельзя использовать в `WHERE`.

### JOIN

```sql
CREATE TABLE dbo.Orders (
    OrderId    INT IDENTITY(1,1) PRIMARY KEY,
    UserId     INT NOT NULL,
    Status     NVARCHAR(20) NOT NULL,
    Total      DECIMAL(12,2) NOT NULL,
    CreatedAt  DATETIME2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_Orders_Users FOREIGN KEY (UserId) REFERENCES dbo.Users(UserId)
);
GO

-- INNER JOIN
SELECT u.UserId, u.FullName, o.OrderId, o.Total
FROM dbo.Users u
INNER JOIN dbo.Orders o ON o.UserId = u.UserId;

-- LEFT JOIN + поиск "без заказов"
SELECT u.UserId, u.FullName
FROM dbo.Users u
LEFT JOIN dbo.Orders o ON o.UserId = u.UserId
WHERE o.OrderId IS NULL;

-- Агрегация
SELECT u.UserId, u.FullName,
       COUNT(o.OrderId) AS OrdersCount,
       COALESCE(SUM(o.Total), 0) AS TotalSum
FROM dbo.Users u
LEFT JOIN dbo.Orders o ON o.UserId = u.UserId
GROUP BY u.UserId, u.FullName
HAVING COUNT(o.OrderId) >= 2;
```

### Частая ловушка с LEFT JOIN

Как и в любой SQL-СУБД: фильтр по правой таблице в `WHERE` превращает `LEFT JOIN` во внутреннее соединение. Условие для правой таблицы ставьте в `ON`, если хотите сохранить строки слева.

## 5. CTE (Common Table Expression)

CTE — именованный подзапрос, который улучшает читаемость. Также используется для рекурсивных запросов.

```sql
WITH PaidOrders AS (
    SELECT UserId, SUM(Total) AS PaidTotal
    FROM dbo.Orders
    WHERE Status = N'paid'
    GROUP BY UserId
)
SELECT u.UserId, u.FullName, p.PaidTotal
FROM dbo.Users u
JOIN PaidOrders p ON p.UserId = u.UserId
WHERE p.PaidTotal > 1000;
```

### Рекурсивный CTE (иерархия)

```sql
WITH OrgTree AS (
    SELECT EmployeeId, ManagerId, FullName, 0 AS Lvl
    FROM dbo.Employees
    WHERE ManagerId IS NULL

    UNION ALL

    SELECT e.EmployeeId, e.ManagerId, e.FullName, t.Lvl + 1
    FROM dbo.Employees e
    JOIN OrgTree t ON e.ManagerId = t.EmployeeId
)
SELECT * FROM OrgTree;
```

## 6. Оконные функции (window functions)

Оконные функции считают значение по "окну" строк без схлопывания результата, как это делает `GROUP BY`.

```sql
SELECT
    o.OrderId,
    o.UserId,
    o.Total,
    o.CreatedAt,
    SUM(o.Total) OVER (PARTITION BY o.UserId) AS UserTotal,
    ROW_NUMBER() OVER (PARTITION BY o.UserId ORDER BY o.CreatedAt DESC) AS Rn,
    LAG(o.Total) OVER (PARTITION BY o.UserId ORDER BY o.CreatedAt) AS PrevTotal
FROM dbo.Orders o;
```

| Функция | Зачем |
|---|---|
| `ROW_NUMBER()` | Нумерация строк в окне |
| `RANK()` / `DENSE_RANK()` | Ранги с разной обработкой "ничьих" |
| `SUM() OVER (...)` | Сумма по окну |
| `LAG()` / `LEAD()` | Предыдущее/следующее значение |
| `COUNT() OVER (...)` | Количество строк в окне |

Типовой кейс: "последний заказ каждого пользователя".

```sql
WITH Ranked AS (
    SELECT
        o.*,
        ROW_NUMBER() OVER (PARTITION BY o.UserId ORDER BY o.CreatedAt DESC, o.OrderId DESC) AS rn
    FROM dbo.Orders o
)
SELECT OrderId, UserId, Total, CreatedAt
FROM Ranked
WHERE rn = 1;
```

## 7. Представления, процедуры, функции, триггеры

### View (представление)

```sql
CREATE VIEW sales.vActiveCustomers
AS
SELECT UserId, Email, FullName, CreatedAt
FROM dbo.Users
WHERE IsActive = 1;
GO
```

Представление упрощает доступ и может ограничивать видимые колонки, но не является "автоматическим ускорением".

### Stored Procedure (хранимая процедура)

```sql
CREATE PROCEDURE dbo.usp_CreateOrder
    @UserId INT,
    @Total  DECIMAL(12,2)
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO dbo.Orders (UserId, Status, Total)
    VALUES (@UserId, N'new', @Total);

    SELECT SCOPE_IDENTITY() AS NewOrderId;
END;
GO

-- Вызов
EXEC dbo.usp_CreateOrder @UserId = 1, @Total = 199.90;
```

Плюсы: инкапсуляция логики, права на выполнение без прямого доступа к таблицам, переиспользование. Минусы: бизнес-логика "прячется" в БД, сложнее версионировать.

### Function (функция)

```sql
-- Scalar function
CREATE FUNCTION dbo.fn_GetOrderCount(@UserId INT)
RETURNS INT
AS
BEGIN
    DECLARE @cnt INT;
    SELECT @cnt = COUNT(*) FROM dbo.Orders WHERE UserId = @UserId;
    RETURN @cnt;
END;
GO
```

Важно: scalar UDF могут плохо влиять на производительность (особенно в старых версиях/сценариях). Для наборов строк часто лучше inline table-valued function.

```sql
-- Inline table-valued function
CREATE FUNCTION dbo.fn_UserOrders(@UserId INT)
RETURNS TABLE
AS
RETURN (
    SELECT OrderId, Status, Total, CreatedAt
    FROM dbo.Orders
    WHERE UserId = @UserId
);
GO

SELECT * FROM dbo.fn_UserOrders(1);
```

### Trigger (триггер)

```sql
CREATE TRIGGER dbo.tr_Orders_SetUpdatedAt
ON dbo.Orders
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    -- пример: аудит/реакция на изменение
    INSERT INTO dbo.OrderAudit(OrderId, ChangedAt)
    SELECT i.OrderId, SYSUTCDATETIME()
    FROM inserted i;
END;
GO
```

Триггеры полезны для аудита/инвариантов, но усложняют отладку и могут неожиданно влиять на производительность.

## 8. Частые ошибки на собеседовании

- Путать `NVARCHAR` и `VARCHAR` при работе с Unicode/кириллицей.
- Забывать `N'...'` для Unicode-литералов.
- Использовать `SELECT *` и потом удивляться медленным запросам.
- Считать, что view автоматически ускоряет запрос.
- Писать scalar UDF везде, не думая о производительности.
- Не понимать разницу `WHERE` и `HAVING`.

## Вопросы для самопроверки

1. Чем схема отличается от базы данных?
2. Когда выбирать `NVARCHAR` вместо `VARCHAR`?
3. Для чего нужен CTE и чем он удобнее подзапроса?
4. Что делает `ROW_NUMBER() OVER (PARTITION BY ... ORDER BY ...)`?
5. Чем процедура отличается от функции?
