# 02. Terraform: state, модули и интервью

## 1. State — что это и почему важно

**State** (`terraform.tfstate`) — карта соответствия ресурсов в коде и реальных объектов в инфраструктуре.

В state хранится:
- ID ресурсов;
- зависимости;
- атрибуты (включая чувствительные значения!).

Проблемы без правильного state:
- Terraform "не знает", чем управляет;
- дублирование/удаление ресурсов;
- конфликты в команде.

**Не коммитить state в Git.**

---

## 2. Remote backend и locking

Локальный state плох для команды. Используй remote backend.

Пример (S3 + DynamoDB lock):
```hcl
terraform {
  backend "s3" {
    bucket         = "my-tf-state"
    key            = "prod/network/terraform.tfstate"
    region         = "eu-central-1"
    dynamodb_table = "terraform-locks"
    encrypt        = true
  }
}
```

Зачем locking: не дать двум `apply` одновременно сломать state.

Команды:
```bash
terraform init
terraform init -reconfigure
terraform init -migrate-state
```

---

## 3. Workspaces

Workspace = отдельный state в рамках одного backend/config.

```bash
terraform workspace list
terraform workspace new dev
terraform workspace select prod
terraform workspace show
```

Плюсы: быстро разделить состояния.
Минусы: легко перепутать workspace; плохо масштабируется для сильно разных окружений.

Часто лучше: отдельные папки/env + отдельные tfvars/backend key.

---

## 4. Drift и операции со state

**Drift** — реальность изменилась вручную, а код/state нет.

Диагностика:
```bash
terraform plan
```

Полезные команды:
```bash
terraform state list
terraform state show <addr>
terraform state mv <src> <dst>      # переименование/перемещение в state
terraform state rm <addr>           # убрать из state (объект остаётся в облаке)
terraform import <addr> <id>        # импорт существующего ресурса
```

`state mv/rm/import` — опасные операции: делать осторожно, с backup state.

---

## 5. Модули

**Module** — переиспользуемый блок Terraform-кода.

Структура:
```text
modules/network/
  main.tf
  variables.tf
  outputs.tf
```

Вызов:
```hcl
module "network" {
  source = "../../modules/network"

  project = var.project
  env     = var.env
  cidr    = "10.0.0.0/16"
}
```

Использование output:
```hcl
subnet_id = module.network.public_subnet_id
```

### Версионирование модулей

```hcl
module "vpc" {
  source  = "terraform-aws-modules/vpc/aws"
  version = "5.8.1"
}
```

Для git:
```hcl
source = "git::https://github.com/org/tf-modules.git//vpc?ref=v1.2.0"
```

---

## 6. Окружения (dev/stage/prod)

### Вариант A: папки по окружениям (понятно и безопасно)

```text
envs/dev/
envs/stage/
envs/prod/
modules/...
```

Плюсы: явные различия, отдельные backend/state, меньше риска применить не туда.

### Вариант B: workspaces + tfvars

Плюсы: меньше дублирования. Минусы: выше риск путаницы.

Для собеса хороший ответ: "для простых кейсов workspaces ок, но для прод-разделения чаще предпочитают отдельные стейты/папки/pipelines".

---

## 7. Secrets и безопасность

- не хранить секреты в `.tf` и обычных tfvars в Git;
- использовать переменные окружения/secret manager/CI secrets;
- помнить, что sensitive может всё равно попасть в state;
- ограничивать доступ к backend;
- включить encryption at rest.

```hcl
variable "db_password" {
  type      = string
  sensitive = true
}
```

`sensitive = true` скрывает значение в выводах, но не решает проблему хранения в state полностью.

---

## 8. Terraform в CI/CD

Типовой flow:
```text
fmt -> validate -> tflint/tfsec/checkov -> plan -> manual review -> apply
```

Практики:
- `plan` на PR (как комментарий/артефакт);
- `apply` только из защищённой ветки;
- отдельные credentials на окружение;
- remote state + locking;
- policy-as-code (OPA/Sentinel) по зрелости.

---

## 9. Типовые ошибки

| Ошибка | Последствие | Что делать |
|---|---|---|
| State в Git | конфликты, утечки | remote backend + lock |
| Ручные правки в консоли | drift | менять через Terraform |
| Один state на всё | большой blast radius | разделять по окружениям/компонентам |
| Нет review плана | случайное удаление | plan review в PR |
| Секреты в tfvars | утечка | secret manager/CI secrets |
| Слишком общий модуль | сложно поддерживать | маленькие понятные модули |

---

## Вопросы на собеседовании

1. **Что такое Terraform state?**  
   Файл/хранилище сопоставления ресурсов Terraform с реальными объектами; нужен для планирования и изменений.

2. **Почему нельзя хранить state в Git?**  
   Нет locking, риск конфликтов и утечки чувствительных данных.

3. **Зачем remote backend и locking?**  
   Совместная работа, централизованный state, защита от параллельных `apply`.

4. **Что такое drift?**  
   Расхождение между кодом/state и реальной инфраструктурой (часто из-за ручных изменений).

5. **`terraform import` vs `state rm`?**  
   `import` добавляет существующий объект под управление Terraform. `state rm` перестаёт управлять объектом, но не удаляет его в облаке.

6. **Когда workspaces недостаточно?**  
   Когда окружения сильно различаются, нужны отдельные доступы/pipeline/границы blast radius — лучше отдельные директории и state.

7. **Зачем модули?**  
   Переиспользование, стандартизация, уменьшение дублирования.

8. **Как безопасно работать с секретами?**  
   Не в Git; через secret manager/CI env, ограничение доступа к state, sensitive variables.

9. **Что делает `plan -out`?**  
   Сохраняет план в файл; `apply tfplan` применит именно этот план.

10. **Как организовать Terraform в команде?**  
   Модули, remote state+lock, PR с plan, code review, защищённый apply, разделение окружений.