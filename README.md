# Chalk Up

A UK pub pool game for phones and computers, with realistic ball physics and spin. By Samderverse.

Play five pub regulars, winner stays on, two players on one phone, or practice.

## Put it live

1. Upload these files to the top level of a GitHub repository.
2. Go to Settings, then Pages. Choose "Deploy from a branch", then `main` and `/ (root)`.

There is no build step. Opening `index.html` straight from a folder won't work, because browsers block the scripts. It needs to be on a web address.

## Files

- `index.html`: page, menus and scoreboard
- `main.js`: 3D table, controls, camera, sound, chalk effects and game flow
- `physics.js`: table and ball sizes, ball movement, spin, cushions and pockets
- `room.js`: the pub, its lighting and the winner-stays-on board
- `wear.js`: the worn cloth and battered wood
- `cue.js`: power, chalk wear, miscues and cue angle
- `rules.js`: pub rules
- `ai.js`: the five regulars and how they choose shots
- `three.module.min.js`: Three.js 0.170.0, the 3D library (MIT, see `three-LICENSE.txt`)
- `manifest.json`, `icon-*.png`: home screen name and icon

Scores and settings are saved on each player's own device.
