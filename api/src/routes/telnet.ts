import { randomUUID } from 'node:crypto'
import { lookup } from 'node:dns'
import { Socket } from 'node:net'
import { isAllowedRemote, REMOTE_HOSTS, type TelnetConnectRequest, type TelnetHostsResponse } from '@fuku/shared'
import type { FastifyPluginAsync } from 'fastify'
import ipaddr from 'ipaddr.js'
import { escapeTelnet, TelnetProtocol } from '../telnet-protocol'

interface Session {
  host: string
  port: number
  ip: string
  attached: boolean
  expiry: ReturnType<typeof setTimeout>
}

export interface TelnetOptions {
  /** Injection point for tests; production always resolves and validates the allowlisted host. */
  openSocket?: (host: string, port: number) => Socket
}

const SESSION_WAIT_MS = 30_000
const CONNECT_MS = 15_000
const IDLE_MS = 5 * 60_000
const MAX_SESSION_MS = 30 * 60_000
const MAX_BUFFER = 256 * 1024
const MAX_SESSIONS = 100
const RATE_WINDOW_MS = 60_000
const MAX_IP_ATTEMPTS = 5
const MAX_GLOBAL_ATTEMPTS = 300
const MAX_RATE_CLIENTS = 4096

function openPublicSocket(host: string, port: number): Socket {
  const socket = new Socket()
  lookup(host, { all: true }, (error, addresses) => {
    if (socket.destroyed) return
    if (error) {
      socket.destroy(error)
      return
    }
    const address = addresses.find(({ address: value }) => ipaddr.process(value).range() === 'unicast')
    if (!address) {
      socket.destroy(new Error('host did not resolve to a public address'))
      return
    }
    socket.connect(port, address.address)
  })
  return socket
}

function sameOrigin(origin: string | undefined, host: string | undefined): boolean {
  if (!origin || !host) return false
  try {
    const parsed = new URL(origin)
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.host === host
  } catch {
    return false
  }
}

