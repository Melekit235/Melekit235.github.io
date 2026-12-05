# Python — Память, GIL, инструменты

## Модель памяти и ссылки

В CPython переменная хранит ссылку на объект в куче. Присваивание не копирует объект.

```python
a = [1, 2]
b = a
b.append(3)
print(a)  # [1, 2, 3]
```

### Shallow vs deep copy

```python
import copy

src = [[1, 2], [3, 4]]
shallow = src.copy()      # или list(src), src[:]
deep = copy.deepcopy(src)

src[0].append(99)
print(shallow[0])  # [1, 2, 99] — вложенный объект общий
print(deep[0])     # [1, 2]
```

- Shallow copy копирует внешний контейнер, но не вложенные объекты.
- Deep copy рекурсивно копирует вложенные объекты.

## Reference counting и GC

CPython использует два механизма:

1. **Reference counting** — основной. У каждого объекта есть счётчик ссылок. Когда он падает до 0, память освобождается сразу.
2. **Cyclic garbage collector** — дополнительный. Находит циклы, которые refcount сам не освободит.

```python
import sys

x = []
print(sys.getrefcount(x))  # >1, потому что getrefcount тоже держит ссылку

a = []
b = []
a.append(b)
b.append(a)  # цикл; refcount не станет 0 сам по себе
del a, b      # цикл может убрать cyclic GC
```

### `gc` модуль

```python
import gc
gc.collect()           # ручной запуск (обычно не нужен)
print(gc.isenabled())
```

Ручной `gc.collect()` редко нужен; обычно это признак особого случая (пики памяти, циклы с финализаторами).

### Факты для собеседования

- `del x` удаляет имя из namespace и уменьшает refcount; объект удалится только если ссылок больше нет.
- `__del__` ненадёжен для циклов и времени вызова; предпочитайте context managers.
- Небольшие целые числа/некоторые строки могут интернироваться CPython — это деталь реализации, не логика программы.

```python
a = 256
b = 256
print(a is b)  # часто True в CPython (implementation detail)

x = 10**6
y = 10**6
print(x is y)  # может быть False
```

## GIL

**GIL (Global Interpreter Lock)** — глобальная блокировка в CPython, защищающая внутреннее состояние интерпретатора. В один момент только один поток выполняет Python bytecode.

### Что это значит на практике

| Тип задачи | Потоки (`threading`) | Процессы (`multiprocessing`) | `asyncio` |
|---|---|---|---|
| CPU-bound (чистый Python) | Плохо масштабируются | Хорошо (отдельные GIL) | Не помогает |
| I/O-bound (сеть, диск) | Обычно нормально | Работает, но тяжелее | Отлично |
| C-extension, отпускающий GIL | Может масштабироваться | Тоже работает | Зависит |

```python
# CPU-bound: threads не дадут ускорения в CPython
def cpu_work(n):
    return sum(i*i for i in range(n))
```

Для CPU-bound:
- `multiprocessing` / `ProcessPoolExecutor`;
- вынести горячий код в C/Rust/Cython/NumPy;
- использовать PyPy/альтернативные рантаймы там, где это уместно.

Для I/O-bound:
- `asyncio` для большого числа соединений;
- `threading` для простых случаев/блокирующих библиотек.

## Тестирование (pytest)

```python
# app.py
def divide(a, b):
    if b == 0:
        raise ValueError("b must not be zero")
    return a / b
```

```python
# test_app.py
import pytest
from app import divide

def test_divide_ok():
    assert divide(6, 2) == 3

def test_divide_zero():
    with pytest.raises(ValueError, match="must not be zero"):
        divide(1, 0)

@pytest.mark.parametrize("a,b,expected", [
    (4, 2, 2),
    (9, 3, 3),
    (-6, 2, -3),
])
def test_divide_cases(a, b, expected):
    assert divide(a, b) == expected
```

Запуск:

```bash
pytest -q
pytest -k divide
pytest --maxfail=1
```

### Полезные возможности

- `fixture` — подготовка/очистка данных.
- `tmp_path` — временный путь.
- `monkeypatch` — подмена env/атрибутов.
- `capsys` — захват stdout/stderr.
- `-vv`/`-q` — детализация вывода.

```python
import pytest

@pytest.fixture
def user():
    return {"name": "Ann"}

def test_user_name(user):
    assert user["name"] == "Ann"
```

## Логирование

```python
import logging

logger = logging.getLogger(__name__)

def process(order_id: int):
    logger.info("processing order", extra={"order_id": order_id})
```

Настройка (обычно один раз в точке входа):

```python
import logging

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
```

### Практика

- Не используйте `print()` как систему логов в проде.
- Логируйте контекст (id запроса, пользователя, операции).
- Не логируйте секреты/пароли/токены.
- `logger.exception(...)` внутри `except` добавляет traceback.
- Уровни: DEBUG, INFO, WARNING, ERROR, CRITICAL.

## Packaging и pyproject

Современный Python-проект обычно описывается через `pyproject.toml`.

```toml
[project]
name = "myapp"
version = "0.1.0"
requires-python = ">=3.11"
dependencies = [
  "requests>=2.31",
]

[project.optional-dependencies]
dev = ["pytest", "ruff", "mypy"]

[tool.pytest.ini_options]
testpaths = ["tests"]
```

Структура:

```text
myapp/
  pyproject.toml
  README.md
  src/myapp/__init__.py
  tests/test_basic.py
```

Команды:

```bash
python -m pip install -e .
python -m pip install -e ".[dev]"
python -m build
```

`requirements.txt` тоже используют (особенно для фиксации lock-версий), но метаданные пакета лучше держать в `pyproject.toml`.

## Стиль (PEP 8) и качество

Базовые правила:
- `snake_case` для функций/переменных, `PascalCase` для классов, `UPPER_CASE` для констант.
- 4 пробела для отступа.
- Понятные имена, короткие функции, явные импорты.
- Докстринги для публичных модулей/классов/функций.

Инструменты:

```bash
ruff check .
ruff format .
black .
mypy .
```

(Конкретный набор зависит от команды; важно понимать назначение: линтер, форматтер, type checker.)

## Отладка

```python
def calc(x, y):
    breakpoint()  # pdb; в Python 3.7+
    return x / y
```

Полезные команды pdb: `n` (next), `s` (step), `c` (continue), `p expr`, `l` (list), `q`.

Ещё приёмы:
- `traceback` читать снизу вверх (в Python traceback показывает стек; последняя строка — фактическое исключение).
- `repr()` для точного представления значений.
- Логирование вместо временных `print` в сложных системах.
- Воспроизводимый минимальный пример.
- `python -X faulthandler script.py` для тяжёлых крэшей.

## Подводные камни

- **Изменяемые объекты по ссылке** — неожиданное общее состояние.
- **Позднее связывание в замыканиях:**

```python
funcs = [lambda: i for i in range(3)]
print([f() for f in funcs])  # [2, 2, 2]

funcs = [lambda i=i: i for i in range(3)]
print([f() for f in funcs])  # [0, 1, 2]
```

- **`is` с числами/строками** — не использовать для сравнения значений.
- **Молчаливый `except Exception: pass`** — прячет реальные баги.
- **Время измерять `time.perf_counter()`**, не `time.time()` для бенчмарков.

## Быстрые ответы

**Как Python освобождает память?** Refcount сразу; cyclic GC очищает циклы.

**Что блокирует GIL?** Выполнение Python bytecode в потоке. I/O и некоторые C-расширения могут отпускать GIL.

**Когда использовать процессы?** CPU-bound задачи на CPython.