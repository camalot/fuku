import { compile, UndefinedLabelError } from '../basic/compiler'
import { BasicError } from '../basic/lexer'
import { Runtime, type BasicHost, type Kind } from '../basic/runtime'
import { parseSourceLine, ProgramSource } from '../basic/source'
import { isAbortError } from '../terminal/abort'
import type { Command, Io, ShellHandle } from '../terminal/types'
import { vfsMessage } from './util'

const LIBRARY = '/usr/share/basic'

const HELP = [
  'Type a statement to run it now, or a numbered line to add it to the program.',
  'Line numbers are optional: use EDIT to type a program without them.',
  '',
  '  RUN ["name"]      run the program, or load and run a file',
  '  LIST [n[-m]]      show the program',
  '  EDIT              type lines at the end of the program; a single . finishes',
  '  EDIT n            replace line n',
  '  INSERT n          type lines before line n; a single . finishes',
  '  DELETE n[-m]      remove lines',
  '  NEW               start an empty program',
  '  SAVE "name"       save in your home directory (needs login)',
  '  LOAD "name"       load from the current directory or the demos',
  '  FILES             list the programs you can load',
  '  BYE               leave BASIC. Ctrl+C stops a running program',
  '',
  'Try: RUN "guess"',
]

const COMMAND = /^(RUN|LIST|EDIT|INSERT|DELETE|NEW|SAVE|LOAD|FILES|HELP|BYE|QUIT|EXIT|SYSTEM)(?![\w$%&!#.])\s*(.*)$/i

function createHost(io: Io): BasicHost {
  return {
    write: text => io.write(text),
    clear: () => io.clear(),
    readLine: prompt => io.readLine({ prompt }),
    sleep: ms => io.sleep(ms),
    // Very short tones cannot be faded in and out.
    tone: (frequency, ms) => io.playTone(frequency, Math.max(20, ms)),
  }
}

/** A file name argument, with or without quotes. */
function fileName(argument: string): string {
  const name = /^"([^"]*)"?$/.exec(argument)?.[1] ?? argument
  if (!name.trim()) throw new BasicError('Missing file name')
  return name.trim()
}

function resolveFile(shell: ShellHandle, name: string): string {
  return shell.resolve(name.startsWith('~/') ? `${shell.env.HOME ?? ''}${name.slice(1)}` : name)
}

function readProgram(shell: ShellHandle, name: string): string {
  const path = resolveFile(shell, name)
  const candidates = [path, `${path}.bas`]
  if (!name.includes('/')) candidates.push(`${LIBRARY}/${name}`, `${LIBRARY}/${name}.bas`)
  const found = candidates.find(candidate => shell.vfs.stat(candidate)?.type === 'file')
  if (!found) throw new BasicError('File not found')
  return shell.vfs.readFile(found)
}

function range(argument: string): [number, number] {
  const match = /^(\d*)\s*(-?)\s*(\d*)$/.exec(argument)
  if (!match || (!match[1] && !match[3])) throw new BasicError('Syntax error')
  const from = match[1] ? Number(match[1]) : 0
  return [from, match[3] ? Number(match[3]) : match[2] ? Infinity : from]
}

function describe(err: BasicError, source: ProgramSource): string {
  const inProgram = err.line !== undefined && err.line < source.lines.length
  return `${err.message}${inProgram ? ` in line ${source.label(err.line!)}` : ''}`
}

async function runFile(name: string, io: Io, shell: ShellHandle): Promise<number> {
  const source = new ProgramSource()
  try {
    source.load(readProgram(shell, name))
    await new Runtime(createHost(io)).run(compile(source.lines))
    return 0
  } catch (err) {
    if (!(err instanceof BasicError)) throw err
    io.error(`basic: ${name}: ${describe(err, source)}`)
    return 1
  }
}

/** The BASIC prompt: a program being edited, and variables that outlive each line typed. */
class Repl {
  private readonly source = new ProgramSource()
  private types = new Map<string, Kind>()
  private io: Io
  private readonly runtime: Runtime
  private running = false
  private showOk = true

  constructor(
    io: Io,
    private readonly shell: ShellHandle,
  ) {
    this.io = io
    this.runtime = new Runtime({
      write: text => createHost(this.io).write(text),
      clear: () => createHost(this.io).clear(),
      readLine: prompt => createHost(this.io).readLine(prompt),
      sleep: ms => createHost(this.io).sleep(ms),
      tone: (frequency, ms) => createHost(this.io).tone(frequency, ms),
    })
  }

  /** Read and carry out one line. Returns false to leave BASIC. */
  async step(io: Io): Promise<boolean> {
    this.io = io
    this.running = false
    let atPrompt = true
    try {
      if (this.showOk) io.writeln('Ok')
      this.showOk = true
      const line = (await io.readLine()).trim()
      atPrompt = false
      return await this.handle(line)
    } catch (err) {
      if (isAbortError(err)) {
        if (this.running) io.error(this.breakMessage())
        else if (atPrompt) io.writeln('Type BYE to leave BASIC.', 'dim')
      } else if (err instanceof BasicError) io.error(describe(err, this.source))
      else io.error(vfsMessage(err))
      return true
    }
  }

  private breakMessage(): string {
    return describe(new BasicError('Break', this.runtime.line), this.source)
  }

