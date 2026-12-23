import { basename, type VfsNode } from '@fuku/shared'
import type { Command } from '../terminal/types'
import { vfsMessage } from './util'

export const cd: Command = {
  name: 'cd',
  summary: 'Change the current directory',
  usage: 'cd [dir]',
  category: 'files',
  run({ args, io, shell }) {
    if (args.length > 1) {
      io.error('cd: too many arguments')
      return 1
    }
    let target = args[0] ?? shell.env.HOME ?? '/'
    if (target === '-') {
      target = shell.env.OLDPWD ?? shell.cwd
      io.writeln(target)
    }
    const path = shell.resolve(target)
    const node = shell.vfs.stat(path)
    if (!node) {
      io.error(`cd: ${target}: No such file or directory`)
      return 1
    }
    if (node.type !== 'dir') {
      io.error(`cd: ${target}: Not a directory`)
      return 1
    }
    shell.env.OLDPWD = shell.cwd
    shell.cwd = path
    shell.env.PWD = path
    return 0
  },
}

export const pwd: Command = {
  name: 'pwd',
  summary: 'Print the current directory',
  category: 'files',
  install: '/bin',
  run({ io, shell }) {
    io.writeln(shell.cwd)
  },
}

function modeOf(node: VfsNode): string {
  const mode = node.mode ?? (node.type === 'file' ? 0o644 : 0o755)
  const permissions = [0o400, 0o200, 0o100, 0o040, 0o020, 0o010, 0o004, 0o002, 0o001]
  return (
    (node.type === 'dir' ? 'd' : '-') +
    permissions.map((bit, index) => ((mode & bit) !== 0 ? 'rwx'[index % 3] : '-')).join('')
  )
}

function sizeOf(node: VfsNode): number {
  return node.type === 'file' ? node.content.length : 4096
}

export const ls: Command = {
  name: 'ls',
  summary: 'List directory contents',
  usage: 'ls [-la] [path...]',
  category: 'files',
  install: '/bin',
  run({ args, io, shell }) {
    let long = false
    let all = false
    const paths: string[] = []
    for (const arg of args) {
      if (arg.startsWith('-') && arg.length > 1) {
        for (const flag of arg.slice(1)) {
          if (flag === 'l') long = true
          else if (flag === 'a') all = true
          else {
            io.error(`ls: invalid option -- '${flag}'`)
            return 2
          }
        }
      } else {
        paths.push(arg)
      }
    }
    if (paths.length === 0) paths.push('.')

    let status = 0
    paths.forEach((p, index) => {
      const abs = shell.resolve(p)
      const node = shell.vfs.stat(abs)
      if (!node) {
        io.error(`ls: cannot access '${p}': No such file or directory`)
        status = 2
        return
      }
      const entries =
        node.type === 'dir'
          ? shell.vfs.list(abs).filter(e => all || !e.name.startsWith('.'))
          : [{ name: basename(abs), node }]
      if (paths.length > 1) {
        if (index > 0) io.writeln()
        io.writeln(`${p}:`)
      }
      if (long) {
        for (const { name, node: child } of entries) {
          const owner = child.owner ?? 'root'
          const label = child.type === 'dir' ? `${name}/` : name
          io.writeln(
            `${modeOf(child)} 1 ${owner.padEnd(5)} ${owner.padEnd(5)} ${String(sizeOf(child)).padStart(6)} ${label}`,
          )
        }
      } else if (entries.length > 0) {
        io.writeln(entries.map(e => (e.node.type === 'dir' ? `${e.name}/` : e.name)).join('  '))
      }
    })
    return status
  },
}

export const cat: Command = {
  name: 'cat',
  summary: 'Print files',
  usage: 'cat <file...>',
  category: 'files',
  install: '/bin',
  async run({ args, io, shell }) {
    if (args.length === 0) {
      for await (const chunk of io.stdin) io.write(chunk)
      return 0
    }
    let status = 0
    for (const arg of args) {
      try {
        const content = shell.vfs.readFile(shell.resolve(arg))
        io.write(content.endsWith('\n') ? content : `${content}\n`)
      } catch (err) {
        io.error(`cat: ${arg}: ${vfsMessage(err)}`)
        status = 1
      }
    }
    return status
  },
}

export const mkdir: Command = {
  name: 'mkdir',
  summary: 'Create directories in your home',
  usage: 'mkdir [-p] directory...',
  category: 'files',
  install: '/bin',
  run({ args, io, shell }) {
    let parents = false
    const paths: string[] = []
    for (const arg of args) {
      if (arg === '-p') parents = true
      else if (arg.startsWith('-')) {
        io.error(`mkdir: unsupported option: ${arg}`)
        return 2
      } else paths.push(arg)
    }
    if (!paths.length) {
      io.error('mkdir: missing operand')
      return 2
    }
    let status = 0
    for (const path of paths) {
      try {
        shell.mkdirHome(path, parents)
      } catch (err) {
        io.error(`mkdir: ${path}: ${vfsMessage(err)}`)
        status = 1
      }
    }
    return status
  },
}

export const touch: Command = {
  name: 'touch',
  summary: 'Create files in your home',
  usage: 'touch file...',
  category: 'files',
  install: '/bin',
  run({ args, io, shell }) {
    if (!args.length) {
      io.error('touch: missing operand')
      return 2
    }
    let status = 0
    for (const path of args) {
      try {
        shell.writeHome(path, '', true)
      } catch (err) {
        io.error(`touch: ${path}: ${vfsMessage(err)}`)
        status = 1
      }
    }
    return status
  },
}

export const rm: Command = {
  name: 'rm',
  summary: 'Remove files from your home',
  usage: 'rm [-rf] path...',
  category: 'files',
  install: '/bin',
  run({ args, io, shell }) {
    let recursive = false
    let force = false
    const paths: string[] = []
    for (const arg of args) {
      if (arg.startsWith('-') && arg.length > 1) {
        for (const flag of arg.slice(1)) {
          if (flag === 'r' || flag === 'R') recursive = true
          else if (flag === 'f') force = true
          else {
            io.error(`rm: invalid option -- '${flag}'`)
            return 2
          }
        }
      } else paths.push(arg)
    }
    if (!paths.length && !force) {
      io.error('rm: missing operand')
      return 2
    }
    let status = 0
    for (const path of paths) {
      try {
        shell.removeHome(path, recursive, force)
      } catch (err) {
        io.error(`rm: ${path}: ${vfsMessage(err)}`)
        status = 1
      }
    }
    return status
  },
}

function copyCommand(name: 'cp' | 'mv', move: boolean): Command {
  return {
    name,
    summary: move ? 'Move files within your home' : 'Copy files into your home',
    usage: move ? 'mv source destination' : 'cp [-r] source destination',
    category: 'files',
    install: '/bin',
    run({ args, io, shell }) {
      const recursive = !move && (args[0] === '-r' || args[0] === '-R')
      const paths = recursive ? args.slice(1) : args
      if (paths.length !== 2 || paths.some(path => path.startsWith('-'))) {
        io.error(`${name}: usage: ${move ? 'mv source destination' : 'cp [-r] source destination'}`)
        return 2
      }
      try {
        shell.copyHome(paths[0]!, paths[1]!, recursive, move)
        return 0
      } catch (err) {
        io.error(`${name}: ${vfsMessage(err)}`)
        return 1
      }
    },
  }
}

export const cp = copyCommand('cp', false)
export const mv = copyCommand('mv', true)
