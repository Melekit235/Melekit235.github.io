# Rust — Основы языка

## Переменные и mutability

В Rust переменные по умолчанию **неизменяемые**. Это помогает избегать случайных мутаций.

```rust
fn main() {
    let x = 5;
    // x = 6; // ошибка компиляции

    let mut y = 5;
    y = 6; // ok

    const MAX_USERS: u32 = 100; // константа: тип обязателен
    println!("{} {} {}", x, y, MAX_USERS);
}
```

### Shadowing

Можно объявить новое имя с тем же идентификатором. Это не то же самое, что `mut`.

```rust
fn main() {
    let spaces = "   ";
    let spaces = spaces.len(); // другой тип, новое binding
    println!("{}", spaces);
}
```

`mut` меняет значение в рамках того же типа; shadowing создаёт новую переменную.

## Типы

### Скалярные

| Тип | Примеры | Примечание |
|---|---|---|
| Целые | `i8..i128`, `u8..u128`, `isize`, `usize` | `usize` — индексы/размеры, зависит от платформы |
| Float | `f32`, `f64` | По умолчанию `f64` |
| Bool | `bool` | `true`/`false` |
| Char | `char` | Unicode scalar value, 4 байта |

```rust
let n: i32 = -42;
let pi: f64 = 3.14;
let ok: bool = true;
let ch: char = 'Я';
```

### Составные

```rust
let tup: (i32, f64, char) = (1, 2.0, 'a');
let (a, b, c) = tup;      // destructuring
println!("{}", tup.1);    // доступ по индексу

let arr: [i32; 3] = [10, 20, 30];
println!("{}", arr[0]);
// индексы проверяются: выход за границы -> panic
```

`array` фиксированного размера; `Vec<T>` — динамический.

## Функции

```rust
fn add(a: i32, b: i32) -> i32 {
    a + b // выражение без ; — возвращаемое значение
}

fn main() {
    let result = add(2, 3);
    println!("{}", result);
}
```

- Типы параметров обязательны.
- Возврат — последнее выражение без `;` или явный `return`.
- `()` (unit) — «ничего полезного».

## Управление потоком

### if / else

```rust
fn classify(n: i32) -> &'static str {
    if n < 0 {
        "negative"
    } else if n == 0 {
        "zero"
    } else {
        "positive"
    }
}
```

`if` — выражение, поэтому может возвращать значение. Ветви должны давать совместимый тип.

### loop / while / for

```rust
fn main() {
    let mut n = 0;
    let value = loop {
        n += 1;
        if n == 3 {
            break n * 10; // loop может вернуть значение
        }
    };
    println!("{}", value); // 30

    let mut i = 3;
    while i > 0 {
        i -= 1;
    }

    for x in [10, 20, 30] {
        println!("{}", x);
    }

    for i in 0..3 { // 0,1,2
        println!("{}", i);
    }
}
```

## Ownership (владение)

Это центральная концепция Rust.

### Правила владения

1. У каждого значения есть владелец.
2. Владелец в каждый момент один.
3. Когда владелец выходит из области видимости, значение удаляется (`drop`).

```rust
fn main() {
    let s = String::from("hello"); // s владеет строкой
    takes_ownership(s);
    // println!("{}", s); // ошибка: s перемещён

    let x = 5;
    makes_copy(x);
    println!("{}", x); // ok: i32 реализует Copy
}

fn takes_ownership(s: String) {
    println!("{}", s);
} // s drop'ается здесь

fn makes_copy(x: i32) {
    println!("{}", x);
}
```

### Move

Для типов с владением heap-ресурсом (например `String`, `Vec<T>`) присваивание/передача по умолчанию — **move**.

```rust
let a = String::from("hi");
let b = a; // move
// a больше нельзя использовать
```

Это предотвращает double free.

### Copy

Простые типы со стековым представлением реализуют `Copy`: `i32`, `bool`, `char`, `f64`, кортежи из `Copy` и т.д.

