import type { Command } from '../../terminal/types'
import { runScene } from '../scenes'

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
      { type: 'wait', prompt: '> ', pattern: /.*?WHO (:?A?RE?) (Y?O?U)\??.*?/i, retry: '...', retryType: 'info' },
      { type: 'print', text: 'CRASH OVERRIDE.', speed: 'slow' },
      { type: 'print', text: 'WHO WANTS TO KNOW?', speed: 'slow' },
      { type: 'wait', prompt: '> ', pattern: /^ACID BURN$/i, retry: 'WHO WANTS TO KNOW?' },
      { type: 'print', text: 'MESS WITH THE BEST, DIE LIKE THE REST', speed: 'slow', tone: 'error' },
    ])
    return 0
  },
}
