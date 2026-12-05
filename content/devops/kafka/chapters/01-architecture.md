# 01. Kafka: Архитектура

## 1. Основные понятия

- **Broker** — процесс Kafka, хранящий данные и обслуживающий produce/fetch запросы.
- **Cluster** — группа брокеров; один из них (через controller) координирует метаданные.
- **Topic** — логическая категория сообщений (например, `orders`).
- **Partition** — упорядоченный append-only лог внутри топика. Единица параллелизма и масштабирования.
- **Offset** — монотонный номер записи внутри партиции (у каждой партиции свой счётчик).
- **Segment** — файл на диске, из которых состоит партиция (`*.log`, `*.index`, `*.timeindex`).

```text
Topic: orders (3 partitions)
P0: [0][1][2][3][4]  -> offsets
P1: [0][1][2]
P2: [0][1][2][3]

Гарантия порядка: ТОЛЬКО внутри одной партиции.
```

### Практика: создание топика

```bash
kafka-topics.sh --bootstrap-server kafka:9092 --create \
  --topic orders --partitions 6 --replication-factor 3

kafka-topics.sh --bootstrap-server kafka:9092 --describe --topic orders
```

Пример вывода `--describe` (сокращённо):
```text
Topic: orders  TopicId: abc  PartitionCount: 6  ReplicationFactor: 3
  Topic: orders  Partition: 0  Leader: 1  Replicas: 1,2,3  Isr: 1,2,3
  Topic: orders  Partition: 1  Leader: 2  Replicas: 2,3,1  Isr: 2,3,1
```

Ключевые поля:
- **Leader** — брокер, принимающий запись и отдающий чтение (обычно).
- **Replicas** — где лежат копии.
- **ISR** — in-sync replicas, реплики, успевающие за лидером.

---

## 2. Репликация и ISR

Kafka реплицирует партиции для отказоустойчивости.

- `replication.factor=3` — одна leader + две follower реплики.
- Follower тянут данные с leader (fetch) и подтверждают актуальность.
- **ISR** — реплики, которые "достаточно синхронны" с leader.
- Если leader падает, новый leader выбирается из ISR (при `unclean.leader.election.enable=false`).

### Важные настройки брокера/топика

```properties
# server.properties / topic override
default.replication.factor=3
min.insync.replicas=2
unclean.leader.election.enable=false
replica.lag.time.max.ms=30000
```

Смысл:
- `min.insync.replicas=2` + producer `acks=all` => запись подтверждается только если leader и минимум 1 follower в ISR подтвердили. Это баланс durability/availability.
- `unclean.leader.election.enable=false` защищает от потери подтверждённых данных (но может снизить доступность).

### Сценарий отказа

```text
RF=3, ISR={1,2,3}, leader=1
broker 1 down -> controller выбирает leader из {2,3}
broker 3 отстал -> ISR={2}, запись с acks=all и min.insync.replicas=2 всё ещё возможна
broker 2 тоже down -> ISR={3?} если 3 не в ISR, записи с acks=all будут отклонены (NotEnoughReplicas)
```

Типовая ошибка продюсера при нехватке ISR:
```text
org.apache.kafka.common.errors.NotEnoughReplicasException:
Messages are rejected since there are fewer in-sync replicas than required.
```

---

## 3. Commit log, хранение и сегменты

Kafka — это распределённый commit log. Данные не удаляются сразу после чтения; удаление/компакция управляется политикой.

```properties
# Retention (хранение)
log.retention.hours=168          # 7 дней
log.retention.bytes=-1            # без лимита по размеру (-1)
log.segment.bytes=1073741824      # 1 GiB сегмент
log.roll.hours=168

# Cleanup policy
log.cleanup.policy=delete         # или compact, или compact,delete
```

- **delete** — удалять старые сегменты по времени/размеру.
- **compact** — хранить последнее значение для каждого ключа (важно для changelog-топиков).

Проверка конфигурации топика:
```bash
kafka-configs.sh --bootstrap-server kafka:9092 --entity-type topics \
  --entity-name orders --describe
```

