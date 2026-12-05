# OpenSSH: руководство для собеседования

Раздел про практическое использование SSH: как устроено подключение, ключи, конфигурация клиента/сервера, туннели, передача файлов и диагностика.

## Как пользоваться

- Сначала разберите модель работы SSH и аутентификацию по ключам.
- Затем изучите hardening и туннели — это частые практические вопросы.
- Для быстрого повторения используйте главу с вопросами и ответами.

## Главы

1. [Ключи и аутентификация](./chapters/01-keys-auth.md) — как работает SSH, ed25519/rsa, ssh-keygen/copy-id, ssh_config, known_hosts, agent.
2. [Туннели, hardening и практика](./chapters/02-tunnels-hardening.md) — sshd_config hardening, local/remote/dynamic forwarding, ProxyJump, scp/sftp/rsync, troubleshooting.
3. [Вопросы и ответы для собеседования](./chapters/03-interview.md) — 25+ практических Q&A.

## Что важно уметь объяснить

| Тема | Что обычно спрашивают |
|---|---|
| Базовая модель SSH | Что происходит при подключении, зачем known_hosts |
| Ключи | Чем ed25519 отличается от RSA, где хранится приватный ключ |
| Аутентификация | Пароль vs ключ, agent forwarding риски |
| Конфиги | `~/.ssh/config` и `/etc/ssh/sshd_config` |
| Туннели | Local/Remote/Dynamic forwarding, ProxyJump |
| Hardening | Отключение root/password, ограничение пользователей, fail2ban (на уровне идеи) |

## Мини-чеклист

- Понимаю разницу между приватным и публичным ключом.
- Знаю, зачем `known_hosts`.
- Умею объяснить local и remote port forwarding.
- Могу назвать базовые меры hardening для sshd.
- Знаю, чем `scp`, `sftp`, `rsync` отличаются по сценариям.
