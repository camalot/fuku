import { createDefaultTree, SITE, type Vfs } from '@fuku/shared'
import type { ApiClient } from '../api/client'
import { AbortError } from './abort'
import { runBoot } from './boot'
import { installCommands } from './install'
import type { HomeStorage } from './homes'
import type { CommandRegistry } from './registry'
import { InteractiveScreen } from './screen'
import { Shell } from './shell'
import type { DisplayHost, Io, ReadLineOptions, TerminalKeyEvent, TerminalScreen, Tone } from './types'

export interface Line {
  id: number
  text: string
  tone: Tone
}

export interface InputView {
  prompt: string
  secret: boolean
  mask: boolean
}

export interface SessionSnapshot {
  lines: readonly Line[]
  /** Non-null while something (the shell or a program) is waiting for a line of input. */
  input: InputView | null
  inputValue: string
  screen: TerminalScreen | null
}

export interface SessionDeps {
  registry: CommandRegistry
  api: ApiClient
  display: DisplayHost
  vfs: Vfs
  storage?: HomeStorage
}

interface ActiveRead {
  options: ReadLineOptions
  prompt: string
  resolve(value: string): void
  reject(err: unknown): void
}

const MAX_LINES = 2000

/**
 * The terminal's brain: screen buffer, input line, history navigation and the
 * foreground process model. It has no DOM or React in it, so it can be driven
 * headlessly in tests. The React layer subscribes via `subscribe`/`getSnapshot`.
 */
export class TerminalSession {
  readonly shell: Shell

  private lines: Line[] = [{ id: 0, text: '', tone: 'normal' }]
  private nextId = 1
  private active: ActiveRead | null = null
  private screen: TerminalScreen | null = null
  private inputValue = ''
  private historyIndex = -1
  private draft = ''
  private reverseSearchIndex = -1
  private reverseSearchQuery = ''
  private skipping = false
  private booting = false
  private atShellPrompt = false
  private started: Promise<void> | null = null
  private readonly promptWaiters: Array<() => void> = []
  private readonly sleepers = new Set<() => void>()
  private readonly listeners = new Set<() => void>()
  private snapshot: SessionSnapshot

  constructor(private readonly deps: SessionDeps) {
    this.shell = new Shell({
      registry: deps.registry,
      vfs: deps.vfs,
      storage: deps.storage,
      api: deps.api,
      display: deps.display,
      createIo: (signal, stdin, stdout) => this.createIo(signal, stdin, stdout),
      reboot: io => this.reboot(io),
    })
    this.snapshot = this.buildSnapshot()
  }

  // ---- React bindings (arrow functions so they can be passed unbound) ----

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getSnapshot = (): SessionSnapshot => this.snapshot

  // ---- lifecycle ----

  /** Boot and enter the shell loop. Safe to call more than once. */
  start(options: { boot?: boolean } = {}): Promise<void> {
    this.started ??= this.runStartup(options.boot ?? true)
    return this.started
  }

  private async runStartup(boot: boolean): Promise<void> {
    const io = this.createIo()
    this.booting = boot
    const tree = boot ? await runBoot(io, this.deps.api, this.shell.defaultUser) : createDefaultTree()
    this.booting = false
    this.skipping = false
    this.deps.vfs.load(tree)
    installCommands(this.deps.vfs, this.deps.registry)
    this.shell.restoreLogin(io)
    if (boot) {
      try {
        io.write(this.deps.vfs.readFile('/etc/motd'))
      } catch {
        io.writeln(`Welcome to ${SITE.name}`)
      }
    }
    await this.shell.run()
  }

  private async reboot(io: Io): Promise<void> {
    io.clear()
    this.shell.restoreLogin(io)
    this.shell.history.length = 0
    this.booting = true
    try {
      await runBoot(io, this.deps.api, this.shell.user)
      io.write(this.deps.vfs.readFile('/etc/motd'))
    } finally {
      this.booting = false
      this.skipping = false
    }
  }

  /** Fast-forward the boot sequence (any key press). */
  skipBoot(): void {
    if (!this.booting || this.skipping) return
    this.skipping = true
    for (const wake of [...this.sleepers]) wake()
  }

  /** Resolves when the shell is waiting at its prompt (immediately if it already is). */
  whenPrompt(): Promise<void> {
    if (this.atShellPrompt) return Promise.resolve()
    return new Promise(resolve => this.promptWaiters.push(resolve))
  }

  // ---- input (called by the UI) ----

  setInput(value: string): void {
    if (!this.active) return
    this.historyIndex = -1
    this.reverseSearchIndex = -1
    this.reverseSearchQuery = ''
    this.setValue(value)
  }

  /** Return true when the active read consumes this key. */
  keyDown(event: TerminalKeyEvent): boolean {
    const active = this.active
    const value = active?.options.onKeyDown?.(event)
    if (!active || value === undefined) return false
    this.finishRead(active, value)
    return true
  }

