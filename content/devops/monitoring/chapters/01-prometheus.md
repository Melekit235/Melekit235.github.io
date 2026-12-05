# 01. Prometheus: архитектура и сбор метрик

## Зачем нужен Prometheus

Prometheus — система мониторинга и база временных рядов (TSDB), которая **забирает (pull)** метрики с целей (targets), хранит их локально и даёт язык запросов PromQL.

Хорошо подходит для:
- метрик инфраструктуры и приложений (CPU, RPS, ошибки, latency);
- динамических сред (Kubernetes, cloud, service discovery);
- алертинга по симптомам.

Не является заменой:
- логов (для этого Loki/ELK);
- трассировок (Jaeger/Tempo/OTel);
- long-term хранения на годы без remote storage (VictoriaMetrics/Thanos/Mimir/Cortex).

---

## 1. Архитектура и pull model

```text
Targets (/metrics)  <--- scrape ---  Prometheus server
  app:8080                           ├─ Retrieval (scraper)
  node_exporter:9100                 ├─ TSDB (local disk)
  blackbox:9115                      ├─ HTTP API (PromQL)
                                     └─ Rule evaluation
                                               │
                                               ▼
                                        Alertmanager
```

### Pull model

Prometheus сам ходит на endpoint `GET /metrics` по расписанию (`scrape_interval`).

Плюсы pull:
- Prometheus контролирует нагрузку и частоту опроса;
- легко проверить health target (`UP/DOWN`);
- проще обнаруживать дубли/неожиданные targets;
- target не должен знать, куда отправлять метрики.

Минусы pull:
- для короткоживущих jobs (cron/CI) нужен Pushgateway;
- если цель за NAT/firewall, нужны специальные решения (agent, tunnel, push mode).

### Когда уместен Pushgateway

```text
short-lived job  --push-->  Pushgateway  <--scrape--  Prometheus
```

Использовать только для batch/cron задач. Не использовать как общий push-прокси для сервисов: метрики могут устаревать, а "мертвый" job останется видимым.

---

## 2. Внутренности: TSDB, WAL, блоки

Prometheus хранит данные как **time series**: поток `(timestamp, value)` с уникальным набором labels.

```text
metric_name{label1="v1",label2="v2"}  value @ timestamp
```

### Как хранится

| Компонент | Назначение |
|---|---|
| WAL (Write-Ahead Log) | Журнал последних samples для восстановления после crash |
| Head (in-memory) | Свежие данные в памяти |
| Blocks на диске | Неизменяемые блоки (обычно по 2h), содержат chunks + index + metadata |
| Compaction | Слияние блоков, оптимизация хранения |
| Retention | Удаление старых данных по времени/размеру |

Типичные флаги:

```bash
./prometheus \
  --config.file=prometheus.yml \
  --storage.tsdb.path=/var/lib/prometheus \
  --storage.tsdb.retention.time=15d \
  --storage.tsdb.retention.size=20GB \
  --web.enable-lifecycle
```

`--web.enable-lifecycle` позволяет перезагружать конфиг через `POST /-/reload` (осторожно с доступом!).

---

## 3. Конфигурация `prometheus.yml`

```yaml
global:
  scrape_interval: 15s      # как часто собирать метрики
  evaluation_interval: 15s  # как часто считать rules
  scrape_timeout: 10s

rule_files:
  - "rules/*.yml"

alerting:
  alertmanagers:
    - static_configs:
        - targets: ["alertmanager:9093"]

scrape_configs:
  - job_name: "prometheus"
    static_configs:
      - targets: ["localhost:9090"]

  - job_name: "node"
    static_configs:
      - targets:
          - "10.0.0.10:9100"
          - "10.0.0.11:9100"
        labels:
          env: "prod"
          team: "platform"

  - job_name: "app"
    metrics_path: /metrics
    scheme: http
    basic_auth:
      username: prometheus
      password_file: /etc/prometheus/secret
    static_configs:
      - targets: ["app.internal:8080"]
```

### Полезные команды

```bash
promtool check config prometheus.yml
promtool check rules rules/*.yml
curl -s http://localhost:9090/-/healthy
curl -s http://localhost:9090/-/ready
curl -X POST http://localhost:9090/-/reload   # если включен lifecycle
```

---

## 4. Service Discovery (SD)

В динамической инфраструктуре targets неудобно прописывать руками.

| Механизм | Когда использовать | Пример |
|---|---|---|
| `static_configs` | Маленькая статичная среда | Список хостов |
| `file_sd_configs` | Генерируешь targets файлом (Ansible/CMDB) | JSON/YAML файлы |
| `kubernetes_sd_configs` | Kubernetes pods/nodes/services/endpoints | Автообнаружение |
| `dns_sd_configs` | SRV/A записи | DNS-based discovery |
| `ec2_sd_configs`, `gce_sd_configs` ... | Облако | Инстансы по тегам |

### Пример `file_sd`

```yaml
scrape_configs:
  - job_name: "node"
    file_sd_configs:
      - files: ["/etc/prometheus/targets/node-*.yml"]
        refresh_interval: 1m
```

`/etc/prometheus/targets/node-prod.yml`:

```yaml
- targets: ["10.0.0.10:9100", "10.0.0.11:9100"]
  labels:
    env: prod
    service: linux
```

### Relabeling (базовая идея)

`relabel_configs` меняет labels **до scrape** (какие targets брать, как назвать).
`metric_relabel_configs` меняет labels **после scrape** (какие метрики хранить/дропать).

