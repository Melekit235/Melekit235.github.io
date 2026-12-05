# Java

> Хаб по Java и JVM для подготовки к собеседованию и практической работы. Основной контент разбит по главам — здесь карта и быстрый контекст.

## Что такое Java и где она используется

**Java** — статически типизированный объектно-ориентированный язык, работающий на платформе **JVM**. Исходный код компилируется в байт-код (`.class`), который выполняет JVM (с интерпретацией, JIT-компиляцией и GC).

Типичные области:
- **Backend / enterprise** — Spring Boot, микросервисы, корпоративные системы.
- **Финтех / банки** — высокая нагрузка, зрелая экосистема.
- **Android** (исторически и экосистемно) — Kotlin основной, но Java широко встречается.
- **Big Data / инфраструктура** — Hadoop, Kafka, Elasticsearch (часть экосистемы на JVM).
- **Инструменты / desktop** (реже) — CLI, IntelliJ-платформа и др.

## JVM / JRE / JDK и версии

| Термин | Что это | Состав/роль |
|---|---|---|
| **JVM** | Java Virtual Machine | Исполняет байт-код, управляет памятью (GC), JIT-компилирует |
| **JRE** | Java Runtime Environment | Среда запуска (JVM + стандартные библиотеки). В современных дистрибутивах часто поставляется как runtime image |
| **JDK** | Java Development Kit | Набор разработчика: `javac`, `java`, `javadoc`, `jar`, `jcmd`, `jfr` и др. + JVM/runtime |

### Версии Java (практически)

- Новые версии Java выходят **каждые 6 месяцев**.
- Есть **LTS** (Long-Term Support) релизы — их чаще используют в продакшене.
- Распространённые LTS: **8, 11, 17, 21** (встречаются чаще всего).
- Между LTS важно понимать не номер "ради номера", а фичи: `var` (10), records/switch улучшения (16+), sealed classes (17), pattern matching/virtual threads (зависит от версии).

```bash
java -version
javac -version
```

## Как выполняется Java-код (упрощённо)

```text
Java source (.java)
   -> javac
   -> bytecode (.class / .jar)
   -> ClassLoader loads classes
   -> JVM verifies bytecode
   -> Interpreter + JIT (C1/C2) -> native code
   -> GC manages heap
```

Минимальный пример:

```java
public class Main {
    public static void main(String[] args) {
        String name = "World";
        System.out.println("Hello, " + name + "!");
    }
}
```

```bash
javac Main.java
java Main
```

## Карта разделов

| Глава | Что внутри | Файл |
|---|---|---|
| 1. Базовый синтаксис и ООП | типы, примитивы/объекты, String, массивы, классы, ООП, interface/abstract, equals/hashCode, immutability, records | [01-basics-oop.md](./chapters/01-basics-oop.md) |
| 2. Коллекции и generics | Collections Framework, HashMap внутри, generics/PECS/type erasure, Comparable/Comparator, Stream API | [02-collections-generics.md](./chapters/02-collections-generics.md) |
| 3. JVM, память, GC | heap/stack/metaspace, class loading, JIT, GC (G1/ZGC basics), утечки, reference types, профилирование | [03-jvm-memory-gc.md](./chapters/03-jvm-memory-gc.md) |
| 4. Concurrency и сборка | Thread/ExecutorService, synchronized/volatile, locks, atomics, ConcurrentHashMap, deadlock/race, CompletableFuture, Maven/Gradle/JUnit/logging | [04-concurrency-build.md](./chapters/04-concurrency-build.md) |
| 5. Вопросы на собеседовании | 40+ вопросов с короткими ответами и примерами | [05-interview.md](./chapters/05-interview.md) |

## Частые ловушки (быстро)

- `==` сравнивает ссылки для объектов, а не содержимое (для строк использовать `equals`).
- Переопределили `equals` — обязаны переопределить `hashCode`.
- `HashMap`/`HashSet` ломаются, если ключ мутабельный и его hash/equals меняются после вставки.
- `volatile` даёт видимость, но не атомарность составных операций.
- Утечки памяти в Java часто = лишние сильные ссылки (кеши, static коллекции, listeners).
- Generics в runtime стираются (type erasure).

## Связанные разделы

- [Программирование](../index.md)
- [C#](../csharp/index.md) — сравнение JVM и CLR подходов.
- [PostgreSQL](../../databases/postgresql/index.md) — типичная БД для Java backend.

## Как готовиться

Для собеседования полезно уметь объяснить не только синтаксис, но и runtime: **как объект попадает в heap, когда GC его соберёт, почему HashMap требует hashCode, и где нужна синхронизация**.
