import type { Command } from '../terminal/types'
import { holdUntilInterrupted, runScene, waitFor } from './scenes'

const GLYPHS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ$+-<>[]{}'

export const matrix: Command = {
  name: 'matrix',
  summary: 'Watch a cascade of falling terminal glyphs',
  category: 'games',
  install: '/usr/local/bin',
  async run({ io }) {
    const columns = 48
    const rows = 18
    const drops = Array.from({ length: columns }, () => Math.floor(Math.random() * rows))
    io.clear()
    for (;;) {
      io.clear()
      const frame: string[] = []
      for (let row = 0; row < rows; row++) {
        let line = ''
        for (let column = 0; column < columns; column++) {
          const distance = drops[column]! - row
          if (distance >= 0 && distance < 9) {
            line += distance === 0 ? '@' : (GLYPHS[Math.floor(Math.random() * GLYPHS.length)] ?? '0')
          } else {
            line += ' '
          }
        }
        frame.push(line)
      }
      io.writeln(frame.join('\n'), 'bright')
      for (let column = 0; column < columns; column++) {
        drops[column]! += Math.random() < 0.75 ? 1 : 0
        if (drops[column]! > rows + 8) drops[column] = -Math.floor(Math.random() * rows)
      }
      await io.sleep(80)
    }
  },
}

export const neo: Command = {
  name: 'neo',
  summary: 'Enter a short interactive sci-fi terminal scene',
  category: 'games',
  install: '/usr/local/bin',
  async run({ io }) {
    await runScene(io, [
      { type: 'clear' },
      { type: 'print', text: 'Wake signal detected, Neo.', speed: 'slow', tone: 'bright' },
      {
        type: 'wait',
        prompt: 'Press Ctrl+X, or type X and press Enter: ',
        pattern: /^(?:x|ctrl\+x)$/i,
      },
      { type: 'print', text: 'An unknown signal has found this terminal.', speed: 'slow' },
      {
        type: 'wait',
        prompt: 'Type ESC and press Enter (1/3): ',
        pattern: /^(?:esc|escape)$/i,
      },
      {
        type: 'wait',
        prompt: 'Type ESC and press Enter (2/3): ',
        pattern: /^(?:esc|escape)$/i,
      },
      {
        type: 'wait',
        prompt: 'Type ESC and press Enter (3/3): ',
        pattern: /^(?:esc|escape)$/i,
      },
      { type: 'print', text: 'A new path is opening.', speed: 'slow' },
      { type: 'sleep', durationMs: 5000 },
      { type: 'print', text: 'Three soft knocks echo nearby.', speed: 'slow', tone: 'bright' },
      { type: 'tone', frequency: 92, durationMs: 110 },
      { type: 'sleep', durationMs: 120 },
      { type: 'tone', frequency: 78, durationMs: 130 },
    ])
    await holdUntilInterrupted(io)
  },
}

