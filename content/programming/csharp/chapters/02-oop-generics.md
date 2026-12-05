# C# — ООП, Generics, Delegates, LINQ

[← К хабу C#](../index.md) · [← Базовые типы](./01-basics-types.md)

## Содержание

- [ООП в C#](#ооп-в-c)
- [Интерфейсы и abstract class](#интерфейсы-и-abstract-class)
- [virtual / override / new / sealed](#virtual--override--new--sealed)
- [Generics и constraints](#generics-и-constraints)
- [Delegates, events, lambda](#delegates-events-lambda)
- [LINQ](#linq)
- [Исключения](#исключения)
- [Подводные камни](#подводные-камни)
- [Вопросы для самопроверки](#вопросы-для-самопроверки)

---

## ООП в C#

Четыре базовые идеи:

| Принцип | Смысл | Как выражается в C# |
|---|---|---|
| Инкапсуляция | Скрыть состояние и дать контролируемый доступ | `private`, свойства, методы, интерфейсы |
| Наследование | Переиспользование/расширение поведения | `class Derived : Base` |
| Полиморфизм | Работа через общий контракт | virtual/override, интерфейсы |
| Абстракция | Выделить существенный контракт | abstract class, interface |

```csharp
public abstract class Animal
{
    public string Name { get; }
    protected Animal(string name) => Name = name;

    public abstract string Speak(); // контракт для наследников

    public string Describe() => $"{Name}: {Speak()}"; // общее поведение
}

public sealed class Dog : Animal
{
    public Dog(string name) : base(name) { }
    public override string Speak() => "woof";
}

Animal a = new Dog("Rex");
Console.WriteLine(a.Describe()); // Rex: woof
```

### Модификаторы доступа

| Модификатор | Доступ |
|---|---|
| `public` | отовсюду |
| `private` | только внутри типа |
| `protected` | внутри типа и наследников |
| `internal` | внутри той же сборки (assembly) |
| `protected internal` | наследники ИЛИ та же сборка |
| `private protected` | наследники внутри той же сборки |
| `file` (C# 11) | только внутри текущего файла |

---

## Интерфейсы и abstract class

```csharp
public interface IRepository<T>
{
    T? GetById(int id);
    void Add(T entity);
}

public abstract class RepositoryBase<T> : IRepository<T>
{
    public abstract T? GetById(int id);

    public virtual void Add(T entity)
    {
        ArgumentNullException.ThrowIfNull(entity);
        Save(entity);
    }

    protected abstract void Save(T entity);
}
```

| Критерий | Interface | Abstract class |
|---|---|---|
| Состояние (поля экземпляра) | нет (обычно) | да |
| Конструктор | нет | да |
| Множественное наследование | можно реализовать много интерфейсов | только один базовый class |
| Реализация по умолчанию | да (C# 8+, использовать осторожно) | да |
| Когда выбирать | контракт/роль, несколько реализаций, тестируемость | общий код + состояние + частичная реализация |

**Практическое правило:** начинайте с интерфейса для границы модуля/DI. Abstract class — когда реально есть общий код/состояние для семейства типов.

### Композиция лучше наследования (часто)

```csharp
public interface IClock { DateTime UtcNow { get; } }
public sealed class SystemClock : IClock { public DateTime UtcNow => DateTime.UtcNow; }

public sealed class TokenService(IClock clock)
{
    public string Create() => $"token-{clock.UtcNow:O}";
}
```

Композиция упрощает тесты и снижает жёсткую связность.

---

## virtual / override / new / sealed

```csharp
public class BasePrinter
{
    public virtual void Print() => Console.WriteLine("Base");
    public void Info() => Console.WriteLine("Info");
}

public class DerivedPrinter : BasePrinter
{
    public override void Print() => Console.WriteLine("Derived");
    public new void Info() => Console.WriteLine("Derived Info"); // скрытие, НЕ полиморфизм
}

BasePrinter p = new DerivedPrinter();
p.Print(); // Derived (виртуальный вызов)
p.Info();  // Info    (вызов по типу переменной BasePrinter)
```

| Ключевое слово | Зачем |
|---|---|
| `virtual` | разрешить переопределение в наследнике |
| `override` | переопределить virtual/abstract член |
| `abstract` | обязать наследника реализовать член |
| `sealed override` | запретить дальнейшее переопределение |
| `new` | скрыть член базового класса (обычно запах дизайна) |

**Подводный камень:** `new` ломает ожидания полиморфизма. Если нужен полиморфизм — только `virtual/override`.

---

## Generics и constraints

Generics дают типобезопасность и производительность (без boxing для value types).

```csharp
public static T Max<T>(T left, T right) where T : IComparable<T>
    => left.CompareTo(right) >= 0 ? left : right;

Console.WriteLine(Max(10, 20));      // 20
Console.WriteLine(Max("a", "b"));    // b
```

### Ограничения (constraints)

```csharp
public class Repo<T> where T : class, IEntity, new()
{
    public T Create() => new T();
}

public interface IEntity { int Id { get; set; } }
```

| Constraint | Значение |
|---|---|
| `where T : class` | ссылочный тип |
| `where T : struct` | значимый тип (не nullable) |
| `where T : unmanaged` | unmanaged-тип |
| `where T : new()` | есть публичный конструктор без параметров |
| `where T : BaseType` | наследуется/является типом |
| `where T : IInterface` | реализует интерфейс |
| `where T : notnull` | не-null тип |
| `where T : default` | для override/явной реализации generic-методов |

### Вариантность интерфейсов

```csharp
public interface IProducer<out T> { T Get(); }      // covariant
public interface IConsumer<in T> { void Take(T v); } // contravariant
```

- `out T` — тип только "возвращается" (covariant).
- `in T` — тип только "принимается" (contravariant).

Это позволяет, например, использовать `IEnumerable<Dog>` там, где ожидается `IEnumerable<Animal>`.

### Default и generic-нюансы

```csharp
static T? FirstOrDefaultSafe<T>(IEnumerable<T> items)
    => items.Any() ? items.First() : default;
```

`default` для reference type — `null`, для value type — нулевое значение (`0`, `false`, и т.д.).

---

## Delegates, events, lambda

### Delegate

Delegate — типобезопасная ссылка на метод.

```csharp
public delegate int Operation(int a, int b);

static int Add(int a, int b) => a + b;

Operation op = Add;
Console.WriteLine(op(2, 3)); // 5

// Встроенные делегаты
Func<int, int, int> mul = (a, b) => a * b; // возвращает значение
Action<string> log = msg => Console.WriteLine(msg); // void
Predicate<int> isEven = x => x % 2 == 0;    // bool
```

### Lambda и замыкания

```csharp
int factor = 10;
Func<int, int> scale = x => x * factor; // захватывает factor
Console.WriteLine(scale(3)); // 30
factor = 20;
Console.WriteLine(scale(3)); // 60 (замыкание видит текущее значение переменной)
```

**Подводный камень:** замыкание захватывает переменную, а не "снимок значения" (особенно важно в циклах).

### Events

```csharp
public class Downloader
{
    public event EventHandler<string>? Completed;

    public void Download()
    {
        // ... работа ...
        Completed?.Invoke(this, "done");
    }
}

var d = new Downloader();
d.Completed += (_, message) => Console.WriteLine(message);
d.Download();
```

Событие — безопасная обёртка над delegate: снаружи можно `+=`/`-=`, но нельзя напрямую вызвать/заменить.

**Подводные камни:**
- забытый отписчик (`-=`) может удерживать объект в памяти (утечка через event subscription);
- исключение в одном обработчике multicast delegate может помешать остальным.

---

## LINQ

LINQ (Language Integrated Query) — единый синтаксис запросов к данным.

```csharp
var users = new List<(string Name, int Age, string City)>
{
    ("Ann", 30, "MSK"),
    ("Bob", 17, "SPB"),
    ("Cat", 25, "MSK")
};

var adults = users
    .Where(u => u.Age >= 18)
    .OrderBy(u => u.Name)
    .Select(u => u.Name)
    .ToList(); // материализация
```

### Deferred execution (отложенное выполнение)

```csharp
var source = new List<int> { 1, 2, 3 };
var query = source.Where(x => { Console.WriteLine($"check {x}"); return x > 1; });

Console.WriteLine("before");
foreach (var x in query) Console.WriteLine($"got {x}");
// "check ..." печатается во время foreach, не при создании query
```

Методы вроде `Where/Select` обычно ленивые; `ToList/ToArray/Count/First` материализуют/выполняют.

### IEnumerable vs IQueryable

| | `IEnumerable<T>` | `IQueryable<T>` |
|---|---|---|
| Где выполняется | в памяти (.NET objects) | может транслироваться провайдером (SQL и т.д.) |
| Основа | делегаты | expression trees |
| Типичный случай | LINQ to Objects | EF Core / ORM |
| Риск | лишние проходы по памяти | не всё транслируется в SQL; N+1; неожиданная клиентская оценка |

```csharp
// EF Core (идея): фильтр уйдёт в SQL
// db.Users.Where(u => u.Age >= 18).Select(u => u.Name).ToList();
```

**Подводные камни LINQ:**
- многократное перечисление `IEnumerable` (может повторять работу/запрос);
- `.ToList()` слишком рано (тащит лишние данные в память);
- `.ToList()` слишком поздно при EF может упустить ошибку трансляции;
- сложные lambda в `IQueryable` могут не транслироваться.

---

## Исключения

```csharp
try
{
    var text = File.ReadAllText("config.json");
    Console.WriteLine(text);
}
catch (FileNotFoundException ex)
{
    Console.Error.WriteLine($"Config missing: {ex.FileName}");
}
catch (IOException ex) when (ex.Message.Contains("denied")) // filter
{
    Console.Error.WriteLine("Access problem");
}
catch (Exception ex)
{
    Console.Error.WriteLine(ex); // логируем и решаем: пробросить или обработать
    throw; // сохраняет stack trace
}
finally
{
    // очистка
}
```

| Практика | Почему |
|---|---|
| Ловить конкретные исключения | не скрывать неожиданные ошибки |
| `throw;` вместо `throw ex;` | сохранить оригинальный stack trace |
| Не использовать исключения для нормального потока | дорого и ухудшает читаемость |
| Использовать `Try*`-паттерн для ожидаемых случаев | `int.TryParse`, `dict.TryGetValue` |

Свои исключения стоит создавать, когда вызывающему реально нужно различать кейс программно.

---

## Подводные камни

- **Наследование ради переиспользования**: часто лучше композиция.
- **`new` вместо `override`**: скрывает баги полиморфизма.
- **Множественное перечисление LINQ**: используйте `ToList()` если источник дорогой и результат нужен несколько раз.
- **Замыкания в цикле**: захватывается переменная; проверяйте семантику.
- **Слишком общий `catch (Exception)`**: допустим на границе системы/логирования, но не как "заглушка".
- **Generic constraints слишком слабые/сильные**: проектируйте контракт осознанно.

---

## Вопросы для самопроверки

1. Когда выбрать interface, а когда abstract class?
2. В чём разница `override` и `new`?
3. Что такое deferred execution в LINQ и чем это опасно?
4. Чем `IEnumerable<T>` отличается от `IQueryable<T>`?
5. Что такое covariance/contravariance в generics?
6. Почему `throw;` лучше `throw ex;`?
7. Зачем нужны `Func`/`Action` и чем они отличаются от custom delegate?
8. Как event помогает по сравнению с public delegate field?

[Далее: Async и память →](./03-async-memory.md)
