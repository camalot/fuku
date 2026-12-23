import { joinPath, resolvePath, SITE, type Vfs, type VfsExec } from '@fuku/shared'
import type { ApiClient } from '../api/client'
import { vfsMessage } from '../commands/util'
import { isAbortError } from './abort'
import { HomeFilesystem, type HomeStorage } from './homes'
import { ParseError, parse, tokenize, type ParsedCommand } from './parse'
import type { CommandRegistry } from './registry'
import { SavedLogin } from './saved-login'
import type { Command, Completion, DisplayHost, Io, ShellHandle, Tone } from './types'

export interface ShellDeps {
  registry: CommandRegistry
  vfs: Vfs
  storage?: HomeStorage
  api: ApiClient
  display: DisplayHost
  /** Build an Io for one command. `signal` aborts when the user presses Ctrl+C. */
  createIo(signal?: AbortSignal, stdin?: AsyncIterable<string>, stdout?: (text: string, tone?: Tone) => void): Io
  reboot(io: Io): Promise<void>
  user?: string
  hostname?: string
}

const PATH_DIRS = ['/bin', '/usr/bin', '/usr/local/bin', '/usr/games', '/sbin']
const HOME_USER_RE = /^[A-Za-z0-9._-]+$/

export class Shell implements ShellHandle {
  user: string
  readonly hostname: string
  readonly vfs: Vfs
  readonly env: Record<string, string>
  readonly history: string[] = []
  readonly aliases: Record<string, string> = Object.create(null) as Record<string, string>
  cwd: string

  private running: AbortController | null = null
  private authenticated: boolean
  private root = false
  private rootParent: { user: string; cwd: string; home: string; oldpwd?: string } | null = null
  private identityVersion = 0
  private account: string
  private profilePending = true
  private readonly homes: HomeFilesystem
  private readonly savedLogin: SavedLogin

  constructor(private readonly deps: ShellDeps) {
    this.user = deps.user ?? SITE.defaultUser
    this.account = this.user
    this.authenticated = this.user !== SITE.defaultUser
    this.hostname = deps.hostname ?? SITE.hostname
    this.vfs = deps.vfs
    this.homes = new HomeFilesystem(this.vfs, deps.storage)
    this.savedLogin = new SavedLogin(deps.storage)
    this.cwd = SITE.home
    this.env = Object.assign(Object.create(null) as Record<string, string>, {
      HOME: SITE.home,
      PWD: this.cwd,
      USER: this.user,
      HOSTNAME: this.hostname,
      SHELL: '/bin/fush',
      PATH: PATH_DIRS.join(':'),
      '?': '0',
    })
  }

  prompt(): string {
    const home = this.env.HOME ?? SITE.home
    let dir = this.cwd
    if (dir === home) dir = '~'
    else if (dir.startsWith(`${home}/`)) dir = `~${dir.slice(home.length)}`
    return `${this.user}@${this.hostname}:${dir}${this.root ? '#' : '$'} `
  }

  get isRoot(): boolean {
    return this.root
  }

  /** Switch user and make them the default for new sessions. Logging in as guest clears the default. */
  login(user: string): void {
    this.switchUser(user)
    this.savedLogin.set(user)
  }

  /** The user new sessions start as. */
  get defaultUser(): string {
    return this.savedLogin.get()
  }

  /** Start as the saved user, or as guest if there is none or their home cannot be loaded. */
  restoreLogin(io: Io): void {
    const user = this.defaultUser
    try {
      this.switchUser(user)
    } catch (err) {
      io.error(`login: ${user}: ${err instanceof Error ? err.message : String(err)}`)
      this.switchUser(SITE.defaultUser)
    }
  }

  private switchUser(user: string): void {
    if (!HOME_USER_RE.test(user) || user === '.' || user === '..' || user === '__proto__') {
      throw new Error('invalid username')
    }
    const home = user === SITE.defaultUser ? SITE.home : `/home/${user}`
    if (user !== SITE.defaultUser) this.homes.load(user)
    else this.vfs.mkdirp(home)
    this.user = user
    this.account = user
    this.authenticated = user !== SITE.defaultUser
    this.root = false
    this.rootParent = null
    this.identityVersion++
    this.profilePending = true
    this.cwd = home
    this.env.HOME = home
    this.env.PWD = this.cwd
    this.env.USER = user
    delete this.env.OLDPWD
  }