  private async handle(line: string): Promise<boolean> {
    if (!line) {
      this.showOk = false
      return true
    }
    const { number, text } = parseSourceLine(line)
    if (number !== undefined) {
      this.source.enter({ number, text })
      this.showOk = false
      return true
    }
    const match = COMMAND.exec(line)
    if (!match || /^[=(:]/.test(match[2]!)) {
      await this.direct(line)
      return true
    }
    return this.command(match[1]!.toUpperCase(), match[2]!.trim())
  }

  private async command(name: string, argument: string): Promise<boolean> {
    const { source, shell, io } = this
    switch (name) {
      case 'RUN':
        await this.run(argument)
        break
      case 'LIST': {
        const lines = argument ? source.list(...range(argument)) : source.list()
        if (lines.length) io.writeln(lines.join('\n'))
        break
      }
      case 'EDIT':
        if (argument) await this.replace(source.find(range(argument)[0]))
        else await this.type(source.lines.length)
        break
      case 'INSERT':
        await this.type(source.find(range(argument)[0]))
        break
      case 'DELETE':
        source.remove(...range(argument))
        break
      case 'NEW':
        source.lines = []
        this.forget()
        break
      case 'SAVE':
        this.save(fileName(argument))
        break
      case 'LOAD':
        source.load(readProgram(shell, fileName(argument)))
        this.forget()
        break
      case 'FILES':
        this.files()
        break
      case 'HELP':
        io.writeln(HELP.join('\n'))
        break
      default:
        return false
    }
    return true
  }

  private forget(): void {
    this.types = new Map()
    this.runtime.reset()
  }

  private async run(argument: string): Promise<void> {
    const start = /^\d+$/.test(argument) ? `GOTO ${argument}` : undefined
    if (argument && !start) this.source.load(readProgram(this.shell, fileName(argument)))
    this.forget()
    const program = compile(this.source.lines, this.types, start)
    this.running = true
    await this.runtime.run(program)
  }

  private async direct(line: string): Promise<void> {
    let program
    try {
      program = compile([], this.types, line)
    } catch (err) {
      // GOTO, GOSUB and RESTORE may refer to the program in memory.
      if (!(err instanceof UndefinedLabelError) || !this.source.lines.length) throw err
      program = compile(this.source.lines, this.types, line)
      this.running = true
      await this.runtime.run(program)
      return
    }
    // The only line is the one just typed, so point errors and breaks past the program.
    const past = this.source.lines.length
    this.running = true
    await this.runtime.run({ ...program, lines: program.lines.map(() => past) })
  }

  /** Read program lines until a single `.`, inserting them from `index` on. */
  private async type(index: number): Promise<void> {
    this.io.writeln('Type program lines. A single . on a line finishes.', 'dim')
    for (;;) {
      const raw = await this.io.readLine({ prompt: '| ' })
      if (raw.trim() === '.') return
      const line = parseSourceLine(raw)
      if (line.number !== undefined && (this.source.numbered || !this.source.lines.length)) {
        this.source.enter({ ...line, number: line.number })
        index = this.source.lines.length
      } else this.source.insert(index++, line)
    }
  }

  private async replace(index: number): Promise<void> {
    const old = this.source.lines[index]!
    this.io.writeln(old.number === undefined ? old.text : `${old.number} ${old.text}`)
    this.io.writeln('Type the new line, or press Enter to keep this one.', 'dim')
    const raw = await this.io.readLine({ prompt: '| ' })
    if (!raw.trim()) return
    const { number, text } = parseSourceLine(raw)
    this.source.lines[index] = { number: number ?? old.number, text }
  }

  private save(name: string): void {
    if (!this.source.lines.length) throw new BasicError('No program to save')
    const path = resolveFile(this.shell, /\.[^/]*$/.test(name) ? name : `${name}.bas`)
    try {
      this.shell.writeHome(path, this.source.toString())
    } catch (err) {
      const hint = this.shell.user === 'guest' ? ' (log in to save programs)' : ''
      throw new BasicError(`${vfsMessage(err)}${hint}`)
    }
    this.io.writeln(`Saved ${path}`, 'dim')
  }

  private files(): void {
    for (const directory of new Set([this.shell.cwd, LIBRARY])) {
      const names = this.shell.vfs
        .list(directory)
        .filter(entry => entry.node.type === 'file' && /\.bas$/i.test(entry.name))
        .map(entry => entry.name)
      this.io.writeln(directory, 'bright')
      this.io.writeln(names.length ? `  ${names.join('  ')}` : '  (no programs)')
    }
  }
}

export const basic: Command = {
  name: 'basic',
  summary: 'Write and run BASIC programs',
  usage: 'basic [file.bas]',
  category: 'games',
  install: '/usr/bin',
  async run({ args, io, shell }) {
    if (args.length > 1) {
      io.error('basic: usage: basic [file.bas]')
      return 2
    }
    if (args[0]) return runFile(args[0], io, shell)

    io.writeln('FUKU BASIC 1.0', 'bright')
    io.writeln('Type HELP for help, or BYE to leave.', 'dim')
    const repl = new Repl(io, shell)
    while (await shell.interruptible(stepIo => repl.step(stepIo)));
    return 0
  },
}
