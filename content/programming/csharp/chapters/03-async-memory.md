# C# — Async и управление памятью

[← К хабу C#](../index.md) · [← ООП/Generics/LINQ](./02-oop-generics.md)

## Содержание

- [Модель памяти .NET (обзор)](#модель-памяти-net-обзор)
- [Garbage Collector](#garbage-collector)
- [Финализаторы и IDisposable](#финализаторы-и-idisposable)
- [Async/await: как это реально работает](#asyncawait-как-это-реально-работает)
- [Task, ValueTask, CancellationToken](#task-valuetask-cancellationtoken)
- [Deadlock и ConfigureAwait](#deadlock-и-configureawait)
- [Thread, Task, Parallel](#thread-task-parallel)
- [Подводные камни](#подводные-камни)
- [Вопросы для самопроверки](#вопросы-для-самопроверки)

---

## Модель памяти .NET (обзор)

CLR управляет памятью автоматически для managed-объектов.

| Область | Что хранится | Кто освобождает |
|---|---|---|
| **Managed heap** | объекты reference types | GC |
| **Stack (потока)** | кадры вызовов, локальные value-типы/ссылки (упрощённо) | автоматически при выходе из метода |
| **LOH** | большие объекты (обычно >= 85 000 байт) | GC (особый режим) |
| **POH** (pinned object heap) | pinned-объекты | GC |
| **Native memory** | память unmanaged-библиотек/OS handles | вручную (Dispose/handle/release) |

Важно: "struct всегда на стеке" — неверно. Struct может быть в куче как часть объекта, элемента массива или при boxing.

---

## Garbage Collector

**GC (Garbage Collector)** освобождает память объектов, которые больше не достижимы из корней (roots): стеки потоков, статические поля, GC handles и т.д.

### Поколения

| Поколение | Что обычно содержит | Частота сборки |
|---|---|---|
| **Gen 0** | новые короткоживущие объекты | очень часто |
| **Gen 1** | "пережившие" Gen 0, буфер между short/long-lived | средне |
| **Gen 2** | долгоживущие объекты | реже, дороже |
| **LOH** | большие объекты (логически часть Gen 2) | с Gen 2 (по режиму) |

Идея: большинство объектов умирают молодыми, поэтому собирать Gen 0 дёшево и эффективно.

### Режимы (high level)

- **Workstation GC** — для клиентских приложений.
- **Server GC** — для серверов (больше throughput, отдельные heaps/потоки).
- **Background GC** — уменьшает паузы за счёт фоновой работы.

### Что стоит знать на собеседовании

- GC освобождает **managed память**, а не файловые дескрипторы/сокеты/DB handles.
- `GC.Collect()` вручную почти всегда плохая идея: ломает эвристику GC и может ухудшить latency.
- Утечки в managed-коде обычно из-за живых ссылок (кеш, статические поля, подписки на события).

```csharp
// Плохо как обычная практика
// GC.Collect();
// GC.WaitForPendingFinalizers();
```

### LOH и large allocations

Большие массивы/строки попадают в LOH. Частые аллокации больших буферов → фрагментация и давление на GC.

Практика: переиспользовать буферы (`ArrayPool<T>.Shared`), избегать лишних копий.

```csharp
using System.Buffers;

var pool = ArrayPool<byte>.Shared;
byte[] buffer = pool.Rent(1024 * 128);
try
{
    // использовать buffer[0..needed]
}
finally
{
    pool.Return(buffer);
}
```

---

## Финализаторы и IDisposable

### IDisposable

`IDisposable` нужен для **детерминированного** освобождения ресурсов.

```csharp
public sealed class TempFileWriter : IDisposable
{
    private readonly FileStream _stream;

    public TempFileWriter(string path)
        => _stream = new FileStream(path, FileMode.Create, FileAccess.Write);

    public void Write(byte[] data) => _stream.Write(data, 0, data.Length);

    public void Dispose() => _stream.Dispose(); // освобождает OS handle
}
```

Использование:

```csharp
using (var writer = new TempFileWriter("a.bin"))
{
    writer.Write(new byte[] { 1, 2, 3 });
} // Dispose вызовется даже при исключении

// Современный синтаксис
using var writer2 = new TempFileWriter("b.bin");
writer2.Write(new byte[] { 4, 5, 6 });
```

Для async-ресурсов:

```csharp
await using var stream = new FileStream("data.txt", FileMode.Open);
```

### Финализатор

Финализатор (`~ClassName`) вызывается GC **недетерминированно**. Его используют редко — обычно только как safety-net для unmanaged handle, и чаще через `SafeHandle`.

```csharp
public class BadExample
{
    // Не делать так для управляемых ресурсов
    ~BadExample()
    {
        // Нельзя полагаться на порядок и момент вызова
    }
}
```

| Механизм | Когда вызывается | Для чего |
|---|---|---|
| `Dispose()` / `using` | сразу/детерминированно | файлы, сокеты, DB connections, locks |
| Finalizer | когда решит GC (если вообще) | крайний случай для unmanaged ресурсов |

**Правило:** если класс владеет `IDisposable`-зависимостью — почти всегда он сам должен быть `IDisposable`.

---

## Async/await: как это реально работает

`async/await` — это способ писать асинхронный код в синхронном стиле. Метод компилируется в state machine.

```csharp
public async Task<string> DownloadAsync(HttpClient http, string url, CancellationToken ct)
{
    using var response = await http.GetAsync(url, ct); // ожидание I/O без блокировки потока
    response.EnsureSuccessStatusCode();
    return await response.Content.ReadAsStringAsync(ct);
}
```

### Что важно понимать

- `await` не создаёт поток сам по себе.
- Для I/O-операций поток обычно освобождается на время ожидания.
- Для CPU-работы `async` сам по себе не ускорит код; нужен параллелизм/вынесение в пул (`Task.Run`) в подходящем месте.

### Task vs Task<T> vs void

| Тип | Значение | Когда использовать |
|---|---|---|
| `Task` | асинхронная операция без результата | обычный async-метод |
| `Task<T>` | асинхронная операция с результатом | вернуть значение |
| `void` | нельзя нормально await/поймать завершение | только event handlers |

```csharp
private async void Button_Click(object sender, EventArgs e) // допустимо для UI event
{
    try { await DownloadAsync(new HttpClient(), "https://example.com", CancellationToken.None); }
    catch (Exception ex) { Console.WriteLine(ex); }
}
```

### Типичная ошибка: забытый await

```csharp
Task SaveAsync() => File.WriteAllTextAsync("a.txt", "data");

async Task RunAsync()
{
    SaveAsync(); // BAD: исключение потеряется / порядок не гарантирован
    await SaveAsync(); // OK
}
```

---

## Task, ValueTask, CancellationToken

### Task

```csharp
Task t = Task.Delay(100);
Task<int> t2 = Task.FromResult(42);
int result = await t2;
```

Полезные API:
- `Task.WhenAll` — дождаться всех (агрегирует ошибки).
- `Task.WhenAny` — дождаться первого.
- `Task.Run` — запустить CPU-работу в ThreadPool.

```csharp
var results = await Task.WhenAll(
    http.GetStringAsync("https://example.com/a"),
    http.GetStringAsync("https://example.com/b")
);
```

### ValueTask

`ValueTask<T>` может избежать аллокации `Task<T>`, когда результат часто доступен синхронно (например, из кеша).

```csharp
public ValueTask<int> GetCachedAsync(bool hasCache)
    => hasCache ? ValueTask.FromResult(42) : new ValueTask<int>(LoadAsync());

private async Task<int> LoadAsync()
{
    await Task.Delay(50);
    return 42;
}
```

Ограничения `ValueTask`: не await-ить несколько раз, не использовать без понимания; по умолчанию выбирайте `Task`.

### CancellationToken

```csharp
public async Task ProcessAsync(CancellationToken ct)
{
    for (int i = 0; i < 10; i++)
    {
        ct.ThrowIfCancellationRequested();
        await Task.Delay(200, ct);
    }
}

using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(2));
try
{
    await ProcessAsync(cts.Token);
}
catch (OperationCanceledException)
{
    Console.WriteLine("Cancelled");
}
```

**Правило:** принимайте `CancellationToken` в async-методах, которые делают I/O/длительную работу, и передавайте его дальше.

---

## Deadlock и ConfigureAwait

### Классический deadlock

Опасный паттерн (особенно в старом ASP.NET / UI контексте):

```csharp
// BAD
var data = GetDataAsync().Result; // блокирует текущий поток
```

Что происходит:
1. UI/контекстный поток вызывает `.Result` и блокируется.
2. `GetDataAsync()` завершает `await` и пытается вернуться в тот же контекст.
3. Контекст занят заблокированным потоком → deadlock.

Правильный вариант:

```csharp
var data = await GetDataAsync(); // async all the way
```

### ConfigureAwait(false)

```csharp
public async Task<string> LibraryMethodAsync(HttpClient http)
{
    using var resp = await http.GetAsync("https://example.com").ConfigureAwait(false);
    return await resp.Content.ReadAsStringAsync().ConfigureAwait(false);
}
```

`ConfigureAwait(false)` говорит: продолжение не обязано возвращаться в исходный synchronization context.

- В **библиотеках** часто полезно.
- В **UI-коде**, где после await нужно обновлять UI, контекст обычно нужен.
- В современном ASP.NET Core классического context-deadlock обычно нет, но блокировка `.Result` всё равно плохая практика.

---

## Thread, Task, Parallel

| Механизм | Уровень | Когда использовать |
|---|---|---|
| `Thread` | низкий | редко; особый поток с долгим жизненным циклом |
| `Task` / `Task<T>` | абстракция работы | async I/O, композиция операций |
| `ThreadPool` | пул потоков | обычно косвенно через Task |
| `Parallel` / PLINQ | data parallelism | CPU-bound параллельная обработка коллекций |
| `async/await` | асинхронное ожидание | I/O, сеть, диск, ожидание таймеров |

```csharp
// CPU-bound: параллельная обработка
var numbers = Enumerable.Range(1, 10).ToArray();
var squares = new int[numbers.Length];

Parallel.For(0, numbers.Length, i =>
{
    squares[i] = numbers[i] * numbers[i];
});

// Async I/O
await Task.Delay(100); // не занимает поток на ожидание
```

### Не путайте

- **Concurrency** (конкурентность): задачи продвигаются в пересекающиеся промежутки времени.
- **Parallelism** (параллелизм): задачи реально выполняются одновременно на разных ядрах.
- **Asynchrony**: модель ожидания завершения операций (часто I/O) без блокировки.

---

## Подводные камни

- **`.Result` / `.Wait()`**: deadlock + thread starvation.
- **`async void`**: исключения ломают обработку; используйте только для событий.
- **Забытый `CancellationToken`**: операции нельзя корректно отменить.
- **Fire-and-forget без наблюдения**: потерянные ошибки. Если нужно — логируйте и обрабатывайте внутри.
- **`Task.Run` для I/O**: обычно лишнее; I/O уже async.
- **`Task.Run` в ASP.NET для "ускорения" запроса**: часто только добавляет переключения контекста.
- **Data race**: общие mutable-данные без синхронизации. Используйте lock/Interlocked/Concurrent collections.
- **Dispose не вызван**: утечки файловых/сетевых дескрипторов.

```csharp
private readonly object _lock = new();
private int _counter;

void Inc()
{
    lock (_lock) { _counter++; }
}
```

---

## Вопросы для самопроверки

1. Что именно освобождает GC, а что — нет?
2. Зачем нужен `IDisposable`, если есть GC?
3. Почему `async void` опасен?
4. В чём разница `Task` и `ValueTask`?
5. Как возникает deadlock при `.Result`?
6. Когда уместен `ConfigureAwait(false)`?
7. Чем `Task.Run` отличается от `async/await`?
8. Что такое LOH и почему большие аллокации вредны?

[Далее: .NET tooling и практика →](./04-dotnet-tooling.md)
