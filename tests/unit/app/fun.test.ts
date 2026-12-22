import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestTerminal } from '../../helpers/harness';

afterEach(() => vi.restoreAllMocks());

async function waitForInput(
  terminal: Awaited<ReturnType<typeof createTestTerminal>>,
  prompt: string,
): Promise<void> {
  for (let attempt = 0; attempt < 1000; attempt++) {
    if (terminal.session.getSnapshot().input?.prompt === prompt) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`Timed out waiting for prompt: ${prompt}`);
}

describe('interactive fun commands', () => {
  it('runs the matrix animation until Ctrl+C', async () => {
    const t = await createTestTerminal();
    await t.send('matrix');
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(t.session.shell.isRunning()).toBe(true);
    t.session.interrupt();
    await t.session.whenPrompt();
    expect(t.session.shell.env['?']).toBe('130');
  });

  it('runs the staged neo scene and cancels its timed pause', async () => {
    const t = await createTestTerminal();
    await t.send('neo');
    await waitForInput(t, 'Press Ctrl+X, or type X and press Enter: ');
    await t.send('x');
    await waitForInput(t, 'Type ESC and press Enter (1/3): ');
    await t.send('esc');
    await waitForInput(t, 'Type ESC and press Enter (2/3): ');
    await t.send('esc');
    await waitForInput(t, 'Type ESC and press Enter (3/3): ');
    await t.send('esc');
    t.session.interrupt();
    await t.session.whenPrompt();
    expect(t.session.shell.env['?']).toBe('130');
  });

  it('can interrupt the otv scene during its pause', async () => {
    const t = await createTestTerminal();
    await t.send('otv');
    await new Promise((resolve) => setTimeout(resolve, 100));
    t.session.interrupt();
    await t.session.whenPrompt();
    expect(t.session.shell.env['?']).toBe('130');
  });

  it('plays the computer interview and number mini-game', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.6);
    const t = await createTestTerminal();
    await t.send('joshua');
    await waitForInput(t, '> ');
    await t.send('hello');
    await waitForInput(t, '> ');
    await t.send('good');
    await waitForInput(t, '> ');
    await t.send('I changed it');
    await waitForInput(t, '> ');
    await t.send('yes');
    await waitForInput(t, 'TRY 1/5> ');
    await t.send('7');
    await t.session.whenPrompt();
    expect(t.text()).toContain('YOU SOLVED IT. NICE WORK.');
  }, 10_000);

  it('shows the cookie scene until the expected response', async () => {
    const t = await createTestTerminal();
    await t.send('cookie');
    await waitForInput(t, 'Type cookie and press Enter to return: ');
    expect(t.text()).toContain('A WARM COOKIE APPEARS ON YOUR TERMINAL.');
    expect(t.text()).toContain('################');
    await t.send('cookie');
    await t.session.whenPrompt();
    expect(t.session.shell.env['?']).toBe('0');
  });
});
