# AWS: руководство для собеседования

Раздел покрывает базовые сервисы и концепции AWS, которые чаще всего спрашивают на интервью: IAM, сеть, compute, storage, managed-сервисы, наблюдаемость, безопасность и стоимость.

## Как пользоваться

- Начните с IAM и модели ответственности — это фундамент.
- Затем разберите сеть и базовые сервисы (VPC, EC2, S3).
- После этого переходите к операциям: мониторинг, IaC, стоимость, архитектурные принципы.

## Главы

1. [IAM и основы облака](./chapters/01-iam-basics.md) — регионы/AZ, Shared Responsibility, IAM users/groups/roles/policies, MFA, least privilege.
2. [Сеть, compute и storage](./chapters/02-network-compute-storage.md) — VPC, подсети, маршрутизация, IGW/NAT, SG/NACL, EC2, S3/EBS/EFS, ELB/ASG.
3. [Сервисы и эксплуатация](./chapters/03-services-operations.md) — RDS, Lambda, CloudWatch, CloudTrail, IaC/Terraform, cost basics, Well-Architected.
4. [Вопросы и ответы для собеседования](./chapters/04-interview.md) — 30+ практических Q&A.

## Что важно уметь объяснить

| Тема | Ожидание на интервью |
|---|---|
| IAM | Разница user/role/policy, least privilege, MFA |
| Сеть | Public/private subnet, NAT vs IGW, SG vs NACL |
| Compute/Storage | Когда EC2, когда S3/EBS/EFS |
| Надёжность | Multi-AZ, health checks, autoscaling |
| Операции | Мониторинг, аудит, IaC, контроль затрат |

## Мини-чеклист

- Понимаю Shared Responsibility Model.
- Могу нарисовать словами базовую VPC (public/private subnets).
- Знаю разницу Security Group и NACL.
- Могу объяснить, когда роль лучше access key.
- Понимаю базовые источники затрат в AWS.
