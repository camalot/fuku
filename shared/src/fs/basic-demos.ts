import type { VfsNode } from './vfs'

const HELLO = `' The traditional first program.
INPUT "What is your name"; name$
IF name$ = "" THEN name$ = "stranger"
FOR i = 1 TO 5
  PRINT TAB(i * 2); "Hello, "; name$; "!"
NEXT i
`

const TEN_PRINT = `10 REM An endless maze. Press Ctrl+C to stop it.
20 PRINT MID$("/\\", INT(RND * 2) + 1, 1);
30 GOTO 20
`

const GUESS = `' Guess the number, with labels instead of line numbers.
RANDOMIZE TIMER

NewGame:
target = INT(RND * 100) + 1
tries = 0
PRINT "I am thinking of a number from 1 to 100."

Ask:
INPUT "Your guess"; guess
tries = tries + 1
SELECT CASE guess
  CASE IS < target
    PRINT "Too low."
    GOTO Ask
  CASE IS > target
    PRINT "Too high."
    GOTO Ask
END SELECT

PRINT "You got it in"; tries; "tries!"
INPUT "Play again (y/n)"; again$
IF LCASE$(LEFT$(again$, 1)) = "y" THEN GOTO NewGame
PRINT "Bye!"
`

const file = (content: string): VfsNode => ({ type: 'file', content })

/** Programs in /usr/share/basic, loadable by name from the BASIC prompt. */
export const BASIC_DEMOS: Record<string, VfsNode> = {
  'hello.bas': file(HELLO),
  '10print.bas': file(TEN_PRINT),
  'guess.bas': file(GUESS),
}
