import { describe, expect, it } from 'vitest'
import { decodeCp437, encodeCp437 } from '../../../app/src/terminal/encoding'
import { InteractiveScreen } from '../../../app/src/terminal/screen'
import { fitTerminalFont } from '../../../app/src/ui/terminal-size'

describe('interactive terminal screen', () => {
  it('buffers output until a view subscribes and forwards raw input', () => {
    let closed = 0
    const screen = new InteractiveScreen(() => closed++)
    screen.write('\x1b[31mred')
    const output: string[] = []
    const input: string[] = []
    const unsubscribe = screen.onOutput((text, consumed) => {
      output.push(text)
      consumed()
    })
    screen.onInput(text => input.push(text))
    screen.write('\x1b[2J')
    screen.input('\x1b[A')
    expect(output.join('')).toBe('\x1b[31mred\x1b[2J')
    expect(input).toEqual(['\x1b[A'])
    unsubscribe()
    screen.close()
    screen.close()
    expect(closed).toBe(1)
  })

  it('limits output until the terminal has consumed it', () => {
    const screen = new InteractiveScreen(() => {})
    let consumed = () => {}
    screen.onOutput((_text, done) => {
      consumed = done
    })
    screen.write('x'.repeat(262144))
    expect(() => screen.write('y')).toThrow('buffer limit')
    consumed()
    expect(() => screen.write('y')).not.toThrow()
  })

  it('maps CP437 box drawing without consuming terminal control bytes', () => {
    const bytes = Uint8Array.from([27, 91, 51, 49, 109, 0xda, 0xc4, 0xbf, 0xff])
    const text = '\x1b[31m┌─┐\u00a0'
    expect(decodeCp437(bytes)).toBe(text)
    expect(encodeCp437(text)).toEqual(bytes)
    expect(encodeCp437('🙂')).toBeNull()
  })

  it('scales the fixed grid to the available space without making it unreadably small', () => {
    expect(fitTerminalFont(1200, 720, 560, 384, 14, 24)).toBe(26)
    expect(fitTerminalFont(560, 384, 1120, 768, 28, 16)).toBe(14)
    expect(fitTerminalFont(200, 300, 560, 384, 14, 20)).toBe(16)
    expect(fitTerminalFont(200, 300, 560, 384, 14, 10)).toBe(12)
    expect(fitTerminalFont(0, 300, 560, 384, 14, 20)).toBeNull()
  })
})
