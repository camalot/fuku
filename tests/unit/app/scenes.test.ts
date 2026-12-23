import { Vfs } from '@fuku/shared'
import { describe, expect, it } from 'vitest'
import { runScene, waitFor, type WaitResponse } from '../../../app/src/commands/scenes'
import { DisplayStore } from '../../../app/src/settings/display'
import { CommandRegistry } from '../../../app/src/terminal/registry'
import { TerminalSession } from '../../../app/src/terminal/session'
import type { Command, TerminalKeyEvent } from '../../../app/src/terminal/types'

async function createSceneTerminal({ commands }: { commands: Command[] }) {
  const unavailable = () => Promise.reject(new Error('unexpected API call'))
  const session = new TerminalSession({
    registry: new CommandRegistry().register(...commands),
    api: {
      health: unavailable,
      motd: unavailable,
      fsTree: unavailable,
      telnetHosts: unavailable,
      telnetConnect: unavailable,
    },
    display: new DisplayStore(),
    vfs: new Vfs(),
  })
  void session.start({ boot: false })
  await session.whenPrompt()
  return {
    session,
    send: async (line: string) => {
      session.setInput(line)
      session.submit()
      await new Promise(resolve => setTimeout(resolve, 0))
    },
    text: () =>
      session
        .getSnapshot()
        .lines.map(line => line.text)
        .join('\n'),
  }
}

function key(key: string, modifiers: Partial<TerminalKeyEvent> = {}): TerminalKeyEvent {
  return { key, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...modifiers }
}

describe('scene hotkeys', () => {
  it.each([
    ['CTRL+C', key('c', { ctrlKey: true })],
    ['CTRL+ALT+X', key('x', { ctrlKey: true, altKey: true })],
    ['CTRL+X', key('x', { ctrlKey: true })],
    ['ESC', key('Escape')],
    ['X', key('x')],
    ['F1', key('F1')],
    ['SHIFT++', key('+', { shiftKey: true })],
    ['SPACE', key(' ')],
    ['CTRL', key('Control', { ctrlKey: true })],
  ])('returns and consumes %s immediately', async (hotkey, event) => {
    let response: string | WaitResponse | undefined
    const t = await createSceneTerminal({
      commands: [
        {
          name: 'hotkey-test',
          summary: 'waits for a hotkey',
          async run({ io }) {
            response = await waitFor(io, '> ', /^yes$/, undefined, undefined, hotkey)
          },
        },
      ],
    })
    await t.send('hotkey-test')
    t.session.setInput('partial')
    expect(t.session.keyDown(event)).toBe(true)
    await t.session.whenPrompt()
    expect(response).toEqual({ type: 'hotkey', response: hotkey })
    expect(t.text()).toContain('> partial')
    expect(t.session.keyDown(event)).toBe(false)
  })

  it('passes unmatched keys through, retries invalid lines, and returns matching text', async () => {
    let response: string | WaitResponse | undefined
    const t = await createSceneTerminal({
      commands: [
        {
          name: 'hotkey-test',
          summary: 'waits for a hotkey or line',
          async run({ io }) {
            response = await waitFor(io, '> ', /^yes$/i, 'try again', 'info', ['CTRL+X', 'F1'])
          },
        },
      ],
    })
    await t.send('hotkey-test')
    expect(t.session.keyDown(key('x'))).toBe(false)
    expect(t.session.keyDown(key('x', { ctrlKey: true, shiftKey: true }))).toBe(false)
    await t.send('no')
    expect(t.text()).toContain('try again')
    expect(t.session.keyDown(key('F1'))).toBe(true)
    await t.session.whenPrompt()
    expect(response).toEqual({ type: 'hotkey', response: 'F1' })

    await t.send('hotkey-test')
    await t.send('  YES  ')
    await t.session.whenPrompt()
    expect(response).toBe('YES')
  })

  it('leaves Ctrl+C available for interruption when it is not registered', async () => {
    const t = await createSceneTerminal({
      commands: [
        {
          name: 'hotkey-test',
          summary: 'waits for a hotkey',
          async run({ io }) {
            await waitFor(io, '> ', /^yes$/, undefined, undefined, 'F1')
          },
        },
      ],
    })
    await t.send('hotkey-test')
    expect(t.session.keyDown(key('c', { ctrlKey: true }))).toBe(false)
    t.session.interrupt()
    await t.session.whenPrompt()
    expect(t.session.shell.env['?']).toBe('130')
    expect(t.session.keyDown(key('F1'))).toBe(false)
  })

  it('advances a scene when a wait step matches a hotkey', async () => {
    const t = await createSceneTerminal({
      commands: [
        {
          name: 'scene-test',
          summary: 'runs a scene',
          async run({ io }) {
            await runScene(io, [
              { type: 'wait', prompt: '> ', pattern: /^yes$/, hotkey: 'CTRL+X' },
              { type: 'print', text: 'continued' },
            ])
          },
        },
      ],
    })
    await t.send('scene-test')
    expect(t.session.keyDown(key('x', { ctrlKey: true }))).toBe(true)
    await t.session.whenPrompt()
    expect(t.text()).toContain('continued')
  })
})
