import { SITE } from '@fuku/shared';
import type { Command } from '../terminal/types';

export const echo: Command = {
  name: 'echo',
  summary: 'Print arguments',
  usage: 'echo [-n] [text...]',
  category: 'shell',
  install: '/bin',
  run({ args, io }) {
    const noNewline = args[0] === '-n';
    const text = (noNewline ? args.slice(1) : args).join(' ');
    if (noNewline) io.write(text);
    else io.writeln(text);
  },
};

export const clear: Command = {
  name: 'clear',
  summary: 'Clear the screen',
  category: 'shell',
  install: '/usr/bin',
  run({ io }) {
    io.clear();
  },
};

export const history: Command = {
  name: 'history',
  summary: 'Show command history',
  category: 'shell',
  run({ io, shell }) {
    shell.history.forEach((entry, i) => io.writeln(`${String(i + 1).padStart(4)}  ${entry}`));
  },
};

export const which: Command = {
  name: 'which',
  summary: 'Show where a command lives',
  usage: 'which <command...>',
  category: 'shell',
  install: '/usr/bin',
  run({ args, io, shell }) {
    let status = 0;
    for (const name of args) {
      const found = shell.locate(name);
      if (!found) {
        io.error(`${name} not found`);
        status = 1;
      } else {
        io.writeln(found.path ?? `${name}: shell built-in command`);
      }
    }
    return status;
  },
};

export const whoami: Command = {
  name: 'whoami',
  summary: 'Print the current user',
  category: 'system',
  install: '/usr/bin',
  run({ io, shell }) {
    io.writeln(shell.user);
  },
};

export const uname: Command = {
  name: 'uname',
  summary: 'Print system information',
  usage: 'uname [-a]',
  category: 'system',
  install: '/usr/bin',
  run({ args, io, shell }) {
    io.writeln(
      args.includes('-a')
        ? `FUKU/OS ${shell.hostname} ${SITE.version} #1 SMP browser x86_64`
        : 'FUKU/OS',
    );
  },
};

export const date: Command = {
  name: 'date',
  summary: 'Print the current date and time',
  category: 'system',
  install: '/bin',
  run({ io }) {
    io.writeln(new Date().toString());
  },
};

export const shutdown: Command = {
  name: 'shutdown',
  summary: 'Shut down the system',
  category: 'system',
  install: '/sbin',
  run({ io }) {
    io.error('fush: shutdown: Operation not permitted');
    return 1;
  },
};
