# 04 — Современный C++ и многопоточность

[← 03 — STL и шаблоны](./03-stl-templates.md) · [К индексу C++](../index.md) · [Далее: 05 — Вопросы на собеседовании →](./05-interview.md)

## Содержание
- Исключения
- `constexpr`, `auto`
- Structured bindings
- `std::optional`, `std::variant`, `std::any`
- Ranges (базово)
- Многопоточность: `thread`, `mutex`, `lock_guard`, `unique_lock`, `condition_variable`, `atomic`
- Data race и UB

---

## 1. Исключения

Исключения — механизм обработки ошибок, отделяющий «нормальный путь» от обработки сбоев.

```cpp
#include <stdexcept>
#include <iostream>

int parse_port(int p) {
    if (p <= 0 || p > 65535) throw std::invalid_argument("bad port");
    return p;
}

int main() {
    try {
        parse_port(-1);
    } catch (const std::invalid_argument& e) {
        std::cerr << "invalid_argument: " << e.what() << '\n';
    } catch (const std::exception& e) {
        std::cerr << "std::exception: " << e.what() << '\n';
    } catch (...) {
        std::cerr << "unknown exception\n";
    }
}
```

### Иерархия (упрощённо)
```
std::exception
 ├─ std::logic_error
 │   ├─ std::invalid_argument
 │   ├─ std::out_of_range
 │   └─ ...
 ├─ std::runtime_error
 │   ├─ std::overflow_error
 │   ├─ std::system_error
 │   └─ ...
 ├─ std::bad_alloc
 └─ ...
```

### Правила
- Бросай по значению, лови по `const&`.
- Не бросай из деструкторов (по умолчанию деструктор `noexcept`; бросок во время unwinding = `std::terminate`).
- RAII делает код exception-safe.
- `noexcept` помечает функцию, которая не должна бросать (нарушение = `terminate`).

```cpp
void f() noexcept;
```

### Гарантии исключений
| Гарантия | Смысл |
|---|---|
| Basic | инварианты сохранены, утечек нет |
| Strong | операция либо успешна, либо состояние как до неё |
| Nothrow | не бросает |

### Когда не использовать
- В hot-path, где overhead важен (зависит от реализации/политики).
- В кодовой базе, где исключения выключены (embedded, части геймдева).
- Для нормального управления потоком.

Альтернативы: коды ошибок, `std::expected` (C++23), `std::optional`.

---

## 2. `constexpr`, `auto`

### `auto`
Компилятор выводит тип из инициализатора.

```cpp
auto i = 42;          // int
auto d = 3.14;        // double
auto s = std::string("hi");
const auto& r = s;    // const std::string&

std::map<std::string,int> m;
for (const auto& [k,v] : m) { /* ... */ } // удобно
```

Правила:
- `auto` отбрасывает top-level const и ссылку, как шаблонный параметр.
- Используй `auto&`/`const auto&` когда нужна ссылка.
- `auto` улучшает читаемость для длинных типов (`iterators`), но не злоупотребляй там, где тип важен для понимания.

### `constexpr`
Выражение/функция, которое *может* быть вычислено на этапе компиляции.

```cpp
constexpr int square(int x) { return x * x; }

static_assert(square(5) == 25); // проверка на этапе компиляции

constexpr int N = square(4);
int arr[N]; // N — compile-time константа
```

```cpp
constexpr std::size_t factorial(std::size_t n) {
    std::size_t r = 1;
    for (std::size_t i = 2; i <= n; ++i) r *= i;
    return r;
}
```

- `constexpr` функция может быть вызвана и в runtime, и в compile-time (если аргументы compile-time).
- `const` — не обязательно compile-time.
- `consteval` (C++20) — только compile-time.

---

## 3. Structured bindings (C++17)

Распаковка структуры/пары/массива/tuple в именованные переменные.

```cpp
#include <map>
#include <string>
#include <tuple>

std::pair<int, int> p{1, 2};
auto [x, y] = p;

std::map<std::string, int> m{{"a",1},{"b",2}};
for (const auto& [key, value] : m) {
    // key, value
}

struct Point { int x; int y; };
Point pt{3,4};
auto [px, py] = pt;
```

Можно с `auto&`, `const auto&`.

---

## 4. `std::optional`, `std::variant`, `std::any`

### `std::optional<T>` (C++17)
Значение «T или ничего» без магических значений (`-1`, `nullptr`, пустая строка).

```cpp
#include <optional>
#include <string>

std::optional<int> parse_int(const std::string& s) {
    try {
        return std::stoi(s);
    } catch (...) {
        return std::nullopt;
    }
}

auto v = parse_int("42");
if (v) {
    std::cout << *v << '\n';
}
std::cout << v.value_or(0) << '\n';
```

### `std::variant<...>` (C++17)
Типобезопасный union: хранит ровно один из перечисленных типов.

```cpp
#include <variant>
#include <string>
#include <iostream>

using Value = std::variant<int, double, std::string>;

Value v = 42;
v = std::string("hello");

std::visit([](const auto& x) { std::cout << x << '\n'; }, v);

if (auto* p = std::get_if<std::string>(&v)) {
    std::cout << *p << '\n';
}
```

`std::get<int>(v)` бросит `std::bad_variant_access`, если активен не `int`.

### `std::any` (C++17)
Хранит значение любого типа (type-erased). Менее типобезопасен, требует `any_cast`.

```cpp
#include <any>

std::any a = 10;
a = std::string("hi");
std::cout << std::any_cast<std::string>(a) << '\n';
```

### Когда что
| Тип | Когда |
|---|---|
| `optional<T>` | значение может отсутствовать |
| `variant<A,B,...>` | один из известных типов |
| `any` | тип реально неизвестен заранее (редко, лучше избегать) |

