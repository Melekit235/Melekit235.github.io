# 01. Типы данных и базовые команды

## Зачем это на собеседовании

Большинство практических вопросов про Redis сводятся к выбору структуры данных. Правильный тип даёт простое решение и предсказуемую производительность; неправильный — костыли и проблемы с памятью/конкурентностью.

## 1. Модель Redis

- Redis хранит данные в памяти (in-memory), поэтому операции обычно очень быстрые.
- Базовая модель: **ключ -> значение**. Значение имеет тип (String, Hash, List и т.д.).
- Ключи обычно именуют по схеме `object:id:field`, например `user:42:profile`.
- Redis однопоточный по выполнению команд (упрощённо), но это не значит, что в системе нет конкуренции между клиентами.

```bash
# Подключение
redis-cli -h 127.0.0.1 -p 6379
redis-cli PING
# PONG

# Общие команды по ключам
SET demo "hello"
EXISTS demo          # 1
TYPE demo            # string
DEL demo             # 1
```

## 2. String

Самый базовый тип: строка/число/бинарные данные (до 512 MB). Подходит для кеша, счетчиков, флагов, токенов.

| Команда | Что делает | Пример |
|---|---|---|
| `SET key value [EX sec] [NX\|XX]` | Установить значение (+ TTL/условие) | `SET session:1 abc EX 3600 NX` |
| `GET key` | Получить значение | `GET session:1` |
| `MSET/MGET` | Несколько ключей за раз | `MSET a 1 b 2` |
| `INCR/DECR` | Атомарно +1/-1 (для целых) | `INCR page:views` |
| `INCRBY/DECRBY` | Атомарно +/- N | `INCRBY balance:42 100` |
| `SETNX` | Установить, если ключа нет | `SETNX lock:order:1 1` |

```bash
SET user:42:name "Alice"
GET user:42:name                 # "Alice"

SET otp:42 "123456" EX 300       # TTL 5 минут
TTL otp:42                       # оставшиеся секунды

INCR stats:signup:2026-12-04     # 1
INCR stats:signup:2026-12-04     # 2

# Атомарная установка только если не существует (хорошо для идемпотентности/локов)
SET lock:payment:77 "worker-1" NX EX 30
```

**Когда использовать:** кеш JSON-ответа, счетчик просмотров, rate limit токен, простой lock, feature flag.

## 3. Hash

Хэш — набор полей и значений внутри одного ключа. Удобен для объектов (профиль пользователя, настройки), когда нужно читать/обновлять отдельные поля.

| Команда | Что делает | Пример |
|---|---|---|
| `HSET key field value` | Установить поле(я) | `HSET user:42 name Alice age 30` |
| `HGET key field` | Получить поле | `HGET user:42 name` |
| `HMGET/HGETALL` | Несколько/все поля | `HGETALL user:42` |
| `HINCRBY` | Атомарно увеличить поле | `HINCRBY user:42 balance 50` |
| `HDEL/HEXISTS` | Удалить/проверить поле | `HEXISTS user:42 age` |

```bash
HSET user:42 name "Alice" city "Minsk" plan "pro"
HGET user:42 name                # "Alice"
HINCRBY user:42 login_count 1    # 1
HGETALL user:42
# 1) "name" 2) "Alice" 3) "city" 4) "Minsk" 5) "plan" 6) "pro" 7) "login_count" 8) "1"
```

**Когда использовать:** объект с полями, которые обновляются отдельно. Не стоит класть в один hash "всё на свете" без TTL/границ размера.

**Hash vs String(JSON):**
- Hash удобен для частичных обновлений полей.
- String(JSON) удобен, если объект читается/пишется целиком и структура сложная/вложенная.

## 4. List

Список — упорядоченная коллекция строк (двусторонняя очередь/стек). Быстрые операции по краям.

| Команда | Что делает | Пример |
|---|---|---|
| `LPUSH/RPUSH` | Добавить слева/справа | `LPUSH queue:email job1` |
| `LPOP/RPOP` | Забрать слева/справа | `RPOP queue:email` |
| `LRANGE key start stop` | Диапазон элементов | `LRANGE feed:42 0 9` |
| `LLEN` | Длина | `LLEN queue:email` |
| `BLPOP/BRPOP` | Блокирующее извлечение | `BRPOP queue:email 5` |

```bash
RPUSH queue:email "job:1" "job:2" "job:3"
LRANGE queue:email 0 -1          # ["job:1", "job:2", "job:3"]
LPOP queue:email                 # "job:1"
LLEN queue:email                 # 2

# Простой worker (блокируется до 5 сек, если очередь пуста)
BRPOP queue:email 5
```

**Когда использовать:** простая очередь, лента последних событий, буфер. Для сложных очередей (ack, retry, consumer groups) чаще берут Redis Streams или отдельный брокер.

## 5. Set

Множество уникальных строк без порядка. Хорошо для членства, тегов, уникальных посетителей.

