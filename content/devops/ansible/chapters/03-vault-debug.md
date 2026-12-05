# 03. Ansible: Vault, Debug & Best Practices

## 1. Ansible Vault (секреты)

Vault шифрует файлы/переменные (AES256), чтобы секреты можно было хранить в Git.

### Основные команды

```bash
# Создать зашифрованный файл
ansible-vault create group_vars/prod/vault.yml

# Отредактировать
ansible-vault edit group_vars/prod/vault.yml

# Зашифровать существующий файл
ansible-vault encrypt secrets.yml

# Расшифровать (обычно не нужно)
ansible-vault decrypt secrets.yml

# Просмотр/смена пароля
ansible-vault view group_vars/prod/vault.yml
ansible-vault rekey group_vars/prod/vault.yml
```

### Пример структуры vars (удобный паттерн)

`group_vars/prod/vars.yml` (открытый):
```yaml
db_user: app
db_password: "{{ vault_db_password }}"
```

`group_vars/prod/vault.yml` (зашифрованный):
```yaml
vault_db_password: "super-secret"
```

Так имена переменных видны в Git, а значения скрыты.

### Запуск playbook с vault

```bash
ansible-playbook -i inventory.ini site.yml --ask-vault-pass
ansible-playbook -i inventory.ini site.yml --vault-password-file ~/.ansible/vault_pass_prod
```

`ansible.cfg`:
```ini
[defaults]
vault_identity_list = prod@~/.ansible/vault_pass_prod
```

### Vault ID (несколько окружений)

```bash
ansible-vault create --vault-id prod@prompt group_vars/prod/vault.yml
ansible-vault create --vault-id dev@prompt group_vars/dev/vault.yml

ansible-playbook -i inventory.ini site.yml --vault-id prod@~/.ansible/vault_pass_prod
```

### Шифрование одной переменной

```bash
ansible-vault encrypt_string --name 'vault_db_password' 'super-secret'
```

Вставляем вывод в YAML. Удобно, когда файл частично открытый.

### Частые ошибки Vault

| Ошибка | Причина | Что делать |
|---|---|---|
| `Attempting to decrypt but no vault secrets found` | не передан пароль/vault-id | добавить `--ask-vault-pass` / `--vault-id` |
| `Decryption failed` | неверный пароль или повреждённый файл | проверить пароль/vault-id, git history |
| Переменная не найдена | имя не совпадает | проверить `vars`/`vault_*` маппинг |

---

## 2. Dry-run и контроль изменений

### `--check` (dry-run)

```bash
ansible-playbook -i inventory.ini site.yml --check
```

Показывает, что *могло бы* измениться, но не применяет (для большинства модулей).

Ограничения:
- command/shell не всегда предсказуемы в check mode;
- задача может зависеть от результата предыдущей, которая не была реально выполнена.

Можно форсировать выполнение задачи даже в check mode:
```yaml
- name: Read current version
  ansible.builtin.command: /opt/app/bin/app --version
  register: app_ver
  check_mode: false
  changed_when: false
```

### `--diff`

```bash
ansible-playbook -i inventory.ini site.yml --check --diff
```

Показывает diff для файлов/шаблонов (удобно перед изменением конфигов).

Пример:
```text
--- before: /etc/nginx/sites-available/app.conf
+++ after: /home/user/.ansible/tmp/...
@@
-    proxy_pass http://127.0.0.1:8080;
+    proxy_pass http://127.0.0.1:8081;
```

---

## 3. Ограничение области запуска: limit / tags

### `--limit`

```bash
ansible-playbook -i inventory.ini site.yml --limit web01
ansible-playbook -i inventory.ini site.yml --limit web
ansible-playbook -i inventory.ini site.yml --limit 'web:&prod'
```

Полезно для canary/одного проблемного хоста.

### `--tags` / `--skip-tags`

В playbook:
```yaml
- name: Install packages
  ansible.builtin.apt:
    name: nginx
    state: present
  tags: [packages, nginx]

- name: Deploy config
  ansible.builtin.template:
    src: nginx.conf.j2
    dest: /etc/nginx/sites-available/app.conf
  tags: [config, nginx]
```

Запуск:
```bash
ansible-playbook -i inventory.ini site.yml --tags config
ansible-playbook -i inventory.ini site.yml --skip-tags packages
ansible-playbook -i inventory.ini site.yml --list-tags
ansible-playbook -i inventory.ini site.yml --list-tasks
```

