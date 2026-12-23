import type { Io, TerminalKeyEvent, Tone } from '../terminal/types'

export interface WaitResponse {
  type: 'string' | 'hotkey'
  response: string
}

export type SceneStep =
  | { type: 'clear' }
  | { type: 'print'; text: string; tone?: Tone; speed?: 'normal' | 'slow' }
  | {
      type: 'wait'
      prompt: string
      pattern: RegExp
      retry?: string
      retryType?: 'error' | 'info'
      hotkey?: string | readonly string[]
    }
  | { type: 'sleep'; durationMs: number }
  | { type: 'tone'; frequency: number; durationMs: number }

export async function runScene(io: Io, steps: readonly SceneStep[]): Promise<void> {
  for (const step of steps) {
    if (step.type === 'clear') {
      io.clear()
    } else if (step.type === 'print') {
      if (step.speed === 'slow') {
        for (const character of step.text) {
          io.write(character, step.tone)
          await io.sleep(18)
        }
        io.writeln()
      } else {
        io.writeln(step.text, step.tone)
      }
    } else if (step.type === 'wait') {
      await waitFor(io, step.prompt, step.pattern, step.retry, step.retryType, step.hotkey)
    } else if (step.type === 'sleep') {
      await io.sleep(step.durationMs)
    } else {
      await io.playTone(step.frequency, step.durationMs)
    }
  }
}

export function waitFor(
  io: Io,
  prompt: string,
  pattern: RegExp,
  retry?: string,
  retryType?: 'error' | 'info',
  hotkey?: string | readonly string[],
): Promise<string>
export function waitFor(
  io: Io,
  prompt: string,
  pattern: RegExp,
  retry?: string,
  retryType?: 'error' | 'info',
  hotkey?: string | readonly string[],
): Promise<string | WaitResponse>
export async function waitFor(
  io: Io,
  prompt: string,
  pattern: RegExp,
  retry = 'That response was not recognized.',
  retryType?: 'error' | 'info',
  hotkey?: string | readonly string[],
): Promise<string | WaitResponse> {
  const hotkeys = (typeof hotkey === 'string' ? [hotkey] : (hotkey ?? [])).map(parseHotkey)
  for (;;) {
    let matched: string | undefined
    const answer = (
      await io.readLine({
        prompt,
        onKeyDown: event => {
          matched = hotkeys.find(hotkey => matchesHotkey(hotkey, event))?.response
          return matched
        },
      })
    ).trim()
    if (matched !== undefined) return { type: 'hotkey', response: matched }
    pattern.lastIndex = 0
    if (pattern.test(answer)) return answer
    if (retryType === 'info') {
      io.writeln(retry, 'dim')
    } else {
      io.error(retry)
    }
  }
}

interface Hotkey {
  response: string
  key: string
  ctrl: boolean
  alt: boolean
  shift: boolean
  meta: boolean
}

function parseHotkey(response: string): Hotkey {
  const parts = response.split('+').map(part => part.trim().toLowerCase())
  let key = parts.pop()
  if (key === '' && parts.at(-1) === '') {
    parts.pop()
    key = '+'
  }
  if (!key || parts.some(part => !['ctrl', 'control', 'alt', 'shift', 'meta', 'cmd', 'command'].includes(part))) {
    throw new Error(`Invalid hotkey: ${response}`)
  }
  if (key === 'esc') key = 'escape'
  if (key === 'space' || key === 'spacebar') key = ' '
  if (key === 'ctrl') key = 'control'
  if (key === 'cmd' || key === 'command') key = 'meta'
  return {
    response,
    key,
    ctrl: parts.includes('ctrl') || parts.includes('control'),
    alt: parts.includes('alt'),
    shift: parts.includes('shift'),
    meta: parts.includes('meta') || parts.includes('cmd') || parts.includes('command'),
  }
}

function matchesHotkey(hotkey: Hotkey, event: TerminalKeyEvent): boolean {
  return (
    event.key.toLowerCase() === hotkey.key &&
    event.ctrlKey === (hotkey.ctrl || hotkey.key === 'control') &&
    event.altKey === (hotkey.alt || hotkey.key === 'alt') &&
    event.shiftKey === (hotkey.shift || hotkey.key === 'shift') &&
    event.metaKey === (hotkey.meta || hotkey.key === 'meta')
  )
}

export async function holdUntilInterrupted(io: Io): Promise<never> {
  for (;;) await io.sleep(60_000)
}
