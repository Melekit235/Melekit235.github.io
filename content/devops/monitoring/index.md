# Мониторинг: Prometheus, Grafana, SLO

Раздел про наблюдаемость сервисов: как собирать метрики, писать запросы и алерты, строить дашборды и договариваться об уровне надёжности (SLI/SLO/SLA).

## Как изучать

1. Разберись с моделью Prometheus: pull, targets, TSDB, labels, типы метрик.
2. Научись писать PromQL и превращать запросы в recording/alerting rules.
3. Подключи Grafana, выбери правильные сигналы (RED/USE) и оформи SLO/error budget.
4. Прогони интервью-вопросы и объясни решения вслух.

## Главы

| # | Глава | Что внутри |
|---:|---|---|
| 1 | [Prometheus: архитектура и сбор метрик](chapters/01-prometheus.md) | Pull model, TSDB, service discovery, exporters, типы метрик, labels, примеры `prometheus.yml` |
| 2 | [PromQL и алертинг](chapters/02-promql-alerting.md) | Селекторы, `rate`/`irate`/`histogram_quantile`, recording/alerting rules, Alertmanager |
| 3 | [Grafana, SLI/SLO и практики](chapters/03-grafana-slo.md) | Datasources, dashboards, variables, SLI/SLO/SLA, error budget, RED/USE, алертинг без шума |
| 4 | [Интервью: вопросы и ответы](chapters/04-interview.md) | 30+ вопросов с короткими и развёрнутыми ответами |

## Базовая схема стека

```text
┌─────────────┐   scrape /metrics    ┌──────────────┐
│  app/exporter├─────────────────────►│  Prometheus  │
└─────────────┘                      │  TSDB + Rules│
                                     └──────┬───────┘
                      PromQL API            │  alerts
                 ┌──────────────────────────┤
                 ▼                          ▼
          ┌────────────┐            ┌──────────────┐
          │  Grafana   │            │ Alertmanager │
          │ dashboards │            │ route/silence│
          └────────────┘            └──────┬───────┘
                                           ▼
                                    Slack / Telegram / Email
```

## Быстрый старт (локально)

```bash
# Prometheus
./prometheus --config.file=prometheus.yml --web.listen-address=:9090

# Проверка конфига и правил
promtool check config prometheus.yml
promtool check rules rules/*.yml

# Node exporter (метрики хоста)
./node_exporter --web.listen-address=:9100

# Grafana (обычно сервис)
# http://localhost:3000  (default admin/admin при первом входе)
```

## Что важно уметь объяснить на собеседовании

- Почему Prometheus использует pull, и когда push (Pushgateway) уместен.
- Чем counter отличается от gauge, и почему `rate()` применяют к counter.
- Как считать latency по histogram и почему summary сложнее агрегировать.
- Чем SLI отличается от SLO/SLA и что такое error budget.
- Как строить алерты по симптомам пользователя, а не по шумным причинам.

## Материалы

- [Prometheus docs](https://prometheus.io/docs/introduction/overview/)
- [PromQL basics](https://prometheus.io/docs/prometheus/latest/querying/basics/)
- [Alertmanager](https://prometheus.io/docs/alerting/latest/alertmanager/)
- [Grafana docs](https://grafana.com/docs/)
- [Google SRE Book: SLO](https://sre.google/sre-book/service-level-objectives/)
