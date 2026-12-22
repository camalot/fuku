# Architecture

fuku.io is a website that looks and behaves like an old terminal. Everything the visitor does is a typed command.

## Repo layout

```
app/      React + TypeScript + Vite frontend (@fuku/app)
api/      Node + TypeScript + Fastify backend (@fuku/api)
shared/   Types and pure logic used by both (@fuku/shared) - consumed as TS source
tests/    Vitest suites for all three (@fuku/tests)
docs/     This folder
```

A pnpm workspace ties them together. `app` and `api` depend on `shared`; neither depends on the other. They only talk over HTTP, using the wire types in `shared/src/api.ts`.

`shared` has no build step: its `package.json` points at `src/index.ts`. Vite and Vitest read it directly, and the API build (`tsup`, `noExternal: ['@fuku/shared']`) bundles it in.

## The terminal engine (`app/src/terminal`)

Plain TypeScript, no React, so it runs headless in tests.

| Piece         | Role                                                                                           |
| ------------- | ---------------------------------------------------------------------------------------------- |
| `registry.ts` | `CommandRegistry`: the set of known commands                                                   |
| `shell.ts`    | `Shell`: tokenizes a line, finds the command, runs it, tracks cwd/env/history, tab completion  |
| `session.ts`  | `TerminalSession`: screen buffer, input line, history, Ctrl+C, and the `Io` handed to commands |
| `parse.ts`    | Quote/escape/`$VAR`/`~` tokenizer                                                              |
| `install.ts`  | Puts an executable in the virtual filesystem for each registered command                       |
| `boot.ts`     | Fake power-on sequence; also pings the API and mounts the filesystem image                     |

The React layer (`app/src/ui`) is thin: `Terminal.tsx` subscribes to the session with `useSyncExternalStore`, renders lines, and forwards key presses. `CrtFrame.tsx` is the monitor; the visual effects are CSS in `app/src/styles/crt.css`.

### Process model

A command is `run(ctx) => exit code`. It writes with `ctx.io.write/writeln/error` and, if interactive, reads with `await ctx.io.readLine({ prompt })`. The shell itself is just a loop around `readLine`. That means interactive programs (chat, BASIC, a future MUD client) are ordinary commands with a `for (;;)` loop. Ctrl+C aborts `ctx.signal`; `readLine` and `sleep` then reject with an `AbortError`, the shell reports exit code 130, and control returns to the prompt.

### Virtual filesystem

`shared/src/fs` holds a pure `Vfs` class and `createDefaultTree()`. Nodes are `dir`, `file` or `exec`. An `exec` node points at a registered command by name.

At boot the app asks the API for the filesystem image (`GET /api/fs/tree`). If the API is down it falls back to the same image bundled in `shared` and prints a warning. Then `installCommands` adds an `exec` node for every command that declares `install: '/usr/bin'` (etc.). Commands without `install` are shell builtins (`cd`, `help`, `history`).

Command lookup: builtins first, then each directory in `PATH` (`/bin:/usr/bin:/usr/local/bin:/usr/games`), or a direct path if the name contains `/`. So `ls`, `/bin/ls` and `cd /bin && ./ls` all work, and `which ls` is truthful.

The tree is read-only for users today. Writable home directories are in [deferred/accounts-and-persistence.md](deferred/accounts-and-persistence.md).

## API (`api/`)

Fastify, one plugin per area in `api/src/routes`, all mounted under `/api`:

| Route                       | State                                           |
| --------------------------- | ----------------------------------------------- |
| `GET /api/health`           | Done                                            |
| `GET /api/motd`             | Done                                            |
| `GET /api/fs/tree`          | Done                                            |
| `GET /api/telnet/hosts`     | Done (allowlist from `shared/src/remote-hosts`) |
| `POST /api/telnet/sessions` | Stub: validates the allowlist, then 501         |
| `GET /api/chat/rooms`       | Stub: returns `#lobby`                          |

The app talks to it only through `app/src/api/client.ts`. In dev, Vite proxies `/api` to `127.0.0.1:3001`.

`buildServer()` returns an un-started Fastify instance so tests can use `app.inject()`.

## Display settings

`theme`, `font` and `crt` commands update a `DisplayStore` (persisted to `localStorage`). `App.tsx` mirrors it onto `<html data-theme data-font data-crt>`, and the CSS reacts to those attributes. Adding a theme means adding a name to `THEMES` and a `:root[data-theme='name']` block in `global.css`.

## Composition root

`app/src/bootstrap.ts` is the only place that wires real implementations together (API client, registry, store, session). Tests build their own session with a fake API (see `tests/helpers/harness.ts`).
