# Kafka

Практический хаб по Apache Kafka: архитектура, продюсеры/консьюмеры, операции и разбор типовых проблем на собеседовании и в проде.

## Карта раздела

| Глава | Что внутри |
|---|---|
| [01. Архитектура](./chapters/01-architecture.md) | broker/topic/partition/offset, репликация, ISR, controller, KRaft, ZooKeeper исторически |
| [02. Producers & Consumers](./chapters/02-producers-consumers.md) | acks/retries/idempotence, partition key, consumer groups, rebalance, commits, delivery semantics |
| [03. Ops & Troubleshooting](./chapters/03-ops-troubleshooting.md) | retention/compaction, schemas, security, мониторинг, lag/rebalance/under-replicated |
| [04. Interview Q&A](./chapters/04-interview.md) | 30+ вопросов и ответов по Kafka |

## Быстрая шпаргалка

```bash
# Топики
kafka-topics.sh --bootstrap-server kafka:9092 --list
kafka-topics.sh --bootstrap-server kafka:9092 --describe --topic orders
kafka-topics.sh --bootstrap-server kafka:9092 --create --topic orders \
  --partitions 6 --replication-factor 3

# Продюсер / консюмер
kafka-console-producer.sh --bootstrap-server kafka:9092 --topic orders
kafka-console-consumer.sh --bootstrap-server kafka:9092 --topic orders \
  --from-beginning --group debug-orders

# Consumer groups / lag
kafka-consumer-groups.sh --bootstrap-server kafka:9092 --list
kafka-consumer-groups.sh --bootstrap-server kafka:9092 --describe --group orders-svc

# Кластер (KRaft storage форматирование — один раз)
kafka-storage.sh random-uuid
kafka-storage.sh format -t <uuid> -c /etc/kafka/server.properties
```

## Базовые правила

- Количество партиций планируй под параллелизм чтения и рост нагрузки (уменьшить нельзя).
- Для продовых данных: `replication.factor >= 3`, `min.insync.replicas = 2`, producer `acks=all`.
- Включай idempotent producer (`enable.idempotence=true`) для защиты от дублей при ретраях.
- Фиксируй стратегию commit offset под семантику (at-least-once / exactly-once).
- Мониторь consumer lag, under-replicated partitions, ISR shrink, request latency, disk usage.
- Не используй ZooKeeper для новых кластеров — выбирай KRaft.

## Типовые проблемы

| Симптом | Что проверить |
|---|---|
| Consumer lag растёт | скорость обработки, число партиций/консюмеров, rebalance, max.poll.interval.ms |
| Under-replicated partitions | сеть/диск брокера, ISR, `unclean.leader.election.enable`, логи контроллера |
| Дубли сообщений | acks/retries, idempotence, commit offset до/после обработки |
| Потеря сообщений | acks, min.insync.replicas, unclean leader election, авто-коммит |
| Частые rebalance | session/max.poll настройки, долгие обработки, нестабильные инстансы |
| Producer timeout / NotEnoughReplicas | доступность ISR, broker health, network, min.insync.replicas |

## Мини-чеклист перед продом

- RF/ISR/acks согласованы с требованием к потере данных.
- Retention/compaction соответствует бизнес-смыслу топика.
- Схемы (Avro/Protobuf/JSON Schema) версионируются, совместимость настроена.
- Аутентификация (SASL/TLS) и ACL включены.
- Алерты на lag, URP, offline partitions, disk watermark, controller health.