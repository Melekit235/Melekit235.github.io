# Архитектура MCP

> Источник: https://modelcontextprotocol.io/docs/learn/architecture

## Участники

| Роль | Что делает | Пример |
|---|---|---|
| **Host** | AI-приложение, которое создаёт MCP-клиентов и управляет ими | Claude Desktop, VS Code, IDE, чат-бот |
| **Client** | Компонент host'а; 1 клиент = 1 соединение с 1 сервером | MCP client внутри host |
| **Server** | Программа, предоставляющая контекст/инструменты | сервер файлов, Sentry, БД, GitHub |

```mermaid
flowchart LR
  subgraph Host
    C1[MCP Client A]
    C2[MCP Client B]
  end
  C1 <--> S1[MCP Server A (local)]
  C2 <--> S2[MCP Server B (remote)]
```

Важно: **server** в MCP — это программа, с которой общается MCP client, а не обязательно удалённая машина.

## Два слоя

### 1) Data layer (протокол)
- JSON-RPC 2.0 (запросы/ответы/уведомления).
- Lifecycle: инициализация, согласование capabilities, завершение.
- Примитивы сервера: **tools**, **resources**, **prompts**.
- Примитивы клиента: **sampling**, **elicitation**, **logging**.
- Уведомления (notifications), задачи (tasks, experimental).

### 2) Transport layer
- **STDIO** — локальный процесс, обмен через stdin/stdout. Быстро, без сети.
- **Streamable HTTP** — HTTP POST + SSE для стриминга; для удалённых серверов. Поддерживает стандартные HTTP auth-механизмы (Bearer, API keys, OAuth).

## Lifecycle (жизненный цикл)

1. **initialize (request)** — клиент отправляет версию протокола и свои capabilities.
2. **initialize (response)** — сервер отвечает своей версией и capabilities.
3. **notifications/initialized** — клиент подтверждает готовность.
4. После этого — обычные запросы (`tools/list`, `tools/call`, `resources/read` и т.д.).

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "initialize",
  "params": {
    "protocolVersion": "2025-06-18",
    "capabilities": {},
    "clientInfo": { "name": "example-client", "version": "1.0.0" }
  }
}
```

## Примитивы сервера

### Tools
Функции, которые модель может вызвать (с разрешения пользователя).
- `tools/list` — список инструментов (name, description, inputSchema).
- `tools/call` — вызов инструмента.

Пример результата `tools/list` (упрощённо):
```json
{
  "name": "searchFlights",
  "description": "Search for available flights",
  "inputSchema": {
    "type": "object",
    "properties": { "origin": {"type":"string"}, "destination": {"type":"string"} },
    "required": ["origin","destination"]
  }
}
```

### Resources
Данные/контекст для чтения (файлы, записи БД, ответы API).
- `resources/list`, `resources/read`.
- URI-идентификация, например `file:///path`, `calendar://events/2024`.
- Могут быть текстовыми или бинарными (blob).

### Prompts
Шаблоны взаимодействия.
- `prompts/list`, `prompts/get`.

## Примитивы клиента

- **Sampling** — сервер может запросить у host вызов LLM (с контролем пользователя).
- **Elicitation** — запрос дополнительной информации у пользователя.
- **Logging** — логи от сервера.

## Уведомления

JSON-RPC notification (без `id`, ответа не требуется). Пример: `notifications/tools/list_changed` — сервер сообщил, что список tools изменился.

## Версионирование

- Версия протокола согласуется в `initialize`.
- Клиент отправляет последнюю поддерживаемую версию.
- Спецификация: https://modelcontextprotocol.io/specification

## Практические выводы

- Проектируйте tools узко и понятно (хорошие имена/описания/schema).
- Для remote-серверов используйте Streamable HTTP + нормальную auth.
- Делайте инструменты идемпотентными где возможно; логируйте вызовы.
- Human-in-the-loop для опасных действий (удаление, платежи, прод).

См. также: [Server concepts](./server-concepts.md), [Client concepts](./client-concepts.md), [MCP обзор](./index.md).