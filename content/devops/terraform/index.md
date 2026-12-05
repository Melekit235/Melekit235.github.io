# Terraform

Практический хаб по Terraform: workflow, HCL, state, модули, окружения, безопасность.

## Карта раздела

| Глава | Что внутри |
|---|---|
| [01. Основы](./chapters/01-core.md) | init/plan/apply, providers/resources/data/variables/outputs, count/for_each, lifecycle, структура проекта |
| [02. State, модули и интервью](./chapters/02-state-modules-interview.md) | remote state + locking, drift, import/mv/rm, workspaces, модули, окружения, секреты, Q&A |

## Быстрый workflow

```bash
terraform init
terraform fmt -recursive
terraform validate
terraform plan -out=tfplan
terraform apply tfplan
```

## Базовые правила

- State не хранить в Git.
- Remote backend + locking для команды.
- Версии Terraform и providers фиксировать.
- Модули делать маленькими и понятными.
- Секреты не класть в репозиторий; помнить про sensitive data в state.
- Ручные изменения в облаке = drift.

## Мини-чеклист

- [ ] `plan` просмотрен перед `apply`.
- [ ] Backend/state настроены.
- [ ] Версии провайдеров закреплены.
- [ ] Переменные/outputs описаны.
- [ ] Для prod есть отдельный state/окружение.