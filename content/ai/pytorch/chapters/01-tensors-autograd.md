# 01. Tensors & Autograd

## 1. Tensor — базовый объект

**Tensor** — многомерный массив (скаляр, вектор, матрица, n-dim), похож на NumPy ndarray, но умеет:
- работать на GPU;
- автоматически считать градиенты (autograd);
- использоваться в нейросетях PyTorch.

```python
import torch

scalar = torch.tensor(3.14)
vector = torch.tensor([1, 2, 3])
matrix = torch.tensor([[1., 2.], [3., 4.]])

zeros = torch.zeros(2, 3)
ones = torch.ones(2, 3)
rand = torch.randn(2, 3)        # N(0,1)
ar = torch.arange(0, 6)

print(matrix.shape)   # torch.Size([2, 2])
print(matrix.dtype)   # torch.float32
print(matrix.device)  # cpu
```

### Создание тензоров

| Способ | Пример | Когда |
|---|---|---|
| Из данных | `torch.tensor([1,2])` | маленькие константы/тесты |
| Нули/единицы | `torch.zeros(2,3)` | инициализация |
| Случайный | `torch.randn(2,3)` | веса/демо |
| Как другой | `torch.zeros_like(x)` | сохранить shape/dtype/device |
| Из NumPy | `torch.from_numpy(np_arr)` | интеграция с NumPy |

`torch.tensor(...)` копирует данные; `torch.from_numpy(...)` может разделять память с NumPy (важно!).

---

## 2. Shape, dtype, device

### Shape

`shape` — форма тензора. Большинство багов в DL — это несовпадение размерностей.

```python
x = torch.randn(4, 3)      # 4 строки, 3 столбца
print(x.shape)             # torch.Size([4, 3])
print(x.ndim)              # 2

y = x.view(2, 6)           # reshape (требует совместимую память)
z = x.reshape(2, 6)        # reshape (более гибкий)
t = x.T                    # транспонирование
```

Полезные операции:
- `view/reshape` — изменить форму;
- `squeeze/unsqueeze` — убрать/добавить размерность;
- `permute/transpose` — переставить оси;
- `cat/stack` — объединение.

```python
img = torch.randn(3, 224, 224)    # C,H,W
batch = img.unsqueeze(0)          # 1,C,H,W
print(batch.shape)
```

### Dtype

`dtype` влияет на точность, память и совместимость операций.

| dtype | Тип | Где используют |
|---|---|---|
| `torch.float32` | float32 | дефолт для обучения на CPU/GPU |
| `torch.float16` | float16 | mixed precision (экономия памяти/ускорение) |
| `torch.bfloat16` | bfloat16 | training на современных GPU/TPU |
| `torch.int64` | int64 | индексы, labels для `CrossEntropyLoss` |
| `torch.bool` | bool | маски |

```python
x = torch.tensor([1, 2, 3])          # int64
y = x.to(torch.float32)
z = torch.randn(2, 2, dtype=torch.float16)
```

### Device (CPU / GPU)

Тензоры и модель должны быть на одном устройстве.

```python
device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

x = torch.randn(2, 3)
x = x.to(device)            # или x.cuda() / x.cpu()

model = MyModel().to(device)
```

Типовая ошибка:
```text
RuntimeError: Expected all tensors to be on the same device...
```
Лечится переносом и модели, и входных данных на один `device`.

---

## 3. Базовые операции и broadcasting

```python
a = torch.randn(2, 3)
b = torch.randn(2, 3)

c = a + b                 # element-wise
p = a * b                 # element-wise, НЕ матричное умножение
m = a @ b.T               # матричное умножение
s = a.sum(dim=1)          # сумма по строкам
mean = a.mean(dim=0)      # среднее по столбцам
```

### Broadcasting

PyTorch может "растягивать" размерности по правилам broadcasting (как NumPy).

```python
x = torch.ones(3, 2)
y = torch.tensor([10., 20.])  # shape (2,)
print((x + y).shape)          # (3, 2)
```

Плюс: удобно. Минус: можно скрыть баг с формой. Если размерности неожиданно "совместились", результат может быть неверным по смыслу.

---

## 4. NumPy и память

```python
import numpy as np
import torch

np_arr = np.array([1.0, 2.0])
t = torch.from_numpy(np_arr)   # shared memory (обычно)
np_arr[0] = 999
print(t)                       # tensor([999., 2.])

t2 = torch.tensor(np_arr)      # copy
```

