# 03. Kafka: Ops & Troubleshooting

## 1. Retention и Compaction

### Delete policy (по времени/размеру)

```properties
log.cleanup.policy=delete
log.retention.hours=168          # 7 дней
# log.retention.minutes=...
# log.retention.ms=...
log.retention.bytes=-1            # лимит на партицию (-1 = без лимита)
log.segment.bytes=1073741824      # новый сегмент после 1 GiB
```

Удаление работает на уровне **закрытых сегментов**. Активный сегмент не удалится.

### Compaction (по ключу)

Для топиков-состояний (changelog, latest state по ключу).

```properties
log.cleanup.policy=compact
min.cleanable.dirty.ratio=0.5
segment.ms=604800000
delete.retention.ms=86400000      # сколько хранить tombstone
```

Пример создания compacted-топика:
```bash
kafka-topics.sh --bootstrap-server kafka:9092 --create \
  --topic users-state --partitions 6 --replication-factor 3 \
  --config cleanup.policy=compact \
  --config min.cleanable.dirty.ratio=0.1
```

**Tombstone** — запись с `value=null` по ключу: после compaction (и после `delete.retention.ms`) ключ исчезает.

Важно:
- Compaction не гарантирует "только 1 запись на ключ" в любой момент; это фоновый процесс.
- Для событий/аудита обычно `delete`, для состояния — `compact` (или `compact,delete`).

---

## 2. Схемы и совместимость

Проблема: producer поменял формат, consumer сломался.

Решение: Schema Registry (Confluent/Apicurio и аналоги) + правила совместимости.

Типы:
- Avro / Protobuf / JSON Schema.

Совместимость (ключевые режимы):

| Режим | Что допускает | Когда использовать |
|---|---|---|
| BACKWARD | новый consumer читает старые данные | самое частое (сначала обновить consumers) |
| FORWARD | старый consumer читает новые данные | сначала обновить producers |
| FULL | и backward, и forward | строже, безопаснее для смешанных версий |
| NONE | ничего не проверяется | опасно |

Практические правила:
- Добавляй поля с default (backward-friendly).
- Не переиспользуй имена полей с другим смыслом.
- Не меняй тип поля несовместимо.
- Версионируй схемы и проверяй совместимость в CI.

Ошибка (типично):
```text
Schema being registered is incompatible with an earlier schema
```
Действие: сравнить схемы, проверить режим совместимости, откатить/исправить изменение.

---

## 3. Security (база)

### Аутентификация / шифрование

- **TLS (SSL)** — шифрование трафика и проверка сертификатов.
- **SASL** — аутентификация (PLAIN, SCRAM-SHA-512, Kerberos, OAUTHBEARER).

Пример listener-ов (фрагмент):
```properties
listeners=SASL_SSL://0.0.0.0:9093
advertised.listeners=SASL_SSL://kafka1.company.local:9093
security.inter.broker.protocol=SASL_SSL
sasl.mechanism.inter.broker.protocol=SCRAM-SHA-512
sasl.enabled.mechanisms=SCRAM-SHA-512
ssl.keystore.location=/etc/kafka/tls/broker.keystore.jks
ssl.truststore.location=/etc/kafka/tls/broker.truststore.jks
```

### ACL (авторизация)

Включается на брокере (`authorizer.class.name` для KRaft/версии кластера).

```bash
# Разрешить producer писать в orders
kafka-acls.sh --bootstrap-server kafka:9093 --command-config admin.properties \
  --add --allow-principal User:orders-producer \
  --operation Write --topic orders

# Разрешить consumer читать orders и использовать группу
kafka-acls.sh --bootstrap-server kafka:9093 --command-config admin.properties \
  --add --allow-principal User:orders-consumer \
  --operation Read --topic orders \
  --operation Read --group orders-svc
```

Типовая ошибка:
```text
org.apache.kafka.common.errors.TopicAuthorizationException: Not authorized to access topics: [orders]
```

---

## 4. Мониторинг: что смотреть

### Критичные метрики

| Метрика | Почему важна | Сигнал тревоги |
|---|---|---|
| Consumer lag | отставание обработки | растёт постоянно |
| UnderReplicatedPartitions | риск потери/недоступности при сбое | > 0 |
| OfflinePartitionsCount | часть данных недоступна | > 0 |
| ActiveControllerCount | должен быть ровно 1 на кластер | != 1 |
| RequestHandlerAvgIdlePercent | насыщение брокера | близко к 0 |
| Disk usage / log dirs | Kafka упирается в диск | watermark/нет места |
| ISR shrink/expand rate | нестабильные реплики | частые колебания |
| Produce/Fetch latency | деградация | рост p95/p99 |

### Команды быстрой проверки

```bash
# Топики с проблемами
kafka-topics.sh --bootstrap-server kafka:9092 --describe --under-replicated-partitions
kafka-topics.sh --bootstrap-server kafka:9092 --describe --unavailable-partitions

# Lag по группе
kafka-consumer-groups.sh --bootstrap-server kafka:9092 --describe --group orders-svc

# Состояние KRaft quorum
kafka-metadata-quorum.sh --bootstrap-server kafka:9092 describe --status

# Размер логов на диске (на брокере)
du -sh /var/lib/kafka/data/* | sort -h | tail
```

