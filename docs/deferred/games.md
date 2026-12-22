# Games and BBS-style content

**Status:** Not started

## Goal

Give the site something to _do_ besides run commands: a fake game, a text adventure, or BBS "door games", all launched from the shell (`/usr/games`).

## What exists today

- `/usr/games` exists and holds the generated telnet wrappers (`telehack`, `batmud`, `mystic-anet`).
- The interactive-program model (`io.readLine` loop) is proven by `chat` and `basic`.

## Ideas (pick one to start)

1. **Text adventure** in the Infocom tradition: rooms, items, a parser (`take lamp`, `go north`). Content as data (JSON/YAML in `shared/` or the API) so rooms can be added without code.
2. **Fake BBS** (`bbs`): main menu with message boards, "bulletins", a who's-online screen (can reuse chat presence), and door games. All local/fake, no telnet needed.
3. **MUD-lite**: shared world over WebSocket. Overlaps with [chat.md](chat.md); do chat first.
4. **Classic one-offs**: `hunt-the-wumpus`, `guess`, `hangman`, `fortune`. Cheap to write, good for filling `/usr/games`.

## Open questions

- Is game state per-visitor and ephemeral, or saved? (Needs [accounts-and-persistence.md](accounts-and-persistence.md).)
- Single-player only to start? Recommended.
- Tone: faithful retro, or tongue-in-cheek?

## Proposed approach

Start with a tiny engine: a game is `{ start(io): Promise<number> }`, and a `defineGame()` helper wraps it in a `Command` with `install: '/usr/games'`. Keep game content out of the command file so it can be tested without the terminal.

## Tasks

- [ ] Choose first game
- [ ] `defineGame()` helper
- [ ] Content format + loader
- [ ] Tests that play a scripted playthrough through the harness
