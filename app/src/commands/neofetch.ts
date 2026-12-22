import { SITE } from '@fuku/shared';
import type { Command } from '../terminal/types';

const LOGO = [
  '███████╗██╗   ██╗██╗  ██╗██╗   ██╗',
  '██╔════╝██║   ██║██║ ██╔╝██║   ██║',
  '█████╗  ██║   ██║█████╔╝ ██║   ██║',
  '██╔══╝  ██║   ██║██╔═██╗ ██║   ██║',
  '██║     ╚██████╔╝██║  ██╗╚██████╔╝',
  '╚═╝      ╚═════╝ ╚═╝  ╚═╝ ╚═════╝',
];

export const neofetch: Command = {
  name: 'neofetch',
  summary: 'Show system information, with a logo',
  category: 'system',
  install: '/usr/local/bin',
  run({ io, shell, display }) {
    const info = [
      `${shell.user}@${shell.hostname}`,
      '-'.repeat(shell.user.length + shell.hostname.length + 1),
      `OS:     FUKU/OS ${SITE.version}`,
      'Shell:  fush',
      `Theme:  ${display.get().theme}`,
      `Font:   ${display.get().font}`,
    ];
    const width = Math.max(...LOGO.map((l) => l.length));
    const rows = Math.max(LOGO.length, info.length);
    for (let i = 0; i < rows; i++) {
      io.writeln(`${(LOGO[i] ?? '').padEnd(width)}   ${info[i] ?? ''}`.trimEnd());
    }
  },
};
