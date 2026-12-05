# 02. Ansible: Playbooks & Roles

## 1. Playbook — основной рабочий формат

Playbook — YAML-файл с описанием желаемого состояния.

`site.yml`:
```yaml
---
- name: Configure web servers
  hosts: web
  become: true
  gather_facts: true

  vars:
    app_port: 8080

  tasks:
    - name: Install nginx
      ansible.builtin.apt:
        name: nginx
        state: present
        update_cache: true

    - name: Copy nginx config
      ansible.builtin.template:
        src: templates/nginx.conf.j2
        dest: /etc/nginx/sites-available/app.conf
        mode: "0644"
      notify: Restart nginx

    - name: Ensure nginx is running
      ansible.builtin.service:
        name: nginx
        state: started
        enabled: true

  handlers:
    - name: Restart nginx
      ansible.builtin.service:
        name: nginx
        state: restarted
```

Запуск:
```bash
ansible-playbook -i inventory.ini site.yml
ansible-playbook -i inventory.ini site.yml --syntax-check
ansible-playbook -i inventory.ini site.yml -C --diff
```

---

## 2. Tasks: ключевые приёмы

### Условие `when`

```yaml
- name: Install nginx on Debian/Ubuntu
  ansible.builtin.apt:
    name: nginx
    state: present
  when: ansible_facts["os_family"] == "Debian"
```

### Цикл `loop`

```yaml
- name: Create users
  ansible.builtin.user:
    name: "{{ item.name }}"
    groups: "{{ item.groups }}"
    state: present
  loop:
    - { name: "alice", groups: "sudo" }
    - { name: "bob", groups: "developers" }
```

### Регистрация результата `register`

```yaml
- name: Check config
  ansible.builtin.command: nginx -t
  register: nginx_test
  changed_when: false
  failed_when: nginx_test.rc != 0

- name: Show stderr
  ansible.builtin.debug:
    var: nginx_test.stderr_lines
```

### `changed_when` / `failed_when`

Нужны для команд, которые не умеют сами корректно сообщать changed/failed.

```yaml
- name: Run migration script
  ansible.builtin.command: /opt/app/migrate.sh
  register: migrate
  changed_when: "'Applied' in migrate.stdout"
  failed_when: migrate.rc != 0
```

### Блоки и обработка ошибок

```yaml
- name: Deploy with rescue
  block:
    - name: Update app
      ansible.builtin.copy:
        src: app.jar
        dest: /opt/app/app.jar
  rescue:
    - name: Log failure
      ansible.builtin.debug:
        msg: "Deploy failed, investigate"
  always:
    - name: Ensure service is enabled
      ansible.builtin.service:
        name: app
        enabled: true
```

---

## 3. Handlers

Handler запускается только если task сообщил `changed`, и выполняется в конце play (по умолчанию).

```yaml
tasks:
  - name: Update config
    ansible.builtin.template:
      src: app.conf.j2
      dest: /etc/app/app.conf
    notify:
      - Restart app

handlers:
  - name: Restart app
    ansible.builtin.service:
      name: app
      state: restarted
```

Особенности:
- если config не менялся — restart не будет (правильная идемпотентность);
- несколько notify на один handler приведут к одному запуску;
- для немедленного выполнения можно использовать `meta: flush_handlers`.

```yaml
- name: Flush handlers now
  ansible.builtin.meta: flush_handlers
```

---

## 4. Variables и Facts

### Где задавать переменные

- `group_vars/all.yml`, `group_vars/web.yml`
- `host_vars/web01.yml`
- `vars:` в playbook
- `vars_files:`
- extra vars (`-e`) — самый высокий приоритет (обычно)

`group_vars/web.yml`:
```yaml
nginx_port: 80
app_env: prod
```

### Использование

```yaml
- name: Render config
  ansible.builtin.template:
    src: app.env.j2
    dest: /etc/app.env
    mode: "0600"
```

`templates/app.env.j2`:
```jinja2
APP_ENV={{ app_env }}
APP_PORT={{ app_port }}
HOSTNAME={{ inventory_hostname }}
```

