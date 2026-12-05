# 03 — STL и шаблоны

[← 02 — RAII, память, умные указатели](./02-raii-memory-smart-pointers.md) · [К индексу C++](../index.md) · [Далее: 04 — Современный C++ и многопоточность →](./04-modern-cpp-concurrency.md)

## Содержание
- Шаблоны функций и классов
- Специализация (базово)
- Контейнеры STL
- Итераторы и инвалидация
- Алгоритмы
- Лямбды
- `std::string` и `std::string_view`

---

## 1. Шаблоны функций и классов

Шаблоны — механизм обобщённого программирования: код пишется один раз для произвольного типа. Инстанцирование происходит на этапе компиляции.

### Шаблон функции
```cpp
#include <iostream>

template <typename T>
T max_value(T a, T b) {
    return (a > b) ? a : b;
}

int main() {
    std::cout << max_value(3, 7) << '\n';       // T = int
    std::cout << max_value(2.5, 1.2) << '\n';   // T = double
    std::cout << max_value<int>(3, 7) << '\n';  // явно
}
```

Требования к `T` неявные (должен поддерживать `>` и копирование/перемещение). В C++20 можно задать concepts.

### Шаблон класса
```cpp
template <typename T>
class Box {
public:
    explicit Box(T value) : value_(std::move(value)) {}
    const T& get() const { return value_; }
private:
    T value_;
};

Box<int> a(42);
Box<std::string> b("hi");
```

### Несколько параметров и значения по умолчанию
```cpp
template <typename K, typename V, typename Compare = std::less<K>>
class MyMap { /* ... */ };

template <typename T, std::size_t N>
struct Array {
    T data[N];
};
```

### Шаблонный код — в заголовках
Определения шаблонов обычно должны быть видны в точке инстанцирования, поэтому их кладут в `.h` (или `.hpp`).

---

## 2. Специализация (базово)

### Полная специализация
```cpp
template <typename T>
struct Printer {
    static void print(const T& v) { std::cout << v << '\n'; }
};

template <>
struct Printer<bool> {
    static void print(const bool& v) { std::cout << (v ? "true" : "false") << '\n'; }
};
```

### Частичная специализация (только для классов/структур)
```cpp
template <typename T>
struct IsPointer { static constexpr bool value = false; };

template <typename T>
struct IsPointer<T*> { static constexpr bool value = true; };
```

Функции частично не специализируют — вместо этого используют перегрузку.

### `if constexpr` (C++17) как альтернатива
```cpp
template <typename T>
void print(const T& v) {
    if constexpr (std::is_pointer_v<T>) {
        std::cout << *v << '\n';
    } else {
        std::cout << v << '\n';
    }
}
```

---

## 3. Контейнеры STL

### Обзор

| Контейнер | Структура | Доступ | Вставка/удаление | Память |
|---|---|---|---|---|
| `vector<T>` | динамический массив | O(1) по индексу | O(1) amort. в конец, O(n) в середину | непрерывная |
| `array<T,N>` | фиксированный массив | O(1) | нет | непрерывная |
| `deque<T>` | блочный массив | O(1) по индексу | O(1) в начало/конец | блоки |
| `list<T>` | двусвязный список | O(n) | O(1) по итератору | узлы |
| `forward_list<T>` | односвязный | O(n) | O(1) после итератора | узлы |
| `map<K,V>` | красно-чёрное дерево | O(log n) | O(log n) | узлы |
| `set<T>` | красно-чёрное дерево | O(log n) | O(log n) | узлы |
| `unordered_map<K,V>` | хеш-таблица | O(1) avg | O(1) avg | buckets |
| `unordered_set<T>` | хеш-таблица | O(1) avg | O(1) avg | buckets |

### `std::vector`
```cpp
#include <vector>

std::vector<int> v = {1, 2, 3};
v.push_back(4);
v.emplace_back(5);     // конструирует на месте
v.reserve(100);        // зарезервировать память (без создания элементов)
v.size();              // 5
v.capacity();          // >= 100
v[0];                  // без проверки
v.at(0);               // с проверкой (бросает std::out_of_range)
```

Когда выбирать: по умолчанию. Лучший кэш-локалити, быстрый обход.

### `std::map` / `std::unordered_map`
```cpp
#include <map>
#include <unordered_map>
#include <string>

std::map<std::string, int> ages;
ages["alice"] = 30;
ages.insert({"bob", 25});

if (auto it = ages.find("alice"); it != ages.end()) {
    std::cout << it->second << '\n';
}

std::unordered_map<std::string, int> um; // нужен hash для ключа
```

- `map`: упорядочен, O(log n), нужен `operator<`.
- `unordered_map`: не упорядочен, O(1) avg, нужен hash + `==`.

### `std::set`
Уникальные отсортированные элементы. `unordered_set` — хеш-версия.

### Выбор контейнера (быстро)
- Нужен динамический массив / стек — `vector`.
- Нужен быстрый поиск по ключу, порядок не важен — `unordered_map`.
- Нужен упорядоченный обход по ключу / диапазоны — `map`.
- Частые вставки/удаления в середину с сохранением итераторов — `list` (редко).
- Очередь с двух концов — `deque`.

---

## 4. Итераторы и инвалидация

Итератор — объект, обобщающий указатель на элемент контейнера.

```cpp
std::vector<int> v = {10, 20, 30};
for (auto it = v.begin(); it != v.end(); ++it) {
    std::cout << *it << '\n';
}

for (const auto& x : v) { // range-for
    std::cout << x << '\n';
}
```

### Категории (упрощённо)
- Input/Output
- Forward
- Bidirectional (`list`, `map/set`)
- Random access (`vector`, `deque`, `array`)
- Contiguous (C++20, `vector`)

