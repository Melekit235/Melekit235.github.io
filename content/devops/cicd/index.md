# CI/CD

Практический хаб по CI/CD: пайплайны, артефакты, стратегии деплоя, rollback, безопасность.

## Карта раздела

| Глава | Что внутри |
|---|---|
| [01. Пайплайны](./chapters/01-pipelines.md) | CI/CD/CD, стадии pipeline, триггеры, примеры GitHub Actions/GitLab CI, артефакты/кэш, секреты, quality gates |
| [02. Стратегии деплоя и интервью](./chapters/02-strategies-interview.md) | rolling/blue-green/canary/recreate, миграции БД, feature flags, rollback, security checks, Q&A |

## Быстрый конспект

```text
PR -> lint/test/build -> merge
main -> build artifact/image -> deploy stage -> smoke tests -> approve -> prod
```

### Правила
- Один коммит = воспроизводимый результат.
- Build once, deploy many (immutable artifact).
- Секреты только в secret store CI/CD.
- Деплой только через pipeline (без ручных хотфиксов на сервере).
- Для релиза должен быть rollback-план.

## Мини-чеклист

- [ ] PR pipeline обязателен.
- [ ] Тесты/линт блокируют merge.
- [ ] Артефакт версионируется (SHA/tag).
- [ ] Stage/prod разделены.
- [ ] Есть smoke tests после деплоя.
- [ ] Есть стратегия rollback.