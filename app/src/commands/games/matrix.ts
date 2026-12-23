import type { Command } from '../../terminal/types'

const GLYPHS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ$+-<>[]{}'

export const matrix: Command = {
  name: 'matrix',
  summary: 'Watch a cascade of falling terminal glyphs',
  category: 'games',
  install: '/usr/local/bin',
  async run({ io }) {
    const columns = 80
    const rows = 22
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
