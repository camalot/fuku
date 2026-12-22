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
    await t.run('nonsense; echo $?');
    expect(t.screen().at(-1)).toBe('127');
  });

  it('reports unterminated quotes', async () => {
    const t = await createTestTerminal();
    await t.run('echo "oops');
    expect(t.text()).toContain('fush: unterminated quote');
  });

  it('runs command lists, conditionals, pipelines and input redirects', async () => {
    const t = await createTestTerminal();
    await t.run('echo piped | cat');
    expect(t.screen().at(-1)).toBe('piped');

    await t.run('nonsense && echo skipped || cat < /etc/hostname');
    expect(t.screen().at(-1)).toBe('fuku');
    expect(t.screen().filter((line) => line === 'skipped')).toHaveLength(0);

    await t.run('echo first; echo second');
    expect(t.screen().slice(-2)).toEqual(['first', 'second']);
  });

  it('defers output redirects until filesystem writes are supported', async () => {
    const t = await createTestTerminal();
    await t.run('echo no > /tmp/out');
    await t.run("alias write='echo no > /tmp/alias-out'");
    await t.run('write');
    expect(t.text()).toContain('redirection requires writable filesystem support');
    expect(t.session.shell.vfs.exists('/tmp/out')).toBe(false);
    expect(t.session.shell.vfs.exists('/tmp/alias-out')).toBe(false);
  });

  it('expands virtual filesystem globs and supports environment builtins and aliases', async () => {
    const t = await createTestTerminal();
    await t.run('echo *.txt');
    expect(t.screen().at(-1)).toBe('README.txt');
    await t.run('echo "*.txt"');
    expect(t.screen().at(-1)).toBe('*.txt');
    await t.run('export GREETING=hello');
    await t.run('echo $GREETING');
    expect(t.screen().at(-1)).toBe('hello');
    await t.run('export GREETING=again; echo $GREETING');
    expect(t.screen().at(-1)).toBe('again');
    await t.run("alias hi='echo hello'");
    await t.run('hi world');
    expect(t.screen().at(-1)).toBe('hello world');
    await t.run('unset GREETING');
    await t.run('echo $GREETING');
    expect(t.screen().at(-1)).toBe('');
  });

  it('runs source scripts in the current shell environment', async () => {
    const t = await createTestTerminal();
    t.session.shell.vfs.writeFile(
      '/home/guest/profile-test.sh',
      'export FROM_PROFILE=loaded\nalias hi="echo loaded"\n',
    );
    await t.run('source profile-test.sh');
    expect(t.session.shell.env.FROM_PROFILE).toBe('loaded');
    await t.run('hi');
    expect(t.screen().at(-1)).toBe('loaded');
    await t.run('sh profile-test.sh');
    expect(t.session.shell.env.FROM_PROFILE).toBe('loaded');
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