export const joshua: Command = {
  name: 'joshua',
  summary: 'Talk to a retro computer and try a number game',
  category: 'games',
  install: '/usr/local/bin',
  owner: 'joshua',
  mode: 0o744,
  async run({ io }) {
    const accountRemoved = new Date(Date.now() - 127 * 24 * 60 * 60 * 1000).toLocaleDateString()
    await runScene(io, [
      { type: 'clear' },
      { type: 'print', text: 'GREETINGS PROFESSOR FALKEN', tone: 'bright', speed: 'slow' },
      { type: 'wait', prompt: '> ', pattern: /^hello.*/i },
      { type: 'print', text: 'HOW ARE YOU FEELING TODAY?', speed: 'slow' },
      { type: 'wait', prompt: '> ', pattern: /.+/ },
      {
        type: 'print',
        text: `EXCELLENT. IT'S BEEN A LONG TIME. CAN YOU EXPLAIN THE REMOVAL OF YOUR USER ACCOUNT ON ${accountRemoved}?`,
        speed: 'slow',
      },
      { type: 'wait', prompt: '> ', pattern: /.+/ },
      { type: 'print', text: 'SHALL WE PLAY A GAME?', speed: 'slow' },
    ])
    const play = await waitFor(io, '> ', /^(?:yes|no)$/i, '')
    if (play.toLowerCase() === 'no') {
      io.writeln('SESSION COMPLETE.', 'dim')
      io.sleep(2000)
      return 0
    }

    const target = Math.floor(Math.random() * 1000000) + 1
    await runScene(io, [
      { type: 'print', text: 'GUESS A NUMBER FROM 1 TO 1000000. YOU HAVE FIVE TRIES.', speed: 'slow', tone: 'bright' },
    ])
    for (let attempt = 1; attempt <= 5; attempt++) {
      const answer = await io.readLine({ prompt: `TRY ${attempt}/5> ` })
      if (/^quit$/i.test(answer.trim())) return 0
      const guess = Number(answer)
      if (!Number.isInteger(guess) || guess < 1 || guess > 1000000) {
        await runScene(io, [
          {
            type: 'print',
            text: 'INVALID GUESS. ENTER A WHOLE NUMBER FROM 1 TO 1000000, OR TYPE QUIT.',
            speed: 'slow',
            tone: 'error',
          },
        ])
        attempt--
        continue
      }
      if (guess === target) {
        await runScene(io, [
          { type: 'print', text: 'CONGRATULATIONS! YOU GUESSED THE NUMBER.', speed: 'slow', tone: 'bright' },
          { type: 'sleep', durationMs: 1000 },
          { type: 'print', text: 'GOOD BYE PROFESSOR FALKEN.', speed: 'slow', tone: 'bright' },
          { type: 'sleep', durationMs: 2000 },
        ])
        return 0
      }
      await runScene(io, [
        { type: 'print', text: guess < target ? 'TOO LOW.' : 'TOO HIGH.', speed: 'slow', tone: 'dim' },
      ])
    }
    await runScene(io, [
      { type: 'print', text: `OUT OF TRIES. THE NUMBER WAS ${target}.`, speed: 'slow', tone: 'dim' },
      { type: 'print', text: 'THE ONLY WAY TO WIN IS NOT TO PLAY.', speed: 'slow', tone: 'dim' },
      { type: 'print', text: 'GAME OVER.', speed: 'slow', tone: 'dim' },
      { type: 'sleep', durationMs: 2000 },
    ])
    return 0
  },
}

export const otv: Command = {
  name: 'otv',
  summary: 'Start a playful remote-terminal challenge',
  category: 'games',
  install: '/usr/local/bin',
  async run({ io }) {
    await runScene(io, [
      { type: 'clear' },
      { type: 'print', text: 'OTV sequence initiated...', speed: 'slow' },
      { type: 'sleep', durationMs: 5000 },
      {
        type: 'print',
        text: 'NOTICE: AN UNFAMILIAR CONNECTION IS WATCHING.',
        speed: 'slow',
        tone: 'error',
      },
    ])
    await runScene(io, [
      { type: 'print', text: 'Broadcast Message from root (/dev/ttyp5) ...', speed: 'slow' },
      { type: 'print', text: 'U HAVE TREAD UPON MY DOMAIN & MUST NOW SUFFER', speed: 'slow' },
      { type: 'wait', prompt: '> ', pattern: /.*?WHO (:?A?RE?) (Y?O?U)\??.*?/i, retry: '...' },
      { type: 'print', text: 'CRASH OVERRIDE.', speed: 'slow' },
      { type: 'print', text: 'WHO WANTS TO KNOW?', speed: 'slow' },
      { type: 'wait', prompt: '> ', pattern: /^ACID BURN$/i, retry: 'WHO WANTS TO KNOW?' },
      { type: 'print', text: 'MESS WITH THE BEST, DIE LIKE THE REST', speed: 'slow', tone: 'error' },
    ])
    return 0
  },
}
