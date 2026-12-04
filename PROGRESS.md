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

## Tahap 2 — done (4 Des 2026, ~21:05–23:30 WIB)

- Travel Ember → Verdant / Azure (3 charted worlds); star chart plots
  courses with a fuel cost by distance; arrival logs + flips
  `currentPlanet`; skim/scan/render/HUD follow the nearest planet.
- M1: `PENDING n` shows beside rate/depth WHILE skimming; `BANKED +n`
  kept 2 s after the bank. M4: bank banner (28 px) + popup (30 px,
  teal glow, opaque) verified live.
- m1: grade multiplier on skim fuel only (×1.0–×1.8), HUD ribbon
  shows planet + grade + multiplier. m2: minimap labels below dots,
  centred, clamped. m3: HUD panels + title ribbon fully opaque.
  m4: unimplemented shots return `frozen:false` + error. m5: Ember
  relic comment fixed (4, not 3). m6: wider gap before `/1000`.
- Shot 2 (star chart, 12 planets) + shot 3 (heat danger) staged from
  real runs; shots.json updated (1 + 2 + 3).
- Charted-rim gate: only 3 worlds travelable; the other nine are
  `uncharted` on the chart and refuse a course (B2/B3 stay Tahap 3).
- Steering: waypoint autopilot brakes (PD seek + braking-distance
  cap) + flip-and-burn reverse thrust; no more plunge through the
  band. The waypoint controller now also arcs around a planet's
  atmosphere to a far-side site, never clears a waypoint the player
  set on final approach, and dives in stages (band-edge point, then
  a radial descent at 55 u/s) so a depth-26 order holds its depth
  and the exit starts from a settled hover.
- Probes 9 → **24**, all PASS. World hash unchanged: **51664ad0**.

## Measured numbers (Tahap 2)

| Check | Result |
|---|---|
| Probes (`node22 probes/probe.mjs`) | **24/24 PASS** (9 Tahap 1 + 15 new) |
| Determinism, world-gen hash | **51664ad0** — unchanged from Tahap 1 |
| Travel Ember → Verdant (probe) | dist 2,831 u, cost 24 fuel, arrived 5.8 s, fuel 362 left, hull 100 |
| Travel live (headless Chromium) | course 24 fuel, arrived Verdant, scanned Verdant Flats +159 data, atlas 1/96 |
| Grade multiplier (probe, depth 26 m) | g1 312/s, g2 343/s, g8 562/s; heat 26/s at every grade |
| Bank on Verdant (probe) | pending 343.2 → banked +343 |
| M1 live (bank trace, 3 runs) | skim pending 114–211 → BANK banner + popup `BANKED +883 / +834 / +1228 FUEL`, fuel 999.6, hull 100, heat 59 / 57 / 86 at the bank |
| M1 in-band readability (probe) | pending 156 readable at 0.5 s in band; bank flash kept 2.0 s |
| Chart (probe) | 12/12 planets on-screen, hit-test round-trips; 9/11 course costs shown (Verdant/Azure/Amber hidden by real overlap) |
| Charted-rim gate (live) | Rust refused, fuel unchanged 371.17, banner `UNCHARTED — RUST LIES BEYOND THE SURVEY RIM`; Verdant accepted, 25 fuel, popup `COURSE SET — VERDANT (25 FUEL)` |
| Waypoint braking (probe) | depth-30 waypoint arrival, closest approach 652 u (surface 420), hull 100, heat 3 |
| Flip-and-burn reversal (probe) | reversed out of a depth-30 skim at 200 u/s inward, banked +264, hull 100, heat 35 |
| Arc to far-side site (probe) | east → Verdant Reach, closest approach 754 u (band edge 648), hull 100, heat 0 |
| Capped dive (probe) | depth-26 waypoint, max depth < 35 m, hull 100 |
| Console errors, live play + all shots | **0** |
| Frame cost, live play | **0.49–0.61 ms/frame** (one run 1.79 ms; budget 16.6 ms) |
| Shot 1 (`?shot=1`) | frozen, 601 steps, depth 26.02 m, pending 223.4, heat 18.6, hull 100, atlas 1 — identical to Tahap 1 |
| Shot 2 (`?shot=2`) | frozen, 136 steps, `chartOpen:true`, atlas 1 |
| Shot 3 (`?shot=3`) | frozen, 521 steps, depth 57.0 m, heat 90.6, pending 1087.4, hull 100 |
| Shot 4 (`?shot=4`) | `frozen:false`, error "shot 4 is not staged yet", `ready:false` (m4) |
| Screenshots | `1-cover-skim.jpg` 89,905 B; `2-chart.jpg` **58,481 B**; `3-heat.jpg` **89,226 B** — all 1280×720, ≤256 KiB |
| `game/` size | ~71 KiB (≤48 MiB), `index.html` 1,247 B (≤1 MiB) |
| `main.ts` dossier run | exit 0, `dossier.json` 417,383 bytes; **2 runs byte-identical** (output trees identical) |