| Команда | Что делает | Пример |
|---|---|---|
| `SADD` | Добавить элементы | `SADD online:u 42 43` |
| `SREM` | Удалить | `SREM online:u 42` |
| `SISMEMBER` | Проверить членство | `SISMEMBER online:u 42` |
| `SMEMBERS/SCARD` | Все элементы/размер | `SCARD online:u` |
| `SUNION/SINTER/SDIFF` | Объединение/пересечение/разность | `SINTER tag:redis tag:db` |

```bash
SADD post:10:likes user:1 user:2 user:2
SCARD post:10:likes              # 2 (дубликат не добавился)
SISMEMBER post:10:likes user:1   # 1

SADD skills:alice redis sql go
SADD skills:bob redis python sql
SINTER skills:alice skills:bob   # ["redis", "sql"]
```

**Когда использовать:** уникальные теги, лайки (кто лайкнул), проверка "уже видел/уже отправляли".

## 6. Sorted Set (ZSet)

Множество уникальных элементов, у каждого есть числовой `score`. Элементы отсортированы по score. Идеально для рейтингов, топов, расписаний.

| Команда | Что делает | Пример |
|---|---|---|
| `ZADD key score member` | Добавить/обновить | `ZADD leaderboard 120 user:1` |
| `ZINCRBY` | Изменить score | `ZINCRBY leaderboard 10 user:1` |
| `ZRANGE/ZREVRANGE` | По позиции (возр/убыв) | `ZREVRANGE leaderboard 0 9 WITHSCORES` |
| `ZRANK/ZREVRANK` | Позиция элемента | `ZREVRANK leaderboard user:1` |
| `ZRANGEBYSCORE` | По диапазону score | `ZRANGEBYSCORE leaderboard 100 200` |

```bash
ZADD leaderboard 100 "user:1" 250 "user:2" 180 "user:3"
ZINCRBY leaderboard 30 "user:1"          # score user:1 = 130
ZREVRANGE leaderboard 0 2 WITHSCORES
# 1) "user:2" 2) "250" 3) "user:3" 4) "180" 5) "user:1" 6) "130"
ZREVRANK leaderboard "user:2"            # 0 (первое место)
```

**Когда использовать:** лидерборды, приоритетные очереди, top-N, задачи по времени (score = unix timestamp).

```bash
# "Очередь" отложенных задач по времени
ZADD delayed:jobs 1764921600 "send-report:1"
# Выбрать задачи, которые пора выполнить
ZRANGEBYSCORE delayed:jobs -inf 1764921660 LIMIT 0 100
```

## 7. TTL и управление ключами

TTL (time-to-live) — время жизни ключа. Основа кеширования и временных данных.

```bash
SET cache:product:10 "{...}" EX 60   # секунды
SET cache:product:10 "{...}" PX 60000 # миллисекунды
EXPIRE cache:product:10 120           # задать TTL существующему ключу
TTL cache:product:10                  # сколько осталось секунд (-2 нет ключа, -1 без TTL)
PERSIST cache:product:10              # убрать TTL

# Безопасное удаление по шаблону (НЕ использовать KEYS в проде)
SCAN 0 MATCH "cache:product:*" COUNT 100
```

**Важно:** `KEYS pattern` блокирует Redis на время обхода и опасен на проде. Для обхода используйте `SCAN`.

## 8. Атомарность и транзакции (базово)

- Одна команда Redis атомарна.
- `MULTI/EXEC` — транзакция: команды выполняются последовательно без вмешательства других команд между ними.
- Это **не** транзакция как в SQL с rollback на ошибку логики; при ошибке выполнения часть команд может выполниться.
- `WATCH` — оптимистическая блокировка: `EXEC` не выполнится, если ключ изменился.

```bash
WATCH balance:42
val=$(redis-cli GET balance:42)
MULTI
DECRBY balance:42 100
EXEC
# Если balance:42 изменился после WATCH, EXEC вернёт nil (транзакция не применена)
```

## 9. Выбор структуры данных (шпаргалка)

| Задача | Структура | Почему |
|---|---|---|
| Кеш ответа/API/HTML | String | Просто, TTL, целиком читается |
| Счетчик просмотров/лимит | String (`INCR`) | Атомарный инкремент |
| Профиль пользователя | Hash | Обновление отдельных полей |
| Очередь задач (простая) | List | Быстрый push/pop по краям |
| Уникальные посетители/теги | Set | Уникальность, операции множеств |
| Рейтинг, топ-N | Sorted Set | Сортировка по score |
| Отложенные задачи | Sorted Set | score = timestamp |
| Сессия | String/Hash + TTL | Быстрый доступ, автоистечение |

## Частые ошибки

- Использовать `KEYS *` в продакшене.
- Хранить огромные JSON в одном ключе без продуманного TTL/инвалидации.
- Выбирать List там, где нужен top-N по score (нужен ZSet).
- Забывать про TTL для кеша → утечка памяти.
- Делать lock через `SETNX` и `EXPIRE` двумя командами (неатомарно).
