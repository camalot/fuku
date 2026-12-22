import { once } from 'node:events'
import { createServer, connect, type Socket } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import WebSocket from 'ws'
import { buildServer } from '../../api/src/server'

describe('Telnet relay', () => {
  const peers = new Set<Socket>()
  const fake = createServer(socket => {
    peers.add(socket)
    socket.once('close', () => peers.delete(socket))
    socket.write(Buffer.from([255, 251, 3, 27, 91, 51, 49, 109, 0xda]))
  })
  let app: Awaited<ReturnType<typeof buildServer>>
  let base: string
  let fakePort: number
  let target = ''

  beforeAll(async () => {
    fake.listen(0, '127.0.0.1')
    await once(fake, 'listening')
    const address = fake.address()
    if (!address || typeof address === 'string') throw new Error('fake server did not listen')
    fakePort = address.port
    app = await buildServer({}, undefined, {
      openSocket: (host, port) => {
        target = `${host}:${port}`
        return connect(fakePort, '127.0.0.1')
      },
    })
    base = await app.listen({ port: 0, host: '127.0.0.1' })
  })

  afterAll(async () => {
    for (const peer of peers) peer.destroy()
    await app.close()
    fake.close()
  })

  it('enforces origin and one-use tickets, then relays terminal bytes in both directions', async () => {
    const response = await fetch(`${base}/api/telnet/sessions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ host: 'telehack.com', port: 23 }),
    })
    expect(response.status).toBe(200)
    const { wsUrl } = (await response.json()) as { wsUrl: string }
    const address = `${base.replace('http:', 'ws:')}${wsUrl}`
    const bad = new WebSocket(address, { origin: 'https://other.example' })
    const [badCode] = await once(bad, 'close')
    expect(badCode).toBe(1008)
    expect(target).toBe('')

    const ws = new WebSocket(address, { origin: base })
    const output = once(ws, 'message')
    await once(ws, 'open')
    const [message] = await output
    expect(message).toEqual(Buffer.from([27, 91, 51, 49, 109, 0xda]))
    expect(target).toBe('telehack.com:23')

    const replay = new WebSocket(address, { origin: base })
    const [replayCode] = await once(replay, 'close')
    expect(replayCode).toBe(1008)

    const peer = [...peers][0]
    if (!peer) throw new Error('fake Telnet peer missing')
    const input = new Promise<Buffer>(resolve => {
      let received = Buffer.alloc(0)
      peer.on('data', chunk => {
        received = Buffer.concat([received, typeof chunk === 'string' ? Buffer.from(chunk) : chunk])
        if (received.includes(Buffer.from([65, 255, 255, 66]))) resolve(received)
      })
    })
    ws.send(Buffer.from([65, 255, 66]))
    expect(await input).toContain(255)
    ws.close()
    await once(ws, 'close')

    for (let i = 0; i < 4; i++) {
      const nextResponse = await fetch(`${base}/api/telnet/sessions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ host: 'telehack.com', port: 23 }),
      })
      expect(nextResponse.status).toBe(200)
      const nextTicket = (await nextResponse.json()) as { wsUrl: string }
      const next = new WebSocket(`${base.replace('http:', 'ws:')}${nextTicket.wsUrl}`, { origin: base })
      await once(next, 'open')
      next.close()
      await once(next, 'close')
    }
    const limited = await fetch(`${base}/api/telnet/sessions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ host: 'telehack.com', port: 23 }),
    })
    expect(limited.status).toBe(429)
    expect((await limited.json()).error).toBe('rate_limit')
  })
})
