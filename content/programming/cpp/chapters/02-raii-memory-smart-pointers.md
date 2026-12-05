# 02 — RAII, память, умные указатели

[← 01 — Базовый синтаксис и ООП](./01-basics-oop.md) · [К индексу C++](../index.md) · [Далее: 03 — STL и шаблоны →](./03-stl-templates.md)

## Содержание
- RAII
- Rule of 0 / 3 / 5
- Копирование и перемещение
- `std::move` и `std::forward`
- `unique_ptr`, `shared_ptr`, `weak_ptr`
- `new/delete` vs умные указатели
- Циклы владения `shared_ptr`

---

## 1. RAII (Resource Acquisition Is Initialization)

**RAII** — идиома, при которой ресурс захватывается в конструкторе объекта и освобождается в деструкторе. Время жизни ресурса = время жизни объекта.

Ресурс — это не только память: файл, мьютекс, сокет, дескриптор, транзакция, временный флаг.

```cpp
#include <cstdio>
#include <stdexcept>

class File {
public:
    explicit File(const char* path, const char* mode)
        : f_(std::fopen(path, mode)) {
        if (!f_) throw std::runtime_error("cannot open file");
    }

    ~File() {
        if (f_) std::fclose(f_); // освободится всегда
    }

    File(const File&) = delete;            // запрет копирования
    File& operator=(const File&) = delete;

    std::FILE* get() const { return f_; }

private:
    std::FILE* f_;
};

void process() {
    File f("data.txt", "r");
    // ... работаем ...
    if (/* ошибка */ false) return; // fclose вызовется автоматически
    // если бросится исключение — тоже вызовется
}
```

### Почему RAII лучше ручного `free/close`
- Исключение-безопасность: ресурсы освобождаются при stack unwinding.
- Ранний `return` не ведёт к утечке.
- Код проще: владение локализовано.

### Стандартные RAII-обёртки
| Ресурс | RAII-тип |
|---|---|
| Динамическая память | `std::unique_ptr`, `std::shared_ptr`, `std::vector`, `std::string` |
| Мьютекс | `std::lock_guard`, `std::unique_lock`, `std::scoped_lock` |
| Файл (C++) | `std::fstream` |
| Поток | `std::jthread` (C++20) / join в деструкторе вручную |

---

## 2. Rule of 0 / 3 / 5

### Rule of 0
Если класс **не владеет** ресурсом напрямую, не объявляй деструктор, копирующие/перемещающие операции вручную. Используй члены, которые уже умеют владеть (`string`, `vector`, `unique_ptr`).

```cpp
struct Order {
    std::string id;
    std::vector<int> items;
    // Rule of 0: всё по умолчанию работает правильно
};
```

Это лучший вариант по умолчанию.

### Rule of 3 (до C++11)
Если нужен один из: деструктор, копирующий конструктор, копирующий оператор присваивания — скорее всего нужны все три.

Причина: класс, вероятно, владеет сырьём.

### Rule of 5 (C++11+)
Добавляются ещё две операции:
- перемещающий конструктор
- перемещающий оператор присваивания

Если класс владеет ресурсом вручную, нужно определить/задуматься о всех пяти.

```cpp
class Buffer {
public:
    explicit Buffer(std::size_t n)
        : size_(n), data_(n ? new int[n] : nullptr) {}

    ~Buffer() { delete[] data_; } // 1. destructor

    Buffer(const Buffer& other)                // 2. copy ctor
        : size_(other.size_), data_(other.size_ ? new int[other.size_] : nullptr) {
        std::copy(other.data_, other.data_ + size_, data_);
    }

    Buffer& operator=(const Buffer& other) {  // 3. copy assign
        if (this == &other) return *this;
        Buffer tmp(other);       // copy-and-swap
        swap(tmp);
        return *this;
    }

    Buffer(Buffer&& other) noexcept            // 4. move ctor
        : size_(other.size_), data_(other.data_) {
        other.size_ = 0;
        other.data_ = nullptr;
    }

    Buffer& operator=(Buffer&& other) noexcept { // 5. move assign
        if (this == &other) return *this;
        delete[] data_;
        size_ = other.size_;
        data_ = other.data_;
        other.size_ = 0;
        other.data_ = nullptr;
        return *this;
    }

    void swap(Buffer& other) noexcept {
        std::swap(size_, other.size_);
        std::swap(data_, other.data_);
    }

    std::size_t size() const { return size_; }

private:
    std::size_t size_{};
    int* data_{};
};
```

