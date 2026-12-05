# 02. Training Loop в PyTorch

## Обзор цикла

```text
Dataset -> DataLoader -> batch
  -> model(batch_x) -> predictions
  -> loss(predictions, batch_y)
  -> optimizer.zero_grad()
  -> loss.backward()
  -> optimizer.step()
  -> metrics / validation / checkpoint
```

---

## 1. Dataset и DataLoader

### Dataset

`Dataset` описывает, как получить один пример и его длину.

```python
from torch.utils.data import Dataset

class MyDataset(Dataset):
    def __init__(self, X, y):
        self.X = X
        self.y = y

    def __len__(self):
        return len(self.X)

    def __getitem__(self, idx):
        return self.X[idx], self.y[idx]
```

### DataLoader

`DataLoader` батчит данные, перемешивает, грузит параллельно.

```python
from torch.utils.data import DataLoader

train_loader = DataLoader(
    dataset=train_ds,
    batch_size=32,
    shuffle=True,      # обычно True для train
    num_workers=2,     # параллельная загрузка
    pin_memory=True    # полезно при GPU
)

val_loader = DataLoader(val_ds, batch_size=64, shuffle=False)
```

| Параметр | Смысл | Практика |
|---|---|---|
| `batch_size` | размер батча | больше — быстрее, но больше память |
| `shuffle` | перемешивание | train=True, val/test=False |
| `num_workers` | процессы загрузки | 0 для простоты/Windows-отладки, >0 для скорости |
| `pin_memory` | pinned memory | ускоряет transfer на CUDA |

---

## 2. nn.Module — модель

```python
import torch
import torch.nn as nn

class MLP(nn.Module):
    def __init__(self, in_features=10, hidden=32, out_features=2):
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(in_features, hidden),
            nn.ReLU(),
            nn.Linear(hidden, out_features)
        )

    def forward(self, x):
        return self.net(x)

model = MLP()
print(model)
```

### Что важно
- Слои/параметры должны быть атрибутами модуля (или в `nn.ModuleList/Sequential`), иначе `model.parameters()` их не увидит.
- `forward()` описывает прямой проход.
- Вызываем модель как `model(x)`, а не `model.forward(x)` напрямую.

---

## 3. Loss (функция потерь)

Выбор loss зависит от задачи.

| Задача | Loss | Примечание |
|---|---|---|
| Регрессия | `nn.MSELoss` | предсказываем число |
| Бинарная классификация | `nn.BCEWithLogitsLoss` | на вход logits (без sigmoid) |
| Мультикласс | `nn.CrossEntropyLoss` | вход: logits `[B, C]`, target: class ids `[B]` |
| Multi-label | `nn.BCEWithLogitsLoss` | несколько меток на объект |

```python
criterion = nn.CrossEntropyLoss()
```

### Частая ошибка с CrossEntropyLoss

`CrossEntropyLoss` сам делает `LogSoftmax + NLLLoss`. Поэтому:
- НЕ применять `softmax` на выходе модели перед ним;
- target — индексы классов (`long`), а не one-hot (обычно).

```python
logits = model(x)         # [batch, classes]
loss = criterion(logits, y)  # y: [batch], dtype long
```

---

## 4. Optimizer

Optimizer обновляет параметры по градиентам.

```python
import torch.optim as optim

optimizer = optim.Adam(model.parameters(), lr=1e-3)
# или SGD:
# optimizer = optim.SGD(model.parameters(), lr=0.1, momentum=0.9)
```

| Optimizer | Когда |
|---|---|
| SGD (+momentum) | базовый, иногда лучше generalization |
| Adam | хороший дефолт для старта |
| AdamW | популярный дефолт для трансформеров/NLP |

`weight_decay` — L2-регуляризация (в AdamW работает корректнее по смыслу).

---

## 5. Training loop (полный пример)

```python
import torch
import torch.nn as nn
import torch.optim as optim
from torch.utils.data import TensorDataset, DataLoader

torch.manual_seed(42)
device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

# Данные (синтетика)
X = torch.randn(1000, 10)
y = (X.sum(dim=1) > 0).long()
ds = TensorDataset(X, y)
loader = DataLoader(ds, batch_size=32, shuffle=True)

# Модель
model = nn.Sequential(
    nn.Linear(10, 32),
    nn.ReLU(),
    nn.Linear(32, 2)
).to(device)

criterion = nn.CrossEntropyLoss()
optimizer = optim.Adam(model.parameters(), lr=1e-3)

def accuracy(logits, targets):
    preds = logits.argmax(dim=1)
    return (preds == targets).float().mean().item()

for epoch in range(10):
    model.train()  # режим обучения
    total_loss = 0.0
    total_acc = 0.0
    n = 0

    for batch_x, batch_y in loader:
        batch_x = batch_x.to(device)
        batch_y = batch_y.to(device)

        optimizer.zero_grad()          # 1) обнулить градиенты
        logits = model(batch_x)        # 2) forward
        loss = criterion(logits, batch_y)  # 3) loss
        loss.backward()                # 4) backward
        optimizer.step()               # 5) update weights

        bs = batch_x.size(0)
        total_loss += loss.item() * bs
        total_acc += accuracy(logits, batch_y) * bs
        n += bs

    print(f"epoch={epoch+1} loss={total_loss/n:.4f} acc={total_acc/n:.4f}")
```

