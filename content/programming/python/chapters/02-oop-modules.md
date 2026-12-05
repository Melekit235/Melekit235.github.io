# Python — ООП, исключения, модули

## Классы и экземпляры

```python
class User:
    species = "human"          # атрибут класса

    def __init__(self, name: str):
        self.name = name       # атрибут экземпляра

    def greet(self) -> str:
        return f"Hi, {self.name}"

u = User("Ann")
print(u.greet())
print(u.species)
```

- `self` — обычное имя для ссылки на экземпляр (передаётся явно в сигнатуре).
- Атрибуты класса общие для всех экземпляров; атрибуты экземпляра — в `self.__dict__`.

### classmethod / staticmethod

```python
class Point:
    def __init__(self, x, y):
        self.x = x
        self.y = y

    @classmethod
    def from_tuple(cls, pair):
        return cls(pair[0], pair[1])  # удобно для альтернативных конструкторов

    @staticmethod
    def is_valid(value):
        return isinstance(value, (int, float))

p = Point.from_tuple((1, 2))
print(Point.is_valid(10))
```

## dataclass

`dataclass` уменьшает boilerplate для классов-данных.

```python
from dataclasses import dataclass, field

@dataclass(slots=True)
class Product:
    name: str
    price: float
    tags: list[str] = field(default_factory=list)

p = Product("Book", 10.0)
print(p)  # Product(name='Book', price=10.0, tags=[])
```

Полезные параметры: `frozen=True` (иммутабельность/хешируемость), `order=True`, `kw_only=True` (3.10+), `slots=True` (экономия памяти, быстрее доступ к атрибутам).

Ловушка: не ставьте mutable default напрямую (`tags: list = []` — ошибка dataclass и это правильно).

## Magic / dunder methods

| Метод | Назначение |
|---|---|
| `__init__` | инициализация экземпляра |
| `__repr__` | отладочное представление (для разработчика) |
| `__str__` | человекочитаемое представление |
| `__eq__`, `__lt__`... | сравнения |
| `__len__`, `__iter__`, `__getitem__` | поведение контейнера |
| `__enter__`, `__exit__` | context manager |
| `__call__` | объект как функция |
| `__hash__` | хеш (нужен для ключей dict/set) |

```python
class Vector:
    def __init__(self, x, y):
        self.x, self.y = x, y

    def __repr__(self):
        return f"Vector({self.x}, {self.y})"

    def __add__(self, other):
        return Vector(self.x + other.x, self.y + other.y)

    def __eq__(self, other):
        return (self.x, self.y) == (other.x, other.y)

print(Vector(1, 2) + Vector(3, 4))
```

Если определяете `__eq__` и хотите хешируемость, продумайте `__hash__` (или используйте `@dataclass(frozen=True)`).

## Наследование и MRO

```python
class Animal:
    def speak(self):
        return "..."

class Dog(Animal):
    def speak(self):
        return "woof"

print(Dog().speak())
```

`super()` вызывает следующий метод по MRO, а не «родителя» буквально.

```python
class A:
    def f(self):
        return "A"

class B(A):
    def f(self):
        return "B " + super().f()

class C(A):
    def f(self):
        return "C " + super().f()

class D(B, C):
    def f(self):
        return "D " + super().f()

print(D().f())        # D B C A
print(D.mro())        # [D, B, C, A, object]
```

MRO в Python использует алгоритм C3 linearization. Правило: порядок родителей сохраняется, ребёнок раньше родителей.

Ловушка множественного наследования: используйте mixin-классы с узкой ответственностью, избегайте глубоких ромбов.

## Properties

```python
class Celsius:
    def __init__(self, value):
        self._value = value

    @property
    def value(self):
        return self._value

    @value.setter
    def value(self, new_value):
        if new_value < -273.15:
            raise ValueError("below absolute zero")
        self._value = new_value

t = Celsius(20)
t.value = 25
# t.value = -500  # ValueError
```

Property даёт интерфейс атрибута с валидацией/вычислением.

## Инкапсуляция (по соглашению)

```python
class Repo:
    def __init__(self):
        self.public = 1
        self._internal = 2      # соглашение: не трогать извне
        self.__secret = 3       # name mangling -> _Repo__secret

r = Repo()
print(r._internal)          # доступно, но это сигнал «не публичный API»
print(r._Repo__secret)      # технически доступно
```

В Python инкапсуляция основана на соглашениях и доверии («we are all consenting adults»).

## Исключения

```python
class ConfigError(Exception):
    pass

def load_port(value: str) -> int:
    try:
        port = int(value)
    except ValueError as e:
        raise ConfigError(f"invalid port: {value}") from e
    if not (1 <= port <= 65535):
        raise ConfigError("port out of range")
    return port
```

Обработка:

```python
try:
    risky()
except (ValueError, KeyError) as e:
    print("known error", e)
except Exception:
    print("unexpected")
    raise          # не теряем traceback
else:
    print("no exception")
finally:
    print("cleanup")
```

### Правила

- Ловите конкретные исключения, не `except:`.
- Не глушите ошибки молча (`pass`) без причины.
- `raise ... from e` сохраняет причину.
- `finally` выполняется почти всегда (даже при `return`/исключении).

### Частые типы

| Исключение | Когда |
|---|---|
| `ValueError` | Неверное значение правильного типа |
| `TypeError` | Неверный тип/операция |
| `KeyError` | Нет ключа в dict |
| `IndexError` | Индекс вне диапазона |
| `AttributeError` | Нет атрибута |
| `FileNotFoundError` | Файл не найден |
| `RuntimeError` | Общая ошибка времени выполнения |

## Модули и пакеты

```text
project/
  app/
    __init__.py
    service.py
    utils/
      __init__.py
      math.py
  main.py
```

```python
# import
import math
from pathlib import Path
from app.service import run as run_app

# относительный импорт (внутри пакета)
# from .utils.math import add
```

- `__init__.py` помечает пакет (в обычных случаях).
- `__name__ == "__main__"` — код выполняется как скрипт.

```python
def main():
    ...

if __name__ == "__main__":
    main()
```

### Что происходит при импорте

1. Python ищет модуль в `sys.path`.
2. Если найден, выполняет код модуля один раз.
3. Кэширует в `sys.modules`.
4. Повторный `import` берёт объект из кэша.

Ловушка: циклические импорты. Лечатся рефакторингом, локальными импортами или выделением общего модуля.

## Virtualenv и pip

**Зачем venv:** изоляция зависимостей проекта от системного Python.

```bash
python -m venv .venv
# Windows PowerShell
.venv\Scripts\Activate.ps1
# Linux/macOS
# source .venv/bin/activate

python -m pip install --upgrade pip
python -m pip install requests pytest
python -m pip freeze > requirements.txt
python -m pip install -r requirements.txt
```

Рекомендации:
- Используйте `python -m pip`, чтобы ставить пакеты именно в текущий интерпретатор.
- Фиксируйте версии для воспроизводимости.
- Не коммитьте `.venv`.

## Короткие вопросы на понимание

**`@dataclass` vs обычный класс?** Dataclass генерирует `__init__`, `__repr__`, `__eq__` и др. для классов-данных.

**Когда нужен `classmethod`?** Альтернативный конструктор или поведение, зависящее от класса (`cls`), а не экземпляра.

**Почему `super()` важен в diamond inheritance?** Он следует MRO и кооперативно вызывает следующий класс в цепочке.