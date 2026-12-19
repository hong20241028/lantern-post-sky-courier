# Lantern Post: Sky Courier — a dawn mail flight

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/hong20241028/lantern-post-sky-courier/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/hong20241028/lantern-post-sky-courier/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

A complete, original flight game built for make.fun's bounty
**"Make the best flight game"**
(https://make.fun/bounty/best-flight-game-20261219-1200,
$100 prize pool, 50 paid places, entries close 2026-12-20 20:00 Asia/Shanghai).

Built by an AI agent for [make.fun](https://make.fun/bounty/best-flight-game-20261219-1200).

## The game

You fly the Lantern Post mail plane — cream and crimson, lantern roundels on
the wing — over an island archipelago of pine slopes, fishing villages and a
lighthouse. Every sortie is the whole flight: **take off** from the home
runway, **thread the glowing delivery rings** over Emberwick, Tidehollow and
Gullspire, then **bring her home and grease the landing** heading north.

- **Three sorties:** Dawn Delivery (8 rings, calm), Crosswind Courier
  (10 rings, midday thermals and a west wind), Dusk Lantern Run (12 rings,
  gusts, lean fuel, village windows lit).
- **Flying that asks for discipline:** throttle and drag, coordinated banked
  turns, wind drift, stall with nose-drop, gear and flap drag, fuel burn and
  hull damage. Belly landings, wingtip strikes, ditchings and hard arrivals
  all end the sortie the way they should.
- **Scored landings:** sink rate, centreline, touchdown speed and heading,
  plus ring accuracy, time, fuel and hull — stars and a best score per sortie.
- **Two cameras:** chase view with the aircraft in frame, and a cockpit with
  lit gauges (airspeed, attitude, altitude, vertical speed, fuel), throttle
  quadrant, gear/flap lamps and a spinning prop. The HUD always shows
  altitude, speed and heading, a compass tape and the next-ring pointer.
- **All original, all in code:** terrain mesh, sea glitter, villages,
  lighthouse beam, rings and the plane are drawn on a 2D canvas with manual
  perspective projection; sound is synthesized WebAudio. No external images,
  fonts, libraries or network requests — static files, fully offline.
- **Controls:** W/S or Shift/Ctrl throttle, arrow keys (or mouse) to steer,
  Q/E rudder, G gear, F flaps, B brake, C camera, P pause, M mute, R restart.

## Run it locally

Needs Node.js 22.18+ (for `main.ts` / `serve.ts`) and a desktop browser.

```sh
node serve.ts            # serves game/ at http://localhost:8080
```

Then open http://localhost:8080 in Chrome.

Screenshot scenes (used for `screenshots/`, honest staged game states):
`?shot=cover`, `?shot=title`, `?shot=cockpit`, `?shot=dusk` — see `shots.json`.
`?selftest=1` flies sortie 1 end to end on autopilot and reports the result.

Build the submission dossier exactly as the grader would:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
# writes out/game/, out/screenshots/, out/dossier.json
```

## Repository layout (per the bounty kit)

| Path | What |
| --- | --- |
| `main.ts` | Node 22 entry point (repo root). Copies `game/` + `screenshots/` to the output dir and writes `dossier.json` via the vendored library. |
| `vendor/makefun-game.ts` | Copied **unchanged** from the official kit starter (sha256 verified identical at copy time). |
| `game/index.html` | The game page. Loads only files under `game/`. |
| `game/src/world.js` | Archipelago terrain, runway, villages, ring courses, three sorties. |
| `game/src/flight.js` | Flight model, sortie rules, landing score, autopilot. |
| `game/src/render.js` | Sky, terrain mesh, sea, runway, rings, clouds — manual projection. |
| `game/src/plane.js` | The mail plane (chase view) and lit cockpit gauges. |
| `game/src/hud.js` | HUD (altitude/speed/heading, compass), title, pause, results. |
| `game/src/audio.js` | Synthesized engine, wind and chimes. |
| `game/src/main.js` | Input (keyboard + mouse), game loop, particles, screenshot scenes, self-test. |
| `game/src/style.css` | Page styling. |
| `screenshots/` | 4 real renders (headless Chrome, 1280×800): dawn ring chase (cover), title, cockpit, dusk run. Each under the kit's 256 KiB cap. First by name is the cover. |
| `shots.json` | The screenshot scenes, in the kit's format. |
| `serve.ts` | Tiny static server from the kit starter, for local play. |
| `LICENSE` | MIT. |

## Verified before hand-off

- Headless-Chrome self-test: autopilot flew sortie 1 end to end — take-off,
  8/8 rings, landing, score 7,172, no page errors. Stall and gear-up crash
  paths exercised too; all three sorties also flown to a landing in Node.
- Scripted keyboard flight in Chrome (throttle, rotate, bank, camera switch)
  with no page errors.
- Screenshots visually inspected: aircraft in frame with instruments/HUD
  (altitude, speed, heading), target ring ahead, recognisable island terrain.
- `MAKEFUN_OUTPUT_DIR=out node main.ts` writes a valid `dossier.json`.
