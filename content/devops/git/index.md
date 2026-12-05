# Git

Git — распределённая система контроля версий. Хранит историю как граф снимков (коммитов), а не набор патчей. На собеседовании важны модель объектов, ветвление, merge/rebase, откат изменений, работа с remote и безопасные практики.

## Основные понятия

| Понятие | Смысл |
|---|---|
| Repository | Хранилище истории и объектов |
| Working directory | Текущие файлы в рабочей папке |
| Staging (index) | Буфер того, что попадёт в следующий коммит |
| Commit | Снимок состояния + метаданные (автор, время, сообщение, родители) |
| Branch | Подвижный указатель на коммит |
| Tag | Обычно фиксированный указатель на коммит (релиз) |
| `HEAD` | Текущая позиция (обычно указывает на ветку) |
| Remote | Ссылка на удалённый репозиторий (`origin`) |

### Три состояния файла
- **modified** — изменён в рабочей директории;
- **staged** — добавлен в индекс (`git add`);
- **committed** — сохранён в истории.

## Как Git устроен внутри (object model)

Git хранит объекты в `.git/objects`, адресуя их по SHA (хэш содержимого). Это даёт целостность: изменение содержимого меняет хэш.

| Объект | Что хранит |
|---|---|
| `blob` | Содержимое файла (без имени) |
| `tree` | Каталог: имена файлов, права, ссылки на blob/tree |
| `commit` | Ссылка на tree, родителя(ей), автора/коммиттера, сообщение |
| `tag` (annotated) | Ссылка на объект + автор/сообщение/дата |

Ссылки (refs):
- `.git/HEAD` → обычно `ref: refs/heads/main`
- ветка: `refs/heads/<name>`
- remote-tracking: `refs/remotes/origin/<name>`
- теги: `refs/tags/<name>`

Полезно посмотреть:
```bash
git rev-parse HEAD
git cat-file -t HEAD          # тип объекта
git cat-file -p HEAD          # содержимое коммита
git ls-tree -r HEAD           # файлы в коммите
```

## Базовый цикл

```bash
git status
git add file1 file2
git add -p                    # выбрать куски (хунки)
git diff                      # unstaged
git diff --staged             # staged
git commit -m "feat: add health endpoint"
git log --oneline --graph --decorate --all
```

Соглашение о сообщениях (пример Conventional Commits):
```text
feat(api): add /health endpoint

Why: load balancer needs health checks
Refs: #123
```

## Ветки, HEAD, навигация

```bash
git branch
git branch -a
git switch -c feature/x       # создать и переключиться
git switch main
# старый вариант: git checkout -b feature/x
```

`HEAD` обычно указывает на текущую ветку. `HEAD~1` — родитель, `HEAD^2` — второй родитель merge-коммита.

Detached HEAD — когда HEAD указывает прямо на коммит (не на ветку). Коммиты не потеряются сразу, но лучше создать ветку:
```bash
git switch -c fix/detached-work
```

## Merge vs Rebase

| Критерий | Merge | Rebase |
|---|---|---|
| История | Сохраняет ветвление, добавляет merge-коммит (если не fast-forward) | Переписывает коммиты поверх новой базы (линейнее) |
| SHA коммитов | Не меняет существующие | Меняет (новые коммиты) |
| Безопасность для общей ветки | Безопаснее | Опасно для уже опубликованной общей ветки |
| Когда удобно | Общие ветки, сохранение контекста | Локальная подчистка перед PR |

```bash
# Merge
git switch main
git pull --ff-only
git merge feature/x

# Rebase (своя feature-ветка)
git switch feature/x
git fetch origin
git rebase origin/main
# если конфликты: правим -> git add -> git rebase --continue
# отмена: git rebase --abort
```

**Правило:** не делать rebase общих/публичных веток, если этого не требует команда и вы не понимаете последствия.

## Reset vs Revert vs Restore

