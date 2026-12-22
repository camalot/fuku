import { describe, expect, it } from 'vitest'
import { escapeTelnet, TelnetProtocol } from '../../api/src/telnet-protocol'

describe('Telnet protocol', () => {
  it('handles fragmented negotiations and escaped IAC bytes', () => {
    const replies: Buffer[] = []
    const protocol = new TelnetProtocol(data => replies.push(data))
    protocol.start()
    replies.length = 0
    expect(protocol.receive(Buffer.from([65, 255]))).toEqual(Buffer.from([65]))
    expect(protocol.receive(Buffer.from([253]))).toEqual(Buffer.alloc(0))
    expect(protocol.receive(Buffer.from([31, 66, 255, 255]))).toEqual(Buffer.from([66, 255]))
    expect(Buffer.concat(replies)).toEqual(Buffer.from([255, 250, 31, 0, 80, 0, 24, 255, 240]))
    expect(escapeTelnet(Buffer.from([1, 255, 2]))).toEqual(Buffer.from([1, 255, 255, 2]))
  })

  it('reports the terminal type and refuses unsupported options', () => {
    const replies: Buffer[] = []
    const protocol = new TelnetProtocol(data => replies.push(data))
    protocol.start()
    replies.length = 0
    protocol.receive(Buffer.from([255, 250, 24, 1, 255]))
    protocol.receive(Buffer.from([240, 255, 251, 42]))
    expect(Buffer.concat(replies)).toEqual(
      Buffer.from([255, 250, 24, 0, ...Buffer.from('xterm'), 255, 240, 255, 254, 42]),
    )
  })
})
