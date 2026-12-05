# 03. Вызов функций, ABI и соглашения

## Зачем нужно соглашение о вызовах

ABI/соглашение определяет:
- где передаются аргументы (регистры/стек);
- кто чистит стек;
- какие регистры caller должен сохранять сам;
- какие регистры callee обязан восстановить;
- как возвращается результат;
- выравнивание стека.

## SysV AMD64 ABI (Linux, macOS, *BSD)

### Аргументы

| Аргумент | Регистр |
|---:|---|
| 1 | RDI |
| 2 | RSI |
| 3 | RDX |
| 4 | RCX |
| 5 | R8 |
| 6 | R9 |
| 7+ | стек (справа налево) |

Возврат: `RAX` (и `RDX` для 128-битных значений).

### Caller-saved / Callee-saved

| Тип | Регистры | Кто отвечает |
|---|---|---|
| Caller-saved (volatile) | RAX, RCX, RDX, RSI, RDI, R8-R11 | вызывающий, если значение нужно после call |
| Callee-saved (non-volatile) | RBX, RBP, R12-R15 | вызываемая функция должна восстановить |

### Red zone (SysV)

128 байт ниже RSP можно использовать leaf-функциям без `sub rsp`. Прерывания/сигналы это учитывают. В ядре/Windows red zone нет.

### Пример

```c
long add(long a, long b, long c) { return a + b + c; }
```

```asm
; a=RDI, b=RSI, c=RDX
add:
    lea rax, [rdi + rsi]
    add rax, rdx
    ret
```

## Microsoft x64 ABI (Windows)

### Аргументы

| Аргумент | Регистр |
|---:|---|
| 1 | RCX |
| 2 | RDX |
| 3 | R8 |
| 4 | R9 |
| 5+ | стек |

Возврат: `RAX`.

### Особенности Windows x64

- **Shadow space**: caller резервирует 32 байта (4 слота) на стеке для первых 4 аргументов, даже если функция их не кладёт туда.
- Стек должен быть выровнен на 16 байт перед `call`.
- Callee-saved: RBX, RBP, RDI, RSI, R12-R15, XMM6-XMM15.
- Нет red zone.

```asm
; Win64: f(a,b,c,d,e)
; RCX=a, RDX=b, R8=c, R9=d, [rsp+0x28]=e (после shadow space + return addr)
```

## Сравнение

| Свойство | SysV AMD64 | Microsoft x64 |
|---|---|---|
| Целочисл. аргументы | RDI,RSI,RDX,RCX,R8,R9 | RCX,RDX,R8,R9 |
| Shadow space | нет | 32 байта |
| Red zone | да (128 байт) | нет |
| Возврат | RAX (+RDX) | RAX |

## Как это выглядит в C

```c
int sum(int a, int b) { return a + b; }
int main() { return sum(2, 3); }
```

Идея дизассемблера:
```asm
sum:
    lea eax, [rdi+rsi]   ; SysV
    ret
main:
    mov esi, 3
    mov edi, 2
    call sum
    ret
```

## Вопросы на собеседовании

**Q: Что такое stack frame?**  
A: Область стека функции: адрес возврата, сохранённый RBP, локальные переменные, spill-слоты.

**Q: Почему функция портит мои регистры после `call`?**  
A: Caller-saved регистры вызываемая функция может менять. Сохраняй их перед call.

**Q: Что будет при неправильном выравнивании стека?**  
A: Падение на SIMD-инструкциях (`movaps`) или UB/краши в рантайме.
