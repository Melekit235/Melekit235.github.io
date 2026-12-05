# РПОдМП (разработка ПО для мобильных платформ)

Хаб по мобильной разработке: платформы, жизненный цикл, UI/состояние, работа с данными и сетью, архитектура, фоновые задачи и тестирование. Материал практичный, для экзамена и собеседования.

## Как пользоваться разделом

1. Пройди [основы мобильной разработки](chapters/01-basics.md): платформы, жизненный цикл, UI, состояние, сеть/хранение.
2. Разбери [архитектуру и качество](chapters/02-architecture.md): MVC/MVP/MVVM/Clean, фоновые задачи, тестирование, релиз.
3. Закрепи [вопросы и чеклист](chapters/03-interview.md).

## Карта темы

| Блок | Что нужно уметь | Где смотреть |
|---|---|---|
| Платформы | Сравнить натив/кроссплатформу, Android/iOS | [01-basics](chapters/01-basics.md) |
| Жизненный цикл | Объяснить состояния экрана/приложения | [01-basics](chapters/01-basics.md) |
| UI и состояние | Вёрстка, поворот экрана, сохранение state | [01-basics](chapters/01-basics.md) |
| Сеть и хранение | REST/JSON, кэш, БД, ключ-значение | [01-basics](chapters/01-basics.md) |
| Архитектура | MVC/MVP/MVVM/Clean, слои, DI | [02-architecture](chapters/02-architecture.md) |
| Фон/тесты/релиз | WorkManager/Background tasks, тест-пирамида, подпись | [02-architecture](chapters/02-architecture.md) |

## Быстрая шпаргалка

```text
Натив: Kotlin/Java (Android), Swift (iOS) — лучший доступ к платформе.
Кроссплатформа: Flutter/React Native/KMP — общий код, компромиссы.

Android Activity lifecycle: onCreate -> onStart -> onResume -> onPause -> onStop -> onDestroy.
Главная боль: поворот/уход в фон -> потеря состояния.

MVVM: View <-> ViewModel <-> Model/Repository. ViewModel переживает конфигурационные изменения.
Clean: UI -> Domain (use cases) -> Data (repo, API, DB). Зависимости направлены внутрь.

Хранение: SharedPreferences/DataStore/UserDefaults (малое), SQLite/Room (структурированное), файлы (большое).
Сеть: Retrofit/URLSession/Ktor + JSON + обработка ошибок + offline/cache.
```

## Минимум для экзамена

- Объяснить жизненный цикл Activity/экрана и что происходит при повороте.
- Сравнить MVC/MVP/MVVM (кто за что отвечает).
- Рассказать, где хранить токен, настройки, список сущностей.
- Объяснить, как обрабатывать отсутствие сети.
- Назвать уровни тестирования и что проверяет UI-тест.

## Материалы

- Локальные: [`todo/РПОдМП.docx`](../../../../todo/РПОдМП.docx).
- Извлечённый текст: [`materials_extracted/_text/РПОдМП.txt`](../../../../materials_extracted/_text/РПОдМП.txt).
- Сопутствующие: [Git](../../devops/git/index.md), [CI/CD](../../devops/cicd/index.md), [Java](../../programming/java/index.md).