| Команда | Что делает | Когда использовать |
|---|---|---|
| `git restore <file>` | Откатывает файл в рабочей директории из источника | Отменить локальные правки файла |
| `git restore --staged <file>` | Убирает файл из индекса (unstage) | Убрать лишнее из staging |
| `git reset --soft <sha>` | Двигает HEAD, оставляет staged+working | Пересобрать коммиты |
| `git reset --mixed <sha>` | Двигает HEAD, сбрасывает индекс (default) | Убрать коммиты из истории, оставить правки в файлах |
| `git reset --hard <sha>` | Двигает HEAD, стирает staged+working | Опасно: удалить локальные изменения |
| `git revert <sha>` | Создаёт новый коммит, отменяющий изменения | Безопасный откат в общей ветке |

```bash
git restore --staged secrets.txt
git restore config.yml

git reset --soft HEAD~1
git reset --mixed HEAD~1
# ОПАСНО:
git reset --hard HEAD~1

# Безопасно для main:
git revert <sha>
git revert -m 1 <merge-commit-sha>   # откат merge-коммита (указать parent)
```

## Cherry-pick, stash, reflog

### cherry-pick
Переносит конкретный коммит(ы) в текущую ветку (создаёт новые коммиты).
```bash
git cherry-pick <sha>
git cherry-pick A^..B
```
Использовать для hotfix/переноса точечного изменения. Не злоупотреблять: дублирует изменения в истории.

### stash
Временное сохранение незакоммиченных изменений.
```bash
git stash push -m "wip: auth"
git stash list
git stash show -p stash@{0}
git stash apply stash@{0}   # оставить stash
git stash pop               # применить и удалить
git stash drop stash@{0}
```

### reflog (спасение)
`reflog` хранит локальную историю перемещений HEAD/веток — помогает вернуть "потерянные" коммиты после reset/rebase.
```bash
git reflog
git branch rescue HEAD@{2}
# или
git reset --hard HEAD@{2}
```

## Конфликты

Конфликт возникает, когда Git не может автоматически совместить изменения (обычно одна область файла менялась в обеих ветках).

```bash
git merge feature/x
# CONFLICT
git status
# открыть файл, убрать маркеры <<<<<<< ======= >>>>>>>
git add conflicted-file
git merge --continue
# или отменить:
git merge --abort
```

При rebase аналогично: `git add` + `git rebase --continue` / `git rebase --abort`.

Советы:
- Делайте маленькие PR — меньше конфликтов.
- Не решайте конфликт "принять всё своё" вслепую.
- После разрешения запускайте тесты.

## Удалённые репозитории

```bash
git remote -v
git remote add origin git@github.com:org/repo.git

git fetch origin
git pull --ff-only
git push -u origin feature/x

# безопаснее чем --force:
git push --force-with-lease
```

`pull = fetch + merge` (или rebase, если настроено). Для предсказуемости часто используют `git pull --ff-only`.

## Теги и релизы

```bash
git tag
git tag -a v1.2.0 -m "Release 1.2.0"
git push origin v1.2.0
git push origin --tags
```

Annotated tag хранит автора/дату/сообщение — подходит для релизов.

## .gitignore и мусор

`.gitignore` исключает **неотслеживаемые** файлы. Если файл уже закоммичен — его нужно удалить из индекса.

```gitignore
# .gitignore
node_modules/
dist/
.env
*.log
.DS_Store
```

```bash
git rm -r --cached node_modules
git commit -m "chore: remove node_modules from repo"
```

Проверка игнора:
```bash
git check-ignore -v path/to/file
```

## Стратегии ветвления

| Стратегия | Идея | Когда подходит |
|---|---|---|
| Trunk-based | Короткоживущие ветки, частые merge в `main` | Команды с CI/CD, быстрые релизы |
| GitHub Flow | `main` + feature branches + PR | Простые продукты, непрерывная доставка |
| GitFlow | `main`, `develop`, feature/release/hotfix | Редкие релизы, формальный процесс (сложнее) |

