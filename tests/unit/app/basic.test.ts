import { describe, expect, it } from 'vitest'
import { compile } from '../../../app/src/basic/compiler'
import { BasicError } from '../../../app/src/basic/lexer'
import { Runtime, type BasicHost } from '../../../app/src/basic/runtime'
import { ProgramSource } from '../../../app/src/basic/source'

/** Run a program and return everything it printed, including the final error if any. */
async function run(program: string, answers: string[] = []): Promise<string> {
  let output = ''
  const host: BasicHost = {
    write: text => void (output += text),
    clear: () => void (output += '<CLS>'),
    readLine: prompt => {
      const answer = answers.shift()
      if (answer === undefined) return Promise.reject(new Error('unexpected INPUT'))
      output += `${prompt}${answer}\n`
      return Promise.resolve(answer)
    },
    sleep: () => Promise.resolve(),
    tone: () => Promise.resolve(),
  }
  const source = new ProgramSource()
  source.load(program)
  try {
    await new Runtime(host).run(compile(source.lines))
  } catch (err) {
    if (!(err instanceof BasicError)) throw err
    output += `${err.message} in line ${source.label(err.line!)}`
  }
  return output
}

describe('BASIC programs', () => {
  it.each([
    [
      'formats numbers like Microsoft BASIC',
      'PRINT 1; -2; .5; 1 / 3; 1E20; 0.1 + 0.2',
      ' 1 -2  .5  .3333333  1E+20  .3 \n',
    ],
    ['uses 14-column print zones and TAB', 'PRINT "A", "B"; TAB(20); "C"', 'A             B    C\n'],
    [
      'follows operator precedence',
      'PRINT -2 ^ 2; 2 + 3 * 4; 7 \\ 2; -7 MOD 3; NOT 0; 1 = 1 AND 2 > 3',
      '-4  14  3 -1 -1  0 \n',
    ],
    ['rounds halves to even in INTEGER variables', 'a% = 2.5: b% = 3.5: PRINT a%; b%', ' 2  4 \n'],
    [
      'has string functions',
      'PRINT MID$("HELLO", 2, 3); LEFT$("AB", 9); INSTR("HELLO", "L"); STR$(5); VAL("12X")',
      'ELLAB 3  5 12 \n',
    ],
    ['ignores case and comments', "x = 1 ' set\nREM nothing: PRINT 9\nPrint X", ' 1 \n'],
    ['skips a FOR loop that should not run', 'FOR i = 5 TO 1: PRINT i: NEXT\nPRINT "done"', 'done\n'],
    [
      'closes nested loops with one NEXT',
      'FOR i = 1 TO 2: FOR j = 3 TO 1 STEP -2: PRINT i; j;: NEXT j, i',
      ' 1  3  1  1  2  3  2  1 \n',
    ],
    ['pairs ELSE with the nearest IF', 'IF 1 THEN IF 0 THEN PRINT "a" ELSE PRINT "b" ELSE PRINT "c"', 'b\n'],
    ['wraps output at 80 columns', 'PRINT STRING$(81, "*")', `${'*'.repeat(80)}\n*\n`],
    [
      'reads DATA and restores to a label',
      'READ a$, b\nRESTORE More\nREAD c$\nPRINT a$; b; c$\nDATA hi there, 4\nMore:\nDATA "x, y"',
      'hi there 4 x, y\n',
    ],
    [
      'has multi-dimensional arrays with bounds',
      'DIM g(1 TO 2, 3)\ng(2, 3) = 7: PRINT g(2, 3); LBOUND(g); UBOUND(g, 2)',
      ' 7  1  3 \n',
    ],
  ])('%s', async (_, program, expected) => {
    expect(await run(program)).toBe(expected)
  })

  it('runs classic numbered programs in line order of the listing', async () => {
    expect(await run('10 FOR I=1 TO 2\n20 GOSUB 100\n30 NEXT\n40 END\n100 PRINT I\n110 RETURN')).toBe(' 1 \n 2 \n')
  })

  it('runs programs with labels and no line numbers', async () => {
    const program = `
      n = 0
      Again:
        n = n + 1
        GOSUB Show
        IF n < 3 THEN GOTO Again
        ON n GOTO Never, Never, Done
      Never: PRINT "never"
      Done:
        END
      Show:
        PRINT n;
        RETURN`
    expect(await run(program)).toBe(' 1  2  3 \n')
  })

  it('has block IF, SELECT CASE, WHILE and DO', async () => {
    const program = `
      WHILE i < 5
        i = i + 1
        IF i = 1 THEN
          PRINT "one"
        ELSEIF i = 2 THEN
          PRINT "two"
        ELSE
          SELECT CASE i
            CASE 3, 9: PRINT "three"
            CASE IS > 4: PRINT "big"
            CASE ELSE: PRINT "other"
          END SELECT
        END IF
      WEND
      DO
        i = i - 1
        IF i = 2 THEN EXIT DO
      LOOP UNTIL i = 0
      PRINT i`
    expect(await run(program)).toBe('one\ntwo\nthree\nother\nbig\n 2 \n')
  })

  it('asks again when INPUT does not fit the variables', async () => {
    const output = await run('INPUT "Name, age"; n$, a\nPRINT n$; a', ['Bob', 'Bob, old', '"Smith, J", 42'])
    expect(output).toBe(
      'Name, age? Bob\nRedo from start\nName, age? Bob, old\nRedo from start\nName, age? "Smith, J", 42\nSmith, J 42 \n',
    )
  })

  it('repeats random numbers for the same seed', async () => {
    const [a, b] = (await run('RANDOMIZE 7: PRINT RND\nRANDOMIZE 7: PRINT RND')).split('\n')
    expect(a).toBe(b)
  })

  it.each([
    ['10 PRINT 1\n20 PRINT 1/0', ' 1 \nDivision by zero in line 20'],
    ['PRINT 1\nGOTO Nowhere', 'Label not defined in line 2'],
    ['10 GOTO 50', 'Undefined line number in line 10'],
    ['a$ = 5', 'Type mismatch in line 1'],
    ['a% = 40000', 'Overflow in line 1'],
    ['PRINT x(11)', 'Subscript out of range in line 1'],
    ['DIM a(9999999)', 'Out of memory in line 1'],
    ['FOR i = 1 TO 2', 'FOR without NEXT in line 1'],
    ['NEXT', 'NEXT without FOR in line 1'],
    ['RETURN', 'RETURN without GOSUB in line 1'],
    ['10 GOSUB 10', 'Out of stack space in line 10'],
    ['PRINT "a" "b" +', 'Syntax error in line 1'],
    ['READ a', 'Out of DATA in line 1'],
  ])('reports %j', async (program, expected) => {
    expect(await run(program)).toBe(expected)
  })
})
