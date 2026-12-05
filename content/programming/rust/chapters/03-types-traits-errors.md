# Rust — Типы, traits, ошибки

## Option

`Option<T>` моделирует отсутствие значения без `null`.

```rust
fn find_even(nums: &[i32]) -> Option<i32> {
    for &n in nums {
        if n % 2 == 0 {
            return Some(n);
        }
    }
    None
}

fn main() {
    match find_even(&[1, 3, 4]) {
        Some(n) => println!("found {n}"),
        None => println!("not found"),
    }
}
```

Полезные методы:

```rust
let x = Some(5);
assert_eq!(x.unwrap_or(0), 5);
assert_eq!(None.unwrap_or(0), 0);
assert_eq!(Some(2).map(|v| v * 10), Some(20));
assert_eq!(Some("42").and_then(|s| s.parse::<i32>().ok()), Some(42));
```

### `unwrap` / `expect`

```rust
let v = Some(1);
// v.unwrap();        // panic если None
// v.expect("msg");   // panic с сообщением
```

Используйте в прототипах/тестах/когда инвариант реально гарантирован. В библиотечном/прод-коде предпочитайте `match`, `?`, `unwrap_or`, `ok_or`.

## Result

`Result<T, E>` моделирует успешный результат или ошибку.

```rust
use std::fs;

fn read_number(path: &str) -> Result<i32, String> {
    let text = fs::read_to_string(path)
        .map_err(|e| format!("read error: {e}"))?;
    let n = text.trim().parse::<i32>()
        .map_err(|e| format!("parse error: {e}"))?;
    Ok(n)
}
```

### Оператор `?`

`?` делает ранний возврат ошибки, если значение — `Err`/`None` (в подходящем контексте).

```rust
fn parse_pair(s: &str) -> Result<(i32, i32), std::num::ParseIntError> {
    let mut parts = s.split(',');
    let a = parts.next().unwrap_or("0").parse::<i32>()?;
    let b = parts.next().unwrap_or("0").parse::<i32>()?;
    Ok((a, b))
}
```

`?` также может конвертировать ошибки через `From`/`Into`.

### Когда что использовать

| Инструмент | Когда |
|---|---|
| `match` | Нужно обработать все случаи явно |
| `if let` | Интересует один вариант |
| `unwrap/expect` | Инвариант очевиден, ошибка = баг, или быстрый прототип |
| `?` | Пробросить ошибку наверх |
| `map/and_then` | Функциональная композиция |

## Pattern matching

`match` работает с enum, литералами, диапазонами, структурами, кортежами.

```rust
struct Point { x: i32, y: i32 }

fn describe(p: Point) -> &'static str {
    match p {
        Point { x: 0, y: 0 } => "origin",
        Point { x: 0, .. } => "on y axis",
        Point { y: 0, .. } => "on x axis",
        Point { x, y } if x == y => "diagonal",
        _ => "somewhere",
    }
}
```

`@` binding:

```rust
let n = 7;
match n {
    v @ 1..=10 => println!("small: {v}"),
    _ => println!("big"),
}
```

## Traits

Trait — контракт поведения (похоже на интерфейс, но мощнее).

```rust
trait Area {
    fn area(&self) -> f64;

    fn describe(&self) -> String { // default method
        format!("area = {}", self.area())
    }
}

struct Rect { w: f64, h: f64 }
struct Circle { r: f64 }

impl Area for Rect {
    fn area(&self) -> f64 { self.w * self.h }
}

impl Area for Circle {
    fn area(&self) -> f64 { std::f64::consts::PI * self.r * self.r }
}

fn main() {
    let r = Rect { w: 3.0, h: 4.0 };
    println!("{}", r.describe());
}
```

### Стандартные traits, которые важно знать

| Trait | Зачем |
|---|---|
| `Debug` | Формат `{:?}` для отладки |
| `Clone` | Явное копирование |
| `Copy` | Неявное побитовое копирование (только простые типы) |
| `PartialEq` / `Eq` | Сравнение |
| `PartialOrd` / `Ord` | Упорядочивание |
| `Hash` | Использование в `HashMap`/`HashSet` |
| `Default` | Значение по умолчанию |
| `From` / `Into` | Конверсии |
| `Iterator` | Итерация |
| `Display` | Пользовательский вывод `{}` |

`#[derive(Debug, Clone, PartialEq)]` часто генерирует реализации автоматически.

## Generics

Generics позволяют писать код для разных типов без дублирования.

