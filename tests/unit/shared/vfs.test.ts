import { createDefaultTree, Vfs, VfsError } from '@fuku/shared'
import { describe, expect, it } from 'vitest'
import packageJson from '../../../package.json' with { type: 'json' }

describe('Vfs', () => {
  it('has the standard unix directories', () => {
    const vfs = new Vfs(createDefaultTree())
    for (const dir of ['/bin', '/usr/bin', '/usr/local/bin', '/etc', '/home/guest']) {
      expect(vfs.isDir(dir), dir).toBe(true)
    }
  })

  it('lists sorted entries and reads files', () => {
    const vfs = new Vfs(createDefaultTree())
    const names = vfs.list('/home/guest').map(e => e.name)
    expect(names).toEqual([...names].sort())
    expect(vfs.readFile('/etc/hostname')).toBe('fuku\n')
    expect(vfs.readFile('/etc/os-release')).toContain(`VERSION="${packageJson.version}"`)
  })

  it('reports errors with unix-style codes', () => {
    const vfs = new Vfs(createDefaultTree())
    expect(() => vfs.readFile('/nope')).toThrowError(expect.objectContaining({ code: 'ENOENT' }))
    expect(() => vfs.readFile('/etc')).toThrowError(expect.objectContaining({ code: 'EISDIR' }))
    expect(() => vfs.list('/etc/hostname')).toThrowError(expect.objectContaining({ code: 'ENOTDIR' }))
  })

  it('creates files, executables and parent directories', () => {
    const vfs = new Vfs()
    vfs.writeFile('/a/b/c.txt', 'hi')
    vfs.addExec('/usr/bin/ls', 'ls')
    expect(vfs.readFile('/a/b/c.txt')).toBe('hi')
    expect(vfs.stat('/usr/bin/ls')).toEqual({ type: 'exec', command: 'ls' })
    expect(() => vfs.writeFile('/a/b', 'x')).toThrow(VfsError)
  })

  it('does not resolve inherited object properties as files', () => {
    const vfs = new Vfs(createDefaultTree())
    expect(vfs.stat('/constructor')).toBeUndefined()
    expect(vfs.stat('/etc/__proto__')).toBeUndefined()
    expect(() => vfs.writeFile('/__proto__', 'x')).toThrowError(expect.objectContaining({ code: 'EINVAL' }))
  })

  it('load() copies the tree so later writes do not alias the source', () => {
    const source = createDefaultTree()
    const vfs = new Vfs()
    vfs.load(source)
    vfs.writeFile('/tmp/x', '1')
    expect(new Vfs(source).exists('/tmp/x')).toBe(false)
  })
})
