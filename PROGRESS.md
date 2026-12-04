# PROGRESS.md — RIMLIGHT Tahap 1 (fondasi)

Sesi builder: 4 Des 2026 ~19:10 WIB (setelah bounty buka 19:00 WIB).
Anchor kit init: `makefun anchor 9e00735431ed6aebe70ef0e40dbb3edaecc685c4 round 34527651`.

## Tahap 1 — done

- 1 planet playable (Ember, #1 of 12) with full skim/bank/heat loop.
- 1 layered baked survey ship; thrust + steer (WASD/arrows) + click
  waypoint + E scan + M star chart + R restart; drift + rocket trail.
- Hook SKIM THE RIM complete as constants in code (`2-skim.js`).
- HUD: FUEL (big + live rate), HEAT, HULL, ATLAS x/96, RELICS x/40,
  SCORE, planet + fuel grade, seed, depth gauge, 4-line discovery log,
  minimap star chart, banners + popups. Title, chart, win/lose screens.
- Seeded determinism: mulberry32, seed 20261204, shown in HUD + README.
- Shot 1 staged from a real run (`?shot=1`, `window.__shotReady`).
- File layout for the judge: `1-world.js`, `2-skim.js`, `3-scan.js`,
  `4-render.js`, `5-hud.js`, `6-input.js`, `7-shots.js`, `main.js`.

## Measured numbers

| Check | Result |
|---|---|
| Probes (`node22 probes/probe.mjs`) | **9/9 PASS** (see below) |
| Console errors, live play (headless Chromium, 5.5 s) | **0** |
| Console errors, shot 1 run | **0** (favicon 404 fixed with `data:,` icon) |
| Frame cost, live play (smoothed `performance.now()` per tick) | **1.79 ms/frame** (budget 16.6 ms; ~558 fps equivalent headless) |
| Frames rendered in live check | 173 frames, phase title → play, ship flew (950,−380) → (598,−100), fuel 400 → 391 |
| Determinism, world-gen hash (2 runs) | **51664ad0** (identical) |
| World content | 12 planets, 96 sites, 40 relics, Ember relics 4, 210 stars, 6 nebulae, 24 asteroids, 42 debris |
| Shot 1 (`?shot=1&seed=20261204`) | frozen: true, 601 steps (10.02 s sim), DEPTH **26.02 m**, **+312 FUEL/s**, pending 223.4, heat 18.6, hull 100, ATLAS 1/96, SCORE 168, log "Surveyed Ember Hollow: mineral seam +168 data" |
| Screenshot `screenshots/1-cover-skim.jpg` | **1280×720 JPEG, 89,905 bytes** (≤256 KiB) |
| `game/` size | 71,038 bytes (~69 KiB, ≤48 MiB), 9 files |
| `game/index.html` | 1,247 bytes (≤1 MiB) |
| `main.ts` dossier run | exit 0, `dossier.json` 193,789 bytes; **2 runs byte-identical** (output trees identical) |

## Probe results (all PASS, `probes/probe.mjs`)

| Probe | Measured |
|---|---|
| skim depth 26 m | pending 312.0 fuel, heat 26.0 after 1.0 s |
| skim rate scales | depth 10 → 120/s, 50 → 600/s, 100 → 1200/s |
| bank at rim | pending 312 → banked +312, tank 712/1000, banner "BANK IT AT THE RIM" |
| overheat eject | eject at heat 100, lost 1200 pending, hull 100 → 85, heat reset 40 |
| scan | Ember Shelf +106 data, fuel −25, atlas 1, log entry written |
| determinism (world) | hash 51664ad0 on both runs |
| determinism (sim) | 600 identical steps → identical ship state (x 436.48, y −106.83, fuel 574.5, heat 76.1, pending 432.9) |
| pending cap | 3 s at depth 100 → pending capped at 2000 (raw 3600) |
| score formula | 240 data + 500 banked + 2 relics = 390 |

## Bugs found and fixed in this session

1. `ATMO_THICKNESS is not defined` in `4-render.js` — render died after
   the atmosphere band, so the first screenshot had no planet, no ship,
   no HUD. Fixed by importing it.
2. `bankedTotal` lived on `ship` but the economy read `state.bankedTotal`
   → score NaN. Fixed by moving it to top-level state.
3. `stageShot1` destructured `world`/`state` before `game.reset()`, so
   the autopilot steered a stale state while the real ship flew wild
   (7 ejects, hull 0). Fixed: reset first, then destructure.
4. Shot autopilot cut chords through deep atmosphere (eject during
   staging). Fixed: arc transit at safe radius 860 + radial descent.
5. Freeze checked after an extra step, so the rendered depth drifted
   (26.63 m → +320/s). Fixed: freeze check at loop top, break before
   stepping.
6. Site labels painted under the HUD strip; Far Light minimap label
   clipped at the box edge; favicon 404. All fixed.

## Known defects (Tahap 1, honest)

- **Only 1 screenshot.** The gate needs 3–4. Shots 2–4 (star chart,
  heat danger, win) land in Tahap 2 — do not submit this commit as an
  entry yet.
- **Win unreachable in Tahap 1.** ATLAS caps at Ember's 8/96; travel to
  the other 11 worlds + the Far Light win screen trigger land in Tahap 2.
  The win screen itself is drawn, just not reachable.
- **No upgrades yet.** 3 upgrade tracks × 3 tiers (Scoop/Shield/Tank,
  bought with relics) land in Tahap 2.
- **Right side of the cover frame is still the emptiest area** (stars +
  one asteroid). Denser than the first capture, but Tahap 3 polish
  should add a second distant planet in view.
- **No sound.** WebAudio blips were cut for Tahap 1 scope; add in
  Tahap 2 if time allows, else leave silent.

## Next (Tahap 2)

12-planet travel + 96 sites + upgrades + win/lose reachable + shots 2–4
+ blind panel + re-QC.