export const telnetRoutes: FastifyPluginAsync<TelnetOptions> = async (app, options) => {
  const sessions = new Map<string, Session>()
  const attempts = new Map<string, { count: number; expires: number }>()
  let globalAttempts = 0
  let globalExpires = 0
  const openSocket = options.openSocket ?? openPublicSocket

  app.addHook('onClose', async () => {
    for (const session of sessions.values()) clearTimeout(session.expiry)
    sessions.clear()
  })

  app.get('/telnet/hosts', async (): Promise<TelnetHostsResponse> => ({ hosts: [...REMOTE_HOSTS] }))

  app.post<{ Body: TelnetConnectRequest }>(
    '/telnet/sessions',
    {
      schema: {
        body: {
          type: 'object',
          required: ['host', 'port'],
          additionalProperties: false,
          properties: {
            host: { type: 'string', minLength: 1, maxLength: 253 },
            port: { type: 'integer', minimum: 1, maximum: 65535 },
          },
        },
      },
    },
    async (request, reply) => {
      const { host, port } = request.body
      if (!isAllowedRemote(host, port)) {
        return reply.code(403).send({ error: 'host_not_allowed', message: `${host}:${port} is not on the allowlist` })
      }
      if (sessions.size >= MAX_SESSIONS || [...sessions.values()].some(session => session.ip === request.ip)) {
        return reply.code(429).send({ error: 'session_limit', message: 'Telnet session limit reached' })
      }
      const now = Date.now()
      if (now >= globalExpires) {
        globalAttempts = 0
        globalExpires = now + RATE_WINDOW_MS
      }
      for (const [ip, entry] of attempts) {
        if (now >= entry.expires) attempts.delete(ip)
      }
      const entry = attempts.get(request.ip)
      if (
        globalAttempts >= MAX_GLOBAL_ATTEMPTS ||
        (entry?.count ?? 0) >= MAX_IP_ATTEMPTS ||
        (!entry && attempts.size >= MAX_RATE_CLIENTS)
      ) {
        return reply.code(429).send({ error: 'rate_limit', message: 'Telnet connection rate limit reached' })
      }
      if (entry) entry.count++
      else attempts.set(request.ip, { count: 1, expires: now + RATE_WINDOW_MS })
      globalAttempts++
      const sessionId = randomUUID()
      const expiry = setTimeout(() => sessions.delete(sessionId), SESSION_WAIT_MS)
      expiry.unref()
      sessions.set(sessionId, { host, port, ip: request.ip, attached: false, expiry })
      return { sessionId, wsUrl: `/api/telnet/sessions/${sessionId}/ws` }
    },
  )

  app.get<{ Params: { id: string } }>('/telnet/sessions/:id/ws', { websocket: true }, (ws, request) => {
    const session = sessions.get(request.params.id)
    if (
      !session ||
      session.attached ||
      session.ip !== request.ip ||
      !sameOrigin(request.headers.origin, request.headers.host)
    ) {
      ws.close(1008, 'Invalid session or origin')
      return
    }
    session.attached = true
    clearTimeout(session.expiry)

    const tcp = openSocket(session.host, session.port)
    let connected = false
    let closed = false
    let queued = 0
    const pending: Buffer[] = []
    let inbound = 0
    let outbound = 0
    let windowStart = Date.now()
    const allowed = (size: number, direction: 'in' | 'out'): boolean => {
      if (Date.now() - windowStart >= 1000) {
        windowStart = Date.now()
        inbound = 0
        outbound = 0
      }
      if (direction === 'in') inbound += size
      else outbound += size
      return inbound <= 64 * 1024 && outbound <= 512 * 1024
    }
    let idle = setTimeout(() => close(1000, 'Idle timeout'), IDLE_MS)
    const touch = (): void => {
      clearTimeout(idle)
      idle = setTimeout(() => close(1000, 'Idle timeout'), IDLE_MS)
    }
    const connectTimeout = setTimeout(() => close(1011, 'Connection timed out'), CONNECT_MS)
    const lifetime = setTimeout(() => close(1000, 'Session time limit'), MAX_SESSION_MS)
    const close = (code: number, reason: string): void => {
      if (closed) return
      closed = true
      clearTimeout(connectTimeout)
      clearTimeout(idle)
      clearTimeout(lifetime)
      sessions.delete(request.params.id)
      tcp.destroy()
      if (ws.readyState === ws.OPEN) ws.close(code, reason)
    }
    const protocol = new TelnetProtocol(bytes => tcp.write(bytes))
    tcp.on('connect', () => {
      connected = true
      clearTimeout(connectTimeout)
      protocol.start()
      for (const bytes of pending) tcp.write(bytes)
      pending.length = 0
      queued = 0
    })
    tcp.on('data', bytes => {
      const chunk = typeof bytes === 'string' ? Buffer.from(bytes) : bytes
      touch()
      if (!allowed(chunk.length, 'out')) {
        close(1009, 'Output limit exceeded')
        return
      }
      try {
        const data = protocol.receive(chunk)
        if (ws.bufferedAmount + data.length > MAX_BUFFER) {
          close(1009, 'Output limit exceeded')
        } else if (data.length) ws.send(data)
      } catch (error) {
        request.log.warn({ err: error }, 'Invalid telnet stream')
        close(1002, 'Invalid telnet stream')
      }
    })
    tcp.on('error', error => {
      request.log.warn({ err: error }, 'Telnet connection failed')
      close(1011, 'Remote connection failed')
    })
    tcp.on('close', () => close(1000, 'Remote connection closed'))
    ws.on('message', (message, binary) => {
      touch()
      const bytes = Buffer.isBuffer(message)
        ? message
        : Buffer.concat(Array.isArray(message) ? message : [Buffer.from(message)])
      const escaped = escapeTelnet(bytes)
      if (!binary || !allowed(bytes.length, 'in') || tcp.writableLength + queued + escaped.length > MAX_BUFFER) {
        close(1009, 'Input limit exceeded')
        return
      }
      if (connected) tcp.write(escaped)
      else {
        pending.push(escaped)
        queued += escaped.length
      }
    })
    ws.on('error', error => {
      request.log.warn({ err: error }, 'Telnet WebSocket failed')
      close(1011, 'WebSocket failed')
    })
    ws.on('close', () => close(1000, 'Client disconnected'))
  })
}
