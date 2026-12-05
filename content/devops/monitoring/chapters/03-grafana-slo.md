# 03. Grafana, SLI/SLO и практики

## 1. Роль Grafana в стеке наблюдаемости

Grafana — UI для визуализации и исследования данных из разных источников.

```text
Prometheus (metrics) ─┐
Loki (logs)          ─┼──► Grafana ──► dashboards / explore / alerts
Tempo/Jaeger (traces)─┘
```

Grafana не хранит метрики сама (обычно). Она запрашивает datasource и рисует результат.

---

## 2. Datasources

Datasource — подключение к системе данных.

| Тип | Для чего | Пример |
|---|---|---|
| Prometheus | Метрики, PromQL | `http://prometheus:9090` |
| Loki | Логи, LogQL | `http://loki:3100` |
| Alertmanager | Статус алертов | `http://alertmanager:9093` |
| Tempo/Jaeger | Трейсы | tracing backend |

### Практики

- Имена datasource понятные: `Prometheus-Prod`, `Loki-Prod`.
- Доступы read-only где возможно.
- Для production — provisioning datasource через файлы/Git, а не ручные клики.

Пример provisioning (идея):

```yaml
apiVersion: 1
datasources:
  - name: Prometheus
    type: prometheus
    access: proxy
    url: http://prometheus:9090
    isDefault: true
```

`access: proxy` означает, что запросы идут через backend Grafana (удобно для внутренних сетей).

---

## 3. Dashboards: как строить полезные панели

Хороший дашборд отвечает на вопросы: "Сервис здоров?", "Где проблема?", "Что изменилось?".

### Структура дашборда

1. **Overview / Golden signals** сверху.
2. **Traffic / Errors / Latency**.
3. **Saturation / ресурсы** (CPU, memory, disk, pool).
4. **Зависимости** (DB, queue, external API).
5. **Логи/события** (deploy annotations).

### Типы панелей

| Панель | Когда подходит |
|---|---|
| Time series | Тренды во времени (RPS, latency, CPU) |
| Stat | Текущее значение / SLO статус |
| Gauge/Bar gauge | Заполнение ресурса, % |
| Table | Top N, инстансы, версии |
| Logs | Loki logs рядом с метриками |
| Heatmap | Распределение latency (bucket view) |

### Примеры PromQL для панелей

RPS:
```promql
sum(rate(http_requests_total{service="$service"}[$__rate_interval]))
```

Error %:
```promql
100 * sum(rate(http_requests_total{service="$service",status=~"5.."}[$__rate_interval]))
/ sum(rate(http_requests_total{service="$service"}[$__rate_interval]))
```

P95 latency:
```promql
histogram_quantile(
  0.95,
  sum by (le) (rate(http_request_duration_seconds_bucket{service="$service"}[$__rate_interval]))
)
```

Используй `$__rate_interval` в Grafana вместо хардкода окна.

---

## 4. Variables (переменные)

Variables делают дашборд переиспользуемым.

| Переменная | Пример значения | Зачем |
|---|---|---|
| `env` | prod/stage | Один дашборд на среды |
| `job` / `service` | api, worker | Выбор сервиса |
| `instance` | 10.0.0.10:9100 | Детализация по ноде |

Пример query variable:
```promql
label_values(http_requests_total, service)
```

В панели:
```promql
sum(rate(http_requests_total{service="$service", env="$env"}[$__rate_interval]))
```

Практики:
- Добавляй `All` только когда это безопасно по нагрузке.
- Не делай слишком много переменных.
- Используй `label_values` на небольших кардинальностях.

---

## 5. RED / USE / Golden Signals

### RED (для сервисов / запросов)

| Сигнал | Вопрос | Метрика |
|---|---|---|
| Rate | Сколько запросов? | RPS/QPS |
| Errors | Сколько ошибок? | 5xx, failed jobs |
| Duration | Как быстро? | p95/p99 latency |

Подходит для HTTP API, gRPC, очередей задач.

### USE (для ресурсов)

| Сигнал | Вопрос | Пример |
|---|---|---|
| Utilization | Насколько занят ресурс? | CPU %, disk usage |
| Saturation | Есть ли очередь/перегрузка? | load, run queue, disk IO wait |
| Errors | Есть ли ошибки ресурса? | disk errors, network drops |

Подходит для CPU, памяти, дисков, сети, пулов соединений.

### Golden Signals (SRE)

Latency, Traffic, Errors, Saturation — по сути комбинация RED + saturation.

Практическое правило:
- Начинай дашборд с RED для пользовательского пути.
- Добавляй USE для инфраструктуры и зависимостей.

---

## 6. SLI / SLO / SLA

