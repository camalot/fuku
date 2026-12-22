# Shell features

**Status:** Partial — shell features implemented; writable filesystem commands deferred

## Goal

Make `fush` feel more like a real shell without turning it into one.

## What exists today

Supports an AST parser for command sequences, `&&` / `||`, pipelines, and input redirects; quote-aware tokenization and globbing; `$VAR` / `$?`, leading `~`, `PATH`, aliases, `export`, `unset`, and `env`; `source` / `sh` scripts and automatic `~/.profile` execution; stdin-aware `cat`, `grep`, `head`, `tail`, `wc`, and `sort`; command `--help` and `man`; tab completion at the cursor, up/down history, Ctrl+R reverse search, Ctrl+C / Ctrl+L / Ctrl+U. Exit status is tracked in `$?`.

## Missing

| Feature                      | Notes                                                                                     |
| ---------------------------- | ----------------------------------------------------------------------------------------- |
| Output redirects `>` / `>>`  | Deferred with writable filesystem support                                                 |
| Writable filesystem commands | `mkdir`, `touch`, `rm`, `cp`, `mv`, `echo > file`. `Vfs` already has `mkdirp`/`writeFile` |

## Implementation notes

1. Implement shell parsing, command chaining, stdin, and pipelines without changing the existing command registry model.
2. Defer file-writing commands and output redirects until filesystem persistence is ready (see [accounts-and-persistence.md](accounts-and-persistence.md)).

## Tasks

- [x] AST parser with tests
- [x] stdin on `Io`, pipes, and input redirects (output redirects deferred)
- [x] `env`, `export`, `unset`, `alias`, and `~/.profile`
- [x] Globbing
- [x] Scripts, `source`, `grep`, `head`, `tail`, `wc`, and `sort`
- [x] `man`, `--help`, reverse history search, and cursor-aware completion
- [ ] `mkdir` / `touch` / `rm` / `cp` / `mv`
