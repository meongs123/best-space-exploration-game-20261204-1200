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
| Skim rate | +12 FUEL per metre of depth per second |
| Heat rate | +1 HEAT per metre of depth per second |
| Overheat | HEAT 100 → forced eject, pending fuel lost, HULL −15 |
| Thrust cost | 6 FUEL / second while thrusting |
| Scan cost | 25 FUEL per site scan |
| Starting fuel | 400 / 1000 tank |
| Starting hull | 100 |
| Seed | 20261204 (mulberry32, shown in the HUD) |

## Planets and fuel grades

| # | Planet | Fuel grade | Sites |
|---|---|---|---|
| 1 | Ember | Cinder (grade 1) | 8 |
| 2 | Verdant | Leaf (grade 2) | 8 |
| 3 | Azure | Tide (grade 3) | 8 |
| 4 | Rust | Ochre (grade 4) | 8 |
| 5 | Violet | Bloom (grade 5) | 8 |
| 6 | Frost | Glint (grade 6) | 8 |
| 7 | Amber | Honey (grade 7) | 8 |
| 8 | Obsidian | Coal (grade 8) | 8 |
| 9 | Coral | Reef (grade 1) | 8 |
| 10 | Jade | Moss (grade 2) | 8 |
| 11 | Ivory | Pearl (grade 3) | 8 |
| 12 | Far Light | Dawn (grade 8) | 8 |

Tahap 1 ships planet 1 (Ember) playable with the full skim/bank/heat loop; the full 12-planet atlas lands in Tahap 2.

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
- Known gap: only 1 screenshot so far (the gate needs 3–4); shots 2–4,
  12-planet travel, upgrades, and a reachable win land in Tahap 2.
  Do not submit this commit as an entry yet.

## Controls

- **W / A / S / D** or **arrow keys**: thrust and steer (thrust burns fuel).
- **Mouse click**: set a waypoint — the ship steers toward it.
- **E** (near a site): scan the site (−25 fuel, +data, may find a relic).
- **M**: toggle the star chart. **R**: restart after win/lose.

## Determinism

The world is generated from seed **20261204** with a mulberry32 generator; the seed is shown in the HUD and in the README. No `Date.now()` or `Math.random()` is used in the simulation — simulation time advances from the seed. Two runs from the same seed generate the same world (same planet layout, sites, and relics); this is verified by the determinism probe in PROGRESS.md.

## Play

Serve `game/` with any static server (`node serve.ts`, then open http://localhost:8080) and play in desktop Chrome. Screenshots live in `screenshots/`; shot scenes are driven by `?shot=N` with `window.__shotReady`. Hand-in check: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` writes `out/dossier.json` (verified 4 Des: 193,789 bytes, two runs byte-identical).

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
