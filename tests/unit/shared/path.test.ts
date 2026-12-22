import { basename, dirname, joinPath, normalizePath, resolvePath } from '@fuku/shared';
import { describe, expect, it } from 'vitest';

describe('path helpers', () => {
  it('normalizes dots and duplicate slashes', () => {
    expect(normalizePath('/a//b/./c/../d')).toBe('/a/b/d');
    expect(normalizePath('')).toBe('/');
    expect(normalizePath('/../..')).toBe('/');
  });

  it('resolves relative and absolute paths against a cwd', () => {
    expect(resolvePath('/home/guest', 'notes')).toBe('/home/guest/notes');
    expect(resolvePath('/home/guest', '../..')).toBe('/');
    expect(resolvePath('/home/guest', '/etc')).toBe('/etc');
  });

  it('joins, dirnames and basenames', () => {
    expect(joinPath('/usr/bin', 'ls')).toBe('/usr/bin/ls');
    expect(dirname('/usr/bin/ls')).toBe('/usr/bin');
    expect(dirname('/ls')).toBe('/');
    expect(basename('/usr/bin/ls')).toBe('ls');
    expect(basename('/')).toBe('/');
  });
});
