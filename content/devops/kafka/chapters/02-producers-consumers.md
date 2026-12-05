# 02. Kafka: Producers & Consumers

## 1. Producer: как отправляются сообщения

Поток отправки (упрощённо):
1. `send()` сериализует key/value.
2. Partitioner выбирает партицию.
3. Сообщение попадает в batch в `RecordAccumulator`.
4. Sender thread отправляет batch брокеру-лидеру партиции.
5. Брокер отвечает ack в зависимости от `acks`.

### Базовый пример (консоль)

```bash
kafka-console-producer.sh --bootstrap-server kafka:9092 --topic orders \
  --property parse.key=true --property key.separator=:
# > u42:{"orderId":1001,"status":"created"}
```

### Важные настройки producer

```properties
bootstrap.servers=kafka1:9092,kafka2:9092
acks=all
enable.idempotence=true
retries=2147483647
max.in.flight.requests.per.connection=5
linger.ms=10
batch.size=32768
compression.type=lz4
delivery.timeout.ms=120000
request.timeout.ms=30000
```

| Настройка | Зачем | Практика |
|---|---|---|
| `acks=0/1/all` | гарантия записи | `all` для критичных данных |
| `enable.idempotence` | защита от дублей при retry | включать почти всегда |
| `retries` | повторы при временных ошибках | большие, но ограничивать `delivery.timeout.ms` |
| `linger.ms` / `batch.size` | батчинг/производительность | небольшая задержка ради throughput |
| `compression.type` | меньше сеть/диск | `lz4`/`zstd` |
| `max.in.flight.requests.per.connection` | параллельность отправки | при idempotence безопасно до 5 (с упорядочиванием) |

---

## 2. acks, retries, idempotence

### acks

- `acks=0` — не ждём подтверждения. Максимальная скорость, возможна потеря.
- `acks=1` — leader записал локально, ответил. Потеря возможна при падении leader до репликации.
- `acks=all` (`-1`) — leader ждёт подтверждения от всех реплик в ISR (минимум определяется `min.insync.replicas`).

Комбинация для надёжности:
```properties
# broker/topic
min.insync.replicas=2
# producer
acks=all
enable.idempotence=true
```

### Retries и дубли

Сетевые ошибки/временная недоступность лидера -> producer ретраит. Без идемпотентности ретрай может создать дубль.

Идемпотентный producer (Kafka >= 0.11, современно по умолчанию в новых клиентах):
- присваивает producer ID (PID) и sequence number на партицию;
- брокер отбрасывает дубликаты с тем же PID+sequence.

```text
Ошибка: org.apache.kafka.common.errors.NotEnoughReplicasException
Причина: ISR меньше min.insync.replicas.
Действие: проверить состояние брокеров/ISR, не понижать гарантии вслепую.
```

```text
Ошибка: org.apache.kafka.common.errors.TimeoutException: Expiring N record(s)
Причина: брокер недоступен/перегружен/не хватает ISR, batching+timeout.
Действие: проверить broker health, сеть, delivery.timeout.ms/request.timeout.ms.
```

---

## 3. Partitioning (ключи)

Partitioner решает, в какую партицию отправить запись.

- Есть key -> одинаковый key -> одна и та же партиция (пока число партиций стабильно).
- Нет key -> распределение по партициям (sticky partitioner батчит на одну партицию для эффективности).
- Можно задать partition явно (редко, обычно не нужно).

```java
// Идея: key = business id
producer.send(new ProducerRecord<>("orders", "user-42", "{\"orderId\":1001}"));
```

Практические правила:
- Выбирай key по требованию к порядку (`orderId`, `userId`, `accountId`).
- Избегай "горячих" ключей (hot key) — одна партиция станет бутылочным горлышком.
- Если нужен глобальный порядок — одна партиция (но нет параллелизма чтения).

---

## 4. Consumer и consumer groups

- **Consumer group** — набор консюмеров, совместно читающих топик.
- Каждая партиция в один момент времени назначается максимум одному консюмеру внутри группы.
- Разные группы читают топик независимо (каждая со своими offsets).

```text
Topic orders: P0,P1,P2,P3
Group A: C1 <- P0,P1; C2 <- P2,P3   (параллелизм 2)
Group B: Cx <- P0,P1,P2,P3          (независимая группа)
```

```bash
kafka-console-consumer.sh --bootstrap-server kafka:9092 --topic orders \
  --group orders-svc --from-beginning

kafka-consumer-groups.sh --bootstrap-server kafka:9092 --describe --group orders-svc
```

