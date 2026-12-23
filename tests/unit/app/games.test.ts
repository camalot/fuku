import { afterEach, describe, expect, it, vi } from 'vitest'
import * as scenes from '../../../app/src/commands/scenes'
import type { TerminalKeyEvent } from '../../../app/src/terminal/types'
import { createTestTerminal } from '../../helpers/harness'

afterEach(() => vi.restoreAllMocks())

describe('games', () => {
  it('advances neo with hotkeys and cancels its timed pause', async () => {
    let reachPause = () => {}
    const pauseReached = new Promise<void>(resolve => {
      reachPause = resolve
    })
    const runScene = scenes.runScene
    vi.spyOn(scenes, 'runScene').mockImplementation((io, steps) =>
      runScene(
        {
          ...io,
          sleep: ms => {
            if (ms === 18) return Promise.resolve()
            if (ms === 5000) reachPause()
            return io.sleep(ms)
          },
        },
        steps,
      ),
    )
    const t = await createTestTerminal()
    await t.send('neo')

    const waitForRead = () => vi.waitFor(() => expect(t.session.getSnapshot().input?.prompt).toBe('> '))
    const key = (key: string, ctrlKey = false): TerminalKeyEvent => ({
      key,
      ctrlKey,
      altKey: false,
      shiftKey: false,
      metaKey: false,
    })

    await waitForRead()
    expect(t.session.keyDown(key('Escape'))).toBe(false)
    expect(t.session.keyDown(key('x', true))).toBe(true)
    for (let i = 0; i < 3; i++) {
      await waitForRead()
      expect(t.session.keyDown(key('Escape'))).toBe(true)
    }

    await pauseReached
    t.session.interrupt()
    await t.session.whenPrompt()
    expect(t.session.shell.env['?']).toBe('130')
  })
})
