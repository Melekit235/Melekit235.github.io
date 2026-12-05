# 03. Сервисы и эксплуатация

## 1. RDS (Relational Database Service)

RDS — managed-сервис для реляционных БД (PostgreSQL, MySQL, MariaDB, SQL Server, Oracle, Aurora).

### Что AWS берёт на себя

- Provisioning инфраструктуры.
- Патчи движка (в maintenance window).
- Бэкапы и snapshots (при настройке).
- Мониторинг базовых метрик.
- Опции Multi-AZ / read replicas (зависит от движка/конфигурации).

### Что остаётся на клиенте

- Модель данных и SQL.
- Индексы и производительность запросов.
- Настройки пользователей/доступов в БД.
- Выбор класса инстанса/хранилища.
- Политика бэкапов и проверка восстановления.

### Multi-AZ и Read Replicas

| Механизм | Цель | Особенность |
|---|---|---|
| Multi-AZ | Отказоустойчивость | Синхронная/управляемая реплика в другую AZ, failover |
| Read Replica | Масштабирование чтения | Асинхронная реплика, можно направлять read-запросы |

Важно: read replica — не то же самое, что автоматический HA-failover механизм.

### Когда RDS вместо PostgreSQL на EC2

- Хотите меньше администрирования.
- Нужны быстрые бэкапы/восстановление/патчинг "из коробки".
- Нет требований к низкоуровневому доступу к ОС.

## 2. Lambda

AWS Lambda — serverless-вычисления: код запускается по событию, серверы не администрируете.

### Когда подходит

- Event-driven задачи (S3 upload, SQS, API Gateway, cron/EventBridge).
- Небольшие API/вебхуки.
- Глю-код интеграций, обработка изображений, уведомления.

### Ограничения/нюансы

- Время выполнения ограничено (timeout).
- Холодные старты (особенно для некоторых runtimes/настроек).
- Stateless-модель (состояние хранить снаружи: DynamoDB/S3/RDS и т.д.).
- Ограничения по памяти/пакету/окружению.

### Основные понятия

| Термин | Смысл |
|---|---|
| Handler | Точка входа функции |
| Event | Входные данные от триггера |
| Execution role | IAM-роль, с которой Lambda обращается к другим сервисам |
| Concurrency | Параллельные выполнения |
| Provisioned concurrency | Предпрогретые окружения для снижения cold start |

## 3. CloudWatch

CloudWatch — наблюдаемость (метрики, логи, алерты, дашборды).

### Компоненты

| Компонент | Для чего |
|---|---|
| Metrics | Числовые метрики (CPU, latency, error count) |
| Logs | Логи приложений и сервисов |
| Alarms | Уведомления/действия при порогах |
| Dashboards | Визуализация |
| Events/EventBridge (исторически связанная область) | Реакция на события/расписания |

### Примеры полезных метрик

- EC2: CPUUtilization, StatusCheckFailed.
- ALB: 5XX count, TargetResponseTime, HealthyHostCount.
- RDS: FreeStorageSpace, DatabaseConnections, CPUUtilization.
- Lambda: Errors, Duration, Throttles, Invocations.

### Практика алертов

- Алертить на симптомы, важные для пользователя (5xx, latency, недоступность), а не только на CPU.
- Настроить уведомления (SNS/Slack/почта/incident system).
- Избегать шумных алертов без действия.

## 4. CloudTrail

CloudTrail — аудит API-вызовов в AWS аккаунте (кто, что, когда, откуда).

### Зачем нужен

- Расследование инцидентов безопасности.
- Понимание, кто удалил/изменил ресурс.
- Аудит и compliance.

### Примеры вопросов, на которые отвечает CloudTrail

- Кто удалил Security Group?
- Какая IAM-роль создала S3 bucket?
- С какого IP был вызван `ConsoleLogin`?

CloudWatch ≠ CloudTrail:
- **CloudWatch** — "как работает система" (метрики/логи/алерты).
- **CloudTrail** — "кто что сделал в AWS API" (аудит действий).

## 5. IaC и Terraform (связь с AWS)

IaC (Infrastructure as Code) — описание инфраструктуры кодом.

Преимущества:
- воспроизводимость окружений;
- code review изменений инфраструктуры;
- история в Git;
- меньше ручных ошибок в консоли.

### Terraform в контексте AWS

Terraform использует AWS provider и создаёт ресурсы (VPC, IAM, EC2, RDS и т.д.) декларативно.

```hcl
provider "aws" {
  region = "eu-central-1"
}

resource "aws_s3_bucket" "logs" {
  bucket = "my-app-logs-example"
}
```

Базовый цикл:
1. `terraform init`
2. `terraform plan`
3. `terraform apply`

Важно:
- хранить state безопасно (remote backend, блокировки);
- не хранить секреты в plain text;
- разделять окружения (workspaces/отдельные state/аккаунты).

## 6. Cost basics (основы стоимости)

### Основные источники затрат

| Категория | Примеры |
|---|---|
| Compute | EC2 часы, Lambda invocations/duration, ECS/Fargate |
| Storage | S3 объём/запросы, EBS GB, snapshots |
| Data transfer | Исходящий трафик, меж-AZ/межрегиональные передачи |
| Managed services | RDS, NAT Gateway, Load Balancers, CloudWatch |
| Requests/operations | API-запросы S3, KMS и т.д. |

### Как контролировать расходы

- Включить budgets и алерты.
- Тегировать ресурсы (`owner`, `env`, `project`).
- Выключать dev/stage ресурсы по расписанию.
- Использовать правильные размеры (rightsizing).
- Смотреть Cost Explorer / Cost and Usage Report.
- Чистить неиспользуемые EBS, snapshots, EIP, старые логи.

### Частые сюрпризы в счёте

- NAT Gateway (часы + обработанные GB).
- Меж-AZ трафик.
- Логи/метрики с высоким объёмом.
- Забытые load balancers и EBS volumes.

## 7. Well-Architected Framework (6 столпов)

AWS Well-Architected — набор принципов для проектирования надёжных и эффективных систем.

| Столп | Фокус | Пример вопроса |
|---|---|---|
| Operational Excellence | Эксплуатация, автоматизация, runbooks | Как быстро вы выкатываете и откатываете изменения? |
| Security | IAM, шифрование, аудит, защита данных | Кто имеет доступ и как он ограничен? |
| Reliability | Отказоустойчивость, восстановление | Что будет при падении AZ? |
| Performance Efficiency | Правильный выбор ресурсов | Подходит ли сервис под нагрузку? |
| Cost Optimization | Эффективные затраты | Платим ли мы за неиспользуемое? |
| Sustainability | Эффективное использование ресурсов | Можно ли снизить избыточный compute/storage? |

На интервью не обязательно перечислять идеально, но полезно назвать 4-6 столпов и привести примеры.

## 8. Практический сценарий (как бы вы спроектировали простой сервис)

- Веб-приложение: ALB + EC2/ASG или ECS.
- БД: RDS Multi-AZ.
- Файлы: S3.
- Secrets: Secrets Manager/SSM Parameter Store.
- Логи/метрики: CloudWatch.
- Аудит: CloudTrail.
- Инфраструктура: Terraform.
- Доступ: IAM roles, MFA, least privilege.

## Краткое резюме

- RDS снимает часть операционной нагрузки с БД.
- Lambda подходит для event-driven и коротких задач.
- CloudWatch — про метрики/логи, CloudTrail — про аудит API-действий.
- IaC (Terraform) делает инфраструктуру воспроизводимой.
- Стоимость нужно проектировать и мониторить заранее.
- Well-Architected помогает проверять архитектуру системно.
