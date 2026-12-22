# Accessibility, mobile and SEO

**Status:** Partial

A terminal-only site has real trade-offs. This doc lists what is handled and what is not.

## What exists today

- The output region is `role="log"` with `aria-live="polite"`, and there is a real (visually hidden) `<input aria-label="terminal input">`.
- `prefers-reduced-motion` disables flicker, roll and cursor blink; `crt off` removes all effects.
- Ctrl+C is left alone while text is selected, so copy works. Clicking the screen focuses the input unless text is selected.
- The hidden input is 16px, which stops iOS from zooming on focus. `100dvh` is used so the layout follows mobile browser chrome.
- A `<noscript>` message explains JavaScript is required.

## Gaps

| Area                | Problem / idea                                                                                                                                                                                                             |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Screen readers      | A polite live region re-announces on every append; long outputs (`help`) may be verbose. Test with NVDA and VoiceOver. Consider announcing only new lines and exposing a "plain" mode.                                     |
| Colour contrast     | Dim tone is tuned for readability but was only checked by eye. Measure all four themes against WCAG AA.                                                                                                                    |
| Mobile input        | No Tab key and no arrow keys on a phone keyboard. Add an on-screen key bar (Tab, up, down, Ctrl+C). Autocorrect and capitalisation are off already.                                                                        |
| Mobile layout       | The bezel eats space on small screens. Consider hiding it under a width breakpoint.                                                                                                                                        |
| Selection / copy    | Works, but the block cursor and overlays are not part of the selection; verify across browsers.                                                                                                                            |
| SEO / link previews | Content is rendered client-side, so crawlers see an empty page. Add real `<meta>` and Open Graph tags, a short static HTML fallback inside `#root`, and `robots.txt` / sitemap. Consider pre-rendering the landing screen. |
| Deep links          | No URL to "run this command". Idea: `fuku.io/#/cat /etc/motd` or `?run=` that executes a safe allowlist of commands on load.                                                                                               |
| i18n                | English only.                                                                                                                                                                                                              |

## Tasks

- [ ] Measure contrast for each theme
- [ ] Screen reader pass (NVDA, VoiceOver)
- [ ] Mobile key bar
- [ ] Static fallback content, meta and Open Graph tags
- [ ] Decide on deep links
