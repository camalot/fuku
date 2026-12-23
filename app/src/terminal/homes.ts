import { basename, joinPath, SITE, Vfs, VfsError, type VfsDir, type VfsNode } from '@fuku/shared'

export type HomeStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const PROFILE_DEFAULTS: Readonly<Record<string, string>> = {
  joshua: '/usr/local/bin/joshua && logout\n',
}

function defaultHome(user: string): VfsDir {
  const profile = Object.hasOwn(PROFILE_DEFAULTS, user) ? PROFILE_DEFAULTS[user]! : '# nothing to see here yet\n'
  return {
    type: 'dir',
    owner: user,
    children: { '.profile': { type: 'file', content: profile, owner: user } },
  }
}

function readStoredNode(value: unknown, user: string): VfsDir | Extract<VfsNode, { type: 'file' }> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('invalid saved home directory')
  const node = value as Record<string, unknown>
  if (node.type === 'file' && typeof node.content === 'string') {
    return { type: 'file', content: node.content, owner: user }
  }
  if (node.type !== 'dir' || !node.children || typeof node.children !== 'object' || Array.isArray(node.children)) {
    throw new Error('invalid saved home directory')
  }
  const children: Record<string, VfsNode> = Object.create(null) as Record<string, VfsNode>
  for (const [name, child] of Object.entries(node.children)) {
    if (!name || name === '.' || name === '..' || name === '__proto__' || name.includes('/')) {
      throw new Error('invalid saved home directory')
    }
    children[name] = readStoredNode(child, user)
  }
  return { type: 'dir', children, owner: user }
}

export class HomeFilesystem {
  constructor(
    private readonly vfs: Vfs,
    private readonly storage?: HomeStorage,
  ) {}

  load(user: string): void {
    if (user === SITE.defaultUser) return
    const raw = this.storage?.getItem(this.key(user))
    const node =
      raw === null || raw === undefined ? defaultHome(user) : readStoredNode(JSON.parse(raw) as unknown, user)
    if (node.type !== 'dir') throw new Error('invalid saved home directory')
    this.vfs.setNode(`/home/${user}`, node)
  }

  write(user: string, path: string, content: string, append = false): void {
    this.mutate(user, [path], vfs => {
      const current = vfs.stat(path)
      if (current?.type === 'dir') throw new VfsError('EISDIR', path)
      if (current?.type === 'exec') throw new VfsError('EACCES', path)
      const previous = append && current?.type === 'file' ? current.content : ''
      vfs.setNode(path, { type: 'file', content: previous + content, owner: user })
    })
  }

  mkdir(user: string, path: string, parents: boolean): void {
    this.mutate(user, [path], vfs => {
      const existing = vfs.stat(path)
      if (existing) {
        if (parents && existing.type === 'dir') return
        throw new VfsError('EEXIST', path)
      }
      if (parents) {
        const home = this.home(user)
        let current = home
        for (const part of path.slice(home.length + 1).split('/')) {
          current = joinPath(current, part)
          const node = vfs.stat(current)
          if (node && node.type !== 'dir') throw new VfsError('ENOTDIR', current)
          if (!node) vfs.setNode(current, { type: 'dir', children: {}, owner: user })
        }
      } else {
        vfs.setNode(path, { type: 'dir', children: {}, owner: user })
      }
    })
  }

  remove(user: string, path: string, recursive: boolean, force: boolean): void {
    this.mutate(user, [path], vfs => {
      if (path === this.home(user)) throw new VfsError('EACCES', path)
      const node = vfs.stat(path)
      if (!node) {
        if (force) return
        throw new VfsError('ENOENT', path)
      }
      if (node.type === 'dir' && !recursive) throw new VfsError('EISDIR', path)
      vfs.remove(path)
    })
  }

  copy(user: string, source: string, target: string, recursive: boolean, move: boolean): void {
    const sourceNode = this.vfs.stat(source)
    if (!sourceNode) throw new VfsError('ENOENT', source)
    const destination = this.vfs.isDir(target) ? joinPath(target, basename(source)) : target
    this.mutate(user, move ? [source, destination] : [destination], vfs => {
      const node = vfs.stat(source)
      if (!node) throw new VfsError('ENOENT', source)
      if (source === this.home(user) || source === destination || destination.startsWith(`${source}/`)) {
        throw new VfsError('EINVAL', source)
      }
      if (node.type === 'dir' && !recursive && !move) throw new VfsError('EISDIR', source)
      const existing = vfs.stat(destination)
      if (existing?.type === 'dir') throw new VfsError('EISDIR', destination)
      vfs.setNode(destination, copyForHome(node, user, source))
      if (move) vfs.remove(source)
    })
  }

  private mutate(user: string, paths: string[], change: (vfs: Vfs) => void): void {
    const home = this.home(user)
    for (const path of paths) {
      if (user === SITE.defaultUser || (path !== home && !path.startsWith(`${home}/`))) {
        throw new VfsError('EACCES', path)
      }
    }
    if (!this.storage) throw new Error('localStorage is unavailable')
    const next = new Vfs(this.vfs.snapshot())
    change(next)
    const node = next.stat(home)
    if (!node || node.type !== 'dir') throw new VfsError('EACCES', home)
    this.storage.setItem(this.key(user), JSON.stringify(node))
    this.vfs.load(next.snapshot())
  }

  private home(user: string): string {
    return `/home/${user}`
  }

  private key(user: string): string {
    return `fuku.home.${user}`
  }
}

function copyForHome(node: VfsNode, user: string, path: string): VfsNode {
  if (node.type === 'exec') throw new VfsError('EACCES', path)
  if (node.type === 'file') return { type: 'file', content: node.content, owner: user }
  const children: Record<string, VfsNode> = Object.create(null) as Record<string, VfsNode>
  for (const [name, child] of Object.entries(node.children)) {
    children[name] = copyForHome(child, user, joinPath(path, name))
  }
  return { type: 'dir', children, owner: user }
}
