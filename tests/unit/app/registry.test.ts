import { describe, expect, it } from 'vitest';
import { createRegistry, defaultCommands } from '../../../app/src/commands';
import { CommandRegistry } from '../../../app/src/terminal/registry';

describe('CommandRegistry', () => {
  it('rejects duplicate and invalid names', () => {
    const registry = new CommandRegistry().register({ name: 'foo', summary: '', run() {} });
    expect(() => registry.register({ name: 'foo', summary: '', run() {} })).toThrow(/already/);
    expect(() => registry.register({ name: 'Bad Name', summary: '', run() {} })).toThrow(/Invalid/);
  });

  it('lets extra commands be registered alongside the defaults', () => {
    const registry = createRegistry([{ name: 'extra', summary: 'x', run() {} }]);
    expect(registry.has('extra')).toBe(true);
    expect(registry.has('ls')).toBe(true);
  });

  it('ships commands that all have summaries and unique names', () => {
    const names = defaultCommands.map((c) => c.name);
    expect(new Set(names).size).toBe(names.length);
    for (const c of defaultCommands) expect(c.summary.length, c.name).toBeGreaterThan(0);
  });
});
