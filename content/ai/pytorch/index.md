# PyTorch — конспект для собеседования

Практический хаб по PyTorch: тензоры, autograd, устройство (CPU/GPU), обучение модели, типовые ошибки и вопросы интервью.

> Официальные туториалы: [pytorch.org/tutorials](https://pytorch.org/tutorials/)

## Что такое PyTorch

**PyTorch** — фреймворк глубокого обучения для Python с:
- тензорами (как NumPy, но с GPU и autograd);
- динамическим графом вычислений (удобно дебажить);
- модулем `torch.nn` для моделей;
- экосистемой (torchvision, torchaudio, torchtext и др.).

## Быстрый старт

```bash
# CPU вариант (для CUDA см. команду на сайте PyTorch)
pip install torch torchvision torchaudio
```

```python
import torch

print(torch.__version__)
print("CUDA available:", torch.cuda.is_available())

x = torch.randn(2, 3)
print(x.shape, x.dtype, x.device)
```

## Минимальный mental model

```text
Dataset -> DataLoader -> batch
batch -> model (nn.Module) -> logits
logits + target -> loss
loss.backward() -> gradients
optimizer.step() -> weights update
```

## Карта раздела

| Глава | Что внутри | Зачем |
|---|---|---|
| [01. Tensors & Autograd](./chapters/01-tensors-autograd.md) | Тензоры, shape/dtype/device, broadcasting, autograd, `requires_grad` | Понимать, как данные и градиенты движутся по модели |
| [02. Training Loop](./chapters/02-training.md) | Dataset/DataLoader, `nn.Module`, loss, optimizer, train/eval, save/load | Уметь собрать рабочий цикл обучения |
| [03. Interview Q&A](./chapters/03-interview.md) | Вопросы и ответы по PyTorch | Быстрая подготовка к интервью |

## Частые ошибки новичков

- Не перевели модель/данные на одно устройство (`cpu` vs `cuda`).
- Забыли `model.train()` / `model.eval()` и `torch.no_grad()` при валидации.
- Не обнулили градиенты (`optimizer.zero_grad()`).
- Путают `loss.backward()` и `optimizer.step()`.
- Неправильная форма выходов/таргетов для loss (особенно `CrossEntropyLoss`).
- Утечка графа в логах: сохраняют `loss` с графом вместо `loss.item()`.

## Чеклист

- [ ] Понимаю shape/dtype/device.
- [ ] Понимаю, что делает autograd.
- [ ] Умею написать training loop.
- [ ] Знаю разницу train/eval.
- [ ] Умею сохранять и загружать модель.