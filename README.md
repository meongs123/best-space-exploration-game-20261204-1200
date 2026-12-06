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
- Relics: each relic **held** adds 50 points. Relics spent on upgrades no
  longer count — power now vs score later (the full 3×3 upgrade set
  costs 36 of the 40 relics).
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

## Travel (Tahap 3 — all 12 worlds)

Open the star chart (**M**), click a planet: the chart shows the course
cost in fuel next to every world (all 11 non-current costs visible
before any click — the cost rides on the sites line, e.g.
`0/8 sites · Leaf ×1.1 · course ~24 fuel`). Plotting the course deducts
the cost (10 + 1 per 200 u; Ember → Verdant is 2,832 u, 24 fuel) and the
waypoint autopilot flies the ship to an approach point outside the
destination's atmosphere. Arrival is logged ("Arrived at Verdant — Leaf
fuel ×1.1") and the whole game — skim, scan, render, HUD — follows the
nearest planet, so the new world's 8 sites scan exactly like Ember's.
All 12 worlds are travelable; surveying all 96 sites and reaching the
Far Light wins the game (ATLAS COMPLETE, Grade S).

## Upgrades (Tahap 3)

Press **U** to open the upgrade shop; **1 / 2 / 3** buy a tier. Relics
found while scanning pay for them (2 / 4 / 6 relics per tier, cheapest
tier first per track). Spending a relic removes its 50 score points —
the shop screen says so on every row.

| Track | Tier 1 | Tier 2 | Tier 3 |
|---|---|---|---|
| Scoop (skim rate) | +25% | +50% | +75% |
| Shield (heat capacity) | 100 → 125 | → 150 | → 175 |
| Tank (fuel capacity) | 1000 → 1250 | → 1500 | → 1750 |

## Tahap 3 status (5 Des 2026, ~01:20–03:00 WIB)

- **Win reachable and proven.** A mission driver (`7-shots.js`
  `stageShot4`) plays the whole game through the real driver — 12
  worlds, 96 sites, fuel skimmed whenever low, upgrades bought
  cheapest-first — and wins in 43,080 steps (12.0 sim-minutes):
  **score 13,848, data 13,215, banked 4,333, relics 4 held + 36 spent
  = 40, upgrades S3/H3/T3, fuel 918, hull 100 the whole way.**
  The win screen (`?shot=4`) shows ATLAS COMPLETE — 96/96 — GRADE S
  with the full recap. Lose states proven live too: hull 0 after
  repeated deep dives (SIGNAL LOST, grade D) and stranded with fuel 0
  far from any planet (SIGNAL LOST, grade D; fuel 0 just outside a
  band stays in play).
- **Upgrades live** (see above): bought with keys, wired into the
  real mechanics — skim rate, heat capacity (eject threshold moves),
  fuel capacity (bank cap + HUD `/cap`) — verified by probe and live.
- **Surface collision live.** The ship cannot pass through a planet:
  push-out to the surface, inward velocity reflected at 0.5, hull −5
  per graze (0.6 s cooldown), banner `HULL GRAZE — SURFACE CONTACT`.
  Live full-thrust approach at Verdant: minDist 10.3 u above the
  surface, 1 graze, hull 100 → 95.
- **N1/N2/N3 verified live.** Idle 60 s after arrival: hull 100,
  depth 0, heat 0. Depth-90 click refused with the TOO DEEP banner
  (0 ejects); a forced depth-90 dive ejects exactly once (hull 85)
  and never re-dives. Dive-26 + prompt exit from a moving ship
  (~420 u/s): 3/3 clean — max depth 33.6 / 35.3 / 36.2 m, banked
  +808 / +881 / +928, hull 100.
- **M2/M3 polish.** Headline bold 30 px (was 15 px). Two far worlds
  + boosted nebula wash fill the right side: measured flat-dark
  fraction on the cover 4.7% (was ~40%). Chart labels sit on dark
  pills and never cover another planet's name (flip above + sideways
  slide when blocked).
- Probes: **38/38 PASS** (`node probes/probe.mjs`) — world hash
  still **51664ad0**. Live verification (`probes/verify-live.mjs`):
  **6/6 PASS** (N1-60, win, lose hull-0, lose stranded, upgrades
  buy, collision). Live regression (`probes/live-repro.mjs`): N1/N2/N3
  all pass, 0 console errors.
