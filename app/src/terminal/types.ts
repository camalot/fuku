import type { Vfs } from '@fuku/shared'
import type { ApiClient } from '../api/client'
import type { DisplaySettings } from '../settings/display'
import type { CommandRegistry } from './registry'

/** How a line is drawn. Phosphor terminals have one colour, so tone is brightness. */
export type Tone = 'normal' | 'dim' | 'bright' | 'error'

/** Tab-completion result: `candidates` replace `line.slice(start)`. */
export interface Completion {
  start: number
  end?: number
  candidates: string[]
}

export interface ReadLineOptions {
  prompt?: string
  /** Do not echo the input (passwords). */
  secret?: boolean
  /** Show asterisks while typing a secret, without echoing it on submission. */
  mask?: boolean
  /** Provide to enable up/down history navigation. Marks this read as the shell prompt. */
  history?: readonly string[]
  complete?: (line: string, cursor?: number) => Completion | null
  /** Return a value to consume the key and finish the read, or undefined to pass it through. */
  onKeyDown?: (event: TerminalKeyEvent) => string | undefined
}

export type TerminalKeyEvent = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>

/** An alternate 80x24 terminal screen for interactive programs. */
export interface TerminalScreen {
  write(text: string): void
  onOutput(listener: (text: string, consumed: () => void) => void): () => void
  onInput(listener: (text: string) => void): () => void
  input(text: string): void
  close(): void
}

/**
 * What a command sees of the terminal. Think of it as stdin/stdout.
 * `readLine` and `sleep` reject with an AbortError when the user presses Ctrl+C.
 */
export interface Io {
  /** Text supplied by a pipe or input redirect. */
  stdin: AsyncIterable<string>
  write(text: string, tone?: Tone): void
  writeln(text?: string, tone?: Tone): void
  error(text: string): void
  clear(): void
  openScreen(): TerminalScreen
  readLine(options?: ReadLineOptions): Promise<string>
  sleep(ms: number): Promise<void>
  playTone(frequency: number, durationMs: number): Promise<void>
}

/** The slice of the shell that commands may read and mutate (cwd, env). */
export interface ShellHandle {
  readonly user: string
  readonly hostname: string
  cwd: string
  readonly env: Record<string, string>
  readonly aliases: Record<string, string>
  readonly history: readonly string[]
  readonly vfs: Vfs
  /** Resolve a path relative to the current directory. */
  resolve(path: string): string
  /** Find a command by bare name: shell builtin first, then PATH. */
  locate(name: string): { command: Command; path?: string } | null
  readonly isRoot: boolean
  login(user: string): void
  enterRoot(loginShell?: boolean): void
  leaveRoot(): boolean
  executeAsRoot(command: string | string[], signal: AbortSignal, loginShell?: boolean): Promise<number>
  executeScript(script: string, signal: AbortSignal): Promise<number>
  writeHome(path: string, content: string, append?: boolean): void
  mkdirHome(path: string, parents: boolean): void
  removeHome(path: string, recursive: boolean, force: boolean): void
  copyHome(source: string, target: string, recursive: boolean, move: boolean): void
  reboot(io: Io): Promise<void>
  /**
   * Run part of a command so that Ctrl+C aborts only that part: `run` gets its own Io,
   * which rejects with an AbortError, and the command carries on afterwards.
   */
  interruptible<T>(run: (io: Io) => Promise<T>): Promise<T>
}

/** Lets commands read and change display settings (theme, font, CRT effects). */
export interface DisplayHost {
  get(): DisplaySettings
  update(patch: Partial<DisplaySettings>): void
}

export interface CommandContext {
  /** Arguments after the command name, already tokenized and expanded. */
  args: string[]
  /** The command name as typed. */
  argv0: string
  io: Io
  shell: ShellHandle
  api: ApiClient
  display: DisplayHost
  registry: CommandRegistry
  /** Aborted on Ctrl+C. Io methods already honour it; pass it to your own async work. */
  signal: AbortSignal
}

export type CommandCategory = 'shell' | 'files' | 'system' | 'network' | 'games' | 'display'

/**
 * A terminal command. Register new ones in app/src/commands/index.ts.
 * See docs/adding-commands.md.
 */
export interface Command {
  /** Lowercase; letters, digits, `.`, `_`, `-`. */
  name: string
  summary: string
  usage?: string
  category?: CommandCategory
  /**
   * Directory the executable appears in (e.g. `/usr/bin`). Omit for a shell builtin,
   * which is not in the filesystem and always wins over PATH lookups.
   */
  install?: string
  /** Owner and permission bits for the installed executable. */
  owner?: string
  mode?: number
  /** Hide from `help`. */
  hidden?: boolean
  /** Require a non-guest login. */
  requiresLogin?: boolean
  /** Require root privileges. */
  become?: boolean
  /** Return an exit code (default 0). Throwing is reported as exit code 1. */
  run(ctx: CommandContext): Promise<number | void> | number | void
}
