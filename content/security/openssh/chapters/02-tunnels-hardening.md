# 02. Туннели, hardening и практика

## 1. Hardening `sshd_config` (серверная сторона)

Файл обычно: `/etc/ssh/sshd_config` (Linux). После изменений проверяйте конфиг и перезапускайте/перечитывайте сервис осторожно, чтобы не потерять доступ.

```bash
# проверка синтаксиса (Linux/OpenSSH)
sshd -t

# пример перезапуска (зависит от distro)
sudo systemctl reload sshd
# или
sudo systemctl restart ssh
```

### Базовые рекомендации

| Настройка | Пример | Зачем |
|---|---|---|
| Отключить вход root по SSH | `PermitRootLogin no` | Уменьшает риск brute-force и ошибок |
| Отключить парольную аутентификацию | `PasswordAuthentication no` | Оставить только ключи |
| Явно включить pubkey auth | `PubkeyAuthentication yes` | Использовать ключи |
| Ограничить пользователей/группы | `AllowUsers deploy admin` | Минимизировать поверхность доступа |
| Отключить пустые пароли | `PermitEmptyPasswords no` | Базовая гигиена |
| Ограничить попытки | `MaxAuthTries 3` | Снижает шум brute-force |
| Отключить неиспользуемые механизмы | `X11Forwarding no` | Меньше лишних функций |
| Ограничить agent forwarding | `AllowAgentForwarding no` (если не нужно) | Снижает риск |

### Пример безопасного минимального фрагмента

```sshconfig
Port 22
Protocol 2
PermitRootLogin no
PubkeyAuthentication yes
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitEmptyPasswords no
MaxAuthTries 3
X11Forwarding no
AllowTcpForwarding no    # включать только если реально нужны туннели
AllowAgentForwarding no
Subsystem sftp /usr/lib/openssh/sftp-server
```

> Важно: перед отключением пароля убедитесь, что вход по ключу работает в отдельной сессии.

### Дополнительные меры (на уровне системы)

- Firewall (разрешить SSH только с нужных IP/VPN).
- Fail2ban / rate limiting.
- Обновления OpenSSH и ОС.
- Логи (`/var/log/auth.log`, `journalctl -u ssh`).
- Отдельные пользователи без shared-аккаунтов.

## 2. Port Forwarding (туннели)

SSH-туннель пробрасывает TCP-порт через зашифрованное SSH-соединение.

### 2.1 Local Port Forwarding (`-L`)

Вы открываете порт локально и трафик уходит через SSH-сервер к целевому хосту.

```bash
ssh -L 5433:127.0.0.1:5432 user@db-server
```

Смысл:
- `localhost:5433` на вашей машине -> туннель -> `127.0.0.1:5432` на стороне `db-server`.

Когда удобно:
- доступ к удалённой БД, которая слушает только localhost на сервере;
- доступ к админке во внутренней сети.

### 2.2 Remote Port Forwarding (`-R`)

Обратное направление: порт открывается на удалённой стороне и прокидывается к вам.

```bash
ssh -R 8080:127.0.0.1:3000 user@public-server
```

Смысл:
- подключение к `public-server:8080` -> туннель -> ваш локальный `127.0.0.1:3000`.

Когда удобно:
- временно показать локальный сервис коллеге/системе (осторожно с безопасностью).

На сервере может потребоваться `GatewayPorts`/настройки firewall.

### 2.3 Dynamic Port Forwarding (`-D`)

Создаёт локальный SOCKS-прокси.

```bash
ssh -D 1080 user@server.example.com
```

Смысл:
- приложения, умеющие SOCKS5, могут ходить в сеть через удалённый сервер.

Когда удобно:
- временный защищённый прокси;
- доступ к ресурсам, видимым с удалённого хоста.

### Сравнение

| Тип | Флаг | Кто открывает порт | Типовой сценарий |
|---|---|---|---|
| Local | `-L` | Локальная машина | Доступ к удалённой БД/вебу |
| Remote | `-R` | Удалённый сервер | Проброс локального сервиса наружу |
| Dynamic | `-D` | Локальная машина (SOCKS) | Прокси через удалённый хост |