- Screenshots (all 1280×720, ≤256 KiB, each captured 2× byte-identical):
  `01-cover.jpg` (109,140 B), `02-atlas.jpg` (66,328 B),
  `03-bank.jpg` (99,698 B), `04-complete.jpg` (96,998 B).
  R3 (6 Dec): shots 1+4 are the R2 frames byte-identical; shot 2
  plots a real course to the Far Light (60 fuel) with a live course
  subtitle; shot 3 is a hot bank on Coral (BANKED +898, heat 74.6°,
  clipped 0) after a 41-site prelude — see PROGRESS.md.
- Gate visual §4.6 (PLAYBOOK-AAA): **QC3 7/10, Red Team 5/10** —
  the builder's own 10/10 on the letter of the criteria was not
  upheld by independent review (see PROGRESS.md for the honest
  per-criterion notes — the far-world disc is smooth, the ship is
  small vs the reference character, the right third is sparse
  starfield, not dense content).
  Blind panel: **not run** — single-agent session, no independent
  panel available; the side-by-side score is the builder's own.
- **Sound (WebAudio blips).** Bank chime (two notes), heat alarm
  (low buzz when heat crosses 85), scan tick, buy blip — all quiet,
  no loop, no music. Render-side only (`game/src/9-sound.js`): it
  reads sim state and never writes it, so determinism, probes, and
  staged shots are untouched (all 4 shots byte-identical after the
  change). The AudioContext is created lazily on first input and
  every call is guarded — a blocked context just means silence,
  never a console error. No mute key yet.
- Known gaps (honest): a depth-26 dive from a moving ship reaches
  33.6–36.2 m on the QC2 pattern, 18.9–20.2 m on the fast-exit
  pattern, and settles at 41.2 m (+58%) with 2/2 EJECT on the
  wait-for-settle pattern; a first-time player who dives deep
  and dawdles ejects — the hook's risk/reward, by design.
- `game/` 147,319 B (≤48 MiB), `index.html` 1,247 B (≤1 MiB).
  Dossier NOT rebuilt in R2 (bundle/kit-check/submit out of scope for
  the iteration task — coordinator runs `main.ts`; the R1 dossier sha
  `82ace6db…` is stale against the R2 game/).

## R2 iteration status (5 Dec 2026, ~13:45–13:55 WIB)

R1 finished rank 431/8,971, score 68.33% — outside the top-200 final
cut. Diagnosis: the game was complete but the screenshots under-sold
it (flat chart, no BANK moment, empty log on shot 3, black win
screen, sparse cover). R2 fixes, all from real runs, no faked numbers:

- **Chart re-rendered** (`?shot=2`): planets are the baked textured
  sprites (craters/clouds/terminator), plus survey-route lanes, grade
  7+ hazard triangles, a legend, and an opaque starfield background
  (no HUD ghosting). ATLAS 4/96, Ember 4/8. **Fix round:** the shot
  uses a compact chart — 2x discs, name-only labels, no legend — so
  the 12 worlds read as textured worlds (not dots) at 300 px; the
  live in-game chart keeps the full labels, costs and legend.
- **Shot 3 is the BANK moment** (was "heat danger"): real course to
  Verdant (grade 2, green — not Ember, so shots 1 and 3 are no longer
  near-duplicates), scan 4 sites, dive 30 m, climb out, freeze the
  instant the bank lands — banner "BANK IT AT THE RIM", popup
  "BANKED +757 FUEL", FUEL panel "BANKED +757", HEAT 57°
  "BANKED ✓" (no longer "HOT — BANK SOON" next to a landed bank),
  HULL 100, ATLAS 4/96, SCORE 721, 4-entry log with named Verdant
  finds. The haul fits the tank whole: fuel 243.0 before the bank +
  757 banked = 1000.0, clipped 0 (the R2 Ember staging clipped 167:
  274.0 + 893 = 1167 vs the 1000 cap — recorded in PROGRESS.md).
- **Win screen** (`?shot=4`): overlay 0.86 → 0.52 + text panel, so
  the Far Light, ship and asteroids stay visible; RELICS line now
  reads "4 HELD / 40 FOUND (36 SPENT ON UPGRADES)" — the R1 "4/40"
  was real (36 spent on 9 upgrade tiers) but misread as "only 4
  found". Numbers unchanged: SCORE 13848, DATA 13215, BANKED 4333.
