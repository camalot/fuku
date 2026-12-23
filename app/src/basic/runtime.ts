import { BasicError, type DataItem } from './lexer'

export type Value = number | string
/** String, any number, INTEGER (16-bit) or LONG (32-bit). */
export type Kind = 'string' | 'number' | 'integer' | 'long'

/** Everything a program can do to the outside world. There is deliberately no shell or network here. */
export interface BasicHost {
  write(text: string): void
  clear(): void
  readLine(prompt: string): Promise<string>
  /** Must reject when the user presses Ctrl+C. */
  sleep(ms: number): Promise<void>
  tone(frequency: number, ms: number): Promise<void>
}

/** One compiled statement. Return a promise only when it has to wait. */
export type Op = (rt: Runtime) => void | Promise<void>

export interface Compiled {
  ops: Op[]
  /** Source line index of each op. */
  lines: number[]
  entry: number
  data: DataItem[]
}

interface BasicArray {
  bounds: readonly (readonly [low: number, high: number])[]
  data: Value[]
}

const WIDTH = 80
const ZONE = 14
const MAX_STRING = 32_767
const MAX_ELEMENTS = 1_000_000
const MAX_GOSUBS = 10_000
/** How long a program may compute before letting the browser draw and handle keys. */
const SLICE_MS = 12
const FLUSH_CHARS = 4096

export class Runtime {
  pc = 0
  /** Loop limits and SELECT CASE values, indexed by the compiler. */
  slots: Value[][] = []
  data: DataItem[] = []
  dataAt = 0
  column = 0
  /** Index of the source line being executed. */
  line = 0

  private variables = new Map<string, Value>()
  private arrays = new Map<string, BasicArray>()
  private gosubs: number[] = []
  private ops: Op[] = []
  private buffer = ''
  private seed: number | null = null
  private lastRandom = Math.random()

  constructor(readonly host: BasicHost) {}

  /** Forget all variables, as RUN and NEW do. */
  reset(): void {
    this.variables.clear()
    this.arrays.clear()
  }

  async run(program: Compiled): Promise<void> {
    this.ops = program.ops
    this.pc = program.entry
    this.data = program.data
    this.dataAt = 0
    this.slots = []
    this.gosubs = []
    this.column = 0
    this.buffer = ''
    let count = 0
    let sliceStart = performance.now()
    try {
      while (this.pc < this.ops.length) {
        const at = this.pc++
        this.line = program.lines[at]!
        const waiting = this.ops[at]!(this)
        if (waiting) {
          this.flush()
          await waiting
        }
        if (this.buffer.length > FLUSH_CHARS || ((++count & 63) === 0 && performance.now() - sliceStart > SLICE_MS)) {
          this.flush()
          // Not sleep(0): that resolves without giving the browser a turn.
          await this.host.sleep(1)
          sliceStart = performance.now()
        }
      }
    } catch (err) {
      if (err instanceof BasicError) err.line ??= this.line
      throw err
    } finally {
      if (this.column > 0) this.newline()
      this.flush()
    }
  }

  end(): void {
    this.pc = this.ops.length
  }

  // ---- variables ----

  get(name: string, kind: Kind): Value {
    return this.variables.get(name) ?? (kind === 'string' ? '' : 0)
  }

  set(name: string, kind: Kind, value: Value): void {
    this.variables.set(name, coerce(kind, value))
  }

  dim(name: string, kind: Kind, bounds: [number, number][], redim: boolean): void {
    if (this.arrays.has(name) && !redim) throw new BasicError('Duplicate definition')
    let size = 1
    for (const [low, high] of bounds) {
      if (high < low) throw new BasicError('Subscript out of range')
      size *= high - low + 1
    }
    let total = size
    for (const [other, array] of this.arrays) if (other !== name) total += array.data.length
    if (total > MAX_ELEMENTS) throw new BasicError('Out of memory')
    this.arrays.set(name, { bounds, data: Array<Value>(size).fill(kind === 'string' ? '' : 0) })
  }

  getElement(name: string, kind: Kind, indices: readonly number[]): Value {
    const [array, offset] = this.locate(name, kind, indices)
    return array.data[offset]!
  }

  setElement(name: string, kind: Kind, indices: readonly number[], value: Value): void {
    const [array, offset] = this.locate(name, kind, indices)
    array.data[offset] = coerce(kind, value)
  }

  bound(name: string, dimension: number, end: 0 | 1): number {
    const bound = this.arrays.get(name)?.bounds[dimension - 1]
    if (!bound) throw new BasicError('Subscript out of range')
    return bound[end]
  }

  private locate(name: string, kind: Kind, indices: readonly number[]): [BasicArray, number] {
    let array = this.arrays.get(name)
    if (!array) {
      this.dim(
        name,
        kind,
        indices.map(() => [0, 10]),
        false,
      )
      array = this.arrays.get(name)!
    }
    if (array.bounds.length !== indices.length) throw new BasicError('Subscript out of range')
    let offset = 0
    for (let i = 0; i < indices.length; i++) {
      const [low, high] = array.bounds[i]!
      const index = round(indices[i]!)
      if (index < low || index > high) throw new BasicError('Subscript out of range')
      offset = offset * (high - low + 1) + index - low
    }
    return [array, offset]
  }