### Важная оговорка
Если объявлен пользовательский деструктор/копирующая операция, компилятор может не генерировать move-операции так, как ожидаешь (или подавить их). Будь явным.

На практике: **предпочитай Rule of 0**.

---

## 3. Копирование и перемещение

### Lvalue / rvalue (упрощённо)
- **lvalue** — имеет имя/адрес, можно взять `&`: переменная `x`.
- **rvalue** — временный объект: `x + y`, `std::string("hi")`, результат функции, возвращающей по значению.

```cpp
int x = 10;      // x — lvalue
int y = x + 1;   // x+1 — rvalue
```

### Копирующая семантика
Создаёт независимую копию ресурса (deep copy, если владеем ресурсом).

```cpp
std::string a = "hello";
std::string b = a;   // копия; a и b независимы
```

### Перемещающая семантика
«Забирает» внутренний ресурс у временного/ненужного объекта, оставляя источник в валидном, но неопределённом (unspecified) состоянии.

```cpp
std::string a = "hello";
std::string b = std::move(a); // перемещение
// a — валиден, но значение не гарантировано (часто пустая строка, но НЕ обещано)
```

После move:
- объект можно разрушить;
- ему можно присвоить новое значение;
- полагаться на старое содержимое нельзя (кроме типов с явной гарантией).

### Copy elision / RVO / NRVO
Компилятор может устранить копирование/перемещение.
```cpp
std::string make() {
    std::string s = "hello";
    return s; // NRVO (Named RVO) — может убрать копию/move
}
std::string x = make(); // RVO/гарантированное elision в определённых случаях
```

Начиная с C++17, в некоторых случаях elision гарантирована (prvalue). Не пиши `return std::move(local);` — это ломает NRVO.

---

## 4. `std::move` и `std::forward`

### `std::move`
**Не двигает ничего.** Это просто приведение к rvalue-ссылке (`static_cast<T&&>`), чтобы был выбран move-конструктор/оператор.

```cpp
#include <utility>
#include <string>

std::string a = "data";
std::string b = std::move(a); // вызывает move ctor string
```

Используй, когда объект больше не нужен и его ресурс можно забрать.

```cpp
std::vector<std::string> v;
std::string name = "Alice";
v.push_back(std::move(name)); // name больше не используем
```

### `std::forward`
Используется в шаблонах для **perfect forwarding** — передать аргумент дальше, сохранив его категорию значения (lvalue остаётся lvalue, rvalue остаётся rvalue).

```cpp
#include <utility>
#include <memory>

template <typename T, typename... Args>
std::unique_ptr<T> my_make(Args&&... args) {
    return std::unique_ptr<T>(new T(std::forward<Args>(args)...));
}
```

`Args&&` в шаблоне — forwarding reference (universal reference). `std::forward` нужен именно тут.

### Когда что использовать
| Ситуация | Что использовать |
|---|---|
| Хочу переместить конкретный объект | `std::move(x)` |
| Шаблон пробрасывает аргументы дальше | `std::forward<T>(x)` |
| Возврат локальной переменной | просто `return x;` |

---

## 5. Умные указатели

Заголовок: `<memory>`.

### `std::unique_ptr`
Единственный владелец объекта. Некопируемый, но перемещаемый.

```cpp
#include <memory>
#include <iostream>

struct Widget {
    Widget() { std::cout << "ctor\n"; }
    ~Widget() { std::cout << "dtor\n"; }
    void hello() { std::cout << "hi\n"; }
};

int main() {
    auto p = std::make_unique<Widget>(); // C++14
    p->hello();

    std::unique_ptr<Widget> q = std::move(p); // владение передано
    // p теперь nullptr
    if (!p) std::cout << "p is empty\n";
} // q уничтожается -> Widget удаляется
```

Особенности:
- нулевой overhead по сравнению с сырым указателем (обычно);
- кастомный deleter поддерживается;
- идеально для эксклюзивного владения.

```cpp
auto fp = std::unique_ptr<FILE, decltype(&std::fclose)>(std::fopen("a.txt","r"), &std::fclose);
```

