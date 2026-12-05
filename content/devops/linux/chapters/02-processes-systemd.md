# 02. Linux: процессы, сервисы, systemd

## 1. Процесс: что это

**Процесс** — запущенная программа с PID, памятью, файловыми дескрипторами, окружением, кодом выхода и родителем (PPID).

```bash
ps aux | head
ps -ef --forest
top
htop    # если установлен
```

Полезные поля:
- PID / PPID — процесс и родитель;
- USER — владелец;
- %CPU / %MEM — потребление;
- STAT — состояние (`R` running, `S` sleeping, `D` uninterruptible IO, `Z` zombie, `T` stopped).

### Жизненный цикл

```text
fork/exec -> running/sleeping -> exit(code) -> zombie (пока родитель не заберёт статус)
```

Zombie — не "процесс, который ест CPU", а запись о завершённом процессе, чей exit status не прочитан родителем.

---

## 2. Сигналы

```bash
kill -TERM <pid>   # вежливо попросить завершиться (SIGTERM, 15)
kill -KILL <pid>   # немедленно убить ядром (SIGKILL, 9)
kill -HUP <pid>    # часто перечитать конфиг (зависит от программы)
kill -STOP <pid>   # остановить
kill -CONT <pid>   # продолжить
```

| Сигнал | Номер | Смысл | Когда |
|---|---:|---|---|
| SIGTERM | 15 | корректное завершение | дефолт для остановки |
| SIGKILL | 9 | безусловное убийство | когда не отвечает (последний вариант) |
| SIGHUP | 1 | hangup/reload | reload конфига (не всегда) |
| SIGINT | 2 | Ctrl+C | интерактивная остановка |

**Практика:** сначала SIGTERM, дать время на graceful shutdown, потом SIGKILL.

---

## 3. systemd: базовые понятия

`systemd` — init-система и менеджер сервисов (PID 1 в большинстве современных дистрибутивов).

Объекты:
- **unit** — сущность, которой управляет systemd (`.service`, `.timer`, `.socket`, `.mount`, `.target`);
- **service** — unit для демона/процесса;
- **target** — группа юнитов (аналог "режима запуска").

```bash
systemctl status nginx
systemctl start nginx
systemctl stop nginx
systemctl restart nginx
systemctl reload nginx
systemctl enable nginx     # автозапуск
systemctl disable nginx
systemctl daemon-reload    # после изменения unit-файлов
```

Проверка состояния:
```bash
systemctl is-active nginx
systemctl is-enabled nginx
systemctl list-units --type=service
systemctl list-unit-files --type=service
```

---

## 4. Unit-файл сервиса (пример)

`/etc/systemd/system/myapp.service`:

```ini
[Unit]
Description=My Python API
After=network.target
Wants=network-online.target

[Service]
Type=simple
User=app
Group=app
WorkingDirectory=/srv/myapp
EnvironmentFile=/etc/myapp/myapp.env
ExecStart=/srv/myapp/venv/bin/python /srv/myapp/app.py
Restart=on-failure
RestartSec=5
# Безопасность (по возможности)
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

После изменения:
```bash
sudo systemctl daemon-reload
sudo systemctl enable --now myapp
sudo systemctl status myapp
```

### Важные директивы

| Директива | Смысл |
|---|---|
| `After/Wants/Requires` | порядок и зависимости |
| `User/Group` | под кем запускать |
| `ExecStart` | команда запуска |
| `Restart` | политика перезапуска (`always`, `on-failure`, `no`) |
| `EnvironmentFile` | переменные окружения из файла |
| `WorkingDirectory` | рабочая директория |
| `WantedBy=multi-user.target` | привязка к обычному серверному режиму |

---

## 5. journalctl (логи)

```bash
journalctl -u nginx -e                 # логи сервиса, к концу
journalctl -u nginx -f                 # follow (как tail -f)
journalctl -u nginx --since "10 min ago"
journalctl -u nginx --since "2026-12-05 10:00" --until "2026-12-05 11:00"
journalctl -p err -b                   # ошибки с текущей загрузки
journalctl -xe                         # последние события + контекст
```

Практика дебага:
1. `systemctl status myapp` — код выхода, последние строки.
2. `journalctl -u myapp -e` — подробная ошибка.
3. Проверить `ExecStart`, права, env, порты, конфиг.

---

## 6. Ресурсы и лимиты

### Быстрый просмотр

```bash
uptime
free -h
vmstat 1 5
mpstat 1 5      # если sysstat установлен
pidstat 1 5
ps -eo pid,ppid,cmd,%mem,%cpu --sort=-%cpu | head
```

### Открытые файлы / порты

```bash
ss -ltnp                 # слушающие TCP порты
ss -tunap                # все соединения
lsof -p <pid>            # файлы процесса
lsof -i :8080            # кто слушает порт
```

### systemd resource control (база)

Можно ограничивать ресурсы сервиса (cgroups): `MemoryMax=`, `CPUQuota=` и т.п.

```ini
[Service]
MemoryMax=512M
CPUQuota=80%
```

---

## 7. Фоновые задачи

### cron

```bash
crontab -l
crontab -e
```

Формат:
```text
* * * * * command
│ │ │ │ │
│ │ │ │ └─ день недели (0-7)
│ │ │ └─── месяц
│ │ └───── день месяца
│ └─────── час
└───────── минута
```

Пример:
```cron
*/5 * * * * /usr/local/bin/healthcheck.sh >> /var/log/health.log 2>&1
```

### systemd timer (альтернатива cron)

Плюсы: логи в journald, зависимости, `Restart`, единая модель.

---

## 8. Типовые ошибки

- Запускать сервис под root без необходимости.
- Не ставить `Restart`/`RestartSec` для критичного демона.
- Забыть `daemon-reload` после правки unit-файла.
- Хранить секреты в unit-файле вместо `EnvironmentFile` с правами `600`.
- Убивать сразу `SIGKILL`, не давая приложению закрыть соединения.
- Игнорировать код выхода в `systemctl status`.

---

## Вопросы на собеседовании

1. **Что такое zombie process?**  
   Завершённый процесс, запись о котором ещё не считана родителем (`wait`). Не занимает CPU, но занимает слот в таблице процессов.

2. **Разница SIGTERM и SIGKILL?**  
   SIGTERM можно обработать (graceful shutdown); SIGKILL обработать нельзя.

3. **Как посмотреть логи сервиса systemd?**  
   `journalctl -u <service> -f` / `-e` / `--since`.

4. **Что делает `systemctl enable`?**  
   Включает автозапуск (создаёт symlink в target). Не запускает немедленно (для этого `--now`).

5. **Что делать после изменения unit-файла?**  
   `systemctl daemon-reload`, затем `restart`/`reload` сервиса.

6. **Как найти, кто слушает порт?**  
   `ss -ltnp | grep :PORT` или `lsof -i :PORT`.

7. **Cron или systemd timer?**  
   Для простого — cron ок. Для наблюдаемости/зависимостей/перезапусков удобнее timer.