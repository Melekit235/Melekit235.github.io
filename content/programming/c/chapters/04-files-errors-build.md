# 04 — Файлы, ошибки, сборка

[← 03 — Структуры, union, enum](./03-structs-unions-enums.md) · [К индексу C](../index.md) · [Далее: 05 — Вопросы на собеседовании →](./05-interview.md)

## Содержание
- Этапы компиляции
- Команды gcc/clang
- Статические и разделяемые библиотеки
- Минимальный Makefile
- Заголовки, include guards, `#pragma once`
- `errno` / `perror` / `strerror`
- Файловый I/O (`stdio`)
- `argc` / `argv`

---

## 1. Этапы компиляции

Компиляция C-программы — это конвейер из четырёх этапов.

```
main.c
  │  (1) Препроцессор: #include, #define, #if, удаление комментариев
  ▼
main.i  (preprocessed C)
  │  (2) Компилятор: синтаксис/семантика, оптимизации
  ▼
main.s  (ассемблер)
  │  (3) Ассемблер: машинный код
  ▼
main.o  (object file)
  │  (4) Линкер: склейка объектников и библиотек, разрешение символов
  ▼
app (executable / shared lib)
```

### Что делает каждый этап

| Этап | Вход → Выход | Типичные ошибки |
|---|---|---|
| Препроцессинг | `.c` → `.i` | missing include, macro errors, `#error` |
| Компиляция | `.i` → `.s` | синтаксис, типы, warnings |
| Ассемблирование | `.s` → `.o` | редко вручную |
| Линковка | `.o` + libs → бинарь | undefined reference, multiple definition |

**Translation unit (TU)** — один `.c` файл после препроцессинга (со всеми включёнными заголовками). Компилятор обрабатывает каждый TU отдельно.

---

## 2. Команды gcc/clang

```bash
# Один файл — собрать и слинковать
gcc -std=c11 -Wall -Wextra -Wpedantic -O2 main.c -o app

# Посмотреть этапы по отдельности
gcc -E main.c -o main.i      # только препроцессор
gcc -S main.c -o main.s      # до ассемблера
gcc -c main.c -o main.o      # до объектного файла
gcc main.o util.o -o app     # только линковка

# Несколько файлов
gcc -c main.c -o main.o
gcc -c util.c -o util.o
gcc main.o util.o -o app

# Отладка + санитайзеры
gcc -std=c11 -g -O0 -Wall -Wextra -Wpedantic -fsanitize=address,undefined main.c util.c -o app

# Определить макрос
gcc -DDEBUG -DVERSION=2 main.c -o app

# Добавить путь к заголовкам и библиотекам
gcc -I./include -L./lib main.c -lmylib -o app
```

### Важные флаги

| Флаг | Зачем |
|---|---|
| `-std=c11` | стандарт языка |
| `-Wall -Wextra -Wpedantic` | предупреждения (включай всегда) |
| `-Werror` | превращать предупреждения в ошибки (CI) |
| `-g` | отладочные символы |
| `-O0/-O2/-O3/-Os` | уровень оптимизации |
| `-c` | компилировать без линковки |
| `-I<dir>` | путь поиска заголовков |
| `-L<dir>` | путь поиска библиотек |
| `-l<name>` | линковать библиотеку `libname` |
| `-DNAME=VAL` | определить макрос |
| `-fPIC` | позиционно-независимый код (для shared lib) |
| `-shared` | собрать shared library |

> Порядок `-l` имеет значение при линковке статических библиотек: библиотеки указывают после объектников, которые их используют.

---

## 3. Статические и разделяемые библиотеки

### Статическая библиотека (`.a` / `.lib`)
Архив объектных файлов. Код вшивается в исполняемый файл на этапе линковки.

```bash
gcc -c mathx.c -o mathx.o
gcc -c util.c  -o util.o
ar rcs libmylib.a mathx.o util.o

# использование
gcc main.c -L. -lmylib -o app
```

Плюсы: один бинарь, нет runtime-зависимости. Минусы: размер, обновление требует перелинковки.

### Разделяемая библиотека (`.so` / `.dll` / `.dylib`)
Подгружается при запуске (или динамически).

```bash
# Linux
gcc -fPIC -c mathx.c -o mathx.o
gcc -shared -o libmylib.so mathx.o
gcc main.c -L. -lmylib -o app
# запуск (если lib не в системном пути):
LD_LIBRARY_PATH=. ./app
```

Плюсы: экономия памяти, обновление без перелинковки. Минусы: dependency hell, ABI-совместимость.

