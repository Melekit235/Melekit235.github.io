# C++ — подготовка к собеседованию

> C++ — мультипарадигменный язык общего назначения с акцентом на производительность и «абстракции нулевой стоимости». На собеседовании важно понимать не только синтаксис, но и модель объекта, владение ресурсами (RAII), семантику копирования/перемещения, шаблоны и поведение стандартной библиотеки.

## Что такое C++ и где используется

C++ начинался как «C with Classes» (Бьёрн Страуструп, 1980-е) и вырос в язык, где можно писать и низкоуровневый системный код, и высокоуровневые абстракции без (или с минимальным) runtime-оверходом.

### Ключевые идеи
- **Zero-overhead abstractions** — то, чем не пользуешься, не платишь; то, чем пользуешься, не написать руками существенно лучше.
- **RAII** — владение ресурсом привязано к времени жизни объекта.
- **Value semantics** — объекты можно передавать/копировать/перемещать как значения.
- **Статический полиморфизм** (шаблоны) и **динамический** (virtual).
- **Совместимость с C** (частичная) и прямой доступ к памяти.

### Где применяется
| Область | Примеры |
|---|---|
| Игровые движки | Unreal Engine, собственные AAA-движки |
| Высоконагруженные сервисы | поисковые движки, HFT, рекламные системы |
| Браузеры/рендеринг | Chromium, движки layout |
| СУБД | части PostgreSQL, MySQL, ClickHouse |
| Embedded/авто/робототехника | автосар, ROS2 компоненты |
| ML-инфраструктура | TensorFlow/PyTorch native kernels |
| Десктоп/графика | Qt-приложения, CAD, 3D |

## Стандарты C++ (кратко)

| Стандарт | Что важно знать на собеседовании |
|---|---|
| C++98/03 | Базовый язык: классы, шаблоны, STL, исключения. «Rule of 3». |
| C++11 | `auto`, range-for, лямбды, move-семантика, `unique_ptr/shared_ptr`, `nullptr`, `constexpr` (базовый), threading (`<thread>/<mutex>/<atomic>`), `enum class`, variadic templates. **Главный современный рубеж.** |
| C++14 | Обобщённые лямбды, `make_unique`, `constexpr` послабления, return type deduction. |
| C++17 | `std::optional/variant/any`, structured bindings, `if constexpr`, `string_view`, filesystem, parallel algorithms (частично), CTAD. |
| C++20 | Concepts, ranges, coroutines, modules (внедрение медленное), `span`, `jthread`, three-way comparison `<=>`, `format` (не везде). |
| C++23 | `std::expected`, `std::print`, deducing `this`, `if consteval`, улучшения ranges/constexpr, `std::move_only_function`. |

На практике большинство кодовых баз — C++17 или C++20. Всегда уточняй стандарт проекта.

## Карта разделов

1. [Базовый синтаксис и ООП](./chapters/01-basics-oop.md) — типы, ссылки/указатели, namespaces, перегрузка, классы, RAII-база, наследование, полиморфизм, virtual/vtable, абстрактные классы.
2. [RAII, память, умные указатели](./chapters/02-raii-memory-smart-pointers.md) — RAII глубже, Rule of 0/3/5, copy/move, `std::move/forward`, `unique/shared/weak_ptr`, циклы владения.
3. [STL и шаблоны](./chapters/03-stl-templates.md) — шаблоны функций/классов, специализация, контейнеры, итераторы/инвалидация, алгоритмы, лямбды, `string/string_view`.
4. [Современный C++ и многопоточность](./chapters/04-modern-cpp-concurrency.md) — исключения, `constexpr`, `auto`, structured bindings, `optional/variant/any`, ranges, `thread/mutex/condition_variable/atomic`, data race.
5. [Вопросы на собеседовании](./chapters/05-interview.md) — 40+ вопросов и ответов.

## Как учить

1. **Модель объекта и значения** — что такое объект, время жизни, копия vs ссылка.
2. **RAII и Rule of 0/3/5** — главный ответ на «как в C++ управлять ресурсами».
3. **Move-семантика** — чем отличается lvalue от rvalue, что делает `std::move`.
4. **STL** — контейнеры, сложность операций, инвалидация итераторов.
5. **Полиморфизм** — когда virtual, когда шаблон, когда `std::variant`.
6. **Многопоточность** — data race = UB; мьютексы/атомики/условные переменные.

## Чек-лист перед собеседованием

- [ ] Объясняю разницу ссылки и указателя.
- [ ] Знаю Rule of 0/3/5 и могу привести пример.
- [ ] Понимаю, что делает `std::move` (и чего НЕ делает).
- [ ] Знаю, когда нужен виртуальный деструктор.
- [ ] Могу объяснить инвалидацию итераторов `vector` и `map`.
- [ ] Понимаю разницу `unique_ptr` / `shared_ptr` / `weak_ptr`.
- [ ] Знаю, что такое data race и почему это UB.
- [ ] Могу написать потокобезопасную очередь (на уровне идеи/кода).
- [ ] Понимаю copy elision / RVO / NRVO.
- [ ] Знаю, чем `std::optional` лучше «магического значения».

## Быстрый пример «идиоматичного C++»

```cpp
#include <algorithm>
#include <iostream>
#include <memory>
#include <string>
#include <vector>

class User {
public:
    explicit User(std::string name) : name_(std::move(name)) {}

    const std::string& name() const noexcept { return name_; }

private:
    std::string name_; // владение строкой — автоматически (Rule of 0)
};

int main() {
    std::vector<std::unique_ptr<User>> users;
    users.push_back(std::make_unique<User>("Alice"));
    users.push_back(std::make_unique<User>("Bob"));

    for (const auto& u : users) {
        std::cout << u->name() << '\n';
    }
    // память освобождается автоматически при выходе из main
}
```

Что здесь важно: RAII (`vector`, `string`, `unique_ptr` сами освобождают ресурсы), `std::move` для передачи владения строкой, `const&` в range-for, отсутствие ручного `new/delete`.

## Сборка (быстрый старт)

```bash
g++ -std=c++20 -Wall -Wextra -Wpedantic -O2 -g main.cpp -o app
# или clang++
clang++ -std=c++20 -Wall -Wextra -Wpedantic -O2 -g -fsanitize=address,undefined main.cpp -o app
```

---

Дальше: [01 — Базовый синтаксис и ООП](./chapters/01-basics-oop.md)
