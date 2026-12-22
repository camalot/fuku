import { findRemoteHost, REMOTE_HOSTS, type RemoteHost } from '@fuku/shared'
import { ApiError } from '../api/client'
import { AbortError } from '../terminal/abort'
import { decodeCp437, encodeCp437 } from '../terminal/encoding'
import type { Command, CommandContext } from '../terminal/types'
import { reportApiError } from './util'

export const motd: Command = {
  name: 'motd',
  summary: 'Show the message of the day (fetched from the API)',
  category: 'system',
  install: '/usr/bin',
  async run({ io, api }) {
    try {
      const { motd: text } = await api.motd()
      io.write(text.endsWith('\n') ? text : `${text}\n`)
      return 0
    } catch (err) {
      return reportApiError(io, 'motd', err)
    }
  },
}

export const status: Command = {
  name: 'status',
  summary: 'Check the health of the fuku API',
  category: 'system',
  install: '/usr/bin',
  async run({ io, api }) {
    try {
      const health = await api.health()
      io.writeln(`${health.service} ${health.version}: ${health.status} (up ${health.uptimeSeconds}s)`)
      return 0
    } catch (err) {
      return reportApiError(io, 'status', err)
    }
  },
}

export async function connectTelnet(
  ctx: Pick<CommandContext, 'io' | 'api' | 'signal'>,
  host: RemoteHost,
): Promise<number> {
  const { io, api, signal } = ctx
  io.writeln(`Trying ${host.host}:${host.port}...`)
  try {
    const { wsUrl } = await api.telnetConnect({ host: host.host, port: host.port })
    if (signal.aborted) throw new AbortError()
    const url = new URL(wsUrl, window.location.href)
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
    const screen = io.openScreen()
    try {
      return await new Promise<number>((resolve, reject) => {
        const socket = new WebSocket(url)
        socket.binaryType = 'arraybuffer'
        const decoder = new TextDecoder()
        const encoder = new TextEncoder()
        let finished = false
        let localClose = false
        const finish = (error?: Error, code = 0): void => {
          if (finished) return
          finished = true
          signal.removeEventListener('abort', onAbort)
          unsubscribe()
          if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) socket.close()
          if (error) reject(error)
          else resolve(code)
        }
        const onAbort = (): void => finish(new AbortError())
        const unsubscribe = screen.onInput(text => {
          if (text.includes('\x1d')) {
            localClose = true
            finish()
            return
          }
          if (socket.readyState !== WebSocket.OPEN) return
          const input = text.replace(/\r(?!\n)/g, '\r\n')
          const bytes = host.encoding === 'cp437' ? encodeCp437(input) : encoder.encode(input)
          if (!bytes) {
            screen.write('\r\n[Character unavailable in CP437]\r\n')
            return
          }
          if (socket.bufferedAmount + bytes.length > 256 * 1024) {
            finish(new Error('Telnet input buffer limit exceeded'))
            return
          }
          for (let offset = 0; offset < bytes.length; offset += 16 * 1024) {
            socket.send(bytes.subarray(offset, offset + 16 * 1024))
          }
        })
        signal.addEventListener('abort', onAbort, { once: true })
        if (signal.aborted) {
          onAbort()
          return
        }
        socket.onopen = () => screen.write('Connecting... Press Ctrl+] to disconnect.\r\n')
        socket.onmessage = event => {
          if (!(event.data instanceof ArrayBuffer)) {
            finish(new Error('Invalid data from telnet bridge'))
            return
          }
          try {
            const bytes = new Uint8Array(event.data)
            screen.write(host.encoding === 'cp437' ? decodeCp437(bytes) : decoder.decode(bytes, { stream: true }))
          } catch (error) {
            finish(error instanceof Error ? error : new Error('Terminal output failed'))
          }
        }
        socket.onerror = () => finish(new Error('Telnet bridge connection failed'))
        socket.onclose = event => {
          if (!localClose && event.code !== 1000) finish(new Error(event.reason || 'Telnet bridge disconnected'))
          else finish()
        }
      })
    } finally {
      screen.close()
      io.writeln('Connection closed.', 'dim')
    }
  } catch (err) {
    if (err instanceof AbortError) throw err
    if (err instanceof ApiError && err.status === 403) {
      io.error(`telnet: ${host.host}:${host.port} is not on the allowlist`)
      return 1
    }
    return reportApiError(io, 'telnet', err)
  }
}

export const telnet: Command = {
  name: 'telnet',
  summary: 'Connect to a remote BBS, MUD or telnet host',
  usage: 'telnet [id|host] [port]',
  category: 'network',
  install: '/usr/bin',
  async run(ctx) {
    const { args, io, api } = ctx
    const [target, portArg] = args

    if (!target) {
      try {
        const { hosts } = await api.telnetHosts()
        io.writeln('Known hosts:', 'bright')
        const width = Math.max(...hosts.map(h => h.id.length))
        for (const h of hosts) {
          io.writeln(`  ${h.id.padEnd(width)}  ${`${h.host}:${h.port}`.padEnd(26)} [${h.kind}] ${h.description}`)
        }
        io.writeln()
        io.writeln('Connect with: telnet <id>', 'dim')
        return 0
      } catch (err) {
        return reportApiError(io, 'telnet', err)
      }
    }

    const port = portArg === undefined ? undefined : Number(portArg)
    if (port !== undefined && (!Number.isInteger(port) || port < 1 || port > 65535)) {
      io.error(`telnet: invalid port: ${portArg}`)
      return 2
    }
    const known = findRemoteHost(target)
    const host: RemoteHost = known
      ? { ...known, port: port ?? known.port }
      : {
          id: target,
          name: target,
          host: target,
          port: port ?? 23,
          kind: 'telnet',
          description: '',
        }
    return connectTelnet(ctx, host)
  },
}

/**
 * A shortcut command that just launches a telnet connection, e.g. `telehack`.
 * To add one, add the host to REMOTE_HOSTS in @fuku/shared - it is picked up below.
 */
export function createTelnetWrapper(host: RemoteHost): Command {
  return {
    name: host.id,
    summary: `Connect to ${host.name} (${host.host}:${host.port})`,
    category: 'games',
    install: '/usr/games',
    run: ctx => connectTelnet(ctx, host),
  }
}

export const telnetWrappers: Command[] = REMOTE_HOSTS.map(createTelnetWrapper)
