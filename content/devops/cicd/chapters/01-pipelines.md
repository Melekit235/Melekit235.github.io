# 01. CI/CD: пайплайны

## 1. Что такое CI/CD

- **CI (Continuous Integration)** — частая интеграция кода в общую ветку: сборка, тесты, линт, проверки.
- **CD (Continuous Delivery)** — код всегда готов к релизу; деплой запускается вручную/по политике.
- **Continuous Deployment** — каждый успешный проход пайплайна автоматически уходит в прод (при соблюдении условий).

Цель: быстро и безопасно доставлять изменения.

---

## 2. Базовая структура пайплайна

```text
commit/PR
  -> lint / static checks
  -> unit tests
  -> build artifact/image
  -> integration/e2e tests
  -> security scan (SAST/SCA/image scan)
  -> publish artifact
  -> deploy to stage
  -> smoke tests
  -> manual approval (optional)
  -> deploy to prod
```

### Принципы

- **Fail fast:** дешёвые проверки первыми.
- **Reproducible:** одинаковый результат на одинаковом коммите.
- **Immutable artifacts:** собираем один раз, деплоим тот же артефакт.
- **Automation:** минимум ручных шагов.
- **Observability:** логи, отчёты тестов, артефакты, метрики.

---

## 3. Триггеры и ветки

Типовые триггеры:
- `push` в feature branch;
- `pull_request` / merge request;
- `push` в `main`;
- tag/release;
- schedule (nightly);
- manual (`workflow_dispatch`).

Пример (GitHub Actions):
```yaml
name: ci
on:
  pull_request:
  push:
    branches: [main]
```

Практика:
- PR: lint + tests + build.
- main: всё выше + publish image + deploy stage.
- tag: release/prod.

---

## 4. Пример пайплайна (GitHub Actions)

```yaml
name: ci
on:
  pull_request:
  push:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
      - run: pip install -r requirements.txt
      - run: ruff check .
      - run: pytest -q

  build:
    needs: test
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write
    steps:
      - uses: actions/checkout@v4
      - uses: docker/login-action@v3
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}
      - uses: docker/build-push-action@v6
        with:
          context: .
          push: ${{ github.ref == 'refs/heads/main' }}
          tags: ghcr.io/org/app:${{ github.sha }}
```

Ключевые моменты:
- тесты до publish;
- образ тегируется `sha` (immutable);
- секреты из secrets, не в коде.

---

## 5. Пример GitLab CI (идея)

```yaml
stages: [test, build, deploy]

test:
  stage: test
  image: python:3.12
  script:
    - pip install -r requirements.txt
    - pytest -q

build:
  stage: build
  image: docker:27
  services: [docker:27-dind]
  script:
    - docker build -t $CI_REGISTRY_IMAGE:$CI_COMMIT_SHA .
    - docker push $CI_REGISTRY_IMAGE:$CI_COMMIT_SHA

deploy_prod:
  stage: deploy
  script:
    - ./deploy.sh
  environment:
    name: production
  when: manual
  only: [main]
```

---

## 6. Артефакты и кэш

**Кэш** ускоряет сборку (зависимости), но не должен быть источником истины.
**Артефакты** — результат пайплайна (binary, image, отчёты тестов).

Примеры:
- cache: `~/.cache/pip`, `node_modules` (осторожно), build cache;
- artifacts: junit report, coverage, binaries, SBOM.

Проблема: "на CI работает из-за кэша, локально нет" — иногда полезно периодически прогонять без кэша.

---

## 7. Секреты и окружения

- хранить секреты в secret storage CI/CD;
- разделять окружения `dev/stage/prod`;
- минимальные права токенов (least privilege);
- защищать prod-ветки и окружения approvals.

Не печатать секреты в логах. Маскирование помогает, но лучше не выводить вообще.

---

## 8. Quality gates

Что обычно блокирует merge/deploy:
- тесты упали;
- линтер/форматирование;
- покрытие ниже порога (осторожно с фанатизмом);
- уязвимости высокой критичности;
- неуспешный IaC plan/policy check.

---

## 9. Типовые ошибки

| Ошибка | Последствие | Решение |
|---|---|---|
| Нет тестов в PR | ломается main | обязательный CI на PR |
| Деплой "из ветки" без артефакта | неповторяемый релиз | build once, deploy artifact |
| Секреты в репозитории | утечка | secrets manager + ротация |
| Долгий пайплайн | разработчики обходят CI | параллелизм, кэш, fail fast |
| Ручной хотфикс в проде мимо CI | configuration drift | только через pipeline |
| Нет rollback | долгий инцидент | versioned artifacts + rollback strategy |

---

## Вопросы на собеседовании

1. **Разница CI, CD и Continuous Deployment?**  
   CI — интеграция и проверки; Delivery — всегда готово к релизу; Deployment — автодеплой в прод.

2. **Почему важен immutable artifact?**  
   Один и тот же проверенный артефакт проходит все окружения; меньше сюрпризов.

3. **Что запускать на PR?**  
   Быстрые и важные проверки: lint, unit/integration tests, build, базовые security checks.

4. **Зачем fail fast?**  
   Экономит время и ресурсы, быстрее даёт обратную связь.

5. **Как хранить секреты в CI?**  
   В секретах платформы/внешнем vault, с ограничением доступа и ротацией.

6. **Кэш и артефакт — одно и то же?**  
   Нет. Кэш ускоряет, артефакт — результат, который можно задеплоить/скачать.