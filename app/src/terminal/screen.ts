import type { TerminalScreen } from './types'

/** Bridges a foreground program and its mounted terminal view. */
export class InteractiveScreen implements TerminalScreen {
  private output: ((text: string, consumed: () => void) => void) | null = null
  private inputListener: ((text: string) => void) | null = null
  private pending = ''
  private buffered = 0
  private closed = false

  constructor(private readonly onClose: () => void) {}

  write(text: string): void {
    if (this.closed) return
    if (this.buffered + text.length > 262144) throw new Error('terminal output exceeded buffer limit')
    this.buffered += text.length
    if (this.output) this.deliver(text, this.output)
    else this.pending += text
  }

  onOutput(listener: (text: string, consumed: () => void) => void): () => void {
    this.output = listener
    if (this.pending) this.deliver(this.pending, listener)
    this.pending = ''
    return () => {
      if (this.output === listener) this.output = null
    }
  }

  private deliver(text: string, listener: (text: string, consumed: () => void) => void): void {
    let consumed = false
    listener(text, () => {
      if (consumed) return
      consumed = true
      this.buffered -= text.length
    })
  }

  onInput(listener: (text: string) => void): () => void {
    this.inputListener = listener
    return () => {
      if (this.inputListener === listener) this.inputListener = null
    }
  }

  input(text: string): void {
    this.inputListener?.(text)
  }

  close(): void {
    if (this.closed) return
    this.closed = true
    this.output = null
    this.inputListener = null
    this.pending = ''
    this.onClose()
  }
}
