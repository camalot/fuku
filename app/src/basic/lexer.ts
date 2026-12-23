/** An error reported to the BASIC programmer. `line` is an index into the program's lines. */
export class BasicError extends Error {
  constructor(
    message: string,
    public line?: number,
  ) {
    super(message)
    this.name = 'BasicError'
  }
}

export interface DataItem {
  text: string
  quoted: boolean
}

export type Token =
  | { kind: 'number'; value: number }
  | { kind: 'string'; value: string }
  /** Keyword, variable or function name, uppercased, with its type suffix. */
  | { kind: 'word'; value: string }
  | { kind: 'op'; value: string }
  /** The raw items of a DATA statement, which may be unquoted text. */
  | { kind: 'data'; items: DataItem[] }

const SPACE = /\s+/y
const NUMBER = /(?:\d+\.?\d*|\.\d+)(?:[ED][+-]?\d+)?[%&!#]?/iy
const RADIX = /&(?:H([0-9A-F]+)|O([0-7]+))&?/iy
const WORD = /[A-Z][A-Z0-9_.]*[$%&!#]?/iy
const STRING = /"([^"]*)(?:"|$)/y
const OP = /<=|>=|<>|[-+*/\\^()=<>,;:?]/y
const DATA_ITEM = /\s*(?:"([^"]*)(?:"|(?=$))\s*|([^,:]*))/y

export function tokenize(source: string): Token[] {
  const tokens: Token[] = []
  let at = 0
  const match = (pattern: RegExp): RegExpExecArray | null => {
    pattern.lastIndex = at
    const found = pattern.exec(source)
    if (found) at = pattern.lastIndex
    return found
  }

  while (at < source.length) {
    if (match(SPACE)) continue
    if (source[at] === "'") break
    let found
    if ((found = match(NUMBER))) {
      tokens.push({
        kind: 'number',
        value: Number(
          found[0]
            .replace(/[%&!#]$/, '')
            .toUpperCase()
            .replace('D', 'E'),
        ),
      })
    } else if ((found = match(RADIX))) {
      tokens.push({ kind: 'number', value: found[1] ? parseInt(found[1], 16) : parseInt(found[2]!, 8) })
    } else if ((found = match(STRING))) {
      tokens.push({ kind: 'string', value: found[1]! })
    } else if ((found = match(WORD))) {
      const value = found[0].toUpperCase()
      if (value === 'REM') break
      tokens.push({ kind: 'word', value })
      if (value === 'DATA') {
        const items: DataItem[] = []
        do {
          const item = match(DATA_ITEM)
          items.push(
            item?.[1] !== undefined
              ? { text: item[1], quoted: true }
              : { text: (item?.[2] ?? '').trim(), quoted: false },
          )
        } while (source[at] === ',' && at++ >= 0)
        tokens.push({ kind: 'data', items })
      }
    } else if ((found = match(OP))) {
      tokens.push(found[0] === '?' ? { kind: 'word', value: 'PRINT' } : { kind: 'op', value: found[0] })
    } else {
      throw new BasicError('Syntax error')
    }
  }
  return tokens
}