```yaml
scrape_configs:
  - job_name: "kubernetes-pods"
    kubernetes_sd_configs:
      - role: pod
    relabel_configs:
      - source_labels: [__meta_kubernetes_pod_annotation_prometheus_io_scrape]
        action: keep
        regex: "true"
      - source_labels: [__meta_kubernetes_pod_annotation_prometheus_io_path]
        action: replace
        target_label: __metrics_path__
        regex: (.+)
```

Осторожно: relabeling мощный, но легко "выстрелить в ногу" и потерять targets/labels.

---

## 5. Exporters и `/metrics`

Exporter — процесс, который читает метрики из системы и отдаёт их в формате Prometheus.

| Exporter / источник | Что даёт |
|---|---|
| `node_exporter` | CPU, RAM, disk, filesystem, network, load |
| `blackbox_exporter` | HTTP/TCP/ICMP/DNS проверки (внешний взгляд) |
| `cadvisor` | Метрики контейнеров |
| `kube-state-metrics` | Состояние объектов Kubernetes |
| `mysqld_exporter`, `postgres_exporter` | Метрики БД |
| Приложение (`/metrics`) | Бизнес/HTTP метрики (RPS, latency, errors) |

### Пример формата exposition

```text
# HELP http_requests_total Total HTTP requests
# TYPE http_requests_total counter
http_requests_total{method="GET",path="/api",status="200"} 1523
http_requests_total{method="GET",path="/api",status="500"} 12

# HELP app_inflight_requests Current in-flight requests
# TYPE app_inflight_requests gauge
app_inflight_requests 7
```

Проверка руками:

```bash
curl -s http://localhost:9100/metrics | head
curl -s http://app.internal:8080/metrics | grep http_requests_total
```

---

## 6. Типы метрик

| Тип | Смысл | Пример | Типичные операции |
|---|---|---|---|
| Counter | Только растёт (или сбрасывается в 0 при рестарте) | `http_requests_total` | `rate()`, `increase()` |
| Gauge | Может расти и падать | `memory_usage_bytes`, `queue_depth` | `avg()`, `max()`, `delta()` |
| Histogram | Распределение по бакетам + `_sum` + `_count` | latency, размер ответа | `histogram_quantile()`, `rate()` по `_bucket` |
| Summary | Квантили на клиенте + `_sum` + `_count` | latency | редко; сложно агрегировать по инстансам |

### Важные нюансы

- **Counter нельзя усреднять как текущее значение.** Нужен `rate()`/`increase()`.
- **Histogram можно агрегировать**, summary по нескольким инстансам агрегировать корректно нельзя.
- Для latency в проде обычно выбирают histogram.
- Имена метрик: `<name>_<unit>_<suffix>`, например `http_request_duration_seconds_bucket`.

### Пример histogram

```text
http_request_duration_seconds_bucket{le="0.1"}  2400
http_request_duration_seconds_bucket{le="0.3"}  2900
http_request_duration_seconds_bucket{le="1"}    2990
http_request_duration_seconds_bucket{le="+Inf"} 3000
http_request_duration_seconds_sum   530
http_request_duration_seconds_count 3000
```

---

## 7. Labels и кардинальность

Labels — измерения time series: `method="GET"`, `status="200"`, `instance="..."`.

### Хорошие labels

- `env`, `service`, `job`, `instance`
- `method`, `status_code` (ограниченный набор)
- `region`, `cluster`

### Плохие labels (высокая кардинальность)

- `user_id`, `email`, `session_id`
- `request_id`, `trace_id`
- полный URL с query/path параметрами
- timestamp как label

Почему это опасно: каждая уникальная комбинация labels = новая time series. Рост кардинальности = память, CPU, диск, медленные запросы.

### Практики

- Не класть в labels неограниченные значения.
- Нормализовать путь: `/users/123` -> `/users/:id`.
- Следить за `prometheus_tsdb_head_series`.
- Использовать `metric_relabel_configs` для drop лишних метрик/labels.

---

## 8. Типовые ошибки

| Проблема | Симптом | Что делать |
|---|---|---|
| `rate()` по gauge | Бессмысленный график | Использовать gauge напрямую или `deriv()` осознанно |
| Слишком частый scrape | Нагрузка на targets/Prometheus | Увеличить `scrape_interval`, оставить 15-60s |
| Высокая кардинальность | OOM, медленный PromQL | Убрать уникальные labels, дропать мусор |
| Нет таймсинхронизации | Разъезды графиков/алертов | NTP/chrony на всех нодах |
| Pushgateway для сервисов | "Зависшие" метрики | Использовать только для batch jobs |
| Перезапись `job/instance` без понимания | Потеря идентификации | Аккуратно с relabeling |
| Считать average latency вместо quantile | Скрывает хвосты | Использовать histogram + `histogram_quantile()` |

---

## 9. Лучшие практики

- Экспортируй метрики в формате Prometheus прямо из приложения.
- Держи labels стабильными и ограниченными.
- Алерть по симптомам (ошибки/latency/недоступность), а не только по CPU.
- Храни правила в Git, проверяй `promtool check rules`.
- Для HA/долгого хранения используй remote write или Thanos/Mimir/VictoriaMetrics.
- Отдельно мониторь сам Prometheus: scrape duration, failed scrapes, TSDB head series.

### Мини-чеклист production

```text
[ ] /metrics защищён (не наружу публично без необходимости)
[ ] scrape_interval/timeout разумные
[ ] retention задан
[ ] правила проверяются в CI
[ ] dashboards/alerts версионируются
[ ] есть алерт "target down"
[ ] кардинальность под контролем
``` 

## Вопросы для самопроверки

1. Почему Prometheus — pull система?
2. Что произойдёт с counter после рестарта процесса?
3. Почему `user_id` — плохой label?
4. Когда нужен Pushgateway?
5. Чем `relabel_configs` отличается от `metric_relabel_configs`?