### Заголовок + реализация
```c
/* mathx.h */
#ifndef MATHX_H
#define MATHX_H
int add(int a, int b);
#endif
```
```c
/* mathx.c */
#include "mathx.h"
int add(int a, int b) { return a + b; }
```
```c
/* main.c */
#include <stdio.h>
#include "mathx.h"
int main(void) { printf("%d\n", add(2,3)); }
```

---

## 4. Минимальный Makefile

```makefile
CC      := gcc
CFLAGS  := -std=c11 -Wall -Wextra -Wpedantic -g
LDFLAGS :=
LDLIBS  :=

SRC := main.c util.c
OBJ := $(SRC:.c=.o)
BIN := app

all: $(BIN)

$(BIN): $(OBJ)
	$(CC) $(LDFLAGS) -o $@ $^ $(LDLIBS)

%.o: %.c
	$(CC) $(CFLAGS) -c -o $@ $<

# авто-зависимости от заголовков (gcc/clang)
-include $(OBJ:.o=.d)
%.o: %.c
	$(CC) $(CFLAGS) -MMD -MP -c -o $@ $<

clean:
	rm -f $(OBJ) $(OBJ:.o=.d) $(BIN)

.PHONY: all clean
```

> Важно: строки команд в Makefile начинаются с **табуляции**, не пробелов.

### Что стоит знать
- `$@` — цель, `$<` — первый prerequisite, `$^` — все prerequisites.
- Pattern rule `%.o: %.c` задаёт правило для любого `.c`.
- `-MMD -MP` генерирует `.d` файлы с зависимостями на заголовки — пересборка сработает при изменении `.h`.
- Для реальных проектов рассматривают CMake, Meson, Bazel.

---

## 5. Заголовки, include guards, `#pragma once`

### Проблема двойного включения
```c
/* a.h включает b.h, main.c включает a.h и b.h -> дублирование объявлений/типов */
```

### Include guard (стандартный способ)
```c
#ifndef PROJECT_UTIL_H
#define PROJECT_UTIL_H

struct Config {
    int port;
};

void load_config(struct Config *cfg);

#endif /* PROJECT_UTIL_H */
```

Имя макроса должно быть уникальным (обычно по пути файла).

### `#pragma once`
```c
#pragma once

struct Config { int port; };
void load_config(struct Config *cfg);
```

- Нестандарт, но поддерживается GCC/Clang/MSVC.
- Проще и не страдает от коллизии имён макросов.
- Есть редкие проблемы с символическими ссылками/одинаковыми файлами по разным путям.

### Правила хорошего заголовка
- В заголовке — объявления, типы, макросы, константы, `static inline` (осторожно).
- В `.c` — определения функций и глобальных переменных.
- Не определяй обычные функции в заголовке без `static inline` (иначе multiple definition при линковке).
- Включай только то, что нужно; предпочитай forward declaration, когда достаточно неполного типа.

```c
/* плохо: определение в заголовке */
// int g = 0;              // multiple definition при включении в 2 .c
// void f(void) { }        // multiple definition

/* хорошо */
extern int g;               // объявление
void f(void);               // объявление
static inline int sq(int x) { return x*x; } // inline/статическая — OK
```

---

## 6. `errno` / `perror` / `strerror`

`errno` — глобальная (thread-local в современных libc) переменная, которую многие функции системного/стандартного API устанавливают при ошибке.

```c
#include <stdio.h>
#include <errno.h>
#include <string.h>
#include <stdlib.h>

int main(void) {
    FILE *f = fopen("no_such_file.txt", "r");
    if (!f) {
        perror("fopen"); // печатает: fopen: No such file or directory
        fprintf(stderr, "errno=%d msg=%s\n", errno, strerror(errno));
        return EXIT_FAILURE;
    }
    fclose(f);
    return EXIT_SUCCESS;
}
```

### Правила
- Сбрасывай/проверяй `errno` корректно: `errno` не обнуляется успешными вызовами.
- Проверяй сначала возвращаемое значение функции, потом `errno`.
- `errno` устанавливается только при ошибке (для большинства функций).
- `perror` печатает в `stderr` текущее сообщение для `errno`.
- `strerror(errno)` возвращает строку описания.

### Пример с `strtol`
```c
#include <errno.h>
#include <stdlib.h>
#include <limits.h>
#include <stdio.h>

int parse_long(const char *s, long *out) {
    char *end = NULL;
    errno = 0;
    long v = strtol(s, &end, 10);
    if (errno == ERANGE) return -1;        // переполнение
    if (end == s || *end != '\0') return -1; // не число / мусор в конце
    *out = v;
    return 0;
}
```

Это предпочтительнее `atoi`, который не сообщает об ошибках.

