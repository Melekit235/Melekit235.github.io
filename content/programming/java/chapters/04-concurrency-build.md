# Java — Concurrency, сборка и инструменты

[← К хабу Java](../index.md) · [← JVM, память, GC](./03-jvm-memory-gc.md)

## Содержание

- [Потоки и задачи](#потоки-и-задачи)
- [synchronized и volatile](#synchronized-и-volatile)
- [Locks, atomics, concurrent collections](#locks-atomics-concurrent-collections)
- [Deadlock, race condition, visibility](#deadlock-race-condition-visibility)
- [CompletableFuture basics](#completablefuture-basics)
- [Maven и Gradle](#maven-и-gradle)
- [JUnit и тесты](#junit-и-тесты)
- [Логирование](#логирование)
- [Практический чек-лист](#практический-чек-лист)

---

## Потоки и задачи

### Thread / Runnable

```java
public class Demo {
    public static void main(String[] args) throws Exception {
        Runnable task = () -> System.out.println("Hello from " + Thread.currentThread().getName());
        Thread t = new Thread(task, "worker-1");
        t.start();
        t.join(); // дождаться завершения
    }
}
```

Создавать `new Thread` на каждую задачу дорого и плохо масштабируется.

### ExecutorService

```java
import java.util.concurrent.*;

ExecutorService pool = Executors.newFixedThreadPool(4);
try {
    Future<Integer> f = pool.submit(() -> 2 + 2);
    System.out.println(f.get()); // 4
} finally {
    pool.shutdown();
    pool.awaitTermination(5, TimeUnit.SECONDS);
}
```

| API | Что даёт |
|---|---|
| `Executor` | минимальный интерфейс запуска задач |
| `ExecutorService` | submit, shutdown, futures |
| `ScheduledExecutorService` | запуск по расписанию/задержке |
| `ThreadPoolExecutor` | настраиваемый пул |

**Практика:** размер пула и очередь подбираются под тип нагрузки (CPU-bound vs IO-bound).

---

## synchronized и volatile

### synchronized

Даёт **взаимное исключение** (mutual exclusion) и **happens-before** между освобождением/захватом монитора.

```java
class Counter {
    private int value = 0;

    public synchronized void inc() { // монитор на this
        value++;
    }

    public synchronized int get() {
        return value;
    }
}
```

Можно синхронизировать блок:

```java
class SafeBox {
    private final Object lock = new Object();
    private int value;

    void set(int v) {
        synchronized (lock) {
            value = v;
        }
    }
}
```

### volatile

`volatile` гарантирует:
- **видимость** изменений между потоками;
- **ordering** (запрет некоторых переупорядочиваний).

Но **не** делает составные операции атомарными.

```java
class Flag {
    volatile boolean stopped = false;

    void stop() { stopped = true; }
    void loop() {
        while (!stopped) {
            // работать
        }
    }
}
```

Плохой пример:

```java
class BadCounter {
    volatile int count = 0;
    void inc() { count++; } // read + increment + write = race condition
}
```

### Когда что

| Механизм | Видимость | Атомарность составной операции | Блокировка |
|---|---:|---:|---:|
| `volatile` | да | нет | нет |
| `synchronized` | да | да (в пределах критической секции) | да |
| `Atomic*` | да | да (для конкретной операции) | неблокирующе (обычно CAS) |

---

## Locks, atomics, concurrent collections

### ReentrantLock

```java
import java.util.concurrent.locks.*;

class CounterWithLock {
    private final ReentrantLock lock = new ReentrantLock();
    private int value;

    void inc() {
        lock.lock();
        try {
            value++;
        } finally {
            lock.unlock();
        }
    }
}
```

`ReentrantLock` полезен, когда нужны `tryLock()`, fairness, interruptible lock, несколько `Condition`.

### Atomics

```java
import java.util.concurrent.atomic.AtomicInteger;

AtomicInteger counter = new AtomicInteger();
counter.incrementAndGet();
counter.compareAndSet(1, 10);
```

Подходят для простых атомарных операций без тяжелой блокировки.

### Concurrent collections

```java
import java.util.concurrent.*;

ConcurrentHashMap<String, Integer> map = new ConcurrentHashMap<>();
map.merge("a", 1, Integer::sum);

BlockingQueue<String> queue = new LinkedBlockingQueue<>();
queue.put("task");
String task = queue.take();
```

| Класс | Назначение |
|---|---|
| `ConcurrentHashMap` | потокобезопасная map |
| `CopyOnWriteArrayList` | много чтений, мало записей |
| `BlockingQueue` | producer-consumer |
| `ConcurrentLinkedQueue` | неблокирующая очередь |

---

## Deadlock, race condition, visibility

### Race condition

Результат зависит от тайминга потоков.

```java
// check-then-act без синхронизации
if (!map.containsKey("k")) {
    map.put("k", "v"); // другой поток мог вставить между проверкой и put
}
```

Исправление: атомарная операция (`putIfAbsent`, `computeIfAbsent`) или синхронизация.

### Deadlock

Потоки ждут друг друга бесконечно.

```java
// Поток 1: lock A -> lock B
// Поток 2: lock B -> lock A
```

Как избегать:
- единый порядок захвата блокировок;
- минимальные критические секции;
- `tryLock(timeout)`;
- избегать вложенных блокировок, когда можно.

### Visibility problem

Без happens-before один поток может не увидеть запись другого.

```java
class VisibilityDemo {
    static boolean ready = false; // без volatile/sync может не стать видимым вовремя
    static int data = 0;
}
```

Happens-before даёт, например: `synchronized`, `volatile`, `Thread.start()`, `Thread.join()`, завершение задачи в Executor и др.

---

## CompletableFuture basics

`CompletableFuture` — удобная композиция асинхронных действий.

```java
import java.util.concurrent.*;

CompletableFuture<String> future = CompletableFuture
    .supplyAsync(() -> "user-42")
    .thenApply(id -> id.toUpperCase())
    .thenApply(id -> "Hello " + id);

System.out.println(future.join()); // Hello USER-42
```

Комбинирование:

```java
CompletableFuture<Integer> a = CompletableFuture.supplyAsync(() -> 2);
CompletableFuture<Integer> b = CompletableFuture.supplyAsync(() -> 3);

CompletableFuture<Integer> sum = a.thenCombine(b, Integer::sum);
System.out.println(sum.join()); // 5
```

Ошибки:

```java
CompletableFuture<Integer> safe = CompletableFuture
    .supplyAsync(() -> 10 / 0)
    .exceptionally(ex -> 0);
```

Важно:
- по умолчанию использует общий `ForkJoinPool.commonPool()` (для блокирующего I/O лучше свой executor);
- не забывать обрабатывать исключения (`exceptionally`, `handle`, `whenComplete`).

---

## Maven и Gradle

### Maven

`pom.xml` — декларативная конфигурация, convention over configuration.

```xml
<project>
  <modelVersion>4.0.0</modelVersion>
  <groupId>com.example</groupId>
  <artifactId>demo</artifactId>
  <version>1.0.0</version>

  <dependencies>
    <dependency>
      <groupId>org.junit.jupiter</groupId>
      <artifactId>junit-jupiter</artifactId>
      <version>5.10.2</version>
      <scope>test</scope>
    </dependency>
  </dependencies>
</project>
```

Команды:

```bash
mvn test
mvn package
mvn dependency:tree
```

### Gradle

`build.gradle` / `build.gradle.kts` — более гибкий DSL.

```kotlin
plugins {
    java
}

repositories {
    mavenCentral()
}

dependencies {
    testImplementation("org.junit.jupiter:junit-jupiter:5.10.2")
}

tasks.test {
    useJUnitPlatform()
}
```

Команды:

```bash
gradle test
gradle build
```

| Критерий | Maven | Gradle |
|---|---|---|
| Конфигурация | XML, строгая структура | DSL, гибче |
| Кривая входа | проще начать | чуть сложнее, но мощнее |
| Скорость/инкрементальность | хорошая | часто сильнее в больших проектах |

---

## JUnit и тесты

Пример JUnit 5:

```java
import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;

class CalculatorTest {
    @Test
    void sum_returnsSum() {
        Calculator calc = new Calculator();
        assertEquals(5, calc.sum(2, 3));
    }
}
```

```java
class Calculator {
    int sum(int a, int b) { return a + b; }
}
```

Полезные аннотации: `@Test`, `@ParameterizedTest`, `@BeforeEach`, `@AfterEach`, `@Nested`.

Практика:
- unit-тесты быстрые и изолированные;
- integration-тесты отдельно (БД/HTTP/FS);
- тестировать граничные случаи и ошибки.

---

## Логирование

Популярный стек: **SLF4J** (API) + **Logback/Log4j2** (реализация).

```java
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

public class OrderService {
    private static final Logger log = LoggerFactory.getLogger(OrderService.class);

    public void process(long orderId) {
        log.info("Processing orderId={}", orderId);
        try {
            // ...
        } catch (Exception e) {
            log.error("Failed to process orderId={}", orderId, e);
            throw e;
        }
    }
}
```

Практики:
- использовать параметризованные сообщения (`{}`), а не конкатенацию;
- не логировать секреты/пароли/токены;
- выбирать правильный уровень (`ERROR/WARN/INFO/DEBUG`);
- добавлять контекст (requestId, orderId).

---

## Практический чек-лист

- [ ] Нет общего mutable-состояния без синхронизации.
- [ ] Для простых счётчиков используются `Atomic*`/правильные lock.
- [ ] Пулы потоков создаются осознанно, shutdown выполняется.
- [ ] `CompletableFuture` использует подходящий executor для блокирующих задач.
- [ ] Сборка воспроизводима (`mvn test` / `gradle test`).
- [ ] Есть unit-тесты на ключевую логику.
- [ ] Логи структурированы и содержат контекст.

[Далее: Вопросы на собеседовании →](./05-interview.md)
