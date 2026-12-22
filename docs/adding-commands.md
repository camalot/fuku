# Adding a command

Commands live in `app/src/commands/`. A command is an object; adding one takes two steps.

## 1. Write it

```ts
// app/src/commands/greet.ts
import type { Command } from '../terminal/types';

export const greet: Command = {
  name: 'greet',
  summary: 'Say hello',
  usage: 'greet [name]',
  category: 'system', // shell | files | system | network | games | display
  install: '/usr/bin', // omit for a shell builtin
  requiresLogin: true, // optional: reject guest
  become: true, // optional: require root
  run({ args, io, shell }) {
    io.writeln(`Hello, ${args[0] ?? shell.user}!`);
  },
};
```

## 2. Register it

Add it to `defaultCommands` in `app/src/commands/index.ts`. It then shows up in `help`, tab completion, `which`, and as `/usr/bin/greet` in the virtual filesystem.

## What `run` receives (`CommandContext`)

| Field      | Use                                                                                             |
| ---------- | ----------------------------------------------------------------------------------------------- |
| `args`     | Arguments after the command name (already unquoted, `$VAR`/`~` expanded)                        |
| `io`       | `stdin` (async iterable), `write`, `writeln`, `error`, `clear`, `readLine`, `sleep`, `playTone` |
| `shell`    | `cwd`, `env`, `history`, `vfs`, `resolve(path)`, `locate(name)`                                 |
| `api`      | The typed API client                                                                            |
| `display`  | Read/update theme, font, CRT                                                                    |
| `registry` | All registered commands                                                                         |
| `signal`   | Aborted on Ctrl+C. `io.readLine`, `io.sleep`, and `io.playTone` honour it                       |

Return a number for the exit code (default 0). Throwing is reported as `name: message` with exit code 1.

`requiresLogin` and `become` are enforced by the shell for both PATH and direct-path
execution, including commands run through `sudo`. They default to false.

## Conventions

- Errors go to `io.error`, with the `name: ` prefix, and return non-zero.
- Interactive programs loop on `await io.readLine({ prompt })`. See `commands/chat.ts` and `commands/basic.ts`.
- Stream commands consume piped or redirected input with `for await (const chunk of io.stdin)`.
- Reusable text-driven scenes can use the helpers in `commands/scenes.ts`.
- API calls: wrap in try/catch and use `reportApiError` from `commands/util.ts` so offline mode reads the same everywhere.
- A new API route needs three things: the wire type in `shared/src/api.ts`, the route in `api/src/routes/`, and a method on `ApiClient` in `app/src/api/client.ts`.
- Add a test. `tests/helpers/harness.ts` gives you a headless terminal; see `tests/unit/app/commands.test.ts`.

## Wrapping a remote host

Add the host to `REMOTE_HOSTS` in `shared/src/remote-hosts.ts`. A shortcut command (`telehack`, `batmud`, ...) is generated from it automatically, and the host joins the API allowlist. The connection itself is still a stub: see [deferred/telnet-bridge.md](deferred/telnet-bridge.md).

## Registering extra commands at runtime

`createRegistry(extra)` accepts additional commands, which is how tests inject fakes. Duplicate or invalid names throw at registration.
