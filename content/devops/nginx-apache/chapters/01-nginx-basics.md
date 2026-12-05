# 01. Nginx: основы и конфигурация

## Зачем нужен Nginx

Nginx — высокопроизводительный веб-сервер и reverse proxy. Типичные роли:

- отдача статики;
- reverse proxy перед приложением;
- TLS termination;
- балансировка нагрузки;
- кэширование и ограничение запросов.

---

## 1. Архитектура и worker model

Nginx использует событийную (event-driven) архитектуру.

```text
             ┌──────────────┐
             │ master process│  (читает конфиг, открывает порты, управляет воркерами)
             └──────┬───────┘
      ┌─────────────┼─────────────┐
      ▼             ▼             ▼
┌──────────┐  ┌──────────┐  ┌──────────┐
│ worker 1 │  │ worker 2 │  │ worker N │  (обрабатывают тысячи соединений)
└──────────┘  └──────────┘  └──────────┘
```

### Почему это эффективно

- Один worker обслуживает много соединений неблокирующим I/O (epoll/kqueue).
- Меньше overhead на соединение, чем модель "поток/процесс на запрос".
- Master держит привилегированные порты (80/443), workers могут работать не от root.

### Базовые настройки

```nginx
user www-data;
worker_processes auto;     # обычно по числу CPU
worker_rlimit_nofile 65535;

events {
    worker_connections 4096;  # соединений на worker
    multi_accept on;
}
```

Теоретический предел одновременных соединений грубо: `worker_processes * worker_connections` (с учётом системных лимитов).

---

## 2. Структура конфигурации

Обычно:
- `/etc/nginx/nginx.conf` — главный конфиг;
- `/etc/nginx/conf.d/*.conf` или `sites-available/sites-enabled` — виртуальные хосты.

### Иерархия контекстов

```nginx
main
├── events { ... }
└── http {
    ├── upstream { ... }
    ├── server {
    │   ├── location / { ... }
    │   └── location /api/ { ... }
    }
    └── server { ... }
}
```

Директивы наследуются вниз, но могут переопределяться в более узком контексте.

### Минимальный рабочий конфиг

```nginx
user www-data;
worker_processes auto;

events {
    worker_connections 1024;
}

http {
    include       /etc/nginx/mime.types;
    default_type  application/octet-stream;

    sendfile on;
    keepalive_timeout 65;

    access_log /var/log/nginx/access.log;
    error_log  /var/log/nginx/error.log warn;

    server {
        listen 80;
        server_name example.com www.example.com;
        root /var/www/example;
        index index.html;

        location / {
            try_files $uri $uri/ =404;
        }
    }
}
```

---

## 3. `server` и выбор виртуального хоста

Блок `server` описывает виртуальный хост.

```nginx
server {
    listen 80;
    server_name example.com www.example.com;
    root /var/www/example;
}
```

### Как Nginx выбирает server

1. Сначала по `listen` (IP:port).
2. Затем по `Host` заголовку и `server_name`.
3. Если совпадения нет — используется `default_server`.

```nginx
server {
    listen 80 default_server;
    server_name _;
    return 444; # закрыть соединение без ответа (или вернуть 404)
}
```

`default_server` важен, чтобы случайный Host не попадал в "первый попавшийся" сайт.

---

## 4. `location`: правила сопоставления

`location` выбирает, как обработать URI.

### Приоритет (упрощённо)

| Форма | Приоритет | Пример |
|---|---:|---|
| `=` exact | Самый высокий | `location = /health` |
| `^~` prefix (без regex) | Высокий | `location ^~ /static/` |
| `~` / `~*` regex | Средний (по порядку в конфиге) | `location ~ \.php$` |
| prefix обычный | Базовый (самый длинный prefix) | `location /api/` |

```nginx
location = /health { return 200 "ok\n"; }
location ^~ /static/ { root /var/www; }
location ~* \.(jpg|png|css|js)$ { expires 7d; }
location /api/ { proxy_pass http://127.0.0.1:3000; }
location / { try_files $uri $uri/ /index.html; }
```

### Частая ошибка

Путать `location /api` и `location /api/`. Слэш на конце влияет на сопоставление и на проксирование путей.

---

## 5. Отдача статики