## 3. ProxyJump и Bastion Host

### Bastion (jump host)

Bastion — промежуточный сервер, через который вы заходите во внутренние хосты.

Плохо: копировать приватный ключ на bastion.  
Лучше: `ProxyJump`.

### `ProxyJump` (`-J`)

```bash
ssh -J user@bastion.example.com user@internal-host
```

Через конфиг:

```sshconfig
Host internal-host
    HostName 10.0.2.15
    User ubuntu
    ProxyJump bastion.example.com
```

Плюсы:
- приватный ключ остаётся локально;
- проще и безопаснее, чем agent forwarding.

## 4. Копирование файлов: scp, sftp, rsync

### `scp` (просто скопировать)

```bash
scp ./app.tar.gz user@server:/opt/app/
scp user@server:/var/log/app.log ./app.log
```

Плюсы: быстро и просто.  
Минусы: меньше гибкости, чем rsync; в сложных сценариях лучше sftp/rsync.

### `sftp` (интерактивная передача)

```bash
sftp user@server
# команды внутри: ls, cd, get, put, mkdir
```

Удобно для ручной работы с файлами и каталогами.

### `rsync` (синхронизация)

```bash
rsync -avz ./site/ user@server:/var/www/site/
rsync -avz --delete ./site/ user@server:/var/www/site/
```

Плюсы:
- передаёт только изменения;
- удобен для деплоя/бэкапов;
- поддерживает рекурсию, права, компрессию.

`--delete` опасен, если перепутать направление/путь: удалит лишнее на целевой стороне.

### Что выбирать

| Инструмент | Когда использовать |
|---|---|
| `scp` | Быстро перекинуть 1-2 файла |
| `sftp` | Интерактивная работа/ручная передача |
| `rsync` | Синхронизация каталогов, деплой, резервные копии |

## 5. Troubleshooting (что проверять)

### 5.1 Не подключается вообще

Проверки:
- DNS/IP/порт: `ssh -vvv user@host`
- Доступность порта: `nc -vz host 22` / `Test-NetConnection host -Port 22` (Windows)
- Firewall/security group
- Слушает ли sshd на сервере

### 5.2 "Permission denied (publickey)"

Причины:
- не тот ключ;
- публичный ключ не добавлен в `authorized_keys`;
- неверные права на `.ssh`/`authorized_keys`;
- пользователь/ключ не тот;
- на сервере отключён `PubkeyAuthentication`.

Диагностика:

```bash
ssh -vvv user@host
```

На сервере смотреть логи:
```bash
sudo journalctl -u ssh -e
# или
sudo tail -f /var/log/auth.log
```

### 5.3 Предупреждение про host key changed

Не игнорировать. Проверить, была ли переустановка сервера. Если смена легитимна — удалить старый ключ из `known_hosts`.

### 5.4 Туннель не работает

Проверки:
- процесс SSH с туннелем действительно запущен;
- локальный порт слушается (`netstat`/`ss`);
- сервис на целевой стороне слушает нужный интерфейс/порт;
- `AllowTcpForwarding` не запрещён на сервере (для нужного сценария);
- firewall.

### 5.5 Медленно подключается

Возможные причины:
- DNS reverse lookup / настройки на сервере;
- GSSAPI/неподходящие методы auth;
- сетевые проблемы.

Смотреть `ssh -vvv` и логи сервера.

## 6. Безопасные привычки

- Используйте ключи с passphrase.
- Не шарьте приватные ключи и не копируйте их на серверы.
- Ограничивайте доступ по IP/VPN.
- Разделяйте аккаунты (не общий `ubuntu` для всех людей в проде, если можно).
- Включайте логирование и мониторинг auth-событий.
- Регулярно ревизируйте `authorized_keys`.

## Краткое резюме

- Hardening sshd начинается с ключей, отключения root/password login и ограничения доступа.
- `-L/-R/-D` покрывают основные сценарии туннелирования.
- `ProxyJump` — безопасная замена агент-forwarding для прыжков через bastion.
- Для файлов: `scp` просто, `sftp` интерактивно, `rsync` эффективно для синхронизации.
- При проблемах начинайте с `ssh -vvv` и серверных логов.
