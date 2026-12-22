# fuku.io docs

| Doc                                      | What it covers                                                       |
| ---------------------------------------- | -------------------------------------------------------------------- |
| [architecture.md](architecture.md)       | Repo layout, how the pieces fit, the terminal engine                 |
| [adding-commands.md](adding-commands.md) | How to register a new terminal command (the main extension point)    |
| [testing.md](testing.md)                 | How tests are organised and how to write one                         |
| [deferred/](deferred/README.md)          | Everything stubbed or postponed, one doc per topic, ready to pick up |

## Quick start

```sh
pnpm install
task dev        # or: pnpm dev   -> app on :5173, API on :3001
task check      # everything CI runs
```

`task` is [go-task](https://taskfile.dev); every task just wraps a pnpm script, so the two stay in step.
