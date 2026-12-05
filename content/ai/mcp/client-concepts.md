# MCP Client Concepts

> Источник: https://modelcontextprotocol.io/docs/learn/client-concepts

## Роль клиента

MCP client — компонент host-приложения, который подключается к MCP server и даёт модели доступ к инструментам/ресурсам/промптам.

Обычно: **1 client = 1 server connection**. Host может иметь много clients.

## Что предоставляет клиент

Помимо использования серверных примитивов, клиент может предоставлять:

| Примитив | Назначение |
|---|---|
| **Sampling** | Сервер просит host вызвать LLM (с контролем пользователя) |
| **Elicitation** | Сервер запрашивает ввод/подтверждение у пользователя |
| **Roots** | Клиент сообщает серверу, какие файловые/URI области доступны |
| **Logging** | Приём логов от сервера |

## Жизненный цикл подключения

1. Создать транспорт (STDIO или Streamable HTTP).
2. Отправить `initialize` с protocolVersion и capabilities.
3. Получить ответ сервера.
4. Отправить `notifications/initialized`.
5. Работать: list/call/read/subscribe.

## Использование tools

1. Получить список: `tools/list`.
2. Передать tools модели (как function/tool definitions).
3. Модель выбирает tool и аргументы.
4. Клиент вызывает `tools/call` (желательно после подтверждения пользователя).
5. Результат возвращается модели.

Пример вызова:
```json
{
  "jsonrpc":"2.0","id":2,"method":"tools/call",
  "params": { "name":"searchFlights", "arguments": {"origin":"NYC","destination":"BCN","date":"2026-06-15"} }
}
```

## Использование resources

- `resources/list` / `resources/read`.
- Host решает, как включать ресурсы в контекст (выбор файла, @-mention, автоподбор).

## Использование prompts

- `prompts/list` / `prompts/get`.
- Обычно показываются как команды/шаблоны в UI.

## Human-in-the-loop

Клиент/host должен обеспечивать контроль:
- подтверждение вызова tool;
- показ аргументов;
- ограничение прав;
- просмотр результата.

Особенно важно для destructive tools (удаление, оплата, отправка сообщений).

## Практические советы

- Кэшируйте `tools/list`, но обновляйте по `notifications/tools/list_changed`.
- Обрабатывайте таймауты/ошибки tool calls.
- Логируйте действия для аудита.
- Для remote серверов используйте безопасный токен/ OAuth.

См. также: [Архитектура](./architecture.md), [Server concepts](./server-concepts.md).