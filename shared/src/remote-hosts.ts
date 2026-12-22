/**
 * Remote telnet-style hosts the terminal can wrap.
 *
 * This list doubles as the allowlist for the API's telnet bridge, so it must stay
 * explicit: the bridge must never connect to arbitrary user-supplied hosts.
 * See docs/deferred/telnet-bridge.md.
 */
export type RemoteHostKind = 'telnet' | 'bbs' | 'mud'

export interface RemoteHost {
  /** Short id, also used as the wrapper command name (e.g. `telehack`). */
  id: string
  name: string
  host: string
  port: number
  kind: RemoteHostKind
  /** Character encoding used by the remote terminal. Defaults to UTF-8. */
  encoding?: 'utf-8' | 'cp437'
  description: string
}

export const REMOTE_HOSTS: readonly RemoteHost[] = [
  {
    id: 'telehack',
    name: 'Telehack',
    host: 'telehack.com',
    port: 23,
    kind: 'telnet',
    description: 'A simulation of the early networked internet, with a retro command line',
  },
  {
    id: 'mystic-anet',
    name: 'Mystic ANet',
    host: 'mystic-anet.online',
    // TODO: port 23 is a placeholder - confirm the real telnet port.
    port: 23,
    kind: 'bbs',
    encoding: 'cp437',
    description: 'A Mystic BBS',
  },
  {
    id: 'batmud',
    name: 'BatMUD',
    host: 'batmud.bat.org',
    port: 23,
    kind: 'mud',
    description: 'A long-running text-based multiplayer fantasy game (MUD)',
  },
]

/** Find a host by id or hostname (case-insensitive). */
export function findRemoteHost(query: string): RemoteHost | undefined {
  const q = query.toLowerCase()
  return REMOTE_HOSTS.find(h => h.id === q || h.host === q)
}

export function isAllowedRemote(host: string, port: number): boolean {
  const h = host.toLowerCase()
  return REMOTE_HOSTS.some(r => r.host === h && r.port === port)
}
