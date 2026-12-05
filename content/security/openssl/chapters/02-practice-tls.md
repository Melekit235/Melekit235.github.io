# 02. Практика OpenSSL и TLS

## 1. Базовые команды OpenSSL (must know)

> Команды ниже безопасны для диагностики/обучения. Не передавайте приватные ключи и не публикуйте реальные секреты.

### Сгенерировать приватный ключ

```bash
# ECDSA (частый современный выбор)
openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out server.key

# RSA (для совместимости)
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out server-rsa.key
```

### Посмотреть публичный ключ из приватного

```bash
openssl pkey -in server.key -pubout -out server.pub
```

### Создать CSR (запрос на сертификат)

```bash
openssl req -new -key server.key -out server.csr \
  -subj "/C=RU/ST=Moscow/L=Moscow/O=Example/OU=IT/CN=api.example.com"
```

Проверить CSR:

```bash
openssl req -in server.csr -noout -text
```

### Создать самоподписанный сертификат (для теста)

```bash
openssl req -x509 -new -key server.key -sha256 -days 365 \
  -out server.crt \
  -subj "/C=RU/ST=Moscow/L=Moscow/O=Example/OU=IT/CN=api.example.com"
```

### Выпустить сертификат из CSR (упрощённо, self-signed CA сценарий)

```bash
openssl x509 -req -in server.csr -CA ca.crt -CAkey ca.key -CAcreateserial \
  -out server.crt -days 365 -sha256
```

В реальной PKI нужно учитывать SAN, политики, продление, пути CA, права ключей.

## 2. Проверка сертификата, ключа и CSR

### Посмотреть сертификат

```bash
openssl x509 -in server.crt -noout -text
openssl x509 -in server.crt -noout -subject -issuer -dates -serial
```

Полезные поля:
- `Subject` / `Issuer`
- `Not Before` / `Not After`
- `Subject Alternative Name`
- `Public-Key`

### Проверить срок действия

```bash
openssl x509 -in server.crt -noout -enddate
```

Проверить, истечёт ли в ближайшие N секунд (0 = уже истёк):

```bash
openssl x509 -in server.crt -noout -checkend 0
openssl x509 -in server.crt -noout -checkend 2592000  # 30 дней
```

### Проверить соответствие ключа и сертификата

Идея: modulus/публичная часть (для RSA) или pubkey hash должны совпадать.

```bash
# универсальный способ (сравнить хеш публичного ключа)
openssl pkey -in server.key -pubout -outform pem | openssl sha256
openssl x509 -in server.crt -noout -pubkey | openssl sha256
```

Если хеши совпадают — ключ и сертификат соответствуют друг другу.

Для CSR:

```bash
openssl req -in server.csr -noout -pubkey | openssl sha256
```

## 3. Проверка цепочки доверия

### Базовая проверка

```bash
openssl verify server.crt
```

Если есть промежуточный CA:

```bash
openssl verify -CAfile root_ca.crt -untrusted intermediate.crt server.crt
```

### Что означают типовые результаты

- `OK` — цепочка построена и проверена.
- `unable to get local issuer certificate` — не хватает intermediate/root в доверенном наборе.
- `certificate has expired` — истёк срок.
- `self signed certificate` — самоподписанный сертификат не доверен.

## 4. Диагностика TLS через `s_client`

`openssl s_client` — удобный инструмент для проверки TLS-соединения.

### Базовая проверка HTTPS

```bash
openssl s_client -connect example.com:443 -servername example.com
```

`-servername` важен для SNI (когда на одном IP несколько доменов).

### Показать только цепочку/сертификаты

```bash
openssl s_client -connect example.com:443 -servername example.com -showcerts
```

### Ограничить протокол/настройки (пример)

```bash
openssl s_client -connect example.com:443 -servername example.com -tls1_2
```

### Проверить конкретный CA bundle

