# fuku.io

A website that behaves like an old terminal. Green phosphor on a curved CRT, a small shell, a virtual Unix-style filesystem, and commands for everything. Some of it is real; the rest is stubbed and documented in [docs/deferred](docs/deferred/README.md).

## Stack

React 19 + TypeScript + Vite (app) · Node + Fastify (API) · pnpm workspaces · Vitest · ESLint + Prettier · go-task · GitHub Actions

## Layout

```
app/      frontend            api/    backend
shared/   shared types/logic  tests/  all tests
docs/     documentation
```

## Run it

Requires Node 22+, [pnpm](https://pnpm.io) and (optionally) [go-task](https://taskfile.dev).

```sh
pnpm install
task dev          # or: pnpm dev
```

The app is on http://localhost:5173 and the API on http://localhost:3001 (Vite proxies `/api`).

To build and run the production container, serving the app and API on the same origin:

```sh
task container:build
task container:run
```

Open http://localhost:8080. The image runs tests during its build; `PORT`, `HOST` and
`LOG_LEVEL` can be overridden at runtime.

For containerized development with live frontend and API updates, run `task container:dev`
(requires Docker Compose with Watch support). The Vite app is at http://localhost:5173
and the API at http://localhost:3001. Source changes are synced into the container;
dependency changes rebuild the image. Press Ctrl+C to stop.

| Task                            | What it does                               |
| ------------------------------- | ------------------------------------------ |
| `task dev`                      | App and API together                       |
| `task check`                    | Format check, lint, typecheck, test, build |
| `task test` / `task test:watch` | Vitest                                     |
| `task lint:fix` / `task format` | Autofix                                    |
| `task build`                    | Production builds of app and API           |

Try these in the terminal: `help`, `ls /bin`, `cat /etc/motd`, `telnet`, `theme amber`, `chat`, `basic`,
`hangman`, `guess`, `wumpus`, `fortune`.

`logout` prompts for a simulated login. Any password longer than 12 characters with
uppercase, lowercase, a number and a special character works; do not use a real
password. New sessions in the same browser start as the last logged-in user until
`logout`. `su`, `sudo` and `reboot` are terminal simulations, not security controls.

## Docs

Start at [docs/README.md](docs/README.md). To add a command see [docs/adding-commands.md](docs/adding-commands.md).
