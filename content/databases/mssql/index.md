# Microsoft SQL Server (MSSQL): руководство для собеседования

Microsoft SQL Server — реляционная СУБД от Microsoft, широко используемая в корпоративных системах, .NET-стеке и BI-нагрузках. Этот раздел — самодостаточная подготовка к собеседованию: объекты SQL Server, T-SQL, индексы, планы выполнения, транзакции, обслуживание и вопросы.

## Как пользоваться

- Читайте главы по порядку: основы T-SQL, затем индексы/планы/обслуживание.
- Обращайте внимание на примеры T-SQL и таблицы сравнения.
- Перед интервью пройдитесь по главе Q&A.

## Главы

1. [Основы SQL Server и T-SQL](./chapters/01-basics-tsql.md) — объекты и схемы, типы данных, SELECT/JOIN/CTE/window, процедуры/функции/представления/триггеры.
2. [Индексы, планы, транзакции и обслуживание](./chapters/02-indexes-maintenance.md) — clustered/nonclustered, include, execution plans, locks/deadlocks, backup, maintenance, SQL Agent.
3. [Вопросы и ответы для собеседования](./chapters/03-interview.md) — 30+ практических Q&A с короткими объяснениями.

## Ключевые темы, которые стоит уметь объяснить

| Тема | Что ожидают услышать |
|---|---|
| Архитектура | База, схема, таблица, представление, процедура, роль |
| T-SQL | JOIN, CTE, оконные функции, отличия от ANSI SQL |
| Индексы | Clustered vs nonclustered, include, covering, fragmentation |
| Планы | Как читать execution plan, seek vs scan, key lookup |
| Транзакции | ACID, isolation levels, блокировки, дедлоки |
| Эксплуатация | Backup/restore, maintenance plans, SQL Agent jobs |

## Мини-чеклист перед интервью

- Могу объяснить разницу clustered и nonclustered индекса.
- Понимаю, что такое execution plan и почему появляется key lookup.
- Знаю отличия `DELETE`, `TRUNCATE`, `DROP`.
- Могу рассказать про уровни изоляции и дедлоки.
- Понимаю базовую стратегию backup/restore.
