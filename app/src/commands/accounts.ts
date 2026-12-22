import { SITE } from '@fuku/shared';
import type { Command, Io, ShellHandle } from '../terminal/types';

const USERNAME_RE = /^[A-Za-z0-9._-]+$/;
const USERNAME_RESERVED = ['root', SITE.defaultUser];

function validPassword(password: string): boolean {
  return (
    [...password].length > 12 &&
    /\p{Ll}/u.test(password) &&
    /\p{Lu}/u.test(password) &&
    /\p{Nd}/u.test(password) &&
    /[\p{P}\p{S}]/u.test(password)
  );
}

async function password(io: Io, prompt: string): Promise<boolean> {
  const value = await io.readLine({ prompt, secret: true, mask: true });
  if (validPassword(value)) return true;
  io.error(
    'Access denied.',
    // Password must be over 12 characters and include uppercase, lowercase, a number, and a special character. we dont display this info. it is up to the user to figure it out.
  );
  return false;
}

async function loginPrompt(io: Io, shell: ShellHandle): Promise<void> {
  for (;;) {
    const user = await io.readLine({ prompt: 'login: ' });
    if (!user.trim()) {
      io.error('login: username cannot be empty');
      continue;
    }
    if (!USERNAME_RE.test(user) || user === '.' || user === '..' || user === '__proto__') {
      io.error('login: user not found');
      continue;
    }
    if (USERNAME_RESERVED.includes(user)) {
      io.error('Access denied.');
      // io.error(`login: '${user}' is a reserved username`);
      continue;
    }
    if (await password(io, 'Password: ')) {
      shell.login(user);
      return;
    }
  }
}


export const login: Command = {
  name: 'login',
  summary: 'Start a simulated login',
  usage: 'login',
  category: 'system',
  async run({ args, io, shell }) {
    if (args.length) {
      io.error('login: usage: login');
      return 2;
    }
    io.clear();
    await loginPrompt(io, shell);
  },
};

export const logout: Command = {
  name: 'logout',
  summary: 'Log out and prompt for a new login',
  usage: 'logout',
  category: 'shell',
  async run({ args, io, shell }) {
    if (args.length) {
      io.error('logout: usage: logout');
      return 2;
    }
    io.clear();
    shell.login(SITE.defaultUser);
    await loginPrompt(io, shell);
  },
};

export const exit: Command = {
  name: 'exit',
  summary: 'Exit the root shell',
  category: 'shell',
  run({ args, io, shell }) {
    if (args.length) {
      io.error('exit: usage: exit');
      return 2;
    }
    if (!shell.leaveRoot()) {
      io.error('exit: not in a root shell; use logout');
      return 1;
    }
  },
};

export const su: Command = {
  name: 'su',
  summary: 'Switch to a simulated root shell',
  usage: 'su [-l | -] [-c command] [root]',
  category: 'system',
  install: '/bin',
  requiresLogin: true,
  async run({ args, io, shell, signal }) {
    let command: string | undefined;
    let target: string | undefined;
    let loginShell = false;
    for (let i = 0; i < args.length; i++) {
      const arg = args[i] as string;
      if (arg === '-' || arg === '-l' || arg === '--login') {
        loginShell = true;
      } else if (arg === '-c' || arg === '--command') {
        command = args[++i];
        if (command === undefined) {
          io.error('su: option requires an argument -- command');
          return 2;
        }
      } else if (arg.startsWith('-') || target !== undefined) {
        io.error(`su: unsupported argument: ${arg}`);
        return 2;
      } else target = arg;
    }
    if (target !== undefined && target !== 'root') {
      io.error(`su: unknown user: ${target}`);
      return 1;
    }
    if (!shell.isRoot && !(await password(io, 'Password: '))) return 1;
    if (command !== undefined) {
      return shell.executeAsRoot(command, signal, loginShell);
    }
    shell.enterRoot(loginShell);
  },
};

export const sudo: Command = {
  name: 'sudo',
  summary: 'Run a command as simulated root',
  usage: 'sudo [-u root] [--] command [args...]',
  category: 'system',
  install: '/usr/bin',
  requiresLogin: true,
  async run({ args, io, shell, signal }) {
    let i = 0;
    if (args[i] === '-u' || args[i] === '--user') {
      const target = args[++i];
      if (!target) {
        io.error('sudo: option requires a user');
        return 2;
      }
      if (target !== 'root') {
        io.error(`sudo: unknown user: ${target}`);
        return 1;
      }
      i++;
    }
    if (args[i] === '--') i++;
    const command = args.slice(i);
    if (!command.length || command[0]?.startsWith('-')) {
      io.error('sudo: usage: sudo [-u root] [--] command [args...]');
      return 2;
    }
    if (!shell.isRoot && !(await password(io, `[sudo] password for ${shell.user}: `))) return 1;
    return shell.executeAsRoot(command, signal);
  },
};

export const reboot: Command = {
  name: 'reboot',
  summary: 'Reboot this terminal',
  usage: 'reboot',
  category: 'system',
  install: '/sbin',
  requiresLogin: true,
  become: true,
  async run({ args, io, shell }) {
    if (args.length) {
      io.error('reboot: usage: reboot');
      return 2;
    }
    io.writeln('Rebooting...');
    await shell.reboot(io);
  },
};
