import type { Command } from '../terminal/types';

const PRINT_RE = /^(?:PRINT|\?)\s+"(.*)"\s*$/i;

/**
 * STUB BASIC interpreter: immediate-mode `PRINT "text"` only.
 * Line numbers, variables, GOTO, FOR/NEXT, INPUT etc. are described in
 * docs/deferred/basic-interpreter.md.
 */
export const basic: Command = {
  name: 'basic',
  summary: 'A BASIC interpreter (stub: PRINT only)',
  category: 'games',
  install: '/usr/bin',
  async run({ io }) {
    io.writeln('FUKU BASIC V0.0 (STUB)', 'bright');
    io.writeln('64K RAM SYSTEM  38911 BASIC BYTES FREE');
    io.writeln('TYPE BYE TO LEAVE.', 'dim');
    for (;;) {
      io.writeln('READY.');
      const line = (await io.readLine()).trim();
      if (!line) continue;
      if (/^bye$/i.test(line)) return 0;
      const match = PRINT_RE.exec(line);
      if (match) io.writeln(match[1] ?? '');
      else io.error('?SYNTAX ERROR');
    }
  },
};
