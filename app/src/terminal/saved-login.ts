import { SITE } from '@fuku/shared'
import type { HomeStorage } from './homes'

const STORAGE_KEY = 'fuku.user'

/** Remembers which user new sessions start as. Only the username is stored. */
export class SavedLogin {
  constructor(private readonly storage?: HomeStorage) {}

  get(): string {
    try {
      const user = this.storage?.getItem(STORAGE_KEY)
      return user && user !== 'root' ? user : SITE.defaultUser
    } catch {
      return SITE.defaultUser
    }
  }

  set(user: string): void {
    try {
      if (user === SITE.defaultUser) this.storage?.removeItem(STORAGE_KEY)
      else this.storage?.setItem(STORAGE_KEY, user)
    } catch {
      // Storage can be full or blocked; the login still applies to this session.
    }
  }
}