Обратная сторона:
```python
x = torch.randn(2)
np_x = x.detach().cpu().numpy()  # detach нужен, если есть градиенты
```

---

## 5. Autograd — автоматическое дифференцирование

**Autograd** строит граф вычислений и считает градиенты при `backward()`.

```python
x = torch.tensor(2.0, requires_grad=True)
y = x ** 2 + 3 * x      # y = x^2 + 3x
y.backward()             # dy/dx = 2x + 3 = 7
print(x.grad)            # tensor(7.)
```

### Ключевые понятия

| Термин | Смысл |
|---|---|
| `requires_grad=True` | для тензора нужно считать градиент |
| `grad` | накопленный градиент |
| `backward()` | запуск обратного прохода |
| computational graph | граф операций для вычисления градиентов |
| leaf tensor | "листовой" тензор, у которого хранят градиент |

### Важно: градиенты накапливаются

```python
x = torch.tensor(2.0, requires_grad=True)

for _ in range(3):
    y = x ** 2
    y.backward()
    print(x.grad)   # 4, 8, 12 ... (накопление)
```

Поэтому в обучении перед шагом делают:
```python
optimizer.zero_grad()  # или model.zero_grad()
```

---

## 6. `requires_grad`, `no_grad`, `detach`

### `requires_grad`

```python
w = torch.randn(2, 2, requires_grad=True)  # обучаемый параметр
```

Параметры `nn.Module` обычно создаются с `requires_grad=True` автоматически.

### `torch.no_grad()` — отключить градиенты

Используется при валидации/инференсе: быстрее и меньше память.

```python
model.eval()
with torch.no_grad():
    preds = model(x)
```

### `detach()` — оторвать от графа

```python
loss_value = loss.detach().item()  # безопасно для логирования
```

Если не оторвать, можно случайно хранить весь граф и ловить утечку памяти.

### `inference_mode()`

```python
with torch.inference_mode():
    preds = model(x)
```

Ещё более "лёгкий" режим для инференса (предпочтителен, когда градиенты точно не нужны).

---

## 7. Пример: градиенты в мини-обучении

```python
import torch

# y = 2x + 1 (истина)
x = torch.tensor([[1.0], [2.0], [3.0]])
y_true = torch.tensor([[3.0], [5.0], [7.0]])

w = torch.randn(1, 1, requires_grad=True)
b = torch.zeros(1, requires_grad=True)

lr = 0.1
for step in range(100):
    y_pred = x @ w + b
    loss = ((y_pred - y_true) ** 2).mean()

    loss.backward()          # считаем градиенты

    with torch.no_grad():    # обновляем веса без отслеживания графа
        w -= lr * w.grad
        b -= lr * b.grad

    w.grad.zero_()           # обнуляем вручную
    b.grad.zero_()

print(w.item(), b.item())   # ~2.0, ~1.0
```

В реальном коде вместо ручного обновления используют `torch.optim`.

---

## 8. Частые ошибки

| Ошибка | Симптом | Решение |
|---|---|---|
| Не обнулили градиенты | loss скачет/не сходится | `optimizer.zero_grad()` на каждой итерации |
| Логируете `loss` без `.item()` | утечка памяти | `loss.item()` / `loss.detach()` |
| `backward()` дважды по одному графу | RuntimeError | по умолчанию граф освобождается; пересчитать forward |
| Данные и модель на разных устройствах | RuntimeError device mismatch | `.to(device)` для обоих |
| In-place операции ломают autograd | ошибка о saved tensors | избегать опасных in-place (`x += ...` в некоторых местах) |

---

## Вопросы на собеседовании

1. **Что такое tensor в PyTorch?**  
   Многомерный массив с поддержкой GPU и autograd.

2. **Чем `reshape` отличается от `view`?**  
   `view` требует совместимый contiguous layout; `reshape` может вернуть копию при необходимости.

3. **Что делает `requires_grad=True`?**  
   Включает отслеживание операций для вычисления градиентов.

4. **Почему градиенты нужно обнулять?**  
   В PyTorch `grad` накапливается по вызовам `backward()`.

5. **Зачем `torch.no_grad()` при валидации?**  
   Не строить граф, экономить память и время.

6. **Чем `detach()` отличается от `no_grad()`?**  
   `no_grad()` отключает отслеживание в блоке; `detach()` отрывает конкретный тензор от текущего графа.

7. **Почему важен `device`?**  
   Операции возможны только между тензорами на одном устройстве; модель и данные должны быть согласованы.