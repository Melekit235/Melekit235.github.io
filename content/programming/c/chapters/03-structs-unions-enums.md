# 03 — Структуры, union, enum

[← 02 — Указатели и память](./02-pointers-memory.md) · [К индексу C](../index.md) · [Далее: 04 — Файлы, ошибки, сборка →](./04-files-errors-build.md)

## Содержание
- `struct`
- `typedef`
- `union`
- `enum`
- Битовые поля
- Flexible array member (FAM)
- Сериализация и packed-структуры (осторожно)
- Указатели на функции в структурах

---

## 1. `struct`

Структура — составной тип, объединяющий поля (возможно разных типов) в один объект.

```c
#include <stdio.h>
#include <string.h>

struct Point {
    int x;
    int y;
};

int main(void) {
    struct Point p1 = {10, 20};          // инициализация по порядку
    struct Point p2 = {.y = 5, .x = 3};   // designated initializers (C99)
    struct Point p3 = p1;                 // копирование по значению (побайтово)

    p1.x = 42;
    printf("%d %d\n", p2.x, p2.y); // 3 5
    printf("%d %d\n", p3.x, p3.y); // 10 20 (копия независима)

    struct Point *pp = &p1;
    printf("%d\n", pp->x); // то же, что (*pp).x
    return 0;
}
```

### Копирование и сравнение
- Присваивание `a = b` копирует структуру целиком (включая padding-байты — но полагаться на них нельзя).
- Оператор `==` для структур **не работает**. Сравнивай по полям или через `memcmp` (осторожно: padding может быть разным).

```c
struct Point a = {1,2}, b = {1,2};
/* if (a == b) {} */ // ошибка компиляции
if (a.x == b.x && a.y == b.y) { /* OK */ }
```

### Вложенные структуры
```c
struct Rect {
    struct Point top_left;
    struct Point bottom_right;
};

struct Rect r = {{0, 10}, {20, 0}};
printf("%d\n", r.top_left.x);
```

### Указатель на самого себя (self-reference)
Структура не может содержать экземпляр самой себя, но может содержать указатель на свой тип — основа списков/деревьев.

```c
struct Node {
    int value;
    struct Node *next; // OK
    /* struct Node self; */ // ошибка: неполный тип
};
```

### Неполные типы и forward declaration
```c
struct Node; // forward declaration

struct Node {
    struct Node *next;
};
```

Полезно для взаимных ссылок и сокрытия реализации (opaque pointer).

---

## 2. `typedef`

`typedef` создаёт псевдоним типа.

```c
typedef unsigned long ulong;
typedef struct Point Point; // теперь можно писать Point вместо struct Point

struct Point { int x, y; };
Point p = {1,2};
```

### Идиоматичные варианты
```c
/* 1. typedef сразу */
typedef struct {
    int x, y;
} Point;

/* 2. с именем тега (нужно для self-reference) */
typedef struct Node {
    int value;
    struct Node *next;
} Node;

/* 3. указательный тип (используй осторожно) */
typedef struct Node *NodePtr; // скрывает факт, что это указатель — спорно
```

**Совет:** не прячь указатель за `typedef` без веской причины — `Node *p` читается честнее, чем `NodePtr p`.

### `typedef` vs `#define`
```c
typedef char* Str;
Str a, b; // a — char*, b — char* (оба указатели)

#define Str2 char*
Str2 c, d; // c — char*, d — char (!). Макрос — текстовая подстановка.
```

---

## 3. `union`

`union` — объект, в котором все члены **разделяют одну и ту же память**. Размер union — размер самого большого члена (с учётом выравнивания).

```c
#include <stdio.h>
#include <stdint.h>

union Word {
    uint32_t u32;
    uint8_t  bytes[4];
};

int main(void) {
    union Word w;
    w.u32 = 0x11223344;
    printf("%02x %02x %02x %02x\n", w.bytes[0], w.bytes[1], w.bytes[2], w.bytes[3]);
    // порядок зависит от endianness!
    return 0;
}
```

### Когда использовать
- Экономия памяти, когда одновременно активен только один вариант (variant).
- Интерпретация одного представления как другого (с оговорками).
- Tagged union (дискриминированное объединение).

