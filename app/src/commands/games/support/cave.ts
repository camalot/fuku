/**
 * Hunt the Wumpus rules (after Gregory Yob, 1973), without any terminal I/O.
 * The cave is a dodecahedron: 20 rooms, each with three tunnels.
 */
const TUNNELS: Readonly<Record<number, readonly [number, number, number]>> = {
  1: [2, 5, 8],
  2: [1, 3, 10],
  3: [2, 4, 12],
  4: [3, 5, 14],
  5: [1, 4, 6],
  6: [5, 7, 15],
  7: [6, 8, 17],
  8: [1, 7, 9],
  9: [8, 10, 18],
  10: [2, 9, 11],
  11: [10, 12, 19],
  12: [3, 11, 13],
  13: [12, 14, 20],
  14: [4, 13, 15],
  15: [6, 14, 16],
  16: [15, 17, 20],
  17: [7, 16, 18],
  18: [9, 17, 19],
  19: [11, 18, 20],
  20: [13, 16, 19],
}

export const ROOMS = 20
export const MAX_ARROW_PATH = 5

export type CaveEvent = 'bats' | 'bumped' | 'eaten' | 'pit' | 'missed' | 'hit' | 'shot-self' | 'no-arrows'

export interface CaveSetup {
  player: number
  wumpus: number
  pits: readonly number[]
  bats: readonly number[]
}

export class Cave {
  player: number
  wumpus: number
  readonly pits: readonly number[]
  readonly bats: readonly number[]
  arrows = 5
  over = false
  readonly visited = new Set<number>()

  constructor(
    setup?: CaveSetup,
    private readonly random: () => number = Math.random,
  ) {
    const { player, wumpus, pits, bats } = setup ?? this.shuffledSetup()
    this.player = player
    this.wumpus = wumpus
    this.pits = pits
    this.bats = bats
    this.visited.add(player)
  }

  tunnels(room = this.player): readonly [number, number, number] {
    return TUNNELS[room]!
  }

  /** What the player can sense from the adjacent rooms. */
  senses(): { wumpus: boolean; pit: boolean; bats: boolean } {
    const near = this.tunnels()
    return {
      wumpus: near.includes(this.wumpus),
      pit: near.some(room => this.pits.includes(room)),
      bats: near.some(room => this.bats.includes(room)),
    }
  }

  /** Walk to an adjacent room and report what happened there, in order. */
  move(room: number): CaveEvent[] {
    if (!this.tunnels().includes(room)) throw new Error(`no tunnel to room ${room}`)
    return this.enter(room)
  }

  /** Shoot a crooked arrow through up to five rooms. A path without a tunnel ricochets at random. */
  shoot(path: readonly number[]): CaveEvent[] {
    this.arrows--
    let at = this.player
    for (const next of path) {
      const tunnels = this.tunnels(at)
      at = tunnels.includes(next) ? next : tunnels[this.roll(3)]!
      if (at === this.wumpus) {
        this.over = true
        return ['hit']
      }
      if (at === this.player) {
        this.over = true
        return ['shot-self']
      }
    }
    const events: CaveEvent[] = ['missed']
    this.wakeWumpus()
    if (this.wumpus === this.player) events.push('eaten')
    else if (this.arrows === 0) events.push('no-arrows')
    this.over = events.length > 1
    return events
  }

  private enter(room: number): CaveEvent[] {
    this.player = room
    this.visited.add(room)
    const events: CaveEvent[] = []
    if (room === this.wumpus) {
      this.wakeWumpus()
      if (this.wumpus === room) {
        this.over = true
        return ['eaten']
      }
      events.push('bumped')
    }
    if (this.pits.includes(room)) {
      this.over = true
      return [...events, 'pit']
    }
    if (this.bats.includes(room)) {
      const elsewhere = (room + this.roll(ROOMS - 1)) % ROOMS
      return [...events, 'bats', ...this.enter(elsewhere + 1)]
    }
    return events
  }

  /** Three times in four the wumpus moves next door; otherwise it stays put. */
  private wakeWumpus(): void {
    const choice = this.roll(4)
    if (choice < 3) this.wumpus = this.tunnels(this.wumpus)[choice]!
  }

  private roll(sides: number): number {
    return Math.floor(this.random() * sides)
  }

  private shuffledSetup(): CaveSetup {
    const rooms = Array.from({ length: ROOMS }, (_, i) => i + 1)
    for (let i = rooms.length - 1; i > 0; i--) {
      const j = this.roll(i + 1)
      ;[rooms[i], rooms[j]] = [rooms[j]!, rooms[i]!]
    }
    return { player: rooms[0]!, wumpus: rooms[1]!, pits: rooms.slice(2, 4), bats: rooms.slice(4, 6) }
  }
}

/** Read an arrow path. Returns an error message when the path is not allowed. */
export function parseArrowPath(text: string, from: number): number[] | string {
  const parts = text.split(/[\s,-]+/).filter(Boolean)
  const path = parts.map(Number)
  if (!path.length || path.some(room => !Number.isInteger(room) || room < 1 || room > ROOMS)) {
    return `Give the rooms to shoot through, from 1 to ${ROOMS}. Example: S 5 4`
  }
  if (path.length > MAX_ARROW_PATH) return `An arrow can fly through ${MAX_ARROW_PATH} rooms at most.`
  const route = [from, ...path]
  if (route.some((room, i) => i >= 2 && room === route[i - 2])) {
    return 'Arrows are not that crooked: they cannot turn straight back.'
  }
  return path
}
