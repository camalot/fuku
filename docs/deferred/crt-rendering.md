# CRT rendering extras

**Status:** Partial

## What exists today

Everything is CSS (`app/src/styles/crt.css`, `terminal.css`, `global.css`):

- Bezel with a LED and brand plate; the screen has rounded "squircle" corners (`border-radius: 4% / 6%`) and a vignette to suggest a curved tube.
- Scanlines, a faint rolling bar, a slow phosphor flicker overlay, text glow (`text-shadow`) and a power-on animation.
- Four phosphor themes (`green` default, `amber`, `white`, `cyan`), two fonts (VT323 default, IBM Plex Mono), self-hosted through `@fontsource`.
- `crt off` removes the effects. `prefers-reduced-motion` stops the flicker, roll and cursor blink.
- Per-line tone (`normal`, `dim`, `bright`, `error`).

## Not done

| Item                                             | Notes                                                                                                                                                                                                                                                                                                |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **True barrel distortion**                       | The curve is faked. A real one is an SVG `feDisplacementMap` filter or WebGL pass over the screen. Costs: blurry text, high GPU cost, and it breaks text selection/hit-testing. Try it behind a `crt full` setting.                                                                                  |
| **ANSI escape sequences**                        | `Line` holds one string with one tone. Remote servers (see [telnet-bridge.md](telnet-bridge.md)) need SGR colours, bold, cursor movement and screen clearing. Plan: a parser producing `Span[]` per line, mapped onto theme tones so a green monitor stays green, plus an optional full-colour mode. |
| **CP437 / box drawing**                          | VT323 and Plex have partial coverage. BBS art needs a CP437-complete font (for example "Perfect DOS VGA 437" or "Px437 IBM VGA", check the licence) or a Unicode mapping table.                                                                                                                      |
| **Sound**                                        | Key clicks, modem handshake on `telnet`, power-on hum. Must be opt-in and off by default (autoplay rules, and it is annoying).                                                                                                                                                                       |
| **More themes / user colours**                   | Add a `:root[data-theme]` block and a name in `THEMES`.                                                                                                                                                                                                                                              |
| **Screen burn-in, jitter, chromatic aberration** | Cosmetic; keep every effect behind the `crt` toggle.                                                                                                                                                                                                                                                 |
| **Fixed terminal geometry**                      | Output is reflowed, not an 80x24 grid. Full-screen programs (editors, BBS menus) need a real cell grid.                                                                                                                                                                                              |
| **Performance audit**                            | Several full-screen overlays and `text-shadow` on every line can be costly on low-end devices. Profile; consider `will-change` on overlays and an automatic "lite" mode.                                                                                                                             |

## Tasks

- [ ] ANSI parser + span rendering
- [ ] Choose a CP437 font and check its licence
- [ ] Prototype SVG-filter curvature behind a setting
- [ ] Cell-grid mode for full-screen programs
- [ ] Profile on a low-end phone