---

## 4. Controller, KRaft и ZooKeeper (исторически)

### ZooKeeper-режим (legacy)

Раньше метаданные кластера (брокеры, топики, leader election) хранились в ZooKeeper.
Kafka broker дополнительно зависел от ZK quorum.

Проблемы ZK-режима:
- две распределённые системы в эксплуатации;
- сложные миграции/масштабирование метаданных;
- более долгие failover/controller restart в больших кластерах.

### KRaft (Kafka Raft Metadata mode) — современный стандарт

KRaft убирает ZooKeeper: метаданные хранятся в специальном внутреннем топике `__cluster_metadata`, а консенсус обеспечивает Raft.

Роли:
- **broker** — хранит данные топиков.
- **controller** — управляет метаданными/leader election.
- **combined** (`broker,controller`) — для малых кластеров/тестов (в проде часто разделяют).

Минимальный пример `server.properties` (KRaft, combined):
```properties
process.roles=broker,controller
node.id=1
controller.quorum.voters=1@kafka1:9093,2@kafka2:9093,3@kafka3:9093
listeners=PLAINTEXT://:9092,CONTROLLER://:9093
controller.listener.names=CONTROLLER
log.dirs=/var/lib/kafka/data
```

Форматирование storage (один раз на кластер):
```bash
KAFKA_CLUSTER_ID="$(kafka-storage.sh random-uuid)"
kafka-storage.sh format -t "$KAFKA_CLUSTER_ID" -c /etc/kafka/server.properties
```

Проверка кворума/метаданных:
```bash
kafka-metadata-quorum.sh --bootstrap-server kafka:9092 describe --status
```

Что важно знать на собесе:
- Новые кластеры разворачивают на KRaft.
- ZooKeeper-режим считается legacy; миграции существуют, но цель — уйти с ZK.

---

## 5. Гарантии порядка и ключи

- Порядок гарантирован **только внутри партиции**.
- Сообщения с одинаковым ключом попадают в одну партицию (при неизменном числе партиций).
- Без ключа распределение обычно round-robin/sticky (зависит от клиента/версии).

```bash
# Producer с ключом (key:value)
kafka-console-producer.sh --bootstrap-server kafka:9092 \
  --topic orders --property parse.key=true --property key.separator=:
# > user-42:{"orderId":100}
# > user-42:{"orderId":101}
```

Важно: увеличение числа партиций ломает стабильность маппинга ключ->партиция. Планируй заранее.

---

## 6. Основные порты и процессы

| Компонент | Порт (типично) | Назначение |
|---|---:|---|
| Broker (client) | 9092 | Produce/Fetch/Admin API |
| Controller (KRaft) | 9093 | Raft/metadata quorum |
| ZooKeeper (legacy) | 2181 | Клиентские подключения ZK |
| ZooKeeper peer/leader | 2888/3888 | Кворум ZK |

---

## 7. Быстрый troubleshooting архитектурных проблем

| Симптом | Причина | Что делать |
|---|---|---|
| `Leader not available` | выборы лидера/нет ISR | `describe --topic`, логи controller, состояние брокеров |
| `UNKNOWN_TOPIC_OR_PARTITION` | топик не создан/метаданные не сошлись | проверить список топиков, auto.create.enable |
| Under-replicated partitions | follower отстаёт/сеть/диск | проверить ISR, disk IO, network, GC, replica.lag.time.max.ms |
| Offline partitions | нет живого лидера | проверить брокеры/ISR/unclean leader настройку |
| Контроллер флапает (KRaft) | проблемы сети/диска quorum | `kafka-metadata-quorum.sh`, логи контроллеров, latency диска |

Полезные команды:
```bash
kafka-topics.sh --bootstrap-server kafka:9092 --describe --under-replicated-partitions
kafka-topics.sh --bootstrap-server kafka:9092 --describe --unavailable-partitions
kafka-broker-api-versions.sh --bootstrap-server kafka:9092
kafka-metadata-quorum.sh --bootstrap-server kafka:9092 describe --status
```