### Инвалидация итераторов

| Контейнер | Когда инвалидируются |
|---|---|
| `vector` | при реаллокации — все; при вставке/удалении в середине — с точки изменения и дальше |
| `deque` | при вставке в середину — все; в концы — итераторы могут инвалидироваться (ссылки нет) |
| `list` | только на удалённый элемент |
| `map/set` | только на удалённый элемент |
| `unordered_map` | при rehash — все; иначе только удалённые |

```cpp
std::vector<int> v = {1,2,3,4,5};
for (auto it = v.begin(); it != v.end(); ) {
    if (*it % 2 == 0) it = v.erase(it); // erase возвращает следующий валидный
    else ++it;
}
```

**Ловушка:**
```cpp
for (auto it = v.begin(); it != v.end(); ++it) {
    if (*it == 2) v.push_back(99); // может реаллоцировать vector -> it инвалидирован -> UB
}
```

---

## 5. Алгоритмы

`<algorithm>` работает с диапазонами итераторов.

```cpp
#include <algorithm>
#include <vector>
#include <numeric>

std::vector<int> v = {5, 1, 4, 2, 3};

std::sort(v.begin(), v.end());                       // 1 2 3 4 5
auto it = std::find(v.begin(), v.end(), 3);          // итератор на 3
bool has = std::binary_search(v.begin(), v.end(), 4); // true (на отсортированном)

int sum = std::accumulate(v.begin(), v.end(), 0);

std::vector<int> out;
std::copy_if(v.begin(), v.end(), std::back_inserter(out),
             [](int x) { return x % 2 == 0; });
```

### Полезные алгоритмы
| Алгоритм | Что делает |
|---|---|
| `sort` / `stable_sort` | сортировка |
| `find` / `find_if` | поиск |
| `count` / `count_if` | подсчёт |
| `transform` | преобразование |
| `accumulate` | свёртка (из `<numeric>`) |
| `all_of/any_of/none_of` | предикаты |
| `lower_bound/upper_bound` | бинарный поиск границ |
| `erase-remove idiom` | удаление по условию |

```cpp
v.erase(std::remove_if(v.begin(), v.end(), [](int x){ return x < 0; }), v.end());
```

В C++20 есть `std::erase_if(v, pred)` для контейнеров — проще.

---

## 6. Лямбды

Лямбда — анонимный функциональный объект.

```cpp
auto add = [](int a, int b) { return a + b; };
std::cout << add(2, 3);
```

### Синтаксис захвата
```cpp
int x = 10, y = 20;
auto f1 = [x]() { return x; };        // копия x
auto f2 = [&x]() { x++; };             // ссылка на x
auto f3 = [=]() { return x + y; };     // всё по значению
auto f4 = [&]() { x++; y++; };         // всё по ссылке
auto f5 = [=, &y]() { return x + y; }; // смешано
auto f6 = [x = std::move(ptr)]() { };  // init-capture (C++14)
```

### `mutable`
По умолчанию `operator()` у лямбды с захватом по значению — `const`. `mutable` снимает это.

```cpp
int x = 0;
auto f = [x]() mutable { x++; return x; };
f(); // 1
f(); // 2 (своя копия x внутри лямбды)
```

### Лямбда и generic (C++14)
```cpp
auto print = [](const auto& v) { std::cout << v << '\n'; };
print(42);
print(std::string("hi"));
```

**Ловушка:** захват по ссылке опасен, если лямбда переживает объект.
```cpp
std::function<void()> g;
{
    int x = 42;
    g = [&x]() { std::cout << x; };
}
g(); // UB: x уже уничтожен
```

---

## 7. `std::string` и `std::string_view`

### `std::string`
Владеющий динамический контейнер символов.

```cpp
#include <string>

std::string s = "hello";
s += " world";
s.size();
s.substr(0, 5);
s.c_str(); // null-terminated C-строка
```

- Владеет памятью.
- Может переаллокацироваться (инвалидация указателей/ссылок/итераторов).
- Small String Optimization (SSO) — часто короткие строки хранятся без heap.

### `std::string_view` (C++17)
Невладеющее представление строки: указатель + размер.

```cpp
#include <string_view>

void print(std::string_view sv) { // принимает string, char*, string_view без копии
    std::cout << sv << '\n';
}

std::string s = "hello";
print(s);
print("literal");
print(std::string_view(s.data(), 2)); // "he"
```

### Когда что использовать
| Нужда | Тип |
|---|---|
| Хранить/владеть строкой | `std::string` |
| Читать строку без владения | `std::string_view` |
| C API | `const char*` / `s.c_str()` |

### Ловушки `string_view`
- Не владеет данными — источник должен жить дольше.
- Не гарантирует `'\0'`.
- Подстрока string_view не копирует, но dangling возможен.

```cpp
std::string_view bad() {
    std::string s = "temp";
    return s; // dangling! s уничтожится
}
```

---

## Частые ошибки

1. Инвалидация итераторов `vector` после `push_back`.
2. `unordered_map` для ключа без hash.
3. Захват локальной переменной по ссылке в лямбду, которая выживает.
4. Возврат/хранение `string_view` на временную строку.
5. Думать, что `map::operator[]` только читает (он создаёт элемент).

```cpp
std::map<std::string,int> m;
int x = m["missing"]; // создал запись {"missing", 0}
```

Для чтения без создания используй `find` или `contains` (C++20).

## Практика
- Посчитай частоту слов через `unordered_map`.
- Удали нечётные числа из `vector` безопасно.
- Напиши шаблонную функцию `clamp_value`.

Дальше: [04 — Современный C++ и многопоточность](./04-modern-cpp-concurrency.md)
