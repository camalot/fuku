/** ASCII pictures. Plain ASCII only: every terminal font draws it at the same width. */

const BIG_X = ['##   ##', ' ## ## ', '  ###  ', ' ## ## ', '##   ##']

/** A row of large X's, one per miss. */
export function bigXs(count: number): string[] {
  return BIG_X.map(row => Array<string>(count).fill(row).join('  ').trimEnd())
}

export function centered(text: string, width: number): string {
  const left = Math.max(0, Math.floor((width - text.length) / 2))
  return (' '.repeat(left) + text).padEnd(width)
}

/** Draw a box around lines of text. */
export function box(lines: readonly string[], minWidth = 0): string[] {
  const width = Math.max(minWidth, ...lines.map(line => line.length))
  const edge = '-'.repeat(width + 2)
  return [`.${edge}.`, ...lines.map(line => `| ${line.padEnd(width)} |`), `'${edge}'`]
}

export function wrap(text: string, width: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/)) {
    if (line && line.length + 1 + word.length > width) {
      lines.push(line)
      line = word
    } else line = line ? `${line} ${word}` : word
  }
  return line ? [...lines, line] : lines
}

/** Body parts in the order they are drawn. */
const BODY: readonly { row: number; column: number; part: string }[] = [
  { row: 2, column: 12, part: '( )' },
  { row: 3, column: 13, part: '|' },
  { row: 4, column: 13, part: '|' },
  { row: 3, column: 11, part: '--' },
  { row: 3, column: 14, part: '--' },
  { row: 5, column: 12, part: '/' },
  { row: 5, column: 14, part: '\\' },
]

export const MAX_MISSES = 6

/** The gallows after `misses` wrong guesses: head, body, left arm, right arm, left leg, right leg. */
export function gallows(misses: number): string[] {
  const rows = [
    '   +---------+',
    '   |/        |',
    '   |          ',
    '   |          ',
    '   |          ',
    '   |          ',
    '   |          ',
    '  /|\\         ',
    '=================',
  ].map(row => [...row.padEnd(18)])
  // The body is drawn in two rows, so every part after the head is one entry further along.
  const parts = misses <= 1 ? misses : misses + 1
  for (const { row, column, part } of BODY.slice(0, parts)) {
    const target = rows[row] as string[]
    target.splice(column, part.length, ...part)
  }
  if (misses >= MAX_MISSES) rows[2]!.splice(12, 3, ...'(x)')
  return rows.map(row => row.join('').trimEnd())
}

export const FREED = ['     \\( )/', '       |        SAVED!', '       |', '      / \\', '=================']

export const TROPHY = [
  '     ___________',
  "    '._==_==_=_.'",
  '    .-\\:      /-.',
  '   | (|:.     |) |',
  "    '-|:.     |-'",
  '      \\::.    /',
  "       '::. .'",
  '         ) (',
  "       _.' '._",
  '      `"""""""`',
]

export const COOKIE = [
  '      .-""""-.               .-""""-.',
  "    .'  .  '  '.   \\ | /   .'  '  .  '.",
  '   /  .    _.--.\\         /.--._    .  \\',
  "   \\ '  .-'    /    ---    \\    '-.  ' /",
  "    '-.'      /    / | \\    \\      '.-'",
  "       '-.__.'     . : .     '.__.-'",
]

export const WUMPUS = [
  '         /\\          /\\',
  '        /  \\.------./  \\',
  '       /   ( O    O )   \\',
  '      |     \\  /\\  /     |',
  '      |   .----------.   |',
  '      |   | V V V V  |   |',
  '      |   |  ^ ^ ^ ^ |   |',
  "       \\  '----------'  /",
  "        '-.__________.-'",
  '          (__)    (__)',
]

export const PIT = [
  '  __________         __________',
  '            \\  \\o/  /',
  '             |  |  |',
  '             | / \\ |',
  '             |     |',
  '             | a a |',
  '             |  a  |',
  '             |  h  |',
  '             |  .  |',
]

export const BATS = [
  '   /\\                 /\\',
  "  / \\'._   (\\_/)   _.'/ \\",
  " /_.''._'--('.')--'_.''._\\",
  ' | \\_ / `;=/ " \\=;` \\ _/ |',
  '  \\/ `\\__|`\\___/`|__/`  \\/',
  '          \\(/|\\)/',
]

export const ARROW_HIT = [
  '        .-------.',
  '       /  x   x  \\',
  ' >>---|-----^-----|---->',
  '       \\  .---.  /',
  "        '-------'",
]
