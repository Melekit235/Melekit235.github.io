# 03. Apache, кэширование и hardening

## 1. Apache: где встречается и чем отличается от Nginx

Apache HTTP Server — зрелый веб-сервер, часто встречается в legacy/hosting/PHP окружениях.

| Аспект | Nginx | Apache |
|---|---|---|
| Модель | event-driven workers | MPM (prefork/worker/event) |
| Конфиг per-directory | обычно нет `.htaccess` | `.htaccess` поддерживается |
| Reverse proxy | очень частый выбор | тоже умеет (`mod_proxy`) |
| Динамика через PHP | обычно PHP-FPM отдельно | mod_php (исторически) или PHP-FPM |
| Гибкость на shared hosting | меньше | выше |

На практике часто: Nginx спереди, Apache/PHP-FPM сзади; или чистый Nginx + PHP-FPM.

---

## 2. MPM (Multi-Processing Modules)

MPM определяет, как Apache обрабатывает соединения.

| MPM | Как работает | Когда уместен |
|---|---|---|
| `prefork` | Процесс на запрос/воркер, без потоков | Старые non-thread-safe модули (исторический mod_php) |
| `worker` | Процессы + потоки | Thread-safe нагрузки |
| `event` | Как worker, но лучше с keep-alive | Современный выбор для HTTP |

Проверка:

```bash
apachectl -V | grep -i mpm
apache2ctl -M | head
```

Для новых установок обычно предпочитают `event` + PHP-FPM.

---

## 3. VirtualHost и базовая конфигурация

### Пример vhost (Debian/Ubuntu layout)

`/etc/apache2/sites-available/app.conf`:

```apache
<VirtualHost *:80>
    ServerName app.example.com
    ServerAdmin admin@example.com
    DocumentRoot /var/www/app/public

    ErrorLog ${APACHE_LOG_DIR}/app_error.log
    CustomLog ${APACHE_LOG_DIR}/app_access.log combined

    <Directory /var/www/app/public>
        Options -Indexes +FollowSymLinks
        AllowOverride None
        Require all granted
    </Directory>
</VirtualHost>
```

Команды:

```bash
a2ensite app.conf
a2dissite 000-default.conf
a2enmod rewrite headers ssl
apachectl configtest
systemctl reload apache2
```

### Reverse proxy в Apache

```apache
<VirtualHost *:443>
    ServerName app.example.com

    SSLEngine on
    SSLCertificateFile /etc/letsencrypt/live/app.example.com/fullchain.pem
    SSLCertificateKeyFile /etc/letsencrypt/live/app.example.com/privkey.pem

    ProxyPreserveHost On
    RequestHeader set X-Forwarded-Proto "https"

    ProxyPass        / http://127.0.0.1:3000/
    ProxyPassReverse / http://127.0.0.1:3000/
</VirtualHost>
```

Нужные модули: `proxy`, `proxy_http`, `headers`, `ssl`.

---

## 4. `.htaccess` vs основной конфиг

`.htaccess` позволяет переопределять настройки на уровне директории без reload сервера.

Плюсы:
- удобно на shared hosting.

Минусы:
- Apache проверяет `.htaccess` на каждом запросе (overhead);
- конфигурация размазана по каталогам;
- сложнее отлаживать и контролировать.

```apache
<Directory /var/www/app/public>
    AllowOverride None   # лучше для production
</Directory>
```

Если контроль есть — переносить правила в vhost и ставить `AllowOverride None`.

### Пример `.htaccess` (когда иначе нельзя)

```apache
RewriteEngine On
RewriteCond %{HTTPS} !=on
RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]
```

---

## 5. Кэширование

Кэширование снижает нагрузку и ускоряет ответы. Важно понимать, **что** и **где** кэшируем.

### Уровни кэширования

| Уровень | Где | Что кэширует |
|---|---|---|
| Browser cache | Браузер | Статику, ответы по Cache-Control |
| CDN | Edge | Публичный контент |
| Reverse proxy cache | Nginx/Varnish | Ответы backend |
| App cache | Redis/Memcached | Данные/фрагменты |

### Заголовки браузерного кэша

```nginx
location /assets/ {
    expires 30d;
    add_header Cache-Control "public, max-age=2592000, immutable";
}
```

Для HTML обычно:

```nginx
location = /index.html {
    add_header Cache-Control "no-cache";
}
```

`no-cache` не значит "не хранить"; значит "перед использованием проверить актуальность" (revalidate).

### ETag / Last-Modified

- `ETag` — идентификатор версии ресурса.
- `Last-Modified` — время изменения.
- Клиент может сделать условный запрос (`If-None-Match` / `If-Modified-Since`) и получить `304 Not Modified`.

### Reverse proxy cache (Nginx)

```nginx
proxy_cache_path /var/cache/nginx levels=1:2 keys_zone=app_cache:10m
                 max_size=1g inactive=60m use_temp_path=off;

server {
    location /api/catalog/ {
        proxy_pass http://app_backend;
        proxy_cache app_cache;
        proxy_cache_valid 200 301 302 60s;
        proxy_cache_valid 404 1m;
        proxy_cache_use_stale error timeout updating http_500 http_502 http_503 http_504;
        add_header X-Cache-Status $upstream_cache_status;
    }
}
```

`X-Cache-Status` (`HIT/MISS/BYPASS/EXPIRED`) очень помогает при отладке.

