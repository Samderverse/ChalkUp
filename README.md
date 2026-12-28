# Chalk Up

A UK pub pool game for phones and computers, with realistic ball physics and spin. By Samderverse.

Prototype 2: practice table only. No rules, opponents or online play yet.

## Put it live

1. Upload these files to the top level of a GitHub repository.
2. Go to Settings, then Pages. Choose "Deploy from a branch", then `main` and `/ (root)`.

There is no build step. Opening `index.html` straight from a folder won't work, because browsers block the scripts. It needs to be on a web address.

## Files

- `index.html`: page, buttons and menus
- `main.js`: 3D table, controls, camera, sound and set-ups
- `physics.js`: table and ball sizes, ball movement, spin, cushions and pockets
- `three.module.min.js`: Three.js 0.170.0, the 3D library (MIT, see `three-LICENSE.txt`)
- `manifest.json`, `icon-*.png`: home screen name and icon