Пример `--describe`:
```text
GROUP      TOPIC  PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG  CONSUMER-ID  HOST  CLIENT-ID
orders-svc orders 0          120             125             5    c1-...       /10.0.0.5 c1
```

`LAG = LOG-END-OFFSET - CURRENT-OFFSET`.

---

## 5. Rebalance

**Rebalance** — перераспределение партиций между консюмерами группы.

Когда происходит:
- консюмер присоединился/вышел/упал;
- изменилось число партиций топика;
- истёк `session.timeout.ms` / не пришёл heartbeat;
- превышен `max.poll.interval.ms` (долгая обработка).

Основные настройки:

```properties
group.id=orders-svc
enable.auto.commit=false
auto.offset.reset=latest            # earliest|latest|none
session.timeout.ms=45000
heartbeat.interval.ms=15000
max.poll.interval.ms=300000
max.poll.records=500
partition.assignment.strategy=org.apache.kafka.clients.consumer.CooperativeStickyAssignor
```

Проблемы:
- **Stop-the-world rebalance** (eager) останавливает обработку на время переразбалансировки.
- **CooperativeStickyAssignor** снижает паузы: перераспределяет постепенно, сохраняя часть назначений.

Симптомы плохого rebalance:
- lag скачет, обработка "замирает";
- в логах `RebalanceInProgressException`, `CommitFailedException`.

---

## 6. Commits и delivery semantics

Offset commit — фиксация позиции обработки.

### Auto commit

```properties
enable.auto.commit=true
auto.commit.interval.ms=5000
```

Риск: offset может закоммититься до фактической обработки -> потеря при сбое (at-most-once поведение на части сценариев). Или наоборот, при падении до коммита -> дубли.

### Manual commit

```java
while (true) {
  ConsumerRecords<String, String> records = consumer.poll(Duration.ofMillis(500));
  for (var r : records) {
    process(r); // бизнес-логика
  }
  consumer.commitSync(); // коммит после успешной обработки
}
```

Варианты:
- `commitSync()` — надёжнее, блокирующий.
- `commitAsync()` — быстрее, но нужен контроль ошибок/финальный sync при shutdown.

### Семантики доставки

| Семантика | Что значит | Как получить | Риск |
|---|---|---|---|
| At-most-once | можно потерять, но не дублировать | commit до обработки / `acks=0` | потеря |
| At-least-once | не теряем, возможны дубли | `acks=all` + commit после обработки + retries | дубли |
| Exactly-once (EOS) | без потерь и дублей в пределах Kafka-потока | idempotent producer + transactions + read-process-write | сложнее/дороже |

### Exactly-once (когда реально нужно)

```properties
# producer
enable.idempotence=true
transactional.id=orders-writer-1
acks=all
```

Паттерн read-process-write:
```text
beginTransaction()
consume -> process -> produce(result)
sendOffsetsToTransaction(...)
commitTransaction()
```

На консюмере:
```properties
isolation.level=read_committed
```

Ограничение: EOS Kafka гарантирует в рамках Kafka (produce/consume offsets). Внешние системы (БД, HTTP) требуют идемпотентности/Outbox.

---

## 7. Полезные команды для отладки

```bash
# Текущий lag и владельцы партиций
kafka-consumer-groups.sh --bootstrap-server kafka:9092 --describe --group orders-svc

# Сброс offsets (группа должна быть остановлена)
kafka-consumer-groups.sh --bootstrap-server kafka:9092 --group orders-svc \
  --topic orders --reset-offsets --to-earliest --execute

# Прочитать с конкретного offset
kafka-console-consumer.sh --bootstrap-server kafka:9092 --topic orders \
  --partition 0 --offset 120 --max-messages 10

# Посмотреть end offsets
kafka-get-offsets.sh --bootstrap-server kafka:9092 --topic orders --time -1
```

---

## 8. Частые ошибки и причины

| Ошибка/симптом | Причина | Что делать |
|---|---|---|
| `CommitFailedException` | группа ребалансится / слишком долгая обработка | уменьшить `max.poll.records`, увеличить `max.poll.interval.ms`, проверить processing |
| Дубли в БД | at-least-once + неидемпотентная обработка | idempotency key/unique constraint/upsert |
| Пропуски данных | auto-commit до обработки, `acks=1` | manual commit после обработки, `acks=all` |
| Один консюмер "простаивает" | партиций меньше, чем консюмеров | увеличить партиции/уменьшить число консюмеров |
| Неравномерная нагрузка | плохой key (hot partition) | поменять ключ/стратегию партиционирования |