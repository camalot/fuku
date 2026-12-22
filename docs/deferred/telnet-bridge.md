# Telnet / BBS / MUD bridge

**Status:** Stub

## Goal

Typing `telehack`, `batmud` or `mystic-anet` (or `telnet <host>`) connects the visitor to the real remote server, with the terminal acting as the telnet client.

Browsers cannot open raw TCP sockets, so the API relays: **browser <-> WebSocket <-> API <-> TCP <-> remote host**.

## What exists today

- `shared/src/remote-hosts.ts`: the host list. It is also the **allowlist**.
- `POST /api/telnet/sessions`: validates the body, rejects non-allowlisted hosts with 403, then answers **501** with `doc: docs/deferred/telnet-bridge.md`.
- `GET /api/telnet/hosts`.
- `app/src/commands/network.ts`: `telnet` and the generated wrapper commands call `connectTelnet()`, which prints "not implemented" on 501.
- `TelnetSessionResponse` in `shared/src/api.ts` is a placeholder shape (`sessionId`, `wsUrl`).

## Open questions

- **Mystic ANet port.** `mystic-anet.online:23` is a placeholder; confirm the real telnet port. Check the other two as well.
- Permission: are we happy relaying traffic to these third-party servers from our IP? Rate limits and abuse handling (a relay can be used to hammer a server).
- Allowlist only, forever? Or allow arbitrary hosts behind auth? Arbitrary hosts means SSRF to internal networks; if ever allowed, block private ranges after DNS resolution.
- Should the relay use `ssh`/TLS variants where the remote offers them?

## Proposed approach

1. **API:** add `@fastify/websocket`. `POST /api/telnet/sessions` creates a session record and returns `{ sessionId, wsUrl }`. `GET /api/telnet/sessions/:id/ws` upgrades and opens a `net.Socket` to the allowlisted host.
2. **Protocol:** implement telnet option negotiation server-side (IAC DO/DONT/WILL/WONT), at minimum: ECHO, SGA, TTYPE (`xterm`), NAWS (window size), and binary mode. Strip IAC sequences before forwarding text to the browser.
3. **Limits:** one session per client IP, idle timeout, max session length, max bytes/sec, close on slow consumers.
4. **App:** `connectTelnet()` opens the WebSocket and runs a loop inside the command: remote bytes go to `io.write`, each line from `io.readLine` is sent to the socket. Ctrl+C should close the connection or be forwarded; pick one (suggest a local escape like `Ctrl+]` as in real telnet).
5. **Rendering:** remote servers send ANSI escapes and CP437 box drawing. This depends on [crt-rendering.md](crt-rendering.md) (ANSI colour support) and on a font with CP437 glyphs.
6. **Line vs character mode:** MUDs mostly work line-by-line, BBS menus often want single keypresses. `readLine` is line-based; a `readKey()` on `Io` is probably needed.

## Tasks

- [ ] Confirm hosts and ports
- [ ] WebSocket relay + telnet negotiation in `api/`
- [ ] Session limits and abuse protection
- [ ] `Io.readKey()` / raw mode
- [ ] ANSI renderer (see crt-rendering.md)
- [ ] Replace the 501 path in `connectTelnet()`
- [ ] Tests: relay against a local fake telnet server
