# 03. Docker: безопасность и troubleshooting

## 1. Базовые принципы безопасности

### Не запускать под root

```dockerfile
RUN useradd -m appuser
USER appuser
```

Проверка:
```bash
docker run --rm myapp:1.0 id
```

### Минимизировать образ
- slim/distroless;
- только нужные пакеты;
- multi-stage build;
- без shell/отладочных тулзов в runtime, если не нужны.

### Не хранить секреты в образе

Плохо:
```dockerfile
ENV DB_PASSWORD=supersecret
COPY .env /app/.env
```

Лучше:
- env на запуске из secret store;
- Docker/K8s secrets;
- mount секретов в runtime.

Проверять:
```bash
docker history --no-trunc myapp:1.0
```

### Сканирование образов и SBOM

```bash
trivy image myapp:1.0
docker scout cves myapp:1.0   # если доступен
```

Идея: проверять уязвимости и состав зависимостей в CI.

---

## 2. Runtime hardening (практика)

```bash
docker run --read-only --cap-drop ALL --cap-add NET_BIND_SERVICE \
  --security-opt no-new-privileges \
  --pids-limit 200 \
  --memory 512m --cpus 1.0 \
  -p 8080:8080 myapp:1.0
```

| Флаг | Зачем |
|---|---|
| `--read-only` | запрет записи в root FS |
| `--cap-drop ALL` | убрать Linux capabilities |
| `--cap-add ...` | вернуть только нужные |
| `no-new-privileges` | запрет эскалации привилегий |
| лимиты CPU/mem/pids | защита от resource exhaustion |

Не монтировать Docker socket в контейнер без крайней необходимости: это фактически root-доступ к хосту.

```text
/var/run/docker.sock  <- опасный mount
```

---

## 3. Диагностика контейнеров

### Статус и логи

```bash
docker ps -a
docker logs myapp
docker logs -f --tail=200 myapp
docker inspect myapp
```

`docker inspect` полезен для:
- env, mounts, networks;
- `State.ExitCode`, `OOMKilled`;
- команд запуска.

### Ресурсы

```bash
docker stats
docker top myapp
```

### Войти внутрь

```bash
docker exec -it myapp sh
# или bash, если есть
docker exec -it myapp /bin/sh -c "env | sort"
```

Если shell нет (distroless) — использовать debug-контейнер/копировать бинарники/смотреть логи.

---

## 4. Частые проблемы

### Контейнер сразу завершается

Причины:
- основной процесс завершился;
- ошибка в команде/аргументах;
- нет конфига/переменной.

Проверка:
```bash
docker ps -a
docker logs <container>
docker inspect <container> --format='{{.State.ExitCode}} {{.State.Error}}'
```

### `OOMKilled`

Симптом: контейнер убит по памяти.

```bash
docker inspect <container> --format='{{.State.OOMKilled}}'
docker stats
```

Решение: оптимизировать память приложения, поставить адекватный лимит, проверить утечки.

### Не видно сеть/порт

Чеклист:
```bash
docker ps                      # опубликован ли порт
docker port <container>
docker logs <container>        # слушает ли app
docker exec -it <container> sh # curl localhost внутри
```

Проверить, что приложение слушает `0.0.0.0`, а не `127.0.0.1` внутри контейнера.

### Permission denied на volume

Причины: UID/GID в контейнере не совпадает с владельцем файлов на хосте.

Проверка:
```bash
docker exec -it <container> id
ls -ln ./data
```

Решения: настроить владельца/права, запускать под нужным UID, использовать named volume.

### Image pull error

```bash
docker pull registry.example.com/myapp:1.2.3
```
Проверить: тег, доступ к registry, `docker login`, DNS/proxy.

---

## 5. Очистка

```bash
docker system df
docker image prune
docker container prune
docker volume prune      # осторожно: удалит неиспользуемые volumes
docker system prune      # осторожно
```

Не запускать `prune -a`/`volume prune` на машине с важными данными без понимания последствий.

---

## 6. Чеклист безопасного образа

- [ ] Базовый образ фиксированной версии.
- [ ] Multi-stage build.
- [ ] `.dockerignore` есть.
- [ ] Нет секретов в слоях.
- [ ] Non-root user.
- [ ] Только нужные пакеты.
- [ ] Healthcheck (если уместно).
- [ ] Сканирование уязвимостей в CI.
- [ ] Runtime limits и capabilities ограничены.

---

## Вопросы на собеседовании

1. **Почему non-root в контейнере важен?**  
   Уменьшает ущерб при компрометации приложения; вместе с другими ограничениями снижает риск эскалации.

2. **Почему нельзя монтировать docker.sock?**  
   Контейнер получает контроль над Docker daemon и фактически над хостом.

3. **Как понять, что контейнер убит по OOM?**  
   `docker inspect` покажет `OOMKilled=true`, плюс смотреть `docker stats` и лимиты.

4. **Контейнер работает, но порт не доступен. Что проверить?**  
   Порт опубликован? процесс слушает `0.0.0.0`? правильный port mapping? firewall? логи приложения.

5. **Как не утечь секреты в Docker image?**  
   Не класть в Dockerfile/ENV/ARG/.env в образ; использовать runtime secrets, проверять `docker history`.

6. **Что делает `--cap-drop ALL`?**  
   Убирает Linux capabilities; потом можно добавить минимально нужные.

7. **Как отлаживать образ, где нет shell?**  
   Смотреть логи/inspect, использовать ephemeral debug container, временный debug-образ.