import { Vfs } from '@fuku/shared'
import type { ApiClient } from '../../app/src/api/client'
import { createRegistry } from '../../app/src/commands'
import { DisplayStore } from '../../app/src/settings/display'
import type { HomeStorage } from '../../app/src/terminal/homes'
import { TerminalSession } from '../../app/src/terminal/session'
import type { Command } from '../../app/src/terminal/types'

export function fakeApi(overrides: Partial<ApiClient> = {}): ApiClient {
  const unreachable = () => Promise.reject(new Error('unexpected API call'))
  return {
    health: unreachable,
    motd: unreachable,
    fsTree: unreachable,
    telnetHosts: unreachable,
    telnetConnect: unreachable,
    ...overrides,
  }
}

/** A headless terminal: real shell, registry and VFS; fake API; no boot animation. */
export function memoryStorage(): HomeStorage {
  const entries = new Map<string, string>()
  return {
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => void entries.set(key, value),
    removeItem: key => void entries.delete(key),
  }
}

export async function createTestTerminal(
  options: { api?: Partial<ApiClient>; commands?: Command[]; storage?: HomeStorage } = {},
) {
  const display = new DisplayStore()
  const session = new TerminalSession({
    registry: createRegistry(options.commands),
    api: fakeApi(options.api),
    display,
    vfs: new Vfs(),
    storage: options.storage ?? memoryStorage(),
  })
  void session.start({ boot: false })
  await session.whenPrompt()

  return {
    session,
    display,
    /**
     * Type a line and press Enter without waiting for the shell. Use this to talk to an
     * interactive program; it yields so the program can reach its next readLine.
     */
    send: async (line: string) => {
      session.setInput(line)
      session.submit()
      await new Promise(resolve => setTimeout(resolve, 0))
    },
    /** Type a line, press Enter, wait for the prompt to return. */
    run: (line: string) => session.exec(line),
    /** All text currently on screen, one string per line. */
    screen: () => session.getSnapshot().lines.map(l => l.text),
    text: () =>
      session
        .getSnapshot()
        .lines.map(l => l.text)
        .join('\n'),
  }
}
