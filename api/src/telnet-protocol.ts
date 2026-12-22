const IAC = 255
const DONT = 254
const DO = 253
const WONT = 252
const WILL = 251
const SB = 250
const SE = 240
const BINARY = 0
const ECHO = 1
const SGA = 3
const TTYPE = 24
const NAWS = 31

/** Telnet negotiation is stateful because TCP may split any command across packets. */
export class TelnetProtocol {
  private state: 'data' | 'iac' | 'option' | 'sub' | 'sub-iac' = 'data'
  private command = 0
  private sub: number[] = []
  private readonly local = new Set<number>()
  private readonly remote = new Set<number>()

  constructor(private readonly send: (bytes: Buffer) => void) {}

  start(): void {
    for (const option of [BINARY, SGA, TTYPE, NAWS]) {
      this.local.add(option)
      this.send(Buffer.from([IAC, WILL, option]))
    }
    for (const option of [BINARY, ECHO, SGA]) {
      this.remote.add(option)
      this.send(Buffer.from([IAC, DO, option]))
    }
  }

  receive(bytes: Uint8Array): Buffer {
    const data: number[] = []
    for (const byte of bytes) {
      switch (this.state) {
        case 'data':
          if (byte === IAC) this.state = 'iac'
          else data.push(byte)
          break
        case 'iac':
          if (byte === IAC) {
            data.push(IAC)
            this.state = 'data'
          } else if (byte === DO || byte === DONT || byte === WILL || byte === WONT) {
            this.command = byte
            this.state = 'option'
          } else if (byte === SB) {
            this.sub = []
            this.state = 'sub'
          } else this.state = 'data'
          break
        case 'option':
          this.negotiate(this.command, byte)
          this.state = 'data'
          break
        case 'sub':
          if (byte === IAC) this.state = 'sub-iac'
          else this.sub.push(byte)
          if (this.sub.length > 1024) throw new Error('telnet subnegotiation too long')
          break
        case 'sub-iac':
          if (byte === SE) {
            if (this.sub[0] === TTYPE && this.sub[1] === 1 && this.local.has(TTYPE)) {
              this.send(Buffer.from([IAC, SB, TTYPE, 0, ...Buffer.from('xterm'), IAC, SE]))
            }
            this.state = 'data'
          } else {
            if (byte === IAC) this.sub.push(IAC)
            this.state = 'sub'
          }
          break
      }
    }
    return Buffer.from(data)
  }

  private negotiate(command: number, option: number): void {
    if (command === DO) {
      if ([BINARY, SGA, TTYPE, NAWS].includes(option)) {
        if (!this.local.has(option)) {
          this.local.add(option)
          this.send(Buffer.from([IAC, WILL, option]))
        }
        if (option === NAWS) this.send(Buffer.from([IAC, SB, NAWS, 0, 80, 0, 24, IAC, SE]))
      } else this.send(Buffer.from([IAC, WONT, option]))
    } else if (command === WILL) {
      if ([BINARY, ECHO, SGA].includes(option)) {
        if (!this.remote.has(option)) {
          this.remote.add(option)
          this.send(Buffer.from([IAC, DO, option]))
        }
      } else this.send(Buffer.from([IAC, DONT, option]))
    } else if (command === DONT) this.local.delete(option)
    else if (command === WONT) this.remote.delete(option)
  }
}

export function escapeTelnet(bytes: Uint8Array): Buffer {
  const result: number[] = []
  for (const byte of bytes) {
    result.push(byte)
    if (byte === IAC) result.push(IAC)
  }
  return Buffer.from(result)
}