Практический минимум: защищённый `main`, feature-ветки, PR, CI, код-ревью.

## Hooks (хуки)

Хуки — скрипты в `.git/hooks/`, запускаемые на событиях Git.

| Хук | Когда | Пример использования |
|---|---|---|
| `pre-commit` | перед commit | lint/format/secret scan |
| `commit-msg` | проверка сообщения | Conventional Commits |
| `pre-push` | перед push | тесты |

Пример `.git/hooks/pre-commit`:
```bash
#!/usr/bin/env bash
set -e
npm run lint
```
Сделать исполняемым: `chmod +x .git/hooks/pre-commit`.

В командах обычно используют `pre-commit` framework/Husky/lefthook, чтобы хуки были версионируемы.

## Полезные команды (ревью/диагностика)

```bash
git blame -L 10,40 file.js          # кто менял строки
git show <sha>
git diff origin/main...HEAD         # изменения PR
git bisect start                    # поиск коммита с багом
git bisect bad
git bisect good v1.1.0

git clean -nd                       # что будет удалено (dry-run)
git clean -fd                       # удалить untracked (ОСТОРОЖНО)
```

## Безопасность

- Не коммитить секреты (`.env`, ключи, токены). Если утекло — **ротировать секрет**, удалить из истории недостаточно.
- Использовать secret scanning (pre-commit/gitleaks/CI).
- Подписанные коммиты/теги (GPG/SSH signing) для доверенной истории.
- Защитить `main`: review, CI, запрет force-push.
- Проверять `.gitignore` и случайные бинарники.

## Частые ошибки

- Коммит секретов и попытка «починить» следующим коммитом.
- Работа прямо в `main`.
- Огромные PR без контекста.
- `git push --force` в общую ветку (предпочитать `--force-with-lease` только для своей ветки).
- `git reset --hard` без понимания последствий.
- Разрешение конфликтов вслепую.
- Коммит `node_modules`, артефактов сборки, локальных конфигов.

## Траблшутинг (интервью-сценарии)

**Случайно закоммитил лишний файл, но не пушил:**
```bash
git reset --soft HEAD~1
# или убрать один файл из staging
git restore --staged file
```

**Нужно изменить последний коммит (не запушен):**
```bash
git commit --amend
```

**Закоммитил в неправильную ветку (локально):**
```bash
git switch correct-branch
git cherry-pick <sha>
git switch wrong-branch
git reset --hard HEAD~1
```

**После rebase/reset «пропали» коммиты:**
```bash
git reflog
git branch rescue <sha>
```

**Нужно отменить коммит, который уже в `main`:**
```bash
git revert <sha>
```

**Конфликт при merge/rebase:**
Открыть конфликтные файлы, выбрать правильные изменения, `git add`, затем `git merge --continue` или `git rebase --continue`.

**Файл уже в git, но надо игнорировать:**
Добавить в `.gitignore`, затем `git rm --cached <file>` и коммит.

## Best practices

- Один коммит — одна логическая цель.
- Коммит-сообщение объясняет «зачем».
- Маленькие PR с описанием и шагами проверки.
- `pull --ff-only` / аккуратная синхронизация с `main`.
- Не переписывать публичную историю без договорённости.
- Автоматические проверки: lint/test/secret scan в pre-commit и CI.

## Чек-лист перед пушем

- [ ] `git status` чистый от лишнего.
- [ ] Нет секретов и мусорных файлов.
- [ ] Тесты/линтеры локально пройдены.
- [ ] Коммит-сообщение понятное.
- [ ] Ветка обновлена относительно `main`.
- [ ] PR содержит описание и шаги проверки.

## Сопутствующие темы

- [CI/CD](../cicd/index.md) — пайплайны запускаются на коммиты/PR.
- [Linux](../linux/index.md) — shell, SSH, права на ключи.
- [Docker](../docker/index.md) — сборка образов из коммита/тега.
- Code review, trunk-based development, GitFlow.