  // ---- control flow ----

  gosub(target: number): void {
    if (this.gosubs.length >= MAX_GOSUBS) throw new BasicError('Out of stack space')
    this.gosubs.push(this.pc)
    this.pc = target
  }

  return(): void {
    const target = this.gosubs.pop()
    if (target === undefined) throw new BasicError('RETURN without GOSUB')
    this.pc = target
  }

  read(kind: Kind): Value {
    const item = this.data[this.dataAt]
    if (!item) throw new BasicError('Out of DATA')
    this.dataAt++
    if (kind === 'string') return item.text
    const value = item.quoted ? null : parseNumber(item.text || '0')
    if (value === null) throw new BasicError('Syntax error')
    return value
  }

  // ---- random numbers ----

  randomize(seed: number): void {
    this.seed = Math.trunc(seed * 1000) | 0
  }

  random(argument = 1): number {
    if (argument < 0) this.randomize(argument)
    if (argument !== 0) this.lastRandom = this.seed === null ? Math.random() : this.nextSeeded()
    return this.lastRandom
  }

  /** mulberry32, so that RANDOMIZE with a fixed seed repeats. */
  private nextSeeded(): number {
    this.seed = (this.seed! + 0x6d2b79f5) | 0
    let t = Math.imul(this.seed ^ (this.seed >>> 15), 1 | this.seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }

  // ---- output: buffered, and wrapped at 80 columns ----

  write(text: string): void {
    const parts = text.split(/\r\n|\r|\n/)
    parts.forEach((part, i) => {
      if (i > 0) this.newline()
      if (this.column > 0 && this.column + part.length > WIDTH) this.newline()
      for (let at = 0; at < part.length; at += WIDTH) {
        if (at > 0) this.newline()
        const piece = part.slice(at, at + WIDTH)
        this.buffer += piece
        this.column += piece.length
      }
    })
  }

  newline(): void {
    this.buffer += '\n'
    this.column = 0
  }

  /** The comma in PRINT: move to the next 14-column zone. */
  nextZone(): void {
    const next = (Math.floor(this.column / ZONE) + 1) * ZONE
    if (next + ZONE > WIDTH) this.newline()
    else this.write(' '.repeat(next - this.column))
  }

  tab(column: number): void {
    const target = Math.max(0, round(column) - 1) % WIDTH
    if (target < this.column) this.newline()
    this.write(' '.repeat(target - this.column))
  }

  clear(): void {
    this.buffer = ''
    this.column = 0
    this.host.clear()
  }

  async input(prompt: string): Promise<string> {
    this.flush()
    const line = await this.host.readLine(prompt)
    this.column = 0
    return line
  }

  private flush(): void {
    if (this.buffer) this.host.write(this.buffer)
    this.buffer = ''
  }
}

/** Round half to even, like CINT. */
export function round(n: number): number {
  const floor = Math.floor(n)
  if (n - floor !== 0.5) return Math.round(n)
  return floor % 2 === 0 ? floor : floor + 1
}

export function toLong(n: number): number {
  const rounded = round(n)
  if (rounded < -(2 ** 31) || rounded >= 2 ** 31) throw new BasicError('Overflow')
  return rounded
}

/** Reject Infinity and NaN. */
export function finite(n: number): number {
  if (!Number.isFinite(n)) throw new BasicError('Overflow')
  return n
}

export function limited(text: string): string {
  if (text.length > MAX_STRING) throw new BasicError('Out of string space')
  return text
}

function coerce(kind: Kind, value: Value): Value {
  if (typeof value === 'string' || kind === 'number') return value
  const n = toLong(value)
  if (kind === 'integer' && (n < -32_768 || n > 32_767)) throw new BasicError('Overflow')
  return n
}

export function parseNumber(text: string): number | null {
  const trimmed = text.trim()
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[ED][+-]?\d+)?$/i.test(trimmed)) return null
  const value = Number(trimmed.toUpperCase().replace('D', 'E'))
  return Number.isFinite(value) ? value : null
}

/** Seven significant digits and no leading zero, as Microsoft BASIC prints them. */
export function formatNumber(n: number): string {
  if (n === 0) return '0'
  const size = Math.abs(n)
  if (Number.isInteger(n) && size < 1e15) return String(n)
  if (size >= 1e15 || size < 1e-7) {
    const [mantissa, exponent] = n.toExponential(6).split('e') as [string, string]
    const digits = exponent.slice(1).padStart(2, '0')
    return `${String(Number(mantissa)).replace(/^(-?)0\./, '$1.')}E${exponent[0]}${digits}`
  }
  const rounded = Number(n.toPrecision(7))
  const text = Math.abs(rounded) < 1e-6 ? rounded.toFixed(14).replace(/0+$/, '') : String(rounded)
  return text.replace(/^(-?)0\./, '$1.')
}
