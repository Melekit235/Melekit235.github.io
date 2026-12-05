# Nginx / Apache

Раздел про веб-серверы и reverse proxy: как принимать HTTP(S) трафик, отдавать статику, проксировать приложения, балансировать нагрузку, настраивать TLS и защищать сервис.

## Как изучать

1. Освой базу Nginx: архитектура, структура конфига, `server`/`location`, статика, логи.
2. Разберись с reverse proxy: upstream, таймауты, заголовки, WebSocket, TLS.
3. Сравни с Apache, пойми кэширование, сжатие и hardening.
4. Закрепи типовыми вопросами с собеседований.

## Главы

| # | Глава | Что внутри |
|---:|---|---|
| 1 | [Nginx: основы и конфигурация](chapters/01-nginx-basics.md) | Worker model, структура конфига, `server`/`location`, static, logs |
| 2 | [Reverse proxy, TLS и балансировка](chapters/02-proxy-tls-balancing.md) | `proxy_pass`, upstream, алгоритмы, TLS termination, headers, timeouts, WebSocket |
| 3 | [Apache, кэширование и hardening](chapters/03-apache-cache-hardening.md) | Apache MPM/vhost/modules, кэш, gzip/brotli, security headers, rate limiting |
| 4 | [Интервью: вопросы и ответы](chapters/04-interview.md) | 30+ вопросов с короткими и развёрнутыми ответами |

## Быстрая карта выбора

| Задача | Обычно выбирают | Почему |
|---|---|---|
| Reverse proxy / TLS termination | Nginx | Простая модель, высокая производительность, удобные upstream |
| Отдача статики | Nginx | Эффективный event-driven I/O |
| Легаси PHP/`.htaccess` хостинг | Apache | Гибкость per-directory конфигов |
| Балансировка L7 | Nginx / HAProxy | Контроль маршрутизации и health-поведения |
| Кэш перед приложением | Nginx `proxy_cache` | Снимает нагрузку с backend |

## Минимальный mental model

```text
Client
  │ HTTPS
  ▼
Nginx (:443)  ── TLS termination / routing / static / cache / rate limit
  │ HTTP (internal)
  ├──────────────► app-1:3000
  ├──────────────► app-2:3000
  └──────────────► static /var/www/site
```

## Команды, которые надо знать

```bash
nginx -t                  # проверить конфиг
nginx -s reload           # graceful reload
nginx -V                  # версия и модули сборки

apachectl configtest      # Apache: проверить конфиг
apachectl graceful        # Apache: graceful reload
systemctl status nginx

curl -I https://example.com
ss -lntp | grep nginx
tail -f /var/log/nginx/error.log
```

## Материалы

- [Nginx docs](https://nginx.org/en/docs/)
- [Nginx admin guide](https://docs.nginx.com/nginx/admin-guide/)
- [Apache HTTP Server docs](https://httpd.apache.org/docs/)
- [Mozilla SSL Configuration Generator](https://ssl-config.mozilla.org/)