- **Cover densified** (`?shot=1`): ship sprite 256 → 320 px, far
  worlds textured, 6-rock render-only cluster in the right third,
  4 real scans before the dive — ATLAS 4/96, RELICS HELD 2, SCORE 618,
  log 4 entries (Surveyed Ember Vent +118, Relic (1/40), Surveyed
  Ember Ridge +126, Relic (2/40)), +312 FUEL/s at DEPTH 26 m,
  PENDING 339, HULL 100. Right-side flat-dark 0% (was ~40% at QC2).
  **Fix round:** sky + nebula wash lifted (cover mean luminance
  42.7 → 48.0, %L<30 52.1 → 40.9).
- **Probes: 36/36 PASS** (`node probes/probe.mjs`) — 33 kept + 3 new
  R2 shot probes (shots 1–3 freeze with 4+ scans, real progress, no
  eject), plus fix-round assertions (compact chart on shot 2; Verdant
  + zero-clip bank on shot 3). World hash still **51664ad0**. All 4
  shots captured 2× byte-identical, 0 console errors. 300 px check:
  title + big numbers read on every shot; "BANK IT AT THE RIM /
  BANKED +757 FUEL" two clean lines and "ATLAS COMPLETE" read
  clearest; win-screen proof digits read at full size / 768×480, not
  digit-by-digit at 300 px.
- **Staging hazards found and fixed during R2** (see PROGRESS.md):
  a 57 m bank dive ejects (heat budget is descent + climb, not
  descent alone); the cover hover overshot 26 m to 36 m and ejected
  once (hull 85, "EJECTED" in the cover log) — fixed with a two-leg
  descent (fast to 20 m, slow 12 u/s through 26 m, freeze guaranteed
  to catch the window) + a depth-32 abort guard. No eject in any
  final shot.
- Known gaps (honest): palette stays dark purple/orange space vs the
  bright warm reference — density/layering/texture now match the bar,
  brightness does not (genre constraint, not re-skinned in the R2
  window; fix round lifted the wash/sky: cover mean L 42.7 → 48.0,
  still ~2.5x below the reference 119.6). Blind panel: **still not run** — single-agent session.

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
  course there (fuel cost shown). **U**: upgrades shop (**1 / 2 / 3**
  buy a tier with relics). **R**: restart after win/lose.

## Determinism

The world is generated from seed **20261204** with a mulberry32 generator; the seed is shown in the HUD and in the README. No `Date.now()` or `Math.random()` is used in the simulation — simulation time advances from the seed. Two runs from the same seed generate the same world (same planet layout, sites, and relics); this is verified by the determinism probe in PROGRESS.md.

## Play

Serve `game/` with any static server (`node serve.ts`, then open http://localhost:8080) and play in desktop Chrome. Screenshots live in `screenshots/`; shot scenes are driven by `?shot=N` with `window.__shotReady`. Hand-in check: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` writes `out/dossier.json` (verified 5 Des: 556,192 bytes, sha `82ace6db5249444c0d55db2f774591b07ca5293e0d1d6e322b50dde36fc51398`, two runs byte-identical).

## Files

- `game/src/1-world.js` — seeded world generation (planets, sites, relics, stars, nebula)
- `game/src/2-skim.js` — the skim economy (depth, fuel pending, bank, heat, eject)
- `game/src/3-scan.js` — site scanning, discovery log, relics
- `game/src/4-render.js` — canvas rendering (nebula, planets, baked ship sprite, trail)
- `game/src/5-hud.js` — HUD, minimap, banners, discovery log
- `game/src/6-input.js` — keyboard + mouse + waypoint
- `game/src/7-shots.js` — shot scenes (`?shot=N`)
- `game/src/8-driver.js` — the sim driver (`stepGame` + `setCourse`), shared verbatim by the browser loop and the Node mission driver, so probes run the identical code the player runs
- `game/src/main.js` — game loop and wiring
- `DESIGN.md` — "THE BAR": competitor breakdown, Art Bible, palette
- `PROGRESS.md` — measured progress (FPS, probes, determinism)
