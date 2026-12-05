# Rust — Память, конкурентность, инструменты

## Smart pointers

### `Box<T>`

`Box<T>` хранит значение в heap и владеет им. Полезен когда:
- размер типа неизвестен на compile-time (рекурсивные типы);
- нужен trait object (`Box<dyn Trait>`);
- нужно переместить большое значение, не копируя данные.

```rust
#[derive(Debug)]
enum List {
    Cons(i32, Box<List>),
    Nil,
}

use List::{Cons, Nil};

fn main() {
    let list = Cons(1, Box::new(Cons(2, Box::new(Nil))));
    println!("{:?}", list);
}
```

### `Rc<T>`

`Rc<T>` — reference-counted pointer для **однопоточного** общего владения.

```rust
use std::rc::Rc;

fn main() {
    let a = Rc::new(String::from("shared"));
    let b = Rc::clone(&a); // увеличивает счётчик, не deep clone
    println!("{} {}", a, b);
    println!("strong count = {}", Rc::strong_count(&a));
}
```

`Rc` не даёт мутировать данные напрямую (если только нет внутренней мутабельности). Не потокобезопасен.

### `RefCell<T>`

`RefCell<T>` даёт **внутреннюю мутабельность** с проверкой правил borrow в runtime (а не compile-time).

```rust
use std::cell::RefCell;

fn main() {
    let x = RefCell::new(5);
    *x.borrow_mut() += 1;
    println!("{}", x.borrow());
}
```

Если нарушить правила в runtime (два mutable borrow), будет panic.

Типичная комбинация для single-thread: `Rc<RefCell<T>>`.

### `Arc<T>`

`Arc<T>` — атомарный reference-counted pointer для **многопоточного** общего владения.

```rust
use std::sync::Arc;
use std::thread;

fn main() {
    let data = Arc::new(vec![1, 2, 3]);
    let mut handles = vec![];

    for _ in 0..2 {
        let d = Arc::clone(&data);
        handles.push(thread::spawn(move || {
            println!("{}", d.len());
        }));
    }

    for h in handles { h.join().unwrap(); }
}
```

### `Mutex<T>` / `RwLock<T>`

Для мутируемого общего состояния между потоками: `Arc<Mutex<T>>`.

```rust
use std::sync::{Arc, Mutex};
use std::thread;

fn main() {
    let counter = Arc::new(Mutex::new(0));
    let mut handles = vec![];

    for _ in 0..2 {
        let c = Arc::clone(&counter);
        handles.push(thread::spawn(move || {
            for _ in 0..1000 {
                let mut guard = c.lock().unwrap();
                *guard += 1;
            }
        }));
    }

    for h in handles { h.join().unwrap(); }
    println!("{}", *counter.lock().unwrap()); // 2000
}
```

`RwLock` позволяет много читателей или одного писателя.

### Сводка

| Тип | Потоки | Владение | Мутация |
|---|---|---|---|
| `Box<T>` | Да (если T подходит) | Единственный владелец | Через `mut` |
| `Rc<T>` | Нет | Shared (single-thread) | Обычно с `RefCell` |
| `Arc<T>` | Да | Shared (multi-thread) | Обычно с `Mutex/RwLock` |
| `RefCell<T>` | Нет | Единственный владелец | Runtime borrow checking |
| `Mutex<T>` | Да | Синхронизированный доступ | Через lock |

## Send и Sync

Это marker traits, которые компилятор использует для проверки безопасности потоков.

- **`Send`** — значение можно безопасно передать в другой поток (move ownership).
- **`Sync`** — на `&T` можно безопасно ссылаться из нескольких потоков.

Примеры:
- `i32`, `String`, `Vec<T>` (если T Send) — обычно `Send + Sync`.
- `Rc<T>` — **не** `Send` и **не** `Sync` (неатомарный refcount).
- `Arc<T>` — `Send + Sync` (при подходящем `T`).
- `RefCell<T>` — не `Sync`.
- `Mutex<T>` — помогает сделать доступ к данным потокобезопасным.

```rust
use std::thread;
use std::rc::Rc;

fn main() {
    let rc = Rc::new(1);
    // thread::spawn(move || println!("{}", rc)); // ошибка: Rc не Send
}
```

На интервью: «Rust не даёт отправить не-thread-safe тип в поток, потому что проверяет `Send/Sync` на этапе компиляции».

## Threads

```rust
use std::thread;

fn main() {
    let handle = thread::spawn(|| {
        42
    });

    let result = handle.join().unwrap();
    println!("{}", result);
}
```

