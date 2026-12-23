# Games and BBS-style content

**Status:** Partial

## Goal

Give the site something to _do_ besides run commands: a fake game, a text adventure, or BBS "door games", all launched from the shell (`/usr/games`).

## What exists today

- `hangman [category]`, `guess`, `wumpus` and `fortune` are in `app/src/commands/games/`, with ASCII art in `support/art.ts`. State is per game and nothing is saved.
- `defineGame()` (`support/define.ts`) wraps a game in a command installed in `/usr/games`.
- Words (`data/words.json`) come from [camalot's](https://gist.github.com/camalot/8d2af3796ac86083e873995eab98190d) and [cwfitzgerald's](https://gist.github.com/cwfitzgerald/61c9eed7f694c28d27a9) gists, filtered for length and unsuitable words. Fortunes (`data/fortunes.json`) come from [reggi/fortune-cookie](https://github.com/reggi/fortune-cookie) (MIT; the licence is served as `/fortune-cookie-LICENSE.txt`).
- `/usr/games` also holds the generated telnet wrappers (`telehack`, `batmud`, `mystic-anet`).
- The interactive-program model (`io.readLine` loop) is proven by `chat` and `basic`.

## Ideas (pick one to start)

1. **Text adventure** in the Infocom tradition: rooms, items, a parser (`take lamp`, `go north`). Content as data (JSON/YAML in `shared/` or the API) so rooms can be added without code.
2. **Fake BBS** (`bbs`): main menu with message boards, "bulletins", a who's-online screen (can reuse chat presence), and door games. All local/fake, no telnet needed.
3. **MUD-lite**: shared world over WebSocket. Overlaps with [chat.md](chat.md); do chat first.
4. **Classic one-offs**: done (`wumpus`, `guess`, `hangman`, `fortune`).

## Open questions

- Is game state per-visitor and ephemeral, or saved? (Needs [accounts-and-persistence.md](accounts-and-persistence.md).)
- Single-player only to start? Recommended.
- Tone: faithful retro, or tongue-in-cheek?

## Proposed approach

Build on `defineGame()`. Keep game content out of the command file so it can be tested without the terminal.

## Tasks

- [x] Choose first game
- [x] `defineGame()` helper
- [x] Tests that play a scripted playthrough through the harness
- [ ] Text adventure or fake BBS, with a content format and loader
- [ ] High scores
