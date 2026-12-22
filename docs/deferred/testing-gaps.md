# Testing gaps

**Status:** Partial

## What exists today

59 tests: shared logic, the headless terminal (shell, session, commands) and the API routes. See [../testing.md](../testing.md).

## Not covered

- **React components.** `Terminal.tsx` (caret rendering, key handling, auto-scroll) and `CrtFrame.tsx` have no tests. Add `jsdom` + `@testing-library/react` to `tests/`, with `@vitejs/plugin-react` in `vitest.config.ts`.
- **End to end.** A Playwright suite that boots the real app against the real API: type commands, Tab, Ctrl+C, theme change, offline fallback when the API is down. During development this was checked by hand through the Chrome DevTools protocol; that script is a good starting point.
- **Visual regression** of the CRT look per theme.
- **Coverage reporting** and a threshold in CI.
- **API under load**, and the WebSocket features once they exist ([chat.md](chat.md), [telnet-bridge.md](telnet-bridge.md)).

## Tasks

- [ ] jsdom + Testing Library setup and a first `Terminal` test
- [ ] Playwright smoke test in CI
- [ ] Coverage in CI