### Порядок шагов (запомнить)

1. `zero_grad()`
2. forward
3. loss
4. `backward()`
5. `step()`

---

## 6. Eval / validation loop

```python
model.eval()  # режим оценки
val_loss = 0.0
val_acc = 0.0
n = 0

with torch.no_grad():  # без градиентов
    for x, y in val_loader:
        x = x.to(device)
        y = y.to(device)
        logits = model(x)
        loss = criterion(logits, y)

        bs = x.size(0)
        val_loss += loss.item() * bs
        val_acc += accuracy(logits, y) * bs
        n += bs

print(f"val_loss={val_loss/n:.4f} val_acc={val_acc/n:.4f}")
```

### Почему `train()` и `eval()` важны

| Режим | Влияние |
|---|---|
| `model.train()` | Dropout активен, BatchNorm использует batch-статистики |
| `model.eval()` | Dropout выключен, BatchNorm использует running mean/var |

`eval()` **не отключает** градиенты сам по себе — поэтому нужен `torch.no_grad()`.

---

## 7. Сохранение и загрузка

### Рекомендуемый способ: state_dict

```python
# Сохранить веса
torch.save(model.state_dict(), "model.pt")

# Загрузить веса
model2 = MLP().to(device)
model2.load_state_dict(torch.load("model.pt", map_location=device))
model2.eval()
```

### Чекпоинт (для возобновления обучения)

```python
torch.save({
    "epoch": epoch,
    "model_state": model.state_dict(),
    "optimizer_state": optimizer.state_dict(),
    "val_loss": val_loss,
}, "checkpoint.pt")

ckpt = torch.load("checkpoint.pt", map_location=device)
model.load_state_dict(ckpt["model_state"])
optimizer.load_state_dict(ckpt["optimizer_state"])
start_epoch = ckpt["epoch"] + 1
```

### Что не стоит делать
`torch.save(model, "model.pkl")` — сохраняет целый объект через pickle; хрупко при изменении кода/окружения.

---

## 8. Типовые проблемы обучения

| Симптом | Возможная причина | Что проверить |
|---|---|---|
| Loss не падает | слишком большой lr, баг в данных/labels | sanity check на маленьком батче |
| Loss = NaN | lr слишком большой, численная нестабильность | уменьшить lr, проверить входы, gradient clipping |
| Переобучение | модель большая, мало данных | регуляризация, dropout, augmentation, early stopping |
| Медленно учится | data loading bottleneck | `num_workers`, `pin_memory`, профилирование |
| Val сильно хуже train | переобучение/утечка данных | split, augmentation, регуляризация |

### Sanity check
На одном маленьком батче модель должна почти идеально переобучиться. Если нет — проблема в коде/данных/лоссе.

---

## 9. Мини-шпаргалка

```python
model.train()
for x, y in train_loader:
    x, y = x.to(device), y.to(device)
    optimizer.zero_grad()
    loss = criterion(model(x), y)
    loss.backward()
    optimizer.step()

model.eval()
with torch.no_grad():
    for x, y in val_loader:
        ...
```

---

## Вопросы на собеседовании

1. **Зачем DataLoader?**  
   Батчинг, shuffle, параллельная загрузка, удобная итерация по датасету.

2. **В каком порядке шаги training loop?**  
   `zero_grad -> forward -> loss -> backward -> step`.

3. **Почему `model.eval()` недостаточно без `no_grad()`?**  
   `eval()` меняет поведение dropout/batchnorm, но градиенты всё ещё могут считаться.

4. **Что сохранять в checkpoint?**  
   `model_state_dict`, `optimizer_state_dict`, эпоху, метрики, при необходимости scheduler/RNG.

5. **Почему `CrossEntropyLoss` не требует softmax?**  
   Он ожидает logits и внутри применяет LogSoftmax+NLL.

6. **Как быстро проверить, что training loop рабочий?**  
   Переобучить один маленький батч до почти нулевого loss.

7. **Чем AdamW отличается по практике от Adam?**  
   Часто предпочтителен, особенно для трансформеров; корректнее работает с weight decay.