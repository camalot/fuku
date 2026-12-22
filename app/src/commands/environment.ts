import type { Command } from '../terminal/types';
import { ParseError, parse } from '../terminal/parse';

const VARIABLE_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
const ALIAS_RE = /^[a-zA-Z_][A-Za-z0-9_-]*$/;

export const env: Command = {
  name: 'env',
  summary: 'Print the shell environment',
  category: 'shell',
  install: '/usr/bin',
  run({ args, io, shell }) {
    if (args.length) {
      io.error('env: arguments are not supported');
      return 2;
    }
    for (const [name, value] of Object.entries(shell.env).sort(([a], [b]) => a.localeCompare(b))) {
      io.writeln(`${name}=${value}`);
    }
  },
};

export const exportCommand: Command = {
  name: 'export',
  summary: 'Set or display environment variables',
  usage: 'export [NAME[=value]...]',
  category: 'shell',
  run({ args, io, shell }) {
    if (!args.length) {
      for (const [name, value] of Object.entries(shell.env).sort(([a], [b]) =>
        a.localeCompare(b),
      )) {
        io.writeln(`export ${name}=${quote(value)}`);
      }
      return 0;
    }
    for (const arg of args) {
      const equals = arg.indexOf('=');
      const name = equals < 0 ? arg : arg.slice(0, equals);
      if (!VARIABLE_RE.test(name)) {
        io.error(`export: '${name}': not a valid identifier`);
        return 2;
      }
      if (equals >= 0) shell.env[name] = arg.slice(equals + 1);
      else shell.env[name] ??= '';
    }
    return 0;
  },
};

export const unset: Command = {
  name: 'unset',
  summary: 'Remove environment variables',
  usage: 'unset NAME...',
  category: 'shell',
  run({ args, io, shell }) {
    if (!args.length) {
      io.error('unset: usage: unset NAME...');
      return 2;
    }
    for (const name of args) {
      if (!VARIABLE_RE.test(name)) {
        io.error(`unset: '${name}': not a valid identifier`);
        return 2;
      }
      delete shell.env[name];
    }
    return 0;
  },
};

export const alias: Command = {
  name: 'alias',
  summary: 'Create or list command aliases',
  usage: 'alias [name[=value]...]',
  category: 'shell',
  run({ args, io, shell }) {
    if (!args.length) {
      for (const [name, value] of Object.entries(shell.aliases).sort(([a], [b]) =>
        a.localeCompare(b),
      )) {
        io.writeln(`alias ${name}=${quote(value)}`);
      }
      return 0;
    }
    for (const arg of args) {
      const equals = arg.indexOf('=');
      if (equals < 0) {
        const value = shell.aliases[arg];
        if (value === undefined) {
          io.error(`alias: ${arg}: not found`);
          return 1;
        }
        io.writeln(`alias ${arg}=${quote(value)}`);
        continue;
      }
      const name = arg.slice(0, equals);
      if (!ALIAS_RE.test(name)) {
        io.error(`alias: '${name}': invalid name`);
        return 2;
      }
      const value = arg.slice(equals + 1);
      try {
        const program = parse(value, shell.env);
        if (
          program.chains.length !== 1 ||
          program.chains[0]?.pipelines.length !== 1 ||
          program.chains[0]?.pipelines[0]?.commands.length !== 1
        ) {
          io.error(`alias: '${name}': value must be one command`);
          return 2;
        }
      } catch (err) {
        if (!(err instanceof ParseError)) throw err;
        io.error(`alias: '${name}': ${err.message}`);
        return 2;
      }
      shell.aliases[name] = value;
    }
    return 0;
  },
};

async function runScript(
  args: string[],
  io: Parameters<NonNullable<Command['run']>>[0]['io'],
  shell: Parameters<NonNullable<Command['run']>>[0]['shell'],
  signal: AbortSignal,
  name: string,
): Promise<number> {
  if (args.length !== 1) {
    io.error(`${name}: usage: ${name} <file>`);
    return 2;
  }
  let script: string;
  try {
    script = shell.vfs.readFile(shell.resolve(args[0]!));
  } catch (err) {
    io.error(`${name}: ${args[0]}: ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }
  return shell.executeScript(script, signal);
}

export const source: Command = {
  name: 'source',
  summary: 'Run commands from a file in the current shell',
  usage: 'source <file>',
  category: 'shell',
  run({ args, io, shell, signal }) {
    return runScript(args, io, shell, signal, 'source');
  },
};

export const sh: Command = {
  name: 'fush',
  summary: 'Run a shell script file',
  usage: 'fush <file>',
  category: 'shell',
  install: '/bin',
  run({ args, io, shell, signal }) {
    return runScript(args, io, shell, signal, 'fush');
  },
};

function quote(value: string): string {
  return `'${value.replaceAll("'", "'\\''")}'`;
}
