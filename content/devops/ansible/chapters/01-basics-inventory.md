# 01. Ansible: Basics & Inventory

## 1. Что такое Ansible

Ansible — инструмент автоматизации (configuration management, provisioning, ad-hoc tasks).

Ключевые свойства:
- **Agentless** — на управляемые узлы обычно не ставится агент; управление по SSH (Linux) или WinRM (Windows).
- **Декларативный подход в модулях** — описываем желаемое состояние (`state=present`).
- **Идемпотентность** — повторный запуск приводит систему к тому же состоянию без лишних изменений.
- **Push-модель** — Ansible запускается с control node и сам подключается к хостам.

Требования (типично):
- Control node: Python + Ansible.
- Linux managed node: SSH доступ, Python (для большинства модулей).

```bash
ansible --version
ansible-playbook --version
```

---

## 2. Inventory

Inventory — список хостов и групп, к которым Ansible подключается.

### INI формат (`inventory.ini`)

```ini
[web]
web01 ansible_host=10.0.1.10 ansible_user=ubuntu
web02 ansible_host=10.0.1.11 ansible_user=ubuntu

[db]
db01 ansible_host=10.0.1.20 ansible_user=ubuntu

[prod:children]
web
db

[prod:vars]
env=prod
ansible_ssh_private_key_file=~/.ssh/id_ed25519
```

### YAML формат (`inventory.yml`)

```yaml
all:
  children:
    prod:
      vars:
        env: prod
      children:
        web:
          hosts:
            web01:
              ansible_host: 10.0.1.10
              ansible_user: ubuntu
            web02:
              ansible_host: 10.0.1.11
        db:
          hosts:
            db01:
              ansible_host: 10.0.1.20
```

Проверка inventory:
```bash
ansible-inventory -i inventory.ini --list
ansible-inventory -i inventory.ini --graph
ansible-inventory -i inventory.ini --host web01
```

### Важные переменные подключения

| Переменная | Назначение |
|---|---|
| `ansible_host` | реальный IP/DNS |
| `ansible_user` | пользователь SSH |
| `ansible_port` | SSH порт |
| `ansible_ssh_private_key_file` | ключ |
| `ansible_become` | использовать sudo |
| `ansible_python_interpreter` | путь к Python на хосте |

---

## 3. Ad-hoc команды

Ad-hoc — быстрые одноразовые команды без playbook.

### Проверка доступности

```bash
ansible all -i inventory.ini -m ping
```

Ожидаемый ответ:
```text
web01 | SUCCESS => {
    "changed": false,
    "ping": "pong"
}
```

### Выполнение команд

```bash
# Модуль command (без shell-обработки)
ansible web -i inventory.ini -m command -a "uptime"

# Shell (нужен pipe/redirect/переменные shell) — осторожно
ansible web -i inventory.ini -m shell -a "ss -lntp | grep nginx"

# Копирование файла
ansible web -i inventory.ini -m copy -a "src=./app.conf dest=/etc/app.conf mode=0644" -b

# Установка пакета (Debian/Ubuntu)
ansible web -i inventory.ini -b -m apt -a "name=nginx state=present update_cache=yes"

# Управление сервисом
ansible web -i inventory.ini -b -m service -a "name=nginx state=started enabled=yes"
```

Флаги:
- `-i` — inventory
- `-m` — модуль
- `-a` — аргументы модуля
- `-b` — become (sudo)
- `-K` — спросить sudo пароль
- `-u` — пользователь
- `--limit` — ограничить хосты

---

## 4. Модули и идемпотентность

**Идемпотентность**: если нужное состояние уже достигнуто, Ansible не делает лишних изменений (`changed=false`).

Пример:
```bash
ansible web -i inventory.ini -b -m apt -a "name=nginx state=present"
```
Первый запуск: `changed=true` (установил). Второй: `changed=false` (уже установлен).

### Почему модули лучше shell/command

Плохо (неидемпотентно):
```bash
ansible web -i inventory.ini -b -m shell -a "echo '127.0.0.1 localhost' >> /etc/hosts"
```
Эта команда будет дописывать строку при каждом запуске.

Хорошо (модуль `lineinfile`):
```bash
ansible web -i inventory.ini -b -m lineinfile -a "path=/etc/hosts line='127.0.0.1 localhost' state=present"
```

### Частые модули

| Модуль | Что делает |
|---|---|
| `ping` | проверка подключения/возможности запуска модулей |
| `command` / `shell` | выполнение команд (последний resort) |
| `copy` | копирование файла |
| `template` | рендер Jinja2 шаблона |
| `file` | права/владелец/каталог/ссылка |
| `lineinfile` / `blockinfile` | правка строк/блоков |
| `apt` / `yum` / `dnf` | пакеты |
| `service` / `systemd` | сервисы |
| `user` / `group` | пользователи/группы |
| `git` | checkout репозитория |
| `uri` | HTTP запросы |

---

## 5. ansible.cfg (базовая настройка)

Файл `ansible.cfg` в проекте уменьшает количество флагов.

```ini
[defaults]
inventory = ./inventory.ini
remote_user = ubuntu
host_key_checking = True
retry_files_enabled = False
interpreter_python = auto_silent
forks = 10
timeout = 30
stdout_callback = yaml

[privilege_escalation]
become = False
become_method = sudo
```

Ansible ищет конфиг в порядке: `ANSIBLE_CONFIG`, `./ansible.cfg`, `~/.ansible.cfg`, `/etc/ansible/ansible.cfg`.

Проверка:
```bash
ansible-config dump --only-changed
ansible-config view
```

---

## 6. SSH и доступ

Перед Ansible должен работать обычный SSH.

```bash
ssh -i ~/.ssh/id_ed25519 ubuntu@10.0.1.10
```

Если используешь нестандартный порт/ключ:
```ini
[web]
web01 ansible_host=10.0.1.10 ansible_port=2222 ansible_user=deploy ansible_ssh_private_key_file=~/.ssh/deploy
```

### Ошибки подключения

`UNREACHABLE! => Failed to connect to the host via ssh...`
- проверить IP/порт/доступ по сети;
- проверить ключ/пользователя;
- проверить `ssh` вручную.

`Host key verification failed`
- принять host key (`ssh` вручную) или управлять known_hosts.

`Permission denied (publickey)`
- неверный ключ/пользователь, права на `~/.ssh`.

---

## 7. Структура проекта (минимум)

```text
ansible/
  ansible.cfg
  inventory.ini
  group_vars/
    all.yml
    web.yml
  host_vars/
    web01.yml
  site.yml
  roles/
```

Такой каркас удобно масштабировать от ad-hoc к playbooks и roles.