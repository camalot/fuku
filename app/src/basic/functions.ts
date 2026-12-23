import { BasicError } from './lexer'
import { finite, formatNumber, limited, round, toLong, type Runtime, type Value } from './runtime'

export interface BasicFunction {
  /** One letter per argument: n(umber), s(tring) or x (either). Those after `?` are optional. */
  args: string
  returns: 'string' | 'number'
  // Arguments are checked against `args` when the program is compiled.
  call(rt: Runtime, ...args: never[]): Value
}

const num = (args: string, call: BasicFunction['call']): BasicFunction => ({ args, returns: 'number', call })
const str = (args: string, call: BasicFunction['call']): BasicFunction => ({ args, returns: 'string', call })

function count(n: number): number {
  const rounded = round(n)
  if (rounded < 0 || rounded > 32_767) throw new BasicError('Illegal function call')
  return rounded
}

function position(n: number): number {
  const at = count(n)
  if (at === 0) throw new BasicError('Illegal function call')
  return at
}

function domain(ok: boolean, value: number): number {
  if (!ok) throw new BasicError('Illegal function call')
  return finite(value)
}

const pad = (n: number): string => String(n).padStart(2, '0')

export const FUNCTIONS: ReadonlyMap<string, BasicFunction> = new Map(
  Object.entries({
    ABS: num('n', (_, n: number) => Math.abs(n)),
    INT: num('n', (_, n: number) => Math.floor(n)),
    FIX: num('n', (_, n: number) => Math.trunc(n)),
    CINT: num('n', (_, n: number) => toLong(n)),
    CLNG: num('n', (_, n: number) => toLong(n)),
    SGN: num('n', (_, n: number) => Math.sign(n)),
    SQR: num('n', (_, n: number) => domain(n >= 0, Math.sqrt(n))),
    SIN: num('n', (_, n: number) => Math.sin(n)),
    COS: num('n', (_, n: number) => Math.cos(n)),
    TAN: num('n', (_, n: number) => Math.tan(n)),
    ATN: num('n', (_, n: number) => Math.atan(n)),
    EXP: num('n', (_, n: number) => finite(Math.exp(n))),
    LOG: num('n', (_, n: number) => domain(n > 0, Math.log(n))),
    RND: num('?n', (rt, n?: number) => rt.random(n)),
    TIMER: num('', () => {
      const now = new Date()
      return now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds() + now.getMilliseconds() / 1000
    }),
    LEN: num('s', (_, s: string) => s.length),
    ASC: num('s', (_, s: string) => domain(s.length > 0, s.charCodeAt(0))),
    VAL: num('s', (_, s: string) => {
      const match = /^\s*[+-]?(?:\d+\.?\d*|\.\d+)(?:[ED][+-]?\d+)?/i.exec(s)
      return match ? finite(Number(match[0].toUpperCase().replace('D', 'E'))) : 0
    }),
    CHR$: str('n', (_, n: number) => {
      const code = round(n)
      if (code < 0 || code > 255) throw new BasicError('Illegal function call')
      return String.fromCharCode(code)
    }),
    STR$: str('n', (_, n: number) => (n < 0 ? '' : ' ') + formatNumber(n)),
    HEX$: str('n', (_, n: number) => (toLong(n) >>> 0).toString(16).toUpperCase()),
    OCT$: str('n', (_, n: number) => (toLong(n) >>> 0).toString(8)),
    LEFT$: str('sn', (_, s: string, n: number) => s.slice(0, count(n))),
    RIGHT$: str('sn', (_, s: string, n: number) => s.slice(Math.max(0, s.length - count(n)))),
    MID$: str('sn?n', (_, s: string, at: number, n?: number) => {
      const from = position(at) - 1
      return s.slice(from, n === undefined ? undefined : from + count(n))
    }),
    UCASE$: str('s', (_, s: string) => s.toUpperCase()),
    LCASE$: str('s', (_, s: string) => s.toLowerCase()),
    LTRIM$: str('s', (_, s: string) => s.replace(/^ +/, '')),
    RTRIM$: str('s', (_, s: string) => s.replace(/ +$/, '')),
    SPACE$: str('n', (_, n: number) => ' '.repeat(count(n))),
    STRING$: str('nx', (_, n: number, x: Value) => {
      const char = typeof x === 'string' ? x.slice(0, 1) : String.fromCharCode(count(x))
      if (!char) throw new BasicError('Illegal function call')
      return limited(char.repeat(count(n)))
    }),
    INSTR: num('xs?s', (_, first: Value, second: string, third?: string) => {
      if (typeof first === 'string') {
        if (third !== undefined) throw new BasicError('Type mismatch')
        return first.indexOf(second) + 1
      }
      if (third === undefined) throw new BasicError('Type mismatch')
      const from = position(first)
      return from > second.length ? 0 : second.indexOf(third, from - 1) + 1
    }),
    DATE$: str('', () => {
      const now = new Date()
      return `${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${now.getFullYear()}`
    }),
    TIME$: str('', () => {
      const now = new Date()
      return `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
    }),
  } satisfies Record<string, BasicFunction>),
)
