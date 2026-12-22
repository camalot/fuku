import type { Command, CommandCategory } from '../terminal/types';

const CATEGORY_ORDER: CommandCategory[] = [
  'shell',
  'files',
  'system',
  'network',
  'games',
  'display',
];
const CATEGORY_TITLES: Record<CommandCategory, string> = {
  shell: 'Shell',
  files: 'Files',
  system: 'System',
  network: 'Network',
  games: 'Games & programs',
  display: 'Display',
};

export const help: Command = {
  name: 'help',
  summary: 'List commands, or show help for one',
  usage: 'help [command]',
  category: 'shell',
  run({ args, io, registry }) {
    const [target] = args;
    if (target) {
      const command = registry.get(target);
      if (!command) {
        io.error(`help: no such command: ${target}`);
        return 1;
      }
      io.writeln(`${command.name} - ${command.summary}`, 'bright');
      if (command.usage) io.writeln(`usage: ${command.usage}`);
      if (command.install) io.writeln(`path:  ${command.install}/${command.name}`, 'dim');
      else io.writeln('(shell builtin)', 'dim');
      return 0;
    }

    const visible = registry.list().filter((c) => !c.hidden);
    const width = Math.max(...visible.map((c) => c.name.length));
    for (const category of CATEGORY_ORDER) {
      const group = visible.filter((c) => (c.category ?? 'system') === category);
      if (group.length === 0) continue;
      io.writeln(CATEGORY_TITLES[category], 'bright');
      for (const c of group) io.writeln(`  ${c.name.padEnd(width)}  ${c.summary}`);
      io.writeln();
    }
    io.writeln("Type 'help <command>' for details.", 'dim');
    io.writeln('TAB completes, UP/DOWN browse history, Ctrl+C interrupts, Ctrl+L clears.', 'dim');
    return 0;
  },
};
