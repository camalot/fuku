# Testing

Everything lives in `tests/` and runs with Vitest (`pnpm test`, `task test`, `task test:watch`).

```
tests/
  helpers/harness.ts   headless terminal: real shell/registry/VFS, fake API, no boot animation
  unit/shared/         path helpers, Vfs, remote-host allowlist
  unit/app/            tokenizer, registry, shell, session input handling, commands, display store
  api/                 Fastify routes via app.inject()
```

The terminal engine has no DOM, so almost all behaviour is tested without a browser.

## Writing a command test

```ts
const t = await createTestTerminal({ api: { motd: async () => ({ motd: 'hi' }) } });
await t.run('motd'); // types the line, presses Enter, waits for the prompt
expect(t.screen()).toContain('hi');
```

- `t.screen()` is the output lines. The live prompt is not one of them (it is the input row), so the last output line is `screen().at(-1)`.
- For interactive programs use `await t.send('line')` instead of `run`, then `await t.session.whenPrompt()` once the program should have exited.
- Pass extra `commands` to inject throwaway commands.

## Not covered yet

See [deferred/testing-gaps.md](deferred/testing-gaps.md): React component tests and browser end-to-end tests.