### Microcaching

Короткий кэш (1-5 секунд) для высоконагруженных GET endpoint может резко снизить нагрузку при всплесках.

Но нельзя кэшировать персональные/приватные ответы без правильных ключей и заголовков.

---

## 6. Сжатие: gzip / brotli

Сжатие уменьшает размер текстовых ответов (HTML/CSS/JS/JSON/SVG).

### Nginx gzip

```nginx
gzip on;
gzip_comp_level 5;
gzip_min_length 1024;
gzip_vary on;
gzip_proxied any;
gzip_types
    text/plain text/css application/json application/javascript
    text/xml application/xml application/xml+rss image/svg+xml;
```

### Brotli

Brotli обычно даёт лучшее сжатие для текста, но требует модуля/поддержки.

```nginx
# если модуль установлен
brotli on;
brotli_comp_level 5;
brotli_types text/plain text/css application/json application/javascript text/xml application/xml image/svg+xml;
```

Практики:
- Сжимать только текстовые типы.
- Не сжимать уже сжатое (jpg/png/mp4/zip).
- Учитывать CPU cost (уровень 5-6 обычно компромисс).
- Добавлять `Vary: Accept-Encoding`.

---

## 7. Security hardening

### 1) Скрыть лишнюю информацию

Nginx:
```nginx
server_tokens off;
```

Apache:
```apache
ServerTokens Prod
ServerSignature Off
```

### 2) Security headers

```nginx
add_header X-Content-Type-Options "nosniff" always;
add_header X-Frame-Options "SAMEORIGIN" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
add_header Permissions-Policy "geolocation=(), microphone=(), camera=()" always;
add_header Content-Security-Policy "default-src 'self';" always;
```

CSP надо подбирать под конкретное приложение, иначе можно сломать фронтенд.

### 3) Ограничить методы

```nginx
location / {
    limit_except GET HEAD POST {
        deny all;
    }
}
```

### 4) Ограничить размер и таймауты

```nginx
client_max_body_size 10m;
client_body_timeout 10s;
client_header_timeout 10s;
keepalive_timeout 30s;
```

Защита от простых slow/large request атак и случайных перегрузок.

### 5) TLS и редиректы

- Только HTTPS для внешнего трафика.
- HSTS после проверки.
- Современные протоколы/шифры.

### 6) Доступ к чувствительным путям

```nginx
location ~ /\.(?!well-known) {
    deny all;
}

location = /metrics {
    allow 10.0.0.0/8;
    deny all;
}
```

Не выставляй `/metrics`, admin panels, status endpoints наружу без ограничений.

---

## 8. Rate limiting и защита от brute force

### Nginx `limit_req` / `limit_conn`

```nginx
http {
    limit_req_zone $binary_remote_addr zone=login:10m rate=10r/m;
    limit_conn_zone $binary_remote_addr zone=perip:10m;

    server {
        location /login {
            limit_req zone=login burst=5 nodelay;
            limit_conn perip 10;
            proxy_pass http://app_backend;
        }
    }
}
```

- `limit_req` — ограничение частоты запросов.
- `limit_conn` — ограничение числа соединений.
- `burst` позволяет короткие всплески.

### Fail2ban (идея)

Fail2ban читает логи Nginx/Apache/SSH и банит IP на firewall уровне при подозрительных паттернах.

Подходит для:
- brute force login;
- сканирование;
- повторяющиеся 4xx/401.

### WAF / ModSecurity

- ModSecurity (часто с Apache/Nginx) — WAF-правила (OWASP CRS).
- Даёт защиту от типовых атак, но требует настройки и мониторинга ложных срабатываний.

Не считать WAF заменой исправлению уязвимостей в приложении.

---

## 9. Типовые ошибки

| Ошибка | Последствие | Что делать |
|---|---|---|
| `AllowOverride All` везде | Лишний overhead, хаос | `AllowOverride None`, правила в vhost |
| Кэширование персональных ответов | Утечка данных | `Cache-Control: private/no-store`, корректные ключи |
| Brotli/gzip на всё подряд | Лишняя нагрузка CPU | Только текст, разумный уровень |
| Нет лимитов на login | Brute force | `limit_req` + fail2ban + MFA |
| Security headers скопированы без теста | Сломанный фронт/CSP | Тестировать постепенно |
| Открытый `/status`/`/metrics` | Утечка внутренней информации | ACL, auth, внутренняя сеть |
| Нет ротации логов | Диск закончился | logrotate + мониторинг диска |

---

## 10. Практический чеклист hardening

```text
[ ] Конфиг в Git, проверка перед reload
[ ] TLS включен, HTTP редиректит на HTTPS
[ ] server_tokens off / ServerTokens Prod
[ ] Security headers настроены и проверены
[ ] Лимиты body/timeout/rate limit заданы
[ ] Кэширование не затрагивает приватные данные
[ ] Логи пишутся и ротируются
[ ] /metrics и admin endpoints закрыты
[ ] Backup/restore конфигов проверен
```

## Вопросы для самопроверки

1. Когда `.htaccess` оправдан, а когда вреден?
2. Чем browser cache отличается от reverse proxy cache?
3. Что делает `Cache-Control: no-cache`?
4. Зачем `limit_req` и `limit_conn`?
5. Какие headers считаются базовым минимумом hardening?
