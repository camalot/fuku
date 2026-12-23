import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import packageJson from '../../package.json' with { type: 'json' }
import { buildServer } from '../../api/src/server'

let app: Awaited<ReturnType<typeof buildServer>>

beforeAll(async () => {
  app = await buildServer()
})
afterAll(async () => {
  await app.close()
})

describe('GET /api/health', () => {
  it('reports ok', async () => {
    const res = await app.inject('/api/health')
    expect(res.statusCode).toBe(200)
    expect(res.json()).toMatchObject({ status: 'ok', service: 'fuku-api', version: packageJson.version })
  })
})

describe('static frontend', () => {
  let staticDir: string
  let staticApp: Awaited<ReturnType<typeof buildServer>>

  beforeAll(async () => {
    staticDir = await mkdtemp(join(tmpdir(), 'fuku-static-'))
    await writeFile(join(staticDir, 'index.html'), '<!doctype html><title>fuku</title>')
    await writeFile(join(staticDir, 'app.js'), 'console.log("fuku");')
    staticApp = await buildServer({}, staticDir)
  })

  afterAll(async () => {
    await staticApp.close()
    await rm(staticDir, { recursive: true, force: true })
  })

  it('serves the frontend and its assets alongside the API', async () => {
    expect((await staticApp.inject('/')).body).toContain('<title>fuku</title>')
    expect((await staticApp.inject('/app.js')).body).toContain('console.log')
    expect((await staticApp.inject('/api/health')).json()).toMatchObject({ status: 'ok' })
  })

  it('returns 404 for missing assets and API routes', async () => {
    expect((await staticApp.inject('/missing.js')).statusCode).toBe(404)
    expect((await staticApp.inject('/api/missing')).statusCode).toBe(404)
  })

  it('rejects an invalid static directory', async () => {
    await expect(buildServer({}, join(staticDir, 'missing'))).rejects.toThrow()
    await expect(buildServer({}, join(staticDir, 'index.html'))).rejects.toThrow(
      'Static frontend path is not a directory',
    )
  })
})

describe('filesystem routes', () => {
  it('serves the filesystem image', async () => {
    const res = await app.inject('/api/fs/tree')
    expect(res.statusCode).toBe(200)
    const { root } = res.json()
    expect(root.type).toBe('dir')
    expect(Object.keys(root.children)).toEqual(expect.arrayContaining(['bin', 'etc', 'usr', 'home']))
  })

  it('serves the motd', async () => {
    const res = await app.inject('/api/motd')
    expect(res.json().motd).toContain('fuku.io')
  })
})

describe('telnet routes', () => {
  it('lists the allowlisted hosts', async () => {
    const res = await app.inject('/api/telnet/hosts')
    const ids = res.json().hosts.map((h: { id: string }) => h.id)
    expect(ids).toEqual(expect.arrayContaining(['telehack', 'mystic-anet', 'batmud']))
  })

  it('refuses hosts that are not on the allowlist', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/telnet/sessions',
      payload: { host: 'internal.example', port: 23 },
    })
    expect(res.statusCode).toBe(403)
    expect(res.json().error).toBe('host_not_allowed')
  })

  it('creates a short-lived ticket for an allowed host', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/telnet/sessions',
      payload: { host: 'telehack.com', port: 23 },
    })
    expect(res.statusCode).toBe(200)
    expect(res.json().wsUrl).toMatch(/^\/api\/telnet\/sessions\/[^/]+\/ws$/)
    const duplicate = await app.inject({
      method: 'POST',
      url: '/api/telnet/sessions',
      payload: { host: 'telehack.com', port: 23 },
    })
    expect(duplicate.statusCode).toBe(429)
  })

  it('validates the request body', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/telnet/sessions',
      payload: { host: 'telehack.com', port: 'x' },
    })
    expect(res.statusCode).toBe(400)
  })
})

describe('chat routes (stub)', () => {
  it('lists the lobby', async () => {
    const res = await app.inject('/api/chat/rooms')
    expect(res.json().rooms[0].id).toBe('lobby')
  })
})
