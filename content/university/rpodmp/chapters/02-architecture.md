# 02. Архитектура, фоновые задачи, тестирование

[К хабу RPODMP](../index.md) · [Назад: основы](01-basics.md) · [Далее: вопросы](03-interview.md)

## Зачем архитектура

Без архитектуры экран превращается в «god object»: UI, сеть, БД, валидация, навигация в одном классе. Итог — сложно тестировать, менять и переиспользовать.

Цели:
- разделение ответственности;
- тестируемость;
- замена источника данных без переписывания UI;
- управляемое состояние.

## MVC / MVP / MVVM / Clean

### MVC (Model-View-Controller)

```text
View <-> Controller <-> Model
```
- Model — данные/бизнес-логика.
- View — отображение.
- Controller — обрабатывает ввод, связывает.

Проблема: Controller часто разрастается (Massive View Controller).

### MVP (Model-View-Presenter)

```text
View <-> Presenter <-> Model
```
- View пассивная (интерфейс).
- Presenter содержит логику отображения, легко юнит-тестировать.
- Минус: много boilerplate.

### MVVM (Model-View-ViewModel)

```text
View --(наблюдает)--> ViewModel --> Model/Repository
```
- ViewModel хранит UI state и переживает поворот (Android ViewModel).
- View подписывается на состояние (LiveData/StateFlow/SwiftUI state).
- Хорошо подходит для Android/iOS декларативного UI.

### Clean Architecture (идея)

Слои (зависимости направлены внутрь):
```text
UI (Presentation) -> Domain (Use Cases, Entities) -> Data (Repository impl, API, DB)
```

- **Domain** — чистая бизнес-логика, без Android/iOS/framework зависимостей.
- **Data** — реализации репозиториев, мапперы DTO <-> Domain.
- **Presentation** — ViewModel/Presenter, UI.

Не всегда нужен «полный Clean» на маленьком проекте, но разделение слоёв полезно почти всегда.

## Repository и DI

**Repository** — абстракция источника данных.
```text
interface UserRepository {
  suspend fun getUser(id: String): User
}
```
Реализация может брать из API, из кэша, из БД — UI не знает.

**DI (Dependency Injection)** — передача зависимостей извне.
- Упрощает тестирование (подменить mock/fake).
- Инструменты: Hilt/Dagger/Koin (Android), Swinject/manual (iOS).

## Фоновые задачи

Мобильная ОС ограничивает фон, чтобы экономить батарею.

### Когда что использовать (Android)

| Задача | Инструмент |
|---|---|
| Отложенная/периодическая, надёжная | WorkManager |
| Долгая задача, видимая пользователю | Foreground Service (с уведомлением) |
| Точное время (будильник) | AlarmManager (осторожно) |
| Мгновенное push-событие | FCM (push) |

### iOS

Background tasks, Background fetch, silent push (ограниченно), URLSession background uploads/downloads.

Правила:
- Не делать тяжёлую работу на main thread.
- Уважать Doze/App Standby/Background limits.
- Для пользователя — показывать прогресс/уведомление при долгой работе.

## Тестирование

Пирамида тестов:

```text
      / UI (E2E) \        мало, медленные, хрупкие
     / Integration \      средне
    /    Unit tests  \    много, быстрые, стабильные
```

### Виды

- **Unit** — чистая логика (ViewModel/use case/mapper). Быстрые, без устройства.
- **Integration** — связка модулей (репозиторий + БД/API mock).
- **UI** — сценарии на экране (Espresso/Compose UI Test, XCTest/XCUITest).

### Что тестировать в первую очередь

- Бизнес-логику и валидацию.
- Маппинг DTO -> domain.
- Состояния ViewModel (loading/success/error).
- Критичные пользовательские сценарии (логин, покупка, отправка формы).

### Практики

- Тесты должны быть детерминированными.
- Не зависеть от реальной сети в unit-тестах (mock/fake).
- Понятные имена: `shouldReturnErrorWhenNetworkFails()`.

## Сборка, релиз, безопасность

- **Build variants/flavors** — debug/release, staging/prod.
- **Подпись**: Android keystore (AAB/APK), iOS certificates/profiles.
- Не коммитить ключи подписи/секреты в репозиторий.
- Версионирование: versionName/semantic + versionCode/build number.
- Proguard/R8 (Android) — минификация/обфускация.
- Crash reporting/analytics (по требованиям проекта).
- CI: lint + tests + build на каждый PR.

## Что говорить на экзамене

- MVVM отделяет UI от состояния/логики; ViewModel переживает поворот.
- Clean: domain не зависит от фреймворков.
- Repository скрывает источник данных.
- Фон ограничен ОС — выбирать инструмент по типу задачи.
- Тест-пирамида: много unit, меньше UI.