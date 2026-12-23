import { bigXs, TROPHY } from './support/art'
import { defineGame, isQuit } from './support/define'

const MAX = 100
const TRIES = 7
const BAR_WIDTH = 50

/** A number line showing where the answer can still be. */
export function rangeBar(low: number, high: number): string {
  const cell = (n: number) => Math.round(((n - 1) / (MAX - 1)) * (BAR_WIDTH - 1))
  const [from, to] = [cell(low), cell(high)]
  const bar = Array.from({ length: BAR_WIDTH }, (_, i) => (i >= from && i <= to ? '=' : '.')).join('')
  return `1 [${bar}] ${MAX}`
}

export const guess = defineGame({
  name: 'guess',
  summary: 'Guess the number before the Xs run out',
  async play({ io }) {
    const target = Math.floor(Math.random() * MAX) + 1
    let low = 1
    let high = MAX
    let misses = 0
    let hint = `I am thinking of a number from 1 to ${MAX}.`

    for (;;) {
      io.clear()
      io.writeln('*** GUESS THE NUMBER ***', 'bright')
      io.writeln()
      if (misses) {
        for (const row of bigXs(misses)) io.writeln(row, 'error')
        io.writeln()
      }
      io.writeln(hint, 'bright')

      if (misses === TRIES) {
        io.writeln(`GAME OVER. The number was ${target}.`, 'error')
        return
      }
      io.writeln(rangeBar(low, high))
      io.writeln(`It is between ${low} and ${high}. Tries left: ${TRIES - misses}. Type QUIT to give up.`, 'dim')
      io.writeln()

      let answer: number
      for (;;) {
        const line = await io.readLine({ prompt: 'Your guess? ' })
        if (isQuit(line)) {
          io.writeln(`The number was ${target}. Bye!`)
          return
        }
        answer = /^\s*\d+\s*$/.test(line) ? Number(line) : NaN
        if (answer >= 1 && answer <= MAX) break
        io.error(`Enter a whole number from 1 to ${MAX}.`)
      }

      if (answer === target) {
        io.clear()
        for (const row of TROPHY) io.writeln(row, 'bright')
        io.writeln()
        io.writeln(`YES! It was ${target}. You got it in ${misses + 1} of ${TRIES} tries.`, 'bright')
        return
      }
      misses++
      if (answer < target) {
        low = Math.max(low, answer + 1)
        hint = `${answer} is TOO LOW.`
      } else {
        high = Math.min(high, answer - 1)
        hint = `${answer} is TOO HIGH.`
      }
    }
  },
})
