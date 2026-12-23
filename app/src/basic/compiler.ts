import { FUNCTIONS } from './functions'
import { BasicError, tokenize, type DataItem, type Token } from './lexer'
import {
  finite,
  formatNumber,
  limited,
  parseNumber,
  round,
  toLong,
  type Compiled,
  type Kind,
  type Op,
  type Runtime,
  type Value,
} from './runtime'
import type { SourceLine } from './source'

/** Raised for GOTO and friends when the target does not exist. */
export class UndefinedLabelError extends BasicError {}

interface Expr {
  kind: 'string' | 'number'
  eval(rt: Runtime): Value
}

type NumberFn = (rt: Runtime) => number
type StringFn = (rt: Runtime) => string

interface Place {
  kind: Kind
  get(rt: Runtime): Value
  set(rt: Runtime, value: Value): void
}

/** A jump destination that may not be known yet. */
interface Target {
  pc: number
}

type Block =
  | { type: 'IF'; next: Target; end: Target; sawElse: boolean }
  | { type: 'SELECT'; next: Target | null; end: Target; slot: number; kind: Expr['kind']; sawElse: boolean }
  | { type: 'FOR'; name: string; body: number; slot: number; end: Target }
  | { type: 'DO'; start: number; end: Target }
  | { type: 'WHILE'; start: number; end: Target }

const KEYWORDS = new Set(
  (
    'AND AS BEEP CASE CLS CONST DATA DIM DO ELSE ELSEIF END ENDIF EQV EXIT FOR GOSUB GOTO IF IMP INPUT IS LET LINE ' +
    'LOOP MOD NEXT NOT ON OR PRINT RANDOMIZE READ REDIM REM RESTORE RETURN SELECT SHARED SLEEP SOUND SPC STEP STOP ' +
    'SWAP SYSTEM TAB THEN TO UNTIL WEND WHILE XOR LBOUND UBOUND'
  ).split(' '),
)

const UNCLOSED: Record<Block['type'], string> = {
  IF: 'Block IF without END IF',
  SELECT: 'SELECT without END SELECT',
  FOR: 'FOR without NEXT',
  DO: 'DO without LOOP',
  WHILE: 'WHILE without WEND',
}

const COMPARE: Record<string, (a: Value, b: Value) => boolean> = {
  '=': (a, b) => a === b,
  '<>': (a, b) => a !== b,
  '<': (a, b) => a < b,
  '>': (a, b) => a > b,
  '<=': (a, b) => a <= b,
  '>=': (a, b) => a >= b,
}

/** Binary operators from loosest to tightest. Comparisons and unary operators sit between these levels. */
const LOGIC: readonly [string, (a: number, b: number) => number][] = [
  ['IMP', (a, b) => ~a | b],
  ['EQV', (a, b) => ~(a ^ b)],
  ['XOR', (a, b) => a ^ b],
  ['OR', (a, b) => a | b],
  ['AND', (a, b) => a & b],
]

function divisor(n: number): number {
  if (n === 0) throw new BasicError('Division by zero')
  return n
}

const ARITHMETIC: readonly Record<string, (a: number, b: number) => number>[] = [
  { '+': (a, b) => a + b, '-': (a, b) => a - b },
  { MOD: (a, b) => toLong(a) % divisor(toLong(b)) },
  { '\\': (a, b) => Math.trunc(toLong(a) / divisor(toLong(b))) },
  { '*': (a, b) => a * b, '/': (a, b) => a / divisor(b) },
]

/**
 * Turn source lines into a flat list of closures. All control flow becomes jumps in
 * that list, so GOTO can go anywhere. `direct` is a line typed at the prompt: it is
 * compiled after the program, and execution starts there.
 *
 * `declared` holds types from `DIM x AS type`, and is shared between direct lines.
 */
export function compile(
  source: readonly SourceLine[],
  declared: Map<string, Kind> = new Map(),
  direct?: string,
): Compiled {
  return new Compiler(declared).compile(source, direct)
}

