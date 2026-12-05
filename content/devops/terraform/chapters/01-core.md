# 01. Terraform: основы

## 1. Основной workflow

```bash
terraform init      # скачать провайдеры, настроить backend
terraform fmt       # форматирование
terraform validate  # базовая валидация
terraform plan      # что изменится
terraform apply     # применить
terraform destroy   # удалить (осторожно)
```

Полезные флаги:
```bash
terraform plan -out=tfplan
terraform apply tfplan
terraform plan -var-file=prod.tfvars
terraform apply -auto-approve   # осторожно, обычно только в CI/автоматике
```

---

## 2. HCL: ресурсы, data, variables, outputs

### Provider

```hcl
terraform {
  required_version = ">= 1.6.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  region = var.region
}
```

### Variables

```hcl
variable "region" {
  type        = string
  description = "AWS region"
  default     = "eu-central-1"
}

variable "instance_type" {
  type = string
  validation {
    condition     = contains(["t3.micro", "t3.small"], var.instance_type)
    error_message = "Use allowed instance type."
  }
}
```

`terraform.tfvars`:
```hcl
region        = "eu-central-1"
instance_type = "t3.micro"
```

Приоритет значений (упрощённо): defaults < tfvars < env `TF_VAR_*` < `-var`.

### Resource

```hcl
resource "aws_instance" "app" {
  ami           = data.aws_ami.ubuntu.id
  instance_type = var.instance_type

  tags = {
    Name = "app-${var.env}"
  }
}
```

### Data source

```hcl
data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"]
  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd/ubuntu-jammy-22.04-amd64-server-*"]
  }
}
```

### Outputs

```hcl
output "instance_ip" {
  value       = aws_instance.app.public_ip
  description = "Public IP"
}
```

---

## 3. Выражения и мета-аргументы

### `count`

```hcl
resource "aws_instance" "app" {
  count         = 2
  ami           = data.aws_ami.ubuntu.id
  instance_type = "t3.micro"
  tags = { Name = "app-${count.index}" }
}
```

Минус: адресация по индексу; удаление из середины может сдвигать ресурсы.

### `for_each`

```hcl
variable "users" {
  type = set(string)
  default = ["alice", "bob"]
}

resource "aws_iam_user" "u" {
  for_each = var.users
  name     = each.value
}
```

Часто предпочтительнее `count`, когда есть стабильный ключ.

### `locals`

```hcl
locals {
  name_prefix = "${var.project}-${var.env}"
}
```

### `depends_on`

Terraform обычно сам строит зависимости по ссылкам. `depends_on` нужен редко (скрытые зависимости).

### `lifecycle`

```hcl
resource "aws_instance" "app" {
  # ...
  lifecycle {
    create_before_destroy = true
    prevent_destroy       = false
  }
}
```

- `create_before_destroy` — сначала создать новый.
- `prevent_destroy` — защита от удаления.
- `ignore_changes` — игнорировать дрейф по полям (осторожно).

---

## 4. Функции и динамика

```hcl
name = lower("${var.project}-${var.env}")
cidr = cidrsubnet("10.0.0.0/16", 8, 1)
```

`dynamic` блоки:
```hcl
dynamic "ingress" {
  for_each = var.ports
  content {
    from_port = ingress.value
    to_port   = ingress.value
    protocol  = "tcp"
  }
}
```

Использовать умеренно: читаемость важнее "умности".

---

## 5. План, граф, состояние

```bash
terraform graph
terraform show
terraform state list
terraform state show aws_instance.app
```

`plan` сравнивает:
- желаемое состояние (код),
- state,
- реальное состояние (через provider API).

`terraform refresh` устаревший подход в ручном виде; современный workflow — `plan/apply`.

---

## 6. Структура и стиль

- Маленькие модули/корни.
- Переменные с описанием и типами.
- Имена ресурсов понятные и стабильные.
- `terraform fmt` и `validate` в CI.
- `required_version` и версии провайдеров фиксировать.

Пример структуры:
```text
modules/vpc/
envs/dev/
envs/prod/
```

---

## 7. Типовые ошибки

- Хардкод секретов в `.tf`/tfvars в Git.
- Без версий провайдеров (`latest`-поведение).
- Слишком большой root module.
- Ручные правки в облаке без отражения в коде (drift).
- `count` там, где нужен стабильный `for_each`.
- `terraform destroy` в неправильном workspace/директории.

---

## Вопросы на собеседовании

1. **Что делает `terraform plan`?**  
   Показывает предполагаемые изменения между desired state, state и реальной инфраструктурой.

2. **Разница variable, local, output?**  
   Variable — вход, local — вычисленное внутреннее значение, output — экспорт результата.

3. **Когда `for_each` лучше `count`?**  
   Когда элементы идентифицируются ключом; при удалении элемента не сдвигаются индексы.

4. **Зачем фиксировать версии провайдеров?**  
   Для воспроизводимости и защиты от неожиданных breaking changes.

5. **Что такое data source?**  
   Чтение существующего/внешнего объекта без его создания.

6. **Когда нужен `depends_on`?**  
   Когда Terraform не видит скрытую зависимость автоматически.