import { describe, expect, it } from 'vitest'
import { ApiError } from '../../../app/src/api/client'
import { createTestTerminal } from '../../helpers/harness'

describe('filesystem commands', () => {
  it('pwd / cd / ls navigate the virtual filesystem', async () => {
    const t = await createTestTerminal()
    await t.run('pwd')
    expect(t.screen()).toContain('/home/guest')

    await t.run('cd /usr/local/bin')
    expect(t.session.getSnapshot().input?.prompt).toBe('guest@fuku:/usr/local/bin$ ')
    await t.run('cd ..')
    await t.run('pwd')
    expect(t.screen().at(-1)).toBe('/usr/local')
    await t.run('cd')
    expect(t.session.getSnapshot().input?.prompt).toBe('guest@fuku:~$ ')
    await t.run('cd -')
    await t.run('pwd')
    expect(t.screen().at(-1)).toBe('/usr/local')
  })

  it('cd reports bad targets', async () => {
    const t = await createTestTerminal()
    await t.run('cd /nope')
    await t.run('cd /etc/motd')
    expect(t.text()).toContain('cd: /nope: No such file or directory')
    expect(t.text()).toContain('cd: /etc/motd: Not a directory')
  })

  it('installs an executable for every command that declares a path', async () => {
    const t = await createTestTerminal()
    await t.run('ls /bin')
    expect(t.text()).toMatch(/cat.*date.*echo.*ls.*pwd/)
    await t.run('ls /usr/games')
    expect(t.text()).toContain('telehack')
    await t.run('which ls')
    await t.run('which cd')
    await t.run('which nothing')
    expect(t.text()).toContain('/bin/ls')
    expect(t.text()).toContain('cd: shell built-in command')
    expect(t.text()).toContain('nothing not found')
  })

  it('ls supports -a, -l and multiple paths', async () => {
    const t = await createTestTerminal()
    await t.run('ls')
    expect(t.screen().at(-1)).toBe('README.txt')
    await t.run('ls -a')
    expect(t.screen().at(-1)).toContain('.plan')
    await t.run('ls -l /home/guest')
    expect(t.text()).toMatch(/-rw-r--r-- 1 guest guest\s+\d+ README\.txt/)
    await t.run('ls /etc /nope')
    expect(t.text()).toContain('/etc:')
    expect(t.text()).toContain("ls: cannot access '/nope': No such file or directory")
    await t.run('ls -z')
    expect(t.text()).toContain("ls: invalid option -- 'z'")
  })

  it('cat prints files and reports errors', async () => {
    const t = await createTestTerminal()
    await t.run('cat /etc/hostname /nope /etc')
    expect(t.screen()).toContain('fuku')
    expect(t.text()).toContain('cat: /nope: No such file or directory')
    expect(t.text()).toContain('cat: /etc: Is a directory')
    await t.run('cat /bin/ls')
    expect(t.text()).toContain('#!fuku-exec ls')
  })

  it('stream commands consume pipes and files', async () => {
    const t = await createTestTerminal()
    await t.run('cat /etc/os-release | grep VERSION')
    expect(t.screen().at(-1)).toMatch(/^VERSION=/)
    await t.run('head -n 1 /etc/os-release')
    expect(t.screen().at(-1)).toMatch(/^NAME=/)
    await t.run('tail -n1 /etc/os-release')
    expect(t.screen().at(-1)).toContain('HOME_URL=')
    await t.run('cat /etc/os-release | sort')
    expect(t.screen().at(-4)).toContain('HOME_URL=')
    await t.run('wc -l /etc/os-release')
    expect(t.screen().at(-1)).toContain('4')
  })

  it('writes, copies, moves and removes files only inside the logged-in home', async () => {
    const t = await createTestTerminal()
    await t.run('touch /home/guest/no')
    expect(t.text()).toContain('Permission denied')
    await t.send('login')
    await t.send('alice')
    await t.send('StrongPass123!')
    await t.session.whenPrompt()
    await t.run('mkdir -p notes/archive')
    await t.run('echo one > notes/a')
    await t.run('echo two >> notes/a')
    expect(t.session.shell.vfs.readFile('/home/alice/notes/a')).toBe('one\ntwo\n')
    await t.run('echo piped | cat > notes/piped')
    expect(t.session.shell.vfs.readFile('/home/alice/notes/piped')).toBe('piped\n')
    await t.run('echo saved > notes/from-pipe | cat')
    expect(t.session.shell.vfs.readFile('/home/alice/notes/from-pipe')).toBe('saved\n')
    await t.run('echo final > notes/first > notes/last')
    expect(t.session.shell.vfs.readFile('/home/alice/notes/first')).toBe('')
    expect(t.session.shell.vfs.readFile('/home/alice/notes/last')).toBe('final\n')
    await t.run('cp notes/a notes/archive/copy')
    await t.run('mv notes/archive/copy notes/archive/moved')
    await t.run('rm notes/a')
    expect(t.session.shell.vfs.readFile('/home/alice/notes/archive/moved')).toBe('one\ntwo\n')
    await t.run('rm -r notes')
    expect(t.session.shell.vfs.exists('/home/alice/notes')).toBe(false)
    await t.run('echo nope > ../bob/file')
    await t.run('touch /tmp/nope')
    await t.send('sudo touch /tmp/sudo-nope')
    await t.send('StrongPass123!')
    await t.session.whenPrompt()
    await t.run('export HOME=/tmp')
    await t.run('touch ~/escape')
    expect(t.text()).toContain('Permission denied')
    expect(t.session.shell.vfs.exists('/tmp/nope')).toBe(false)
    expect(t.session.shell.vfs.exists('/tmp/sudo-nope')).toBe(false)
    expect(t.session.shell.vfs.exists('/tmp/escape')).toBe(false)
  })

  it('refuses attempts to copy an executable into a writable home', async () => {
    const t = await createTestTerminal()
    await t.send('login')
    await t.send('alice')
    await t.send('StrongPass123!')
    await t.session.whenPrompt()
    await t.run('cp /usr/local/bin/joshua ~/joshua')
    expect(t.session.shell.env['?']).toBe('1')
    expect(t.session.shell.vfs.exists('/home/alice/joshua')).toBe(false)
  })

  it('reports storage failures without leaving unsaved changes in memory', async () => {
    const t = await createTestTerminal({
      storage: {
        getItem: () => null,
        setItem: () => {
          throw new Error('storage is full')
        },
      },
    })
    await t.send('login')
    await t.send('alice')
    await t.send('StrongPass123!')
    await t.session.whenPrompt()
    await t.run('echo hello > ~/note')
    expect(t.text()).toContain('storage is full')
    expect(t.session.shell.vfs.exists('/home/alice/note')).toBe(false)
  })
})