class Compiler {
  private tokens: Token[] = []
  private at = 0
  private line = 0
  private inline = 0
  /** Set after THEN and ELSE, where the next statement needs no colon. */
  private open = false
  private readonly ops: Op[] = []
  private readonly lines: number[] = []
  private readonly data: DataItem[] = []
  private readonly blocks: Block[] = []
  private readonly labels = new Map<string, { pc: number; data: number }>()
  private readonly fixups: { label: string; line: number; resolve(found: { pc: number; data: number }): void }[] = []
  private readonly constants = new Set<string>()
  private slots = 0

  constructor(private readonly declared: Map<string, Kind>) {}

  compile(source: readonly SourceLine[], direct?: string): Compiled {
    let entry = 0
    try {
      source.forEach((line, i) => {
        this.line = i
        this.compileLine(line)
      })
      this.checkBlocks()
      if (direct !== undefined) {
        this.emit(rt => rt.end())
        entry = this.ops.length
        this.line = source.length
        this.compileLine({ text: direct })
        this.checkBlocks()
      }
      for (const { label, line, resolve } of this.fixups) {
        this.line = line
        const found = this.labels.get(label)
        if (!found) throw new UndefinedLabelError(/^\d/.test(label) ? 'Undefined line number' : 'Label not defined')
        resolve(found)
      }
    } catch (err) {
      if (err instanceof BasicError) err.line ??= this.line
      throw err
    }
    return { ops: this.ops, lines: this.lines, entry, data: this.data }
  }

  private checkBlocks(): void {
    const block = this.blocks.at(-1)
    if (block) throw new BasicError(UNCLOSED[block.type])
  }

