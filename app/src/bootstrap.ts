import { Vfs } from '@fuku/shared'
import { createApiClient } from './api/client'
import { createRegistry } from './commands'
import { DisplayStore } from './settings/display'
import { TerminalSession } from './terminal/session'

/**
 * Composition root: the one place where the real API client, command registry,
 * settings store and terminal session are wired together.
 * These are module-level singletons so React StrictMode cannot create two terminals.
 */
export const displayStore = new DisplayStore(typeof localStorage === 'undefined' ? undefined : localStorage)

export const session = new TerminalSession({
  registry: createRegistry(),
  api: createApiClient(),
  display: displayStore,
  vfs: new Vfs(),
  storage: typeof localStorage === 'undefined' ? undefined : localStorage,
})
