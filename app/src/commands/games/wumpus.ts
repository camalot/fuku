import type { Io } from '../../terminal/types'
import { ARROW_HIT, BATS, centered, PIT, WUMPUS } from './support/art'
import { Cave, type CaveEvent, parseArrowPath } from './support/cave'
import { defineGame, isQuit } from './support/define'

const HELP = [
  'The wumpus sleeps in a cave of 20 rooms. Each room has three tunnels.',
  'Find it and shoot it from another room before it eats you.',
  '',
  '  M 5  (or just 5)   move through the tunnel to room 5',
  '  S 5 4 3            shoot an arrow through up to five rooms',
  '  HELP               show this text',
  '  QUIT               leave the cave',
  '',
  'Bottomless pits are fatal. Super bats carry you to a random room.',
  'A missed arrow, or walking in on it, wakes the wumpus and it may move.',
  'Rooms you have been in are marked with *.',
]

const SCENES: Record<CaveEvent, { art?: readonly string[]; text: string; tone: 'bright' | 'error' | 'normal' }> = {
  bats: { art: BATS, text: 'ZAP! Super bats snatch you up and drop you somewhere else!', tone: 'normal' },
  bumped: { text: 'OOPS! You bumped into the wumpus, and it ran off!', tone: 'error' },
  eaten: { art: WUMPUS, text: 'TSK TSK TSK. The wumpus got you!', tone: 'error' },
  pit: { art: PIT, text: 'YYYIIIIEEEE... You fell into a bottomless pit!', tone: 'error' },
  missed: { text: 'Your arrow clatters away in the dark. Missed!', tone: 'normal' },
  hit: { art: ARROW_HIT, text: 'AHA! You got the wumpus! He will get you next time.', tone: 'bright' },
  'shot-self': { text: 'OUCH! The arrow came back around and got you!', tone: 'error' },
  'no-arrows': { text: 'You are out of arrows, and the wumpus knows it.', tone: 'error' },
}

/** The current room in the middle with its three tunnels to the left, above and right. */
export function drawRoom(cave: Cave): string[] {
  const [left, up, right] = cave.tunnels()
  const label = (room: number) => centered(`${room}${cave.visited.has(room) ? '*' : ''}`, 5)
  return [
    '                .-----.',
    `                |${label(up)}|`,
    "                '--.--'",
    '                   |',
    '  .-----.     .----^----.     .-----.',
    `  |     |     |   \\o/   |     |     |`,
    `  |${label(left)}|-----<    |    >-----|${label(right)}|`,
    '  |     |     |   / \\   |     |     |',
    "  '-----'     '---------'     '-----'",
    `               ${centered(`ROOM ${cave.player}`, 9)}`.trimEnd(),
  ]
}

function draw(io: Io, cave: Cave, events: readonly CaveEvent[]): void {
  io.clear()
  io.writeln('*** HUNT THE WUMPUS ***', 'bright')
  io.writeln()
  for (const event of events) {
    const { art = [], text, tone } = SCENES[event]
    for (const row of art) io.writeln(row, tone)
    io.writeln(text, tone)
    io.writeln()
  }
  if (cave.over) return
  for (const row of drawRoom(cave)) io.writeln(row)
  io.writeln()
  const senses = cave.senses()
  if (senses.wumpus) io.writeln('  ~ You smell a wumpus!', 'error')
  if (senses.pit) io.writeln('  ~ You feel a cold draft.', 'error')
  if (senses.bats) io.writeln('  ~ You hear wings flapping.', 'error')
  io.writeln(`  Arrows: ${'>>-->  '.repeat(cave.arrows).trimEnd()}`)
  io.writeln(`  Tunnels lead to ${cave.tunnels().join(', ')}. (M)ove, (S)hoot, HELP or QUIT.`, 'dim')
  io.writeln()
}

export const wumpus = defineGame({
  name: 'wumpus',
  summary: 'Hunt the Wumpus in a dark cave',
  async play({ io }) {
    const cave = new Cave()
    draw(io, cave, [])

    while (!cave.over) {
      const line = (await io.readLine({ prompt: 'Move or shoot? ' })).trim()
      if (!line) continue
      if (isQuit(line)) {
        io.writeln('You climb back out into the daylight. Bye!')
        return
      }
      if (/^(?:help|h|\?)$/i.test(line)) {
        for (const row of HELP) io.writeln(row)
        continue
      }
      const shot = /^s(?:hoot)?\b\s*(.*)$/i.exec(line)
      if (shot) {
        const path = parseArrowPath(shot[1] ?? '', cave.player)
        if (typeof path === 'string') io.error(path)
        else draw(io, cave, cave.shoot(path))
        continue
      }
      const move = /^(?:m(?:ove)?\s*)?(\d+)$/i.exec(line)
      if (!move) {
        io.error('Type a room number to move, S and rooms to shoot, or HELP.')
        continue
      }
      const room = Number(move[1])
      if (!cave.tunnels().includes(room)) io.error(`There is no tunnel to room ${room} from here.`)
      else draw(io, cave, cave.move(room))
    }
    io.writeln('GAME OVER', 'dim')
  },
})