| Термин | Что это | Пример |
|---|---|---|
| SLI (Indicator) | Измеряемый показатель качества | доля успешных HTTP запросов |
| SLO (Objective) | Внутренняя цель по SLI | 99.9% успешных запросов за 30 дней |
| SLA (Agreement) | Внешнее обещание + последствия | 99.9% в месяц, иначе компенсация |

### Пример SLI

Availability SLI:
```promql
sum(rate(http_requests_total{service="api",status!~"5.."}[5m]))
/
sum(rate(http_requests_total{service="api"}[5m]))
```

Latency SLI (доля запросов быстрее 300ms):
```promql
sum(rate(http_request_duration_seconds_bucket{service="api",le="0.3"}[5m]))
/
sum(rate(http_request_duration_seconds_count{service="api"}[5m]))
```

### Как выбрать хороший SLI

- Отражает опыт пользователя.
- Измерим автоматически.
- Простая формула.
- Понятные границы good/bad events.

Плохой SLI: "CPU < 70%". Хороший SLI: "95% запросов быстрее 300ms".

---

## 7. Error Budget

Error budget — допустимый объём "плохих" событий.

Если SLO = 99.9% за 30 дней, то budget = 0.1% ошибок.

### Пример расчёта

| SLO | Допустимая недоступность за 30 дней | За 7 дней |
|---:|---:|---:|
| 99% | 7ч 12м | 1ч 40м |
| 99.9% | 43м 12с | 10м 4с |
| 99.95% | 21м 36с | 5м 2с |
| 99.99% | 4м 19с | 1м 0с |

Если бюджет сожжён:
- заморозить рискованные релизы;
- сфокусироваться на надёжности/техдолге;
- разбирать инциденты и причины.

### Burn rate (идея)

Burn rate показывает, как быстро сжигается error budget.

- burn rate = 1: бюджет закончится ровно к концу окна.
- burn rate = 10: бюджет сгорит в 10 раз быстрее.

Для алертинга SLO часто используют multi-window/multi-burn-rate (быстрое и медленное окно), чтобы ловить и резкие аварии, и постепенную деградацию.

Упрощённый пример:

```promql
(
  1 - (
    sum(rate(http_requests_total{service="api",status!~"5.."}[1h]))
    /
    sum(rate(http_requests_total{service="api"}[1h]))
  )
) / 0.001
```

Здесь `0.001` — error budget для SLO 99.9%.

---

## 8. Практики алертинга и дашбордов

### Симптомы vs причины

| Уровень | Что алертить | Пример |
|---|---|---|
| Симптом (paging) | Пользователь страдает | 5xx, latency, недоступность, SLO burn |
| Причина (ticket/dashboard) | Может привести к проблеме | disk 85%, memory leak, cert expires soon |

Не все причины должны будить on-call.

### Антишум

- `for` для сглаживания всплесков.
- Группировка в Alertmanager.
- Пороговые значения от реальных данных, а не "с потолка".
- Отдельные окна для предупреждения и критичности.
- Не дублировать один и тот же инцидент десятком правил.

### Гигиена дашбордов

- Единые единицы измерения (seconds, bytes, %).
- Понятные названия панелей и осей.
- Описания/ссылки на runbook.
- Аннотации деплоев.
- Не перегружать: 1 дашборд = 1 сервис/1 задача.
- Версионировать JSON/ provisioning в Git.

---

## 9. Типовые ошибки

| Ошибка | Последствие | Что делать |
|---|---|---|
| Дашборд без контекста | Непонятно, что "норма" | Добавить thresholds/SLO линии |
| Слишком много панелей | Шум и медленная диагностика | Разделить на overview/drill-down |
| Алерт на CPU только | Пропустишь пользовательскую проблему | Алертить на симптомы/SLI |
| SLO без владельца | Никто не реагирует на budget | Назначить owner и процесс |
| Смешение prod/stage | Ложные выводы | Разделять labels/datasource |
| Жёсткие окна в Grafana | Не подстраиваются под zoom | Использовать `$__rate_interval` |

---

## 10. Мини-чеклист

```text
[ ] Datasource provisioned и понятен
[ ] Дашборд начинается с RED/Golden Signals
[ ] Есть переменные env/service/instance
[ ] Есть SLI и SLO для ключевого пользовательского пути
[ ] Error budget считается и виден
[ ] Пейджинг-алерты по симптомам
[ ] Runbook/annotations/owners заданы
``` 

## Вопросы для самопроверки

1. Чем SLI отличается от SLO и SLA?
2. Почему "CPU < 80%" — обычно плохой paging-алерт?
3. Что показывает error budget?
4. Когда использовать RED, а когда USE?
5. Зачем в Grafana переменные и `$__rate_interval`?
