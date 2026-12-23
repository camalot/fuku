import fortunes from './data/fortunes.json'
import { box, centered, COOKIE, wrap } from './support/art'
import { defineGame, pick } from './support/define'

const SLIP_WIDTH = 42

function luckyNumbers(): number[] {
  const numbers = new Set<number>()
  while (numbers.size < 6) numbers.add(Math.floor(Math.random() * 49) + 1)
  return [...numbers].sort((a, b) => a - b)
}

export const fortune = defineGame({
  name: 'fortune',
  summary: 'Crack open a fortune cookie',
  play({ io }) {
    const slip = [...wrap(pick(fortunes), SLIP_WIDTH), '', `Lucky numbers: ${luckyNumbers().join(' ')}`]
    for (const row of COOKIE) io.writeln(row)
    for (const row of box(
      slip.map(line => centered(line, SLIP_WIDTH)),
      SLIP_WIDTH,
    ))
      io.writeln(row, 'bright')
  },
})