```nginx
server {
    listen 80;
    server_name static.example.com;
    root /var/www/static;

    location / {
        try_files $uri $uri/ =404;
    }

    location /assets/ {
        expires 30d;
        add_header Cache-Control "public, max-age=2592000, immutable";
        try_files $uri =404;
    }
}
```

### `root` vs `alias`

```nginx
location /img/ {
    root /var/www;      # /img/a.png -> /var/www/img/a.png
}

location /img/ {
    alias /var/www/images/;  # /img/a.png -> /var/www/images/a.png
}
```

`alias` часто источник ошибок со слэшами — следи за завершающими `/`.

### `try_files`

```nginx
location / {
    try_files $uri $uri/ /index.html;
}
```

Полезно для SPA: если файла нет, отдаём `index.html`.

---

## 6. Логи

### Access log

Показывает запросы клиентов. Формат можно кастомизировать.

```nginx
log_format main '$remote_addr - $remote_user [$time_local] '
                '"$request" $status $body_bytes_sent '
                '"$http_referer" "$http_user_agent" '
                '$request_time $upstream_response_time';

access_log /var/log/nginx/access.log main;
```

### Error log

Показывает ошибки и диагностические сообщения.

```nginx
error_log /var/log/nginx/error.log warn;
```

Уровни: `debug`, `info`, `notice`, `warn`, `error`, `crit`, `alert`, `emerg`.

### Полезные команды

```bash
tail -f /var/log/nginx/access.log
tail -f /var/log/nginx/error.log

# Топ кодов ответов (пример)
awk '{print $9}' /var/log/nginx/access.log | sort | uniq -c | sort -nr | head

# Проверка конфига и reload
nginx -t
nginx -s reload
```

Не включай `debug` в проде без необходимости: лог разрастается очень быстро.

---

## 7. Переменные и полезные директивы

Nginx имеет переменные (`$host`, `$uri`, `$remote_addr`, `$request_id` и т.д.).

```nginx
location /debug {
    default_type text/plain;
    return 200 "host=$host uri=$uri remote=$remote_addr\n";
}
```

Полезные директивы:

| Директива | Назначение |
|---|---|
| `listen` | Порт/адрес, SSL, default_server |
| `server_name` | Имена хоста |
| `root` / `alias` | Путь к файлам |
| `index` | Файл по умолчанию |
| `return` | Быстрый ответ/редирект |
| `rewrite` | Переписывание URI (использовать осторожно) |
| `try_files` | Проверка файла/фолбэк |

Предпочитай `return`/`try_files` вместо сложных `rewrite`, когда это возможно.

---

## 8. Операционные команды

```bash
nginx -t                 # синтаксис и базовая проверка
nginx -T                 # полный итоговый конфиг (с include)
nginx -s reload          # graceful reload
nginx -s quit            # graceful stop
systemctl reload nginx
systemctl status nginx
ss -lntp | grep nginx
```

Порядок безопасного изменения:
1. Правка конфига.
2. `nginx -t`.
3. `reload`.
4. Проверка логов и `curl -I`.

---

## 9. Типовые ошибки

| Ошибка | Симптом | Причина/решение |
|---|---|---|
| Не сделали `nginx -t` | Падение/не применился reload | Всегда проверять перед reload |
| Неправильный `root/alias` | 404 на статику | Проверить итоговый путь, слэши |
| Конфликт `location` | Запрос попадает не туда | Понять приоритет location |
| Нет `default_server` | Домен попадает на чужой сайт | Добавить явный default |
| Права на файлы | 403/404 | Проверить права и пользователя worker |
| Логи не ротируются | Диск заполнен | `logrotate`, контроль размера |
| Сложный `rewrite` | Неожиданные редиректы | Упростить через `return/try_files` |

---

## 10. Лучшие практики

- Держи конфиги в Git, мелкие включаемые файлы.
- Используй `nginx -T` для понимания итоговой конфигурации.
- Разделяй access/error logs по vhost при необходимости.
- Явно задавай `default_server`.
- Для healthcheck делай простой endpoint (`/health`).
- Отдавай статику напрямую Nginx, а не приложением.

## Вопросы для самопроверки

1. Чем master отличается от worker?
2. Как Nginx выбирает `server` и `location`?
3. В чём разница `root` и `alias`?
4. Зачем `try_files`?
5. Почему перед reload нужен `nginx -t`?
