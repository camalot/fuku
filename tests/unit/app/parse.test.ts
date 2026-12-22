import { describe, expect, it } from 'vitest';
import { ParseError, parse, tokenize } from '../../../app/src/terminal/parse';

describe('tokenize', () => {
  it('splits on whitespace', () => {
    expect(tokenize('  ls   -la  /etc ')).toEqual(['ls', '-la', '/etc']);
    expect(tokenize('')).toEqual([]);
  });

  it('handles quotes and escapes', () => {
    expect(tokenize(`echo "hello world" 'a  b'`)).toEqual(['echo', 'hello world', 'a  b']);
    expect(tokenize('echo a\\ b')).toEqual(['echo', 'a b']);
    expect(tokenize('echo ""')).toEqual(['echo', '']);
    expect(tokenize(`echo "say \\"hi\\""`)).toEqual(['echo', 'say "hi"']);
  });

  it('expands variables except in single quotes', () => {
    const env = { USER: 'guest', '?': '0' };
    expect(tokenize('echo $USER "$USER" \'$USER\' $?', env)).toEqual([
      'echo',
      'guest',
      'guest',
      '$USER',
      '0',
    ]);
    expect(tokenize('echo $NOPE x', env)).toEqual(['echo', '', 'x']);
    expect(tokenize('echo $ 5', env)).toEqual(['echo', '$', '5']);
  });

  it('expands a leading tilde only', () => {
    const env = { HOME: '/home/guest' };
    expect(tokenize('cd ~', env)).toEqual(['cd', '/home/guest']);
    expect(tokenize('ls ~/x', env)).toEqual(['ls', '/home/guest/x']);
    expect(tokenize('echo a~b ~x', env)).toEqual(['echo', 'a~b', '~x']);
  });

  it('rejects unterminated quotes', () => {
    expect(() => tokenize('echo "oops')).toThrow(ParseError);
  });

  it('parses command lists, conditionals, pipelines and redirects', () => {
    expect(parse('echo a | cat < input && echo b; echo c')).toMatchObject({
      kind: 'sequence',
      chains: [
        {
          pipelines: [
            {
              kind: 'pipeline',
              commands: [
                { kind: 'command', argv: ['echo', 'a'], globPositions: [], redirects: [] },
                {
                  kind: 'command',
                  argv: ['cat'],
                  globPositions: [],
                  redirects: [{ type: 'input', target: 'input' }],
                },
              ],
            },
            {
              kind: 'pipeline',
              commands: [
                { kind: 'command', argv: ['echo', 'b'], globPositions: [], redirects: [] },
              ],
            },
          ],
          operators: ['&&'],
        },
        {
          pipelines: [
            {
              kind: 'pipeline',
              commands: [
                { kind: 'command', argv: ['echo', 'c'], globPositions: [], redirects: [] },
              ],
            },
          ],
          operators: [],
        },
      ],
    });
  });

  it('keeps quoted operators literal and marks only unquoted globs', () => {
    const ast = parse(`echo "*.txt" *.txt '$HOME'`);
    expect(ast.chains[0]?.pipelines[0]?.commands[0]).toMatchObject({
      argv: ['echo', '*.txt', '*.txt', '$HOME'],
      globPositions: [2],
    });
    expect(tokenize('echo a|b')).toEqual(['echo', 'a|b']);
  });

  it('rejects malformed command operators and redirects', () => {
    for (const line of ['| echo', 'echo |', 'echo &&', 'echo >', '&& echo', 'echo ; | cat']) {
      expect(() => parse(line), line).toThrow(ParseError);
    }
  });
});
