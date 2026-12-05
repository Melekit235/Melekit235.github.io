# 02. PromQL и алертинг

## 1. Модель данных PromQL

PromQL работает с временными рядами (time series).

| Тип выражения | Что возвращает | Пример |
|---|---|---|
| Instant vector | Набор рядов с одним значением на момент времени | `up{job="node"}` |
| Range vector | Набор рядов с массивом значений за окно | `http_requests_total[5m]` |
| Scalar | Число | `100 * 2` |
| String | Редко используется | `"hello"` |

Важно: функции вроде `rate()` принимают **range vector** и возвращают **instant vector**.

---

## 2. Селекторы и matchers

### Селектор метрики

```promql
up
http_requests_total{job="api", method="GET"}
```

### Matchers

| Оператор | Смысл | Пример |
|---|---|---|
| `=` | равно | `status="500"` |
| `!=` | не равно | `status!="200"` |
| `=~` | regex match | `path=~"/api/.*"` |
| `!~` | regex not match | `method!~"GET|HEAD"` |

```promql
http_requests_total{job="api", status=~"5..", path!~"/health|/metrics"}
```

### Range selector

```promql
http_requests_total{job="api"}[5m]
```

Окно (`5m`, `1h`, `1d`) нужно подбирать под scrape interval и задачу.

### Offset / subquery

```promql
rate(http_requests_total[5m] offset 1h)     # значение час назад
max_over_time(rate(http_requests_total[5m])[1h:1m])  # subquery
```

---

## 3. Основные функции

### `rate()` и `irate()`

Для counters:

```promql
rate(http_requests_total[5m])
```

- `rate()` — средняя скорость прироста за окно. Хорош для алертов и стабильных графиков.
- `irate()` — скорость по последним двум точкам. Хороша для "живых" графиков, но шумная для алертов.
- `increase()` — прирост за окно: `increase(http_requests_total[1h])`.

Практика: для alerting почти всегда `rate()`, не `irate()`.

### Пример RPS

```promql
sum(rate(http_requests_total{job="api"}[5m]))
```

RPS по методам:

```promql
sum by (method) (rate(http_requests_total{job="api"}[5m]))
```

### Ошибки (error rate)

```promql
sum(rate(http_requests_total{job="api",status=~"5.."}[5m]))
/
sum(rate(http_requests_total{job="api"}[5m]))
```

Доля 5xx в процентах:

```promql
100 *
sum(rate(http_requests_total{job="api",status=~"5.."}[5m]))
/
sum(rate(http_requests_total{job="api"}[5m]))
```

### `avg_over_time`, `max_over_time`

Для gauge/range vector:

```promql
avg_over_time(node_load1[10m])
max_over_time(node_memory_MemAvailable_bytes[1h])
```

### Агрегации

```promql
sum by (job) (rate(http_requests_total[5m]))
avg without (instance) (node_load1)
topk(5, rate(http_requests_total[5m]))
count by (job) (up == 0)
```

`by` оставляет указанные labels. `without` убирает указанные labels.

---

## 4. Работа с histogram

Histogram экспортирует бакеты `_bucket{le="..."}`, `_sum`, `_count`.

### Latency p95

```promql
histogram_quantile(
  0.95,
  sum by (le) (rate(http_request_duration_seconds_bucket{job="api"}[5m]))
)
```

Важно: в агрегации обычно нужно сохранять `le` (`sum by (le, ...)`).

### Средняя latency

```promql
rate(http_request_duration_seconds_sum{job="api"}[5m])
/
rate(http_request_duration_seconds_count{job="api"}[5m])
```

Среднее скрывает хвосты. Для SLO лучше p95/p99.

### Ошибка с histogram

Плохо:
```promql
histogram_quantile(0.95, rate(http_request_duration_seconds_bucket[5m]))
```
Нет `sum by (le)`, квантили будут странными при нескольких сериях.

---

## 5. Recording rules

Recording rule заранее считает дорогой/частый PromQL и сохраняет результат как новую метрику.

`rules/recording.yml`:

```yaml
groups:
  - name: api-recording
    interval: 30s
    rules:
      - record: job:http_requests:rate5m
        expr: sum by (job) (rate(http_requests_total[5m]))

      - record: job:http_requests_errors:rate5m
        expr: sum by (job) (rate(http_requests_total{status=~"5.."}[5m]))

      - record: job:http_request_error_ratio:rate5m
        expr: |
          job:http_requests_errors:rate5m
          /
          job:http_requests:rate5m
```

Имя обычно: `level:metric:operations`.

Плюсы:
- быстрее дашборды;
- одинаковая формула везде;
- проще алерты.

Проверка:

```bash
promtool check rules rules/recording.yml
```

---

## 6. Alerting rules

Alerting rule описывает условие, при котором Prometheus отправляет alert в Alertmanager.

`rules/alerts.yml`:

```yaml
groups:
  - name: service-alerts
    rules:
      - alert: InstanceDown
        expr: up == 0
        for: 2m
        labels:
          severity: critical
        annotations:
          summary: "Instance {{ $labels.instance }} is down"
          description: "Job={{ $labels.job }}, instance={{ $labels.instance }} недоступен > 2 минут."

      - alert: High5xxErrorRate
        expr: |
          (
            sum by (job) (rate(http_requests_total{status=~"5.."}[5m]))
            /
            sum by (job) (rate(http_requests_total[5m]))
          ) > 0.05
        for: 10m
        labels:
          severity: warning
        annotations:
          summary: "Высокая доля 5xx для {{ $labels.job }}"
          description: "5xx > 5% последние 10 минут. Текущее значение: {{ $value | printf \"%.2f\" }}"

      - alert: HighLatencyP95
        expr: |
          histogram_quantile(
            0.95,
            sum by (le, job) (rate(http_request_duration_seconds_bucket[5m]))
          ) > 0.5
        for: 10m
        labels:
          severity: warning
        annotations:
          summary: "Высокая p95 latency для {{ $labels.job }}"
          description: "p95 latency > 500ms последние 10 минут."
```