  submit(): void {
    const active = this.active
    if (!active) return
    this.finishRead(active, this.inputValue)
  }

  private finishRead(active: ActiveRead, value: string): void {
    this.append(`${active.prompt}${active.options.secret ? '' : this.inputValue}\n`, 'normal')
    this.active = null
    this.atShellPrompt = false
    this.inputValue = ''
    this.historyIndex = -1
    this.reverseSearchIndex = -1
    this.reverseSearchQuery = ''
    this.emit()
    active.resolve(value)
  }

  /** Convenience for tests and scripted input: type a line, submit, wait for the next prompt. */
  async exec(line: string): Promise<void> {
    await this.whenPrompt()
    this.setInput(line)
    this.submit()
    // Give the shell a tick to leave the prompt before waiting for it to return.
    await Promise.resolve()
    await this.whenPrompt()
  }

  historyUp(): void {
    const history = this.active?.options.history
    if (!history?.length) return
    this.reverseSearchIndex = -1
    this.reverseSearchQuery = ''
    if (this.historyIndex === -1) {
      this.draft = this.inputValue
      this.historyIndex = history.length - 1
    } else if (this.historyIndex > 0) {
      this.historyIndex--
    }
    this.setValue(history[this.historyIndex] ?? '')
  }

  historyDown(): void {
    const history = this.active?.options.history
    if (!history || this.historyIndex === -1) return
    this.reverseSearchIndex = -1
    this.reverseSearchQuery = ''
    if (this.historyIndex < history.length - 1) {
      this.historyIndex++
      this.setValue(history[this.historyIndex] ?? '')
    } else {
      this.historyIndex = -1
      this.setValue(this.draft)
    }
  }

  historySearch(): void {
    const history = this.active?.options.history
    if (!history?.length) return
    if (this.reverseSearchIndex < 0) this.reverseSearchQuery = this.inputValue
    for (let i = this.reverseSearchIndex < 0 ? history.length - 1 : this.reverseSearchIndex - 1; i >= 0; i--) {
      if (history[i]?.includes(this.reverseSearchQuery)) {
        this.reverseSearchIndex = i
        this.setValue(history[i] ?? '')
        return
      }
    }
  }

  tab(cursor = this.inputValue.length): number | null {
    const active = this.active
    if (!active?.options.complete) return null
    const completion = active.options.complete(this.inputValue, cursor)
    if (!completion || completion.candidates.length === 0) return null

    const { start, candidates } = completion
    const end = completion.end ?? this.inputValue.length
    const head = this.inputValue.slice(0, start)
    const typed = this.inputValue.slice(start, end)

    if (candidates.length === 1) {
      const only = candidates[0] as string
      const completed = only.endsWith('/') ? only : `${only} `
      this.setValue(head + completed + this.inputValue.slice(end))
      return head.length + completed.length
    }
    const common = commonPrefix(candidates)
    if (common.length > typed.length) {
      this.setValue(head + common + this.inputValue.slice(end))
      return head.length + common.length
    }
    this.append(`${active.prompt}${this.inputValue}\n${candidates.join('  ')}\n`, 'normal')
    this.emit()
    return null
  }

  /** Ctrl+C: abort the foreground command, or cancel the line being typed. */
  interrupt(): void {
    const active = this.active
    const echo = active ? `${active.prompt}${active.options.secret ? '' : this.inputValue}` : ''
    this.append(`${echo}^C\n`, 'normal')
    if (this.shell.interrupt()) {
      // The pending read (if any) is rejected via its abort signal.
      this.emit()
      return
    }
    this.inputValue = ''
    this.historyIndex = -1
    this.emit()
  }

  clearScreen(): void {
    this.lines = [this.newLine('normal')]
    this.emit()
  }

  // ---- output / io ----

  private createIo(
    signal?: AbortSignal,
    stdin: AsyncIterable<string> = emptyInput(),
    stdout?: (text: string, tone?: Tone) => void,
  ): Io {
    return {
      stdin,
      write: (text, tone = 'normal') => {
        if (stdout) stdout(text, tone)
        else {
          this.append(text, tone)
          this.emit()
        }
      },
      writeln: (text = '', tone = 'normal') => {
        if (stdout) stdout(`${text}\n`, tone)
        else {
          this.append(`${text}\n`, tone)
          this.emit()
        }
      },
      error: text => {
        this.append(`${text}\n`, 'error')
        this.emit()
      },
      clear: () => this.clearScreen(),
      openScreen: () => {
        if (this.screen) throw new Error('a terminal screen is already active')
        const screen = new InteractiveScreen(() => {
          if (this.screen === screen) this.screen = null
          this.emit()
        })
        this.screen = screen
        this.emit()
        return screen
      },
      readLine: (options = {}) => this.readLine(options, signal),
      sleep: ms => this.sleep(ms, signal),
      playTone: (frequency, durationMs) => this.playTone(frequency, durationMs, signal),
    }
  }

