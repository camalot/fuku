import type { Io } from '../../terminal/types'
import { FREED, gallows, MAX_MISSES } from './support/art'
import { defineGame, isQuit, pick, playAgain } from './support/define'

const CATEGORIES = {
  nouns: 'a noun',
  verbs: 'a verb',
  adjectives: 'an adjective',
  cities: 'a city in Texas',
  common: 'a common word',
} as const

type Category = keyof typeof CATEGORIES

const isCategory = (name: string): name is Category => Object.hasOwn(CATEGORIES, name)

/** Play one word. Returns false if the player quit before the end. */
async function playRound(io: Io, category: Category, words: readonly string[]): Promise<boolean> {
  const word = pick(words).toUpperCase()

  const guessed = new Set<string>()
  const wrong: string[] = []
  let message = `The word is ${CATEGORIES[category]}.`
  let solved = false

  for (;;) {
    solved ||= [...word].every(ch => ch === ' ' || guessed.has(ch))
    const lost = wrong.length >= MAX_MISSES
    io.clear()
    io.writeln('*** HANGMAN ***', 'bright')
    io.writeln()
    for (const row of solved ? FREED : gallows(wrong.length)) io.writeln(row, solved ? 'bright' : 'normal')
    io.writeln()
    const shown = [...word].map(ch => (ch === ' ' ? ' ' : solved || lost || guessed.has(ch) ? ch : '_'))
    io.writeln(`   ${shown.join(' ')}`, 'bright')
    io.writeln()
    if (wrong.length) io.writeln(`Wrong: ${wrong.join(' ')}`, 'error')

    if (solved) {
      io.writeln(`You got it with ${MAX_MISSES - wrong.length} to spare!`, 'bright')
      return true
    }
    if (lost) {
      io.writeln(`GAME OVER. The answer was ${word}.`, 'error')
      return true
    }
    io.writeln(message)
    io.writeln('Guess a letter or the whole answer. Type QUIT to give up.', 'dim')

    const answer = (await io.readLine({ prompt: 'Your guess? ' })).trim().toUpperCase().replace(/\s+/g, ' ')
    if (isQuit(answer)) {
      io.writeln(`The answer was ${word}. Bye!`)
      return false
    }
    if (!/^[A-Z][A-Z ]*$/.test(answer)) {
      message = 'Letters only, please.'
    } else if (answer.length === 1) {
      if (guessed.has(answer)) {
        message = `You already tried ${answer}.`
        continue
      }
      guessed.add(answer)
      if (word.includes(answer)) message = `Yes, there is ${answer}.`
      else {
        wrong.push(answer)
        message = `No ${answer}.`
      }
    } else if (answer === word) {
      solved = true
    } else if (answer.length !== word.length) {
      message = `The answer has ${word.length} characters; ${answer} has ${answer.length}.`
    } else if (wrong.includes(answer)) {
      message = `You already tried ${answer}.`
    } else {
      wrong.push(answer)
      message = `It is not ${answer}.`
    }
  }
}

export const hangman = defineGame({
  name: 'hangman',
  summary: 'Guess the word before the drawing is finished',
  usage: `hangman [${Object.keys(CATEGORIES).join(' | ')}]`,
  async play({ args, io }) {
    const requested = args[0]?.toLowerCase()
    if (args.length > 1 || (requested !== undefined && !isCategory(requested))) {
      io.error(`hangman: usage: hangman [${Object.keys(CATEGORIES).join(' | ')}]`)
      return 2
    }
    // Loaded on demand so the word list is not part of the initial page download.
    const { default: words } = await import('./data/words.json')
    let finished: boolean
    do {
      const category = requested ?? pick(Object.keys(CATEGORIES) as Category[])
      finished = await playRound(io, category, words[category])
    } while (finished && (await playAgain(io)))
  },
})
