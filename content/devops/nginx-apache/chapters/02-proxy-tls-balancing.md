# 02. Reverse proxy, TLS и балансировка

## 1. Зачем reverse proxy

Reverse proxy принимает запросы от клиентов и проксирует их во внутренние сервисы.

```text
Internet -> Nginx (443) -> app:3000 / app2:3000 / static
```

Что даёт:
- TLS termination (сертификаты в одном месте);
- единая точка входа и маршрутизации;
- балансировка и failover;
- кэширование, сжатие, rate limiting, security headers;
- скрытие внутренней топологии.

---

## 2. Базовый reverse proxy

```nginx
server {
    listen 80;
    server_name app.example.com;

    location / {
        proxy_pass http://127.0.0.1:3000;

        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Request-Id      $request_id;
    }
}
```

### Важные заголовки

| Заголовок | Зачем |
|---|---|
| `Host` | Приложение понимает исходный домен |
| `X-Real-IP` | Реальный IP клиента |
| `X-Forwarded-For` | Цепочка IP прокси |
| `X-Forwarded-Proto` | Исходная схема (`http/https`) |
| `X-Request-Id` | Корреляция логов |

Без `X-Forwarded-Proto` приложение может генерировать http-ссылки за HTTPS.

---

## 3. `proxy_pass` и слэши (частая ловушка)

Поведение зависит от того, есть ли URI в `proxy_pass`.

```nginx
location /api/ {
    proxy_pass http://backend;      # URI сохраняется как есть
}

location /api/ {
    proxy_pass http://backend/;     # /api/ отрезается, остаток добавляется к /
}
```

Примеры:
- `/api/users` + `proxy_pass http://backend;` -> `http://backend/api/users`
- `/api/users` + `proxy_pass http://backend/;` -> `http://backend/users`

Всегда проверяй реальный путь через логи/тестовый backend.

---

## 4. Таймауты и буферы

Таймауты по умолчанию могут быть неподходящими.

```nginx
location /api/ {
    proxy_pass http://backend;

    proxy_connect_timeout 5s;   # соединение к upstream
    proxy_send_timeout    60s;  # отправка запроса upstream
    proxy_read_timeout    60s;  # ожидание ответа upstream

    proxy_buffering on;
    proxy_buffers 16 16k;
    proxy_buffer_size 16k;

    client_max_body_size 20m;   # размер тела запроса (upload)
}
```

### Когда менять

- Долгие запросы/стриминг: увеличить `proxy_read_timeout` точечно.
- Большие аплоады: `client_max_body_size`.
- SSE/streaming: иногда `proxy_buffering off;`.
- Медленные клиенты: смотреть `client_*_timeout`.

Не ставь огромные таймауты глобально "на всякий случай" — это маскирует проблемы и держит соединения.

---

## 5. Upstream и балансировка

```nginx
upstream app_backend {
    # алгоритм по умолчанию: round-robin
    server 10.0.0.11:3000;
    server 10.0.0.12:3000;
    server 10.0.0.13:3000;

    keepalive 32;
}

server {
    listen 80;
    server_name app.example.com;

    location / {
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_pass http://app_backend;
    }
}
```

### Алгоритмы

| Алгоритм | Директива | Когда использовать |
|---|---|---|
| Round Robin | по умолчанию | Одинаковые серверы, stateless |
| Least Connections | `least_conn;` | Разная длительность запросов |
| IP Hash | `ip_hash;` | Простая "липкость" по IP (ограниченно) |
| Hash | `hash $key consistent;` | Контролируемое распределение по ключу |

Пример:

```nginx
upstream app_backend {
    least_conn;
    server 10.0.0.11:3000 weight=3;
    server 10.0.0.12:3000 weight=1;
    server 10.0.0.13:3000 backup;
}
```

### Параметры server

```nginx
server 10.0.0.11:3000 max_fails=3 fail_timeout=30s;
```

