import { joinPath, resolvePath, SITE, type Vfs } from '@fuku/shared';
import type { ApiClient } from '../api/client';
import { isAbortError } from './abort';
import { ParseError, tokenize } from './parse';
import type { CommandRegistry } from './registry';
import type { Command, Completion, DisplayHost, Io, ShellHandle } from './types';

export interface ShellDeps {
  registry: CommandRegistry;
  vfs: Vfs;
  api: ApiClient;
  display: DisplayHost;
  /** Build an Io for one command. `signal` aborts when the user presses Ctrl+C. */
  createIo(signal?: AbortSignal): Io;
  reboot(io: Io): Promise<void>;
  user?: string;
  hostname?: string;
}

const PATH_DIRS = ['/bin', '/usr/bin', '/usr/local/bin', '/usr/games', '/sbin'];

export class Shell implements ShellHandle {
  user: string;
  readonly hostname: string;
  readonly vfs: Vfs;
  readonly env: Record<string, string>;
  readonly history: string[] = [];
  cwd: string;

  private running: AbortController | null = null;
  private authenticated: boolean;
  private root = false;
  private rootParent: { user: string; cwd: string; home: string; oldpwd?: string } | null = null;
  private identityVersion = 0;

  constructor(private readonly deps: ShellDeps) {
    this.user = deps.user ?? SITE.defaultUser;
    this.authenticated = this.user !== SITE.defaultUser;
    this.hostname = deps.hostname ?? SITE.hostname;
    this.vfs = deps.vfs;
    this.cwd = SITE.home;
    this.env = {
      HOME: SITE.home,
      PWD: this.cwd,
      USER: this.user,
      HOSTNAME: this.hostname,
      SHELL: '/bin/fush',
      PATH: PATH_DIRS.join(':'),
      '?': '0',
    };
  }

  prompt(): string {
    const home = this.env.HOME ?? SITE.home;
    let dir = this.cwd;
    if (dir === home) dir = '~';
    else if (dir.startsWith(`${home}/`)) dir = `~${dir.slice(home.length)}`;
    return `${this.user}@${this.hostname}:${dir}${this.root ? '#' : '$'} `;
  }

  get isRoot(): boolean {
    return this.root;
  }

  login(user: string): void {
    this.user = user;
    this.authenticated = user !== SITE.defaultUser;
    this.root = false;
    this.rootParent = null;
    this.identityVersion++;
    this.cwd = SITE.home;
    this.env.HOME = SITE.home;
    this.env.PWD = this.cwd;
    this.env.USER = user;
    delete this.env.OLDPWD;
  }

  enterRoot(loginShell = false): void {
    if (this.root) return;
    this.rootParent = {
      user: this.user,
      cwd: this.cwd,
      home: this.env.HOME ?? SITE.home,
      oldpwd: this.env.OLDPWD,
    };
    this.root = true;
    this.user = 'root';
    this.env.USER = this.user;
    if (loginShell) {
      this.vfs.mkdirp('/root');
      this.cwd = '/root';
      this.env.HOME = '/root';
      this.env.PWD = this.cwd;
      delete this.env.OLDPWD;
    }
  }

  leaveRoot(): boolean {
    if (!this.root || this.rootParent === null) return false;
    this.root = false;
    this.user = this.rootParent.user;
    this.env.USER = this.user;
    this.cwd = this.rootParent.cwd;
    this.env.PWD = this.cwd;
    this.env.HOME = this.rootParent.home;
    if (this.rootParent.oldpwd === undefined) delete this.env.OLDPWD;
    else this.env.OLDPWD = this.rootParent.oldpwd;
    this.rootParent = null;
    return true;
  }

  reboot(io: Io): Promise<void> {
    return this.deps.reboot(io);
  }

  async executeAsRoot(
    command: string | string[],
    signal: AbortSignal,
    loginShell = false,
  ): Promise<number> {
    const previous = {
      user: this.user,
      root: this.root,
      parent: this.rootParent,
      cwd: this.cwd,
      home: this.env.HOME,
      oldpwd: this.env.OLDPWD,
    };
    const version = this.identityVersion;
    this.enterRoot(loginShell);
    try {
      const [name, ...rest] = typeof command === 'string' ? tokenize(command, this.env) : command;
      if (!name) return 0;
      return await this.runCommand(name, rest, signal);
    } finally {
      if (this.identityVersion === version) {
        this.user = previous.user;
        this.root = previous.root;
        this.rootParent = previous.parent;
        this.env.USER = this.user;
        this.cwd = previous.cwd;
        this.env.PWD = this.cwd;
        if (previous.home === undefined) delete this.env.HOME;
        else this.env.HOME = previous.home;
        if (previous.oldpwd === undefined) delete this.env.OLDPWD;
        else this.env.OLDPWD = previous.oldpwd;
      }
    }
  }

