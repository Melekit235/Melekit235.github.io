# 01. Docker: Dockerfile и образы

## 1. Базовые понятия

- **Image** — read-only шаблон (слои). Из него создаются контейнеры.
- **Container** — запущенный (или остановленный) экземпляр образа с writable layer.
- **Layer** — слой изменений файловой системы; слои кэшируются.

```bash
docker build -t myapp:1.0 .
docker images
docker run --rm -p 8080:8080 myapp:1.0
docker history myapp:1.0
```

---

## 2. Dockerfile: основные инструкции

```dockerfile
# syntax=docker/dockerfile:1
FROM python:3.12-slim AS runtime

WORKDIR /app

# Сначала зависимости (лучше кэш)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Потом код
COPY . .

# Не root
RUN useradd -m appuser
USER appuser

EXPOSE 8080
ENV PYTHONUNBUFFERED=1

HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8080/health')"

CMD ["python", "app.py"]
```

| Инструкция | Назначение | Замечания |
|---|---|---|
| `FROM` | базовый образ/стадия | фиксируй версию |
| `WORKDIR` | рабочая директория | лучше абсолютный путь |
| `COPY` | копирование файлов | предпочтительнее `ADD` для обычных файлов |
| `RUN` | команда на сборке | объединяй логически, чисти кэш |
| `ENV` | переменная окружения | не для секретов |
| `ARG` | аргумент сборки | виден в истории сборки |
| `EXPOSE` | документирует порт | не публикует |
| `USER` | пользователь процесса | не root |
| `ENTRYPOINT` | основной исполняемый файл | фиксированная команда |
| `CMD` | аргументы по умолчанию | можно переопределить при `docker run` |

### ENTRYPOINT vs CMD

```dockerfile
ENTRYPOINT ["python", "app.py"]
CMD ["--port", "8080"]
```
Запуск: `python app.py --port 8080`. При `docker run image --port 9090` CMD заменится.

---

## 3. Кэш слоёв (важно для скорости)

Docker кэширует слои. Если изменился ранний слой — последующие пересобираются.

Плохой порядок:
```dockerfile
COPY . .
RUN pip install -r requirements.txt
```

Хороший:
```dockerfile
COPY requirements.txt .
RUN pip install -r requirements.txt
COPY . .
```

Советы:
- зависимости копировать отдельно;
- использовать `.dockerignore`;
- не `COPY . .` слишком рано.

`.dockerignore`:
```text
.git
__pycache__/
*.pyc
.env
node_modules/
dist/
.pytest_cache/
```

---

## 4. Multi-stage build

Уменьшает размер и убирает build-зависимости из runtime.

```dockerfile
# build stage
FROM golang:1.22-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -o /out/app ./cmd/app

# runtime stage
FROM gcr.io/distroless/static-debian12
WORKDIR /
COPY --from=build /out/app /app
USER nonroot:nonroot
ENTRYPOINT ["/app"]
```

Плюсы:
- маленький финальный образ;
- нет компилятора/исходников в прод-образе.

---

## 5. Теги и версионирование

```bash
docker build -t registry.example.com/myapp:1.2.3 .
docker tag myapp:1.2.3 registry.example.com/myapp:latest
docker push registry.example.com/myapp:1.2.3
```

Практика:
- в деплое использовать immutable теги (`1.2.3`, git SHA);
- `latest` не использовать как источник истины;
- фиксировать базовые образы (`python:3.12-slim`, а не просто `python`).

---

## 6. Оптимизация размера

- выбирать slim/alpine/distroless осознанно;
- multi-stage;
- чистить кэш пакетного менеджера в том же RUN слое;
- не копировать мусор (`.dockerignore`);
- не ставить лишние пакеты.

```dockerfile
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
  && rm -rf /var/lib/apt/lists/*
```

Проверка:
```bash
docker image ls
docker history myapp:1.0
dive myapp:1.0   # если установлен
```

---

## 7. Типовые ошибки

| Ошибка | Последствие | Что делать |
|---|---|---|
| `latest` в prod | непредсказуемые деплои | фиксировать версию/SHA |
| Нет `.dockerignore` | огромный контекст, утечки секретов | добавить `.dockerignore` |
| Секреты в `ARG/ENV/Dockerfile` | утечка в слоях/истории | runtime secrets / secret mounts |
| Запуск под root | высокий риск при компрометации | `USER` non-root |
| Один огромный слой с мусором | большой образ | оптимизировать слои |
| `ADD` вместо `COPY` без причины | неочевидное поведение | использовать `COPY` |

---

## Вопросы на собеседовании

1. **Что такое слой образа?**  
   Неизменяемый слой файловой системы. Слои переиспользуются и кэшируются.

2. **Почему важен порядок инструкций в Dockerfile?**  
   От него зависит кэш сборки и скорость CI.

3. **Разница CMD и ENTRYPOINT?**  
   ENTRYPOINT — базовая команда, CMD — дефолтные аргументы (легко переопределить).

4. **Зачем multi-stage build?**  
   Отделить сборку от runtime: меньше размер и поверхность атаки.

5. **Почему не стоит использовать `latest` в проде?**  
   Тег плавающий; нельзя надёжно воспроизвести и откатить.

6. **Как уменьшить размер образа?**  
   Slim base, multi-stage, `.dockerignore`, чистка кэша, минимум пакетов.

7. **Почему `COPY` предпочтительнее `ADD`?**  
   `COPY` прозрачнее; `ADD` имеет доп. поведение (распаковка/URL), которое редко нужно.