# Dawnwind Courier

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/kuaiyu-ky/dawnwind-courier/rank.svg)](https://make.fun/)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/kuaiyu-ky/dawnwind-courier/reward.svg)](https://make.fun/)

A dawn ring-runner flight game. You are the courier of the archipelago:
thread **12 golden rings** over low-poly islands, lighthouses and waking
villages before the sun is fully up. Centre the hoop for PERFECT bonuses,
chain a combo, ride thermals off sunlit island flanks, and bring the
aircraft home with its hull whole for an S grade.

![Dawnwind Courier title screen](screenshots/1-title.jpg)

## Play

Serve the `game/` folder with any static HTTP server — no build step, no
network, no external assets. With Node 22:

```sh
node serve.ts
# then open the printed address in a desktop browser
```

Or hand the entry in exactly as the grader does:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Controls

| Input | Action |
| --- | --- |
| Mouse | Steer — pointer offset from centre banks and climbs/dives |
| `A` / `D` or `←` / `→` | Bank left / right |
| `W` / `S` or `↑` / `↓` | Climb / dive |
| `Shift` | Boost |
| `Space` | Brake / flare |
| `Enter` or click | Start, resume, fly again |
| `P` / `Esc` | Pause |
| `M` | Sound on / off |
| `R` | Restart the route |
| Touch drag | Steer |

## How it flies

- **Bank-to-turn with inertia** — roll into a turn, and remember that a
  hard bank costs lift while a climb bleeds airspeed.
- **Energy management** — dive to gain speed, boost for the straights,
  brake to tighten a turn. Below stall speed the nose drops and the
  warning sounds.
- **Scoring** — each ring pays by how centred your crossing was
  (PERFECT / GREAT / CLEAN), multiplied by a combo that grows with every
  clean ring and breaks on a miss or an impact. Hull and time bonuses
  land at the finish, with an S/A/B/C grade and a saved best time.
- **Weather** — gusting crosswind near the sea, and golden thermals
  curling off five islands that lift you for free.
- **Instruments** — compass strip with digital heading, speed and
  altitude tapes, vertical-speed readout, artificial horizon, route
  minimap, target marker with distance, hull and throttle gauges.
- **Sound** — fully synthesised WebAudio: engine hum tied to airspeed,
  wind, ring chime arpeggios that rise with your combo, stall beeper,
  impact thuds and a finish fanfare. No audio files.

## Layout

```
game/
  index.html        page shell (canvas + live status line)
  style.css         full-window canvas styling
  src/
    main.js         boot, screen state machine, fixed-step loop
    config.js       course, islands, thermals, flight constants
    world.js        deterministic archipelago + terrain height
    flight.js       flight model, ring scoring, damage, particles
    render.js       hand-rolled 3D projector: sky, sea, islands, rings
    aircraft.js     the courier aircraft, drawn as vector shapes
    hud.js          instruments and title/pause/win/loss screens
    input.js        keyboard, mouse and touch steering
    audio.js        synthesised engine, wind and chimes
    shots.js        deterministic ?shot=title|play|ring|finish scenes
screenshots/        1-title.jpg (cover), 2-play.jpg, 3-ring.jpg, 4-finish.jpg
main.ts             copies game/ + screenshots/ to /output, writes dossier
serve.ts            tiny static server for local play
vendor/             make.fun dossier library (kit copy, byte-identical)
```

Everything in `game/` is original — art, names, course and sound are all
generated in code. MIT licensed; see `LICENSE`.
