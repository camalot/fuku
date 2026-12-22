import type { ReactNode } from 'react';

/** The monitor: bezel, curved glass and the CRT overlays. Effects live in styles/crt.css. */
export function CrtFrame({ children }: { children: ReactNode }) {
  return (
    <div className="monitor">
      <div className="bezel">
        <div className="screen">
          <div className="screen-content">{children}</div>
          <div className="crt-overlay crt-fx crt-scanlines" aria-hidden="true" />
          <div className="crt-overlay crt-fx crt-roll" aria-hidden="true" />
          <div className="crt-overlay crt-fx crt-flicker" aria-hidden="true" />
          <div className="crt-overlay crt-vignette" aria-hidden="true" />
          <div className="crt-overlay crt-glare" aria-hidden="true" />
        </div>
        <div className="bezel-footer" aria-hidden="true">
          <span className="bezel-brand">FUKU</span>
          <span className="power-led" />
        </div>
      </div>
    </div>
  );
}