## Probe results (Tahap 2, new probes — all PASS)

| Probe | Measured |
|---|---|
| travel: Ember → Verdant costs fuel, arrival flips planet | dist 2,831 u, cost 24, arrived 5.8 s, fuel 362, hull 100 |
| travel: Verdant site scans after arrival | Verdant Flats +159 data, atlas 1/96 |
| travel: nearest planet follows the ship | nearest 0 → 1 → 2 as the ship moves |
| travel: only the first 3 worlds are charted | CHARTED_PLANETS = 3; Rust..Far Light uncharted |
| grade: multiplier scales fuel, never heat | depth 26 m → g1 312/s, g2 343/s, g8 562/s; heat 26/s |
| bank on Verdant at grade-2 multiplier | pending 343.2 → banked +343 |
| hud state: pending in band; lastBanked kept 2 s | pending 156 at 0.5 s; bank flash 2.0 s |
| chart layout fits all 12 planets | 12/12 on-screen, hit-test round-trips |
| steering: waypoint autopilot brakes | closest approach 652 u, hull 100, heat 3 |
| steering: flip-and-burn reverses out of a skim | banked +264, hull 100, heat 35 |
| steering: arriving at a waypoint holds station | hover at depth-26 point, max depth < 38 m, drift < 80 u, hull 100 |
| steering: capped dive — a depth-26 waypoint holds its depth | max depth < 35 m, hull 100 |
| steering: waypoint arcs around the band to a far-side site | closest approach 754 u, hull 100, heat 0 |
| shot 2 staged (chart) | frozen, 136 steps, chartOpen true |
| shot 3 staged (heat danger) | frozen, 521 steps, depth 57.0 m, heat 90.6 |

## Bugs found and fixed in Tahap 2

1. Chart fixed scale (0.062) pushed Coral, Jade, Ivory off-screen.
   Fixed: dynamic fit — scale = min(1160/xSpan, 466/ySpan), all 12
   on-screen.
2. Waypoint autopilot flew at full thrust with no braking and coasted
   1.2 s through a 180° turn — a live trace showed a depth-30 dive
   waypoint plunging through the band and 3 ejects before the bank.
   Fixed: velocity PD seek (same controller as the shot autopilot) +
   flip-and-burn reverse thrust at −1.0 when the nose is >~115° from
   the needed acceleration. `flyStep` accepts signed thrust (fuel by
   magnitude); the flame renders from the bow on a reverse burn.
3. Root cause of the plunge found during the same trace: **no surface
   collision** — the ship can pass through a planet, and an eject from
   deep inside re-ejects. Not fixed in Tahap 2 (Tahap 3); braking +
   flip-and-burn is the mitigation, and it holds in every probe/live
   run since.
4. Chart labels: a planet's disc was painted over its neighbour's
   label (Azure's "0/8 sites" hidden behind Rust's disc). Fixed:
   two-pass drawing — all discs first, then all labels.
5. Cost-line clearance used a flat 110 px and hid 9 of 11 costs.
   Fixed: true-overlap threshold (55 + neighbour radius); 9/11 now
   show; Verdant/Azure/Amber are genuinely blocked and show the cost
   in the COURSE SET popup instead.
6. The footer controls hint ghosted through the 0.92-alpha chart
   overlay onto Rust's label. Fixed: hint hidden while the chart is
   open; overlay alpha 0.92 → 0.95; discs 2.2× → 1.6×; labels get a
   dark halo.
7. The long `uncharted — beyond the survey rim` line collided with
   Rust's site line. Fixed: shortened to `uncharted`.
8. Scope catch, mid-session: the travel machinery was planet-generic,
   so all 12 worlds were reachable — including a reachable win, which
   is Tahap 3 scope. Fixed: the charted-rim gate (`isCharted`,
   CHARTED_PLANETS = 3); Rust refused live with fuel unchanged.
