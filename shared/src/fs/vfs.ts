import { splitPath } from './path'

/**
 * The virtual filesystem. Nodes are plain JSON so a tree can be served by the API,
 * cached by the app, and rebuilt on either side.
 */
export interface VfsDir {
  type: 'dir'
  children: Record<string, VfsNode>
  owner?: string
  mode?: number
}
export interface VfsFile {
  type: 'file'
  content: string
  owner?: string
  mode?: number
}
/** An "executable" is a pointer to a registered terminal command (see app/src/commands). */
export interface VfsExec {
  type: 'exec'
  command: string
  owner?: string
  mode?: number
}
export type VfsNode = VfsDir | VfsFile | VfsExec

export type VfsErrorCode = 'ENOENT' | 'ENOTDIR' | 'EISDIR' | 'EINVAL' | 'EACCES' | 'EEXIST' | 'ENOTEMPTY'

export class VfsError extends Error {
  constructor(
    readonly code: VfsErrorCode,
    readonly path: string,
  ) {
    super(`${code}: ${path}`)
    this.name = 'VfsError'
  }
}

/** Trees are plain JSON, so a JSON round-trip is a correct deep copy on any runtime. */
const cloneTree = (root: VfsDir): VfsDir => JSON.parse(JSON.stringify(root)) as VfsDir

export const emptyDir = (): VfsDir => ({ type: 'dir', children: {} })

export interface VfsEntry {
  name: string
  node: VfsNode
}

function assertSafeName(name: string, path: string): void {
  if (name === '__proto__') throw new VfsError('EINVAL', path)
}

export class Vfs {
  private root: VfsDir

  constructor(root: VfsDir = emptyDir()) {
    this.root = root
  }

  /** Replace the whole tree with a deep copy of `root`. */
  load(root: VfsDir): void {
    this.root = cloneTree(root)
  }

  /** A deep copy of the current tree, safe to serialize. */
  snapshot(): VfsDir {
    return cloneTree(this.root)
  }

  /** Look up a node by absolute path. */
  stat(path: string): VfsNode | undefined {
    let node: VfsNode = this.root
    for (const segment of splitPath(path)) {
      if (node.type !== 'dir' || !Object.hasOwn(node.children, segment)) return undefined
      node = node.children[segment] as VfsNode
    }
    return node
  }

  exists(path: string): boolean {
    return this.stat(path) !== undefined
  }

  isDir(path: string): boolean {
    return this.stat(path)?.type === 'dir'
  }

  /** Children of a directory, sorted by name. */
  list(path: string): VfsEntry[] {
    const node = this.stat(path)
    if (!node) throw new VfsError('ENOENT', path)
    if (node.type !== 'dir') throw new VfsError('ENOTDIR', path)
    return Object.entries(node.children)
      .map(([name, child]) => ({ name, node: child }))
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  }

  readFile(path: string): string {
    const node = this.stat(path)
    if (!node) throw new VfsError('ENOENT', path)
    if (node.type === 'dir') throw new VfsError('EISDIR', path)
    // Reading an executable yields a shebang-style stub rather than "binary" data.
    return node.type === 'exec' ? `#!fuku-exec ${node.command}\n` : node.content
  }

  /** Create a directory and any missing parents. */
  mkdirp(path: string): VfsDir {
    let dir = this.root
    for (const segment of splitPath(path)) {
      assertSafeName(segment, path)
      let next = Object.hasOwn(dir.children, segment) ? dir.children[segment] : undefined
      if (!next) {
        next = emptyDir()
        dir.children[segment] = next
      }
      if (next.type !== 'dir') throw new VfsError('ENOTDIR', path)
      dir = next
    }
    return dir
  }

  /** Write a file, creating missing parent directories. */
  writeFile(path: string, content: string): void {
    this.setLeaf(path, { type: 'file', content })
  }

  /** Install an executable pointing at the command named `command`. */
  addExec(path: string, command: string, owner?: string, mode?: number): void {
    this.setLeaf(path, {
      type: 'exec',
      command,
      ...(owner === undefined ? {} : { owner }),
      ...(mode === undefined ? {} : { mode }),
    })
  }

  /** Replace a node without implicitly creating its parent directory. */
  setNode(path: string, node: VfsNode): void {
    const segments = splitPath(path)
    const name = segments.pop()
    if (name === undefined) throw new VfsError('EINVAL', path)
    assertSafeName(name, path)
    const parent = this.stat('/' + segments.join('/'))
    if (!parent) throw new VfsError('ENOENT', path)
    if (parent.type !== 'dir') throw new VfsError('ENOTDIR', path)
    parent.children[name] = node
  }

  remove(path: string): void {
    const segments = splitPath(path)
    const name = segments.pop()
    if (name === undefined) throw new VfsError('EINVAL', path)
    const parent = this.stat('/' + segments.join('/'))
    if (!parent) throw new VfsError('ENOENT', path)
    if (parent.type !== 'dir') throw new VfsError('ENOTDIR', path)
    if (!Object.hasOwn(parent.children, name)) throw new VfsError('ENOENT', path)
    delete parent.children[name]
  }

  private setLeaf(path: string, leaf: VfsFile | VfsExec): void {
    const segments = splitPath(path)
    const name = segments.pop()
    if (name === undefined) throw new VfsError('EISDIR', path)
    assertSafeName(name, path)
    const parent = this.mkdirp('/' + segments.join('/'))
    if (Object.hasOwn(parent.children, name) && parent.children[name]?.type === 'dir') {
      throw new VfsError('EISDIR', path)
    }
    parent.children[name] = leaf
  }
}
