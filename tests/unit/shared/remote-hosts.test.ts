import { findRemoteHost, isAllowedRemote, REMOTE_HOSTS } from '@fuku/shared';
import { describe, expect, it } from 'vitest';

describe('remote hosts', () => {
  it('finds hosts by id or hostname, case-insensitively', () => {
    expect(findRemoteHost('telehack')?.host).toBe('telehack.com');
    expect(findRemoteHost('BATMUD.BAT.ORG')?.id).toBe('batmud');
    expect(findRemoteHost('example.com')).toBeUndefined();
  });

  it('only allows exact host:port pairs from the list', () => {
    expect(isAllowedRemote('batmud.bat.org', 23)).toBe(true);
    expect(isAllowedRemote('batmud.bat.org', 2323)).toBe(false);
    expect(isAllowedRemote('evil.example', 23)).toBe(false);
  });

  it('has unique ids that are valid command names', () => {
    const ids = REMOTE_HOSTS.map((h) => h.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z][a-z0-9._-]*$/);
  });
});
