# Deferred work

Everything stubbed or postponed in the MVP has a doc here. Each follows the same shape so it can be picked up cold:

> **Status** - **Goal** - **What exists today** - **Open questions** - **Proposed approach** - **Tasks**

| Doc                                                        | Status      | Summary                                                        |
| ---------------------------------------------------------- | ----------- | -------------------------------------------------------------- |
| [telnet-bridge.md](telnet-bridge.md)                       | Stub        | Browser to telnet/BBS/MUD through a WebSocket relay in the API |
| [chat.md](chat.md)                                         | Stub        | Live multi-user chat over WebSocket                            |
| [basic-interpreter.md](basic-interpreter.md)               | Stub        | A real BASIC (currently `PRINT "..."` only)                    |
| [games.md](games.md)                                       | Not started | A fake game / text adventure / BBS door games                  |
| [shell-features.md](shell-features.md)                     | Partial     | Pipes, redirects, globbing, scripts, aliases                   |
| [accounts-and-persistence.md](accounts-and-persistence.md) | Not started | Login, writable home directories, saved state                  |
| [crt-rendering.md](crt-rendering.md)                       | Partial     | ANSI colour, true barrel distortion, sound, extra fonts        |
| [accessibility-and-mobile.md](accessibility-and-mobile.md) | Partial     | Screen readers, mobile keyboards, SEO / no-JS fallback         |
| [deployment.md](deployment.md)                             | Not started | Hosting `fuku.io`, TLS, WebSocket proxying, CI/CD              |
| [testing-gaps.md](testing-gaps.md)                         | Partial     | Component and end-to-end tests                                 |

When you finish an item, update its doc (or delete it) and the table above.

## Template

```md
# Title

**Status:** Stub | Partial | Not started

## Goal

## What exists today

## Open questions

## Proposed approach

## Tasks

- [ ]
```
