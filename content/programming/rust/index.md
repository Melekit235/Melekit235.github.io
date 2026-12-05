# Rust

Rust — системный язык программирования, ориентированный на безопасность памяти, предсказуемую производительность и конкурентность без data races. Главная особенность: строгие гарантии на этапе компиляции вместо сборщика мусора.

## Зачем Rust

| Проблема | Как Rust решает |
|---|---|
| Утечки/двойное освобождение памяти в C/C++ | Ownership + borrow checker: один владелец, освобождение при выходе из области видимости. |
| Data races в многопоточности | Правила владения/заимствования + маркеры `Send`/`Sync` проверяются компилятором. |
| Нулевые указатели | Нет `null`; используется `Option<T>`. |
| Необработанные ошибки | `Result<T, E>` + `?` заставляют явно принимать решение. |
| Стоимость абстракций | Zero-cost abstractions: generics/iterators оптимизируются до уровня ручного кода. |

**Где используется:** CLI, системные утилиты, сетевые сервисы, WebAssembly, embedded, браузерные/крипто/инфраструктурные компоненты, высоконагруженные backend-части.

## Безопасность памяти без GC

- **Ownership** — у значения есть один владелец; когда владелец выходит из scope, значение освобождается (`drop`).
- **Borrowing** — можно временно дать ссылку: много `&T` или одна `&mut T`.
- **Lifetimes** — компилятор доказывает, что ссылки не живут дольше данных.
- **Нет GC-пауз** — освобождение детерминировано (RAII).

```rust
fn main() {
    let s = String::from("hello");
    let len = calculate_length(&s); // borrow, владение не передаём
    println!("{} {}", s, len);      // s всё ещё валиден
}

fn calculate_length(s: &String) -> usize {
    s.len()
}
```

## Что спрашивают на собеседовании

- Ownership/move/copy/clone.
- Borrowing rules и типовые ошибки borrow checker.
- Lifetimes и элизия.
- `String` vs `&str`, `Vec<T>` vs slice.
- `Option`/`Result`, `?`, обработка ошибок.
- Traits, generics, `dyn Trait`, статическая/динамическая диспетчеризация.
- Smart pointers (`Box`, `Rc`, `Arc`, `RefCell`, `Mutex`).
- `Send`/`Sync`, потоки, каналы, основы async.
- `unsafe`: когда оправдан.
- Cargo, тесты, clippy, fmt, модули/crates.

## Карта разделов

- [1. Основы языка](./chapters/01-basics.md) — переменные, типы, функции, управление потоком, ownership, строки, коллекции, struct/enum.
- [2. Ownership, borrowing, lifetimes](./chapters/02-ownership-borrowing-lifetimes.md) — правила заимствования, ссылки, времена жизни, срезы, типовые ошибки компилятора.
- [3. Типы, traits, ошибки](./chapters/03-types-traits-errors.md) — Option/Result, pattern matching, traits/generics, итераторы/closures.
- [4. Память, конкурентность, инструменты](./chapters/04-memory-concurrency-tooling.md) — smart pointers, Send/Sync, threads/channels/async, unsafe, cargo/clippy/fmt, модули.
- [5. Вопросы на собеседовании](./chapters/05-interview.md) — 40+ вопросов и ответов с примерами и ловушками.

## Мини-шпаргалка

```rust
#[derive(Debug)]
struct User {
    name: String,
}

fn main() {
    let u = User { name: String::from("Ann") };
    print_user(&u);        // заимствование
    println!("{:?}", u);   // u ещё доступен
}

fn print_user(u: &User) {
    println!("{}", u.name);
}
```

> На интервью важно говорить «компилятор доказывает» и показывать конкретное правило: кто владелец, где borrow, где lifetime.