# Rust — Ownership, borrowing, lifetimes

## Зачем это нужно

Borrow checker гарантирует в compile-time:
- нет use-after-free;
- нет double free;
- нет data race из-за одновременного чтения/записи;
- ссылки всегда валидны.

## Правила borrowing

В один момент времени для одного значения можно иметь:

1. **Либо** любое количество неизменяемых ссылок `&T`;
2. **Либо** ровно одну изменяемую ссылку `&mut T`.

Нельзя смешивать активную `&mut T` с `&T`.

```rust
fn main() {
    let mut s = String::from("hello");

    let r1 = &s;
    let r2 = &s;
    println!("{} {}", r1, r2); // ok, только чтение

    let r3 = &mut s; // ok: r1/r2 больше не используются
    r3.push_str("!");
    println!("{}", r3);
}
```

### Ошибка: одновременная mutable и immutable

```rust
fn main() {
    let mut s = String::from("hello");
    let r1 = &s;
    let r2 = &mut s; // ошибка: нельзя mut borrow при активном immutable borrow
    // println!("{}", r1);
}
```

Компилятор защищает от ситуации, когда чтение видит внезапно изменённые данные.

## Ссылки и владение

Передача `&T` не передаёт владение:

```rust
fn len(s: &String) -> usize {
    s.len()
}

fn main() {
    let s = String::from("hello");
    let n = len(&s);
    println!("{} {}", s, n); // s жив
}
```

Предпочитайте принимать `&str` вместо `&String`, а `&[T]` вместо `&Vec<T>` — так функции универсальнее.

```rust
fn print_chars(s: &str) {
    for ch in s.chars() {
        println!("{}", ch);
    }
}
```

## Mutable reference

```rust
fn append_world(s: &mut String) {
    s.push_str(" world");
}

fn main() {
    let mut s = String::from("hello");
    append_world(&mut s);
    println!("{}", s);
}
```

Нужны оба `mut`: у binding и у ссылки.

## Dangling references запрещены

```rust
// fn bad() -> &String {
//     let s = String::from("hi");
//     &s // ошибка: s будет удалён, ссылка станет висячей
// }

fn good() -> String {
    let s = String::from("hi");
    s // владение передаётся наружу
}
```

## Slices

Slice — ссылка на непрерывную часть коллекции, без владения.

```rust
fn first_word(s: &str) -> &str {
    let bytes = s.as_bytes();
    for (i, &b) in bytes.iter().enumerate() {
        if b == b' ' {
            return &s[..i];
        }
    }
    &s[..]
}

fn main() {
    let s = String::from("hello world");
    let w = first_word(&s);
    println!("{}", w);
}
```

Преимущество: `&str` работает и с `String`, и со строковым литералом.

```rust
let a = "hello world";
let b = String::from("hello world");
println!("{}", first_word(a));
println!("{}", first_word(&b));
```

### Срезы массивов/Vec

```rust
let arr = [1, 2, 3, 4, 5];
let part: &[i32] = &arr[1..4]; // [2,3,4]
```

## Lifetimes

Lifetime — это параметр, который связывает время жизни ссылок. Чаще всего компилятор выводит его сам (lifetime elision), но иногда нужно указать явно.

### Проблема

```rust
// fn longest(x: &str, y: &str) -> &str {
//     if x.len() > y.len() { x } else { y }
// }
// ошибка: компилятор не знает, lifetime какого входа связан с возвратом
```

### Решение

```rust
fn longest<'a>(x: &'a str, y: &'a str) -> &'a str {
    if x.len() > y.len() { x } else { y }
}

fn main() {
    let a = String::from("long string");
    let result;
    {
        let b = String::from("short");
        result = longest(&a, &b);
        println!("{}", result); // ok: используется внутри области b
    }
    // println!("{}", result); // было бы ошибкой, если result ссылался на b
}
```

`'a` не «продлевает жизнь». Оно говорит компилятору: возвращаемая ссылка валидна не дольше, чем обе входные.

### Lifetime в struct

Если struct хранит ссылку, нужен lifetime.

```rust
struct Excerpt<'a> {
    text: &'a str,
}

fn main() {
    let s = String::from("hello world");
    let e = Excerpt { text: &s[..5] };
    println!("{}", e.text);
}
```

`Excerpt` не может жить дольше, чем строка, на которую ссылается `text`.

## Lifetime elision

Компилятор сам выводит lifetimes в простых случаях:

1. Каждому ссылочному параметру назначается свой lifetime.
2. Если входная ссылка одна, её lifetime присваивается всем выходным ссылкам.
3. Если есть `&self`/`&mut self`, lifetime `self` присваивается выходным ссылкам.

Поэтому это работает без аннотаций:

```rust
fn first(s: &str) -> &str {
    &s[..1]
}
```

## `'static`

`'static` означает, что ссылка может жить всю программу.

```rust
let s: &'static str = "I live for the whole program";
```

Ловушка: не ставьте `'static` просто чтобы «успокоить компилятор». Это часто маскирует неправильный дизайн владения.

## Типовые ошибки borrow checker

### 1. Use after move

```rust
let s = String::from("hi");
let t = s;
// println!("{}", s); // borrow of moved value
println!("{}", t);
```

Исправление: использовать `t`, клонировать, или передавать ссылку.

### 2. Две mutable ссылки

```rust
let mut s = String::from("hi");
let a = &mut s;
// let b = &mut s; // cannot borrow as mutable more than once
a.push('!');
```

Исправление: ограничить область первой ссылки, использовать последовательно.

### 3. Mutable + immutable одновременно

```rust
let mut v = vec![1, 2, 3];
let first = &v[0];
// v.push(4); // cannot borrow as mutable because it is also borrowed as immutable
println!("{}", first);
```

Почему это важно: `push` может перевыделить память, и `first` стала бы висячей.

### 4. Возврат ссылки на локальную переменную

```rust
// fn bad() -> &str {
//     let s = String::from("tmp");
//     &s
// }
```

Исправление: вернуть `String`.

### 5. Срез не на границе UTF-8 символа

```rust
let s = "Привет";
// let bad = &s[0..1]; // panic
let ok = &s[0..2];
println!("{}", ok);
```

## Приёмы для собеседования

- Если функция только читает строку — принимайте `&str`.
- Если нужно владение — принимайте `String`.
- Если нужно изменить и владеть/заимствовать мутируемо — `&mut String` или `&mut Vec<T>`.
- Если компилятор требует lifetime — объясните связь между входами и выходом.
- Если lifetime-ошибка сложная — возможно, данные должны владеться (`String`, `Vec<T>`, `Arc<T>`), а не заимствоваться.

## Мини-упражнение в голове

```rust
fn main() {
    let mut name = String::from("Rust");
    let r = &name;
    println!("{}", r);
    let mr = &mut name;
    mr.push_str("acean");
    println!("{}", mr);
}
```

Этот код валиден, потому что immutable borrow `r` заканчивается после последнего использования (NLL — non-lexical lifetimes).