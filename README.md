# Chalk Up

A UK pub pool game for phones and computers, with realistic ball physics and spin. By Samderverse.

Play five pub regulars, winner stays on, two players on one phone, a daily shot that's the same for everyone, or practice.

## Put it live

1. Upload these files to the top level of a GitHub repository.
2. Go to Settings, then Pages. Choose "Deploy from a branch", then `main` and `/ (root)`.

There is no build step. Opening `index.html` straight from a folder won't work, because browsers block the scripts. It needs to be on a web address.

## Files

- `index.html`: page, menus and scoreboard
- `main.js`: 3D table, controls, camera, sound, chalk effects and game flow
- `physics.js`: table and ball sizes, ball movement, spin, cushions and pockets
- `daily.js`: the daily shots
- `sound.js`, `sounds/`: your own sounds and music
- `room.js`: the pub, its lighting and the winner-stays-on board
- `wear.js`: the worn cloth and battered wood
- `cue.js`: power, chalk wear, miscues and cue angle
- `rules.js`: pub rules
- `ai.js`: the five regulars and how they choose shots
- `three.module.min.js`: Three.js 0.170.0, the 3D library (MIT, see `three-LICENSE.txt`)
- `manifest.json`, `icon-*.png`: home screen name and icon

## Adding sounds and music

Put the files in `sounds`, then add their names to `sounds/list.json`. Leave anything blank to keep the built-in sound.

| Name | When it plays |
| --- | --- |
| `strike` | Cue hits the white |
| `ball` | Two balls hit |
| `cushion` | Ball hits a cushion |
| `pot` | Ball drops in a pocket |
| `return` | Ball rolls down inside the table |
| `chalk` | Chalking the cue |
| `miscue` | Tip slips off the ball |
| `tick` | Last five seconds of the shot clock |
| `timeup` | Shot clock runs out |
| `win` | End of a frame |
| `pub` | Background chatter, looped |
| `music` | A list of tracks, played one after another |

Example:

```json
{
  "pot": "pot.mp3",
  "ball": ["click1.mp3", "click2.mp3", "click3.mp3"],
  "music": ["track1.mp3", "track2.mp3"]
}
```

The game comes with sounds for `strike`, `ball`, `pot`, `return` and `pub`. Sources: pool sounds by Sound Effect and Non Copyright Music, pub ambience by SoundTrekker (as used in Tilt).

Give a sound several files and one is picked at random each time. Volume follows how hard the ball was hit. WAV is best for short hits and MP3 for long tracks. OGG may not play on iPhones. Trim any silence from the start, or hits will sound late. Only use sounds you have the right to publish.

Scores and settings are saved on each player's own device.
