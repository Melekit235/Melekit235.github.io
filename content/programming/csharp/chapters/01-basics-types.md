# C# — Базовый синтаксис и типы

[← К хабу C#](../index.md)

## Содержание

- [Система типов](#система-типов)
- [Value types и Reference types](#value-types-и-reference-types)
- [Nullable types](#nullable-types)
- [var и явные типы](#var-и-явные-типы)
- [struct, class, record](#struct-class-record)
- [enum](#enum)
- [Boxing / Unboxing](#boxing--unboxing)
- [Строки](#строки)
- [Массивы и базовые коллекции](#массивы-и-базовые-коллекции)
- [Control flow](#control-flow)
- [Методы, параметры, свойства](#методы-параметры-свойства)
- [Подводные камни](#подводные-камни)
- [Вопросы для самопроверки](#вопросы-для-самопроверки)

---

## Система типов

C# — статически типизированный язык: типы проверяются на этапе компиляции. При этом есть `object`, `dynamic`, generics, pattern matching и nullable-анализ.

| Категория | Примеры | Где обычно живут данные | Копирование при присваивании |
|---|---|---|---|
| Value types | `int`, `double`, `bool`, `decimal`, `struct`, `enum` | Значение inline (в стеке/внутри объекта/в массиве) | Копируется значение |
| Reference types | `class`, `record`, `string`, `object`, array, delegate | Объект в управляемой куче | Копируется ссылка |
| Pointer types | `int*` (unsafe) | Адрес памяти | Копируется адрес |

> Точное размещение (стек/куча) — деталь реализации/JIT. Корректнее говорить "семантика значения" и "семантика ссылки".

### Встроенные типы (частые)

```csharp
bool ok = true;
byte b = 255;          // 0..255
int n = 42;            // Int32
long big = 3_000_000_000L;
double d = 3.14;       // бинарное floating point
decimal money = 19.99m; // десятичный, для денег
char c = 'A';          // UTF-16 code unit
string s = "hello";    // immutable reference type
```

**`decimal` vs `double`:** `decimal` точнее для финансовых расчётов (десятичная арифметика), но медленнее. `double` — для научных/инженерных вычислений.

---

## Value types и Reference types

```csharp
public struct Point { public int X; public int Y; }
public class Box { public int Value; set; get; } // для примера ниже лучше обычное свойство

var p1 = new Point { X = 1, Y = 2 };
var p2 = p1;       // копия значения
p2.X = 99;
Console.WriteLine(p1.X); // 1
Console.WriteLine(p2.X); // 99

var b1 = new Box { Value = 1 };
var b2 = b1;       // копия ссылки
b2.Value = 99;
Console.WriteLine(b1.Value); // 99 (тот же объект)
```

### Передача в метод

```csharp
static void Inc(int x) => x++;              // копия значения
static void IncRef(ref int x) => x++;        // передача по ссылке
static void Fill(int[] arr) => arr[0] = 7;   // копируется ссылка на массив

int a = 5;
Inc(a);
Console.WriteLine(a); // 5

IncRef(ref a);
Console.WriteLine(a); // 6

var arr = new int[] { 0 };
Fill(arr);
Console.WriteLine(arr[0]); // 7 (объект массива общий)
```

| Модификатор параметра | Что передаётся | Нужно инициализировать до вызова | Метод обязан присвоить |
|---|---|---|---|
| (нет) | копия значения/ссылки | да | нет |
| `ref` | ссылка на переменную | да | нет |
| `out` | ссылка на переменную | нет | да (до выхода) |
| `in` | readonly-ссылка | да | нельзя менять |
| `params` | массив параметров | да | нет |

---

## Nullable types

### Nullable value types

```csharp
int? age = null; // Nullable<int>
if (age.HasValue)
    Console.WriteLine(age.Value);

int safeAge = age ?? 18;          // null-coalescing
age ??= 18;                        // присвоить, если null
int mustHave = age!.Value;         // null-forgiving (на ваш риск)
```

### Nullable reference types (NRT)

Включаются в проекте (`<Nullable>enable</Nullable>`). Компилятор помогает ловить `NullReferenceException` на этапе анализа.

```csharp
string notNull = "hi";
// notNull = null; // warning

string? maybe = null;
Console.WriteLine(maybe?.Length); // безопасный доступ

if (maybe is not null)
{
    Console.WriteLine(maybe.Length); // компилятор знает, что не null
}
```

**Важно:** NRT — это в основном compile-time анализ, а не runtime-гарантия.

---

## var и явные типы

`var` — вывод типа компилятором. Тип остаётся статическим.

```csharp
var count = 10;              // int
var name = "Alice";          // string
var users = new List<User>(); // List<User>
// var x;                    // ошибка: нужен инициализатор
```

Когда `var` полезен:
- тип очевиден из правой части (`new ...`, cast, literal);
- длинные generic-типы.

Когда лучше явный тип:
- тип неочевиден (`var result = Get();`);
- для публичных API/примерах важна читаемость.

---

## struct, class, record

```csharp
public struct PointStruct
{
    public int X { get; init; }
    public int Y { get; init; }
}

public class UserClass
{
    public UserClass(string name) => Name = name;
    public string Name { get; set; }
}

public record UserRecord(string Name, int Age);          // record class (ссылочный)
public readonly record struct PointR(int X, int Y);      // record struct (значимый)
```

| Критерий | `struct` | `class` | `record` (class) | `record struct` |
|---|---|---|---|---|
| Семантика | значение | ссылка | ссылка + value equality | значение + value equality |
| Сравнение по умолчанию | по полям (value) | по ссылке | по значениям свойств | по значениям |
| Наследование | нет (только интерфейсы) | да | да (от record) | нет |
| `with` | C# 10+ для struct/record struct | нет (вручную) | да | да |
| Мутабельность | обычно лучше immutable | любая | удобно делать immutable | любая |
| Когда использовать | маленькие value-объекты | сущности/сервисы/объекты с идентичностью | DTO/модели/значения | маленькие immutable value-модели |

### `record` и `with`

```csharp
var u1 = new UserRecord("Ann", 30);
var u2 = u1 with { Age = 31 }; // новая копия с изменённым полем
Console.WriteLine(u1 == u2);    // False
Console.WriteLine(u1 == new UserRecord("Ann", 30)); // True (value equality)
```

**Подводный камень:** value-equality у record поверхностная по членам. Если свойство — mutable `List<T>`, два record могут "сломать" ожидания при изменении общего списка.

---

## enum

```csharp
public enum Status
{
    Draft = 0,
    Published = 1,
    Archived = 2
}

[Flags]
public enum Permissions
{
    None = 0,
    Read = 1,
    Write = 2,
    Execute = 4
}

var p = Permissions.Read | Permissions.Write;
Console.WriteLine(p.HasFlag(Permissions.Write)); // True
Console.WriteLine((int)Status.Published);        // 1
```

Советы:
- задавайте явные значения для стабильного контракта (БД/протокол);
- для `[Flags]` используйте степени двойки;
- проверяйте вход: `Enum.IsDefined` / `Enum.TryParse`.

---

## Boxing / Unboxing

```csharp
int x = 42;
object boxed = x;        // boxing: копия int попадает в объект кучи
int unboxed = (int)boxed; // unboxing

// Опасно: неверный тип
// long bad = (long)boxed; // InvalidCastException
```

Где встречается незаметно:
- `ArrayList` (старый non-generic);
- передача value-type в API, принимающий `object`;
- интерполяция/логирование в старых API без generics;
- интерфейсный вызов через интерфейс может коробить struct (зависит от случая).

**Как избежать:** использовать generic-коллекции (`List<int>`), generic-методы, избегать `object` там, где важна производительность.

---

## Строки

`string` — ссылочный, неизменяемый (immutable), Unicode (UTF-16 внутри .NET).

```csharp
string a = "Hello";
string b = a;
a += " world"; // создаётся НОВАЯ строка
Console.WriteLine(b); // Hello

// Сравнение
Console.WriteLine(string.Equals("A", "a", StringComparison.OrdinalIgnoreCase));

// Интерполяция
var user = "Ann";
var msg = $"User: {user}, len={user.Length}";

// Много конкатенаций — StringBuilder
var sb = new System.Text.StringBuilder();
for (int i = 0; i < 3; i++) sb.Append(i).Append(';');
Console.WriteLine(sb.ToString()); // 0;1;2;
```

Полезные API: `IsNullOrWhiteSpace`, `Split/Join`, `Trim`, `Contains`, `Replace`, `Substring`/`AsSpan`.

**Подводные камни:**
- `==` для строк сравнивает содержимое (overloaded), но для других reference types обычно сравнивает ссылку.
- В цикле `s += ...` создаёт много временных строк.
- Культура влияет на сравнение; для технических ключей часто нужен `Ordinal`.

---

## Массивы и базовые коллекции

```csharp
int[] nums = { 1, 2, 3 };           // массив фиксированного размера
List<int> list = new() { 1, 2, 3 };  // динамический список
Dictionary<string, int> ages = new() // hash-таблица
{
    ["Ann"] = 30,
    ["Bob"] = 25
};

list.Add(4);
Console.WriteLine(list.Contains(2)); // True
Console.WriteLine(ages["Ann"]);      // 30
Console.WriteLine(ages.TryGetValue("Cat", out var age) ? age : -1); // -1
```

| Коллекция | Когда брать | Поиск/доступ | Особенности |
|---|---|---|---|
| `T[]` | фиксированный размер, максимум производительности | по индексу O(1) | размер неизменяем |
| `List<T>` | стандартный динамический список | индекс O(1), поиск O(n) | самый частый выбор |
| `Dictionary<TKey,TValue>` | быстрый lookup по ключу | O(1) среднее | ключи уникальны |
| `HashSet<T>` | уникальность/проверка наличия | O(1) среднее | нет дубликатов |
| `Queue<T>` / `Stack<T>` | FIFO / LIFO | O(1) enqueue/dequeue/pop/push | специализированные сценарии |

---

## Control flow

```csharp
int x = 10;

// if / else
if (x > 0) Console.WriteLine("positive");
else if (x == 0) Console.WriteLine("zero");
else Console.WriteLine("negative");

// switch expression
string label = x switch
{
    < 0 => "negative",
    0 => "zero",
    > 0 => "positive"
};

// циклы
for (int i = 0; i < 3; i++) Console.Write(i); // 012

foreach (var n in new[] { 1, 2, 3 })
    Console.Write(n);

int k = 3;
while (k > 0) k--;

// pattern matching
object obj = 42;
if (obj is int number && number > 0)
    Console.WriteLine(number);
```

`break` прерывает цикл/switch, `continue` переходит к следующей итерации, `return` выходит из метода.

---

## Методы, параметры, свойства

```csharp
public class UserService
{
    private readonly List<string> _names = new();

    public int Count => _names.Count;                 // get-only свойство

    public string? LastName { get; private set; }     // ограниченный setter

    public void Add(string name)
    {
        if (string.IsNullOrWhiteSpace(name))
            throw new ArgumentException("Name is required", nameof(name));
        _names.Add(name.Trim());
        LastName = name;
    }

    public bool TryGet(int index, out string? name)    // Try-pattern
    {
        if (index < 0 || index >= _names.Count)
        {
            name = null;
            return false;
        }
        name = _names[index];
        return true;
    }

    public static int Sum(params int[] values)         // params
        => values.Sum();
}
```

### Перегрузка и именованные аргументы

```csharp
static void Log(string message, string level = "INFO") =>
    Console.WriteLine($"[{level}] {message}");

Log("started");
Log("boom", level: "ERROR");
```

**Свойство vs поле:** свойство — это методы доступа (`get`/`set`), можно добавить валидацию, логику, сделать readonly для внешнего кода. Публичные mutable-поля обычно плохая практика.

---

## Подводные камни

- **Мутирующие struct**: изменение копии не меняет оригинал; избегайте mutable struct.
- **Сравнение double**: `0.1 + 0.2 == 0.3` может быть false; сравнивайте с epsilon или используйте decimal для денег.
- **`DateTime.Now` vs `UtcNow`**: для хранения/логов/сервера обычно лучше UTC.
- **NullReferenceException**: проверяйте входные данные, включайте nullable context.
- **Исключения в обычном flow**: не используйте `try/catch` вместо `if/TryParse`.
- **Коллекция изменяется во время foreach**: `InvalidOperationException`; собирайте изменения отдельно.

```csharp
if (int.TryParse("123", out var value))
    Console.WriteLine(value); // без исключения
```

---

## Вопросы для самопроверки

1. В чём практическая разница между value type и reference type?
2. Когда `struct` хуже `class`?
3. Что такое boxing и где он появляется неявно?
4. Почему `string` immutable и какие плюсы/минусы?
5. Чем `record` отличается от `class`?
6. Что проверяют nullable reference types во время компиляции и чего не гарантируют?
7. Когда использовать `Dictionary`, а когда `List`?
8. Почему `TryParse` часто лучше, чем `Parse` + try/catch?

[Далее: ООП, generics, LINQ →](./02-oop-generics.md)
