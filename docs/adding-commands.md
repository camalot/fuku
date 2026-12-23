# Adding a command

Commands live in `app/src/commands/`. A command is an object; adding one takes two steps.

## 1. Write it

```ts
// app/src/commands/greet.ts
import type { Command } from '../terminal/types'

export const greet: Command = {
  name: 'greet',
  summary: 'Say hello',
  usage: 'greet [name]',
  category: 'system', // shell | files | system | network | games | display
  install: '/usr/bin', // omit for a shell builtin
  requiresLogin: true, // optional: reject guest
  become: true, // optional: require root
  run({ args, io, shell }) {
    io.writeln(`Hello, ${args[0] ?? shell.user}!`)
  },
}
```

## 2. Register it

Add it to `defaultCommands` in `app/src/commands/index.ts`. It then shows up in `help`, tab completion, `which`, and as `/usr/bin/greet` in the virtual filesystem.

## What `run` receives (`CommandContext`)

| Field      | Use                                                                                                           |
| ---------- | ------------------------------------------------------------------------------------------------------------- |
| `args`     | Arguments after the command name (already unquoted, `$VAR`/`~` expanded)                                      |
| `io`       | `stdin` (async iterable), `write`, `writeln`, `error`, `clear`, `readLine`, `sleep`, `playTone`, `openScreen` |
| `shell`    | `cwd`, `env`, `history`, `vfs`, `resolve(path)`, `locate(name)`                                               |
| `api`      | The typed API client                                                                                          |
| `display`  | Read/update theme, font, CRT                                                                                  |
| `registry` | All registered commands                                                                                       |
| `signal`   | Aborted on Ctrl+C. `io.readLine`, `io.sleep`, and `io.playTone` honour it                                     |

Return a number for the exit code (default 0). Throwing is reported as `name: message` with exit code 1.

`requiresLogin` and `become` are enforced by the shell for both PATH and direct-path
execution, including commands run through `sudo`. They default to false.

## Conventions

- Errors go to `io.error`, with the `name: ` prefix, and return non-zero.
- Interactive programs loop on `await io.readLine({ prompt })`. See `commands/chat.ts` and `commands/basic.ts`.
- Games go in `app/src/commands/games/`, one per file, and register themselves. Wrap them with `defineGame()` from `games/support/define.ts`, which installs them in `/usr/games`. To offer another round, call `playAgain(io)` from the same file after a win or loss, as `hangman` does. Keep helpers in `support/` and word lists in `data/`.
- Interactive programs that should survive Ctrl+C can run each step inside `shell.interruptible(io => ...)`, as `basic` does.
- Full-screen programs can use `io.openScreen()` for an 80x24 ANSI terminal. Subscribe with `onInput`, write output with `write`, and always call `close()` in `finally`.
- Stream commands consume piped or redirected input with `for await (const chunk of io.stdin)`.
- Reusable text-driven scenes can use the helpers in `commands/scenes.ts`.
- API calls: wrap in try/catch and use `reportApiError` from `commands/util.ts` so offline mode reads the same everywhere.
- A new API route needs three things: the wire type in `shared/src/api.ts`, the route in `api/src/routes/`, and a method on `ApiClient` in `app/src/api/client.ts`.
- Add a test. `tests/helpers/harness.ts` gives you a headless terminal; see `tests/unit/app/commands.test.ts`.

### Scene hotkeys

`waitFor(io, prompt, pattern, retry, retryType, hotkey)` accepts a hotkey string or
an array of strings, such as `['CTRL+C', 'CTRL+ALT+X', 'ESC', 'X', 'F1']`.
Keys match `KeyboardEvent.key` case-insensitively; modifiers must match exactly.
Use `ESC` for Escape, `SPACE` for space, and `CTRL`, `ALT`, `SHIFT`, or `META`
as modifiers. A matched key is consumed before terminal shortcuts run; other keys
continue through normal input handling. Browsers or the operating system may reserve
some shortcuts.

A matching hotkey immediately returns `{ type: 'hotkey', response: configuredHotkey }`.
A submitted line matching the pattern still returns a string. `runScene` wait steps
also accept `hotkey`; either a matching line or hotkey advances the scene.

## Wrapping a remote host

Add the host and port to `REMOTE_HOSTS` in `shared/src/remote-hosts.ts`. A shortcut command (`telehack`, `batmud`, ...) is generated from it automatically, and the exact host and port join the API allowlist. Set `encoding: 'cp437'` for legacy BBSes; otherwise UTF-8 is used. See [telnet-bridge.md](deferred/telnet-bridge.md) for limits and deployment considerations.

## Registering extra commands at runtime

`createRegistry(extra)` accepts additional commands, which is how tests inject fakes. Duplicate or invalid names throw at registration.