`move` нужен, когда замыкание забирает владение захваченными значениями.

```rust
use std::thread;

fn main() {
    let name = String::from("worker");
    let handle = thread::spawn(move || {
        format!("hello {name}")
    });
    println!("{}", handle.join().unwrap());
}
```

## Channels

Каналы позволяют передавать сообщения между потоками.

```rust
use std::sync::mpsc;
use std::thread;

fn main() {
    let (tx, rx) = mpsc::channel();

    thread::spawn(move || {
        tx.send(String::from("hello")).unwrap();
    });

    let msg = rx.recv().unwrap(); // блокирующее ожидание
    println!("{}", msg);
}
```

`mpsc` — multiple producer, single consumer. Для нескольких отправителей можно клонировать `tx`.

## Async basics

Async в Rust — не встроенный runtime, а синтаксис + futures. Для выполнения обычно используют runtime (Tokio, async-std и др.).

```rust
async fn fetch() -> u32 {
    42
}

async fn run() {
    let value = fetch().await;
    println!("{}", value);
}
```

Ключевые идеи:
- `async fn` возвращает future (ленивое вычисление).
- `.await` приостанавливает задачу, не блокируя поток (в корректном async-runtime).
- Блокирующий код в async-задаче вреден — как в Python asyncio.
- Для CPU-bound используют `spawn_blocking`/отдельные потоки (в runtime-специфичном виде).

## `unsafe`

`unsafe` не отключает borrow checker целиком. Оно разрешает 5 «суперсил»:
- dereference raw pointers;
- вызов unsafe функций;
- доступ/мутирование mutable static;
- реализация unsafe trait;
- доступ к полям `union`.

```rust
fn main() {
    let mut n = 10;
    let r1 = &n as *const i32;
    let r2 = &mut n as *mut i32;

    unsafe {
        println!("{}", *r1);
        *r2 = 20;
    }
    println!("{}", n);
}
```

### Когда `unsafe` оправдан

- FFI (вызов C-кода);
- низкоуровневые структуры данных/оптимизации;
- взаимодействие с hardware/OS.

Правило: держать `unsafe` маленьким и оборачивать в безопасный API с инвариантами.

## Cargo и инструменты

`cargo` — сборка, зависимости, тесты, запуск.

```bash
cargo new hello
cargo run
cargo build
cargo build --release
cargo check          # быстро проверить типы без полной сборки
cargo test
cargo fmt
cargo clippy
cargo doc --open
cargo add serde       # если установлен cargo-edit / встроенная команда
```

### Структура проекта

```text
hello/
  Cargo.toml
  src/
    main.rs      # бинарник
    lib.rs       # библиотека (если есть)
```

`Cargo.toml`:

```toml
[package]
name = "hello"
version = "0.1.0"
edition = "2021"

[dependencies]
```

## Тесты

```rust
pub fn add(a: i32, b: i32) -> i32 { a + b }

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn adds() {
        assert_eq!(add(2, 2), 4);
    }

    #[test]
    #[should_panic]
    fn panics() {
        panic!("boom");
    }
}
```

- Unit tests обычно в том же файле внутри `mod tests` с `#[cfg(test)]`.
- Integration tests — в папке `tests/`.
- `cargo test -- --nocapture` показывает вывод.

## Clippy и fmt

- `cargo fmt` — форматирование по стандартному стилю.
- `cargo clippy` — линтер: ловит неидиоматичные/опасные/подозрительные места.

```bash
cargo clippy -- -D warnings
```

Это хороший сигнал на интервью: «я использую `fmt`/`clippy`/`test` в CI».

## Модули и crates

- **Crate** — единица компиляции (binary или library).
- **Module** — организация кода внутри crate (`mod`, `pub`).

```rust
// src/lib.rs
pub mod math {
    pub fn add(a: i32, b: i32) -> i32 { a + b }
}
```

```rust
// src/main.rs
use hello::math::add;

fn main() {
    println!("{}", add(2, 3));
}
```

Правила видимости:
- по умолчанию всё приватно;
- `pub` делает элемент доступным снаружи модуля;
- `pub(crate)`, `pub(super)` — более тонкая видимость.

## Подводные камни

- `Rc` создаёт циклы — память может не освободиться; для циклов смотрите `Weak`.
- `Mutex::lock()` возвращает `Result` (poisoned mutex).
- `unwrap()` везде делает падения нормой.
- `clone()` скрывает стоимость; иногда лучше заимствование.
- `RefCell` переносит ошибки borrow в runtime.