  enterRoot(loginShell = false): void {
    if (this.root) return
    this.rootParent = {
      user: this.user,
      cwd: this.cwd,
      home: this.env.HOME ?? SITE.home,
      oldpwd: this.env.OLDPWD,
    }
    this.root = true
    this.user = 'root'
    this.env.USER = this.user
    if (loginShell) {
      this.vfs.mkdirp('/root')
      this.cwd = '/root'
      this.env.HOME = '/root'
      this.env.PWD = this.cwd
      delete this.env.OLDPWD
    }
  }

  leaveRoot(): boolean {
    if (!this.root || this.rootParent === null) return false
    this.root = false
    this.user = this.rootParent.user
    this.env.USER = this.user
    this.cwd = this.rootParent.cwd
    this.env.PWD = this.cwd
    this.env.HOME = this.rootParent.home
    if (this.rootParent.oldpwd === undefined) delete this.env.OLDPWD
    else this.env.OLDPWD = this.rootParent.oldpwd
    this.rootParent = null
    return true
  }

  reboot(io: Io): Promise<void> {
    return this.deps.reboot(io)
  }

  async executeAsRoot(command: string | string[], signal: AbortSignal, loginShell = false): Promise<number> {
    const previous = {
      user: this.user,
      root: this.root,
      parent: this.rootParent,
      cwd: this.cwd,
      home: this.env.HOME,
      oldpwd: this.env.OLDPWD,
    }
    const version = this.identityVersion
    this.enterRoot(loginShell)
    try {
      const [name, ...rest] = typeof command === 'string' ? tokenize(command, this.env) : command
      if (!name) return 0
      return await this.runCommand(name, rest, signal)
    } finally {
      if (this.identityVersion === version) {
        this.user = previous.user
        this.root = previous.root
        this.rootParent = previous.parent
        this.env.USER = this.user
        this.cwd = previous.cwd
        this.env.PWD = this.cwd
        if (previous.home === undefined) delete this.env.HOME
        else this.env.HOME = previous.home
        if (previous.oldpwd === undefined) delete this.env.OLDPWD
        else this.env.OLDPWD = previous.oldpwd
      }
    }
  }

  resolve(path: string): string {
    return resolvePath(this.cwd, path)
  }

  writeHome(path: string, content: string, append = false): void {
    this.homes.write(this.account, this.resolve(path), content, append)
  }

  mkdirHome(path: string, parents: boolean): void {
    this.homes.mkdir(this.account, this.resolve(path), parents)
  }

  removeHome(path: string, recursive: boolean, force: boolean): void {
    this.homes.remove(this.account, this.resolve(path), recursive, force)
  }

  copyHome(source: string, target: string, recursive: boolean, move: boolean): void {
    this.homes.copy(this.account, this.resolve(source), this.resolve(target), recursive, move)
  }

  locate(name: string): { command: Command; path?: string } | null {
    const builtin = this.deps.registry.get(name)
    if (builtin && !builtin.install) return { command: builtin }
    for (const dir of (this.env.PATH ?? '').split(':')) {
      const path = joinPath(dir, name)
      const node = this.vfs.stat(path)
      if (node?.type === 'exec') {
        const command = this.deps.registry.get(node.command)
        if (command) return { command, path }
      }
    }
    return null
  }

  isRunning(): boolean {
    return this.running !== null
  }

  /** Abort the foreground command. Returns false if nothing was running. */
  interrupt(): boolean {
    if (!this.running) return false
    this.running.abort()
    return true
  }

  async interruptible<T>(run: (io: Io) => Promise<T>): Promise<T> {
    const outer = this.running
    const controller = new AbortController()
    this.running = controller
    try {
      return await run(this.deps.createIo(controller.signal))
    } finally {
      this.running = outer
    }
  }

