import { describe, expect, it } from 'vitest';
import { ParseError, tokenize } from '../../../app/src/terminal/parse';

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
});
