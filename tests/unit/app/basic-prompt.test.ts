import { afterEach, describe, expect, it, vi } from 'vitest'
import { createTestTerminal } from '../../helpers/harness'

type Terminal = Awaited<ReturnType<typeof createTestTerminal>>

const waitForPrompt = (t: Terminal, prompt: string) =>
  vi.waitFor(() => expect(t.session.getSnapshot().input?.prompt).toBe(prompt))

/** Open BASIC and enter each line once the previous one has finished. */
async function type(t: Terminal, ...lines: string[]): Promise<void> {
  for (const line of lines) {
    await vi.waitFor(() => expect(t.session.getSnapshot().input).not.toBeNull())
    await t.send(line)
  }
}

describe('basic prompt', () => {
  afterEach(() => vi.restoreAllMocks())

  it('keeps variables between lines and reports errors', async () => {
    const t = await createTestTerminal()
    await type(t, 'basic', 'x = 6', 'PRINT x * 7', 'PRONT', 'BYE')
    await t.session.whenPrompt()
    expect(t.screen()).toContain(' 42 ')
    expect(t.screen()).toContain('Syntax error')
  })

  it('edits a numbered program', async () => {
    const t = await createTestTerminal()
    await type(t, 'basic', '20 PRINT "two"', '10 PRINT "zero"', '30 PRINT "x"', '10 PRINT "one"', '30', 'CLS', 'LIST')
    expect(t.text()).toContain('10 PRINT "one"\n20 PRINT "two"\nOk')
    await type(t, 'RUN 20')
    expect(t.text()).toMatch(/RUN 20\ntwo\nOk/)
  })

  it('edits a program without line numbers', async () => {
    const t = await createTestTerminal()
    await type(t, 'basic', 'EDIT', 'GOTO Finish', 'PRINT "skipped"', 'Finish: PRINT "end"', '.')
    await type(t, 'INSERT 1', 'PRINT "start"', '.', 'DELETE 3', 'EDIT 1', 'PRINT "begin"', 'CLS', 'LIST', 'RUN')
    expect(t.text()).toContain('1| PRINT "begin"\n2| GOTO Finish\n3| Finish: PRINT "end"\nOk\nRUN\nbegin\nend\nOk')
  })

  it('stops an endless loop with Ctrl+C and keeps the program', async () => {
    const t = await createTestTerminal()
    await type(t, 'basic', '10 n = n + 1', '20 GOTO 10')
    await t.send('RUN')
    await new Promise(resolve => setTimeout(resolve, 40))
    expect(t.session.getSnapshot().input).toBeNull()
    t.session.interrupt()
    await vi.waitFor(() => expect(t.text()).toMatch(/Break in line [12]0\nOk$/))
    await type(t, 'PRINT n > 0', 'LIST')
    expect(t.text()).toMatch(/\n-1 \nOk\nLIST\n10 n = n \+ 1\n20 GOTO 10\nOk/)
    t.session.interrupt()
    await vi.waitFor(() => expect(t.text()).toContain('Type BYE to leave'))
    await type(t, 'BYE')
    await t.session.whenPrompt()
    expect(t.session.shell.env['?']).toBe('0')
  })

  it('saves to the home directory, reloads, and runs a file from the shell', async () => {
    const t = await createTestTerminal()
    await type(t, 'basic', '10 PRINT "saved"', 'SAVE "prog"')
    expect(t.text()).toContain('log in to save')
    await type(t, 'BYE')
    await t.session.whenPrompt()
    t.session.shell.login('ryan')
    await type(t, 'basic', '10 PRINT "saved"', 'SAVE "prog"', 'NEW', 'LOAD "prog"', 'LIST', 'FILES', 'BYE')
    await t.session.whenPrompt()
    expect(t.screen()).toContain('  prog.bas')
    await t.run('clear')
    await t.run('basic prog.bas')
    expect(t.screen()).toContain('saved')
    await t.run('basic missing')
    expect(t.text()).toContain('basic: missing: File not found')
    expect(t.session.shell.env['?']).toBe('1')
  })

  it('ships a working guessing game', async () => {
    const t = await createTestTerminal()
    vi.spyOn(Math, 'random').mockReturnValue(0)
    vi.spyOn(Date.prototype, 'getHours').mockReturnValue(1)
    await t.send('basic guess')
    let [low, high] = [1, 100]
    while (!t.text().includes('You got it')) {
      const middle = Math.floor((low + high) / 2)
      await waitForPrompt(t, 'Your guess? ')
      await t.send(String(middle))
      if (t.screen().at(-1) === 'Too low.') low = middle + 1
      else high = middle - 1
      if (low > high + 1) throw new Error('no answer')
    }
    await waitForPrompt(t, 'Play again (y/n)? ')
    await t.send('n')
    await t.session.whenPrompt()
    expect(t.screen()).toContain('Bye!')
  })
})
