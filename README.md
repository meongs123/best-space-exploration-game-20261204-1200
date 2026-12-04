# RIMLIGHT — skim the rim

[![make.fun bounty](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/meongs123/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/meongs123/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

**RIMLIGHT: skim the rim — dip deeper, scoop more fuel, pay in heat, bank it at the Far Light — 12 worlds, 96 survey sites, 8 fuel grades, 40 relics**

Entry for the make.fun bounty [best-space-exploration-game-20261204-1200](https://make.fun/bounty/best-space-exploration-game-20261204-1200) — "Make the best space exploration game". A 2D canvas top-down space exploration game, vanilla JavaScript, zero dependencies, no network requests, all art procedural in code.

## The hook: SKIM THE RIM

Fly a survey ship to a planet and dip into its glowing atmosphere band. The deeper the dip, the faster fuel scoops — but heat climbs with it. Scooped fuel is only **PENDING** until the ship climbs back out past the atmosphere edge: **BANK IT AT THE RIM**. If heat hits 100 first, the ship is ejected, all unbanked fuel is lost, and the hull takes −15.

## Score formula

```
SCORE = survey data + floor(total banked fuel / 10) + relics x 50
```

- Survey data: each of the 96 sites scanned adds its data value (100–160 by site tier).
- Banked fuel: every unit of fuel banked at the rim counts toward score at 1 point per 10 fuel.
- Relics: each of the 40 relics found adds 50 points.
- Win: survey all 96 sites (ATLAS COMPLETE) and reach the Far Light → Grade S.
- Lose: hull 0, or fuel 0 with no planet in reach (stranded).

## Parameters

| Parameter | Value |
|---|---|
| Worlds (planets) | 12 |
| Survey sites | 96 (12 x 8 per planet) |
| Fuel grades | 8 (one per planet pair, see table below) |
| Relics | 40 |
| Skim rate | +12 FUEL per metre of depth per second × fuel-grade multiplier (1.0–1.8, see table) |
| Heat rate | +1 HEAT per metre of depth per second (same at every grade) |
| Overheat | HEAT 100 → forced eject, pending fuel lost, HULL −15 |
| Thrust cost | 6 FUEL / second while thrusting (forward or reverse burn) |
| Travel cost | Plotting a course costs 10 + 1 per 200 u of distance, plus a 25-fuel reserve to scan on arrival |
| Scan cost | 25 FUEL per site scan |
| Starting fuel | 400 / 1000 tank |
| Starting hull | 100 |
| Seed | 20261204 (mulberry32, shown in the HUD) |

## Planets and fuel grades

A higher grade scoops faster per metre of depth — same heat. That is the
reason to burn fuel travelling to a far, high-grade world: Ember's grade-1
Cinder scoops 312 FUEL/s at 26 m; the Far Light's grade-8 Dawn scoops
562 FUEL/s at the same depth. The multiplier shows in the HUD ribbon
next to the planet name.

| # | Planet | Fuel grade | Skim × | Sites |
|---|---|---|---|---|
| 1 | Ember | Cinder (grade 1) | ×1.0 | 8 |
| 2 | Verdant | Leaf (grade 2) | ×1.1 | 8 |
| 3 | Azure | Tide (grade 3) | ×1.2 | 8 |
| 4 | Rust | Ochre (grade 4) | ×1.3 | 8 |
| 5 | Violet | Bloom (grade 5) | ×1.4 | 8 |
| 6 | Frost | Glint (grade 6) | ×1.5 | 8 |
| 7 | Amber | Honey (grade 7) | ×1.6 | 8 |
| 8 | Obsidian | Coal (grade 8) | ×1.8 | 8 |
| 9 | Coral | Reef (grade 1) | ×1.0 | 8 |
| 10 | Jade | Moss (grade 2) | ×1.1 | 8 |
| 11 | Ivory | Pearl (grade 3) | ×1.2 | 8 |
| 12 | Far Light | Dawn (grade 8) | ×1.8 | 8 |

## Travel (Tahap 2)

Open the star chart (**M**), click a planet: the chart shows the course
cost in fuel next to every world. Plotting the course deducts the cost
(10 + 1 per 200 u; Ember → Verdant is 2,832 u, 24 fuel) and the waypoint
autopilot flies the ship to an approach point outside the destination's
atmosphere. Arrival is logged ("Arrived at Verdant — Leaf fuel ×1.1")
and the whole game — skim, scan, render, HUD — follows the nearest
planet, so the new world's 8 sites scan exactly like Ember's. Tahap 2
opens the first 3 worlds (Ember, Verdant, Azure); the other 9 worlds
are on the chart and clickable, but the full 12-world atlas, upgrades,
and a reachable win land in Tahap 3.

## Tahap 2 status (4 Des 2026, ~21:05–23:30 WIB)

- Travel live: Ember → Verdant (2,832 u, 24 fuel, arrived 5.8 s,
  hull 100) and Azure; chart plots courses with the cost shown;
  arrival logged; skim/scan/render/HUD follow the nearest planet.
- M1: `PENDING n` beside rate/depth while skimming; `BANKED +n`
  kept 2 s after the bank. M4: bank banner + popup verified live
  (`BANKED +1148 FUEL`). m1–m6 all fixed (grade multiplier ×1.0–×1.8
  on fuel only; minimap labels; opaque HUD; shot 4 returns an error;
  Ember relic comment; FUEL `/1000` spacing).
- Charted-rim gate: only Ember/Verdant/Azure travelable; the other
  nine worlds are `uncharted` until Tahap 3 (win + upgrades stay
  Tahap 3 by design, not by accident).
- Probes: **24/24 PASS** (`node22 probes/probe.mjs`) — world hash
  still **51664ad0**.
- Live play (headless Chromium): 0 console errors, 0.49–0.61 ms/frame.
- Screenshots: `1-cover-skim.jpg` (89,905 B), `2-chart.jpg`
  (58,481 B — star chart, 12 planets, real run `?shot=2`),
  `3-heat.jpg` (89,226 B — depth 57 m, heat 90.6, PENDING 1087,
  real run `?shot=3`).
- Known gaps (honest): win still unreachable (atlas caps 24/96),
  no upgrades, no surface collision, M2/M3 polish pending — all
  Tahap 3. Do not submit this commit as an entry yet.

## Tahap 1 status (4 Des 2026, ~19:10–20:15 WIB)

- Hook SKIM THE RIM live as constants: +12 FUEL / +1 HEAT per metre of
  depth per second; pending fuel banks at the rim; overheat ejects and
  costs 15 hull. Skimming is the only refuel.
- Probes: **9/9 PASS** (`node22 probes/probe.mjs`) — skim 312 fuel/s at
  depth 26 m, bank, eject, scan, pending cap, score, determinism.
- World-gen hash (2 runs, seed 20261204): **51664ad0** — 12 planets,
  96 sites, 40 relics.
- Live play (headless Chromium): 0 console errors, 1.79 ms/frame.
- Cover shot: `screenshots/1-cover-skim.jpg` (1280×720, 89,905 bytes) —
  mid-skim at DEPTH 26 m, +312 FUEL/s, from a real staged run
  (`?shot=1`, 601 steps, frozen at depth 26.02 m).

## Controls

- **W / A / S / D** or **arrow keys**: thrust and steer (thrust burns fuel).
- **Mouse click**: set a waypoint — the ship steers toward it, braking
  on arrival; if the nose is turned away it flip-and-burns (reverse
  thrust) instead of coasting through the turn.
- **E** (near a site): scan the site (−25 fuel, +data, may find a relic).
- **M**: toggle the star chart — click a charted planet to plot a
  course there (fuel cost shown). **R**: restart after win/lose.

## Determinism

The world is generated from seed **20261204** with a mulberry32 generator; the seed is shown in the HUD and in the README. No `Date.now()` or `Math.random()` is used in the simulation — simulation time advances from the seed. Two runs from the same seed generate the same world (same planet layout, sites, and relics); this is verified by the determinism probe in PROGRESS.md.

## Play

Serve `game/` with any static server (`node serve.ts`, then open http://localhost:8080) and play in desktop Chrome. Screenshots live in `screenshots/`; shot scenes are driven by `?shot=N` with `window.__shotReady`. Hand-in check: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` writes `out/dossier.json` (verified 4 Des: 417,383 bytes, two runs byte-identical).

## Files

- `game/src/1-world.js` — seeded world generation (planets, sites, relics, stars, nebula)
- `game/src/2-skim.js` — the skim economy (depth, fuel pending, bank, heat, eject)
- `game/src/3-scan.js` — site scanning, discovery log, relics
- `game/src/4-render.js` — canvas rendering (nebula, planets, baked ship sprite, trail)
- `game/src/5-hud.js` — HUD, minimap, banners, discovery log
- `game/src/6-input.js` — keyboard + mouse + waypoint
- `game/src/7-shots.js` — shot scenes (`?shot=N`)
- `game/src/main.js` — game loop and wiring
- `DESIGN.md` — "THE BAR": competitor breakdown, Art Bible, palette
- `PROGRESS.md` — measured progress (FPS, probes, determinism)
