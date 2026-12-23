import type { Command, CommandContext, Io } from '../../../terminal/types'

export interface GameDefinition {
  name: string
  summary: string
  /** Set when the game takes arguments; otherwise any argument is rejected. */
  usage?: string
  play(ctx: CommandContext): Promise<number | void> | number | void
}

/** Wrap a game in a Command installed in /usr/games. */
export function defineGame({ name, summary, usage, play }: GameDefinition): Command {
  return {
    name,
    summary,
    usage: usage ?? name,
    category: 'games',
    install: '/usr/games',
    run(ctx) {
      if (!usage && ctx.args.length) {
        ctx.io.error(`${name}: usage: ${name}`)
        return 2
      }
      return play(ctx)
    },
  }
}

export function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)] as T
}

export function isQuit(answer: string): boolean {
  return /^(?:quit|exit)$/i.test(answer.trim())
}

/**
 * Ask whether to play another round. Opt in by calling this after a win or a loss,
 * but not when the player quits: `while ((await playRound(io)) && (await playAgain(io)));`
 */
export async function playAgain(io: Io): Promise<boolean> {
  io.writeln()
  for (;;) {
    const answer = (await io.readLine({ prompt: 'Play again? (Y/N) ' })).trim()
    if (/^y(?:es)?$/i.test(answer)) return true
    if (/^no?$/i.test(answer) || isQuit(answer)) return false
    io.writeln('Type Y to play again, or N to return to the shell.', 'dim')
  }
}
