import { Terminal as Xterm } from '@xterm/xterm'
import '@xterm/xterm/css/xterm.css'
import { useEffect, useRef } from 'react'
import type { TerminalScreen } from '../terminal/types'
import { fitTerminalFont } from './terminal-size'

export function InteractiveTerminal({ screen }: { screen: TerminalScreen }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let disposed = false
    let cleanup = () => {}
    const selectedFont = document.documentElement.dataset.font
    const family = selectedFont === 'plex' ? 'IBM Plex Mono' : selectedFont === 'warale' ? 'Warale' : 'VT323'
    void Promise.all([document.fonts.load(`14px "${family}"`), document.fonts.load('14px Warale')])
      .catch(error => {
        console.error('Unable to load terminal font:', error)
      })
      .then(() => {
        if (disposed || !ref.current) return
        const style = getComputedStyle(document.documentElement)
        const fg = style.getPropertyValue('--fg').trim()
        const dim = style.getPropertyValue('--fg-dim').trim()
        const bright = style.getPropertyValue('--fg-bright').trim()
        const background = style.getPropertyValue('--bg').trim()
        const terminal = new Xterm({
          cols: 80,
          rows: 24,
          fontFamily: `"${family}", Warale, monospace`,
          fontSize: 14,
          lineHeight: Number.parseFloat(style.getPropertyValue('--line-height')),
          cursorBlink: !matchMedia('(prefers-reduced-motion: reduce)').matches,
          scrollback: 1000,
          theme: {
            foreground: fg,
            background,
            cursor: fg,
            black: dim,
            red: fg,
            green: fg,
            yellow: fg,
            blue: fg,
            magenta: fg,
            cyan: fg,
            white: fg,
            brightBlack: dim,
            brightRed: bright,
            brightGreen: bright,
            brightYellow: bright,
            brightBlue: bright,
            brightMagenta: bright,
            brightCyan: bright,
            brightWhite: bright,
          },
        })
        const container = ref.current
        terminal.open(container)
        const grid = terminal.element?.querySelector<HTMLElement>('.xterm-screen')
        let frame = 0
        let fontSize = 14
        const fit = (remaining: number): void => {
          if (!grid) return
          const gridWidth = grid.offsetWidth
          const gridHeight = grid.offsetHeight
          container.style.overflowY = gridHeight > container.clientHeight ? 'auto' : 'hidden'
          const size = fitTerminalFont(
            container.clientWidth,
            container.clientHeight,
            gridWidth,
            gridHeight,
            fontSize,
            Number.parseFloat(getComputedStyle(container).fontSize),
          )
          if (size === null || size === fontSize) return
          fontSize = size
          terminal.options.fontSize = size
          if (remaining > 0) frame = requestAnimationFrame(() => fit(remaining - 1))
        }
        const scheduleFit = (): void => {
          cancelAnimationFrame(frame)
          frame = requestAnimationFrame(() => fit(4))
        }
        const observer = new ResizeObserver(scheduleFit)
        observer.observe(container)
        scheduleFit()
        const unsubscribe = screen.onOutput((text, consumed) => terminal.write(text, consumed))
        const input = terminal.onData(text => screen.input(text))
        terminal.focus()
        cleanup = () => {
          observer.disconnect()
          cancelAnimationFrame(frame)
          unsubscribe()
          input.dispose()
          terminal.dispose()
        }
      })
    return () => {
      disposed = true
      cleanup()
    }
  }, [screen])

  return <div className="term term-interactive" ref={ref} aria-label="interactive terminal" />
}
