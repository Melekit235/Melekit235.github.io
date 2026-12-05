# 04. Инструкции, ветвления, циклы

## Базовые инструкции

### Перемещение данных

```asm
mov rax, rbx        ; копирование
mov rax, [rbx]      ; загрузка из памяти
mov [rbx], rax      ; запись в память
lea rax, [rbx+4]    ; адрес
movzx rax, byte ptr [rbx] ; zero-extend
movsx rax, byte ptr [rbx] ; sign-extend
```

### Арифметика

```asm
add rax, rbx
sub rax, 5
inc rax
dec rax
imul rax, rbx       ; signed multiply
mul rbx             ; unsigned: RDX:RAX = RAX * RBX
idiv rcx            ; signed divide: RAX=quotient, RDX=remainder (делит RDX:RAX)
xor edx, edx        ; обнулить RDX перед div
```

Ловушка: перед `div/idiv` обычно нужно подготовить `RDX`.

### Логика и биты

```asm
and rax, rbx
or  rax, 0xff
xor rax, rax        ; быстрый ноль
not rax
shl rax, 2          ; сдвиг влево
shr rax, 1          ; логический вправо
sar rax, 1          ; арифметический вправо (сохраняет знак)
```

### Сравнение

```asm
cmp rax, 10   ; flags = rax - 10
test rax, rax ; flags = rax & rax (проверка на ноль)
```

## Ветвления

```asm
cmp eax, ebx
je  equal      ; ZF==1
jne not_equal  ; ZF==0
jg  greater    ; signed >
jl  less       ; signed <
ja  above      ; unsigned >
jb  below      ; unsigned <
jge ge_signed
jbe be_unsigned
jmp label      ; безусловный
```

### if/else

```c
if (a == b) x = 1; else x = 2;
```

```asm
    cmp eax, ebx
    jne .else
    mov ecx, 1
    jmp .end
.else:
    mov ecx, 2
.end:
```

## Циклы

### while

```c
while (i < n) { sum += i; i++; }
```

```asm
    xor eax, eax      ; sum
    xor ecx, ecx      ; i
.loop:
    cmp ecx, edx      ; i < n
    jge .done
    add eax, ecx
    inc ecx
    jmp .loop
.done:
```

### for

`for (init; cond; step) body` = `init; while(cond){body; step;}`

## Функции и стековые инструкции

```asm
push rbp
pop rbp
call foo
ret
leave   ; mov rsp, rbp; pop rbp
```

## Полезные идиомы

```asm
xor eax, eax      ; eax = 0 (короче, чем mov eax,0)
test rax, rax     ; проверка на 0
cmp rax, 0        ; тоже проверка (обычно хуже по размеру)
imul rax, rax, 5  ; rax = rax * 5
```

## Мини-шпаргалка signed/unsigned jumps

| Условие | Signed | Unsigned |
|---|---|---|
| == | je/jz | je/jz |
| != | jne/jnz | jne/jnz |
| < | jl/jnge | jb/jnae |
| <= | jle/jng | jbe/jna |
| > | jg/jnle | ja/jnbe |
| >= | jge/jnl | jae/jnb |

Ловушка: использовать `jl` для адресов/размеров (unsigned) — баг.