```rust
let a = 10;
let b = a; // copy
println!("{} {}", a, b);
```

`String` не `Copy`, потому что владеет heap-буфером.

### Clone

`clone()` делает явную глубокую/полную копию (дороже, но понятно).

```rust
let a = String::from("hi");
let b = a.clone();
println!("{} {}", a, b);
```

## Строки: `String` и `&str`

| Тип | Что это | Владение |
|---|---|---|
| `String` | Владеющая, изменяемая UTF-8 строка в heap | Да |
| `&str` | Строковый срез/заимствование UTF-8 данных | Нет |

```rust
fn main() {
    let mut s = String::from("Hello");
    s.push_str(", world");

    let slice: &str = &s[0..5]; // срез
    let literal: &str = "hello"; // литерал — &str

    print_str(literal);
    print_str(&s); // &String coercion в &str
}

fn print_str(s: &str) {
    println!("{}", s);
}
```

Важные моменты:
- Индексация `s[0]` не работает для `String`/`&str`, потому что UTF-8 символы переменной длины.
- Срезы должны быть на границах символов.

```rust
let s = "Привет";
let p = &s[0..2]; // "П" (2 байта в UTF-8) — ок
// let bad = &s[0..1]; // panic: не граница символа
```

## Vec и slices

```rust
fn main() {
    let mut v: Vec<i32> = vec![1, 2, 3];
    v.push(4);
    println!("{:?}", v);

    let first = v[0];       // копия для i32
    let maybe = v.get(10);  // Option<&i32>, безопасно
    println!("{} {:?}", first, maybe);

    let part: &[i32] = &v[1..3];
    println!("{:?}", part);
}
```

- `v[index]` паникует при выходе за границы.
- `v.get(index)` возвращает `Option`, безопаснее для непроверенного ввода.

## struct

```rust
#[derive(Debug, Clone)]
struct User {
    name: String,
    age: u8,
    active: bool,
}

impl User {
    fn new(name: String, age: u8) -> Self {
        Self { name, age, active: true }
    }

    fn is_adult(&self) -> bool {
        self.age >= 18
    }
}

fn main() {
    let mut u = User::new(String::from("Ann"), 25);
    u.age += 1;
    println!("{} {}", u.name, u.is_adult());
    println!("{:?}", u);
}
```

Tuple struct и unit-like struct:

```rust
struct Point(i32, i32);
struct Marker;
```

## enum

Enum в Rust — алгебраический тип: вариант может нести данные.

```rust
#[derive(Debug)]
enum Message {
    Quit,
    Move { x: i32, y: i32 },
    Write(String),
}

fn handle(msg: Message) {
    match msg {
        Message::Quit => println!("quit"),
        Message::Move { x, y } => println!("move to {} {}", x, y),
        Message::Write(text) => println!("text: {}", text),
    }
}
```

`Option<T>` и `Result<T, E>` — стандартные enum'ы:

```rust
enum Option<T> { Some(T), None }
enum Result<T, E> { Ok(T), Err(E) }
```

(Определены в стандартной библиотеке; здесь показана идея.)

## match

`match` должен быть исчерпывающим (exhaustive).

```rust
fn describe(x: Option<i32>) -> String {
    match x {
        Some(n) if n > 0 => format!("positive {n}"),
        Some(n) => format!("non-positive {n}"),
        None => "missing".to_string(),
    }
}
```

Полезные формы: `if let`, `while let`.

```rust
let maybe = Some(7);
if let Some(v) = maybe {
    println!("{}", v);
}
```

## Частые ошибки новичков

- Попытка использовать значение после move.
- Путаница `String` и `&str`.
- Индексация строк по байтам/символам как в других языках.
- Ожидание null вместо `Option`.
- Игнорирование `Result` (`unwrap()` везде).

```rust
fn safe_div(a: i32, b: i32) -> Option<i32> {
    if b == 0 { None } else { Some(a / b) }
}
```