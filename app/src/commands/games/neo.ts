import type { Command } from '../../terminal/types'
import { holdUntilInterrupted, runScene } from '../scenes'

export const neo: Command = {
  name: 'neo',
  summary: 'Enter a short interactive sci-fi terminal scene',
  category: 'games',
  install: '/usr/local/bin',
  async run({ io }) {
    await runScene(io, [
      { type: 'clear' },
      { type: 'print', text: 'Wake up, Neo...', speed: 'slow', tone: 'bright' },
      {
        type: 'wait',
        prompt: '> ',
        hotkey: 'ctrl+x',
        retry: '',
        pattern: /^\*{50}NOMATCH\*{50}$/,
      },
      { type: 'print', text: 'The Matrix has you...', speed: 'slow' },
      {
        type: 'wait',
        prompt: '> ',
        hotkey: 'ESC',
        retry: 'The Matrix has you ...',
        retryType: 'info',
        pattern: /^\*{50}NOMATCH\*{50}$/,
      },
      {
        type: 'wait',
        prompt: '> ',
        hotkey: 'ESC',
        retry: 'The Matrix has you ...',
        retryType: 'info',
        pattern: /^\*{50}NOMATCH\*{50}$/,
      },
      {
        type: 'wait',
        prompt: '> ',
        hotkey: 'ESC',
        retry: 'The Matrix has you ...',
        retryType: 'info',
        pattern: /^\*{50}NOMATCH\*{50}$/,
      },
      { type: 'print', text: 'Follow the white rabbit...', speed: 'slow' },
      { type: 'sleep', durationMs: 5000 },
      { type: 'print', text: 'Knock, knock, Neo.', speed: 'slow', tone: 'bright' },
      { type: 'tone', frequency: 92, durationMs: 110 },
      { type: 'sleep', durationMs: 120 },
      { type: 'tone', frequency: 78, durationMs: 130 },
    ])
    await holdUntilInterrupted(io)
  },
}
