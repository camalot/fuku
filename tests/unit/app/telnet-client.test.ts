import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ApiClient } from '../../../app/src/api/client'
import { connectTelnet } from '../../../app/src/commands/network'
import { InteractiveScreen } from '../../../app/src/terminal/screen'
import type { Io } from '../../../app/src/terminal/types'

class FakeWebSocket {
  static CONNECTING = 0
  static OPEN = 1
  static latest: FakeWebSocket
  readyState = FakeWebSocket.OPEN
  binaryType = ''
  bufferedAmount = 0
  onopen: (() => void) | null = null
  onmessage: ((event: { data: ArrayBuffer }) => void) | null = null
  onerror: (() => void) | null = null
  onclose: ((event: { code: number; reason: string }) => void) | null = null
  readonly send = vi.fn()
  readonly close = vi.fn(() => {
    this.readyState = 3
  })

  constructor(readonly url: URL) {
    FakeWebSocket.latest = this
  }
}

afterEach(() => vi.unstubAllGlobals())

describe('Telnet client', () => {
  it('streams split UTF-8 and raw keys, and closes on Ctrl+]', async () => {
    vi.stubGlobal('window', { location: { href: 'https://fuku.example/' } })
    vi.stubGlobal('WebSocket', FakeWebSocket)
    const output: string[] = []
    let closed = false
    const screen = new InteractiveScreen(() => {
      closed = true
    })
    screen.onOutput((text, consumed) => {
      output.push(text)
      consumed()
    })
    async function* stdin(): AsyncIterable<string> {}
    const io: Io = {
      stdin: stdin(),
      write: () => {},
      writeln: () => {},
      error: text => output.push(text),
      clear: () => {},
      openScreen: () => screen,
      readLine: async () => '',
      sleep: async () => {},
      playTone: async () => {},
    }
    const unexpected = () => Promise.reject(new Error('unexpected API call'))
    const api: ApiClient = {
      health: unexpected,
      motd: unexpected,
      fsTree: unexpected,
      telnetHosts: unexpected,
      telnetConnect: async () => ({ sessionId: 'ticket', wsUrl: '/api/telnet/sessions/ticket/ws' }),
    }
    const result = connectTelnet(
      { io, api, signal: new AbortController().signal },
      { id: 'test', name: 'test', host: 'test.example', port: 23, kind: 'mud', description: '' },
    )
    await Promise.resolve()
    const socket = FakeWebSocket.latest
    expect(socket.url.href).toBe('wss://fuku.example/api/telnet/sessions/ticket/ws')
    socket.onopen?.()
    socket.onmessage?.({ data: Uint8Array.from([27, 91, 51, 49, 109, 0xc3]).buffer })
    socket.onmessage?.({ data: Uint8Array.from([0xa9]).buffer })
    expect(output.join('')).toContain('\x1b[31mé')
    screen.input('\x1b[A')
    expect(socket.send).toHaveBeenCalledWith(Uint8Array.from([27, 91, 65]))
    screen.input('\x1d')
    expect(await result).toBe(0)
    expect(socket.close).toHaveBeenCalled()
    expect(closed).toBe(true)
  })
})
