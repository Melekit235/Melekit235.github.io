# Python — Typing, asyncio, конкурентность

## Аннотации типов

Аннотации улучшают читаемость, помогают IDE и статическим анализаторам. В рантайме Python сам по себе их **не принуждает** (если вы не добавили собственную проверку).

```python
def greet(name: str) -> str:
    return f"Hello, {name}"

age: int = 30
names: list[str] = ["Ann", "Bob"]
```

### Базовые конструкции

| Запись | Смысл |
|---|---|
| `int`, `str`, `bool` | Простые типы |
| `list[str]` | Список строк (Python 3.9+) |
| `dict[str, int]` | Словарь ключ→значение |
| `tuple[int, str]` | Фиксированная структура |
| `tuple[int, ...]` | Произвольная длина, одинаковый тип |
| `set[int]` | Множество |
| `Optional[str]` | `str | None` |
| `Union[int, str]` | `int | str` (3.10+: `int | str`) |
| `Any` | Отключает проверку типа (осторожно) |
| `Callable[[int, int], int]` | Функция с заданной сигнатурой |

```python
from typing import Optional, Union, Callable, Any

def find_user(user_id: int) -> Optional[dict[str, Any]]:
    ...

def parse(value: Union[int, str]) -> int:
    return int(value)

def apply(f: Callable[[int], int], x: int) -> int:
    return f(x)
```

### TypeAlias, Literal, TypedDict

```python
from typing import TypeAlias, Literal, TypedDict

UserId: TypeAlias = int
Mode = Literal["r", "w", "a"]

class UserDTO(TypedDict):
    id: int
    name: str
    email: str | None

def open_file(path: str, mode: Mode) -> None:
    ...

u: UserDTO = {"id": 1, "name": "Ann", "email": None}
```

`TypedDict` полезен для типизации JSON-подобных словарей.

### Protocol (структурная типизация)

`Protocol` описывает нужный интерфейс (duck typing), без обязательного наследования.

```python
from typing import Protocol

class Closer(Protocol):
    def close(self) -> None: ...

def shutdown(resource: Closer) -> None:
    resource.close()

class Conn:
    def close(self) -> None:
        print("closed")

shutdown(Conn())  # ok: есть close()
```

Это удобно, когда важна «форма» объекта, а не иерархия классов.

### Generic

```python
from typing import Generic, TypeVar

T = TypeVar("T")

class Box(Generic[T]):
    def __init__(self, value: T):
        self.value = value

    def get(self) -> T:
        return self.value

int_box = Box(10)      # Box[int]
str_box = Box("hi")    # Box[str]
```

Python 3.12+ позволяет более короткий синтаксис:

```python
def first[T](items: list[T]) -> T:
    return items[0]
```

### dataclass + typing

```python
from dataclasses import dataclass

@dataclass
class User:
    id: int
    name: str
    is_admin: bool = False
```

## mypy / pyright

**mypy** и **pyright** — статические анализаторы типов. Они проверяют код без запуска.

```bash
pip install mypy
mypy app.py
```

Идея:
- Аннотации — контракт.
- Анализатор ловит ошибки до продакшена: неверный аргумент, `None` не обработан, несовместимый возврат.
- На проекте включают постепенно (`--strict` — цель, но не всегда старт).

```python
def f(x: int) -> int:
    return x + 1

f("oops")  # mypy/pyright сообщат об ошибке
```

### Практические советы

- Типизируйте публичные функции и границы модулей.
- Избегайте `Any` без необходимости.
- Для внешних данных (JSON, env) валидируйте в рантайме (pydantic/ручная проверка), не доверяйте только аннотациям.
- `cast()` не меняет значение, только успокаивает type checker.

## asyncio

`asyncio` — модель конкурентности для I/O-bound задач в одном потоке через кооперативную многозадачность.

Ключевая идея: пока одна coroutine ждёт сеть/диск/таймер, event loop переключается на другую.

### Базовый пример