### Поля alert rule

| Поле | Смысл |
|---|---|
| `expr` | PromQL условие |
| `for` | сколько условие должно держаться до firing |
| `labels` | метки алерта (severity, team, service) |
| `annotations` | человекочитаемые детали, runbook URL |

`for` защищает от кратких всплесков. Для реально критичных "down" можно 1-2m, для noisy метрик — больше.

---

## 7. Alertmanager: маршрутизация и шумоподавление

Prometheus *оценивает* правила и шлёт alerts. Alertmanager *доставляет* уведомления.

```text
Prometheus --alerts--> Alertmanager --route/match--> receivers
```

### Базовый `alertmanager.yml`

```yaml
global:
  resolve_timeout: 5m

route:
  receiver: default
  group_by: ["alertname", "job"]
  group_wait: 30s
  group_interval: 5m
  repeat_interval: 4h
  routes:
    - matchers:
        - severity="critical"
      receiver: oncall
      repeat_interval: 1h
    - matchers:
        - severity="warning"
      receiver: slack

receivers:
  - name: default
    webhook_configs:
      - url: "http://alerts-gateway/internal"

  - name: oncall
    telegram_configs:
      - bot_token: "${TG_BOT_TOKEN}"
        chat_id: 123456789
        message: '{{ template "telegram.default.message" . }}'

  - name: slack
    slack_configs:
      - api_url: "${SLACK_WEBHOOK_URL}"
        channel: "#alerts"
        send_resolved: true
        title: "{{ .CommonLabels.alertname }}"
        text: "{{ range .Alerts }}{{ .Annotations.summary }}\n{{ end }}"

inhibit_rules:
  - source_matchers:
      - severity="critical"
    target_matchers:
      - severity="warning"
    equal: ["alertname", "job", "instance"]
```

### Ключевые понятия

| Понятие | Смысл |
|---|---|
| `route` | Дерево маршрутизации по labels |
| `group_by` | Склеивает похожие алерты в одно уведомление |
| `group_wait` | Подождать перед первым уведомлением (собрать группу) |
| `group_interval` | Как часто слать обновления группы |
| `repeat_interval` | Как часто повторять, если алерт всё ещё горит |
| `inhibit_rules` | Подавить warning, если уже есть critical |
| `silence` | Временное ручное заглушение (деплой/обслуживание) |

### Silences

Silence полезен на плановые работы. Но обязательно ставить срок и комментарий.

```bash
# amtool (пример)
amtool silence add alertname="InstanceDown" instance="10.0.0.10:9100" \
  --duration=2h --author="oncall" --comment="planned reboot"

amtool silence query
amtool alert
```

---

## 8. Практики хороших алертов

- Алерть на **симптомы**: недоступность, ошибки, latency, saturation, отсутствие данных.
- Причины (CPU, disk, GC) — на дашборды и вторичные алерты.
- Каждый алерт должен иметь действие: "что делает on-call".
- Добавляй `runbook_url` в annotations.
- Избегай флаппинга: `for`, гистерезис, правильные окна.
- Не алерть на то, что не требует реакции ночью.

### Плохой vs хороший алерт

| Плохо | Лучше |
|---|---|
| CPU > 80% 1 минуту | Высокая latency / error rate / queue saturation |
| Алерт без `for` | `for: 10m` для тренда |
| Нет runbook | Есть ссылка и шаги диагностики |
| 100 алертов на каждый pod | Группировка по `alertname/job/service` |

---

## 9. Типовые ошибки PromQL/алертинга

| Ошибка | Почему плохо | Как правильно |
|---|---|---|
| `rate(counter[1m])` при scrape 1m | Мало точек, дырки | Окно минимум 4x scrape interval (обычно 5m) |
| `irate()` в алерте | Шум/флаппинг | `rate()` |
| Деление без защиты от нуля | Пустые/NaN результаты | Проверять знаменатель, смотреть окна |
| Нет `by (le)` для histogram_quantile | Неверный квантиль | `sum by (le, ...)` |
| Алерт на отсутствие scrape без контекста | Ложные срабатывания на старте | `for`, отдельный `absent()` осторожно |
| Слишком длинный `for` для outage | Позднее обнаружение | Для down 1-2m, для деградации 5-15m |

---

## 10. Мини-чеклист

```text
[ ] rate() для counters, не для gauges
[ ] окна >= 4 * scrape_interval
[ ] histogram_quantile агрегирует с by (le)
[ ] recording rules для тяжёлых запросов
[ ] alerts имеют for, severity, summary, description, runbook
[ ] Alertmanager группирует и подавляет шум
[ ] есть silence-процесс на плановые работы
``` 

## Вопросы для самопроверки

1. Чем `rate()` отличается от `irate()`?
2. Почему `http_requests_total` нельзя показывать сырой линией?
3. Как посчитать p95 latency?
4. Зачем `for` в alerting rule?
5. Что делает `group_by` в Alertmanager?
