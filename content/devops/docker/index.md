# Docker

Практический хаб по Docker: Dockerfile, образы, сети, volumes, Compose, безопасность и troubleshooting.

## Карта раздела

| Глава | Что внутри |
|---|---|
| [01. Dockerfile и образы](./chapters/01-dockerfile-images.md) | инструкции Dockerfile, слои и кэш, multi-stage, теги, оптимизация размера |
| [02. Сети, volumes, Compose](./chapters/02-networking-volumes-compose.md) | bridge/host, порт-маппинг, bind mount vs volume, compose.yaml, healthcheck/depends_on |
| [03. Безопасность и troubleshooting](./chapters/03-security-troubleshooting.md) | non-root, secrets, capabilities, read-only, OOM/логи/inspect, типовые поломки |
| [04. Interview Q&A](./chapters/04-interview.md) | вопросы и ответы по Docker |

## Быстрая шпаргалка

```bash
# Сборка и запуск
docker build -t myapp:1.0 .
docker run --rm -p 8080:8080 myapp:1.0

# Отладка
docker ps -a
docker logs -f --tail=200 myapp
docker exec -it myapp sh
docker inspect myapp

# Compose
docker compose up -d
docker compose logs -f
docker compose down

# Очистка (осторожно)
docker system df
docker image prune
```

## Базовые правила

- Фиксируй версии базовых образов и тегов приложения.
- Используй `.dockerignore`.
- Не клади секреты в Dockerfile/образ.
- Запускай процесс не от root.
- Для данных используй volumes, а не writable слой контейнера.
- Для готовности зависимостей в Compose — healthcheck + retry в приложении.

## Типовые проблемы

| Симптом | Что проверить |
|---|---|
| Контейнер сразу exited | `docker logs`, `docker inspect`, команду/ENV |
| Порт не открыт | `-p host:container`, слушает ли app `0.0.0.0` |
| OOMKilled | `docker inspect`, лимиты памяти, утечки |
| Нет данных после пересоздания | volume mount |
| Медленная сборка | порядок слоёв, `.dockerignore`, кэш зависимостей |