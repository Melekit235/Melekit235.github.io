# 02. MongoDB: основы

## Зачем это на собеседовании

MongoDB — самая частая document-БД на интервью. Ожидают базовую практику: как хранить документы, как искать/обновлять, зачем индексы и как мыслить при моделировании схемы.

## 1. Базовые понятия

| SQL термин | MongoDB термин | Комментарий |
|---|---|---|
| Database | Database | Аналогично |
| Table | Collection | Коллекция документов |
| Row | Document | BSON/JSON-подобный документ |
| Column | Field | Поле документа |
| Primary key | `_id` | Создаётся автоматически (ObjectId), если не задан |
| JOIN | `$lookup` / embed | JOIN есть, но часто избегают ради модели документа |

```javascript
// mongosh
use shop

db.products.insertOne({
  name: "Keyboard",
  price: 49.9,
  tags: ["office", "mechanical"],
  specs: { layout: "TKL", wireless: false },
  createdAt: new Date()
})
```

Документ хранится в BSON. Поля могут быть строками, числами, датами, массивами, вложенными объектами.

## 2. CRUD

### Create

```javascript
db.users.insertOne({
  _id: 1,
  name: "Alice",
  email: "alice@example.com",
  age: 28,
  roles: ["user"],
  createdAt: new Date()
})

db.users.insertMany([
  { _id: 2, name: "Bob", email: "bob@example.com", age: 35, roles: ["admin"] },
  { _id: 3, name: "Cara", email: "cara@example.com", age: 24, roles: ["user"] }
])
```

### Read

```javascript
// Все документы
db.users.find()

// Фильтр
db.users.find({ age: { $gte: 25 } })

// Проекция (какие поля вернуть)
db.users.find(
  { age: { $gte: 25 } },
  { name: 1, email: 1, _id: 0 }
)

// Один документ
db.users.findOne({ email: "alice@example.com" })

// Сортировка/лимит
db.users.find({}).sort({ age: -1 }).limit(10)
```

Полезные операторы:
- Сравнение: `$eq`, `$ne`, `$gt`, `$gte`, `$lt`, `$lte`, `$in`
- Логика: `$and`, `$or`, `$not`
- Массивы: `$elemMatch`, `$all`, `$size`
- Существование: `$exists`

```javascript
db.products.find({
  price: { $gte: 20, $lte: 100 },
  tags: { $in: ["office", "gaming"] },
  "specs.wireless": false
})
```

### Update

```javascript
// Обновить одно поле
db.users.updateOne(
  { _id: 1 },
  { $set: { city: "Minsk" }, $inc: { age: 1 } }
)

// Добавить в массив (без дублей)
db.users.updateOne(
  { _id: 1 },
  { $addToSet: { roles: "editor" } }
)

// Обновить несколько документов
db.users.updateMany(
  { roles: "user" },
  { $set: { isActive: true } }
)

// Upsert: обновить или создать
db.users.updateOne(
  { email: "new@example.com" },
  { $set: { name: "New User" } },
  { upsert: true }
)
```

Частые операторы обновления: `$set`, `$unset`, `$inc`, `$push`, `$pull`, `$addToSet`.

### Delete

```javascript
db.users.deleteOne({ _id: 3 })
db.users.deleteMany({ isActive: false })
```

## 3. Индексы

Без индекса MongoDB сканирует много документов (COLLSCAN), что плохо на больших коллекциях.

```javascript
// Создать индекс
db.users.createIndex({ email: 1 }, { unique: true })

// Составной индекс
db.orders.createIndex({ userId: 1, createdAt: -1 })

// Посмотреть индексы
db.users.getIndexes()

// Проверить план запроса
db.users.find({ email: "alice@example.com" }).explain("executionStats")
```

### Какие индексы бывают (базово)

| Тип | Пример | Когда нужен |
|---|---|---|
| Single field | `{ email: 1 }` | Поиск по одному полю |
| Compound | `{ userId: 1, createdAt: -1 }` | Фильтр + сортировка по нескольким полям |
| Multikey | индекс по массиву `tags` | Поиск по элементам массива |
| Text | `{ title: "text" }` | Полнотекстовый поиск (базовый) |
| TTL | `{ createdAt: 1 }`, `expireAfterSeconds` | Автоудаление временных данных |

```javascript
// TTL индекс: сессия удалится через ~3600 сек после createdAt
db.sessions.createIndex({ createdAt: 1 }, { expireAfterSeconds: 3600 })
```

### Правила по индексам

- Индекс ускоряет чтение, но замедляет запись (индекс тоже нужно обновлять).
- Составной индекс работает по префиксу слева: индекс `{userId:1, createdAt:-1}` полезен для `userId`, для `userId+createdAt`, но не как волшебный для `createdAt` alone.
- Индекс должен соответствовать реальным запросам.
- Проверяйте запросы через `explain()`.

