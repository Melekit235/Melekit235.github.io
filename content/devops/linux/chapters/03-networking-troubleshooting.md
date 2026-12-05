# 03. Linux: сеть и troubleshooting

## 1. Базовая диагностика сети

### Интерфейсы и адреса

```bash
ip a                  # адреса интерфейсов
ip link               # состояние линков
ip r                  # маршруты (default gateway)
ip neigh              # ARP/neighbor table
```

### DNS

```bash
resolvectl status     # systemd-resolved (если используется)
cat /etc/resolv.conf
getent hosts example.com
dig example.com +short
nslookup example.com
```

### Доступность и путь

```bash
ping -c 4 8.8.8.8          # проверка IP-связности
ping -c 4 google.com       # проверка DNS + связности
traceroute google.com      # путь пакетов (или tracepath)
curl -v https://example.com
curl -I https://example.com
```

Разделяй проблемы:
- не резолвится DNS;
- нет маршрута;
- порт закрыт/фильтруется;
- сервис слушает не на том интерфейсе;
- TLS/сертификат.

---

## 2. Порты и соединения

```bash
ss -ltnp                 # listening TCP + процесс
ss -lunp                 # listening UDP
ss -tunap                # все TCP/UDP соединения
```

Примеры:
```bash
ss -ltnp | grep :80
curl -v http://127.0.0.1:8080/health
```

Если порт не слушается — сервис не запущен или слушает другой адрес (например только `127.0.0.1`, а не `0.0.0.0`).

---

## 3. HTTP/HTTPS отладка

```bash
curl -v https://api.example.com/health
curl -H "Host: example.com" http://127.0.0.1/
curl -X POST -H "Content-Type: application/json" \
  -d '{"a":1}' http://localhost:8080/api
```

Что смотреть в `curl -v`:
- DNS resolution;
- TCP connect;
- TLS handshake;
- HTTP status/headers;
- redirect.

### TLS/сертификаты

```bash
openssl s_client -connect example.com:443 -servername example.com
openssl x509 -in cert.pem -noout -dates -subject -issuer
```

Типовые проблемы: истёк сертификат, неправильный SAN, неполная цепочка, неправильное время на сервере.

---

## 4. Firewall (кратко)

### nftables/iptables (низкий уровень)

```bash
sudo iptables -S
sudo iptables -L -n -v
sudo nft list ruleset
```

### ufw/firewalld (фронтенды)

```bash
sudo ufw status verbose
sudo firewall-cmd --list-all
```

Симптом "connection timed out" часто про firewall/security group; "connection refused" — порт не слушается.

---

## 5. Логи и системная диагностика

```bash
dmesg -T | tail
journalctl -xe
journalctl -k -b                 # kernel logs
journalctl -u nginx --since "10 min ago"
tail -f /var/log/nginx/error.log
```

### Диск

```bash
df -h                 # место
df -i                 # inodes
du -sh /var/* | sort -h
lsblk
```

Частый кейс: сервис "падает странно" — закончились диск или inodes.

### CPU / память / нагрузка

```bash
uptime
top
free -h
vmstat 1
iostat -xz 1          # sysstat
```

Понимание load average:
- сравнивать с количеством CPU cores;
- высокий load при низком CPU может означать IO wait.

---

## 6. Поиск по файлам и тексту

```bash
grep -R "ERROR" /var/log/myapp
grep -RIn "timeout" /etc/nginx
find /etc -name "*.conf"
awk '{print $1}' access.log | sort | uniq -c | sort -nr | head
sed -n '1,50p' file.txt
```

Для быстрых расследований полезно комбинировать:
```bash
journalctl -u myapp --since "1 hour ago" | grep -i "error" | tail -n 50
```

---

## 7. Алгоритм troubleshooting (на собесе любят)

1. **Зафиксировать симптом.** Что именно не работает? для всех или одного? когда началось?
2. **Проверить область.** DNS / сеть / порт / приложение / зависимость / диск.
3. **Собрать факты.** логи, статус сервиса, метрики, recent changes.
4. **Сузить гипотезы.** воспроизвести, сравнить с рабочим окружением.
5. **Исправить минимально.** одна правка — одна проверка.
6. **Зафиксировать причину и профилактику.**

### Пример: "сайт не открывается"

```bash
# 1. Сервис жив?
systemctl status nginx

# 2. Порт слушается?
ss -ltnp | grep :443

# 3. Локально отвечает?
curl -Ik https://127.0.0.1 -H "Host: example.com"

# 4. Снаружи/сеть?
curl -Iv https://example.com

# 5. DNS/сертификат/файрвол?
dig example.com +short
openssl s_client -connect example.com:443 -servername example.com
```

---

## 8. Частые кейсы и причины

| Симптом | Возможная причина | Что проверить |
|---|---|---|
| `Connection refused` | ничего не слушает порт | `ss -ltnp`, статус сервиса |
| `Connection timed out` | firewall/route/security group | сеть, firewall, маршруты |
| `Name or service not known` | DNS | `resolv.conf`, `dig`, `getent hosts` |
| 502 от nginx | backend не отвечает | upstream, app logs, порт backend |
| 504 от nginx | backend слишком долго отвечает | timeout, нагрузка, DB |
| `No space left on device` | диск/inodes заполнены | `df -h`, `df -i`, `du -sh` |
| Сервис падает после рестарта | плохой конфиг/env/права | `journalctl -u`, `status`, ExecStart |

---

## Вопросы на собеседовании

1. **Как отличить DNS-проблему от сетевой?**  
   `ping 8.8.8.8` vs `ping domain`. Если по IP ок, а по имени нет — DNS.

2. **`Connection refused` vs `timed out`?**  
   Refused — хост доступен, но порт закрыт. Timed out — нет ответа по пути (фильтр/маршрут/хост недоступен).

3. **Как понять, какой процесс слушает порт?**  
   `ss -ltnp | grep :PORT` / `lsof -i :PORT`.

4. **Что проверить при 502 от Nginx?**  
   Жив ли backend, слушает ли порт, что в логах backend/nginx, правильный ли upstream.

5. **Сервис не стартует после изменения unit. Что делать?**  
   `systemctl daemon-reload`, `systemctl status`, `journalctl -u service -e`, проверить ExecStart/права/env.

6. **Закончился диск — симптомы?**  
   Ошибки записи, падения приложений, невозможность создать файлы. Проверить `df -h` и `df -i`.

7. **Первый шаг troubleshooting?**  
   Уточнить и воспроизвести симптом, оценить blast radius, потом собирать факты (логи/статусы/метрики).