# Java — JVM, память и GC

[← К хабу Java](../index.md) · [← Коллекции и generics](./02-collections-generics.md)

## Содержание

- [Архитектура JVM](#архитектура-jvm)
- [Память JVM](#память-jvm)
- [Class loading](#class-loading)
- [JIT-компиляция](#jit-компиляция)
- [GC (Garbage Collection)](#gc-garbage-collection)
- [Утечки памяти в Java](#утечки-памяти-в-java)
- [Reference types](#reference-types)
- [Профилирование и диагностика (basics)](#профилирование-и-диагностика-basics)
- [Подводные камни](#подводные-камни)
- [Вопросы для самопроверки](#вопросы-для-самопроверки)

---

## Архитектура JVM

JVM исполняет байт-код и даёт платформенную независимость ("write once, run anywhere" — при наличии JVM).

```text
.class/.jar (bytecode)
   -> ClassLoader subsystem
   -> Bytecode verifier
   -> Runtime data areas (heap/stack/metaspace/...)
   -> Execution engine (interpreter + JIT + GC)
   -> Native interface / OS
```

Ключевые компоненты:
- **ClassLoader** — загружает классы.
- **Verifier** — проверяет безопасность/корректность байт-кода.
- **Interpreter** — начинает выполнять быстро, без долгой компиляции.
- **JIT compiler** — компилирует горячие участки в машинный код.
- **GC** — автоматически освобождает heap-память.

---

## Память JVM

### Основные области

| Область | Что хранится | Потоковая принадлежность | Типичные ошибки |
|---|---|---|---|
| **Heap** | объекты, массивы | общая для всех потоков | `OutOfMemoryError: Java heap space` |
| **Stack** | stack frames (локальные переменные, ссылки, вызовы) | у каждого потока свой | `StackOverflowError` (глубокая рекурсия) |
| **Metaspace** | метаданные классов | общая | `OutOfMemoryError: Metaspace` |
| **PC Register** | текущая инструкция | у каждого потока свой | редко обсуждается на практике |
| **Native method stack** | вызовы native методов | у каждого потока свой | зависит от native-кода |
| **Code cache** | JIT-скомпилированный код | общая | нехватка может снизить производительность |

### Heap (логически)

Часто (особенно для G1/поколенческих подходов):
- **Young generation**: Eden + Survivor (S0/S1) — новые объекты.
- **Old generation** — долгоживущие объекты.

```bash
java -Xms512m -Xmx2g -jar app.jar
```

- `-Xms` — начальный размер heap.
- `-Xmx` — максимальный размер heap.

### Stack и heap на примере

```java
static void foo() {
    int x = 10;              // примитив в stack frame (упрощённо)
    String s = new String("hi"); // ссылка в stack frame, объект String в heap
}
```

---

## Class loading

Загрузка класса обычно происходит лениво (при первом активном использовании).

### Этапы

1. **Loading** — поиск байт-кода и создание представления класса.
2. **Linking**
   - Verification (проверка байт-кода)
   - Preparation (память под static поля, значения по умолчанию)
   - Resolution (разрешение ссылок, может быть ленивым)
3. **Initialization** — выполнение static-инициализаторов и присваивание static полей.

### ClassLoader-иерархия (типично)

- **Bootstrap ClassLoader** — базовые классы Java (core).
- **Platform ClassLoader** (раньше extension) — платформенные модули/библиотеки.
- **Application ClassLoader** — классы приложения (classpath/module path).

Можно создавать пользовательские classloader'ы (плагины, контейнеры, hot reload).

### Когда класс инициализируется (примеры)

- создание экземпляра (`new`);
- обращение к static полю/методу (в определённых случаях);
- рефлексия с инициализацией.

---

## JIT-компиляция

JVM обычно стартует с интерпретации, а потом оптимизирует горячий код.

### Почему так

- быстрый старт (не нужно компилировать всё заранее);
- оптимизация на основе реального профиля выполнения (profile-guided optimizations).

### C1 и C2 (HotSpot, концептуально)

- **C1** — быстрее компилирует, базовые оптимизации.
- **C2** — дольше компилирует, но даёт более агрессивные оптимизации.
- Tiered compilation (часто по умолчанию) сочетает оба подхода.

### Примеры оптимизаций

- inlining методов;
- escape analysis (иногда объект может не аллоцироваться в heap);
- loop optimizations;
- dead code elimination.

**Нюанс:** микробенчмарки на Java легко сделать неправильно (JIT, warmup). Для серьёзных замеров используют JMH.

---

## GC (Garbage Collection)

GC освобождает объекты в heap, которые стали **недостижимыми**.

### Достижимость (упрощённо)

GC стартует от GC roots:
- локальные переменные в стеке активных потоков;
- static поля загруженных классов;
- активные JNI references и др.

Если до объекта нет пути от roots — он может быть собран.

### Поколенческая гипотеза

Большинство объектов живут недолго. Поэтому heap делят на young/old:
- young собирается часто и быстро;
- выжившие объекты "promote" в old.

### Популярные коллекторы (basics)

| GC | Цель | Комментарий |
|---|---|---|
| **Serial** | простота | однопоточный, для маленьких приложений/тестов |
| **Parallel** | throughput | несколько потоков на сборку |
| **G1** | баланс latency/throughput | часто default; делит heap на регионы |
| **ZGC** | низкие паузы | для больших heap и низкой latency |
| **Shenandoah** | низкие паузы | тоже low-pause подход |

### Stop-The-World (STW)

Некоторые этапы GC требуют паузы потоков приложения (STW). Современные GC стараются уменьшать длительность и влияние пауз.

### Что можно и нельзя "контролировать"

- Можно настраивать heap и выбирать GC (`-XX:+UseG1GC`, `-XX:+UseZGC` и т.д.).
- Нельзя детерминированно "освободить вот этот объект сейчас" из обычного кода.
- `System.gc()` — только подсказка JVM; полагаться нельзя.

---

## Утечки памяти в Java

В Java "утечка" обычно означает: объект больше не нужен логически, но всё ещё достижим из roots.

### Типичные причины

- статические коллекции/кеши без ограничений;
- listeners/callbacks, на которые забыли отписаться;
- `ThreadLocal` в пулах потоков без `remove()`;
- не закрытые ресурсы (хотя это чаще leak дескрипторов/внешних ресурсов);
- долгоживущие сессии/очереди, которые только растут.

```java
import java.util.*;

public class LeakExample {
    private static final List<byte[]> CACHE = new ArrayList<>();

    public static void add(byte[] data) {
        CACHE.add(data); // никогда не очищается
    }
}
```

### Как предотвращать

- ограничивать кеши (size/TTL), использовать слабые ссылки при необходимости;
- закрывать ресурсы (`try-with-resources`);
- чистить `ThreadLocal`;
- следить за метриками heap и профилировать.

---

## Reference types

В `java.lang.ref` есть специальные типы ссылок.

| Тип | Когда объект может быть собран GC | Типичный кейс |
|---|---|---|
| **Strong** (обычная ссылка) | пока достижим по strong-ссылке — нет | обычный код |
| **SoftReference** | при нехватке памяти (по решению GC) | memory-sensitive cache |
| **WeakReference** | при ближайшей подходящей сборке, если нет strong/soft | `WeakHashMap`, ассоциации без удержания |
| **PhantomReference** | после финализации/готовности к reclaim (спец. обработка) | post-mortem cleanup через ReferenceQueue |

```java
import java.lang.ref.WeakReference;

Object obj = new Object();
WeakReference<Object> ref = new WeakReference<>(obj);
obj = null; // strong-ссылка убрана
// ref.get() может стать null после GC
```

`WeakHashMap` полезен, когда ключи должны жить только пока на них есть обычные ссылки.

---

## Профилирование и диагностика (basics)

### JDK tools

| Инструмент | Для чего |
|---|---|
| `jps` | список Java-процессов |
| `jcmd` | универсальная команда для JVM (heap dump, flags, JFR) |
| `jstack` | thread dump (deadlock, зависшие потоки) |
| `jmap` | heap dump / инфо о heap (осторожно на проде) |
| `jstat` | статистика GC/class loading |
| `jfr` (Java Flight Recorder) | низко-овергедная запись событий JVM |

Примеры:

```bash
jps
jcmd <pid> GC.heap_info
jcmd <pid> Thread.print
jcmd <pid> JFR.start duration=60s filename=recording.jfr
```

### Что смотреть при проблемах

- **Высокий CPU**: thread dump, hot methods, JFR/profiler.
- **Память растёт**: heap dump, доминирующие объекты, пути удержания (GC roots).
- **Долгие паузы**: GC logs/JFR, размер heap, выбор GC.
- **Deadlock**: `jstack` / `jcmd Thread.print` часто показывает блокировки.

---

## Подводные камни

- `StackOverflowError` обычно из-за бесконечной/слишком глубокой рекурсии.
- `OutOfMemoryError` бывает разный (`heap space`, `Metaspace`, `unable to create native thread`) — причина и лечение разные.
- `System.gc()` не гарантия сборки.
- Ссылки на объекты в static коллекциях живут весь срок жизни класса/класслоадера.
- Профилирование в проде нужно делать аккуратно (overhead, размер дампов).

---

## Вопросы для самопроверки

1. Чем stack отличается от heap?
2. Что хранится в Metaspace?
3. Что делает classloader и какие есть этапы загрузки класса?
4. Зачем JVM нужен JIT, если уже есть интерпретатор?
5. Как GC понимает, что объект можно удалить?
6. Чем G1 отличается по цели от ZGC (на высоком уровне)?
7. Почему в Java возможны "утечки памяти" при наличии GC?
8. Чем `WeakReference` отличается от `SoftReference`?

[Далее: Concurrency и сборка →](./04-concurrency-build.md)
