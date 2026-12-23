# BASIC interpreter

**Status:** Partial

## Goal

`basic` drops you into a Microsoft-style BASIC that leans toward QBasic: line numbers are optional and labels can be names. Visitors can type in programs, save them to their home directory, and run the demos in `/usr/share/basic`.

## What exists today

Programs run only in the browser. The API never sees or runs them, and a program can only print, read input, sleep and beep: it has no access to the shell or the network.

The interpreter is in `app/src/basic/` and knows nothing about the terminal; `app/src/commands/basic.ts` adds the prompt and files.

| File           | Role                                                                          |
| -------------- | ----------------------------------------------------------------------------- |
| `lexer.ts`     | Source line to tokens                                                         |
| `compiler.ts`  | Tokens to a flat list of closures; blocks and `GOTO` become jumps in the list |
| `functions.ts` | Built-in functions                                                            |
| `runtime.ts`   | Variables, output formatting, and the run loop                                |
| `source.ts`    | The program being edited                                                      |

The run loop yields to the browser about every 12 ms, so endless loops do not freeze the tab and Ctrl+C always works. Ctrl+C stops the program but not BASIC.

### Language

- Statements: `PRINT`/`?` (`;`, `,`, `TAB`, `SPC`), `LET`, `INPUT`, `LINE INPUT`, `IF`/`ELSEIF`/`ELSE`/`END IF` (one line or block), `FOR`/`NEXT`, `WHILE`/`WEND`, `DO`/`LOOP` with `WHILE` or `UNTIL`, `EXIT FOR`/`EXIT DO`, `SELECT CASE`, `GOTO`, `GOSUB`/`RETURN`, `ON ... GOTO`/`GOSUB`, `DIM`, `REDIM`, `CONST`, `DATA`/`READ`/`RESTORE`, `SWAP`, `RANDOMIZE`, `CLS`, `SLEEP`, `BEEP`, `SOUND`, `REM`/`'`, `END`, `STOP`.
- Operators: `^`, `*`, `/`, `\`, `MOD`, `+`, `-`, comparisons, `NOT`, `AND`, `OR`, `XOR`, `EQV`, `IMP`. True is -1.
- Functions: `ABS` `ASC` `ATN` `CHR$` `CINT` `CLNG` `COS` `DATE$` `EXP` `FIX` `HEX$` `INSTR` `INT` `LBOUND` `LCASE$` `LEFT$` `LEN` `LOG` `LTRIM$` `MID$` `OCT$` `RIGHT$` `RND` `RTRIM$` `SGN` `SIN` `SPACE$` `SQR` `STR$` `STRING$` `TAN` `TIME$` `TIMER` `UBOUND` `UCASE$` `VAL`.
- Types: `$`, `%`, `&`, `!`, `#` suffixes or `DIM x AS type`. `SINGLE` and `DOUBLE` are both stored as doubles and print seven significant digits.

### Prompt

`RUN`, `LIST`, `EDIT`, `INSERT`, `DELETE`, `NEW`, `SAVE`, `LOAD`, `FILES`, `HELP`, `BYE`. Type a numbered line to add it, as in GW-BASIC, or use `EDIT` to type a program without line numbers; `LIST` then numbers the lines in a margin for `EDIT n`, `INSERT n` and `DELETE n`. `basic file.bas` runs a program from the shell.

Differences from the originals:

- `RND` is random from the start; use `RANDOMIZE n` for a repeatable sequence.
- `SAVE` always writes text and needs a login.

## Tasks

- [x] Choose dialect
- [x] Lexer, compiler and runtime with tests
- [x] `SAVE`/`LOAD`
- [x] Ship demo programs (hello, guess-the-number, 10 PRINT)
- [ ] `SUB`, `FUNCTION`, `DEF FN`
- [ ] `PRINT USING`
- [ ] `INKEY$`, `LOCATE`, `COLOR` (need the full-screen terminal, `io.openScreen()`)
