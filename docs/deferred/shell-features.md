# Shell features

**Status:** Partial — shell features and browser-local home directories implemented

## Goal

Make `fush` feel more like a real shell without turning it into one.

## What exists today

Supports an AST parser for command sequences, `&&` / `||`, pipelines, and redirects; quote-aware tokenization and globbing; `$VAR` / `$?`, leading `~`, `PATH`, aliases, `export`, `unset`, and `env`; `source` / `sh` scripts and automatic `~/.profile` execution on login; stdin-aware `cat`, `grep`, `head`, `tail`, `wc`, and `sort`; command `--help` and `man`; tab completion at the cursor, up/down history, Ctrl+R reverse search, Ctrl+C / Ctrl+L / Ctrl+U. Exit status is tracked in `$?`.

## Missing

| Feature                         | Notes                                                                                    |
| ------------------------------- | ---------------------------------------------------------------------------------------- |
| Full POSIX filesystem semantics | File commands support a deliberately small set of options; symlinks are not implemented. |

## Implementation notes

1. Implement shell parsing, command chaining, stdin, and pipelines without changing the existing command registry model.
2. Keep shell writes within the logged-in user's browser-local home (see [accounts-and-persistence.md](accounts-and-persistence.md)).

## Tasks

- [x] AST parser with tests
- [x] stdin on `Io`, pipes, and input redirects (output redirects deferred)
- [x] `env`, `export`, `unset`, `alias`, and `~/.profile`
- [x] Globbing
- [x] Scripts, `source`, `grep`, `head`, `tail`, `wc`, and `sort`
- [x] `man`, `--help`, reverse history search, and cursor-aware completion
- [x] `mkdir` / `touch` / `rm` / `cp` / `mv` and output redirects within the current home
