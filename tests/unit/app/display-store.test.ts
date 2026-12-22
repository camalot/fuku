import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_DISPLAY, DisplayStore } from '../../../app/src/settings/display';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => void (data[k] = v),
    data,
  };
}

describe('DisplayStore', () => {
  it('defaults to green phosphor with CRT effects on', () => {
    expect(new DisplayStore().get()).toEqual(DEFAULT_DISPLAY);
    expect(DEFAULT_DISPLAY.theme).toBe('green');
  });

  it('persists updates and notifies subscribers', () => {
    const storage = memoryStorage();
    const store = new DisplayStore(storage);
    const listener = vi.fn();
    store.subscribe(listener);
    store.update({ theme: 'amber' });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(new DisplayStore(storage).get().theme).toBe('amber');
  });

  it('ignores corrupt or out-of-range stored values', () => {
    const bad = memoryStorage({ 'fuku.display': '{"theme":"hotpink","font":42,"crt":"yes"}' });
    expect(new DisplayStore(bad).get()).toEqual(DEFAULT_DISPLAY);
    const garbage = memoryStorage({ 'fuku.display': 'not json' });
    expect(new DisplayStore(garbage).get()).toEqual(DEFAULT_DISPLAY);
  });
});