describe('core commands', () => {
  it('help lists commands, and help <cmd> describes one', async () => {
    const t = await createTestTerminal()
    await t.run('help')
    expect(t.text()).toMatch(/ls\s+List directory contents/)
    await t.run('help ls')
    expect(t.text()).toContain('usage: ls [-la] [path...]')
    expect(t.text()).toContain('path:  /bin/ls')
    await t.run('help nope')
    expect(t.text()).toContain('help: no such command: nope')
    await t.run('man ls')
    expect(t.text()).toContain('ls - List directory contents')
    await t.run('ls --help')
    expect(t.text()).toContain('usage: ls [-la] [path...]')
  })

  it('echo -n, whoami, uname, history', async () => {
    const t = await createTestTerminal()
    await t.run('whoami')
    await t.run('uname -a')
    await t.run('history')
    expect(t.text()).toContain('guest')
    expect(t.text()).toMatch(/FUKU\/OS fuku \S+ #1/)
    expect(t.text()).toMatch(/1\s+whoami/)
  })
})

describe('display commands', () => {
  it('theme, font and crt update the settings store', async () => {
    const t = await createTestTerminal()
    await t.run('theme amber')
    await t.run('font plex')
    await t.run('crt off')
    expect(t.display.get()).toEqual({ theme: 'amber', font: 'plex', crt: false })
    await t.run('theme magenta')
    expect(t.text()).toContain("unknown theme 'magenta'")
  })
})

describe('api-backed commands', () => {
  it('motd prints what the API returns', async () => {
    const t = await createTestTerminal({ api: { motd: async () => ({ motd: 'hello from api' }) } })
    await t.run('motd')
    expect(t.screen()).toContain('hello from api')
  })

  it('reports an unreachable API instead of crashing', async () => {
    const down = () => Promise.reject(new ApiError(0, 'cannot reach the fuku API'))
    const t = await createTestTerminal({ api: { motd: down, health: down } })
    await t.run('motd')
    await t.run('status')
    expect(t.text()).toContain('motd: cannot reach the fuku API (offline?)')
    expect(t.text()).toContain('status: cannot reach the fuku API (offline?)')
  })

  it('telnet lists hosts and reports bridge errors', async () => {
    const doc = 'docs/deferred/telnet-bridge.md'
    const t = await createTestTerminal({
      api: {
        telnetHosts: async () => ({
          hosts: [
            {
              id: 'batmud',
              name: 'BatMUD',
              host: 'batmud.bat.org',
              port: 23,
              kind: 'mud',
              description: 'A MUD',
            },
          ],
        }),
        telnetConnect: async () => {
          throw new ApiError(501, 'not implemented', {
            error: 'not_implemented',
            message: 'nope',
            doc,
          })
        },
      },
    })
    await t.run('telnet')
    expect(t.text()).toContain('batmud.bat.org:23')
    await t.run('telehack')
    expect(t.text()).toContain('Trying telehack.com:23...')
    expect(t.text()).toContain('telnet: not implemented')
    await t.run('telnet batmud 99999')
    expect(t.text()).toContain('telnet: invalid port: 99999')
  })
})

describe('stub programs', () => {
  it('basic handles PRINT and rejects everything else', async () => {
    const t = await createTestTerminal()
    await t.send('basic')
    for (const line of ['PRINT "HELLO"', 'GOTO 10', 'BYE']) await t.send(line)
    await t.session.whenPrompt()
    expect(t.screen()).toContain('HELLO')
    expect(t.text()).toContain('?SYNTAX ERROR')
  })
})
