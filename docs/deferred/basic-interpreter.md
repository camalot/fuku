# BASIC interpreter

**Status:** Stub

## Goal

`basic` drops you into a period-appropriate BASIC: numbered lines, `RUN`, `LIST`, `SAVE`/`LOAD` against the virtual filesystem, so visitors can type in programs (and so the site can ship demo programs in `/usr/share/basic`).

## What exists today

`app/src/commands/basic.ts`: prints a banner and `READY.`, understands `PRINT "text"` (or `?`) in immediate mode and `BYE`; everything else prints `?SYNTAX ERROR`.

## Open questions

- Which dialect? (Commodore BASIC V2 feel, Microsoft BASIC, or something simpler.) This decides number formatting, string functions and error messages.
- Sandboxing: infinite loops must be interruptible (Ctrl+C already aborts `ctx.signal`) and must not freeze the tab; the interpreter needs to yield regularly.
- Should programs be able to call terminal commands, or reach the network? Suggest no.

## Proposed approach

- Put the interpreter in `app/src/basic/` (or `shared/` if the API should ever run programs): tokenizer, parser to an AST, then an async tree-walking evaluator that `await`s `io.sleep(0)` every N statements to yield and honour the abort signal.
- Statements to start: `PRINT`, `LET`, `INPUT`, `IF/THEN`, `GOTO`, `GOSUB/RETURN`, `FOR/NEXT`, `REM`, `END`, `DIM`. Functions: `INT`, `RND`, `LEN`, `LEFT$`, `RIGHT$`, `MID$`, `STR$`, `VAL`.
- Direct-mode commands: `RUN`, `LIST`, `NEW`, `SAVE "name"`, `LOAD "name"`.
- `INPUT` maps to `io.readLine`.
- Pure functions in, text out: easy to unit test without the terminal.

## Tasks

- [ ] Choose dialect
- [ ] Tokenizer + parser + evaluator with tests
- [ ] `SAVE`/`LOAD` (depends on writable filesystem in [accounts-and-persistence.md](accounts-and-persistence.md))
- [ ] Ship demo programs (hello, guess-the-number, 10 PRINT)
