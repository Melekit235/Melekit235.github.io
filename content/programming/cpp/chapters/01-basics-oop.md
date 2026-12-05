# 01 — Базовый синтаксис и ООП

[← К индексу C++](../index.md) · [Далее: 02 — RAII, память, умные указатели →](./02-raii-memory-smart-pointers.md)

## Содержание
- Типы, ссылки и указатели
- Пространства имён
- Перегрузка функций
- Классы: поля, методы, доступ
- Конструкторы и деструкторы
- Инкапсуляция, наследование, полиморфизм
- `virtual`, `override`, `final`
- Как работает vtable (идея)
- Абстрактные классы

---

## 1. Типы, ссылки и указатели

### Базовые типы
C++ наследует базовые типы C (`int`, `double`, `bool` и т.д.). Важные отличия:
- `bool` — полноценный тип (`true/false`).
- `nullptr` (C++11) — типизированный нулевой указатель, предпочтительнее `NULL/0`.
- Размеры примитивов по-прежнему платформенно-зависимы.

```cpp
#include <cstdint>
#include <cstddef>

bool ok = true;
int32_t fixed = 42;
size_t count = 0;
```

### Ссылки (`T&`)
Ссылка — псевдоним существующего объекта. Не может быть «пустой», не может быть перепривязана.

```cpp
int x = 10;
int& r = x;   // r — другое имя для x
r = 20;       // x == 20

void inc(int& v) { v++; } // меняет оригинал
```

### `const` ссылки
```cpp
void print(const std::string& s); // не копируем, не меняем
print("hello"); // OK: временный объект привязывается к const&
```

`const T&` может привязываться к временному (rvalue) — это продлевает жизнь временного до конца жизни ссылки.

### Ссылки vs указатели

| Свойство | Ссылка `T&` | Указатель `T*` |
|---|---|---|
| Может быть null | нет | да |
| Можно перепривязать | нет | да |
| Синтаксис доступа | как у объекта | `*p`, `p->` |
| Арифметика | нет | да |
| Может указывать «ни на что» валидно | нет | `nullptr` |

**Правило:** используй ссылку, когда объект обязателен. Указатель — когда «может не быть» или нужна переназначаемость/арифметика. Для владения — умные указатели.

### rvalue-ссылки (`T&&`) — кратко
Появились в C++11 для move-семантики. Подробно в [главе 02](./02-raii-memory-smart-pointers.md).

```cpp
void take(std::string&& s); // принимает временный объект / объект, который можно "забрать"
```

---

## 2. Пространства имён

Namespaces предотвращают коллизии имён.

```cpp
namespace math {
    int add(int a, int b) { return a + b; }
}

int x = math::add(1, 2);
```

```cpp
using std::string;   // точечный using — обычно OK в .cpp
using namespace std; // тащит всё — плохо в заголовках, спорно в .cpp
```

**Правила:**
- Не пиши `using namespace std;` в заголовках.
- В `.cpp` допустимо локально, но лучше точечно.
- Анонимный namespace (`namespace { ... }`) даёт internal linkage (аналог `static` для функций/переменных в C).

```cpp
namespace {
    int helper() { return 42; } // видна только в этом .cpp
}
```

---

## 3. Перегрузка функций

Функции могут иметь одно имя, но разные параметры (типы/количество/квалификаторы).

```cpp
#include <iostream>
#include <string>

void print(int x)              { std::cout << "int: " << x << '\n'; }
void print(double x)           { std::cout << "double: " << x << '\n'; }
void print(const std::string& x) { std::cout << "str: " << x << '\n'; }
```

Выбор перегрузки происходит **на этапе компиляции** (overload resolution).

### Подводные камни
```cpp
void f(long);
void f(double);

f(42);   // int -> long или int -> double? long (integral promotion/conversion предпочтительнее здесь)
f(3.14f); // float -> double
```

- Неоднозначность — ошибка компиляции.
- Значения по умолчанию могут конфликтовать с перегрузками.
- C не поддерживает перегрузку.

### Перегрузка операторов (кратко)
```cpp
struct Vec2 {
    int x{}, y{};
    Vec2 operator+(const Vec2& other) const { return {x + other.x, y + other.y}; }
};
```

Перегружай операторы только когда смысл очевиден.

---

## 4. Классы: поля, методы, доступ

