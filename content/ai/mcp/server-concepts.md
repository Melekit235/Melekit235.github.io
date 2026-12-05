# MCP Server Concepts

> Источник: https://modelcontextprotocol.io/docs/learn/server-concepts

## Что делает MCP-сервер

MCP-сервер предоставляет AI-клиенту возможности через три примитива:

| Примитив | Контроль | Назначение | Пример |
|---|---|---|---|
| **Tools** | Model-controlled | Действия/функции, которые модель может вызвать | поиск рейсов, отправка сообщения, SQL |
| **Resources** | Application-controlled | Данные для чтения как контекст | файлы, документы, записи БД, календарь |
| **Prompts** | User-controlled | Шаблоны инструкций/воркфлоу | "Plan a vacation", "Summarize meetings" |

## Tools

Tool — это функция с именем, описанием и JSON Schema входных параметров.

### Обнаружение и вызов
- `tools/list` — клиент получает список.
- `tools/call` — клиент вызывает tool.

### Пример: travel server

```json
{
  "name": "searchFlights",
  "description": "Search for available flights",
  "inputSchema": {
    "type": "object",
    "properties": {
      "origin": { "type": "string", "description": "Departure city" },
      "destination": { "type": "string", "description": "Arrival city" },
      "date": { "type": "string", "format": "date" }
    },
    "required": ["origin", "destination", "date"]
  }
}
```

### Дизайн tools (важно)

- **Узкая ответственность**: один tool — одно действие.
- **Понятное описание**: модель выбирает tool по описанию.
- **Строгая schema**: типы, required, enum.
- **Предсказуемый результат**: структурированный ответ, ошибки текстом/кодом.
- **Безопасность**: проверка входа, лимиты, авторизация.

## Resources

Resource — контекст, который host/клиент может прочитать.

- Прямые ресурсы: фиксированный URI (`calendar://events/2024`).
- Шаблоны ресурсов: `weather://forecast/{city}/{date}`.

Операции:
- `resources/list` — список.
- `resources/templates/list` — шаблоны.
- `resources/read` — чтение.
- `resources/subscribe` — подписка на изменения (если поддерживается).

Resource может возвращать текст (`text`) или бинарные данные (`blob`, base64).

## Prompts

Prompt — переиспользуемый шаблон.

- `prompts/list`
- `prompts/get` (с аргументами)

Пример:
```json
{
  "name": "plan-vacation",
  "description": "Guide through vacation planning process",
  "arguments": [
    { "name": "destination", "type": "string", "required": true },
    { "name": "duration", "type": "number" }
  ]
}
```

Промпты полезны для единообразных workflow (планирование, ревью, суммаризация).

## Как всё работает вместе

Пример: планирование поездки.
1. Пользователь активирует prompt `plan-vacation`.
2. Модель читает resources (календарь, история).
3. Модель вызывает tools (`searchFlights`, `bookHotel`).
4. Клиент запрашивает подтверждение пользователя перед action tool.

## Транспорт и деплой

- **Local (STDIO)**: сервер как подпроцесс, низкая задержка, доступ к локальным файлам.
- **Remote (Streamable HTTP)**: общий сервис, нужен auth/TLS/ограничения.

## Практический чек-лист для сервера

- [ ] Валидируйте все входы (schema + бизнес-правила).
- [ ] Не доверяйте модели опасные операции без подтверждения.
- [ ] Логируйте tool calls (без секретов).
- [ ] Ограничивайте rate/size/timeouts.
- [ ] Версионируйте API/поведение.
- [ ] Документируйте примеры вызова.

См. также: [Архитектура](./architecture.md), [Client concepts](./client-concepts.md).