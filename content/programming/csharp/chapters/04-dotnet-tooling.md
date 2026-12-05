# C# — .NET Tooling и практика

[← К хабу C#](../index.md) · [← Async и память](./03-async-memory.md)

## Содержание

- [dotnet CLI](#dotnet-cli)
- [Структура проекта и csproj](#структура-проекта-и-csproj)
- [NuGet](#nuget)
- [Build / Publish](#build--publish)
- [Конфигурация](#конфигурация)
- [Logging и DI (ASP.NET Core basics)](#logging-и-di-aspnet-core-basics)
- [Тестирование](#тестирование)
- [EF Core basics](#ef-core-basics)
- [Практический чек-лист](#практический-чек-лист)

---

## dotnet CLI

`dotnet` — основной инструмент разработки под .NET.

| Команда | Назначение | Пример |
|---|---|---|
| `dotnet new` | создать проект из шаблона | `dotnet new webapi -n MyApi` |
| `dotnet restore` | восстановить NuGet-пакеты | `dotnet restore` |
| `dotnet build` | собрать проект/solution | `dotnet build -c Release` |
| `dotnet run` | собрать и запустить | `dotnet run --project src/MyApi` |
| `dotnet test` | запустить тесты | `dotnet test --logger trx` |
| `dotnet publish` | подготовить к развёртыванию | `dotnet publish -c Release -o out` |
| `dotnet add package` | добавить NuGet-пакет | `dotnet add package Serilog` |
| `dotnet add reference` | добавить ссылку на проект | `dotnet add reference ../Core/Core.csproj` |
| `dotnet format` | форматирование кода | `dotnet format` |
| `dotnet tool` | управление .NET tools | `dotnet tool install --global dotnet-ef` |

Полезные шаблоны:

```bash
dotnet new list
dotnet new console -n App
dotnet new classlib -n App.Core
dotnet new xunit -n App.Tests
dotnet new sln -n App
dotnet sln add src/App/App.csproj
```

---

## Структура проекта и csproj

Типичная структура:

```text
MySolution/
  MySolution.sln
  src/
    MyApi/
      MyApi.csproj
      Program.cs
      appsettings.json
  tests/
    MyApi.Tests/
      MyApi.Tests.csproj
```

Пример `csproj` (SDK-style):

```xml
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net8.0</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
    <TreatWarningsAsErrors>false</TreatWarningsAsErrors>
  </PropertyGroup>

  <ItemGroup>
    <PackageReference Include="Serilog.AspNetCore" Version="8.0.0" />
  </ItemGroup>

  <ItemGroup>
    <ProjectReference Include="..\MyCore\MyCore.csproj" />
  </ItemGroup>
</Project>
```

| Свойство | Зачем |
|---|---|
| `TargetFramework` | версия .NET (`net8.0`, `net9.0`) |
| `Nullable` | nullable reference type анализ |
| `ImplicitUsings` | автоматические `using` для типовых namespace |
| `LangVersion` | версия языка C# (обычно оставляют по умолчанию) |
| `OutputType` | `Exe` / `Library` |

**Совет:** SDK-style проекты намного компактнее старых `.csproj`. Не редактируйте их вручную без причины, но понимать структуру полезно.

---

## NuGet

**NuGet** — менеджер пакетов .NET.

```bash
dotnet add package Newtonsoft.Json
dotnet add package Dapper --version 2.1.35
dotnet remove package Newtonsoft.Json
dotnet list package
dotnet list package --outdated
```

Где фиксируются зависимости:
- в `*.csproj` — `PackageReference`;
- в `obj/project.assets.json` — восстановленный граф (генерируется);
- опционально `Directory.Packages.props` — централизованное управление версиями.

### Central Package Management (идея)

```xml
<!-- Directory.Packages.props -->
<Project>
  <PropertyGroup>
    <ManagePackageVersionsCentrally>true</ManagePackageVersionsCentrally>
  </PropertyGroup>
  <ItemGroup>
    <PackageVersion Include="Serilog.AspNetCore" Version="8.0.0" />
  </ItemGroup>
</Project>
```

**Подводные камни:**
- конфликты транзитивных зависимостей;
- устаревшие пакеты с уязвимостями (`dotnet list package --vulnerable`);
- не фиксировать версии в больших решениях без стратегии.

---

## Build / Publish

### Build

```bash
dotnet build                      # Debug по умолчанию
dotnet build -c Release
dotnet build MySolution.sln
```

Build создаёт артефакты в `bin/` и промежуточные файлы в `obj/`.

### Publish

```bash
dotnet publish -c Release -o ./out
```

Частые варианты:

```bash
# Framework-dependent (нужен установленный .NET runtime)
dotnet publish -c Release

# Self-contained (runtime внутри публикации)
dotnet publish -c Release -r win-x64 --self-contained true

# Single-file (удобно для CLI)
dotnet publish -c Release -r linux-x64 --self-contained true /p:PublishSingleFile=true

# Native AOT (когда подходит проекту)
dotnet publish -c Release -r linux-x64 /p:PublishAot=true
```

| Режим | Плюсы | Минусы |
|---|---|---|
| Framework-dependent | маленький артефакт | нужен runtime на машине |
| Self-contained | запускается без установленного runtime | больше размер |
| Single-file | удобно распространять | больше размер, нюансы с trimming/native libs |
| Native AOT | быстрый старт, низкое потребление | ограничения по reflection/dynamic сценариям |

---

## Конфигурация

В ASP.NET Core конфигурация обычно строится из нескольких источников.

Типичный порядок (поздние переопределяют ранние):
1. `appsettings.json`
2. `appsettings.{Environment}.json`
3. User Secrets (в Development)
4. Environment variables
5. Command-line args

```json
// appsettings.json
{
  "Logging": { "LogLevel": { "Default": "Information" } },
  "MyService": {
    "BaseUrl": "https://api.example.com",
    "TimeoutSeconds": 30
  }
}
```

```csharp
public sealed class MyServiceOptions
{
    public string BaseUrl { get; set; } = "";
    public int TimeoutSeconds { get; set; }
}

// Program.cs
builder.Services.Configure<MyServiceOptions>(
    builder.Configuration.GetSection("MyService"));
```

Чтение через Options:

```csharp
public sealed class Client(IOptions<MyServiceOptions> options)
{
    private readonly MyServiceOptions _opt = options.Value;
}
```

**Секреты** (пароли, токены) не храните в `appsettings.json` в репозитории. Используйте User Secrets/переменные окружения/secret manager.

```bash
dotnet user-secrets init
dotnet user-secrets set "Db:Password" "secret"
```

---

## Logging и DI (ASP.NET Core basics)

### Dependency Injection (DI)

DI контейнер встроен в ASP.NET Core.

```csharp
var builder = WebApplication.CreateBuilder(args);

builder.Services.AddSingleton<IClock, SystemClock>();
builder.Services.AddScoped<IOrderService, OrderService>();
builder.Services.AddTransient<INotificationFormatter, NotificationFormatter>();

var app = builder.Build();
```

| Lifetime | Когда создаётся | Типичное использование |
|---|---|---|
| `Transient` | каждый раз новый | лёгкие stateless сервисы |
| `Scoped` | один на HTTP-запрос | DbContext, бизнес-сервисы запроса |
| `Singleton` | один на приложение | кэш, конфиг, clock, stateless thread-safe сервис |

**Подводный камень:** нельзя внедрять `Scoped` в `Singleton` без осторожности (captive dependency).

### Logging

```csharp
public sealed class OrderService(ILogger<OrderService> logger)
{
    public void Process(int orderId)
    {
        logger.LogInformation("Processing order {OrderId}", orderId);
        try
        {
            // ...
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Failed to process order {OrderId}", orderId);
            throw;
        }
    }
}
```

Практики:
- использовать structured logging (шаблоны с плейсхолдерами, не string interpolation);
- логировать контекст (`OrderId`, `UserId`);
- не логировать секреты/PII без необходимости.

### Минимальный API endpoint (контекст)

```csharp
var builder = WebApplication.CreateBuilder(args);
builder.Services.AddScoped<IOrderService, OrderService>();
var app = builder.Build();

app.MapGet("/orders/{id:int}", (int id, IOrderService svc) => svc.Get(id));
app.Run();
```

---

## Тестирование

Чаще всего используют **xUnit** или **NUnit** (MSTest тоже встречается).

```bash
dotnet new xunit -n MyApp.Tests
dotnet add MyApp.Tests reference ../src/MyApp/MyApp.csproj
dotnet test
```

Пример xUnit:

```csharp
public sealed class Calculator
{
    public int Sum(int a, int b) => a + b;
}

public class CalculatorTests
{
    [Fact]
    public void Sum_ReturnsSum()
    {
        var calc = new Calculator();

        var result = calc.Sum(2, 3);

        Assert.Equal(5, result);
    }

    [Theory]
    [InlineData(1, 2, 3)]
    [InlineData(-1, 1, 0)]
    public void Sum_WorksForCases(int a, int b, int expected)
    {
        var calc = new Calculator();
        Assert.Equal(expected, calc.Sum(a, b));
    }
}
```

| Термин | Смысл |
|---|---|
| Unit test | проверяет маленькую часть логики в изоляции |
| Integration test | проверяет взаимодействие компонентов (БД, API, FS) |
| Mock/Fake | подмена зависимостей для контроля поведения |

Практика:
- тестируйте поведение, а не приватные детали реализации;
- именуйте тесты понятно (`Method_Scenario_Expected`);
- держите тесты быстрыми и детерминированными.

---

## EF Core basics

**Entity Framework Core** — ORM для .NET.

```csharp
public sealed class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();
}

public sealed class User
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
}
```

Регистрация:

```csharp
builder.Services.AddDbContext<AppDbContext>(opt =>
    opt.UseNpgsql(builder.Configuration.GetConnectionString("Db")));
```

Запрос и сохранение:

```csharp
public sealed class UserService(AppDbContext db)
{
    public async Task<List<User>> SearchAsync(string prefix, CancellationToken ct)
        => await db.Users
            .Where(u => u.Name.StartsWith(prefix))
            .OrderBy(u => u.Name)
            .ToListAsync(ct);

    public async Task AddAsync(string name, CancellationToken ct)
    {
        db.Users.Add(new User { Name = name });
        await db.SaveChangesAsync(ct);
    }
}
```

### Что важно знать

- `DbContext` — **Scoped**, не thread-safe.
- LINQ в EF транслируется в SQL (но не всё).
- Следите за N+1: используйте `Include`, проекции, фильтрацию на стороне БД.
- Миграции:

```bash
dotnet tool install --global dotnet-ef
dotnet ef migrations add Init
dotnet ef database update
```

---

## Практический чек-лист

- [ ] Включён `Nullable` и обрабатываются предупреждения.
- [ ] Зависимости внедряются через DI, а не создаются везде вручную.
- [ ] Конфигурация/секреты не захардкожены.
- [ ] Логи структурированные, с контекстом.
- [ ] I/O-код async, с `CancellationToken`.
- [ ] `IDisposable` ресурсы обёрнуты в `using`.
- [ ] Есть unit/integration тесты и команда `dotnet test`.
- [ ] Сборка/публикация воспроизводимы (`dotnet build`, `dotnet publish`).

[Далее: Вопросы на собеседовании →](./05-interview.md)