Осторожно: запуск только части тегов может оставить систему в неполном состоянии.

---

## 4. Отладка

### Verbosity

```bash
ansible-playbook -i inventory.ini site.yml -v
ansible-playbook -i inventory.ini site.yml -vvv    # SSH/подробности
```

### `debug` модуль

```yaml
- name: Show variable
  ansible.builtin.debug:
    var: ansible_facts["default_ipv4"]["address"]

- name: Show message
  ansible.builtin.debug:
    msg: "Deploying {{ app_version }} to {{ inventory_hostname }}"
```

### Проверка переменных и inventory

```bash
ansible-inventory -i inventory.ini --host web01
ansible-inventory -i inventory.ini --graph
```

### Syntax / lint

```bash
ansible-playbook -i inventory.ini site.yml --syntax-check
ansible-lint
yamllint .
```

### Пошаговый режим

```bash
ansible-playbook -i inventory.ini site.yml --step
ansible-playbook -i inventory.ini site.yml --start-at-task="Deploy config"
```

---

## 5. Типовые проблемы и решения

### SSH/UNREACHABLE

```text
fatal: [web01]: UNREACHABLE! => {"msg": "Failed to connect to the host via ssh..."}
```
Проверить:
- `ssh user@host` вручную;
- `ansible_host`, `ansible_user`, `ansible_port`, ключ;
- firewall/security group.

### Become/sudo

```text
fatal: [web01]: FAILED! => {"msg": "Missing sudo password"}
```
Решение: `-K` (`--ask-become-pass`) или корректный NOPASSWD в sudoers.

### Python missing / wrong interpreter

```text
/bin/sh: 1: /usr/bin/python: not found
```
Решение:
```ini
ansible_python_interpreter=/usr/bin/python3
```
или `interpreter_python = auto_silent` в `ansible.cfg`.

### Модуль не найден / коллекция не установлена

```text
ERROR! couldn't resolve module/action 'community.general.ufw'
```
Решение:
```bash
ansible-galaxy collection install community.general
```

### Task всегда changed

Причина: `shell/command` без контроля изменений.
Решение:
- заменить на модуль;
- добавить `changed_when: false` (для read-only команд);
- использовать `creates`/`removes`.

```yaml
- name: Run once
  ansible.builtin.command: /usr/local/bin/init-app.sh
  args:
    creates: /var/lib/app/.initialized
```

### Template rendering error

```text
AnsibleUndefinedVariable: 'app_port' is undefined
```
Решение: проверить имя переменной, scope, defaults, `ansible-inventory --host`.

---

## 6. Best practices

### Идемпотентность и безопасность

- Предпочитай модули (`apt`, `template`, `lineinfile`, `service`) вместо сырого shell.
- Избегай `shell: "curl ... | bash"`.
- Используй `--check --diff` перед продом.
- Делай small blast radius: `--limit`, canary-хост, поэтапный rollout.
- Для опасных операций добавляй подтверждения/guard-переменные.

```yaml
- name: Dangerous cleanup
  ansible.builtin.file:
    path: /var/lib/app/cache
    state: absent
  when: allow_cache_cleanup | default(false)
```

### Секреты

- Не коммить plaintext secrets.
- Vault password file не хранить в Git.
- Ограничить доступ к vault password и inventory.
- Для CI использовать secret store (Vault, GitHub Actions secrets и т.п.).

### Стиль и поддерживаемость

- Используй FQCN (`ansible.builtin.copy`, а не `copy`).
- Имена задач пишите понятно и на одном языке.
- Держи роли маленькими и переиспользуемыми.
- Пинь версии ролей/коллекций.
- Включай `ansible-lint` в CI.

### Производительность

- `gather_facts: false` если факты не нужны.
- Увеличивай `forks` осторожно.
- Используй `strategy: linear` (по умолчанию) осознанно; `free` — только когда уместно.
- Для package tasks группируй пакеты списком.

```yaml
- name: Install packages
  ansible.builtin.apt:
    name:
      - nginx
      - curl
      - jq
    state: present
``` 

### Мини-чеклист перед запуском в прод

```bash
ansible-inventory -i inventory.ini --graph
ansible-playbook -i inventory.ini site.yml --syntax-check
ansible-lint
ansible-playbook -i inventory.ini site.yml --check --diff --limit canary
ansible-playbook -i inventory.ini site.yml --limit canary
```