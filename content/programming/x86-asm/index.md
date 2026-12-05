# Ассемблер x86 / x86-64

Краткий, но практичный курс для понимания низкоуровневого выполнения программ: регистры, память, стек, вызовы функций, дизассемблирование. Полезно для C/C++, reverse engineering, отладки, понимания ABI.

## Главы

1. [Базовый синтаксис и регистры](chapters/01-registers-syntax.md)
2. [Память, стек и адресация](chapters/02-memory-stack-addressing.md)
3. [Вызов функций, ABI и фреймы](chapters/03-calling-conventions.md)
4. [Инструкции, ветвления, циклы](chapters/04-instructions-control-flow.md)
5. [Практика: дизассемблер, отладка, интервью](chapters/05-debugging-interview.md)

## Быстрый ориентир

| Тема | Что знать |
|---|---|
| Регистры | RAX/RBX/RCX/RDX/RSI/RDI/RBP/RSP/R8-R15, RIP, RFLAGS |
| Синтаксис | Intel vs AT&T |
| Стек | растёт вниз, `push/pop/call/ret` |
| ABI | SysV AMD64 (Linux) vs Microsoft x64 (Windows) |
| Отладка | `objdump`, `gdb`, `x64dbg`, Compiler Explorer |

## Минимальный пример (x86-64, Linux, NASM)

```asm
global _start
section .text
_start:
    mov rax, 60      ; sys_exit
    mov rdi, 0       ; code
    syscall
```

Сборка:

```bash
nasm -f elf64 hello.asm -o hello.o
ld hello.o -o hello
./hello
```