```bash
openssl s_client -connect example.com:443 -servername example.com -CAfile /path/to/ca-bundle.pem
```

На Windows/разных сборках путь к системному trust store может отличаться; в приложениях обычно используется свой CA bundle.

## 5. TLS handshake (высокий уровень)

Современный TLS (1.2/1.3) на интервью достаточно объяснить так:

1. **ClientHello** — клиент отправляет поддерживаемые версии, cipher suites, SNI, параметры.
2. **ServerHello** — сервер выбирает параметры и отправляет сертификат.
3. **Проверка сертификата** — клиент проверяет цепочку, срок, имя хоста, назначение.
4. **Согласование ключей** — стороны получают общий сессионный секрет (обычно через ECDHE).
5. **Защищённый канал** — дальше данные шифруются симметричными ключами.

### Что важно помнить

- Сертификат нужен для аутентификации сервера.
- Асимметричная часть дорогая/служебная, основной трафик идёт симметрично.
- В TLS 1.3 handshake короче и безопаснее по умолчанию (меньше устаревших опций).

## 6. Проверка hostname / SAN

Если сертификат выдан на `api.example.com`, а подключение идёт к `service.example.com`, будет ошибка несоответствия имени.

Что проверить:

```bash
openssl x509 -in server.crt -noout -text | grep -A2 "Subject Alternative Name"
```

(На Windows без grep можно использовать `findstr` или открыть `-text` полностью.)

Также важно подключаться с правильным `-servername` при SNI.

## 7. Конвертация форматов

### PEM <-> DER (сертификат)

```bash
openssl x509 -in cert.pem -outform der -out cert.der
openssl x509 -in cert.der -inform der -out cert.pem
```

### PEM/PFX (PKCS#12)

Собрать PFX (может включать key + cert + chain):

```bash
openssl pkcs12 -export -out bundle.pfx -inkey server.key -in server.crt -certfile chain.crt
```

Распаковать PFX:

```bash
openssl pkcs12 -in bundle.pfx -out extracted.pem -nodes
```

Флаг `-nodes` оставляет ключ незашифрованным — использовать только осознанно.

## 8. Типовые ошибки и как думать

| Ошибка/симптом | Вероятная причина | Что проверить |
|---|---|---|
| `certificate has expired` | Сертификат истёк | `-dates`, `-checkend`, время на сервере |
| `unable to get local issuer certificate` | Нет intermediate/CA в цепочке | Полная цепочка, `-showcerts`, `-CAfile` |
| `self signed certificate` | Самоподписанный сертификат не в trust store | Источник сертификата, доверенный CA |
| `hostname mismatch` | CN/SAN не совпадает с доменом | SAN, правильный домен, SNI |
| `wrong signature type` / alg mismatch | Несовместимость алгоритмов/настроек | Политики TLS, версия OpenSSL/клиента |
| `handshake failure` | Нет общих cipher/protocol, плохая конфигурация | Версии TLS, cipher suites, SNI, сертификат |
| `key values mismatch` | Сертификат не от этого ключа | Сравнить pubkey hash ключа и cert |

## 9. Практический чек-лист инцидента "TLS не работает"

1. Проверить домен и порт (`s_client -connect host:443 -servername host`).
2. Посмотреть срок сертификата (`x509 -noout -dates`).
3. Проверить SAN/hostname.
4. Проверить цепочку (`-showcerts`, `verify`).
5. Проверить соответствие cert/key.
6. Проверить, что сервер отдаёт fullchain (leaf + intermediate).
7. Проверить время на машине (clock skew ломает проверку срока).

## Краткое резюме

- `openssl genpkey/req/x509/s_client/verify` покрывают 80% базовой диагностики.
- Самые частые проблемы: срок, цепочка, SAN/hostname, mismatch ключа.
- Всегда проверяйте SNI (`-servername`) при диагностике HTTPS.
- Диагностика должна идти от симптома к фактам: даты, SAN, issuer/chain, key match.