### Tagged union — безопасный паттерн
```c
#include <stdio.h>

typedef enum { VAL_INT, VAL_DOUBLE, VAL_STR } ValKind;

typedef struct {
    ValKind kind;
    union {
        int i;
        double d;
        const char *s;
    } as; // именованный union-член (C11 допускает anonymous)
} Value;

void print_value(Value v) {
    switch (v.kind) {
    case VAL_INT:    printf("int: %d\n", v.i); break;
    case VAL_DOUBLE: printf("double: %f\n", v.d); break;
    case VAL_STR:    printf("str: %s\n", v.s); break;
    }
}

int main(void) {
    Value v = {.kind = VAL_INT, .as.i = 42};
    print_value(v);
    return 0;
}
```

### Важные нюансы
- В C чтение члена union, отличного от последнего записанного, формально — implementation-defined в некоторых трактовках, но на практике используется для type-punning. Стандарт разрешает читать object representation через `unsigned char`. Для переносимого type-punning используй `memcpy`.
- В C++ чтение неактивного члена union — UB (строже, чем в C).
- Запись одного члена делает остальные «неактивными».

```c
/* переносимый type-punning */
float f = 1.0f;
uint32_t bits;
memcpy(&bits, &f, sizeof bits); // OK
```

---

## 4. `enum`

`enum` — набор именованных целочисленных констант.

```c
enum Color { RED, GREEN, BLUE };        // RED=0, GREEN=1, BLUE=2
enum Http { OK = 200, NOT_FOUND = 404, ERR = 500 };
```

```c
typedef enum {
    MODE_READ  = 1 << 0,
    MODE_WRITE = 1 << 1,
    MODE_EXEC  = 1 << 2
} Mode;

Mode m = MODE_READ | MODE_WRITE; // флаги
```

### Факты для собеседования
- В C константы `enum` имеют тип `int`.
- Переменная типа `enum` в C — по сути целочисленный тип (компилятор может выбрать underlying type, но гарантируется вмещаемость).
- Нет автоматической проверки «все case обработаны» как жёсткого правила языка, но `-Wswitch` помогает.
- Enum улучшает читаемость вместо «магических чисел» и `#define`.

```c
enum State { S_INIT, S_RUN, S_DONE };

const char *state_name(enum State s) {
    switch (s) {
    case S_INIT: return "init";
    case S_RUN:  return "run";
    case S_DONE: return "done";
    }
    return "unknown"; // защита от мусорного значения
}
```

---

## 5. Битовые поля

Битовое поле позволяет задать ширину поля в битах внутри struct/union.

```c
#include <stdio.h>

struct Flags {
    unsigned int is_ready : 1;
    unsigned int error    : 1;
    unsigned int mode     : 3; // 0..7
    unsigned int reserved : 27;
};

int main(void) {
    struct Flags f = {0};
    f.is_ready = 1;
    f.mode = 5;
    printf("%u %u\n", f.is_ready, f.mode);
    printf("%zu\n", sizeof(struct Flags)); // обычно 4
    return 0;
}
```

### Ограничения (частые вопросы)
- Раскладка битовых полей **implementation-defined** (порядок бит, выравнивание, пересечение границ слов).
- Нельзя взять адрес битового поля (`&f.mode` — ошибка).
- Переносимость бинарного представления между компиляторами/архитектурами — под вопросом.
- Для протоколов/регистров надёжнее явные маски и сдвиги.

```c
/* переносимая альтернатива */
#define MODE_MASK  0x7u
#define MODE_SHIFT 2u
unsigned pack_mode(unsigned v) { return (v & MODE_MASK) << MODE_SHIFT; }
unsigned unpack_mode(unsigned reg) { return (reg >> MODE_SHIFT) & MODE_MASK; }
```

---

## 6. Flexible Array Member (FAM, C99)

Последний член структуры может быть массивом без размера — «гибкий» хвост.

```c
#include <stdlib.h>
#include <string.h>
#include <stdio.h>

typedef struct {
    size_t len;
    char   data[]; // FAM: должен быть последним
} Buffer;

Buffer *buf_create(const char *s) {
    size_t n = strlen(s) + 1;
    Buffer *b = malloc(sizeof(*b) + n); // память под структуру + данные
    if (!b) return NULL;
    b->len = n;
    memcpy(b->data, s, n);
    return b;
}

int main(void) {
    Buffer *b = buf_create("hello");
    if (!b) return 1;
    printf("%s (%zu)\n", b->data, b->len);
    free(b);
    return 0;
}
```