---

## 7. Файловый I/O (`stdio`)

### Открытие/закрытие
```c
FILE *f = fopen("data.txt", "r");  // r, w, a, r+, w+, a+, +b для бинарного
if (!f) { perror("fopen"); return 1; }
/* ... */
if (fclose(f) != 0) { perror("fclose"); }
```

| Режим | Смысл |
|---|---|
| `"r"` | чтение, файл должен существовать |
| `"w"` | запись, обрезает/создаёт |
| `"a"` | дозапись |
| `"rb"/"wb"` | бинарный режим (важно на Windows) |
| `"r+"` | чтение и запись, файл должен существовать |

### Чтение/запись
```c
/* посимвольно / строки */
int ch = fgetc(f);              // EOF при конце/ошибке
char buf[256];
if (fgets(buf, sizeof(buf), f)) { /* читает строку, сохраняет \n если влез */ }
fputs("hello\n", f);

/* форматно */
fprintf(f, "x=%d\n", 42);
int x;
if (fscanf(f, "x=%d", &x) == 1) { /* прочитано 1 поле */ }

/* бинарно */
size_t n = fread(buf, 1, sizeof(buf), f);   // возвращает число прочитанных элементов
fwrite(buf, 1, n, out);
```

### Проверка ошибок/EOF
```c
if (ferror(f)) { /* ошибка I/O */ }
if (feof(f))   { /* конец файла */ }
```

`fgets` возвращает `NULL` и на EOF, и на ошибку — различай через `feof/ferror`.

### Позиционирование
```c
fseek(f, 0L, SEEK_END);
long size = ftell(f);
rewind(f);
```

Для больших файлов предпочитай `fseeko/ftello` (POSIX) или платформенные API.

### Типичные ошибки
- Не проверять результат `fopen/fread/fwrite/fclose`.
- Использовать `feof()` как условие цикла до чтения (классический анти-паттерн).
- Забыть `"b"` для бинарных файлов на Windows (перевод `\n`).
- Использовать `scanf("%s", buf)` без ограничения ширины — переполнение буфера.

```c
/* правильный цикл чтения строк */
char line[256];
while (fgets(line, sizeof(line), stdin)) {
    /* обработка */
}
if (ferror(stdin)) perror("read");
```

---

## 8. `argc` / `argv`

```c
#include <stdio.h>
#include <stdlib.h>

int main(int argc, char *argv[]) {
    /* argv[0] — имя программы
       argv[1]..argv[argc-1] — аргументы
       argv[argc] == NULL */
    if (argc != 3) {
        fprintf(stderr, "Usage: %s <input> <output>\n", argv[0]);
        return 2;
    }

    const char *in = argv[1];
    const char *out = argv[2];
    printf("in=%s out=%s\n", in, out);

    return EXIT_SUCCESS;
}
```

### Правила
- `argc >= 1` (обычно).
- Аргументы — строки; числа нужно парсить (`strtol/strtod`, не `atoi`).
- `main` возвращает `int`: `0`/`EXIT_SUCCESS` — успех, ненулевое/`EXIT_FAILURE` — ошибка.
- Сигнатуры: `int main(void)` или `int main(int argc, char *argv[])`.

### Простой разбор аргументов
```c
for (int i = 1; i < argc; i++) {
    if (strcmp(argv[i], "--help") == 0) { /* ... */ }
    else if (strcmp(argv[i], "-n") == 0 && i + 1 < argc) {
        long n;
        if (parse_long(argv[++i], &n) != 0) { /* ошибка */ }
    }
}
```

Для сложных CLI в реальной жизни используют `getopt` (POSIX) или библиотеки.

---

## Частые ошибки сборки

| Ошибка | Причина | Как чинить |
|---|---|---|
| `undefined reference to foo` | нет определения/не слинкована библиотека | добавить `.c`/`.o` или `-l...` |
| `multiple definition of foo` | определение в заголовке или в двух `.c` | оставить определение в одном `.c`, в `.h` только `extern` |
| `implicit declaration of function` | нет прототипа/include | включить заголовок/добавить прототип |
| `redefinition of struct` | нет include guard | добавить guard/`#pragma once` |
| `cannot find -lxxx` | библиотека не в пути | `-Lpath` или установить dev-пакет |

## Практика
- Разбей программу на `main.c`, `util.c`, `util.h` и собери вручную.
- Напиши Makefile с авто-зависимостями.
- Реализуй утилиту `cat`: читает файл из argv и печатает в stdout, ошибки через `perror`.

Дальше: [05 — Вопросы на собеседовании](./05-interview.md)
