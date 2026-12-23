import { afterEach, describe, expect, it, vi } from 'vitest'
import { createTestTerminal, memoryStorage } from '../../helpers/harness'
import { skipSceneDelays } from '../../helpers/scenes'

afterEach(() => vi.restoreAllMocks())

const goodPassword = 'StrongPass123!'

async function login(t: Awaited<ReturnType<typeof createTestTerminal>>, user = 'alice') {
  await t.send('logout')
  await t.send(user)
  await t.send(goodPassword)
  await t.session.whenPrompt()
}

async function waitForInput(t: Awaited<ReturnType<typeof createTestTerminal>>, prompt: string): Promise<void> {
  for (let attempt = 0; attempt < 1000; attempt++) {
    if (t.session.getSnapshot().input?.prompt === prompt) return
    await new Promise(resolve => setTimeout(resolve, 10))
  }
  throw new Error(`Timed out waiting for prompt: ${prompt}`)
}

describe('simulated accounts', () => {
  it('prompts on logout, masks input, validates the password and updates identity', async () => {
    const t = await createTestTerminal()
    await t.send('logout')
    expect(t.session.getSnapshot().input?.prompt).toBe('login: ')
    await t.send('alice')
    expect(t.session.getSnapshot().input).toMatchObject({
      prompt: 'Password: ',
      secret: true,
      mask: true,
    })
    t.session.setInput('short')
    t.session.submit()
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(t.text()).not.toContain('short')
    expect(t.text()).toContain('Access denied.')
    expect(t.session.getSnapshot().input?.prompt).toBe('login: ')
    await t.send('alice')
    await t.send(goodPassword)
    await t.session.whenPrompt()
    expect(t.text()).not.toContain(goodPassword)
    expect(t.session.getSnapshot().input?.prompt).toBe('alice@fuku:~$ ')
    await t.run('whoami')
    await t.run('echo $USER')
    expect(t.screen().slice(-3)).toContain('alice')
  })

  it('switches to a newly created per-user home after successful login', async () => {
    const t = await createTestTerminal()
    await login(t, 'alice')
    expect(t.session.shell.env.HOME).toBe('/home/alice')
    expect(t.session.shell.cwd).toBe('/home/alice')
    expect(t.session.shell.vfs.isDir('/home/alice')).toBe(true)
    await t.run('pwd')
    expect(t.screen().at(-1)).toBe('/home/alice')
    await t.run('cd ~')
    expect(t.session.shell.cwd).toBe('/home/alice')
  })

  it('rejects usernames that cannot be used as a safe home directory name', async () => {
    const t = await createTestTerminal()
    await t.send('login')
    await t.send('../root')
    expect(t.session.getSnapshot().input?.prompt).toBe('login: ')
    expect(t.session.shell.user).toBe('guest')
    expect(t.session.shell.env.HOME).toBe('/home/guest')
  })

  it.each([
    '123456789aA!',
    'UPPERCASE1234!',
    'lowercase1234!',
    'NoNumbersHere!',
    'NoSpecial12345',
    'Aa1!\u{1F600}\u{1F600}\u{1F600}\u{1F600}',
    'Abcdefgh123\u00e9\u00e9',
  ])('rejects insufficient passwords: %s', async bad => {
    const t = await createTestTerminal()
    await t.send('login')
    await t.send('alice')
    await t.send(bad)
    expect(t.session.getSnapshot().input?.prompt).toBe('login: ')
  })

  it('enforces guest and root requirements for both names and executable paths', async () => {
    const t = await createTestTerminal({
      commands: [
        {
          name: 'private-test',
          summary: 'test',
          requiresLogin: true,
          install: '/bin',
          run: () => 0,
        },
        { name: 'root-test', summary: 'test', become: true, install: '/bin', run: () => 0 },
      ],
    })
    await t.run('su')
    await t.run('sudo whoami')
    await t.run('/sbin/reboot')
    await t.run('/bin/private-test')
    await t.run('/bin/root-test')
    expect(t.text()).toContain('su: login required')
    expect(t.text()).toContain('sudo: login required')
    expect(t.text()).toContain('/sbin/reboot: login required')
    expect(t.text()).toContain('/bin/private-test: login required')
    expect(t.text()).toContain('/bin/root-test: root privileges required')
    await login(t)
    await t.run('private-test')
    await t.run('reboot')
    expect(t.text()).toContain('reboot: root privileges required')
    await t.send('su')
    await t.send(goodPassword)
    await t.session.whenPrompt()
    await t.run('/bin/root-test')
    expect(t.session.shell.env['?']).toBe('0')
  })

  it('supports su, exit, su -c, and sudo without leaving root privileges behind', async () => {
    const t = await createTestTerminal()
    await login(t)
    await t.send('su -')
    await t.send(goodPassword)
    await t.session.whenPrompt()
    expect(t.session.getSnapshot().input?.prompt).toBe('root@fuku:~# ')
    await t.run('pwd')
    expect(t.screen().at(-1)).toBe('/root')
    await t.run('exit')
    expect(t.session.getSnapshot().input?.prompt).toBe('alice@fuku:~$ ')
    await t.send('su -c "whoami" root')
    await t.send(goodPassword)
    await t.session.whenPrompt()
    expect(t.screen().at(-1)).toBe('root')
    await t.send("su -c 'echo $USER'")
    await t.send(goodPassword)
    await t.session.whenPrompt()
    expect(t.screen().at(-1)).toBe('root')
    await t.send('sudo -u root -- whoami')
    await t.send(goodPassword)
    await t.session.whenPrompt()
    expect(t.screen().at(-1)).toBe('root')
    expect(t.session.shell.user).toBe('alice')
    await t.run('sudo -u nobody whoami')
    expect(t.text()).toContain('sudo: unknown user: nobody')
    await t.run('su nobody')
    expect(t.text()).toContain('su: unknown user: nobody')
  })

  it('reboots only the terminal and stays logged in without replacing its filesystem', async () => {
    const t = await createTestTerminal()
    t.session.shell.vfs.writeFile('/tmp/kept', 'still here')
    await login(t)
    await t.send('sudo reboot')
    await t.send(goodPassword)
    t.session.skipBoot()
    await t.session.whenPrompt()
    expect(t.text()).toContain('FUKU.IO BIOS')
    expect(t.text()).toContain('login: alice (automatic)')
    expect(t.session.getSnapshot().input?.prompt).toBe('alice@fuku:~$ ')
    expect(t.session.shell.vfs.readFile('/tmp/kept')).toBe('still here')
    expect(t.session.shell.isRoot).toBe(false)
  })

  it('rejects root at the login prompt and allows another user to retry', async () => {
    const t = await createTestTerminal()
    await t.send('logout')
    await t.send('root')
    expect(t.text()).toContain('Access denied.')
    expect(t.session.getSnapshot().input?.prompt).toBe('login: ')
    expect(t.session.shell.user).toBe('guest')
    expect(t.session.shell.isRoot).toBe(false)

    await t.send('alice')
    await t.send(goodPassword)
    await t.session.whenPrompt()
    expect(t.session.shell.user).toBe('alice')
  })

  it('loads and persists separate home directories and profiles per user', async () => {
    const storage = memoryStorage()
    const t = await createTestTerminal({ storage })
    await login(t, 'user1')
    await t.run("echo 'export PROFILE_USER=one' > ~/.profile")
    await t.run('echo private-one > ~/note')

    await login(t, 'user2')
    expect(t.session.shell.vfs.readFile('/home/user2/.profile')).toBe('# nothing to see here yet\n')
    await t.run("echo 'export PROFILE_USER=two' > ~/.profile")
    await t.run('echo private-two > ~/note')

    await login(t, 'user1')
    expect(t.session.shell.env.PROFILE_USER).toBe('one')
    await t.run('cat ~/.profile')
    expect(t.screen().at(-1)).toBe('export PROFILE_USER=one')
    await t.run('cat ~/note')
    expect(t.screen().at(-1)).toBe('private-one')

    const reloaded = await createTestTerminal({ storage })
    await login(reloaded, 'user2')
    expect(reloaded.session.shell.env.PROFILE_USER).toBe('two')
    await reloaded.run('cat ~/note')
    expect(reloaded.screen().at(-1)).toBe('private-two')
    expect(storage.getItem('fuku.home.guest')).toBeNull()
  })

  it('starts new sessions as the last logged-in user until logout', async () => {
    const storage = memoryStorage()
    const first = await createTestTerminal({ storage })
    expect(first.session.shell.user).toBe('guest')
    await login(first, 'user1')
    await first.run("echo 'export PROFILE_USER=one' > ~/.profile")

    const second = await createTestTerminal({ storage })
    expect(second.session.getSnapshot().input?.prompt).toBe('user1@fuku:~$ ')
    expect(second.session.shell.env.PROFILE_USER).toBe('one')
    await second.send('su')
    await second.send(goodPassword)
    await second.session.whenPrompt()
    expect(second.session.shell.isRoot).toBe(true)

    const third = await createTestTerminal({ storage })
    expect(third.session.getSnapshot().input?.prompt).toBe('user1@fuku:~$ ')
    await third.send('login')
    await third.send('user2')
    await third.send(goodPassword)
    await third.session.whenPrompt()

    const fourth = await createTestTerminal({ storage })
    expect(fourth.session.shell.user).toBe('user2')
    await fourth.send('logout')

    const fifth = await createTestTerminal({ storage })
    expect(fifth.session.getSnapshot().input?.prompt).toBe('guest@fuku:~$ ')
  })

  it.each(['root', '../root'])('starts as guest when the saved user is invalid: %s', async user => {
    const storage = memoryStorage()
    storage.setItem('fuku.user', user)
    const t = await createTestTerminal({ storage })
    expect(t.session.getSnapshot().input?.prompt).toBe('guest@fuku:~$ ')
  })

  it('starts as guest when the saved user has a corrupted home, keeping the data', async () => {
    const storage = memoryStorage()
    storage.setItem('fuku.user', 'alice')
    storage.setItem('fuku.home.alice', '{"type":"file"}')
    const t = await createTestTerminal({ storage })
    expect(t.text()).toContain('login: alice: invalid saved home directory')
    expect(t.session.shell.user).toBe('guest')
    expect(storage.getItem('fuku.home.alice')).toBe('{"type":"file"}')
  })

  it('still logs in when the default user cannot be saved', async () => {
    const storage = memoryStorage()
    storage.setItem = () => {
      throw new Error('quota exceeded')
    }
    const t = await createTestTerminal({ storage })
    await login(t, 'alice')
    expect(t.session.shell.user).toBe('alice')
  })

  it('exposes ownership and rejects joshua execution by other users', async () => {
    const t = await createTestTerminal()
    await t.run('ls -l /usr/local/bin/joshua')
    expect(t.text()).toMatch(/-rwxr--r-- 1 joshua\s+joshua/)
    await t.run('joshua')
    expect(t.session.shell.env['?']).toBe('126')
    expect(t.text()).toContain('joshua: Permission denied')
    await login(t, 'alice')
    await t.run('/usr/local/bin/joshua')
    expect(t.session.shell.env['?']).toBe('126')
    expect(t.text()).toContain('/usr/local/bin/joshua: Permission denied')
  })

  it('reports invalid saved homes instead of replacing their data', async () => {
    const storage = memoryStorage()
    const corrupted = '{"type":"dir","children":{"injected":{"type":"exec","command":"joshua"}}}'
    storage.setItem('fuku.home.alice', corrupted)
    const t = await createTestTerminal({ storage })
    await t.send('login')
    await t.send('alice')
    await t.send(goodPassword)
    await t.session.whenPrompt()
    expect(t.text()).toContain('invalid saved home directory')
    expect(t.session.shell.user).toBe('guest')
    expect(storage.getItem('fuku.home.alice')).toBe(corrupted)
  })

  it('runs the predefined joshua profile and logs out after the program succeeds', async () => {
    skipSceneDelays()
    const t = await createTestTerminal()
    await t.send('login')
    await t.send('joshua')
    await t.send(goodPassword)
    await waitForInput(t, '> ')
    expect(t.session.getSnapshot().input?.prompt).toBe('> ')
    expect(t.session.shell.vfs.readFile('/home/joshua/.profile')).toBe('/usr/local/bin/joshua && logout\n')
    await t.send('hello')
    await waitForInput(t, '> ')
    await t.send('good')
    await waitForInput(t, '> ')
    await t.send('I changed it')
    await waitForInput(t, '> ')
    await t.send('no')
    await waitForInput(t, 'login: ')
    expect(t.session.getSnapshot().input?.prompt).toBe('login: ')
    expect(t.session.shell.user).toBe('guest')
  }, 15_000)
})
