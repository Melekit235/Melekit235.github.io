# 02. Docker: сети, volumes, Compose

## 1. Сети Docker

По умолчанию контейнеры изолированы. Сеть определяет, как они общаются.

### Типы сетей

| Тип | Когда использовать | Особенности |
|---|---|---|
| `bridge` (user-defined) | контейнеры на одном хосте | DNS по имени сервиса/контейнера, рекомендованный дефолт |
| `bridge` (default) | старый дефолт | без нормального service discovery по имени |
| `host` | нужен сетевой стек хоста (Linux) | без NAT, но меньше изоляции |
| `none` | без сети | изоляция |
| `overlay` | несколько Docker hosts (Swarm) | межхостовая сеть |

Команды:
```bash
docker network ls
docker network create app-net
docker network inspect app-net
docker run -d --name api --network app-net myapi:1.0
docker run -it --rm --network app-net curlimages/curl curl http://api:8080/health
```

### Важно про порты

`EXPOSE` в Dockerfile **не публикует** порт.
Публикация делается на запуске:

```bash
docker run -p 8080:80 nginx:1.27
# host_port:container_port
```

Проверка:
```bash
docker ps
docker port <container>
ss -ltnp | grep :8080
```

---

## 2. Volumes и bind mounts

Контейнерный filesystem эфемерный. Для данных нужны тома/маунты.

### Варианты

| Тип | Пример | Когда |
|---|---|---|
| Named volume | `mydata:/var/lib/postgresql/data` | данные БД/приложения |
| Bind mount | `./src:/app/src` | локальная разработка |
| tmpfs | `--tmpfs /tmp` | временные данные в RAM |

```bash
docker volume ls
docker volume create pgdata
docker run -d --name pg \
  -e POSTGRES_PASSWORD=secret \
  -v pgdata:/var/lib/postgresql/data \
  postgres:16
```

Bind mount:
```bash
docker run --rm -v ${PWD}:/app -w /app node:20 node index.js
```

### Права и нюансы
- bind mount может иметь проблемы прав UID/GID между хостом и контейнером;
- для БД обычно лучше named volume, не bind mount;
- бэкап volume: запуск временного контейнера и `tar`.

```bash
docker run --rm -v pgdata:/data -v ${PWD}:/backup alpine \
  tar czf /backup/pgdata.tgz -C /data .
```

---

## 3. docker-compose (Compose)

Compose описывает стек сервисов в YAML: сервисы, сети, volumes, env.

### Пример: app + postgres

`compose.yaml`:
```yaml
services:
  app:
    build: .
    image: myapp:dev
    ports:
      - "8080:8080"
    environment:
      DATABASE_URL: postgres://app:secret@db:5432/appdb
    depends_on:
      db:
        condition: service_healthy
    restart: unless-stopped

  db:
    image: postgres:16
    environment:
      POSTGRES_DB: appdb
      POSTGRES_USER: app
      POSTGRES_PASSWORD: secret
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U app -d appdb"]
      interval: 5s
      timeout: 3s
      retries: 10

volumes:
  pgdata:
```

Команды:
```bash
docker compose up -d
docker compose ps
docker compose logs -f app
docker compose exec db psql -U app -d appdb
docker compose down
docker compose down -v   # удалит named volumes (осторожно!)
```

### Полезные паттерны

```yaml
services:
  app:
    env_file:
      - .env
    volumes:
      - ./:/app          # только для dev
    command: ["python", "app.py"]
```

Переопределения:
```bash
docker compose -f compose.yaml -f compose.dev.yaml up -d
```

---

## 4. Переменные окружения и секреты

- `.env` удобен для локальной разработки.
- не коммитить реальные секреты.
- в prod лучше secrets manager / orchestrator secrets.

Проверка итоговой конфигурации:
```bash
docker compose config
```

---

## 5. Healthchecks и зависимости

`depends_on` без condition гарантирует только порядок старта контейнера, **не готовность** сервиса.

Правильно:
- `healthcheck` у зависимости;
- `depends_on.condition: service_healthy`.

Но приложение всё равно должно уметь ретраить подключения к БД.

---

## 6. Типовые команды отладки

```bash
docker compose ps
docker compose logs --tail=100 app
docker compose exec app sh
docker inspect <container>
docker stats
docker system df
```

Сеть внутри контейнера:
```bash
docker compose exec app sh -c "apk add --no-cache curl || true"
docker compose exec app curl -v http://db:5432
```

---

## 7. Типовые ошибки

| Ошибка | Симптом | Решение |
|---|---|---|
| Публикация не тот порт | сервис не доступен с хоста | проверить `-p host:container` |
| Использовать default bridge и ждать DNS по имени | имя не резолвится | user-defined network |
| `depends_on` без healthcheck | app падает, DB ещё не готова | healthcheck + retry в app |
| Хранить данные БД без volume | потеря данных при пересоздании | named volume |
| Коммитить `.env` с секретами | утечка | `.env.example`, secrets manager |
| `docker compose down -v` на прод-данных | удаление volume | осторожно, бэкапы |

---

## Вопросы на собеседовании

1. **Разница bind mount и named volume?**  
   Bind mount привязывает путь хоста; named volume управляется Docker и лучше для персистентных данных.

2. **Почему user-defined bridge лучше default?**  
   Есть встроенный DNS по именам контейнеров/сервисов и удобная изоляция.

3. **`EXPOSE` публикует порт?**  
   Нет. Публикует `-p` / `ports` в Compose.

4. **`depends_on` гарантирует готовность БД?**  
   Нет. Нужен healthcheck и retry-логика в приложении.

5. **Как посмотреть итоговый Compose-конфиг?**  
   `docker compose config`.

6. **Где хранить данные PostgreSQL в Docker?**  
   В named volume, смонтированном в `/var/lib/postgresql/data`.

7. **Как дебажить, что сервисы видят друг друга?**  
   `docker compose exec`, DNS/`curl` по имени сервиса, `docker network inspect`.