  private compileLine(line: SourceLine): void {
    this.tokens = tokenize(line.text)
    this.at = 0
    this.inline = 0
    if (line.number !== undefined) this.defineLabel(String(line.number))
    const first = this.tokens[0]
    if (first?.kind === 'word' && this.isOp(':', 1) && !KEYWORDS.has(first.value) && !/[$%&!#]$/.test(first.value)) {
      this.at = 2
      this.defineLabel(first.value)
    }
    this.statements()
    if (this.at < this.tokens.length) throw new BasicError('Syntax error')
  }

  private defineLabel(name: string): void {
    if (this.labels.has(name)) throw new BasicError('Duplicate label')
    this.labels.set(name, { pc: this.ops.length, data: this.data.length })
  }

  // ---- token helpers ----

  private isOp(value: string, ahead = 0): boolean {
    const token = this.tokens[this.at + ahead]
    return token?.kind === 'op' && token.value === value
  }

  private isWord(value: string, ahead = 0): boolean {
    const token = this.tokens[this.at + ahead]
    return token?.kind === 'word' && token.value === value
  }

  private accept(value: string): boolean {
    if (!this.isOp(value) && !this.isWord(value)) return false
    this.at++
    return true
  }

  private expect(value: string): void {
    if (!this.accept(value)) throw new BasicError('Syntax error')
  }

  private name(): string {
    const token = this.tokens[this.at]
    if (token?.kind !== 'word' || KEYWORDS.has(token.value) || FUNCTIONS.has(token.value)) {
      throw new BasicError('Syntax error')
    }
    this.at++
    return token.value
  }

  private atEnd(): boolean {
    return this.at >= this.tokens.length || this.isOp(':') || (this.inline > 0 && this.isWord('ELSE'))
  }

  private emit(op: Op): void {
    this.ops.push(op)
    this.lines.push(this.line)
  }

  private emitJump(target: Target): void {
    this.emit(rt => {
      rt.pc = target.pc
    })
  }

  private emitJumpUnless(condition: NumberFn, target: Target): void {
    this.emit(rt => {
      if (condition(rt) === 0) rt.pc = target.pc
    })
  }

  private here(target: Target): void {
    target.pc = this.ops.length
  }

  /** Parse a line number or label name, and resolve it once the whole program is known. */
  private jumpTarget(): Target {
    const target: Target = { pc: -1 }
    this.reference(found => (target.pc = found.pc))
    return target
  }

  private reference(resolve: (found: { pc: number; data: number }) => void): void {
    const token = this.tokens[this.at]
    const label = token?.kind === 'number' ? String(token.value) : this.name()
    if (token?.kind === 'number') this.at++
    this.fixups.push({ label, line: this.line, resolve })
  }

  // ---- statements ----

  private statements(): void {
    for (;;) {
      while (this.accept(':'));
      if (this.atEnd() && !this.isBlockElse()) return
      this.open = false
      this.statement()
      if (this.open) continue
      if (!this.atEnd()) throw new BasicError('Syntax error')
      if (!this.isOp(':')) return
    }
  }

  private isBlockElse(): boolean {
    return this.inline === 0 && this.isWord('ELSE')
  }

  private statement(): void {
    const token = this.tokens[this.at]
    if (token?.kind !== 'word') throw new BasicError('Syntax error')
    if (!KEYWORDS.has(token.value)) return this.assignment()
    this.at++
    switch (token.value) {
      case 'LET':
        return this.assignment()
      case 'PRINT':
        return this.print()
      case 'INPUT':
        return this.input()
      case 'LINE':
        this.expect('INPUT')
        return this.lineInput()
      case 'IF':
        return this.if()
      case 'ELSEIF':
        return this.elseIf()
      case 'ELSE':
        return this.else()
      case 'ENDIF':
        return this.endIf()
      case 'END':
        if (this.accept('IF')) return this.endIf()
        if (this.accept('SELECT')) return this.endSelect()
        return this.emit(rt => rt.end())
      case 'SYSTEM':
        return this.emit(rt => rt.end())
      case 'STOP':
        return this.emit(() => {
          throw new BasicError('Break')
        })
      case 'SELECT':
        this.expect('CASE')
        return this.select()
      case 'CASE':
        return this.case()
      case 'FOR':
        return this.for()
      case 'NEXT':
        return this.next()
      case 'WHILE':
        return this.while()
      case 'WEND':
        return this.wend()
      case 'DO':
        return this.do()
      case 'LOOP':
        return this.loop()
      case 'EXIT':
        return this.exit()
      case 'GOTO':
        return this.emitJump(this.jumpTarget())
      case 'GOSUB': {
        const target = this.jumpTarget()
        return this.emit(rt => rt.gosub(target.pc))
      }
      case 'RETURN':
        return this.emit(rt => rt.return())
      case 'ON':
        return this.on()
      case 'DIM':
      case 'REDIM':
        return this.dim(token.value === 'REDIM')
      case 'CONST':
        return this.const()
      case 'DATA':
        return this.dataStatement()
      case 'READ':
        return this.read()
      case 'RESTORE':
        return this.restore()
      case 'SWAP':
        return this.swap()
      case 'RANDOMIZE': {
        const seed = this.atEnd() ? () => Date.now() % 86_400_000 : this.number()
        return this.emit(rt => rt.randomize(seed(rt)))
      }
      case 'CLS':
        return this.emit(rt => rt.clear())
      case 'SLEEP': {
        const seconds = this.atEnd() ? () => 1 : this.number()
        return this.emit(rt => rt.host.sleep(Math.max(0, Math.min(seconds(rt), 86_400)) * 1000))
      }
      case 'BEEP':
        return this.emit(rt => rt.host.tone(800, 200))
      case 'SOUND':
        return this.sound()
      default:
        throw new BasicError('Syntax error')
    }
  }

  private assignment(): void {
    const place = this.place()
    this.expect('=')
    const value = this.valueFor(place)
    this.emit(rt => place.set(rt, value.eval(rt)))
  }

  private print(): void {
    const parts: ((rt: Runtime) => void)[] = []
    let newline = true
    while (!this.atEnd()) {
      newline = false
      if (this.accept(';')) continue
      if (this.accept(',')) {
        parts.push(rt => rt.nextZone())
        continue
      }
      if (this.isWord('TAB') || this.isWord('SPC')) {
        const tab = this.isWord('TAB')
        this.at++
        this.expect('(')
        const n = this.number()
        this.expect(')')
        parts.push(rt => (tab ? rt.tab(n(rt)) : rt.write(' '.repeat(Math.max(0, round(n(rt))) % 80))))
        continue
      }
      const value = this.expression()
      parts.push(rt => {
        const result = value.eval(rt)
        rt.write(typeof result === 'string' ? result : `${result < 0 ? '' : ' '}${formatNumber(result)} `)
      })
      newline = true
    }
    this.emit(rt => {
      for (const part of parts) part(rt)
      if (newline) rt.newline()
    })
  }

  /** The optional `"prompt";` or `"prompt",` before the variables of INPUT. */
  private inputPrompt(): { text: string; question: boolean } {
    this.accept(';')
    const token = this.tokens[this.at]
    if (token?.kind !== 'string') return { text: '', question: true }
    this.at++
    if (this.accept(',')) return { text: token.value, question: false }
    this.expect(';')
    return { text: token.value, question: true }
  }

  private input(): void {
    const { text, question } = this.inputPrompt()
    const places = this.places()
    const prompt = question ? `${text}? ` : text
    this.emit(async rt => {
      for (;;) {
        const values = parseInput(await rt.input(prompt), places)
        if (values) return places.forEach((place, i) => place.set(rt, values[i]!))
        rt.write('Redo from start')
        rt.newline()
      }
    })
  }

  private lineInput(): void {
    const { text } = this.inputPrompt()
    const place = this.place()
    if (place.kind !== 'string') throw new BasicError('Type mismatch')
    this.emit(async rt => place.set(rt, await rt.input(text)))
  }

  private if(): void {
    const condition = this.number()
    if (!this.isWord('GOTO')) this.expect('THEN')
    const next: Target = { pc: -1 }
    this.emitJumpUnless(condition, next)
    if (this.at >= this.tokens.length) {
      if (this.inline > 0) throw new BasicError('Syntax error')
      this.blocks.push({ type: 'IF', next, end: { pc: -1 }, sawElse: false })
      return
    }

    const depth = this.blocks.length
    this.inline++
    this.branch()
    if (this.accept('ELSE')) {
      const end: Target = { pc: -1 }
      this.emitJump(end)
      this.here(next)
      this.branch()
      this.here(end)
    } else this.here(next)
    this.inline--
    this.open = false
    const unclosed = this.blocks[depth]
    if (unclosed) throw new BasicError(UNCLOSED[unclosed.type])
  }

  /** What follows THEN or ELSE on the same line: a line number or statements. */
  private branch(): void {
    if (this.tokens[this.at]?.kind === 'number') {
      this.emitJump(this.jumpTarget())
      if (!this.atEnd()) throw new BasicError('Syntax error')
    }
    this.statements()
  }

  private elseIf(): void {
    const block = this.current('IF', 'ELSE without IF')
    if (block.sawElse) throw new BasicError('ELSE without IF')
    this.emitJump(block.end)
    this.here(block.next)
    const condition = this.number()
    this.expect('THEN')
    block.next = { pc: -1 }
    this.emitJumpUnless(condition, block.next)
    this.open = true
  }

  private else(): void {
    const block = this.current('IF', 'ELSE without IF')
    if (block.sawElse) throw new BasicError('ELSE without IF')
    block.sawElse = true
    this.emitJump(block.end)
    this.here(block.next)
    this.open = true
  }

  private endIf(): void {
    const block = this.current('IF', 'END IF without block IF')
    this.blocks.pop()
    if (!block.sawElse) this.here(block.next)
    this.here(block.end)
  }

  private select(): void {
    const value = this.expression()
    const slot = this.slots++
    this.emit(rt => {
      rt.slots[slot] = [value.eval(rt)]
    })
    this.blocks.push({ type: 'SELECT', next: null, end: { pc: -1 }, slot, kind: value.kind, sawElse: false })
  }

  private case(): void {
    const block = this.current('SELECT', 'CASE without SELECT')
    if (block.sawElse) throw new BasicError('CASE ELSE must be last')
    if (block.next) {
      this.emitJump(block.end)
      this.here(block.next)
    }
    block.next = { pc: -1 }
    if (this.accept('ELSE')) {
      block.sawElse = true
      return
    }
    const operand = (): Expr => {
      const expr = this.expression()
      if (expr.kind !== block.kind) throw new BasicError('Type mismatch')
      return expr
    }
    const tests: ((rt: Runtime, value: Value) => boolean)[] = []
    do {
      if (this.accept('IS')) {
        const compare = this.comparison()
        if (!compare) throw new BasicError('Syntax error')
        const right = operand()
        tests.push((rt, value) => compare(value, right.eval(rt)))
        continue
      }
      const low = operand()
      if (this.accept('TO')) {
        const high = operand()
        tests.push((rt, value) => value >= low.eval(rt) && value <= high.eval(rt))
      } else tests.push((rt, value) => value === low.eval(rt))
    } while (this.accept(','))
    const { slot } = block
    this.emitJumpUnless(rt => {
      const value = rt.slots[slot]?.[0]
      return value !== undefined && tests.some(test => test(rt, value)) ? -1 : 0
    }, block.next)
  }

  private endSelect(): void {
    const block = this.current('SELECT', 'END SELECT without SELECT')
    this.blocks.pop()
    if (block.next) this.here(block.next)
    this.here(block.end)
  }

  private for(): void {
    const name = this.name()
    const place = this.variable(name)
    if (place.kind === 'string') throw new BasicError('Type mismatch')
    this.expect('=')
    const from = this.number()
    this.expect('TO')
    const to = this.number()
    const step = this.accept('STEP') ? this.number() : () => 1
    const slot = this.slots++
    const end: Target = { pc: -1 }
    this.emit(rt => {
      const start = from(rt)
      const limit = to(rt)
      const by = step(rt)
      place.set(rt, start)
      rt.slots[slot] = [limit, by]
      if (by >= 0 ? start > limit : start < limit) rt.pc = end.pc
    })
    this.blocks.push({ type: 'FOR', name, body: this.ops.length, slot, end })
  }

  private next(): void {
    do {
      const block = this.current('FOR', 'NEXT without FOR')
      if (!this.atEnd() && this.name() !== block.name) throw new BasicError('NEXT without FOR')
      this.blocks.pop()
      const place = this.variable(block.name)
      const { slot, body } = block
      this.emit(rt => {
        const loop = rt.slots[slot] as [number, number] | undefined
        if (!loop) throw new BasicError('NEXT without FOR')
        const value = (place.get(rt) as number) + loop[1]
        place.set(rt, value)
        if (loop[1] >= 0 ? value <= loop[0] : value >= loop[0]) rt.pc = body
      })
      this.here(block.end)
    } while (this.accept(','))
  }

  private while(): void {
    const start = this.ops.length
    const end: Target = { pc: -1 }
    this.emitJumpUnless(this.number(), end)
    this.blocks.push({ type: 'WHILE', start, end })
  }

  private wend(): void {
    const block = this.current('WHILE', 'WEND without WHILE')
    this.blocks.pop()
    this.emitJump({ pc: block.start })
    this.here(block.end)
  }

  /** `WHILE condition` or `UNTIL condition`: true while the loop should go on. */
  private loopCondition(): NumberFn | null {
    if (this.accept('WHILE')) return this.number()
    if (!this.accept('UNTIL')) return null
    const until = this.number()
    return rt => (until(rt) === 0 ? -1 : 0)
  }

  private do(): void {
    const start = this.ops.length
    const end: Target = { pc: -1 }
    const condition = this.loopCondition()
    if (condition) this.emitJumpUnless(condition, end)
    this.blocks.push({ type: 'DO', start, end })
  }

  private loop(): void {
    const block = this.current('DO', 'LOOP without DO')
    this.blocks.pop()
    const condition = this.loopCondition()
    if (condition) this.emitJumpUnless(condition, block.end)
    this.emitJump({ pc: block.start })
    this.here(block.end)
  }

  private exit(): void {
    const type = this.accept('FOR') ? 'FOR' : this.accept('DO') ? 'DO' : null
    if (!type) throw new BasicError('Syntax error')
    const block = this.blocks.findLast(candidate => candidate.type === type)
    if (!block) throw new BasicError(`EXIT ${type} not within ${type === 'FOR' ? 'FOR...NEXT' : 'DO...LOOP'}`)
    this.emitJump(block.end)
  }

  private on(): void {
    const selector = this.number()
    const gosub = this.accept('GOSUB')
    if (!gosub) this.expect('GOTO')
    const targets: Target[] = []
    do targets.push(this.jumpTarget())
    while (this.accept(','))
    this.emit(rt => {
      const choice = round(selector(rt))
      if (choice < 0 || choice > 255) throw new BasicError('Illegal function call')
      const target = targets[choice - 1]
      if (!target) return
      if (gosub) rt.gosub(target.pc)
      else rt.pc = target.pc
    })
  }

  private dim(redim: boolean): void {
    this.accept('SHARED')
    do {
      const name = this.name()
      const bounds: { low: NumberFn; high: NumberFn }[] = []
      if (this.accept('(')) {
        do {
          const first = this.number()
          bounds.push(this.accept('TO') ? { low: first, high: this.number() } : { low: () => 0, high: first })
        } while (this.accept(','))
        this.expect(')')
      }
      if (this.accept('AS')) this.declare(name)
      const kind = this.kindOf(name)
      if (bounds.length) {
        this.emit(rt =>
          rt.dim(
            name,
            kind,
            bounds.map(({ low, high }) => [round(low(rt)), round(high(rt))]),
            redim,
          ),
        )
      } else this.emit(rt => rt.set(name, kind, kind === 'string' ? '' : 0))
    } while (this.accept(','))
  }

  private declare(name: string): void {
    const type = this.name()
    const kind = { STRING: 'string', INTEGER: 'integer', LONG: 'long', SINGLE: 'number', DOUBLE: 'number' }[type]
    if (!kind || /[$%&!#]$/.test(name)) throw new BasicError('Syntax error')
    this.declared.set(name, kind as Kind)
  }

  private const(): void {
    do {
      const name = this.name()
      const place = this.variable(name)
      this.expect('=')
      const value = this.expression()
      if (!/[$%&!#]$/.test(name)) this.declared.set(name, value.kind)
      else if ((place.kind === 'string') !== (value.kind === 'string')) throw new BasicError('Type mismatch')
      const kind = this.kindOf(name)
      if (this.constants.has(name)) throw new BasicError('Duplicate definition')
      this.constants.add(name)
      this.emit(rt => rt.set(name, kind, value.eval(rt)))
    } while (this.accept(','))
  }

  private dataStatement(): void {
    const token = this.tokens[this.at++]
    if (token?.kind === 'data') this.data.push(...token.items)
  }

  private read(): void {
    const places = this.places()
    this.emit(rt => {
      for (const place of places) place.set(rt, rt.read(place.kind))
    })
  }

  private restore(): void {
    let position = 0
    if (!this.atEnd()) this.reference(found => (position = found.data))
    this.emit(rt => {
      rt.dataAt = position
    })
  }

  private swap(): void {
    const a = this.place()
    this.expect(',')
    const b = this.place()
    if (a.kind !== b.kind) throw new BasicError('Type mismatch')
    this.emit(rt => {
      const value = a.get(rt)
      a.set(rt, b.get(rt))
      b.set(rt, value)
    })
  }

  private sound(): void {
    const frequency = this.number()
    this.expect(',')
    const ticks = this.number()
    this.emit(rt => {
      const hz = frequency(rt)
      const duration = ticks(rt)
      if (hz < 37 || hz > 32_767 || duration < 0 || duration > 65_535) throw new BasicError('Illegal function call')
      // Durations are in ticks of the PC clock, 18.2 per second.
      if (duration > 0) return rt.host.tone(hz, (duration / 18.2) * 1000)
    })
  }

  /** The innermost open block, which must be of the given type. */
  private current<T extends Block['type']>(type: T, message: string): Extract<Block, { type: T }> {
    const block = this.blocks.at(-1)
    if (block?.type !== type) throw new BasicError(message)
    return block as Extract<Block, { type: T }>
  }

  // ---- variables ----

  private kindOf(name: string): Kind {
    if (name.endsWith('$')) return 'string'
    if (name.endsWith('%')) return 'integer'
    if (name.endsWith('&')) return 'long'
    return this.declared.get(name) ?? 'number'
  }

  private variable(name: string): Place {
    if (this.constants.has(name)) throw new BasicError('Duplicate definition')
    const kind = this.kindOf(name)
    return { kind, get: rt => rt.get(name, kind), set: (rt, value) => rt.set(name, kind, value) }
  }

  private place(): Place {
    const name = this.name()
    if (!this.accept('(')) return this.variable(name)
    const kind = this.kindOf(name)
    const indices = this.indices()
    return {
      kind,
      get: rt => rt.getElement(name, kind, indices(rt)),
      set: (rt, value) => rt.setElement(name, kind, indices(rt), value),
    }
  }

  private places(): Place[] {
    const places = [this.place()]
    while (this.accept(',')) places.push(this.place())
    return places
  }

  private indices(): (rt: Runtime) => number[] {
    const indices: NumberFn[] = []
    do indices.push(this.number())
    while (this.accept(','))
    this.expect(')')
    return rt => indices.map(index => index(rt))
  }

  private valueFor(place: Place): Expr {
    const value = this.expression()
    if ((place.kind === 'string') !== (value.kind === 'string')) throw new BasicError('Type mismatch')
    return value
  }

  // ---- expressions ----

  private number(): NumberFn {
    return asNumber(this.expression())
  }

  private expression(level = 0): Expr {
    const logic = LOGIC[level]
    if (!logic) return this.not()
    let left = this.expression(level + 1)
    while (this.accept(logic[0])) {
      const a = asNumber(left)
      const b = asNumber(this.expression(level + 1))
      left = numeric(rt => logic[1](toLong(a(rt)), toLong(b(rt))))
    }
    return left
  }

  private not(): Expr {
    if (!this.accept('NOT')) return this.relation()
    const value = asNumber(this.not())
    return numeric(rt => ~toLong(value(rt)))
  }

  private comparison(): ((a: Value, b: Value) => boolean) | null {
    const token = this.tokens[this.at]
    const compare = token?.kind === 'op' ? COMPARE[token.value] : undefined
    if (!compare) return null
    this.at++
    return compare
  }

  private relation(): Expr {
    let left = this.arithmetic(0)
    let compare
    while ((compare = this.comparison())) {
      const [a, b, test] = [left, this.arithmetic(0), compare]
      if (a.kind !== b.kind) throw new BasicError('Type mismatch')
      left = numeric(rt => (test(a.eval(rt), b.eval(rt)) ? -1 : 0))
    }
    return left
  }

  private arithmetic(level: number): Expr {
    const operators = ARITHMETIC[level]
    if (!operators) return this.unary()
    let left = this.arithmetic(level + 1)
    for (;;) {
      const token = this.tokens[this.at]
      if (token?.kind !== 'op' && token?.kind !== 'word') return left
      const operate = Object.hasOwn(operators, token.value) ? operators[token.value] : undefined
      if (!operate) return left
      this.at++
      const right = this.arithmetic(level + 1)
      if (token.value === '+' && left.kind === 'string' && right.kind === 'string') {
        const [a, b] = [asString(left), asString(right)]
        left = { kind: 'string', eval: rt => limited(a(rt) + b(rt)) }
      } else {
        const [a, b] = [asNumber(left), asNumber(right)]
        left = numeric(rt => finite(operate(a(rt), b(rt))))
      }
    }
  }

  private unary(): Expr {
    if (this.accept('-')) {
      const value = asNumber(this.unary())
      return numeric(rt => -value(rt))
    }
    if (this.accept('+')) return numeric(asNumber(this.unary()))
    return this.power()
  }

  private power(): Expr {
    let left = this.primary()
    while (this.accept('^')) {
      const base = asNumber(left)
      const exponent = asNumber(this.isOp('-') || this.isOp('+') ? this.unary() : this.primary())
      left = numeric(rt => {
        const [b, e] = [base(rt), exponent(rt)]
        if (b === 0 && e < 0) throw new BasicError('Division by zero')
        if (b < 0 && !Number.isInteger(e)) throw new BasicError('Illegal function call')
        return finite(b ** e)
      })
    }
    return left
  }

  private primary(): Expr {
    const token = this.tokens[this.at]
    if (this.accept('(')) {
      const inner = this.expression()
      this.expect(')')
      return inner
    }
    if (token?.kind === 'number') {
      this.at++
      const value = finite(token.value)
      return numeric(() => value)
    }
    if (token?.kind === 'string') {
      this.at++
      return { kind: 'string', eval: () => token.value }
    }
    if (token?.kind !== 'word') throw new BasicError('Syntax error')
    if (token.value === 'LBOUND' || token.value === 'UBOUND') return this.arrayBound(token.value === 'LBOUND' ? 0 : 1)
    if (FUNCTIONS.has(token.value)) return this.call(token.value)

    if (this.isOp('(', 1)) {
      const place = this.place()
      return { kind: place.kind === 'string' ? 'string' : 'number', eval: rt => place.get(rt) }
    }
    const name = this.name()
    const kind = this.kindOf(name)
    return { kind: kind === 'string' ? 'string' : 'number', eval: rt => rt.get(name, kind) }
  }

  private arrayBound(end: 0 | 1): Expr {
    this.at++
    this.expect('(')
    const name = this.name()
    const dimension = this.accept(',') ? this.number() : () => 1
    this.expect(')')
    return numeric(rt => rt.bound(name, round(dimension(rt)), end))
  }

  private call(name: string): Expr {
    this.at++
    const fn = FUNCTIONS.get(name)!
    const [required = '', optional = ''] = fn.args.split('?')
    const kinds = required + optional
    const args: Expr[] = []
    if (kinds && this.accept('(')) {
      do args.push(this.expression())
      while (this.accept(','))
      this.expect(')')
    }
    if (args.length < required.length || args.length > kinds.length) throw new BasicError('Syntax error')
    args.forEach((arg, i) => {
      if (kinds[i] !== 'x' && kinds[i] !== arg.kind[0]) throw new BasicError('Type mismatch')
    })
    const invoke = fn.call as (rt: Runtime, ...args: Value[]) => Value
    return { kind: fn.returns, eval: rt => invoke(rt, ...args.map(arg => arg.eval(rt))) }
  }
}

const numeric = (evaluate: NumberFn): Expr => ({ kind: 'number', eval: evaluate })

function asNumber(expr: Expr): NumberFn {
  if (expr.kind !== 'number') throw new BasicError('Type mismatch')
  return expr.eval.bind(expr) as NumberFn
}

function asString(expr: Expr): StringFn {
  if (expr.kind !== 'string') throw new BasicError('Type mismatch')
  return expr.eval.bind(expr) as StringFn
}

/** Split an INPUT reply into one value per variable, or null if it does not fit. */
function parseInput(line: string, places: readonly Place[]): Value[] | null {
  if (places.length === 1 && places[0]!.kind === 'string' && !line.trim().startsWith('"')) return [line.trim()]
  const fields: string[] = []
  const field = /\s*(?:"([^"]*)"?\s*|([^,]*))(,|$)/y
  let match
  do {
    match = field.exec(line)
    if (!match) return null
    fields.push(match[1] ?? match[2]!.trim())
  } while (match[3])
  while (fields.length > places.length && fields.at(-1) === '') fields.pop()
  if (fields.length !== places.length) return null
  const values = places.map((place, i) => {
    const text = fields[i]!
    if (place.kind === 'string') return text
    return text === '' ? 0 : parseNumber(text)
  })
  return values.includes(null) ? null : (values as Value[])
}