  resolve(path: string): string {
    return resolvePath(this.cwd, path);
  }

  locate(name: string): { command: Command; path?: string } | null {
    const builtin = this.deps.registry.get(name);
    if (builtin && !builtin.install) return { command: builtin };
    for (const dir of (this.env.PATH ?? '').split(':')) {
      const path = joinPath(dir, name);
      const node = this.vfs.stat(path);
      if (node?.type === 'exec') {
        const command = this.deps.registry.get(node.command);
        if (command) return { command, path };
      }
    }
    return null;
  }

  isRunning(): boolean {
    return this.running !== null;
  }

  /** Abort the foreground command. Returns false if nothing was running. */
  interrupt(): boolean {
    if (!this.running) return false;
    this.running.abort();
    return true;
  }

  /** The read-eval loop. Never returns. */
  async run(): Promise<never> {
    const io = this.deps.createIo();
    for (;;) {
      const line = await io.readLine({
        prompt: this.prompt(),
        history: this.history,
        complete: (l) => this.complete(l),
      });
      const trimmed = line.trim();
      if (trimmed && this.history.at(-1) !== trimmed) this.history.push(trimmed);
      await this.execute(trimmed);
    }
  }

  /** Run one command line and return its exit status. */
  async execute(line: string): Promise<number> {
    const errIo = this.deps.createIo();
    let argv: string[];
    try {
      argv = tokenize(line, this.env);
    } catch (err) {
      if (err instanceof ParseError) {
        errIo.error(`fush: ${err.message}`);
        return this.setStatus(2);
      }
      throw err;
    }

    const [name, ...args] = argv;
    if (name === undefined) return Number(this.env['?']);

    const controller = new AbortController();
    this.running = controller;
    try {
      return this.setStatus(await this.runCommand(name, args, controller.signal));
    } finally {
      this.running = null;
    }
  }

  private async runCommand(name: string, args: string[], signal: AbortSignal): Promise<number> {
    const errIo = this.deps.createIo(signal);
    const found = this.lookup(name);
    if ('error' in found) {
      errIo.error(found.error);
      return found.code;
    }

    if (found.command.requiresLogin && !this.authenticated) {
      errIo.error(`${name}: login required`);
      return 1;
    }
    if (found.command.become && !this.root) {
      errIo.error(`${name}: root privileges required`);
      return 1;
    }
    const io = errIo;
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
      });
      return code ?? 0;
    } catch (err) {
      if (isAbortError(err)) return 130;
      io.error(`${name}: ${err instanceof Error ? err.message : String(err)}`);
      return 1;
    }
  }

  /** Tab completion for command names (first word) and paths (everything else). */
  complete(line: string): Completion | null {
    const start = line.search(/\S*$/);
    const word = line.slice(start);
    const isFirstWord = line.slice(0, start).trim() === '';

    if (isFirstWord && !word.includes('/')) {
      const names = new Set<string>();
      for (const command of this.deps.registry.list()) {
        if (!command.install) names.add(command.name);
      }
      for (const dir of (this.env.PATH ?? '').split(':')) {
        try {
          for (const entry of this.vfs.list(dir)) {
            if (entry.node.type === 'exec') names.add(entry.name);
          }
        } catch {
          // PATH entry that does not exist; ignore.
        }
      }
      return { start, candidates: [...names].filter((n) => n.startsWith(word)).sort() };
    }

    const slash = word.lastIndexOf('/');
    const dirPart = word.slice(0, slash + 1);
    const base = word.slice(slash + 1);
    const home = this.env.HOME ?? '/';
    const lookupDir = dirPart.startsWith('~') ? home + dirPart.slice(1) : dirPart || '.';
    let entries;
    try {
      entries = this.vfs.list(this.resolve(lookupDir));
    } catch {
      return null;
    }
    const candidates = entries
      .filter((e) => e.name.startsWith(base) && (base.startsWith('.') || !e.name.startsWith('.')))
      .map((e) => `${dirPart}${e.name}${e.node.type === 'dir' ? '/' : ''}`);
    return { start, candidates };
  }

  private setStatus(code: number): number {
    this.env['?'] = String(code);
    return code;
  }

  private lookup(name: string): { command: Command } | { error: string; code: number } {
    if (!name.includes('/')) {
      const found = this.locate(name);
      return found
        ? { command: found.command }
        : { error: `fush: ${name}: command not found`, code: 127 };
    }
    const node = this.vfs.stat(this.resolve(name));
    if (!node) return { error: `fush: ${name}: No such file or directory`, code: 127 };
    if (node.type === 'dir') return { error: `fush: ${name}: Is a directory`, code: 126 };
    if (node.type === 'file') return { error: `fush: ${name}: Permission denied`, code: 126 };
    const command = this.deps.registry.get(node.command);
    return command
      ? { command }
      : { error: `fush: ${name}: cannot execute binary file`, code: 126 };
  }
}