### Facts

Facts собираются `gather_facts: true`.

```bash
ansible web01 -i inventory.ini -m setup
ansible web01 -i inventory.ini -m setup -a "filter=ansible_distribution*"
```

Примеры фактов:
- `ansible_facts["hostname"]`
- `ansible_facts["os_family"]`
- `ansible_facts["default_ipv4"]["address"]`

Отключение facts (если не нужны, ускоряет запуск):
```yaml
- hosts: all
  gather_facts: false
```

### Приоритет переменных (упрощённо)

На практике важно помнить:
- defaults роли < vars роли / inventory vars < host_vars/group_vars (по контексту) < play vars < extra vars (`-e`).
- Точный порядок длинный; при сомнениях используй `ansible-inventory --host` и `debug`.

Команда отладки:
```bash
ansible-playbook -i inventory.ini site.yml -e "app_env=stage" -v
```

---

## 5. Templates (Jinja2)

Jinja2 позволяет генерировать конфиги с переменными, условиями и циклами.

`templates/nginx.conf.j2`:
```jinja2
server {
    listen {{ nginx_port }};
    server_name {{ server_name | default('_') }};

    location / {
        proxy_pass http://127.0.0.1:{{ app_port }};
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }

    {% if enable_basic_auth | default(false) %}
    auth_basic "Restricted";
    auth_basic_user_file /etc/nginx/.htpasswd;
    {% endif %}
}
```

Цикл:
```jinja2
{% for user in app_users %}
user={{ user.name }} role={{ user.role }}
{% endfor %}
```

Полезно: фильтры `default`, `to_nice_yaml`, `join`, `regex_replace`.

Проверка рендера через задачу с `--diff` показывает, что изменится в конфиге.

---

## 6. Roles (роли)

Роль — переиспользуемый пакет логики.

Структура:
```text
roles/
  nginx/
    defaults/main.yml      # дефолтные переменные (низкий приоритет)
    vars/main.yml          # внутренние vars роли
    tasks/main.yml         # задачи
    handlers/main.yml      # handlers
    templates/             # шаблоны
    files/                 # статические файлы
    meta/main.yml          # метаданные/зависимости
```

`roles/nginx/tasks/main.yml`:
```yaml
---
- name: Install nginx
  ansible.builtin.apt:
    name: nginx
    state: present
    update_cache: true

- name: Deploy config
  ansible.builtin.template:
    src: nginx.conf.j2
    dest: /etc/nginx/sites-available/app.conf
    mode: "0644"
  notify: Restart nginx
```

`roles/nginx/handlers/main.yml`:
```yaml
---
- name: Restart nginx
  ansible.builtin.service:
    name: nginx
    state: restarted
```

`roles/nginx/defaults/main.yml`:
```yaml
nginx_port: 80
app_port: 8080
```

Использование в playbook:
```yaml
---
- name: Web role
  hosts: web
  become: true
  roles:
    - role: nginx
      vars:
        nginx_port: 8081
```

Или через `include_role` / `import_role` (больше контроля по времени выполнения).

---

## 7. Ansible Galaxy и коллекции

**Galaxy** — экосистема готовых ролей/коллекций.

```bash
# Установка роли
ansible-galaxy role install geerlingguy.docker

# Установка коллекции
ansible-galaxy collection install community.general

# Установка зависимостей из файла
ansible-galaxy install -r requirements.yml
```

`requirements.yml`:
```yaml
roles:
  - name: geerlingguy.docker
    version: "7.4.1"

collections:
  - name: community.general
    version: "9.0.0"
```

Рекомендации:
- фиксируй версии;
- читай исходники ролей перед продом;
- не тяни "магическую" роль ради одной простой задачи.

---

## 8. Организация playbook-ов

Типовой вариант:
```text
site.yml                # точка входа
web.yml                 # play для web
db.yml                  # play для db
roles/
group_vars/
host_vars/
```

`site.yml`:
```yaml
---
- import_playbook: web.yml
- import_playbook: db.yml
```

Это удобно для больших проектов и для запуска по частям (`--limit`, отдельный playbook).