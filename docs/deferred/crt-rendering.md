# CRT rendering extras

**Status:** Partial

## What exists today

Everything is CSS (`app/src/styles/crt.css`, `terminal.css`, `global.css`):

- Bezel with a LED and brand plate; the screen has rounded "squircle" corners (`border-radius: 4% / 6%`) and a vignette to suggest a curved tube.
- Scanlines, a faint rolling bar, a slow phosphor flicker overlay, text glow (`text-shadow`) and a power-on animation.
- Four phosphor themes (`green` default, `amber`, `white`, `cyan`), and three self-hosted fonts (VT323 default, IBM Plex Mono, Warale). Warale covers CP437; its MIT licence is in `app/public/warale-LICENSE.txt` and is distributed with the app.
- `crt off` removes the effects. `prefers-reduced-motion` stops the flicker, roll and cursor blink.
- Per-line tone (`normal`, `dim`, `bright`, `error`).
- Interactive programs can open a fixed 80x24 xterm.js screen with ANSI SGR, cursor movement, and clearing. ANSI colours are mapped to the current phosphor theme. The ordinary shell remains a scrollable line-based display; ANSI control sequences are interpreted on the interactive screen, not in ordinary shell output.
- Telnet BBS output can use CP437 decoding with Warale as a font fallback. The 80x24 grid scales to the available screen while preserving its geometry; small viewports scroll to keep text readable.

## Not done

| Item                                             | Notes                                                                                                                                                                                                               |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **True barrel distortion**                       | The curve is faked. A real one is an SVG `feDisplacementMap` filter or WebGL pass over the screen. Costs: blurry text, high GPU cost, and it breaks text selection/hit-testing. Try it behind a `crt full` setting. |
| **Full-colour ANSI**                             | Interactive ANSI colours currently follow the phosphor theme. A full-colour mode remains optional future work.                                                                                                      |
| **Sound**                                        | Key clicks, modem handshake on `telnet`, power-on hum. Must be opt-in and off by default (autoplay rules, and it is annoying).                                                                                      |
| **More themes / user colours**                   | Add a `:root[data-theme]` block and a name in `THEMES`.                                                                                                                                                             |
| **Screen burn-in, jitter, chromatic aberration** | Cosmetic; keep every effect behind the `crt` toggle.                                                                                                                                                                |
| **Fixed geometry for the shell**                 | The interactive screen is 80x24; normal shell output still reflows.                                                                                                                                                 |
| **Performance audit**                            | Several full-screen overlays and `text-shadow` on every line can be costly on low-end devices. Profile; consider `will-change` on overlays and an automatic "lite" mode.                                            |

## Tasks

- [x] ANSI rendering for interactive screens
- [x] Choose a CP437 font and check its licence
- [ ] Prototype SVG-filter curvature behind a setting
- [x] Cell-grid mode for full-screen programs
- [ ] Profile on a low-end phone
