# 02. Индексы, планы выполнения, транзакции и обслуживание (MSSQL)

## 1. Clustered и Nonclustered индексы

### Главное отличие

| Свойство | Clustered index | Nonclustered index |
|---|---|---|
| Что хранит | Строки таблицы в отсортированном виде по ключу индекса | Отдельная структура: ключ индекса + указатель на строку |
| Сколько на таблицу | 1 | Много (в пределах лимитов SQL Server) |
| Аналогия | Отсортированная книга | Оглавление/указатель |
| Когда используется | Диапазоны, сортировка, поиск по ключу кластеризации | Точечные/селективные запросы по другим колонкам |

В SQL Server таблица с clustered index называется **clustered table**. Таблица без него — **heap**.

```sql
-- Clustered index обычно создаётся на PK
CREATE TABLE dbo.Orders (
    OrderId    INT IDENTITY(1,1) NOT NULL,
    UserId     INT NOT NULL,
    Status     NVARCHAR(20) NOT NULL,
    CreatedAt  DATETIME2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
    Total      DECIMAL(12,2) NOT NULL,
    CONSTRAINT PK_Orders PRIMARY KEY CLUSTERED (OrderId)
);

-- Nonclustered index для поиска по UserId
CREATE NONCLUSTERED INDEX IX_Orders_UserId
ON dbo.Orders(UserId);
```

### Как выбирать ключ clustered index

Хороший ключ обычно:
- узкий (мало байт),
- уникальный,
- монотонно растущий (например, `IDENTITY`),
- стабильный (редко меняется).

Плохие кандидаты: длинные строки, часто изменяемые колонки, случайные GUID (могут вызвать фрагментацию/вставки "в середину").

## 2. INCLUDE и покрывающие индексы

`INCLUDE` добавляет неключевые колонки в листовой уровень nonclustered индекса. Это помогает сделать индекс покрывающим без увеличения/усложнения ключа.

```sql
-- Запрос
SELECT Status, CreatedAt, Total
FROM dbo.Orders
WHERE UserId = @UserId
ORDER BY CreatedAt DESC;

-- Покрывающий индекс: ключ + include
CREATE NONCLUSTERED INDEX IX_Orders_UserId_CreatedAt
ON dbo.Orders(UserId, CreatedAt DESC)
INCLUDE (Status, Total);
```

| Вариант | Когда использовать |
|---|---|
| Колонка в ключе индекса | Нужна для поиска/соединения/сортировки |
| Колонка в INCLUDE | Нужна только "в выдаче" (SELECT), чтобы избежать лишнего lookup |

**Плюс:** меньше чтений (можно убрать Key Lookup).  
**Минус:** индекс занимает больше места и замедляет вставки/обновления.

## 3. Execution plans (планы выполнения)

Execution plan показывает, как SQL Server выполняет запрос: какие операторы использует, сколько строк ожидает/читает, где дорого.

### Как смотреть

- В SSMS: "Actual Execution Plan" (Ctrl+M / кнопка) или "Estimated Execution Plan".
- Сравнивайте **Estimated** и **Actual** rows: большое расхождение часто указывает на проблемы со статистикой/кардинальностью.

### Важные операторы

| Оператор | Что означает | Комментарий |
|---|---|---|
| Index Seek | Точечный/диапазонный поиск по индексу | Обычно хорошо для селективных условий |
| Index Scan | Просмотр индекса целиком/широко | Не всегда плохо, но подозрительно на больших таблицах |
| Table Scan | Просмотр heap-таблицы | Часто признак отсутствия подходящего индекса |
| Key Lookup | Дозабор колонок из clustered table по найденным ключам | Сигнал: подумать о covering index |
| Nested Loops | Цикл по строкам внешнего набора | Хорош при малых наборах + индексах |
| Hash Match | Хэш-соединение/агрегация | Часто на больших наборах без удобной сортировки |
| Sort | Сортировка | Может быть дорогой; иногда убирается индексом |

### Пример диагностики