```cpp
#include <string>
#include <iostream>

class User {
public:                          // интерфейс
    explicit User(std::string name) : name_(std::move(name)) {}

    const std::string& name() const { return name_; } // const-метод
    void rename(std::string name) { name_ = std::move(name); }

private:                         // реализация/данные
    std::string name_;
};

int main() {
    User u("Alice");
    std::cout << u.name() << '\n';
    u.rename("Bob");
}
```

### Уровни доступа
| Спецификатор | Кто имеет доступ |
|---|---|
| `public` | все |
| `protected` | класс и наследники |
| `private` | только сам класс (и друзья) |

`class` по умолчанию `private`, `struct` — `public` (единственное семантическое отличие в C++).

### `this`
В нестатическом методе `this` — указатель на текущий объект.

```cpp
User& rename(std::string name) {
    this->name_ = std::move(name);
    return *this; // позволяет chaining
}
```

### `const`-методы
Обещают не менять состояние объекта (кроме `mutable` полей). Могут вызываться на `const`-объекте.

```cpp
const std::string& name() const; // можно вызвать у const User&
```

---

## 5. Конструкторы и деструкторы

### Конструктор
Специальный метод для инициализации объекта. Имя совпадает с именем класса.

```cpp
class Buffer {
public:
    Buffer() : data_(nullptr), size_(0) {}                 // default
    explicit Buffer(std::size_t n) : data_(new int[n]), size_(n) {} // параметризованный

    // список инициализации важен: инициализирует напрямую
private:
    int* data_;
    std::size_t size_;
};
```

### Список инициализации
- Инициализирует члены **до** тела конструктора.
- Обязателен для `const` членов, ссылок, членов без default-конструктора, базовых классов.
- Порядок инициализации — порядок объявления полей в классе, а не порядок в списке.

### `explicit`
Запрещает неявные преобразования.
```cpp
struct A { A(int) {} };
struct B { explicit B(int) {} };

void f(A);
void g(B);

f(42);    // OK, неявное преобразование int -> A
// g(42); // ошибка
g(B{42}); // OK
```

Ставь `explicit` на конструкторах с одним параметром по умолчанию.

### Деструктор
Вызывается при уничтожении объекта. Освобождает ресурсы.

```cpp
class File {
public:
    explicit File(const char* path) : f_(std::fopen(path, "r")) {}
    ~File() {
        if (f_) std::fclose(f_); // освобождение
    }
private:
    std::FILE* f_;
};
```

Деструкторы вызываются:
- при выходе из области видимости (stack);
- при `delete` (heap);
- при уничтожении содержащего объекта;
- при раскрутке стека (stack unwinding) при исключении.

**Правило:** деструктор не должен бросать исключения.

### Делегирующие и defaulted конструкторы (C++11)
```cpp
struct X {
    X() : X(0) {}          // делегирующий
    explicit X(int v) : v_(v) {}
    X(const X&) = default; // попросить компилятор сгенерировать
    X& operator=(const X&) = default;
    int v_;
};
```

---

## 6. Инкапсуляция, наследование, полиморфизм

### Инкапсуляция
Скрываем данные, даём контролируемый интерфейс. Инварианты класса защищены.

```cpp
class BankAccount {
public:
    explicit BankAccount(int cents) : cents_(cents) {}
    void deposit(int cents) { if (cents > 0) cents_ += cents; }
    int balance() const { return cents_; }
private:
    int cents_; // нельзя установить отрицательное напрямую
};
```

### Наследование
```cpp
class Animal {
public:
    explicit Animal(std::string name) : name_(std::move(name)) {}
    virtual ~Animal() = default;
    virtual void speak() const = 0;

protected:
    std::string name_;
};

class Dog : public Animal {
public:
    explicit Dog(std::string name) : Animal(std::move(name)) {}
    void speak() const override { std::cout << name_ << ": woof\n"; }
};
```

Типы наследования: `public` («is-a»), `protected`, `private`. Почти всегда используют `public`.

### Полиморфизм
**Динамический:** через виртуальные функции — выбор реализации во время выполнения.
```cpp
void make_sound(const Animal& a) {
    a.speak(); // вызовет Dog::speak, если a — Dog
}
```

**Статический:** шаблоны/перегрузка — выбор на этапе компиляции.

---

## 7. `virtual`, `override`, `final`