### Правила
- FAM должен быть последним полем.
- В структуре должен быть хотя бы ещё один именованный член до FAM.
- `sizeof(struct)` не включает FAM.
- Нельзя создавать массив таких структур (элементы должны быть фиксированного размера).
- Память выделяется вручную: `sizeof(struct) + нужный_размер`.

**Зачем:** один аллокаций вместо двух (структура + отдельный буфер), лучшая локальность кэша.

---

## 7. Сериализация и packed-структуры (осторожно)

### Наивная сериализация «записать struct на диск»
```c
struct Header {
    uint32_t magic;
    uint16_t version;
    uint16_t flags;
};

/* ПЛОХО для переносимого формата: */
fwrite(&h, sizeof(h), 1, f);
```

Проблемы:
- **Padding** — в файле окажутся мусорные/неопределённые байты.
- **Endianness** — порядок байтов разный на LE/BE.
- **Размеры типов** и выравнивание могут отличаться.
- **Версионность/совместимость**.

### Что делать правильно
- Сериализовать поля по одному в фиксированном порядке и формате.
- Фиксировать endianness (обычно network byte order / big-endian) или явно выбирать.
- Использовать типы фиксированной ширины (`uint32_t`).

```c
#include <stdint.h>
#include <stdio.h>

void write_u32_be(FILE *f, uint32_t v) {
    unsigned char b[4] = {
        (unsigned char)(v >> 24),
        (unsigned char)(v >> 16),
        (unsigned char)(v >> 8),
        (unsigned char)(v)
    };
    fwrite(b, 1, 4, f);
}
```

### Packed структуры
Иногда используются для отображения на бинарный протокол/аппаратный регистр, но:
- не переносимы;
- могут вызывать невыровненный доступ;
- лучше всё равно парсить/собирать байты явно.

```c
#pragma pack(push, 1)
struct PackedHeader {
    uint16_t type;
    uint32_t len;
};
#pragma pack(pop)
```

На интервью хороший ответ: «packed можно, но я предпочту явную сериализацию — так нет проблем с endianness, padding и выравниванием».

---

## 8. Указатели на функции в структурах

В C нет методов, но можно хранить указатели на функции в struct — это основа полиморфизма в C (vtable-подход).

```c
#include <stdio.h>

typedef struct {
    const char *name;
    int (*area)(void *self);
    void (*destroy)(void *self);
} ShapeOps;

typedef struct {
    const ShapeOps *ops;
    int w, h;
} Rect;

static int rect_area(void *self) {
    Rect *r = (Rect*)self;
    return r->w * r->h;
}
static void rect_destroy(void *self) { (void)self; /* ничего, если на стеке */ }

static const ShapeOps RECT_OPS = {"rect", rect_area, rect_destroy};

int main(void) {
    Rect r = {&RECT_OPS, 3, 4};
    printf("%s area=%d\n", r.ops->name, r.ops->area(&r));
    return 0;
}
```

### Зачем это нужно
- Полиморфные интерфейсы в C (драйверы, плагины, файловые системы).
- Таблицы обработчиков.
- Подменяемое поведение в тестах.

### Подводные камни
- Нет безопасности типов (придётся кастовать `void*`).
- Нужно вручную следить за соглашениями владения.
- Ошибка в сигнатуре/касте — UB.

---

## Частые ошибки

1. Сравнивать структуры через `==` (не компилируется) или через `memcmp` без учёта padding.
2. Возвращать из функции указатель на локальную структуру.
3. Забывать про endianness/padding при сериализации.
4. Использовать битовые поля для переносимого бинарного формата.
5. Читать неактивный член union для type-punning вместо `memcpy`.
6. Путать `.` и `->`.

## Практика
- Реализуй tagged union для JSON-value (null/bool/number/string).
- Сделай «объект» в C с vtable (две реализации одного интерфейса).
- Напиши функцию сериализации заголовка в big-endian байты.

Дальше: [04 — Файлы, ошибки, сборка](./04-files-errors-build.md)