```rust
fn largest<T: PartialOrd + Copy>(items: &[T]) -> T {
    let mut max = items[0];
    for &item in &items[1..] {
        if item > max {
            max = item;
        }
    }
    max
}
```

### Trait bounds

```rust
use std::fmt::Display;

fn print_it<T: Display>(value: T) {
    println!("{}", value);
}

// where-синтаксис удобнее для сложных ограничений
fn process<T, U>(t: T, u: U)
where
    T: Display + Clone,
    U: std::fmt::Debug,
{
    println!("{} {:?}", t.clone(), u);
}
```

### impl Trait

```rust
fn make_iter() -> impl Iterator<Item = i32> {
    vec![1, 2, 3].into_iter()
}

fn print_area(shape: &impl Area) {
    println!("{}", shape.area());
}
```

`impl Trait` в аргументе — сахар над generic (статическая диспетчеризация).

## dyn Trait vs generics

### Generics (static dispatch / monomorphization)

```rust
fn total_area<T: Area>(shape: &T) -> f64 {
    shape.area()
}
```

Компилятор генерирует конкретную версию под каждый тип. Быстро, можно inline, но увеличивает код.

### Trait objects (dynamic dispatch)

```rust
fn total_area(shape: &dyn Area) -> f64 {
    shape.area()
}

fn main() {
    let shapes: Vec<Box<dyn Area>> = vec![
        Box::new(Rect { w: 2.0, h: 3.0 }),
        Box::new(Circle { r: 1.0 }),
    ];
    for s in &shapes {
        println!("{}", s.area());
    }
}
```

Вызов идёт через vtable во время выполнения. Нужно, когда набор типов неизвестен заранее или нужна гетерогенная коллекция.

| Критерий | Generics | `dyn Trait` |
|---|---|---|
| Диспетчеризация | Статическая | Динамическая |
| Производительность | Обычно лучше | Небольшой overhead на вызов |
| Гетерогенные коллекции | Нет (без enum/wrapper) | Да |
| Размер бинарника | Может расти | Обычно меньше |
| Object safety | Не требуется | Trait должен быть object-safe |

## Iterators

Итераторы в Rust ленивые: адаптеры ничего не делают, пока не вызван потребляющий метод.

```rust
fn main() {
    let nums = vec![1, 2, 3, 4, 5];
    let sum: i32 = nums.iter()
        .filter(|&&x| x % 2 == 1)
        .map(|&x| x * x)
        .sum();
    println!("{}", sum); // 35
}
```

### Варианты итерации

```rust
let v = vec![String::from("a"), String::from("b")];

for s in &v {        // iter(), &String
    println!("{}", s);
}

for s in &mut vec![1, 2, 3] { // iter_mut()
    *s += 10;
}

let v2 = vec![1, 2, 3];
for n in v2 {        // into_iter(), владение
    println!("{}", n);
}
// v2 больше недоступен
```

### Свой итератор

```rust
struct Counter { cur: u32, max: u32 }
impl Counter { fn new(max: u32) -> Self { Self { cur: 0, max } } }

impl Iterator for Counter {
    type Item = u32;
    fn next(&mut self) -> Option<Self::Item> {
        if self.cur < self.max {
            self.cur += 1;
            Some(self.cur)
        } else {
            None
        }
    }
}
```

## Closures

Замыкания захватывают окружение.

```rust
fn main() {
    let factor = 3;
    let mul = |x: i32| x * factor; // захват по ссылке (обычно)
    println!("{}", mul(5));

    let name = String::from("Rust");
    let consume = move || println!("{}", name); // move: владение переходит
    consume();
    // name больше нельзя использовать
}
```

Traits замыканий: `Fn` (заимствует), `FnMut` (мутирует захваченное), `FnOnce` (потребляет).

```rust
fn apply_once<F>(f: F)
where
    F: FnOnce() -> String,
{
    println!("{}", f());
}
```

## Обработка ошибок: практические советы

- Определяйте доменные ошибки (`enum`/`thiserror` в реальных проектах).
- На границе приложения можно использовать `anyhow`/`Box<dyn std::error::Error>`.
- Не паниковать на ожидаемых ошибках ввода/сети/файлов.
- `expect("why")` лучше `unwrap()` когда паника действительно означает баг.

```rust
#[derive(Debug)]
enum AppError {
    EmptyName,
    InvalidAge,
}

fn validate(name: &str, age: i32) -> Result<(), AppError> {
    if name.is_empty() { return Err(AppError::EmptyName); }
    if age < 0 { return Err(AppError::InvalidAge); }
    Ok(())
}
```