### `virtual`
Позволяет вызывать метод производного класса через указатель/ссылку на базовый.

```cpp
class Base {
public:
    virtual void f() { std::cout << "base\n"; }
    virtual ~Base() = default; // ОБЯЗАТЕЛЬНО для полиморфного базового класса
};

class Derived : public Base {
public:
    void f() override { std::cout << "derived\n"; } // override ловит опечатки
};
```

### `override` (C++11)
Проверяет, что метод действительно переопределяет виртуальный метод базового класса. Без `override` опечатка в сигнатуре создаст новый метод — тихий баг.

```cpp
struct Base { virtual void foo(int); virtual ~Base() = default; };
struct Bad : Base {
    void foo(double);        // НЕ override, перегрузка/скрытие — баг!
};
struct Good : Base {
    void foo(int) override;  // OK
    // void foo(double) override; // ошибка компиляции — и это хорошо
};
```

### `final`
Запрещает дальнейшее переопределение/наследование.

```cpp
struct A final {};           // нельзя наследовать
struct B {
    virtual void f() final;  // нельзя переопределить
};
```

### Виртуальный деструктор
Если объект удаляется через указатель на базовый класс — деструктор базового **обязан** быть виртуальным. Иначе UB (и на практике не вызывается деструктор наследника).

```cpp
Base* p = new Derived();
delete p; // UB, если ~Base() не virtual
```

---

## 8. Как работает vtable (идея)

Динамический полиморфизм обычно реализуется через таблицу виртуальных функций (vtable).

**Идея:**
- У класса с виртуальными методами есть таблица указателей на функции (vtable).
- У каждого объекта такого класса есть скрытый указатель (`vptr`) на vtable своего реального типа.
- Виртуальный вызов: читаем `vptr` → берём нужный слот → вызываем функцию.

```
Base object: [ vptr | ...data... ]
                |
                v
Base vtable: [ &Base::~Base | &Base::f | ... ]

Derived object: [ vptr | ...data... | ...derived data... ]
                   |
                   v
Derived vtable: [ &Derived::~Derived | &Derived::f | ... ]
```

### Что важно на собеседовании
- Цена виртуального вызова: косвенная адресация + обычно нельзя inline (если тип не известен компилятору).
- Каждый полиморфный объект несёт как минимум один указатель (`vptr`).
- `virtual` нужен только когда реально требуется полиморфизм через базовый тип.
- Конструктор/деструктор во время выполнения работают с vtable текущего уровня (не вызывай виртуальные функции, ожидая поведение наследника).

---

## 9. Абстрактные классы

Абстрактный класс — класс с хотя бы одной pure virtual функцией. Нельзя создать экземпляр.

```cpp
class Shape {
public:
    virtual ~Shape() = default;
    virtual double area() const = 0; // pure virtual
    virtual void draw() const = 0;
};

class Circle : public Shape {
public:
    explicit Circle(double r) : r_(r) {}
    double area() const override { return 3.141592653589793 * r_ * r_; }
    void draw() const override { /* ... */ }
private:
    double r_;
};
```

### Интерфейс в стиле C++
Часто делают класс без данных, только с pure virtual методами и виртуальным деструктором.

```cpp
struct ILogger {
    virtual ~ILogger() = default;
    virtual void log(std::string_view msg) = 0;
};
```

### Чисто виртуальный деструктор
Можно, но ему всё равно нужно определение:
```cpp
struct Base {
    virtual ~Base() = 0;
};
inline Base::~Base() = default;
```

---

## Частые ошибки

1. Забыть виртуальный деструктор в полиморфном базовом классе.
2. Забыть `override` и случайно не переопределить метод.
3. Срезка объекта (object slicing) при передаче по значению базового типа.
4. Не использовать список инициализации (лишние присваивания).
5. Делать `using namespace std;` в заголовке.
6. Давать не-`explicit` конструктор на 1 аргумент.

```cpp
void bad(Animal a);     // slicing: копируется только часть Animal
void good(const Animal& a); // полиморфизм работает
```

## Практика
- Спроектируй иерархию `Shape` с `area()` и виртуальным деструктором.
- Покажи пример object slicing и исправь его.
- Объясни, почему `override` предотвращает баг.

Дальше: [02 — RAII, память, умные указатели](./02-raii-memory-smart-pointers.md)
