import { FONTS, THEMES } from '../settings/display';
import type { Command } from '../terminal/types';

function chooser<T extends string>(
  name: string,
  summary: string,
  options: readonly T[],
  key: 'theme' | 'font',
): Command {
  return {
    name,
    summary,
    usage: `${name} [${options.join('|')}]`,
    category: 'display',
    install: '/usr/bin',
    run({ args, io, display }) {
      const [choice] = args;
      if (!choice) {
        const current = display.get()[key];
        for (const option of options) io.writeln(`${option === current ? '*' : ' '} ${option}`);
        return 0;
      }
      if (!options.includes(choice as T)) {
        io.error(`${name}: unknown ${name} '${choice}' (try: ${options.join(', ')})`);
        return 1;
      }
      display.update({ [key]: choice });
      return 0;
    },
  };
}

export const theme = chooser('theme', 'Change the phosphor colour', THEMES, 'theme');
export const font = chooser('font', 'Change the terminal font', FONTS, 'font');

export const crt: Command = {
  name: 'crt',
  summary: 'Toggle scanlines, flicker and glow',
  usage: 'crt [on|off]',
  category: 'display',
  install: '/usr/bin',
  run({ args, io, display }) {
    const [choice] = args;
    if (choice === undefined) {
      io.writeln(display.get().crt ? 'on' : 'off');
      return 0;
    }
    if (choice !== 'on' && choice !== 'off') {
      io.error('crt: expected "on" or "off"');
      return 1;
    }
    display.update({ crt: choice === 'on' });
    return 0;
  },
};
