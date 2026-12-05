# Java — Базовый синтаксис и ООП

[← К хабу Java](../index.md)

## Содержание

- [Базовый синтаксис](#базовый-синтаксис)
- [Примитивы и ссылочные типы](#примитивы-и-ссылочные-типы)
- [String](#string)
- [Массивы](#массивы)
- [Классы и объекты](#классы-и-объекты)
- [ООП: наследование, полиморфизм, инкапсуляция](#ооп-наследование-полиморфизм-инкапсуляция)
- [interface vs abstract class](#interface-vs-abstract-class)
- [equals / hashCode / контракт](#equals--hashcode--контракт)
- [Immutability](#immutability)
- [Records (кратко)](#records-кратко)
- [Подводные камни](#подводные-камни)
- [Вопросы для самопроверки](#вопросы-для-самопроверки)

---

## Базовый синтаксис

```java
public class Basics {
    public static void main(String[] args) {
        int x = 10;
        final int limit = 100; // константная ссылка/значение (в зависимости от типа)

        if (x > 0 && x < limit) {
            System.out.println("ok");
        }

        for (int i = 0; i < 3; i++) {
            System.out.println(i);
        }

        String role = switch (x) { // switch expression (Java 14+)
            case 0 -> "zero";
            case 10 -> "ten";
            default -> "other";
        };
        System.out.println(role);
    }
}
```

Ключевые моменты:
- Каждое public top-level class имя обычно совпадает с именем файла.
- Точка входа: `public static void main(String[] args)`.
- Java чувствительна к регистру.
- Пакеты (`package`) организуют код; `import` подключает имена.

---

## Примитивы и ссылочные типы

### Примитивы

| Тип | Размер | Пример | Примечание |
|---|---:|---|---|
| `byte` | 8 bit | `byte b = 1;` | -128..127 |
| `short` | 16 bit | `short s = 10;` | редко |
| `int` | 32 bit | `int i = 42;` | самый частый целый тип |
| `long` | 64 bit | `long l = 42L;` | суффикс `L` |
| `float` | 32 bit | `float f = 1.5f;` | суффикс `f` |
| `double` | 64 bit | `double d = 1.5;` | default для дробных |
| `boolean` | JVM-dependent | `true/false` | логический тип |
| `char` | 16 bit | `'A'` | UTF-16 code unit |

### Ссылочные типы

Ссылочные типы: классы, интерфейсы, массивы, enum, records, `String`.

```java
int a = 5;
int b = a; // копия значения
b++;
System.out.println(a); // 5

class Box { int value; }
Box b1 = new Box();
b1.value = 5;
Box b2 = b1; // копия ссылки
b2.value = 99;
System.out.println(b1.value); // 99
```

### Wrapper types

Примитивы имеют объектные обёртки: `Integer`, `Long`, `Boolean` и т.д.

```java
Integer x = 10;      // autoboxing
int y = x;           // unboxing
Integer n = null;
// int z = n;        // NullPointerException при unboxing
```

**Подводный камень:** сравнение `Integer` через `==` сравнивает ссылки (кеширование есть только для части диапазона). Используйте `equals()`.

---

## String

`String` в Java — **неизменяемый** (immutable) объект.

```java
String s1 = "hello";
String s2 = s1;
s1 = s1 + " world"; // создана новая строка
System.out.println(s2); // hello

String a = "Java";
String b = "Java";
String c = new String("Java");

System.out.println(a == b);      // true (string pool, обычно)
System.out.println(a == c);      // false (разные объекты)
System.out.println(a.equals(c)); // true (содержимое)
```

### Почему `String` immutable?

- Безопасность (строки часто используются для путей, URL, class names, security).
- Возможность string pool (переиспользование литералов).
- Потокобезопасность.
- Стабильный `hashCode` (удобно для ключей `HashMap`).

### Когда использовать `StringBuilder`

```java
StringBuilder sb = new StringBuilder();
for (int i = 0; i < 3; i++) {
    sb.append(i).append(';');
}
String result = sb.toString(); // "0;1;2;"
```

`StringBuffer` похож, но синхронизирован (обычно не нужен).

---

## Массивы

Массив — фиксированный по размеру объект.

```java
int[] nums = {1, 2, 3};
System.out.println(nums.length); // 3
System.out.println(nums[0]);     // 1

for (int n : nums) {
    System.out.println(n);
}

int[][] matrix = {
    {1, 2},
    {3, 4}
};
System.out.println(matrix[1][0]); // 3
```

Полезные утилиты: `java.util.Arrays`.

```java
import java.util.Arrays;

int[] arr = {3, 1, 2};
Arrays.sort(arr);
System.out.println(Arrays.toString(arr)); // [1, 2, 3]
```

**Подводный камень:** массивы ковариантны (`String[]` можно присвоить `Object[]`), но запись неверного типа бросит `ArrayStoreException` в runtime.

---

## Классы и объекты

```java
public class User {
    private final String name; // инкапсулированное состояние
    private int age;

    public User(String name, int age) {
        this.name = name;
        this.age = age;
    }

    public String getName() { return name; }
    public int getAge() { return age; }

    public void birthday() { age++; }
}

User u = new User("Ann", 30);
u.birthday();
System.out.println(u.getAge()); // 31
```

### Модификаторы (частые)

| Модификатор | Применение | Смысл |
|---|---|---|
| `public/private/protected` | классы/члены | доступ |
| `static` | поле/метод/вложенный класс | принадлежит классу, а не экземпляру |
| `final` | переменная/метод/класс | запрет изменения/override/наследования |
| `abstract` | класс/метод | нельзя инстанцировать / нужно реализовать |
| `synchronized` | метод/блок | взаимное исключение |

### Конструкторы, this, overload

```java
class Point {
    final int x;
    final int y;

    Point(int x, int y) { this.x = x; this.y = y; }
    Point() { this(0, 0); } // вызов другого конструктора
}
```

---

## ООП: наследование, полиморфизм, инкапсуляция

```java
abstract class Animal {
    protected final String name;
    protected Animal(String name) { this.name = name; }
    public abstract String sound();
    public String describe() { return name + ": " + sound(); }
}

class Cat extends Animal {
    public Cat(String name) { super(name); }
    @Override public String sound() { return "meow"; }
}

Animal a = new Cat("Murka");
System.out.println(a.describe()); // Murka: meow
```

- **Инкапсуляция:** поля `private`, доступ через методы.
- **Наследование:** `extends`.
- **Полиморфизм:** вызов переопределённого метода по ссылке базового типа.

### Переопределение (override) правила

- сигнатура совместима;
- нельзя сужать видимость;
- можно возвращать ковариантный тип;
- использовать `@Override` (ловит ошибки на компиляции).

---

## interface vs abstract class

```java
interface PaymentMethod {
    void pay(int amount); // контракт

    default void validate(int amount) { // default method (Java 8+)
        if (amount <= 0) throw new IllegalArgumentException("amount");
    }
}

abstract class BasePayment implements PaymentMethod {
    protected void log(int amount) {
        System.out.println("Pay " + amount);
    }
}
```

| Критерий | Interface | Abstract class |
|---|---|---|
| Множественная реализация/наследование | да, можно много интерфейсов | только один класс-родитель |
| Состояние экземпляра | нет обычных полей экземпляра | есть |
| Конструктор | нет | да |
| Когда использовать | контракт/роль/ capability | общая база + состояние + частичная логика |
| default/static methods | да | да (static да, default нет как термин интерфейса) |

**Практика:** интерфейс для контракта, абстрактный класс — когда реально нужен общий код/состояние.

---

## equals / hashCode / контракт

`equals()` по умолчанию в `Object` сравнивает ссылки (как `==`). Для value-объектов обычно переопределяют.

### Контракт `equals`

- рефлексивность: `x.equals(x) == true`
- симметрия
- транзитивность
- консистентность
- `x.equals(null) == false`

### Контракт `hashCode`

- если `a.equals(b)` true, то `a.hashCode() == b.hashCode()` обязательно.
- обратное не обязательно (коллизии возможны).

```java
import java.util.Objects;

public final class UserId {
    private final String value;

    public UserId(String value) {
        this.value = Objects.requireNonNull(value);
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof UserId other)) return false;
        return value.equals(other.value);
    }

    @Override
    public int hashCode() {
        return Objects.hash(value);
    }
}
```

**Ловушка:** использовать mutable поля в `equals/hashCode` и потом класть объект в `HashMap/HashSet` — ключ "потеряется".

---

## Immutability

Иммутабельный объект нельзя изменить после создания.

Плюсы:
- проще рассуждать;
- безопаснее в многопоточности;
- безопасно использовать как ключ/кешировать.

Как сделать класс иммутабельным:
- `final` класс (или запретить переопределение);
- поля `private final`;
- инициализация только в конструкторе;
- нет setters;
- не отдавать mutable-внутренности наружу (делать копии).

```java
import java.util.List;

public final class Order {
    private final String id;
    private final List<String> items;

    public Order(String id, List<String> items) {
        this.id = id;
        this.items = List.copyOf(items); // defensive copy
    }

    public String id() { return id; }
    public List<String> items() { return items; } // уже immutable
}
```

---

## Records (кратко)

`record` (Java 16+) — компактный способ объявить неизменяемый носитель данных.

```java
public record User(String name, int age) {
    public User {
        if (age < 0) throw new IllegalArgumentException("age");
    }
}
```

Компилятор генерирует:
- приватные final поля;
- конструктор;
- аксессоры `name()`, `age()`;
- `equals`, `hashCode`, `toString`.

Ограничения:
- record не может наследоваться от класса (но может реализовывать интерфейсы);
- поля компоненты неявно final.

---

## Подводные камни

- `==` для объектов — ссылки. Для строк всегда `equals()`.
- `NullPointerException` при unboxing `Integer -> int`.
- `equals` без `hashCode` ломает hash-коллекции.
- Массив/коллекция внутри "immutable" класса может остаться mutable, если отдать ссылку наружу.
- Переусложнённое наследование вместо композиции.

```java
Integer a = 128;
Integer b = 128;
System.out.println(a == b);      // часто false
System.out.println(a.equals(b)); // true
```

---

## Вопросы для самопроверки

1. Чем примитив отличается от ссылочного типа?
2. Почему `String` immutable?
3. Когда использовать `StringBuilder`?
4. В чём разница `interface` и `abstract class`?
5. Что будет, если переопределить `equals`, но не `hashCode`?
6. Что делает `final` для переменной/метода/класса?
7. Чем record отличается от обычного класса?
8. Как сделать класс действительно immutable?

[Далее: Коллекции и generics →](./02-collections-generics.md)
