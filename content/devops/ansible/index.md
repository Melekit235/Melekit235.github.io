# Ansible

Практический хаб по Ansible: agentless-автоматизация, inventory, playbooks/roles, vault и отладка.

## Карта раздела

| Глава | Что внутри |
|---|---|
| [01. Basics & Inventory](./chapters/01-basics-inventory.md) | agentless/SSH, inventory, ad-hoc, модули, идемпотентность |
| [02. Playbooks & Roles](./chapters/02-playbooks-roles.md) | playbook/tasks/handlers, variables/facts, Jinja2 templates, roles/galaxy |
| [03. Vault & Debug](./chapters/03-vault-debug.md) | ansible-vault, `--check/--diff`, limit/tags, troubleshooting, best practices |
| [04. Interview Q&A](./chapters/04-interview.md) | 30+ вопросов и ответов по Ansible |

## Быстрая шпаргалка

```bash
# Проверка доступности хостов
ansible all -i inventory.ini -m ping

# Ad-hoc команды
ansible web -i inventory.ini -m command -a "uptime"
ansible web -i inventory.ini -b -m apt -a "name=nginx state=present update_cache=true"

# Playbook
ansible-playbook -i inventory.ini site.yml
ansible-playbook -i inventory.ini site.yml --check --diff
ansible-playbook -i inventory.ini site.yml --limit web01 --tags nginx

# Vault
ansible-vault create group_vars/prod/vault.yml
ansible-vault edit group_vars/prod/vault.yml
ansible-playbook -i inventory.ini site.yml --ask-vault-pass
```

## Базовые правила

- Ansible по умолчанию **agentless**: нужен SSH (или WinRM) и Python на управляемых Linux-хостах.
- Используй модули, а не `shell`/`command`, когда есть подходящий модуль (идемпотентность).
- Inventory и group_vars держи в Git; секреты — только через Ansible Vault/внешний secrets manager.
- Запускай `--check --diff` перед реальным применением в проде.
- Роли и переменные именуй прозрачно; избегай "магии" без документации.
- Делай задачи идемпотентными: повторный запуск не должен ломать систему.

## Типовые проблемы

| Симптом | Что проверить |
|---|---|
| `UNREACHABLE!` | SSH доступ, ключи, user, порт, `ansible_host`, firewall |
| `Missing sudo password` | `become`, `-K`, sudoers/NOPASSWD |
| `Permission denied` | права на файл/директорию, become_user, owner/mode |
| Задача всегда `changed` | использован shell/command без `creates/removes`/`changed_when` |
| Переменная не подхватилась | приоритет vars, group_vars/host_vars, опечатка имени |
| Vault ошибка | неверный пароль/vault-id, зашифрован не тот файл |

## Мини-чеклист

- `ansible-inventory --graph` и `ansible-inventory --host` показывают ожидаемое.
- `ansible-lint`/syntax-check проходят.
- Секреты зашифрованы vault.
- Playbook запускается повторно без лишних изменений (idempotency).