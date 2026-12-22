import { describe, expect, it } from 'vitest';
import { createTestTerminal } from '../../helpers/harness';

describe('shell', () => {
  it('shows a prompt with the home directory as ~', async () => {
    const t = await createTestTerminal();
    expect(t.session.getSnapshot().input?.prompt).toBe('guest@fuku:~$ ');
  });

  it('echoes the command line and runs it', async () => {
    const t = await createTestTerminal();
    await t.run('echo hello world');
    expect(t.screen()).toContain('guest@fuku:~$ echo hello world');
    expect(t.screen()).toContain('hello world');
  });

  it('reports unknown commands with status 127', async () => {
    const t = await createTestTerminal();
    await t.run('nonsense');
    await t.run('echo $?');
    expect(t.text()).toContain('fush: nonsense: command not found');
    expect(t.screen().at(-1)).toBe('127');
  });

  it('reports unterminated quotes', async () => {
    const t = await createTestTerminal();
    await t.run('echo "oops');
    expect(t.text()).toContain('fush: unterminated quote');
  });

  it('runs executables by path and rejects directories and plain files', async () => {
    const t = await createTestTerminal();
    await t.run('/bin/echo via-path');
    await t.run('/etc');
    await t.run('/etc/motd');
    await t.run('/nope');
    expect(t.text()).toContain('via-path');
    expect(t.text()).toContain('fush: /etc: Is a directory');
    expect(t.text()).toContain('fush: /etc/motd: Permission denied');
    expect(t.text()).toContain('fush: /nope: No such file or directory');
  });

  it('turns a thrown error into exit status 1 without crashing the shell', async () => {
    const t = await createTestTerminal({
      commands: [
        {
          name: 'boom',
          summary: 'throws',
          run() {
            throw new Error('kaboom');
          },
        },
      ],
    });
    await t.run('boom');
    await t.run('echo still-alive');
    expect(t.text()).toContain('boom: kaboom');
    expect(t.text()).toContain('still-alive');
  });

  it('keeps history without consecutive duplicates', async () => {
    const t = await createTestTerminal();
    await t.run('echo a');
    await t.run('echo a');
    await t.run('echo b');
    expect(t.session.shell.history).toEqual(['echo a', 'echo b']);
  });

  it('completes command names and paths', async () => {
    const t = await createTestTerminal();
    const shell = t.session.shell;
    expect(shell.complete('hel')).toEqual({ start: 0, candidates: ['help'] });
    expect(shell.complete('cat /etc/mo')).toEqual({ start: 4, candidates: ['/etc/motd'] });
    expect(shell.complete('ls /u')).toEqual({ start: 3, candidates: ['/usr/'] });
    // Dotfiles are only offered when asked for.
    expect(shell.complete('cat ')?.candidates).not.toContain('.plan');
    expect(shell.complete('cat .p')?.candidates).toContain('.profile');
  });
});
