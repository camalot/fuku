# Live chat

**Status:** Stub

## Goal

Several visitors connected at once can send and receive messages live, from inside the terminal (`chat`).

## What exists today

- `shared/src/chat.ts`: the intended wire protocol (`ChatClientEvent`, `ChatServerEvent`, `ChatMessage`, `ChatRoomInfo`).
- `GET /api/chat/rooms`: returns a hard-coded `#lobby` with 0 users.
- `app/src/commands/chat.ts`: an interactive program (a `readLine` loop) that only echoes locally, to show the shape. `/quit` leaves.

No WebSocket endpoint, fan-out or presence exists.

## Open questions

- Anonymous or nicknames? Who can pick a nick, and can nicks be reserved?
- Persistence: ephemeral only, or keep scrollback (last N messages per room)?
- Moderation: rate limits, banned words, kick/ban, an operator role.
- Single room (`#lobby`) or many? Private messages?
- Scale: one Node process with in-memory rooms is fine to start; multiple instances need a broker (Redis pub/sub or similar).

## Proposed approach

1. **API:** `@fastify/websocket` at `GET /api/chat/ws`. In-memory `Room` map. Handle `join`, `say`, `leave`; broadcast `message` and `presence`. The server sets `id` and `ts`, trims and length-limits text, and rate-limits per connection.
2. **App:** `chat` opens the WebSocket (relative URL, so the Vite proxy needs `ws: true` for `/api`). Incoming messages are written with `io.writeln` while the user types: this needs the session to insert output above the active input line, which it already does since the input row is separate from `lines`.
3. **In-chat commands:** `/who`, `/nick`, `/me`, `/quit`, `/help`.
4. **Reconnect:** exponential backoff; print `*** reconnecting ***` lines.
5. Escape or reject control characters in messages (they will be rendered in a terminal).

## Tasks

- [ ] Decide nick and moderation policy
- [ ] WebSocket endpoint + room manager
- [ ] Real client in `commands/chat.ts`
- [ ] Vite proxy `ws: true`
- [ ] Rate limiting and input sanitising
- [ ] Tests: two fake clients through `app.inject({ websocket: true })` or a real socket
