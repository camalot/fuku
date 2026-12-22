import { useEffect, useSyncExternalStore } from 'react';
import { displayStore, session } from './bootstrap';
import { CrtFrame } from './ui/CrtFrame';
import { Terminal } from './ui/Terminal';

export function App() {
  const display = useSyncExternalStore(displayStore.subscribe, displayStore.get);

  // Theme, font and CRT mode are plain data attributes; the CSS does the rest.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = display.theme;
    root.dataset.font = display.font;
    root.dataset.crt = display.crt ? 'on' : 'off';
  }, [display]);

  return (
    <CrtFrame>
      <Terminal session={session} />
    </CrtFrame>
  );
}