### `std::shared_ptr`
Совместное владение через счётчик ссылок (reference count).

```cpp
#include <memory>

auto a = std::make_shared<int>(42);
auto b = a; // счётчик = 2
std::cout << a.use_count() << '\n'; // 2
b.reset();  // счётчик = 1
```

Особенности:
- объект уничтожается, когда последний `shared_ptr` уничтожен/сброшен;
- счётчик потокобезопасен атомарно, но сам объект — нет;
- overhead: control block + атомарные инкременты/декременты.

### `std::weak_ptr`
Наблюдатель за объектом, которым владеет `shared_ptr`. Не увеличивает strong-счётчик.

```cpp
std::shared_ptr<int> sp = std::make_shared<int>(10);
std::weak_ptr<int> wp = sp;

if (auto locked = wp.lock()) { // создаёт shared_ptr, если объект жив
    std::cout << *locked << '\n';
}

sp.reset();
if (wp.expired()) {
    std::cout << "object is gone\n";
}
```

Используется для:
- кэшей;
- разрыва циклов `shared_ptr`;
- наблюдателей, которые не должны продлевать жизнь объекта.

---

## 6. `new/delete` vs умные указатели

```cpp
Widget* p = new Widget();  // ручное владение
// ... если тут исключение — утечка
delete p;
```

Проблемы `new/delete`:
- легко забыть `delete`;
- double delete;
- delete вместо `delete[]`;
- неясное владение.

### Предпочитай
```cpp
auto p = std::make_unique<Widget>();   // владение очевидно
auto s = std::make_shared<Widget>();
```

### Почему `make_unique` / `make_shared`
- Короче и безопаснее.
- `make_shared` обычно делает одно выделение на объект + control block.
- `make_unique` защищает от проблем с порядком вычисления аргументов (актуально до C++17 в некоторых выражениях).

`new` напрямую нужен редко: кастомные deleter'ы, placement new, low-level аллокаторы, interop.

### `new[]` / `delete[]`
```cpp
int* a = new int[10];
delete[] a; // не delete!
```

Но лучше:
```cpp
std::vector<int> a(10);
auto b = std::make_unique<int[]>(10);
```

---

## 7. Циклы владения `shared_ptr`

Проблема: два объекта держат друг друга через `shared_ptr` → счётчик никогда не станет 0 → утечка.

```cpp
#include <memory>
#include <iostream>

struct B;
struct A {
    std::shared_ptr<B> b;
    ~A() { std::cout << "~A\n"; }
};
struct B {
    std::shared_ptr<A> a; // цикл!
    ~B() { std::cout << "~B\n"; }
};

int main() {
    auto a = std::make_shared<A>();
    auto b = std::make_shared<B>();
    a->b = b;
    b->a = a;
    // при выходе деструкторы НЕ вызовутся — утечка
}
```

### Решение: `weak_ptr`
```cpp
struct B2;
struct A2 {
    std::shared_ptr<B2> b;
    ~A2() { std::cout << "~A2\n"; }
};
struct B2 {
    std::weak_ptr<A2> a; // разрываем цикл
    ~B2() { std::cout << "~B2\n"; }
};
```

### Как отвечать на собеседовании
- `shared_ptr` — для общего владения.
- Цикл `shared_ptr` ↔ `shared_ptr` = утечка.
- Одну сторону делать `weak_ptr` (обычно «обратную» ссылку: child -> parent).
- Если владение иерархическое и однозначное — лучше `unique_ptr`.

---

## Частые ошибки

1. Думать, что `std::move` перемещает сам — он только кастит.
2. Использовать объект после move как будто он сохранил значение.
3. Писать `return std::move(localVar);` и ломать RVO.
4. Использовать `shared_ptr` везде «на всякий случай».
5. Создавать циклы `shared_ptr`.
6. Брать сырой указатель из `unique_ptr` и освобождать вручную.

## Практика
- Перепиши класс с сырым `new/delete` по Rule of 0.
- Реализуй `Buffer` по Rule of 5 и проверь move-конструктор.
- Смоделируй цикл `shared_ptr` и исправь `weak_ptr`.

Дальше: [03 — STL и шаблоны](./03-stl-templates.md)
