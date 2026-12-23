import {
  memo,
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type SyntheticEvent,
} from 'react'
import type { Line, TerminalSession } from '../terminal/session'

const InteractiveTerminal = lazy(() =>
  import('./InteractiveTerminal').then(module => ({ default: module.InteractiveTerminal })),
)

const LineView = memo(function LineView({ line }: { line: Line }) {
  const art = /[█╔╗╚╝║═]/.test(line.text)
  return <div className={`term-line tone-${line.tone}${art ? ' term-art' : ''}`}>{line.text || '\u00a0'}</div>
})

export function Terminal({ session }: { session: TerminalSession }) {
  const snap = useSyncExternalStore(session.subscribe, session.getSnapshot)
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [caret, setCaret] = useState(0)

  // start() is idempotent, so StrictMode's double effect run is harmless.
  useEffect(() => {
    inputRef.current?.focus()
    void session.start()
  }, [session])

  useLayoutEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [snap])

  // After the session rewrites the input (history, tab completion) the caret is at the end.
  useLayoutEffect(() => {
    setCaret(inputRef.current?.selectionStart ?? snap.inputValue.length)
  }, [snap.inputValue])

  useLayoutEffect(() => {
    if (!snap.screen) inputRef.current?.focus()
  }, [snap.screen])

  const syncCaret = (e: SyntheticEvent<HTMLInputElement>) =>
    setCaret(e.currentTarget.selectionStart ?? e.currentTarget.value.length)

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    session.skipBoot()
    if (session.keyDown(e.nativeEvent)) {
      e.preventDefault()
      e.stopPropagation()
      return
    }
    if (e.ctrlKey && !e.altKey && !e.metaKey) {
      const key = e.key.toLowerCase()
      // Leave Ctrl+C alone when the user has text selected, so copy still works.
      if (key === 'c' && !window.getSelection()?.toString()) {
        e.preventDefault()
        session.interrupt()
      } else if (key === 'l') {
        e.preventDefault()
        session.clearScreen()
      } else if (key === 'u') {
        e.preventDefault()
        session.setInput('')
      } else if (key === 'r') {
        e.preventDefault()
        session.historySearch()
      }
      return
    }
    switch (e.key) {
      case 'Enter':
        e.preventDefault()
        session.submit()
        break
      case 'ArrowUp':
        e.preventDefault()
        session.historyUp()
        break
      case 'ArrowDown':
        e.preventDefault()
        session.historyDown()
        break
      case 'Tab':
        e.preventDefault()
        {
          const position = session.tab(e.currentTarget.selectionStart ?? e.currentTarget.value.length)
          if (position !== null) {
            requestAnimationFrame(() => {
              inputRef.current?.setSelectionRange(position, position)
              setCaret(position)
            })
          }
        }
        break
    }
  }

  const { input, inputValue, lines } = snap
  const shown = input?.secret ? (input.mask ? '*'.repeat(inputValue.length) : '') : inputValue
  const at = input?.secret && !input.mask ? 0 : Math.min(caret, shown.length)

  if (snap.screen)
    return (
      <Suspense fallback={<div className="term">Opening terminal...</div>}>
        <InteractiveTerminal screen={snap.screen} />
      </Suspense>
    )

  return (
    <div
      className="term"
      onClick={() => {
        if (!window.getSelection()?.toString()) inputRef.current?.focus()
      }}
    >
      <div className="term-scroll" ref={scrollRef} role="log" aria-live="polite" aria-label="terminal output">
        {lines.map(line => (
          <LineView key={line.id} line={line} />
        ))}
        <div className="term-input-row">
          {input && (
            <>
              <span className="term-prompt">{input.prompt}</span>
              <span>{shown.slice(0, at)}</span>
              <span className="term-cursor">{shown[at] ?? ' '}</span>
              <span>{shown.slice(at + 1)}</span>
            </>
          )}
          {!input && <span className="term-cursor term-cursor-idle"> </span>}
        </div>
      </div>
      {/* The real input is invisible; the text above is what the user sees. */}
      <input
        ref={inputRef}
        className="term-hidden-input"
        type={input?.secret ? 'password' : 'text'}
        value={inputValue}
        readOnly={!input}
        maxLength={512}
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        aria-label="terminal input"
        onChange={e => session.setInput(e.target.value)}
        onKeyDown={onKeyDown}
        onKeyUp={syncCaret}
        onSelect={syncCaret}
        onClick={syncCaret}
      />
    </div>
  )
}
