# C#

> Хаб по C# и платформе .NET для подготовки к собеседованию и практической работы. Основной контент разбит по главам — здесь карта и быстрый контекст.

## Что такое C# и где он используется

**C#** — статически типизированный объектно-ориентированный язык на платформе **.NET**. Поддерживает ООП, обобщения, функциональные элементы (LINQ, lambda), асинхронность (`async/await`), pattern matching, records и современные возможности языка.

Типичные области:
- **Backend / Web API** — ASP.NET Core, Minimal API, gRPC.
- **Desktop** — WPF, WinForms, MAUI.
- **Игры** — Unity (основной язык скриптинга).
- **Cloud / микросервисы** — Azure, Docker, worker services.
- **Инструменты / CLI** — `dotnet tool`, утилиты автоматизации.
- **Тестирование** — xUnit, NUnit, MSTest.

## .NET, .NET Core, CLR — как это связано

| Термин | Что это | Что важно помнить |
|---|---|---|
| **.NET Framework** | Историческая Windows-only платформа | Легаси; новые проекты обычно не стартуют на ней |
| **.NET Core** | Кроссплатформенная переосмысленная платформа (1.0–3.1) | Историческое имя; с .NET 5 — просто ".NET" |
| **.NET (5+)** | Современная единая платформа (Windows/Linux/macOS) | Текущий стандарт: .NET 6/8 LTS и т.д. |
| **CLR (Common Language Runtime)** | Среда выполнения .NET | JIT/AOT, GC, type system, exception handling, security |
| **BCL / Base Class Library** | Стандартная библиотека | Коллекции, IO, сеть, LINQ, threading и др. |
| **IL (Intermediate Language)** | Промежуточный байт-код C# | Компилятор C# → IL, CLR исполняет/JIT-компилирует |
| **JIT** | Just-In-Time компиляция IL в машинный код | Оптимизирует "горячие" пути во время выполнения |
| **AOT (Native AOT / ReadyToRun)** | Компиляция заранее | Быстрый старт, меньше зависимость от JIT |
| **Roslyn** | Компилятор C# (и VB.NET) | Даёт API для анализаторов/рефакторингов |

### Как выполняется C#-код (упрощённо)

```text
C# source (.cs)
   -> Roslyn compiler
   -> IL (.dll/.exe) + metadata
   -> CLR loads assembly
   -> JIT/AOT compiles to native code
   -> CPU executes
```

## Быстрый старт

```bash
dotnet --version
dotnet new console -n HelloCs
cd HelloCs
dotnet run
```

Минимальный пример:

```csharp
var name = "World";
Console.WriteLine($"Hello, {name}!");

int Sum(int a, int b) => a + b;
Console.WriteLine(Sum(2, 3));
```

## Карта разделов

| Глава | Что внутри | Файл |
|---|---|---|
| 1. Базовый синтаксис и типы | value/reference, nullable, `var`, struct/class/record, enum, boxing, string, коллекции, control flow, методы/свойства | [01-basics-types.md](./chapters/01-basics-types.md) |
| 2. ООП, generics, LINQ | инкапсуляция/наследование/полиморфизм, интерфейсы/abstract, virtual/override, generics/constraints, delegates/events/lambda, LINQ, exceptions | [02-oop-generics.md](./chapters/02-oop-generics.md) |
| 3. Async и память | GC, LOH, финализаторы, IDisposable/using, async/await/Task/ValueTask, CancellationToken, deadlock, ConfigureAwait, Thread/Task/Parallel | [03-async-memory.md](./chapters/03-async-memory.md) |
| 4. .NET tooling и практика | dotnet CLI, csproj, NuGet, build/publish, конфигурация, logging/DI, тестирование, EF Core basics | [04-dotnet-tooling.md](./chapters/04-dotnet-tooling.md) |
| 5. Вопросы на собеседовании | 40+ вопросов с короткими ответами и примерами | [05-interview.md](./chapters/05-interview.md) |

## Частые ловушки (быстро)

- `struct` — не "дешёвый class"; большие struct дорого копировать.
- `record` даёт value-семантику сравнения, но это не автоматическая "глубокая неизменяемость" для вложенных mutable-объектов.
- `async void` — почти всегда ошибка (кроме UI/event handler).
- `.Result`/`.Wait()` на async-коде могут привести к deadlock.
- `IQueryable` и `IEnumerable` ведут себя по-разному: фильтрация может уйти в SQL или выполниться в памяти.
- `IDisposable` нужен для детерминированного освобождения ресурсов; GC не заменяет его.

## Связанные разделы

- [Программирование](../index.md)
- [Java](../java/index.md) — сравнение managed-платформ (JVM vs CLR).
- [C++](../cpp/index.md) — ручное управление памятью и RAII как контраст.

## Полезная привычка

На собеседовании полезно отвечать по схеме: **что это → зачем → как работает внутри → пример → подводные камни**. Материалы глав ниже собраны в таком же духе.