  /** The read-eval loop. Never returns. */
  async run(): Promise<never> {
    const io = this.deps.createIo()
    for (;;) {
      if (this.profilePending) {
        this.profilePending = false
        const path = `/home/${this.account}/.profile`
        if (this.vfs.exists(path)) {
          const controller = new AbortController()
          this.running = controller
          try {
            await this.executeScript(this.vfs.readFile(path), controller.signal)
          } catch (err) {
            if (!isAbortError(err)) io.error(`fush: .profile: ${err instanceof Error ? err.message : String(err)}`)
          } finally {
            this.running = null
          }
          continue
        }
      }
      const line = await io.readLine({
        prompt: this.prompt(),
        history: this.history,
        complete: (l, cursor) => this.complete(l, cursor),
      })
      const trimmed = line.trim()
      if (trimmed && this.history.at(-1) !== trimmed) this.history.push(trimmed)
      await this.execute(trimmed)
    }
  }

  /** Run one command line and return its exit status. */
  async execute(line: string): Promise<number> {
    const errIo = this.deps.createIo()
    let program
    try {
      program = parse(line, this.env)
    } catch (err) {
      if (err instanceof ParseError) {
        errIo.error(`fush: ${err.message}`)
        return this.setStatus(2)
      }
      throw err
    }

    if (program.chains.length === 0) return Number(this.env['?'])

    const controller = new AbortController()
    this.running = controller
    try {
      return this.setStatus(await this.runProgram(program, controller.signal))
    } finally {
      this.running = null
    }
  }

  async executeScript(script: string, signal: AbortSignal): Promise<number> {
    let status = Number(this.env['?'])
    const version = this.identityVersion
    for (const line of script.split(/\r?\n/)) {
      if (!line.trim() || line.trimStart().startsWith('#')) continue
      let program
      try {
        program = parse(line, this.env)
      } catch (err) {
        if (!(err instanceof ParseError)) throw err
        this.deps.createIo(signal).error(`fush: ${err.message}`)
        status = 2
        this.setStatus(status)
        continue
      }
      status = await this.runProgram(program, signal)
      this.setStatus(status)
      if (this.identityVersion !== version || signal.aborted) break
    }
    return status
  }

  private async runProgram(program: ReturnType<typeof parse>, signal: AbortSignal): Promise<number> {
    let status = 0
    const version = this.identityVersion
    for (const chain of program.chains) {
      let runNext = true
      for (let i = 0; i < chain.pipelines.length; i++) {
        if (!runNext) {
          runNext = chain.operators[i] === '||' ? status !== 0 : status === 0
          continue
        }
        status = await this.runPipeline(chain.pipelines[i]!.commands, signal)
        this.setStatus(status)
        if (this.identityVersion !== version || signal.aborted) return status
        const operator = chain.operators[i]
        runNext = operator === undefined || (operator === '&&' ? status === 0 : status !== 0)
      }
    }
    return status
  }

  private async runPipeline(commands: ParsedCommand[], signal: AbortSignal): Promise<number> {
    let input: AsyncIterable<string> | undefined
    let status = 0
    for (let i = 0; i < commands.length; i++) {
      const original = commands[i]!
      const current =
        original.source === ''
          ? original
          : (parse(original.source, this.env).chains[0]?.pipelines[0]?.commands[0] ?? original)
      const parsed = this.expandAlias(current)
      const outputRedirects = parsed.redirects.filter(
        redirect => redirect.type === 'output' || redirect.type === 'append',
      )
      const outputRedirect = outputRedirects.at(-1)

      const inputRedirect = parsed.redirects.find(redirect => redirect.type === 'input')
      if (inputRedirect) {
        try {
          input = textInput(this.vfs.readFile(this.resolve(inputRedirect.target)))
        } catch (err) {
          const io = this.deps.createIo(signal)
          io.error(
            `${parsed.argv[0] ?? 'fush'}: ${inputRedirect.target}: ${err instanceof Error ? err.message : String(err)}`,
          )
          return 1
        }
      }

      const command = this.expandGlobs(parsed)
      const [name, ...args] = command
      if (!name) return 0
      let captured = ''
      const isLast = i === commands.length - 1
      const redirectAccount = this.account
      const redirectPath = outputRedirect ? this.resolve(outputRedirect.target) : undefined
      for (const redirect of outputRedirects) {
        try {
          this.homes.write(redirectAccount, this.resolve(redirect.target), '', redirect.type === 'append')
        } catch (err) {
          this.deps.createIo(signal).error(`fush: ${redirect.target}: ${vfsMessage(err)}`)
          return 1
        }
      }
      const stdout = outputRedirect || !isLast ? (text: string) => (captured += text) : undefined
      status =
        args[0] === '--help' || args[0] === '-h'
          ? await this.runCommand('help', [name], signal, input, stdout)
          : await this.runCommand(name, args, signal, input, stdout)
      if (outputRedirect && redirectPath) {
        try {
          this.homes.write(redirectAccount, redirectPath, captured, true)
        } catch (err) {
          this.deps.createIo(signal).error(`fush: ${outputRedirect.target}: ${vfsMessage(err)}`)
          return 1
        }
      }
      input = textInput(outputRedirect ? '' : captured)
    }
    return status
  }