```python
import asyncio

async def fetch(name: str, delay: float) -> str:
    await asyncio.sleep(delay)  # имитация I/O
    return f"{name} done"

async def main():
    a = await fetch("A", 1)
    b = await fetch("B", 1)
    print(a, b)  # ~2 секунды (последовательно)

asyncio.run(main())
```

### Параллельный запуск I/O

```python
async def main():
    results = await asyncio.gather(
        fetch("A", 1),
        fetch("B", 1),
        fetch("C", 1),
    )
    print(results)  # ~1 секунда

asyncio.run(main())
```

### Task

```python
async def main():
    task = asyncio.create_task(fetch("A", 1))  # запланировали
    # ... другая работа ...
    result = await task
    print(result)
```

`create_task` планирует выполнение сразу; `await` получает результат.

### Ограничение конкурентности

```python
sem = asyncio.Semaphore(10)

async def limited_fetch(i):
    async with sem:
        await asyncio.sleep(0.1)
        return i
```

### Таймауты и отмена

```python
async def main():
    try:
        await asyncio.wait_for(asyncio.sleep(10), timeout=1)
    except asyncio.TimeoutError:
        print("timeout")
```

Отмена приходит как `asyncio.CancelledError` (наследуется от `BaseException` в современных версиях) — не глушите её случайно.

## Частые ошибки asyncio

| Ошибка | Почему плохо | Как правильно |
|---|---|---|
| Блокирующий вызов внутри `async def` | Блокирует весь event loop | Использовать async-библиотеку или `asyncio.to_thread()` |
| `time.sleep()` в coroutine | Останавливает всё | `await asyncio.sleep()` |
| Забыли `await` | Coroutine не выполнилась / warning | Всегда `await` coroutine или планировать task |
| Создали task и потеряли ссылку | Задачу могут собрать/сложно обработать ошибки | Хранить ссылки, обрабатывать результат |
| Смешали sync/async без границы | Deadlock/блокировки | Чёткая граница: sync->async через `asyncio.run`, async->sync через `to_thread` |

```python
import asyncio
import time

def blocking():
    time.sleep(2)
    return "ok"

async def main():
    # плохо: blocking() заблокирует loop
    # хорошо:
    result = await asyncio.to_thread(blocking)
    print(result)
```

## threading / multiprocessing

### Когда что выбирать

| Модель | Хорошо для | Ограничения |
|---|---|---|
| `asyncio` | Много I/O, сетевые клиенты/серверы | Не ускоряет CPU-bound; нужен async-стек |
| `threading` | I/O-bound, интеграция с блокирующими библиотеками | GIL мешает CPU-bound в CPython; нужны lock'и |
| `multiprocessing` | CPU-bound | Дороже по памяти/IPC; данные нужно сериализовать |

### threading

```python
import threading

counter = 0
lock = threading.Lock()

def worker():
    global counter
    for _ in range(100000):
        with lock:
            counter += 1

threads = [threading.Thread(target=worker) for _ in range(2)]
for t in threads: t.start()
for t in threads: t.join()
print(counter)
```

Без lock будет race condition (lost updates).

### multiprocessing

```python
from multiprocessing import Pool

def square(x):
    return x * x

if __name__ == "__main__":
    with Pool() as p:
        print(p.map(square, [1, 2, 3, 4]))
```

Каждый процесс имеет свой интерпретатор и свой GIL.

### GIL (коротко)

GIL (Global Interpreter Lock) — мьютекс CPython, который позволяет выполнять байткод Python только одному потоку одновременно в одном процессе.

- CPU-bound Python-код в потоках не масштабируется.
- I/O-операции часто отпускают GIL, поэтому threads полезны для I/O.
- C-расширения (numpy и др.) могут отпускать GIL.
- Для CPU — процессы, C-extensions, или другие подходы.

Подробнее — в разделе [Память, GIL и инструменты](./04-gil-memory-tooling.md).

## Короткий чеклист для собеседования

- Аннотации не валидируют данные сами по себе.
- `Optional[T]` = может быть `None`.
- `Protocol` — duck typing для type checker.
- `async` не равно «быстрее»; оно про эффективное ожидание I/O.
- Не блокируй event loop.
- CPU-bound в CPython: `multiprocessing`/native extensions.