9. Waypoint autopilot flew straight chords to far-side sites, cutting
   through the band (and the planet) — the live scan approach ejected
   twice before reaching the site. Fixed: arc detour in `readSteering`
   (walk the safe circle to the site's bearing, then descend radially);
   probe: closest approach 754 u, hull 100, heat 0.
10. Travel arrival nuked ANY waypoint: `game.step` cleared
    `state.waypoint` unconditionally when the arrival radius fired,
    so a site click made in the arrival window vanished and the ship
    coasted ballistically through the band. Fixed: the arrival only
    clears the travel waypoint itself (`state.travelWaypoint`,
    reference equality); a later waypoint survives. LESSON, same
    pass: first fix also cleared `state.waypoint` on every waypoint
    arrival — that made the ship coast on with its arrival velocity
    after a dive, sinking ~10 m deeper before the exit, which cooked
    the live exit. Reverted: arrival keeps the state waypoint, so
    the ship station-keeps (hovers) on the dive point; the marker is
    hidden once arrived (4-render.js) instead. Probe: hover holds
    depth < 38 m for 2.5 s (longer hovers eject by design — heat).
11. A depth-26 dive order arrived at depth 77: the waypoint PD's
    `dist*0.9` closing speed let the ship arrive at 300+ u/s and
    overshoot ~100 u before reverse thrust could stop it — and the
    exit then ejected. Fixed: braking-distance speed cap
    (`sqrt(2*65*dist)`) + a 55 u/s cap near the band (the shot
    autopilot descends at 55 for the same reason). Probe: max depth
    < 35 m on a depth-26 order, hull 100. Note for the record: the
    live verify script itself dived to 47 m for a while (it used
    `radius+148` assuming ATMO 200; the real ATMO_THICKNESS is 280)
    — the repeated exit ejects in that period were the script diving
    too deep, not the controller; at the correct depth-26 point the
    exit banks clean with hull 100.
12. Dive exits still ejected 4 of 6 live runs even at the correct
   depth: the ship arrived at the dive point with residual inward
   velocity and the wrong nose angle, so the exit's turn + braking
   took ~3 s in the band. Fixed: staged targeting in `readSteering`
   — an in-band waypoint is approached via the band-edge point on
   its bearing first, then descended radially at 55 u/s (the shot
   autopilot's pattern); far-side targets arc around the safe circle
   first. The exit now starts from a settled hover, not a hot
   arrival. Live re-verification 3× after this fix: 1 of 3 clean
   (the other two still ejected — the edge crawl only gated the
   approach, and a fast overshoot crossed into the band and released
   the gate). Follow-up: the edge point is now also a RETREAT —
   a ship inside the band moving faster than 40 u/s climbs back out
   to the edge point and slows down before descending, instead of
   blowing past the hold point. Live re-verification 3× after the
   retreat gate: 3/3 CLEAN (BANKED +883 / +834 / +1228, hull 100,
   heat 59 / 57 / 86 at the bank).

## Bugs found and fixed in Tahap 1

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

## Known defects (Tahap 2, honest)

- **Win still unreachable.** Atlas caps at 24/96 (3 charted worlds × 8
  sites); the win trigger needs 96/96. The full 12-world atlas, the
  win screen trigger, and upgrades (B2/B3 from QC Tahap 1) are Tahap 3
  per coordinator scope — the charted-rim gate enforces it.
- **No upgrades yet.** 3 upgrade tracks × 3 tiers (Scoop/Shield/Tank,
  bought with relics) land in Tahap 3 (B3).
- **No surface collision.** The ship can pass through a planet; an
  eject from deep inside re-ejects. Mitigated by waypoint braking +
  flip-and-burn (a depth-30 waypoint arrival stops 652 u out, hull
  100); a real collision response is Tahap 3.
- **M2/M3 (QC Tahap 1, Tahap 3 polish).** Headline still 15 px; the
  right side of the frame is still the emptiest area (no second
  distant planet, no nebula wash there). Not made worse in Tahap 2.
- **Chart cost lines for Verdant / Azure / Amber are hidden** by real
  label overlap; the cost still shows in the COURSE SET popup on
  click. Shot 4 (win) is not staged — Tahap 3.
- **Heat budget, by design:** a depth-26 dive + prompt exit banks
  clean (live: exit at heat ~31, hull 100). A depth-30 dive left
  unexited for ~2 s, or a dive ordered to ~47 m, ejects — the hook's
  risk/reward working as designed. The waypoint controller holds a
  dive point as a hover, so the player decides the exit moment; a
  first-time player who dives deep and dawdles will eject, which is
  the intended lesson, not a bug.
- **No sound.** WebAudio blips were cut for Tahap 1 scope; add in
  Tahap 3 if time allows, else leave silent.

## Next (Tahap 3)

Full 12-planet atlas (lift the charted-rim gate) + upgrades 3×3 +
win/lose reachable + shot 4 + M2/M3 polish + surface collision +
blind panel + re-QC.
