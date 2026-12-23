import { BasicError } from './lexer'

export interface SourceLine {
  /** Optional, as in QBasic. */
  number?: number
  /** The line without its number. */
  text: string
}

const MAX_LINE_NUMBER = 65529
const MAX_LINES = 10_000

export function parseSourceLine(raw: string): SourceLine {
  const match = /^\s*(\d+)(?:\s(.*)|(\D.*))?$/.exec(raw)
  if (!match) return { text: raw.trimEnd() }
  const number = Number(match[1])
  if (number > MAX_LINE_NUMBER) throw new BasicError('Illegal line number')
  return { number, text: (match[2] ?? match[3] ?? '').trimEnd() }
}

/**
 * The program being edited. Lines are addressed by line number when every line has
 * one; otherwise by position (1, 2, 3...), which LIST then shows in a margin.
 */
export class ProgramSource {
  lines: SourceLine[] = []

  get numbered(): boolean {
    return this.lines.length > 0 && this.lines.every(line => line.number !== undefined)
  }

  /** What to call a line in LIST and in error messages. */
  label(index: number): number {
    return this.numbered ? this.lines[index]!.number! : index + 1
  }

  /** Enter a numbered line: replace, insert in order, or delete when the text is empty. */
  enter(line: SourceLine & { number: number }): void {
    const existing = this.lines.findIndex(other => other.number === line.number)
    if (!line.text.trim()) {
      if (existing < 0) throw new BasicError('Undefined line number')
      this.lines.splice(existing, 1)
    } else if (existing >= 0) {
      this.lines[existing] = line
    } else {
      const next = this.lines.findIndex(other => other.number !== undefined && other.number > line.number)
      this.insert(next < 0 ? this.lines.length : next, line)
    }
  }

  insert(index: number, line: SourceLine): void {
    if (this.lines.length >= MAX_LINES) throw new BasicError('Out of memory')
    this.lines.splice(index, 0, line)
  }

  /** Index of the line called `label`. */
  find(label: number): number {
    const index = this.lines.findIndex((_, i) => this.label(i) === label)
    if (index < 0) throw new BasicError('Undefined line number')
    return index
  }

  remove(from: number, to: number): void {
    const kept = this.lines.filter((_, i) => this.label(i) < from || this.label(i) > to)
    if (kept.length === this.lines.length) throw new BasicError('Undefined line number')
    this.lines = kept
  }

  list(from = 0, to = Infinity): string[] {
    const margin = String(this.lines.length).length
    return this.lines.flatMap((line, i) => {
      const label = this.label(i)
      if (label < from || label > to) return []
      return [this.numbered ? format(line) : `${String(label).padStart(margin)}| ${format(line)}`]
    })
  }

  load(text: string): void {
    const lines = text
      .replace(/\r?\n$/, '')
      .split(/\r?\n/)
      .map(parseSourceLine)
    if (lines.length > MAX_LINES) throw new BasicError('Out of memory')
    const code = lines.filter(line => line.number !== undefined || line.text)
    // Blank lines are only worth keeping (and counting) in programs without line numbers.
    this.lines = code.every(line => line.number !== undefined) ? code : lines
  }

  toString(): string {
    return this.lines.map(line => `${format(line)}\n`).join('')
  }
}

function format(line: SourceLine): string {
  return line.number === undefined ? line.text : `${line.number} ${line.text}`
}
