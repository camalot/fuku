import type { VfsDir } from './fs/vfs'
import type { RemoteHost } from './remote-hosts'

/** Wire types for the HTTP API. Every route under /api uses these. */

export interface HealthResponse {
  status: 'ok'
  service: 'fuku-api'
  version: string
  uptimeSeconds: number
}

export interface MotdResponse {
  motd: string
}

export interface FsTreeResponse {
  root: VfsDir
}

export interface TelnetHostsResponse {
  hosts: RemoteHost[]
}

export interface TelnetConnectRequest {
  host: string
  port: number
}

/** A short-lived, single-use ticket for the telnet WebSocket. */
export interface TelnetSessionResponse {
  sessionId: string
  /** WebSocket URL to attach to for the byte stream. */
  wsUrl: string
}

/** Standard error body for every non-2xx response. */
export interface ApiErrorBody {
  error: string
  message: string
  /** Path to the doc describing a stubbed feature, when relevant. */
  doc?: string
}