- `max_fails` + `fail_timeout` — временно исключить проблемный backend.
- `backup` — использовать только когда основные недоступны.
- `down` — вручную выключить.

Важно: в open-source Nginx активные health checks ограничены; полноценные health checks чаще в Nginx Plus или через внешний оркестратор/LB.

---

## 6. WebSocket / HTTP Upgrade

WebSocket требует проброса заголовков `Upgrade` и `Connection`.

```nginx
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

server {
    listen 443 ssl;
    server_name app.example.com;

    location /ws/ {
        proxy_pass http://app_backend;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header Host $host;
        proxy_read_timeout 3600s; # для долгоживущих соединений
    }
}
```

Без этого соединение не апгрейдится или обрывается.

---

## 7. TLS termination

Nginx принимает HTTPS, расшифровывает и отправляет во внутреннюю сеть HTTP (или тоже HTTPS, если нужно).

```nginx
server {
    listen 80;
    server_name example.com www.example.com;
    return 301 https://example.com$request_uri;
}

server {
    listen 443 ssl http2;
    server_name example.com;

    ssl_certificate     /etc/letsencrypt/live/example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/example.com/privkey.pem;

    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_session_timeout 1d;
    ssl_session_cache shared:SSL:10m;
    ssl_prefer_server_ciphers off;

    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

    location / {
        proxy_pass http://app_backend;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

### Практики TLS

- Используй TLS 1.2/1.3.
- Автоматизируй выпуск/продление сертификатов (Let's Encrypt + certbot/ACME).
- Храни приватный ключ с ограниченными правами.
- Проверяй конфиг через SSL Labs/тестовые клиенты.
- HSTS включай только когда уверен, что HTTPS стабилен.

### Let's Encrypt (типовой поток)

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d example.com -d www.example.com
sudo certbot renew --dry-run
```

---

## 8. Real IP и доверенные прокси

Если Nginx стоит за другим LB/CDN, он увидит IP прокси, а не клиента.

```nginx
set_real_ip_from 10.0.0.0/8;
set_real_ip_from 192.168.0.0/16;
real_ip_header X-Forwarded-For;
real_ip_recursive on;
```

Настраивай `set_real_ip_from` только для доверенных сетей, иначе клиент сможет подделать IP.

---

## 9. Типовые ошибки

| Ошибка | Симптом | Решение |
|---|---|---|
| Нет `X-Forwarded-*` | Неверные IP/схема/редиректы | Добавить стандартные proxy headers |
| Ошибка со слэшем в `proxy_pass` | Ломается путь `/api/...` | Проверить правила URI и тестом |
| Нет Upgrade headers | WebSocket не работает | `Upgrade` + `Connection` + `http_version 1.1` |
| Слишком короткий `proxy_read_timeout` | 504 на долгих запросах | Увеличить точечно |
| `client_max_body_size` слишком мал | 413 на upload | Поднять лимит для нужного route |
| Нет health/fail политики | Трафик идёт на мёртвый backend | `max_fails/fail_timeout`, мониторинг |
| HSTS слишком рано | Ломает доступ при проблемах с HTTPS | Включать после проверки |

---

## 10. Мини-чеклист production

```text
[ ] HTTP -> HTTPS редирект
[ ] TLS 1.2/1.3, валидный cert, автообновление
[ ] proxy_set_header Host/X-Forwarded-* заданы
[ ] таймауты подобраны под сервис
[ ] upstream имеет стратегию failover
[ ] WebSocket/streaming routes проверены
[ ] access/error logs включены
[ ] лимиты тела/скорости заданы
```

## Вопросы для самопроверки

1. Что делает reverse proxy и зачем он перед приложением?
2. Как слэш в `proxy_pass` меняет маршрутизацию?
3. Какие таймауты Nginx важны для API?
4. Как настроить WebSocket proxy?
5. Что такое TLS termination и где хранить сертификаты?
