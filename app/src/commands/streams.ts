import type { CommandContext, Command } from '../terminal/types';
import { vfsMessage } from './util';

type Input = { name?: string; text: string };

async function inputs(ctx: CommandContext, paths: string[]): Promise<Input[]> {
  if (!paths.length) {
    let text = '';
    for await (const chunk of ctx.io.stdin) text += chunk;
    return [{ text }];
  }
  const result: Input[] = [];
  for (const path of paths) {
    try {
      result.push({ name: path, text: ctx.shell.vfs.readFile(ctx.shell.resolve(path)) });
    } catch (err) {
      throw new Error(`${path}: ${vfsMessage(err)}`, { cause: err });
    }
  }
  return result;
}

function lines(text: string): string[] {
  const result = text.split('\n');
  if (result.at(-1) === '') result.pop();
  return result;
}

function emitLines(ctx: CommandContext, values: string[]): void {
  for (const value of values) ctx.io.writeln(value);
}

export const grep: Command = {
  name: 'grep',
  summary: 'Print lines matching a pattern',
  usage: 'grep [-in] pattern [file...]',
  category: 'files',
  install: '/bin',
  async run(ctx) {
    let insensitive = false;
    let numbered = false;
    let invert = false;
    let index = 0;
    while (ctx.args[index]?.startsWith('-') && ctx.args[index] !== '-') {
      const option = ctx.args[index++]!;
      for (const flag of option.slice(1)) {
        if (flag === 'i') insensitive = true;
        else if (flag === 'n') numbered = true;
        else if (flag === 'v') invert = true;
        else {
          ctx.io.error(`grep: invalid option -- '${flag}'`);
          return 2;
        }
      }
    }
    const pattern = ctx.args[index++];
    if (pattern === undefined) {
      ctx.io.error('grep: missing pattern');
      return 2;
    }
    const matcher = new RegExp(pattern, insensitive ? 'i' : '');
    const sources = await inputs(ctx, ctx.args.slice(index));
    let matched = false;
    sources.forEach((source) => {
      lines(source.text).forEach((line, lineIndex) => {
        if (matcher.test(line) === invert) return;
        matched = true;
        const label = sources.length > 1 ? `${source.name}:` : '';
        const number = numbered ? `${lineIndex + 1}:` : '';
        ctx.io.writeln(`${label}${number}${line}`);
      });
    });
    return matched ? 0 : 1;
  },
};

function lineCountArg(args: string[]): { count: number; paths: string[] } | null {
  let count = 10;
  let index = 0;
  if (args[0]?.startsWith('-')) {
    const option = args[0];
    const value =
      option === '-n' ? args[1] : option.startsWith('-n') ? option.slice(2) : option.slice(1);
    if (value === undefined || !/^\d+$/.test(value)) return null;
    count = Number(value);
    index = option === '-n' ? 2 : 1;
  }
  if (!Number.isSafeInteger(count)) return null;
  return { count, paths: args.slice(index) };
}

export const head: Command = {
  name: 'head',
  summary: 'Print the first lines of input',
  usage: 'head [-n count] [file...]',
  category: 'files',
  install: '/usr/bin',
  async run(ctx) {
    const options = lineCountArg(ctx.args);
    if (!options) {
      ctx.io.error('head: invalid line count');
      return 2;
    }
    const sources = await inputs(ctx, options.paths);
    sources.forEach((source, index) => {
      if (sources.length > 1) ctx.io.writeln(`==> ${source.name ?? 'standard input'} <==`);
      emitLines(ctx, lines(source.text).slice(0, options.count));
      if (index < sources.length - 1) ctx.io.writeln();
    });
    return 0;
  },
};

export const tail: Command = {
  name: 'tail',
  summary: 'Print the last lines of input',
  usage: 'tail [-n count] [file...]',
  category: 'files',
  install: '/usr/bin',
  async run(ctx) {
    const options = lineCountArg(ctx.args);
    if (!options) {
      ctx.io.error('tail: invalid line count');
      return 2;
    }
    const sources = await inputs(ctx, options.paths);
    sources.forEach((source, index) => {
      if (sources.length > 1) ctx.io.writeln(`==> ${source.name ?? 'standard input'} <==`);
      emitLines(ctx, options.count === 0 ? [] : lines(source.text).slice(-options.count));
      if (index < sources.length - 1) ctx.io.writeln();
    });
    return 0;
  },
};

export const wc: Command = {
  name: 'wc',
  summary: 'Count lines, words and characters',
  usage: 'wc [-lwc] [file...]',
  category: 'files',
  install: '/usr/bin',
  async run(ctx) {
    const flags = new Set(ctx.args[0]?.startsWith('-') ? ctx.args[0]!.slice(1) : 'lwc');
    let paths = ctx.args;
    if (ctx.args[0]?.startsWith('-')) {
      if ([...flags].some((flag) => !'lwc'.includes(flag))) {
        ctx.io.error(`wc: invalid option -- '${[...flags].find((flag) => !'lwc'.includes(flag))}'`);
        return 2;
      }
      paths = ctx.args.slice(1);
    }
    const sources = await inputs(ctx, paths);
    let totals = { lines: 0, words: 0, chars: 0 };
    for (const source of sources) {
      const counts = {
        lines: (source.text.match(/\n/g) ?? []).length,
        words: source.text.trim() ? source.text.trim().split(/\s+/).length : 0,
        chars: source.text.length,
      };
      totals = {
        lines: totals.lines + counts.lines,
        words: totals.words + counts.words,
        chars: totals.chars + counts.chars,
      };
      ctx.io.writeln(formatCounts(counts, flags, source.name));
    }
    if (sources.length > 1) ctx.io.writeln(formatCounts(totals, flags, 'total'));
    return 0;
  },
};

function formatCounts(
  counts: { lines: number; words: number; chars: number },
  flags: Set<string>,
  name?: string,
): string {
  const selected = ['l', 'w', 'c']
    .filter((flag) => flags.has(flag))
    .map((flag) =>
      String(flag === 'l' ? counts.lines : flag === 'w' ? counts.words : counts.chars).padStart(7),
    );
  return `${selected.join(' ')}${name === undefined ? '' : ` ${name}`}`.trimStart();
}

export const sort: Command = {
  name: 'sort',
  summary: 'Sort lines of text',
  usage: 'sort [-nr] [file...]',
  category: 'files',
  install: '/usr/bin',
  async run(ctx) {
    let numeric = false;
    let reverse = false;
    let index = 0;
    if (ctx.args[0]?.startsWith('-')) {
      for (const flag of ctx.args[index++]!.slice(1)) {
        if (flag === 'n') numeric = true;
        else if (flag === 'r') reverse = true;
        else {
          ctx.io.error(`sort: invalid option -- '${flag}'`);
          return 2;
        }
      }
    }
    const sources = await inputs(ctx, ctx.args.slice(index));
    const values = sources.flatMap((source) => lines(source.text));
    values.sort((a, b) => (numeric ? Number(a) - Number(b) : a.localeCompare(b)));
    if (reverse) values.reverse();
    emitLines(ctx, values);
    return 0;
  },
};