  private readLine(options: ReadLineOptions, signal?: AbortSignal): Promise<string> {
    if (signal?.aborted) return Promise.reject(new AbortError())
    return new Promise<string>((resolve, reject) => {
      // A partial line written before the read (e.g. "Name: ") becomes part of the prompt.
      const last = this.lines.at(-1)
      let prompt = options.prompt ?? ''
      if (last && last.text !== '') {
        prompt = last.text + prompt
        this.lines[this.lines.length - 1] = { ...last, text: '' }
      }
      const onAbort = (): void => {
        if (this.active?.reject === wrappedReject) {
          this.active = null
          this.inputValue = ''
          this.emit()
        }
        reject(new AbortError())
      }
      const cleanup = (): void => signal?.removeEventListener('abort', onAbort)
      const wrappedReject = (err: unknown): void => {
        cleanup()
        reject(err)
      }
      signal?.addEventListener('abort', onAbort, { once: true })

      this.active = {
        options,
        prompt,
        resolve: value => {
          cleanup()
          resolve(value)
        },
        reject: wrappedReject,
      }
      this.inputValue = ''
      this.historyIndex = -1
      if (options.history) {
        this.atShellPrompt = true
        for (const wake of this.promptWaiters.splice(0)) wake()
      }
      this.emit()
    })
  }

  private sleep(ms: number, signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) return Promise.reject(new AbortError())
    if (this.skipping || ms <= 0) return Promise.resolve()
    return new Promise<void>((resolve, reject) => {
      const done = (): void => {
        clearTimeout(timer)
        this.sleepers.delete(done)
        signal?.removeEventListener('abort', onAbort)
        resolve()
      }
      const onAbort = (): void => {
        clearTimeout(timer)
        this.sleepers.delete(done)
        reject(new AbortError())
      }
      const timer = setTimeout(done, ms)
      this.sleepers.add(done)
      signal?.addEventListener('abort', onAbort, { once: true })
    })
  }

  private async playTone(frequency: number, durationMs: number, signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) throw new AbortError()
    if (typeof window === 'undefined' || typeof window.AudioContext === 'undefined') return

    const context = new window.AudioContext()
    try {
      await context.resume()
    } catch (err) {
      await context.close()
      throw err
    }
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    const start = context.currentTime
    const end = start + durationMs / 1000
    oscillator.frequency.value = frequency
    oscillator.type = 'sine'
    gain.gain.setValueAtTime(0.001, start)
    gain.gain.exponentialRampToValueAtTime(0.12, start + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.001, end)
    oscillator.connect(gain)
    gain.connect(context.destination)

    await new Promise<void>((resolve, reject) => {
      let settled = false
      const cleanup = (): void => signal?.removeEventListener('abort', onAbort)
      const finish = (error?: AbortError): void => {
        if (settled) return
        settled = true
        cleanup()
        void context.close().then(() => {
          if (error) reject(error)
          else resolve()
        }, reject)
      }
      const onAbort = (): void => {
        oscillator.stop()
        finish(new AbortError())
      }
      oscillator.addEventListener('ended', () => finish(), { once: true })
      signal?.addEventListener('abort', onAbort, { once: true })
      oscillator.start(start)
      oscillator.stop(end)
    })
  }

  // ---- internals ----

  private newLine(tone: Tone): Line {
    return { id: this.nextId++, text: '', tone }
  }

  /** Append text to the screen. A newline closes the current line and opens a new one. */
  private append(text: string, tone: Tone): void {
    const parts = text.split('\n')
    parts.forEach((part, i) => {
      if (i > 0) this.lines.push(this.newLine(tone))
      if (part === '') return
      const last = this.lines[this.lines.length - 1] as Line
      this.lines[this.lines.length - 1] = {
        ...last,
        text: last.text + part,
        tone: last.text === '' ? tone : last.tone,
      }
    })
    if (this.lines.length > MAX_LINES) this.lines.splice(0, this.lines.length - MAX_LINES)
  }

  private setValue(value: string): void {
    this.inputValue = value
    this.emit()
  }

  private buildSnapshot(): SessionSnapshot {
    const last = this.lines.at(-1)
    // The trailing empty line is where the next output goes; don't draw it as a blank row.
    const visible = last && last.text === '' ? this.lines.slice(0, -1) : [...this.lines]
    return {
      lines: visible,
      input: this.active
        ? {
            prompt: this.active.prompt,
            secret: this.active.options.secret ?? false,
            mask: this.active.options.mask ?? false,
          }
        : null,
      inputValue: this.inputValue,
      screen: this.screen,
    }
  }

  private emit(): void {
    this.snapshot = this.buildSnapshot()
    for (const listener of this.listeners) listener()
  }
}

async function* emptyInput(): AsyncIterable<string> {}

function commonPrefix(strings: readonly string[]): string {
  let prefix = strings[0] ?? ''
  for (const s of strings) {
    while (!s.startsWith(prefix)) prefix = prefix.slice(0, -1)
  }
  return prefix
}
