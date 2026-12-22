# Shell features

**Status:** Partial

## Goal

Make `fush` feel more like a real shell without turning it into one.

## What exists today

Tokenizing with `'single'` / `"double"` quotes, backslash escapes, `$VAR` and `$?` expansion, leading `~`, `PATH` lookup, running by path (`/bin/ls`), tab completion for commands and paths, up/down history, Ctrl+C / Ctrl+L / Ctrl+U. Exit status is tracked in `$?`.

## Missing

| Feature                              | Notes                                                                                     |
| ------------------------------------ | ----------------------------------------------------------------------------------------- |
| Pipes `a \| b`, redirects `>` `<`    | Needs commands to read stdin. `Io` has no stdin stream today; `cat` refuses to read it    |
| `;`, `&&`, `\|\|`                    | Simple once the parser produces a command list instead of one command                     |
| Globbing `*.txt`                     | Expand against the `Vfs` after tokenizing                                                 |
| `export`, `unset`, `env`             | `shell.env` exists; just needs commands                                                   |
| Aliases, `~/.profile` execution      | `/home/guest/.profile` is a placeholder file today                                        |
| Writable filesystem commands         | `mkdir`, `touch`, `rm`, `cp`, `mv`, `echo > file`. `Vfs` already has `mkdirp`/`writeFile` |
| Scripts and `source`                 | Run a file of command lines                                                               |
| `grep`, `head`, `tail`, `wc`, `sort` | Meaningful only after pipes                                                               |
| `man` / `--help`                     | `help <cmd>` covers the basics now                                                        |
| Reverse history search (Ctrl+R)      |                                                                                           |
| Cursor-aware completion              | Completion only looks at the end of the line                                              |

## Proposed approach

1. Parser: turn a line into an AST (`Sequence > Pipeline > Command{argv, redirects}`) in `parse.ts`. Keep `tokenize()` as the word-splitting layer.
2. Give `Io` a `stdin` (async iterable of text) and let the shell wire stages together with in-memory queues. Commands that ignore stdin keep working unchanged.
3. Add the filesystem-mutating commands together with persistence, so changes survive a reload (see [accounts-and-persistence.md](accounts-and-persistence.md)).

## Tasks

- [ ] AST parser with tests
- [ ] stdin on `Io`, then pipes and redirects
- [ ] `env`, `export`, `alias`
- [ ] Globbing
- [ ] `mkdir` / `touch` / `rm` / `cp` / `mv`
