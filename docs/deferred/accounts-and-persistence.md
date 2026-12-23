# Accounts and persistence

**Status:** Simulated identities with browser-local home directories; real accounts are not started.

## Goal

Let a visitor have an identity (a login, a home directory that keeps its files, saved game state, a chat nick) instead of everyone being the anonymous `guest`.

## What exists today

- A terminal starts as the last logged-in user, or as `guest` with `/home/guest` if
  there is none. The username (never the password) is saved in `localStorage` under
  `fuku.user`. It is replaced by logging in as someone else and cleared by `logout`;
  `su` and `sudo` do not change it. Terminals already open keep their current user. After a successful login, the
  shell switches to `/home/<user>` and loads its browser-local home directory.
  `login` and `logout` prompt for a username and a password over 12 characters
  with uppercase, lowercase, a number, and a non-whitespace special character. Any
  password meeting that rule is accepted; it is not stored or verified against an
  account. Usernames are limited to safe path components.
- `su` and `sudo` simulate root access after login. `su [-l | -] [-c command] [root]`
  and `sudo [-u root] [--] command [args...]` support root only; other options and
  users are not implemented. `exit` leaves the root shell. `reboot` requires root,
  replays terminal boot, and starts again as the saved user without restarting the browser or server.
- These client-side checks are a game mechanic, **not authentication or security**.
  Do not use a real password. Local data is not protected from other browser users.
- Home files for logged-in users are saved in `localStorage` under `fuku.home.<user>`.
  `guest` is read-only and has no saved home. `mkdir`, `touch`, `rm`, `cp`, `mv`,
  and `>` / `>>` can write only inside the logged-in user's home, including when
  using simulated root. The filesystem elsewhere remains read-only.
- Each new home has a default `.profile`; saved changes replace that default.
  Predefined profiles are configured in `app/src/terminal/homes.ts`. The `joshua`
  profile runs `/usr/local/bin/joshua && logout`; its executable is owned by
  `joshua` and only executable by that user or simulated root.
- Browser storage is local to the browser and origin, can be cleared or unavailable,
  and is not private from someone with access to the browser. The login and VFS
  permissions are a simulation, not protection of the stored data.
- Display settings are stored separately in `localStorage` (`fuku.display`).

## Open questions

- Do we want accounts at all? A lighter option is **anonymous persistence**: a random id in `localStorage` that owns a server-side home directory.
- If accounts: registration flow in the terminal (`register`, `login`, `passwd`), password hashing (argon2id), sessions (httpOnly cookie), email or no email, and account recovery.
- Storage: SQLite file for a first version; Postgres if it must scale.
- Quotas: max files, max bytes per user. Abuse: this is user-generated content on a public site.
- Privacy and data retention policy.

## Proposed approach

1. Keep browser-local persistence until real accounts are designed.
2. If server persistence is added later, make the API session-aware and enforce
   per-user authorization and quotas on the server.

## Tasks

- [ ] Decide: anonymous id vs real accounts
- [x] Writable home directories and file commands
- [x] Browser-local per-user home storage
- [ ] `/api/fs/home` GET/PUT with quotas
- [ ] `login` / `register` / `logout` / `passwd` commands (if accounts)
- [ ] Tests for quota and path-escape attempts (`../..`)
