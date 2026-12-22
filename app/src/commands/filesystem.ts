import { basename, joinPath, type VfsNode } from '@fuku/shared';
import type { Command } from '../terminal/types';
import { vfsMessage } from './util';

export const cd: Command = {
  name: 'cd',
  summary: 'Change the current directory',
  usage: 'cd [dir]',
  category: 'files',
  run({ args, io, shell }) {
    if (args.length > 1) {
      io.error('cd: too many arguments');
      return 1;
    }
    let target = args[0] ?? shell.env.HOME ?? '/';
    if (target === '-') {
      target = shell.env.OLDPWD ?? shell.cwd;
      io.writeln(target);
    }
    const path = shell.resolve(target);
    const node = shell.vfs.stat(path);
    if (!node) {
      io.error(`cd: ${target}: No such file or directory`);
      return 1;
    }
    if (node.type !== 'dir') {
      io.error(`cd: ${target}: Not a directory`);
      return 1;
    }
    shell.env.OLDPWD = shell.cwd;
    shell.cwd = path;
    shell.env.PWD = path;
    return 0;
  },
};

export const pwd: Command = {
  name: 'pwd',
  summary: 'Print the current directory',
  category: 'files',
  install: '/bin',
  run({ io, shell }) {
    io.writeln(shell.cwd);
  },
};

const MODES: Record<VfsNode['type'], string> = {
  dir: 'drwxr-xr-x',
  file: '-rw-r--r--',
  exec: '-rwxr-xr-x',
};

function sizeOf(node: VfsNode): number {
  return node.type === 'file' ? node.content.length : 4096;
}

export const ls: Command = {
  name: 'ls',
  summary: 'List directory contents',
  usage: 'ls [-la] [path...]',
  category: 'files',
  install: '/bin',
  run({ args, io, shell }) {
    let long = false;
    let all = false;
    const paths: string[] = [];
    for (const arg of args) {
      if (arg.startsWith('-') && arg.length > 1) {
        for (const flag of arg.slice(1)) {
          if (flag === 'l') long = true;
          else if (flag === 'a') all = true;
          else {
            io.error(`ls: invalid option -- '${flag}'`);
            return 2;
          }
        }
      } else {
        paths.push(arg);
      }
    }
    if (paths.length === 0) paths.push('.');

    let status = 0;
    paths.forEach((p, index) => {
      const abs = shell.resolve(p);
      const node = shell.vfs.stat(abs);
      if (!node) {
        io.error(`ls: cannot access '${p}': No such file or directory`);
        status = 2;
        return;
      }
      const entries =
        node.type === 'dir'
          ? shell.vfs.list(abs).filter((e) => all || !e.name.startsWith('.'))
          : [{ name: basename(abs), node }];
      if (paths.length > 1) {
        if (index > 0) io.writeln();
        io.writeln(`${p}:`);
      }
      if (long) {
        for (const { name, node: child } of entries) {
          const owner = joinPath(abs, name).startsWith('/home/guest') ? 'guest' : 'root';
          const label = child.type === 'dir' ? `${name}/` : name;
          io.writeln(
            `${MODES[child.type]} 1 ${owner.padEnd(5)} ${owner.padEnd(5)} ${String(sizeOf(child)).padStart(6)} ${label}`,
          );
        }
      } else if (entries.length > 0) {
        io.writeln(entries.map((e) => (e.node.type === 'dir' ? `${e.name}/` : e.name)).join('  '));
      }
    });
    return status;
  },
};

export const cat: Command = {
  name: 'cat',
  summary: 'Print files',
  usage: 'cat <file...>',
  category: 'files',
  install: '/bin',
  run({ args, io, shell }) {
    if (args.length === 0) {
      io.error('cat: missing file operand (stdin is not supported yet)');
      return 1;
    }
    let status = 0;
    for (const arg of args) {
      try {
        const content = shell.vfs.readFile(shell.resolve(arg));
        io.write(content.endsWith('\n') ? content : `${content}\n`);
      } catch (err) {
        io.error(`cat: ${arg}: ${vfsMessage(err)}`);
        status = 1;
      }
    }
    return status;
  },
};
