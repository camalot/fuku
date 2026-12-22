# Accounts and persistence

**Status:** Simulated terminal identities only; real accounts and persistence are not started.

## Goal

Let a visitor have an identity (a login, a home directory that keeps its files, saved game state, a chat nick) instead of everyone being the anonymous `guest`.

## What exists today

- Each terminal starts as `guest` with `/home/guest`. After a successful login, the
  shell switches to `/home/<user>` and creates that directory in the in-memory VFS if
  needed. `login` and `logout` prompt for a username and a password over 12 characters
  with uppercase, lowercase, a number, and a non-whitespace special character. Any
  password meeting that rule is accepted; it is not stored or verified against an
  account. Usernames are limited to safe path components.
- `su` and `sudo` simulate root access after login. `su [-l | -] [-c command] [root]`
  and `sudo [-u root] [--] command [args...]` support root only; other options and
  users are not implemented. `exit` leaves the root shell. `reboot` requires root,
  replays terminal boot, and returns to guest without restarting the browser or server.
- These client-side checks are a game mechanic, **not authentication or security**.
  Do not use a real password. Nothing is persisted or protected from other clients.
- The filesystem is read-only to the user and reset on every page load.
- The only persisted state is display settings in `localStorage` (`fuku.display`).

## Open questions

- Do we want accounts at all? A lighter option is **anonymous persistence**: a random id in `localStorage` that owns a server-side home directory.
- If accounts: registration flow in the terminal (`register`, `login`, `passwd`), password hashing (argon2id), sessions (httpOnly cookie), email or no email, and account recovery.
- Storage: SQLite file for a first version; Postgres if it must scale.
- Quotas: max files, max bytes per user. Abuse: this is user-generated content on a public site.
- Privacy and data retention policy.

## Proposed approach

1. Make the `Vfs` writable and add `mkdir`/`touch`/`rm`/`echo >` (see [shell-features.md](shell-features.md)).
2. Persist `/home/<user>` only. The rest of the tree stays an immutable image. Save as a JSON diff via `PUT /api/fs/home` (debounced), load it with `GET /api/fs/tree` after boot.
3. Start with anonymous persistence, then add `login`/`register` as normal commands using `io.readLine({ secret: true })`. The `secret` option already exists.
4. Make the API session-aware: Fastify cookie plugin, a `request.user` decorator, and per-user scoping on every route that touches state.

## Tasks

- [ ] Decide: anonymous id vs real accounts
- [ ] Writable `Vfs` + file commands
- [ ] Storage layer and schema
- [ ] `/api/fs/home` GET/PUT with quotas
- [ ] `login` / `register` / `logout` / `passwd` commands (if accounts)
- [ ] Tests for quota and path-escape attempts (`../..`)