  private expandGlobs(command: ParsedCommand): string[] {
    const patterns = new Set(command.globPositions)
    return command.argv.flatMap((arg, index) => {
      if (!patterns.has(index)) return [arg]
      const matches = this.glob(arg)
      return matches.length ? matches : [arg]
    })
  }

  private expandAlias(command: ParsedCommand): ParsedCommand {
    let result = command
    for (let depth = 0; depth < 16; depth++) {
      const alias = this.aliases[result.argv[0] ?? '']
      if (alias === undefined) return result
      const replacement = parse(alias, this.env).chains[0]?.pipelines[0]?.commands[0]
      if (!replacement) return result
      const argv = [...replacement.argv, ...result.argv.slice(1)]
      const globPositions = [
        ...replacement.globPositions,
        ...result.globPositions
          .filter(position => position > 0)
          .map(position => position + replacement.argv.length - 1),
      ]
      result = {
        kind: 'command',
        source: '',
        argv,
        globPositions,
        redirects: [...replacement.redirects, ...result.redirects],
      }
    }
    return result
  }

  private glob(pattern: string): string[] {
    const absolute = pattern.startsWith('/')
    const segments = pattern.split('/').filter(Boolean)
    let paths = [absolute ? '/' : '']
    for (const segment of segments) {
      const hasPattern = /[*?[]/.test(segment)
      const next: string[] = []
      for (const path of paths) {
        const dir = path || '.'
        if (!hasPattern) {
          const candidate = path ? `${path.replace(/\/$/, '')}/${segment}` : segment
          if (this.vfs.exists(this.resolve(candidate))) next.push(candidate)
          continue
        }
        try {
          const matcher = globMatcher(segment)
          for (const entry of this.vfs.list(this.resolve(dir))) {
            if ((!entry.name.startsWith('.') || segment.startsWith('.')) && matcher.test(entry.name)) {
              const parent = path.replace(/\/$/, '')
              next.push(parent ? `${parent}/${entry.name}` : absolute ? `/${entry.name}` : entry.name)
            }
          }
        } catch {
          continue
        }
      }
      paths = next
    }
    return paths.sort()
  }

  private async runCommand(
    name: string,
    args: string[],
    signal: AbortSignal,
    stdin?: AsyncIterable<string>,
    stdout?: (text: string, tone?: Tone) => void,
  ): Promise<number> {
    const errIo = this.deps.createIo(signal, stdin, stdout)
    const found = this.lookup(name)
    if ('error' in found) {
      errIo.error(found.error)
      return found.code
    }

    if (found.command.requiresLogin && !this.authenticated) {
      errIo.error(`${name}: login required`)
      return 1
    }
    if (found.command.become && !this.root) {
      errIo.error(`${name}: root privileges required`)
      return 1
    }
    const io = errIo
    try {
      const code = await found.command.run({
        args,
        argv0: name,
        io,
        shell: this,
        api: this.deps.api,
        display: this.deps.display,
        registry: this.deps.registry,
        signal,
      })
      return code ?? 0
    } catch (err) {
      if (isAbortError(err)) return 130
      io.error(`${name}: ${err instanceof Error ? err.message : String(err)}`)
      return 1
    }
  }

  /** Tab completion for command names (first word) and paths (everything else). */
  complete(line: string, cursor = line.length): Completion | null {
    const boundary = /[\s|&;<>()]/
    let start = cursor
    while (start > 0 && !boundary.test(line[start - 1] ?? '')) start--
    let end = cursor
    while (end < line.length && !boundary.test(line[end] ?? '')) end++
    const prefix = line.slice(start, cursor)
    const suffix = line.slice(cursor, end)
    const word = line.slice(start, end)
    const before = line.slice(0, start).trimEnd()
    const isFirstWord = before === '' || /[;&|]\s*$/.test(before)

    if (isFirstWord && !word.includes('/')) {
      const names = new Set<string>()
      for (const command of this.deps.registry.list()) {
        if (!command.install) names.add(command.name)
      }
      for (const dir of (this.env.PATH ?? '').split(':')) {
        try {
          for (const entry of this.vfs.list(dir)) {
            if (entry.node.type === 'exec') names.add(entry.name)
          }
        } catch {
          // PATH entry that does not exist; ignore.
        }
      }
      return {
        start,
        ...(end === line.length ? {} : { end }),
        candidates: [...names].filter(name => name.startsWith(prefix) && name.endsWith(suffix)).sort(),
      }
    }

    const slash = prefix.lastIndexOf('/')
    const dirPart = prefix.slice(0, slash + 1)
    const base = prefix.slice(slash + 1)
    const home = this.env.HOME ?? '/'
    const lookupDir = dirPart.startsWith('~') ? home + dirPart.slice(1) : dirPart || '.'
    let entries
    try {
      entries = this.vfs.list(this.resolve(lookupDir))
    } catch {
      return null
    }
    const candidates = entries
      .filter(
        e => e.name.startsWith(base) && e.name.endsWith(suffix) && (base.startsWith('.') || !e.name.startsWith('.')),
      )
      .map(e => `${dirPart}${e.name}${e.node.type === 'dir' ? '/' : ''}`)
    return { start, ...(end === line.length ? {} : { end }), candidates }
  }

  private setStatus(code: number): number {
    this.env['?'] = String(code)
    return code
  }

  private lookup(name: string): { command: Command } | { error: string; code: number } {
    if (!name.includes('/')) {
      const found = this.locate(name)
      if (!found) return { error: `fush: ${name}: command not found`, code: 127 }
      const node = found.path ? this.vfs.stat(found.path) : undefined
      if (node?.type === 'exec' && !this.canExecute(node)) {
        return { error: `fush: ${name}: Permission denied`, code: 126 }
      }
      return { command: found.command }
    }
    const node = this.vfs.stat(this.resolve(name))
    if (!node) return { error: `fush: ${name}: No such file or directory`, code: 127 }
    if (node.type === 'dir') return { error: `fush: ${name}: Is a directory`, code: 126 }
    if (node.type === 'file') return { error: `fush: ${name}: Permission denied`, code: 126 }
    if (!this.canExecute(node)) return { error: `fush: ${name}: Permission denied`, code: 126 }
    const command = this.deps.registry.get(node.command)
    return command ? { command } : { error: `fush: ${name}: cannot execute binary file`, code: 126 }
  }

  private canExecute(node: VfsExec): boolean {
    if (this.root) return true
    const mode = node.mode ?? 0o755
    return (mode & (this.user === (node.owner ?? 'root') ? 0o100 : 0o001)) !== 0
  }
}

async function* textInput(text: string): AsyncIterable<string> {
  if (text) yield text
}

function globMatcher(pattern: string): RegExp {
  let source = '^'
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i] as string
    if (ch === '*') source += '.*'
    else if (ch === '?') source += '.'
    else if (ch === '[') {
      const end = pattern.indexOf(']', i + 1)
      if (end === -1) source += '\\['
      else {
        let body = pattern.slice(i + 1, end)
        if (body.startsWith('!')) body = `^${body.slice(1)}`
        source += `[${body.replaceAll('\\', '\\\\')}]`
        i = end
      }
    } else source += ch.replace(/[|\\{}()[\]^$+?.]/g, '\\$&')
  }
  return new RegExp(`${source}$`)
}
