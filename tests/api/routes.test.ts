import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildServer } from '../../api/src/server';

let app: Awaited<ReturnType<typeof buildServer>>;

beforeAll(async () => {
  app = await buildServer();
});
afterAll(async () => {
  await app.close();
});

describe('GET /api/health', () => {
  it('reports ok', async () => {
    const res = await app.inject('/api/health');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ status: 'ok', service: 'fuku-api' });
  });
});

describe('filesystem routes', () => {
  it('serves the filesystem image', async () => {
    const res = await app.inject('/api/fs/tree');
    expect(res.statusCode).toBe(200);
    const { root } = res.json();
    expect(root.type).toBe('dir');
    expect(Object.keys(root.children)).toEqual(
      expect.arrayContaining(['bin', 'etc', 'usr', 'home']),
    );
  });

  it('serves the motd', async () => {
    const res = await app.inject('/api/motd');
    expect(res.json().motd).toContain('fuku.io');
  });
});

describe('telnet routes', () => {
  it('lists the allowlisted hosts', async () => {
    const res = await app.inject('/api/telnet/hosts');
    const ids = res.json().hosts.map((h: { id: string }) => h.id);
    expect(ids).toEqual(expect.arrayContaining(['telehack', 'mystic-anet', 'batmud']));
  });

  it('refuses hosts that are not on the allowlist', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/telnet/sessions',
      payload: { host: 'internal.example', port: 23 },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toBe('host_not_allowed');
  });

  it('answers 501 for an allowed host until the bridge exists', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/telnet/sessions',
      payload: { host: 'telehack.com', port: 23 },
    });
    expect(res.statusCode).toBe(501);
    expect(res.json().doc).toBe('docs/deferred/telnet-bridge.md');
  });

  it('validates the request body', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/telnet/sessions',
      payload: { host: 'telehack.com', port: 'x' },
    });
    expect(res.statusCode).toBe(400);
  });
});

describe('chat routes (stub)', () => {
  it('lists the lobby', async () => {
    const res = await app.inject('/api/chat/rooms');
    expect(res.json().rooms[0].id).toBe('lobby');
  });
});
