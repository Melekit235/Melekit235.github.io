# Python — Основы языка

## Модель данных: всё — объект

В Python имя (переменная) — это ссылка на объект. У объекта есть **id** (идентичность), **тип** и **значение**.

```python
a = [1, 2]
b = a
print(a is b)      # True — один объект
print(id(a), id(b))

b.append(3)
print(a)           # [1, 2, 3] — видно через a
```

`is` сравнивает идентичность (тот же объект), `==` — значение (эквивалентность).

## Типы данных

| Категория | Примеры | Примечание |
|---|---|---|
| Числа | `int`, `float`, `complex`, `bool` | `int` произвольной точности; `bool` — подкласс `int` (`True == 1`). |
| Текст/байты | `str`, `bytes`, `bytearray` | `str` — Unicode; `bytes` — неизменяемая байтовая последовательность. |
| Коллекции | `list`, `tuple`, `dict`, `set`, `frozenset` | Основные структуры для повседневной работы. |
| None | `NoneType` | Означает отсутствие значения. Проверять через `is None`. |
| Другие | функции, классы, модули, файлы | Тоже объекты. |

```python
print(type(10))        # <class 'int'>
print(isinstance(True, int))  # True
print(True + 2)        # 3 (но так писать не стоит)
```

## Mutable vs Immutable

**Immutable (неизменяемые):** `int`, `float`, `bool`, `str`, `bytes`, `tuple`, `frozenset`, `None`.
**Mutable (изменяемые):** `list`, `dict`, `set`, `bytearray`, пользовательские объекты (обычно).

```python
s = "hi"
# s[0] = "H"  # TypeError
s = "H" + s[1:]   # создан новый объект str

lst = [1, 2]
lst[0] = 99       # тот же объект list изменён
```

### Подводный камень: mutable default argument

```python
def add(item, bucket=[]):   # ПЛОХО: список создаётся один раз
    bucket.append(item)
    return bucket

print(add(1))  # [1]
print(add(2))  # [1, 2] — неожиданный общий список

def add_safe(item, bucket=None):
    if bucket is None:
        bucket = []
    bucket.append(item)
    return bucket
```

### Подводный камень: immutable-контейнер с mutable внутри

```python
t = ([1, 2], 3)
t[0].append(99)
print(t)  # ([1, 2, 99], 3) — tuple не менялся, менялся список внутри
```

## Строки и bytes

```python
text = "Привет, Python"
print(text.lower())
print(text.startswith("Привет"))
print("py" in "python")    # True
print(",".join(["a", "b"]))  # a,b

name = "Ann"
age = 25
print(f"{name=} {age + 1}")  # name='Ann' 26

raw = r"C:\new\temp"       # raw-строка, \n не интерпретируется
multi = """строка
на несколько строк"""
```

`str` — последовательность Unicode-символов. Для ввода/вывода/сети часто нужна кодировка:

```python
s = "café"
b = s.encode("utf-8")      # bytes
print(b)                   # b'caf\xc3\xa9'
print(b.decode("utf-8"))   # café

# b"abc"[0] == 97 (int), а не "a"
```

**Ошибки кодировки:** `UnicodeDecodeError`/`UnicodeEncodeError`. На интервью: «`str` — текст, `bytes` — байты; граница — `encode/decode`».

## Коллекции

### list — изменяемый упорядоченный список

```python
nums = [3, 1, 2]
nums.append(4)       # O(1) амортиз.
nums.insert(0, 0)    # O(n)
nums.pop()           # O(1) с конца
nums.pop(0)          # O(n) с начала
nums.sort()          # Timsort, O(n log n), in-place
print(nums)
```

### tuple — неизменяемая последовательность

```python
point = (10, 20)
x, y = point         # unpacking
single = (42,)       # запятая обязательна
# point[0] = 1       # TypeError
```

Tuple можно использовать как ключ dict, если все элементы hashable.

### dict — отображение ключ -> значение (hash table)

```python
user = {"name": "Ann", "age": 25}
user["city"] = "Minsk"
print(user.get("email", "n/a"))  # безопасно, без KeyError
print(user.keys(), user.values(), user.items())

for k, v in user.items():
    print(k, v)

# Python 3.7+ dict сохраняет порядок вставки (как языковая гарантия).
```

Ключ должен быть hashable (обычно immutable). `list` ключом быть не может.

### set / frozenset — множество уникальных hashable элементов

```python
a = {1, 2, 2, 3}
b = {3, 4}
print(a)             # {1, 2, 3}
print(a | b)         # union
print(a & b)         # intersection
print(a - b)         # difference
print(2 in a)        # O(1) в среднем
```

### Сложность операций (средняя)

| Структура | Доступ/поиск | Вставка | Удаление | Примечание |
|---|---:|---:|---:|---|
| `list` | `O(1)` по индексу, `O(n)` поиск | `O(1)` append | `O(n)` по значению | Сдвиг элементов при вставке/удалении в середине. |
| `dict` | `O(1)` по ключу | `O(1)` | `O(1)` | Худший случай хуже, но редко; зависит от хэшей. |
| `set` | `O(1)` проверка in | `O(1)` | `O(1)` | Уникальность + быстрые membership-тесты. |
| `deque` | `O(n)` по индексу | `O(1)` слева/справа | `O(1)` слева/справа | Из `collections`. |

## Срезы (slicing)

Синтаксис: `seq[start:stop:step]` — `start` включительно, `stop` исключая.

