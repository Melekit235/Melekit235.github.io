# Linux (основы для DevOps)

Практический хаб по Linux для собеседования и ежедневной работы: файловая система, права, процессы, systemd, сеть и troubleshooting.

## Как учить

1. Понять права и файловую систему — это база для всего.
2. Научиться дебажить процессы и сервисы через `systemctl`/`journalctl`.
3. Отработать сетевой troubleshooting (`ss`, `curl`, `dig`, DNS vs port vs firewall).
4. Пройти interview-вопросы и проговорить ответы вслух.

## Карта раздела

| Глава | Что внутри |
|---|---|
| [01. Файловая система и права](./chapters/01-filesystem-permissions.md) | структура FS, `rwx`, chmod/chown, umask, setuid/setgid/sticky, ACL, hard/symlink |
| [02. Процессы и systemd](./chapters/02-processes-systemd.md) | процессы, сигналы, unit-файлы, `systemctl`, `journalctl`, автозапуск, ресурсы |
| [03. Сеть и troubleshooting](./chapters/03-networking-troubleshooting.md) | ip/ss/curl/dig, DNS/TLS/ports, firewall, логи, алгоритм диагностики |
| [04. Interview Q&A](./chapters/04-interview.md) | типовые вопросы и короткие ответы |

## Быстрая шпаргалка

### Файлы и права
```bash
ls -la
chmod 750 script.sh
chown app:app /srv/app
umask 022
find /var/log -type f -name "*.log"
```

### Процессы и сервисы
```bash
ps aux | head
top
systemctl status nginx
systemctl restart nginx
journalctl -u nginx -f
```

### Сеть
```bash
ip a
ip r
ss -ltnp
curl -v https://example.com
dig example.com +short
```

### Диск и ресурсы
```bash
df -h
df -i
du -sh /var/* | sort -h
free -h
uptime
```

## Частые кейсы (что проверить первым)

| Симптом | Первые команды |
|---|---|
| Сервис не стартует | `systemctl status`, `journalctl -u <svc> -e` |
| Порт не доступен | `ss -ltnp`, `curl localhost:PORT`, firewall |
| Нет места | `df -h`, `df -i`, `du -sh` |
| DNS не резолвится | `dig`, `getent hosts`, `/etc/resolv.conf` |
| Высокая нагрузка | `uptime`, `top`, `vmstat`, `iostat` |

## Мини-чеклист перед собесом

- [ ] Могу объяснить `rwx` для файла и директории.
- [ ] Знаю разницу SIGTERM/SIGKILL.
- [ ] Умею дебажить systemd-сервис по логам.
- [ ] Различаю DNS, порт, firewall, TLS проблемы.
- [ ] Знаю, что смотреть при `No space left on device`.