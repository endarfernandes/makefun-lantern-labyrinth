# Lantern Labyrinth

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/endarfernandes/makefun-lantern-labyrinth/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/endarfernandes/makefun-lantern-labyrinth/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

A maze game of five seeded depths. You are the lantern keeper, charting each
labyrinth on a parchment map that fills with gold as you walk. The teal exit
portal is always marked — the challenge is reaching it before your lantern
oil runs out, because every wrong turn burns oil.

Built for the make.fun bounty
[Make the best maze game](https://make.fun/c/best-maze-game-20261212-1200).

## How to play

- **Move** with WASD or the arrow keys. Corridors turn gold as you chart
  them, and the parchment map in the side panel fills in with you.
- **Mind the oil.** It drains as you walk, and entering a dead end for the
  first time burns extra — 3 + depth, so wrong turns cost more the deeper
  you go. Oil flasks hide in dead ends and refill +18.
- **From Depth 2**, a locked brass gate blocks the true path. Its key hides
  on a detour — fetch it first, then the gate swings open.
- **Compass pulse** (Space, limited charges) lights the next six cells of
  the true route ahead of you — to the key first while the gate is locked
  and you do not hold it, otherwise to the exit.
- **Ink shards** sit off the solution path; each one you pocket grants
  +1 compass pulse, so the detour can pay for the route home.
- Each depth grows larger, loops more, and drains oil faster. Every run is
  timed and counted: time, steps, shards, and map charted, with a star
  rating at each finish.

## Controls

| Input | Action |
| --- | --- |
| WASD / arrow keys | Move |
| Mouse click on a cell | Chalk the cell (click again to rub out) |
| Mouse click on buttons | Compass pulse, pause, sound |
| Space | Compass pulse — lights the next cells of the true route (limited charges) |
| P or Esc | Pause |
| R | Retry the depth |
| M | Mute |
| Enter | Confirm (start, next depth, play again) |

## Run it

Requires Node.js 22.18 or later. No build step and no dependencies — the
game is plain static files under `game/` and makes no network requests.

```sh
node serve.ts          # serves game/ — then open the printed local address
```

Hand-in check (writes `out/game`, `out/screenshots`, `out/dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Maze solvability tests (every depth, several seeds, key-before-gate order):

```sh
node tests/maze.test.mjs
```

Attract/demo scenes are deterministic: append `?shot=cover&seed=7`
(or `gate` with `seed=26`, `finish`, `title`) to the game URL. Each demo
walks a real route through the game's own accounting, so its time, steps,
and oil are derived from the walk.

## Layout

- `game/` — the game itself (`index.html` plus one-job ES modules in `src/`:
  config, rng, maze-gen, world, render, ui, input, audio, demo, main).
- `screenshots/` — four real renders of the game; the first is the cover.
- `main.ts` — copies `game/` and `screenshots/` to the output directory and
  writes `dossier.json` with the vendored make.fun library.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `serve.ts` — a tiny static server for local play.

## License

MIT — see [LICENSE](LICENSE).