```sql
-- Проверить план
SET STATISTICS IO ON;
SET STATISTICS TIME ON;

SELECT OrderId, Status, CreatedAt, Total
FROM dbo.Orders
WHERE UserId = 42
ORDER BY CreatedAt DESC;
```

Если видите `Index Seek` + `Key Lookup`, часто помогает индекс с `INCLUDE`:

```sql
CREATE NONCLUSTERED INDEX IX_Orders_UserId_CreatedAt_Cover
ON dbo.Orders(UserId, CreatedAt DESC)
INCLUDE (Status, Total);
```

### Что ещё смотреть

- Предупреждения о неявном преобразовании типа (implicit conversion).
- Missing index hints (подсказка, но не истина в последней инстанции).
- Толстые стрелки (много строк) и дорогостоящие Sort/Hash.

## 4. Транзакции и уровни изоляции

### Транзакция

```sql
BEGIN TRY
    BEGIN TRAN;

    UPDATE dbo.Accounts SET Balance = Balance - 100 WHERE AccountId = 1;
    UPDATE dbo.Accounts SET Balance = Balance + 100 WHERE AccountId = 2;

    COMMIT TRAN;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRAN;
    THROW; -- пробросить ошибку
END CATCH;
```

### ACID (кратко)

| Свойство | Смысл |
|---|---|
| Atomicity | Всё или ничего |
| Consistency | Ограничения и правила сохраняются |
| Isolation | Параллельные транзакции не ломают результат |
| Durability | После COMMIT результат сохранён |

### Уровни изоляции в SQL Server

| Уровень | Что защищает / что возможно | Комментарий |
|---|---|---|
| READ UNCOMMITTED | Dirty read возможен | Быстро, но грязные данные |
| READ COMMITTED | Dirty read нет; non-repeatable/phantom возможны | По умолчанию в SQL Server |
| REPEATABLE READ | Non-repeatable read нет; phantom возможен | Держит блокировки на чтённых строках |
| SNAPSHOT | Чтение согласованного снимка (row versioning) | Меньше блокировок чтения |
| SERIALIZABLE | Максимальная изоляция | Больше блокировок, меньше конкуренции |

```sql
SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
BEGIN TRAN;
SELECT * FROM dbo.Orders WHERE UserId = 42;
COMMIT;
```

**Важно:** SQL Server по умолчанию использует `READ COMMITTED` (не `REPEATABLE READ`, как InnoDB).

## 5. Блокировки и дедлоки

### Базовые типы блокировок

| Блокировка | Смысл |
|---|---|
| Shared (S) | Чтение |
| Exclusive (X) | Изменение |
| Update (U) | Промежуточная для обновления (уменьшает риск дедлока) |
| Intent (IS/IX/IU) | Намерения на уровне страницы/таблицы |

Блокировки могут браться на уровне строки, страницы, таблицы (зависит от движка/оптимизатора).

### Дедлок

Дедлок возникает, когда две сессии ждут ресурсы друг друга.

```text
Сессия A держит X на строке 1 и ждёт строку 2
Сессия B держит X на строке 2 и ждёт строку 1
SQL Server выбирает "victim" и откатывает её транзакцию
```

Как снижать риск:
- Одинаковый порядок доступа к объектам.
- Короткие транзакции.
- Правильные индексы (меньше сканирования = меньше блокировок).
- Не держать открытую транзакцию во время ожидания пользователя/внешнего вызова.
- Повторять транзакцию при deadlock victim (код ошибки 1205).

### Диагностика

- Extended Events session `system_health` (deadlock graph).
- `sp_whoisactive` (сообщество) / DMV (`sys.dm_exec_requests`, `sys.dm_tran_locks`).
- Логи SQL Agent/alerts.

## 6. Бэкапы и восстановление

### Основные типы бэкапов

| Тип | Что содержит | Для чего |
|---|---|---|
| Full | Полная копия БД | База цепочки восстановления |
| Differential | Изменения с последнего full | Ускоряет восстановление |
| Transaction Log | Журнал транзакций | Point-in-time restore, минимизация потерь |