```python
nums = [0, 1, 2, 3, 4, 5]
print(nums[1:4])    # [1, 2, 3]
print(nums[:3])     # [0, 1, 2]
print(nums[3:])     # [3, 4, 5]
print(nums[-2:])    # [4, 5]
print(nums[::2])    # [0, 2, 4]
print(nums[::-1])   # [5, 4, 3, 2, 1, 0] — копия в обратном порядке

# Срез создаёт новый list/tuple/str (shallow для контейнеров)
copy = nums[:]
print(copy is nums)  # False
```

Срезы не бросают `IndexError` за границами диапазона: `nums[100:200] == []`.

## Условия и циклы

```python
x = 10
if x < 0:
    sign = "neg"
elif x == 0:
    sign = "zero"
else:
    sign = "pos"

# Тернарный оператор
label = "even" if x % 2 == 0 else "odd"

# while
n = 3
while n > 0:
    n -= 1

# for — итерируется по любому iterable
for ch in "abc":
    print(ch)

for i, v in enumerate(["a", "b"], start=1):
    print(i, v)

for a, b in zip([1, 2], ["x", "y"]):
    print(a, b)

# break / continue / else у цикла
for n in [2, 4, 5, 8]:
    if n % 2 == 1:
        print("found odd")
        break
else:
    print("no odd numbers")  # выполнится, если break не случился
```

## Функции

```python
def greet(name: str, punctuation: str = "!") -> str:
    return f"Hello, {name}{punctuation}"

print(greet("World"))
```

- Аргументы передаются как **передача ссылки на объект** (часто говорят «pass by object reference»).
- Функция — объект первого класса: её можно присвоить, передать, вернуть.

```python
def apply(func, value):
    return func(value)

print(apply(str.upper, "py"))  # PY
```

### *args и **kwargs

```python
def demo(*args, **kwargs):
    print(args)    # tuple позиционных
    print(kwargs)  # dict именованных

demo(1, 2, 3, mode="fast", retries=2)
# args = (1, 2, 3)
# kwargs = {'mode': 'fast', 'retries': 2}
```

Порядок параметров: обычные, `*args`, keyword-only, `**kwargs`.

```python
def fetch(url, *, timeout=5, retries=3):  # keyword-only после *
    ...

fetch("https://api", timeout=10)
# fetch("https://api", 10)  # TypeError
```

### Распаковка

```python
nums = [1, 2, 3]
print(*nums)          # 1 2 3

first, *rest = [10, 20, 30, 40]
print(first, rest)    # 10 [20, 30, 40]

a = {"x": 1}
b = {"y": 2, "x": 99}
merged = {**a, **b}   # {'x': 99, 'y': 2}
```

### Замыкания и область видимости (LEGB)

LEGB: Local → Enclosing → Global → Builtins.

```python
def make_multiplier(k):
    def mul(x):
        return x * k   # k из enclosing scope
    return mul

triple = make_multiplier(3)
print(triple(10))  # 30

counter = 0
def inc():
    global counter
    counter += 1

def outer():
    n = 0
    def inner():
        nonlocal n
        n += 1
        return n
    return inner
```

## Comprehensions

```python
squares = [x * x for x in range(6)]                 # [0,1,4,9,16,25]
even = [x for x in range(10) if x % 2 == 0]
pairs = {(x, x*x) for x in range(3)}                # set comprehension
index = {name: len(name) for name in ["Ann", "Bob"]}
gen = (x * x for x in range(10**6))                  # generator expression
```

Не злоупотребляйте вложенными comprehensions — читаемость важнее компактности.

## Итераторы и генераторы

**Iterable** — объект, из которого можно получить итератор (`__iter__`).
**Iterator** — объект с `__next__()`, который отдаёт значения и кидает `StopIteration`.

```python
nums = [1, 2, 3]
it = iter(nums)
print(next(it))  # 1
print(next(it))  # 2
```

**Генератор** — функция с `yield`, автоматически создаёт итератор. Вычисляет лениво.

```python
def countdown(n):
    while n > 0:
        yield n
        n -= 1

for x in countdown(3):
    print(x)

# Экономит память: значения создаются по одному
def read_large(path):
    with open(path, encoding="utf-8") as f:
        for line in f:
            yield line.rstrip("\n")
```

```python
def gen():
    received = yield 1
    yield received

g = gen()
print(next(g))      # 1
print(g.send(42))   # 42
```

## Context managers (`with`)

Контекстный менеджер гарантирует освобождение ресурса через `__enter__` / `__exit__`.

```python
with open("data.txt", "w", encoding="utf-8") as f:
    f.write("hello")
# файл закрыт даже при исключении
```

Свой context manager:

```python
from contextlib import contextmanager

@contextmanager
def timer(name):
    import time
    start = time.perf_counter()
    try:
        yield
    finally:
        print(name, time.perf_counter() - start)

with timer("work"):
    sum(range(100000))
```

`__exit__` получает информацию об исключении; если вернуть `True`, исключение подавляется (делать осторожно).

## Частые вопросы

**Почему `0.1 + 0.2 != 0.3`?** Это особенность двоичной floating-point арифметики IEEE 754, не баг Python. Для денег используйте `decimal.Decimal`.

```python
from decimal import Decimal
print(Decimal("0.1") + Decimal("0.2"))  # 0.3
```

**`==` vs `is`?** `==` — равенство значений, `is` — тот же объект. `is` уместен для `None`, sentinel-объектов.

**Почему `list += tuple` работает?** `+=` у списка вызывает `extend` (принимает iterable); `list = list + tuple` даст `TypeError`.

```python
a = [1, 2]
a += (3, 4)   # ok
# a = a + (3, 4)  # TypeError
```