# Java — Коллекции и Generics

[← К хабу Java](../index.md) · [← Базовый синтаксис и ООП](./01-basics-oop.md)

## Содержание

- [Collections Framework](#collections-framework)
- [List / Set / Map / Queue](#list--set--map--queue)
- [HashMap: как устроена (идея)](#hashmap-как-устроена-идея)
- [Generics, PECS, type erasure](#generics-pecs-type-erasure)
- [Comparable и Comparator](#comparable-и-comparator)
- [Stream API basics](#stream-api-basics)
- [Подводные камни](#подводные-камни)
- [Вопросы для самопроверки](#вопросы-для-самопроверки)

---

## Collections Framework

`java.util` содержит стандартные коллекции и интерфейсы.

```text
Iterable
  └─ Collection
       ├─ List
       ├─ Set
       │    └─ SortedSet / NavigableSet
       └─ Queue / Deque

Map (отдельная иерархия, не Collection)
  └─ SortedMap / NavigableMap
```

Основные реализации:

| Интерфейс | Реализации | Для чего |
|---|---|---|
| `List` | `ArrayList`, `LinkedList` | упорядоченный список, дубликаты разрешены |
| `Set` | `HashSet`, `LinkedHashSet`, `TreeSet` | уникальные элементы |
| `Map` | `HashMap`, `LinkedHashMap`, `TreeMap`, `ConcurrentHashMap` | пары ключ-значение |
| `Queue/Deque` | `ArrayDeque`, `LinkedList`, `PriorityQueue` | очередь/стек/приоритетная очередь |

---

## List / Set / Map / Queue

### List

```java
import java.util.*;

List<String> names = new ArrayList<>();
names.add("Ann");
names.add("Bob");
names.add("Ann"); // дубликат OK
System.out.println(names.get(0)); // Ann
System.out.println(names);         // [Ann, Bob, Ann]
```

| Реализация | Доступ по индексу | Вставка в середину | Когда брать |
|---|---|---|---|
| `ArrayList` | O(1) | O(n) | почти всегда по умолчанию |
| `LinkedList` | O(n) | O(1) если есть итератор/узел | редко; обычно хуже по памяти/CPU cache |

### Set

```java
Set<String> tags = new HashSet<>();
tags.add("java");
tags.add("sql");
tags.add("java");
System.out.println(tags.contains("java")); // true
System.out.println(tags.size());            // 2
```

| Реализация | Порядок | Поиск/вставка | Когда брать |
|---|---|---|---|
| `HashSet` | нет гарантий | O(1) среднее | уникальность, быстрый contains |
| `LinkedHashSet` | порядок вставки | O(1) среднее | уникальность + стабильный порядок |
| `TreeSet` | сортировка | O(log n) | отсортированное множество / диапазоны |

### Map

```java
Map<String, Integer> freq = new HashMap<>();
freq.put("a", 1);
freq.put("b", 2);
freq.put("a", freq.get("a") + 1); // ручное обновление
freq.merge("b", 1, Integer::sum);  // удобнее

System.out.println(freq.get("a"));             // 2
System.out.println(freq.getOrDefault("x", 0)); // 0
```

| Реализация | Порядок | Поиск/вставка | Особенность |
|---|---|---|---|
| `HashMap` | нет | O(1) среднее | стандартный выбор |
| `LinkedHashMap` | вставка/access order | O(1) среднее | можно сделать LRU-like |
| `TreeMap` | сортировка ключей | O(log n) | диапазоны, `floorKey/ceilingKey` |
| `ConcurrentHashMap` | нет | O(1) среднее | потокобезопасная альтернатива HashMap |

### Queue / Deque

```java
Deque<String> stack = new ArrayDeque<>();
stack.push("first");
stack.push("second");
System.out.println(stack.pop()); // second

Queue<String> queue = new ArrayDeque<>();
queue.offer("a");
queue.offer("b");
System.out.println(queue.poll()); // a

PriorityQueue<Integer> pq = new PriorityQueue<>();
pq.add(30); pq.add(10); pq.add(20);
System.out.println(pq.poll()); // 10 (минимальный по умолчанию)
```

**Совет:** для стека и очереди обычно предпочитайте `ArrayDeque` вместо `Stack`/`LinkedList`.

---

## HashMap: как устроена (идея)

`HashMap` хранит элементы в массиве бакетов.

Упрощённый алгоритм `put(key, value)`:
1. Вычислить `hashCode()` ключа.
2. Преобразовать hash в индекс бакета.
3. Если бакет пуст — положить запись.
4. Если не пуст — пройти по элементам бакета и сравнить ключ через `==` и `equals()`.
5. Если ключ найден — заменить значение; если нет — добавить.
6. Если заполненность выше порога (`capacity * loadFactor`) — сделать resize/rehash.

```text
index = hash(key) % table.length  (упрощённо)
```

### Коллизии

Коллизия — разные ключи попали в один бакет.
- раньше: список в бакете;
- современная Java: при большом числе коллизий бакет может стать деревом (для сравнимых ключей), что улучшает worst-case.

### Почему важны equals/hashCode

```java
import java.util.*;

class BadKey {
    String id;
    BadKey(String id) { this.id = id; }
    public boolean equals(Object o) {
        return o instanceof BadKey k && Objects.equals(id, k.id);
    }
    // hashCode НЕ переопределён
}

Map<BadKey, String> map = new HashMap<>();
map.put(new BadKey("A"), "value");
System.out.println(map.get(new BadKey("A"))); // вероятно null
```

Правило: **равные по equals объекты обязаны иметь одинаковый hashCode**.

### Mutable ключи — опасно

```java
Map<List<String>, String> map = new HashMap<>();
List<String> key = new ArrayList<>(List.of("a"));
map.put(key, "value");
key.add("b"); // hashCode/equals изменились
System.out.println(map.get(key)); // может быть null
```

Используйте immutable-ключи (`String`, `Integer`, record с immutable полями).

---

## Generics, PECS, type erasure

### Зачем generics

```java
List<String> names = new ArrayList<>();
names.add("Ann");
// names.add(1); // compile-time ошибка
String first = names.get(0); // без cast
```

### Generic-класс и метод

```java
class Box<T> {
    private final T value;
    Box(T value) { this.value = value; }
    T get() { return value; }
}

static <T> T first(List<T> list) {
    return list.get(0);
}
```

### Ограничения (bounds)

```java
static <T extends Number> double doubleValue(T n) {
    return n.doubleValue();
}
```

`T extends Number` означает "Number или его подкласс".

### Инвариантность

```java
List<Integer> ints = List.of(1, 2);
// List<Number> nums = ints; // НЕ компилируется
```

Generics в Java инвариантны. Для гибкости используют wildcards.

### PECS: Producer Extends, Consumer Super

```java
static double sum(List<? extends Number> nums) { // producer: читаем числа
    double s = 0;
    for (Number n : nums) s += n.doubleValue();
    return s;
}

static void addInts(List<? super Integer> target) { // consumer: пишем Integer
    target.add(1);
    target.add(2);
}
```

| Wildcard | Можно читать как | Можно писать | Когда |
|---|---|---|---|
| `? extends T` | `T` | почти нельзя (кроме null) | источник данных (producer) |
| `? super T` | `Object` | `T` и подклассы | приёмник данных (consumer) |
| `?` | `Object` | только null | неизвестный тип |

### Type erasure

Параметры generic-типов стираются в runtime.

Следствия:
- нельзя `new T()`;
- нельзя `new List<String>[10]`;
- нельзя `instanceof List<String>`;
- нельзя перегрузить методы только по generic-параметру.

```java
List<String> a = List.of("x");
List<Integer> b = List.of(1);
System.out.println(a.getClass() == b.getClass()); // true
```

---

## Comparable и Comparator

### Comparable — естественный порядок

```java
public record Person(String name, int age) implements Comparable<Person> {
    @Override
    public int compareTo(Person other) {
        return Integer.compare(this.age, other.age);
    }
}
```

### Comparator — внешний/кастомный порядок

```java
import java.util.*;

List<Person> people = new ArrayList<>(List.of(
    new Person("Ann", 30),
    new Person("Bob", 20)
));

people.sort(Comparator.comparing(Person::name));
people.sort(Comparator.comparingInt(Person::age).reversed());
```

| Интерфейс | Где задаётся | Метод | Сколько вариантов сортировки |
|---|---|---|---|
| `Comparable<T>` | внутри класса | `compareTo` | один "естественный" |
| `Comparator<T>` | снаружи | `compare` | сколько нужно |

**Ловушка:** `compareTo` должен быть согласован с бизнес-смыслом и, желательно, с `equals` (особенно для `TreeSet/TreeMap`).

---

## Stream API basics

Stream — декларативная обработка данных (не коллекция и не хранит элементы сам по себе).

```java
import java.util.*;
import java.util.stream.*;

List<String> names = List.of("Ann", "Bob", "Alice", "Ben");

List<String> result = names.stream()
    .filter(n -> n.startsWith("A"))   // промежуточная операция
    .map(String::toUpperCase)          // промежуточная
    .sorted()                          // промежуточная
    .toList();                         // терминальная

System.out.println(result); // [ALICE, ANN]
```

### Промежуточные и терминальные

| Тип | Примеры | Особенность |
|---|---|---|
| Intermediate | `filter`, `map`, `flatMap`, `sorted`, `distinct`, `limit` | ленивые |
| Terminal | `collect`, `toList`, `forEach`, `count`, `findFirst`, `reduce` | запускают обработку |

### Частые операции

```java
int sum = List.of(1, 2, 3, 4).stream()
    .filter(x -> x % 2 == 0)
    .mapToInt(x -> x)
    .sum(); // 6

Map<Integer, List<String>> byLen = List.of("a", "bb", "cc").stream()
    .collect(Collectors.groupingBy(String::length));
```

### Когда stream уместен

- преобразование/фильтрация/агрегация коллекций;
- читаемый pipeline.

Когда осторожно:
- очень простые циклы (for может быть яснее);
- сложная отладка;
- побочные эффекты внутри `map/filter` (плохо);
- параллельные stream без понимания нагрузки/источника.

---

## Подводные камни

- `Arrays.asList(...)` возвращает список фиксированного размера (нельзя `add/remove`).
- `List.of(...)` / `Map.of(...)` — immutable коллекции.
- `ConcurrentModificationException` при модификации коллекции во время foreach (кроме безопасных случаев/итератора).
- `HashMap` с mutable-ключами ломает поиск.
- `PriorityQueue` не гарантирует сортированный обход при `forEach/iterator` — порядок гарантирует `poll()`.
- Stream нельзя переиспользовать после терминальной операции.

```java
List<String> list = new ArrayList<>(List.of("a", "b"));
Iterator<String> it = list.iterator();
while (it.hasNext()) {
    if (it.next().equals("a")) it.remove(); // безопасное удаление
}
```

---

## Вопросы для самопроверки

1. Когда выбрать `ArrayList`, а когда `LinkedList`?
2. В чём разница `HashSet`, `LinkedHashSet`, `TreeSet`?
3. Как `HashMap` находит элемент?
4. Почему нельзя менять ключ после вставки в `HashMap`?
5. Что такое PECS?
6. Что такое type erasure и какие ограничения оно даёт?
7. Чем `Comparable` отличается от `Comparator`?
8. Чем промежуточные операции stream отличаются от терминальных?

[Далее: JVM, память, GC →](./03-jvm-memory-gc.md)