```sql
-- Пример (пути условные)
BACKUP DATABASE Shop
TO DISK = 'D:\backups\Shop_full.bak'
WITH INIT, COMPRESSION, STATS = 10;

BACKUP DATABASE Shop
TO DISK = 'D:\backups\Shop_diff.bak'
WITH DIFFERENTIAL, COMPRESSION, STATS = 10;

BACKUP LOG Shop
TO DISK = 'D:\backups\Shop_log.trn'
WITH COMPRESSION, STATS = 10;
```

### Модели восстановления (recovery model)

| Модель | Особенность | Когда использовать |
|---|---|---|
| SIMPLE | Лог автоматически усечается, point-in-time невозможен | Небольшие/не критичные БД, допустима потеря изменений с последнего full/diff |
| FULL | Нужны регулярные log backup, возможен point-in-time | Продакшн с требованиями к минимальной потере данных |
| BULK_LOGGED | Компромисс для bulk-операций | Специальные сценарии, требует понимания рисков |

### Восстановление (идея)

```sql
-- Последовательность (упрощённо): FULL -> DIFF -> LOG... (с NORECOVERY) -> последний RESTORE WITH RECOVERY
RESTORE DATABASE Shop FROM DISK = 'D:\backups\Shop_full.bak' WITH NORECOVERY;
RESTORE DATABASE Shop FROM DISK = 'D:\backups\Shop_diff.bak' WITH NORECOVERY;
RESTORE LOG      Shop FROM DISK = 'D:\backups\Shop_log.trn'  WITH RECOVERY;
```

**На интервью:** бэкап, который ни разу не восстанавливали на тесте, нельзя считать надёжным.

## 7. Maintenance (обслуживание)

### Что обычно входит

- Проверка целостности: `DBCC CHECKDB`.
- Обслуживание индексов/статистики.
- Очистка старых бэкапов и history.
- Мониторинг места на диске и роста файлов.

```sql
-- Проверка целостности
DBCC CHECKDB (Shop) WITH NO_INFOMSGS, ALL_ERRORMSGS;

-- Обновление статистики
UPDATE STATISTICS dbo.Orders;

-- Пример перестроения индекса
ALTER INDEX IX_Orders_UserId ON dbo.Orders REBUILD;
```

### Фрагментация индексов (практика)

| Уровень (примерно) | Действие |
|---|---|
| Низкая | Обычно ничего |
| Средняя | `REORGANIZE` (онлайн, легче) |
| Высокая | `REBUILD` (тяжелее, но эффективнее) |

Конкретные пороги зависят от среды и политики; важно не делать "REBUILD всего по расписанию" без понимания нагрузки.

### Статистика

Оптимизатор опирается на статистику по распределению данных. Устаревшая статистика = плохие оценки строк = плохой план.

## 8. SQL Agent (кратко)

SQL Server Agent — встроенный планировщик задач SQL Server.

| Понятие | Что это |
|---|---|
| Job | Набор шагов (backup, maintenance, ETL и т.д.) |
| Step | Конкретное действие (T-SQL, PowerShell, SSIS и др.) |
| Schedule | Расписание запуска |
| Alert/Operator | Оповещения об ошибках/событиях |

Типовые задачи для Agent:
- ночные full backup и частые log backup;
- `DBCC CHECKDB`;
- обновление статистики / обслуживание индексов;
- очистка старых бэкапов;
- запуск ETL/отчётов.

## 9. Мини-шпаргалка

| Вопрос | Короткий ответ |
|---|---|
| Сколько clustered индексов у таблицы? | Один |
| Что делает INCLUDE? | Добавляет колонки в лист nonclustered индекса для покрытия запроса |
| Что такое Key Lookup? | Дозабор колонок из базовой таблицы после index seek |
| Уровень изоляции по умолчанию? | READ COMMITTED |
| Как сделать point-in-time restore? | FULL recovery model + цепочка full/diff/log backup |
| Чем занимается SQL Agent? | Планирует и запускает jobs (backup, maintenance, ETL) |
