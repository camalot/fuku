import { describe, expect, it } from 'vitest';
import { createTestTerminal } from '../../helpers/harness';

describe('TerminalSession input handling', () => {
  it('navigates history with up/down and restores the draft', async () => {
    const t = await createTestTerminal();
    await t.run('echo one');
    await t.run('echo two');
    const { session } = t;

    session.setInput('draft');
    session.historyUp();
    expect(session.getSnapshot().inputValue).toBe('echo two');
    session.historyUp();
    expect(session.getSnapshot().inputValue).toBe('echo one');
    session.historyUp(); // already at the oldest
    expect(session.getSnapshot().inputValue).toBe('echo one');
    session.historyDown();
    session.historyDown();
    expect(session.getSnapshot().inputValue).toBe('draft');
  });

  it('searches command history backwards with Ctrl+R', async () => {
    const t = await createTestTerminal();
    await t.run('echo apple');
    await t.run('echo banana');
    await t.run('echo apricot');
    t.session.setInput('ap');
    t.session.historySearch();
    expect(t.session.getSnapshot().inputValue).toBe('echo apricot');
    t.session.historySearch();
    expect(t.session.getSnapshot().inputValue).toBe('echo apple');
  });

  it('completes on tab: single match, common prefix, and ambiguous listing', async () => {
    const t = await createTestTerminal();
    const { session } = t;

    session.setInput('hel');
    session.tab();
    expect(session.getSnapshot().inputValue).toBe('help ');

    session.setInput('cat /etc/');
    session.tab();
    // /etc has hostname, motd, os-release: no common prefix, so it lists them.
    expect(session.getSnapshot().inputValue).toBe('cat /etc/');
    expect(t.text()).toMatch(/\/etc\/hostname\s+\/etc\/motd\s+\/etc\/os-release/);

    session.setInput('ls /home/guest/R');
    session.tab();
    expect(session.getSnapshot().inputValue).toBe('ls /home/guest/README.txt ');
  });

  it('completes the word under the cursor', async () => {
    const t = await createTestTerminal();
    const line = 'cat /etc/motd';
    t.session.setInput(line);
    const cursor = line.indexOf('motd') + 2;
    expect(t.session.tab(cursor)).toBe(line.length + 1);
    expect(t.session.getSnapshot().inputValue).toBe('cat /etc/motd ');
  });

  it('Ctrl+C at the prompt discards the line', async () => {
    const t = await createTestTerminal();
    t.session.setInput('half typed');
    t.session.interrupt();
    expect(t.session.getSnapshot().inputValue).toBe('');
    expect(t.screen()).toContain('guest@fuku:~$ half typed^C');
    expect(t.session.getSnapshot().input).not.toBeNull();
  });

  it('Ctrl+C aborts an interactive program and returns to the shell', async () => {
    const t = await createTestTerminal();
    const { session } = t;
    await t.send('chat');
    expect(session.getSnapshot().input?.prompt).toBe('#lobby> ');

    session.interrupt();
    await session.whenPrompt();
    expect(session.getSnapshot().input?.prompt).toBe('guest@fuku:~$ ');
    await t.run('echo $?');
    expect(t.screen().at(-1)).toBe('130');
  });

  it('lets programs read lines (chat stub) and exit cleanly', async () => {
    const t = await createTestTerminal();
    const { session } = t;
    await t.send('chat');
    await t.send('hi there');
    await t.send('/quit');
    await session.whenPrompt();
    expect(t.text()).toContain('<guest> hi there');
  });

  it('does not echo secret input', async () => {
    const t = await createTestTerminal({
      commands: [
        {
          name: 'secret-test',
          summary: 'asks for a password',
          async run({ io }) {
            const secret = await io.readLine({ prompt: 'Password: ', secret: true });
            io.writeln(`got ${secret.length} chars`);
          },
        },
      ],
    });
    const { session } = t;
    await t.send('secret-test');
    expect(session.getSnapshot().input?.secret).toBe(true);
    await t.send('hunter2');
    await session.whenPrompt();
    expect(t.text()).not.toContain('hunter2');
    expect(t.text()).toContain('got 7 chars');
  });

  it('clear empties the screen', async () => {
    const t = await createTestTerminal();
    await t.run('echo noise');
    await t.run('clear');
    expect(t.text()).not.toContain('noise');
  });

  it('caps scrollback', async () => {
    const t = await createTestTerminal();
    await t.run('help');
    for (let i = 0; i < 60; i++) await t.run('help');
    expect(t.session.getSnapshot().lines.length).toBeLessThanOrEqual(2000);
  });
});