## 4. Aggregation Pipeline

Aggregation pipeline — последовательность стадий обработки документов. Аналог `GROUP BY`/трансформаций в SQL, но в виде пайплайна.

```javascript
db.orders.aggregate([
  { $match: { status: "paid", createdAt: { $gte: ISODate("2026-12-01T00:00:00Z") } } },
  { $unwind: "$items" },
  { $group: {
      _id: "$items.sku",
      revenue: { $sum: { $multiply: ["$items.qty", "$items.price"] } },
      ordersCount: { $sum: 1 }
  }},
  { $sort: { revenue: -1 } },
  { $limit: 5 }
])
```

### Частые стадии

| Стадия | Назначение | SQL-аналог (примерно) |
|---|---|---|
| `$match` | Фильтрация документов | `WHERE` |
| `$project` | Выбор/вычисление полей | `SELECT` |
| `$group` | Группировка и агрегаты | `GROUP BY` |
| `$sort` | Сортировка | `ORDER BY` |
| `$limit` / `$skip` | Ограничение/смещение | `LIMIT/OFFSET` |
| `$unwind` | Разворачивает массив в строки | аналог "разворачивания" |
| `$lookup` | Соединение с другой коллекцией | `LEFT JOIN` (ограниченно) |
| `$addFields` | Добавить вычисляемые поля | выражения в `SELECT` |

```javascript
// Пример с $lookup
db.orders.aggregate([
  { $match: { _id: "order_1001" } },
  { $lookup: {
      from: "users",
      localField: "userId",
      foreignField: "_id",
      as: "user"
  }},
  { $unwind: "$user" },
  { $project: { status: 1, "user.name": 1, total: 1 } }
])
```

**Совет:** ставьте `$match` как можно раньше (уменьшает объём данных на следующих стадиях) и используйте индексы под `$match/$sort`.

## 5. Моделирование схемы: embed vs reference

Это ключевой вопрос для MongoDB.

### Embed (вложение)

Хранить связанные данные внутри документа.

```javascript
// Заказ с позициями внутри
{
  _id: "order_1001",
  userId: 42,
  items: [
    { sku: "A1", qty: 2, price: 19.9 },
    { sku: "B2", qty: 1, price: 5.0 }
  ]
}
```

**Когда хорошо:**
- данные читаются вместе;
- отношение "один-к-немногим";
- вложенные данные принадлежат родителю;
- нужен быстрый read без JOIN.

### Reference (ссылка)

Хранить связанные сущности в разных коллекциях и ссылаться по ID.

```javascript
// orders
{ _id: "order_1001", userId: 42, itemIds: ["p1", "p2"] }

// users
{ _id: 42, name: "Alice" }
```

**Когда хорошо:**
- отношение "много-ко-многим";
- сущность используется независимо;
- документы растут без ограничения;
- нужно избегать дублирования больших данных.

### Сравнение

| Критерий | Embed | Reference |
|---|---|---|
| Чтение | Быстрее, один запрос | Часто несколько запросов/$lookup |
| Обновление дублированных данных | Сложнее (обновлять везде) | Проще (одно место) |
| Размер документа | Может вырасти | Контролируемее |
| Связи | Простые, локальные | Гибче для сложных связей |
| Атомарность | Обновление одного документа атомарно | Между документами сложнее |

## 6. Практические правила schema design

- Моделируйте схему под **запросы приложения**, а не "как красиво по ER-диаграмме".
- Дублирование допустимо, если оно ускоряет чтение и контролируемо.
- Избегайте неограниченно растущих массивов в документе.
- Следите за лимитом размера документа MongoDB (16 MB).
- Для часто читаемых агрегатов иногда хранят предрассчитанные поля (`total`, `itemsCount`).

```javascript
// Пример денормализации для удобства чтения
{
  _id: "order_1001",
  userId: 42,
  userName: "Alice",        // денормализованное поле для быстрого отображения
  total: 44.8,              // предрасчёт
  itemsCount: 2
}
```

## 7. Транзакции и атомарность (кратко)

- Одна операция с одним документом атомарна в MongoDB.
- Мультидокументные транзакции поддерживаются, но дороже и сложнее; использовать осознанно.
- Часто правильная модель документа позволяет избежать мультидокументных транзакций.

## Частые ошибки

- Делать схему "как в SQL" с множеством коллекций и `$lookup` на каждый запрос.
- Не создавать индексы под реальные запросы.
- Вкладывать безлимитные массивы (комментарии за годы в один документ).
- Использовать MongoDB как очередь/лог без понимания паттернов и индексов.
- Игнорировать `explain()` и рост коллекции.