Для JMX: `kafka.server:type=ReplicaManager,name=UnderReplicatedPartitions`, `kafka.controller:type=KafkaController,name=ActiveControllerCount`, `kafka.controller:type=KafkaController,name=OfflinePartitionsCount`.

---

## 5. Troubleshooting: Consumer lag

### Симптом
Lag растёт, бизнес-события обрабатываются с задержкой.

### Чеклист

1. **Где растёт lag?** одна партиция или все.
2. **Есть ли rebalance?** логи consumer, частые join/sync.
3. **Успевает ли обработка?** среднее время обработки сообщения.
4. **Хватает ли параллелизма?** число консюмеров <= число партиций.

```bash
kafka-consumer-groups.sh --bootstrap-server kafka:9092 --describe --group orders-svc
```

Типовые причины и действия:

| Причина | Признак | Действие |
|---|---|---|
| Медленная бизнес-логика/внешняя БД | lag по всем партициям | оптимизировать обработку, батчинг, таймауты, масштабировать |
| Консюмеров меньше партиций | часть партиций без владельца/перегружены | добавить инстансы (до числа партиций) |
| Долгий poll/обработка | `max.poll.interval.ms` exceeded, rebalance | уменьшить `max.poll.records`, вынести тяжёлое, увеличить интервал осторожно |
| Частые rebalance | consumer join/leave | стабилизировать деплой, heartbeat/session настройки, cooperative assignor |
| Hot partition | lag только на одной партиции | поменять ключ/распределение |

Частые ошибки:
```text
org.apache.kafka.clients.consumer.CommitFailedException:
Commit cannot be completed since the group has already rebalanced
```
```text
org.apache.kafka.clients.consumer.OffsetOutOfRangeException
```
(коммитнутый offset уже удалён retention-ом; нужно решить `auto.offset.reset` и стратегию восстановления).

---

## 6. Troubleshooting: Rebalance storm

Симптом: консюмеры постоянно входят/выходят из группы, throughput падает.

Причины:
- обработка дольше `max.poll.interval.ms`;
- нестабильные pod/instances (OOMKill, рестарты);
- слишком агрессивные session/heartbeat настройки;
- rolling deploy без cooperative assignor.

Действия:
```properties
partition.assignment.strategy=org.apache.kafka.clients.consumer.CooperativeStickyAssignor
max.poll.records=200
max.poll.interval.ms=300000
session.timeout.ms=45000
heartbeat.interval.ms=15000
```
- включить static membership (`group.instance.id`) для стабильных сервисов;
- мониторить причину рестартов.

---

## 7. Troubleshooting: Under-replicated / offline partitions

### Симптом
`UnderReplicatedPartitions > 0`, алерты, иногда producer errors.

### Чеклист

```bash
kafka-topics.sh --bootstrap-server kafka:9092 --describe --under-replicated-partitions
kafka-topics.sh --bootstrap-server kafka:9092 --describe --unavailable-partitions
```

Проверить на проблемном брокере:
- диск заполнен? (`df -h`)
- высокая IO latency? (iowait, очередь диска)
- сеть/потери пакетов?
- GC/долгие паузы JVM?
- брокер в процессе ребаланса партиций?

Причины/действия:

| Причина | Что делать |
|---|---|
| Брокер умер | поднять/заменить брокер, дождаться catch-up ISR |
| Медленный диск | проверить storage, перенести на SSD/NVMe, снизить нагрузку |
| Сеть между брокерами | проверить latency/packet loss, MTU, firewall |
| Слишком большой throughput | увеличить число брокеров/партиций, tuning replica fetcher |
| Неверный `unclean.leader.election.enable=true` | вернуть `false` (иначе риск потери данных) |

Если записи падают с `NotEnoughReplicas`:
- не выключать `acks=all` "чтобы починилось";
- восстановить ISR (починить брокер/диск/сеть).

---

## 8. Операционные команды

```bash
# Изменить retention на топике
kafka-configs.sh --bootstrap-server kafka:9092 --entity-type topics \
  --entity-name orders --alter --add-config retention.ms=86400000

# Увеличить партиции (уменьшать нельзя)
kafka-topics.sh --bootstrap-server kafka:9092 --alter --topic orders --partitions 12

# Проверить конфиг брокера
kafka-configs.sh --bootstrap-server kafka:9092 --entity-type brokers \
  --entity-name 1 --describe

# Переназначение партиций (reassignment) — использовать план/execute JSON
kafka-reassign-partitions.sh --bootstrap-server kafka:9092 \
  --reassignment-json-file reassignment.json --execute
kafka-reassign-partitions.sh --bootstrap-server kafka:9092 \
  --reassignment-json-file reassignment.json --verify
```

Полезный нюанс: увеличение партиций ломает key ordering guarantee на уровне "старый ключ мог быть в другой партиции". Планируй партиции заранее.