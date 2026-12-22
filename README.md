# Sunset Cove Kart Clash

[![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/Xcryptoid/best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/Xcryptoid/best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

A complete 8-kart racer on a sunset coastal market circuit: 3 laps against 7 named
AI rivals, drift-boost cornering, item boxes with comeback-weighted grants (turbo,
shield, slick trap, homing spark, triple turbo), a dirt shortcut cutting the
lighthouse hairpin, off-track slowdown, live lap/place/timer/minimap HUD, procedural
WebAudio engine and effects, and a full results table. Plain canvas + ES modules,
no assets, no network — open `game/index.html` via any static server
(`node serve.ts`, then http://localhost:8080).

## How to play

- Drive: Arrow keys / WASD (or hold the mouse and steer toward the pointer)
- Drift: hold SHIFT or SPACE while steering; release at blue/orange charge for a boost
- Item: E or ENTER — leaders roll defence, trailing racers roll speed
- Pause: P · Mute: M · Restart: R (from pause/results)
- `?seed=N` reproduces a race; `?shot=cover|grid|item|finish` stages screenshot scenes

## Layout

`main.ts` (Node 22, stdlib only) copies `game/` and `screenshots/` to `/output`
(or `MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` with the vendored kit library.
Game source is split into single-job modules under `game/src/` (track geometry,
kart physics/AI, items, rendering, input, audio, config, seeded RNG).