---

## 5. Ranges (базово, C++20)

Ranges делают работу с алгоритмами компонуемой и менее шумной.

```cpp
#include <ranges>
#include <vector>
#include <iostream>
#include <algorithm>

int main() {
    std::vector<int> v = {1,2,3,4,5,6};

    auto even = v | std::views::filter([](int x){ return x % 2 == 0; })
                  | std::views::transform([](int x){ return x * 10; });

    for (int x : even) std::cout << x << ' '; // 20 40 60
}
```

- Views — ленивые, не владеют данными.
- Не хранить view на временный контейнер.
- В C++20 поддержка в стандартных библиотеках различается (clang/gcc/msvc развивались постепенно).

---

## 6. Многопоточность

Заголовки: `<thread>`, `<mutex>`, `<condition_variable>`, `<atomic>`, `<future>`.

### `std::thread`
```cpp
#include <thread>
#include <iostream>

void work(int id) {
    std::cout << "worker " << id << '\n';
}

int main() {
    std::thread t(work, 1);
    t.join(); // обязательно дождаться или detach (detach — редко хороший выбор)
}
```

Если `std::thread` уничтожается в joinable состоянии — `std::terminate`. Используй `std::jthread` (C++20) — сам join'ится.

### `std::mutex` + `std::lock_guard`
```cpp
#include <mutex>

std::mutex m;
int counter = 0;

void inc() {
    std::lock_guard<std::mutex> lock(m); // RAII: lock в ctor, unlock в dtor
    ++counter;
}
```

### `std::unique_lock`
Гибче, чем `lock_guard`: можно unlock/lock вручную, переносить, использовать с `condition_variable`.

```cpp
std::unique_lock<std::mutex> lock(m);
// ...
lock.unlock();
// ...
lock.lock();
```

### `std::scoped_lock` (C++17)
Лочит несколько мьютексов безопасно (без deadlock).
```cpp
std::scoped_lock lock(m1, m2); // атомарно захватывает оба
```

### `std::condition_variable`
Для ожидания условия между потоками.

```cpp
#include <condition_variable>
#include <mutex>
#include <queue>
#include <thread>

std::mutex m;
std::condition_variable cv;
std::queue<int> q;
bool done = false;

void producer() {
    for (int i = 1; i <= 3; ++i) {
        {
            std::lock_guard<std::mutex> lock(m);
            q.push(i);
        }
        cv.notify_one();
    }
    {
        std::lock_guard<std::mutex> lock(m);
        done = true;
    }
    cv.notify_all();
}

void consumer() {
    for (;;) {
        std::unique_lock<std::mutex> lock(m);
        cv.wait(lock, [] { return !q.empty() || done; }); // ждёт с предикатом
        while (!q.empty()) {
            int v = q.front(); q.pop();
            lock.unlock();
            std::cout << v << '\n';
            lock.lock();
        }
        if (done && q.empty()) break;
    }
}
```

**Важно:** всегда ждать с предикатом — защита от spurious wakeup.

### `std::atomic`
Атомарные операции без мьютекса (для простых типов/операций).

```cpp
#include <atomic>
#include <thread>

std::atomic<int> counter{0};

void inc() {
    for (int i = 0; i < 100000; ++i) counter.fetch_add(1, std::memory_order_relaxed);
}
```

- `atomic` подходит для счётчиков/флагов/простой синхронизации.
- Memory order (`relaxed`, `acquire/release`, `seq_cst`) — отдельная большая тема.
- По умолчанию `seq_cst` — самый безопасный и самый строгий.

```cpp
std::atomic<bool> ready{false};
int data = 0;

// поток 1
data = 42;
ready.store(true, std::memory_order_release);

// поток 2
if (ready.load(std::memory_order_acquire)) {
    // гарантированно видит data == 42
}
```

---

## 7. Data race и UB

### Data race
Data race — когда два потока обращаются к одной памяти одновременно, хотя бы один пишет, и нет синхронизации. Это **UB** в C++.

```cpp
int x = 0;
std::thread t1([&]{ ++x; }); // data race
std::thread t2([&]{ ++x; }); // data race
t1.join(); t2.join();
// x — неопределён
```

Исправление: `std::atomic<int>` или `mutex`.

### Race condition (логическая гонка)
Программа может быть без data race, но с логической ошибкой порядка (check-then-act).

```cpp
// плохо: между проверкой и использованием состояние изменилось
if (!q.empty()) {   // под мьютексом
    // другой поток мог очистить очередь здесь, если lock отпущен
}
```

### Deadlock
Два потока ждут друг друга.
```cpp
// поток 1: lock(m1), lock(m2)
// поток 2: lock(m2), lock(m1)  -> deadlock
```

Решения: единый порядок захвата, `std::scoped_lock`, избегать вложенных блокировок.

### Правила безопасной многопоточности
- Не делись изменяемым состоянием без синхронизации.
- Предпочитай неизменяемые данные.
- Используй RAII для lock'ов.
- Для `condition_variable` всегда используй предикат.
- Проверяй код ThreadSanitizer'ом (`-fsanitize=thread`).

---

## Частые ошибки

1. Забыть `join()`/`detach()` у `thread`.
2. Data race на обычной переменной.
3. `condition_variable::wait` без предиката.
4. Deadlock из-за разного порядка lock'ов.
5. Захват ссылки на локальную переменную в поток.
6. Использовать `volatile` как примитив синхронизации.

## Практика
- Напиши потокобезопасный счётчик (mutex и atomic).
- Реализуй producer-consumer очередь.
- Сломай код data race'ом и поймай TSan.

Дальше: [05 — Вопросы на собеседовании](./05-interview.md)
