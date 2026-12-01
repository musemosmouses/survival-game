# EMBERFALL — Survive the Long Night

[![Best Survival Game](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/c/best-survival-game-20261130-2200)
[![Rank](https://make.fun/badge/best-survival-game-20261130-2200/musemosmouses/survival-game/rank.svg)](https://make.fun/c/best-survival-game-20261130-2200)
[![Reward](https://make.fun/badge/best-survival-game-20261130-2200/musemosmouses/survival-game/reward.svg)](https://make.fun/c/best-survival-game-20261130-2200)

A complete original 2D top-down survival game, built for the make.fun bounty
**[Make the best survival game](https://make.fun/c/best-survival-game-20261130-2200)**.
You are the last ember-keeper on a wild island. Gather by day, build a
campfire before dark, and survive the wolves that hunt the night — and your
hunger. How many days can you last?

## What is in the game

- **A living island** — seeded tile world (seeded, so every `?seed=` rebuilds
  the same island): forest, river with sandy banks, rocks, berry bushes.
- **Full day/night cycle** — dawn, noon, dusk, then true dark with drifting
  fog. Firelight is the only safe light after sunset.
- **Gather** — chop trees for wood, mine rocks for stone, pick berries.
- **Craft & build** — campfire (light, warmth, cooking), wooden walls, spear,
  torch. Cook raw wolf meat at a fire; feed the fire wood to keep it alive.
- **Threat** — wolves stalk the dark and circle campfire light; a starving
  survivor may draw one out even by day. A slain wolf drops raw meat. The
  pack grows with every day you survive (2 + day/2 at night).
- **Survival pressure** — hunger drains constantly; an empty belly eats your
  health, a full belly slowly mends it. Berries help, cooked meat saves.
- **HUD** — health bar, hunger bar, day counter, sun/moon clock, resource
  satchel, 4-slot hotbar, toasts. Title screen, game-over screen, restart.
- **Sound** — tiny WebAudio synth (chop, craft, howl, hurt, eat). No files,
  no network, no libraries — pure HTML/CSS/JS under `game/`.

## How to play

Open `game/index.html` in a desktop browser (or `node serve.ts` and visit
`http://localhost:8080`). No install, no network.

| Key | Action |
| --- | --- |
| WASD / arrows | Move |
| Mouse | Aim |
| Click / Space | Attack (spear swing) |
| E | Gather (tree / rock / bush) |
| Q | Eat the selected food |
| B then 1–4 | Build menu: campfire, wall, spear, torch |
| C | Cook raw meat at a lit campfire |
| F | Feed wood into a nearby fire |
| 1–4 | Select hotbar slot |
| M | Mute |
| R | Restart after game over |

## Screenshots

The four shots in `screenshots/` are real renders of this code, staged
deterministically with URL presets (same URL, same frame):

- `1-day.jpg` — noon, chopping a tree, full HUD (`?shot=day&seed=7`)
- `2-night.jpg` — night, campfire burning, two wolves closing in (`?shot=night&seed=7`)
- `3-build.jpg` — morning camp: campfire ringed by walls, full satchel (`?shot=build&seed=7`)
- `4-fight.jpg` — spear swing against a wounded wolf (`?shot=fight&seed=7`)

## Source layout

- `game/index.html` — page + canvas, loads the scripts in order
- `game/js/world.js` — seeded island generation + tile/object rendering
- `game/js/player.js` — movement, hunger/health, eating, attacking
- `game/js/wolves.js` — night threat: stalking, circling firelight, biting
- `game/js/gather.js` — chop / mine / pick, with on-screen prompts
- `game/js/craft.js` — recipes, campfires, walls, cooking, feeding fires
- `game/js/hud.js` — bars, clock, hotbar, toasts, title / game-over screens
- `game/js/audio.js` — WebAudio synth sound effects
- `game/js/main.js` — game state, day/night cycle, lighting, camera, shots
- `main.ts` — entrypoint: copies `game/` + `screenshots/` to the output and
  writes `dossier.json` (skips dotfiles, never deletes the output dir)

## License

MIT — see `LICENSE` (SPDX-License-Identifier: MIT).
