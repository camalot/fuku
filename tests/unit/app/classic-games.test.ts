import { afterEach, describe, expect, it, vi } from 'vitest'
import { Cave, parseArrowPath } from '../../../app/src/commands/games/support/cave'
import { createTestTerminal } from '../../helpers/harness'

type Terminal = Awaited<ReturnType<typeof createTestTerminal>>

afterEach(() => vi.restoreAllMocks())

async function answer(t: Terminal, prompt: string, ...lines: string[]): Promise<void> {
  for (const line of lines) {
    await vi.waitFor(() => expect(t.session.getSnapshot().input?.prompt).toBe(prompt))
    await t.send(line)
  }
}

describe('guess', () => {
  const xs = (t: Terminal) =>
    (t.screen().find(line => line.startsWith('##   ##')) ?? '').match(/## {3}##/g)?.length ?? 0

  it('draws a big X per miss, ignores invalid input, and can be won', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.41) // 42
    const t = await createTestTerminal()
    await t.send('guess')
    await answer(t, 'Your guess? ', '50', 'abc', '101')
    expect(xs(t)).toBe(1)
    expect(t.text()).toContain('50 is TOO HIGH')
    await answer(t, 'Your guess? ', '30')
    expect(xs(t)).toBe(2)
    expect(t.text()).toContain('between 31 and 49')
    await answer(t, 'Your guess? ', '42')
    await t.session.whenPrompt()
    expect(t.text()).toContain('in 3 of 7 tries')
  })

  it('ends after seven misses', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.41)
    const t = await createTestTerminal()
    await t.send('guess')
    await answer(t, 'Your guess? ', '1', '2', '3', '4', '5', '6', '7')
    await t.session.whenPrompt()
    expect(xs(t)).toBe(7)
    expect(t.text()).toContain('The number was 42')
  })
})

describe('hangman', () => {
  /** The first noun, found by quitting, which must not offer another round. */
  async function revealWord(t: Terminal): Promise<string> {
    await t.send('hangman nouns')
    await answer(t, 'Your guess? ', 'QUIT')
    await t.session.whenPrompt()
    expect(t.text()).not.toContain('Play again?')
    return /The answer was (\w+)/.exec(t.text())![1]!
  }

  it('builds the figure up one part per miss', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const t = await createTestTerminal()
    const word = await revealWord(t)
    const misses = [...'ZQXJVKWFYBPG'].filter(letter => !word.includes(letter)).slice(0, 6)
    await t.send('hangman nouns')
    const figures = ['( )', '|   |  |', '--|', '--|--', '/', '/ \\']
    for (const [i, letter] of misses.entries()) {
      await answer(t, 'Your guess? ', letter)
      if (i < 5) {
        await vi.waitFor(() => expect(t.session.getSnapshot().input).not.toBeNull())
        expect(t.text()).toContain(`Wrong: ${misses.slice(0, i + 1).join(' ')}`)
      }
      if (i !== 1) expect(t.text()).toContain(figures[i])
    }
    await answer(t, 'Play again? (Y/N) ', 'n')
    await t.session.whenPrompt()
    expect(t.text()).toContain('(x)')
    expect(t.text()).toContain(`The answer was ${word}`)
  })

  it('is won letter by letter, and repeats cost nothing', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const t = await createTestTerminal()
    const word = await revealWord(t)
    await t.send('hangman nouns')
    const letters = [...new Set(word)]
    await answer(t, 'Your guess? ', letters[0]!, ...letters)
    await answer(t, 'Play again? (Y/N) ', 'maybe', 'n')
    await t.session.whenPrompt()
    expect(t.text()).toContain('SAVED!')
    expect(t.text()).toContain('with 6 to spare')
    expect(t.text()).toContain('Type Y to play again')
  })

  it('starts a fresh round in the same category when playing again', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const t = await createTestTerminal()
    const word = await revealWord(t)
    await t.send('hangman nouns')
    const miss = [...'ZQXJ'].find(letter => !word.includes(letter))!
    await answer(t, 'Your guess? ', miss, word)
    await answer(t, 'Play again? (Y/N) ', 'YES')
    await vi.waitFor(() => expect(t.session.getSnapshot().input?.prompt).toBe('Your guess? '))
    expect(t.text()).toContain('The word is a noun.')
    expect(t.text()).toContain(Array(word.length).fill('_').join(' '))
    expect(t.text()).not.toContain('Wrong:')
    await answer(t, 'Your guess? ', 'quit')
    await t.session.whenPrompt()
    expect(t.text()).not.toContain('Play again?')
  })

  it('rejects an unknown category', async () => {
    const t = await createTestTerminal()
    await t.run('hangman toString')
    expect(t.session.shell.env['?']).toBe('2')
  })
})

describe('wumpus', () => {
  const setup = { player: 1, wumpus: 3, pits: [5], bats: [8] }
  const cave = (random = 0.99, changes = {}) => new Cave({ ...setup, ...changes }, () => random)

  it('warns about neighbouring rooms only', () => {
    expect(cave().senses()).toEqual({ wumpus: false, pit: true, bats: true })
    expect(cave(0, { player: 2 }).senses()).toEqual({ wumpus: true, pit: false, bats: false })
  })

  it('resolves pits, bats and bumping into the wumpus', () => {
    expect(cave().move(5)).toEqual(['pit'])
    const carried = cave(0)
    expect(carried.move(8)).toEqual(['bats'])
    expect(carried.player).toBe(9)
    expect(cave(0.99, { player: 2 }).move(3)).toEqual(['eaten'])
    expect(cave(0.5, { player: 2 }).move(3)).toEqual(['bumped'])
  })

  it('flies arrows along the path, and ends the game when they run out', () => {
    expect(cave().shoot([2, 3])).toEqual(['hit'])
    expect(cave().shoot([2, 10, 9, 8, 1])).toEqual(['shot-self'])
    const missing = cave()
    for (let i = 0; i < 4; i++) expect(missing.shoot([2])).toEqual(['missed'])
    expect(missing.shoot([2])).toEqual(['missed', 'no-arrows'])
    expect(missing.over).toBe(true)
  })

  it('validates arrow paths', () => {
    expect(parseArrowPath('2, 3', 1)).toEqual([2, 3])
    expect(parseArrowPath('2 1', 1)).toContain('crooked')
    expect(parseArrowPath('1 2 3 4 5 6', 8)).toContain('at most')
    expect(parseArrowPath('21', 1)).toContain('from 1 to 20')
  })

  it('plays through the terminal', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.999) // An unshuffled cave: player 1, wumpus 2.
    const t = await createTestTerminal()
    await t.send('wumpus')
    await answer(t, 'Move or shoot? ', '7')
    expect(t.text()).toContain('You smell a wumpus!')
    expect(t.text()).toContain('no tunnel to room 7')
    await answer(t, 'Move or shoot? ', 's 2')
    await t.session.whenPrompt()
    expect(t.text()).toContain('You got the wumpus')
  })
})

it('fortune prints a boxed fortune without asking for anything', async () => {
  const t = await createTestTerminal()
  await t.run('fortune')
  expect(t.text()).toMatch(/Lucky numbers:( \d+){6} /)
  const slip = t.screen().filter(line => /^[|.'].*[|.']$/.test(line) && line.length === 46)
  expect(slip.length).toBeGreaterThanOrEqual(5)
})
