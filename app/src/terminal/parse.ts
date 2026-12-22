export class ParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ParseError';
  }
}

export type ShellOperator = ';' | '&&' | '||' | '|' | '<' | '>' | '>>';

export interface ParsedCommand {
  kind: 'command';
  source: string;
  argv: string[];
  /** Word positions that were unquoted and may be expanded as glob patterns. */
  globPositions: number[];
  redirects: Array<{ type: 'input' | 'output' | 'append'; target: string }>;
}

export interface ParsedPipeline {
  kind: 'pipeline';
  commands: ParsedCommand[];
}

export interface ParsedChain {
  pipelines: ParsedPipeline[];
  operators: Array<'&&' | '||'>;
}

export interface ParsedSequence {
  kind: 'sequence';
  chains: ParsedChain[];
}

type Token =
  | { type: 'word'; value: string; glob: boolean; start: number; end: number }
  | { type: 'operator'; value: ShellOperator; start: number; end: number };

const VAR_RE = /[A-Za-z_][A-Za-z0-9_]*|\?/y;
const OPERATORS: ShellOperator[] = ['&&', '||', '>>', ';', '|', '<', '>'];

function lex(
  line: string,
  env: Readonly<Record<string, string>>,
  recognizeOperators = true,
): Token[] {
  const tokens: Token[] = [];
  let value = '';
  let glob = false;
  let inToken = false;
  let wordStart = -1;
  let wordEnd = -1;
  let quote: '"' | "'" | null = null;

  const pushWord = (): void => {
    if (inToken) tokens.push({ type: 'word', value, glob, start: wordStart, end: wordEnd });
    value = '';
    glob = false;
    inToken = false;
    wordStart = -1;
    wordEnd = -1;
  };
  const markWord = (start: number, end: number): void => {
    if (!inToken) wordStart = start;
    inToken = true;
    wordEnd = end;
  };

  for (let i = 0; i < line.length; i++) {
    const ch = line[i] as string;
    if (quote === "'") {
      if (ch === "'") quote = null;
      else value += ch;
      markWord(i, i + 1);
      continue;
    }

    if (ch === '\\') {
      const start = i;
      const next = line[i + 1];
      if (next === undefined) value += ch;
      else {
        value += next;
        i++;
      }
      markWord(start, i + 1);
      continue;
    }

    if (ch === '$') {
      const start = i;
      VAR_RE.lastIndex = i + 1;
      const match = VAR_RE.exec(line);
      if (match) {
        const expanded = env[match[0]] ?? '';
        value += expanded;
        i += match[0].length;
        if (!quote && /[*?[]/.test(expanded)) glob = true;
      } else value += '$';
      markWord(start, i + 1);
      continue;
    }

    if (quote === '"') {
      if (ch === '"') quote = null;
      else value += ch;
      markWord(i, i + 1);
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      markWord(i, i + 1);
      continue;
    }

    if ((ch === '\n' || ch === '\r') && recognizeOperators) {
      pushWord();
      const previous = tokens.at(-1);
      if (
        (ch !== '\r' || line[i + 1] !== '\n') &&
        !(previous?.type === 'operator' && previous.value === ';')
      ) {
        tokens.push({ type: 'operator', value: ';', start: i, end: i + 1 });
      }
      continue;
    }

    if (/\s/.test(ch)) {
      pushWord();
      continue;
    }

    if (recognizeOperators && ch === '#' && !inToken) {
      while (i + 1 < line.length && line[i + 1] !== '\n' && line[i + 1] !== '\r') i++;
      continue;
    }

    if (!inToken && ch === '~' && /^(\/|\s|$|[;&|<>])/.test(line.slice(i + 1))) {
      value += env.HOME ?? '~';
      markWord(i, i + 1);
      continue;
    }

    const operator = recognizeOperators
      ? OPERATORS.find((candidate) => line.startsWith(candidate, i))
      : undefined;
    if (operator) {
      pushWord();
      tokens.push({ type: 'operator', value: operator, start: i, end: i + operator.length });
      i += operator.length - 1;
      continue;
    }

    value += ch;
    markWord(i, i + 1);
    if (/[*?[]/.test(ch)) glob = true;
  }

  if (quote) throw new ParseError('unterminated quote');
  pushWord();
  return tokens;
}

/** Split a command line into arguments, without interpreting shell operators. */
export function tokenize(line: string, env: Readonly<Record<string, string>> = {}): string[] {
  return lex(line, env, false)
    .filter((token): token is Extract<Token, { type: 'word' }> => token.type === 'word')
    .map((token) => token.value);
}

/** Parse a shell line into sequences, conditional chains, pipelines and commands. */
export function parse(line: string, env: Readonly<Record<string, string>> = {}): ParsedSequence {
  const tokens = lex(line, env);
  let index = 0;

  const current = (): Token | undefined => tokens[index];
  const isOperator = (value: string): boolean => {
    const token = current();
    return token?.type === 'operator' && token.value === value;
  };
  const takeOperator = (): ShellOperator => {
    const token = current();
    if (token?.type !== 'operator') throw new ParseError('expected an operator');
    index++;
    return token.value;
  };

  const parseCommand = (): ParsedCommand => {
    const first = current();
    const argv: string[] = [];
    const globPositions: number[] = [];
    const redirects: ParsedCommand['redirects'] = [];
    while (current()?.type === 'word' || isOperator('<') || isOperator('>') || isOperator('>>')) {
      if (isOperator('<') || isOperator('>') || isOperator('>>')) {
        const operator = takeOperator();
        const target = current();
        if (target?.type !== 'word') throw new ParseError('missing redirect target');
        index++;
        redirects.push({
          type: operator === '<' ? 'input' : operator === '>' ? 'output' : 'append',
          target: target.value,
        });
      } else {
        const word = current();
        if (word?.type !== 'word') break;
        if (word.glob) globPositions.push(argv.length);
        argv.push(word.value);
        index++;
      }
    }
    if (argv.length === 0) throw new ParseError('expected a command');
    const last = tokens[index - 1];
    return {
      kind: 'command',
      source: line.slice(first?.start ?? 0, last?.end ?? 0),
      argv,
      globPositions,
      redirects,
    };
  };

  const parsePipeline = (): ParsedPipeline => {
    const commands = [parseCommand()];
    while (isOperator('|')) {
      takeOperator();
      if (
        !current() ||
        isOperator(';') ||
        isOperator('&&') ||
        isOperator('||') ||
        isOperator('|')
      ) {
        throw new ParseError('expected a command after |');
      }
      commands.push(parseCommand());
    }
    return { kind: 'pipeline', commands };
  };

  const chains: ParsedChain[] = [];
  while (index < tokens.length) {
    const pipelines = [parsePipeline()];
    const operators: Array<'&&' | '||'> = [];
    while (isOperator('&&') || isOperator('||')) {
      operators.push(takeOperator() as '&&' | '||');
      if (!current() || isOperator(';') || isOperator('&&') || isOperator('||')) {
        throw new ParseError(`expected a command after ${operators.at(-1)}`);
      }
      pipelines.push(parsePipeline());
    }
    chains.push({ pipelines, operators });
    if (index < tokens.length) {
      const token = current();
      if (!isOperator(';')) {
        throw new ParseError(`unexpected token: ${token?.type === 'operator' ? token.value : ''}`);
      }
      takeOperator();
      if (index === tokens.length) break;
    }
  }

  return { kind: 'sequence', chains };
}
