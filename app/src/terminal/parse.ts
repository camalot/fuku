export class ParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ParseError';
  }
}

const VAR_RE = /[A-Za-z_][A-Za-z0-9_]*|\?/y;

/**
 * Split a command line into arguments.
 * Supports 'single' and "double" quotes, backslash escapes, `$VAR` / `$?`
 * expansion (not inside single quotes) and a leading `~`.
 * No pipes, redirects or globbing yet - see docs/deferred/shell-features.md.
 */
export function tokenize(line: string, env: Readonly<Record<string, string>> = {}): string[] {
  const tokens: string[] = [];
  let current = '';
  let inToken = false;
  let quote: '"' | "'" | null = null;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i] as string;

    if (quote === "'") {
      if (ch === "'") quote = null;
      else current += ch;
      continue;
    }

    if (ch === '\\') {
      const next = line[i + 1];
      if (next === undefined) {
        current += ch;
      } else {
        current += next;
        i++;
      }
      inToken = true;
      continue;
    }

    if (ch === '$') {
      VAR_RE.lastIndex = i + 1;
      const match = VAR_RE.exec(line);
      if (match) {
        current += env[match[0]] ?? '';
        i += match[0].length;
      } else {
        current += '$';
      }
      inToken = true;
      continue;
    }

    if (quote === '"') {
      if (ch === '"') quote = null;
      else current += ch;
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      inToken = true;
    } else if (/\s/.test(ch)) {
      if (inToken) {
        tokens.push(current);
        current = '';
        inToken = false;
      }
    } else if (ch === '~' && !inToken && /^(\/|\s|$)/.test(line.slice(i + 1, i + 2))) {
      current += env.HOME ?? '~';
      inToken = true;
    } else {
      current += ch;
      inToken = true;
    }
  }

  if (quote) throw new ParseError('unterminated quote');
  if (inToken) tokens.push(current);
  return tokens;
}
