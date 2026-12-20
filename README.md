# Cinderwing Post

[![make.fun](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/c/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/azna110/cinderwing-post-540/rank.svg)](https://make.fun/c/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/azna110/cinderwing-post-540/reward.svg)](https://make.fun/c/best-flight-game-20261220-1200)

The dawn mail run over Pine Valley. You fly a little cream-and-cinder-red
biplane — mail sacks strapped behind the cockpit, scarf streaming — through
glowing delivery rings above a river valley of pine ridges and villages,
then bring her home to the strip before the fuel or the hull gives out.

An entry for the [make.fun best flight game bounty](https://make.fun/c/best-flight-game-20261220-1200).

## The sorties

1. **Dawn Valley** — five easy rings up the river in first light.
2. **Pine Narrows** — seven tighter rings at midday, a crosswind leaning
   on the valley.
3. **Stormlight Ridge** — nine rings at violet dusk with a storm
   shouldering in and barely enough fuel. Fly clean or glide home.

Threading a ring dead centre pays more than clipping its edge — and
clipping it costs hull. The landing is judged too: sink rate, smoothness,
time, fuel and hull remaining all feed the debrief ledger and your grade.

## Flying her

| Input | Does |
| --- | --- |
| `←` `→` or `A` / `D` | bank |
| `↑` `↓` | pitch (climb bleeds speed; too slow and she stalls) |
| `W` / `S` or mouse wheel | throttle |
| mouse / touch drag | steer like a stick |
| `B` or `Space` | brake on the landing roll |
| `C` | camera: chase, close chase, cockpit |
| `P` / `Esc` | pause |
| `M` | mute |
| `I` | invert pitch |
| `R` | restart the sortie |

Watch the compass tape for the next ring's bearing, the altitude and
airspeed tapes (the red band is the stall), the four lit gauges, and the
fuel and hull bars. `PULL UP`, `STALL` and `LOW FUEL` mean exactly what
they say.

## Running it

The game is static files under `game/` with no build step and no network
requests — every sound is synthesised, every hill is a seeded function.

```sh
node serve.ts          # then open http://localhost:8080
```

`main.ts` is the make.fun hand-in program: it copies `game/` and
`screenshots/` to `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes
`dossier.json` with the kit's `vendor/makefun-game.ts`.

## Layout

- `game/src/world.js` — valley terrain, river, villages, home strip
- `game/src/levels.js` — the three sorties and their ring courses
- `game/src/flight.js` — throttle, drag, stall, fuel, hull, landings
- `game/src/render.js` — projected heightfield, rings, runway, particles
- `game/src/plane-art.js` — the biplane, chase and cockpit views
- `game/src/hud.js` — compass, tapes, lit gauges, warnings
- `game/src/audio.js` — synthesised engine, wind and chimes
- `game/src/main.js` — state machine and fixed-step loop

MIT licensed; see `LICENSE`.
