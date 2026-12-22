import type { Command } from '../terminal/types';

/**
 * STUB chat client. It runs as an interactive program (a readLine loop) to show the
 * shape; messages only echo locally. Real multi-user chat is described in
 * docs/deferred/chat.md and uses the protocol in @fuku/shared (chat.ts).
 */
export const chat: Command = {
  name: 'chat',
  summary: 'Join the chat room (stub: local echo only)',
  category: 'network',
  install: '/usr/local/bin',
  async run({ io, shell }) {
    io.writeln('FUKU CHAT (stub) - you are alone here; messages only echo locally.', 'dim');
    io.writeln('Live multi-user chat: see docs/deferred/chat.md. Type /quit to leave.', 'dim');
    for (;;) {
      const line = (await io.readLine({ prompt: '#lobby> ' })).trim();
      if (line === '/quit') return 0;
      if (line) io.writeln(`<${shell.user}> ${line}`);
    }
  },
};
