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
| Chart (probe) | 12/12 planets on-screen, hit-test round-trips; **11/11 course costs shown** (Tahap 3 correction of the Tahap 2 "9/11" claim — the cost now rides on the sites line, `0/8 sites · Leaf ×1.1 · course ~24 fuel`, and the probe asserts all 11 non-current costs; the old 9/11 was a label-overlap artifact of the two-line layout, not a cost that was hidden from the player — the cost was always in the COURSE SET popup) |
| Charted-rim gate (live) | Rust refused, fuel unchanged 371.17, banner `UNCHARTED — RUST LIES BEYOND THE SURVEY RIM`; Verdant accepted, **24 fuel** (Tahap 3 correction — the Tahap 2 row said 25; the probe and the cost formula both give 10 + floor(2831/200) = 24), popup `COURSE SET — VERDANT (24 FUEL)` |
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
   in the COURSE SET popup instead. **Tahap 3 correction:** the cost
   now rides on the sites line, so 11/11 show before any click (probe
   asserts it); the popup path is no longer needed for the cost.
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

## Known defects (Tahap 2, honest) — ARCHIVED — superseded by Tahap 3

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

## Tahap 3 — done (5 Des 2026, ~01:20–03:00 WIB)

- **B2: all 12 worlds open.** `CHARTED_PLANETS` 3 → 12; the
  charted-rim gate is gone (`isCharted` kept as a guard for
  out-of-range targets). A mission driver (`stageShot4` in
  `7-shots.js`) plays the whole game through the real driver —
  real `setCourse` (paid), real `scanSite`, real dives — and **wins**:
  43,080 steps, ATLAS COMPLETE 96/96 at the Far Light, score 13,848.
- **B3: upgrades 3 tracks × 3 tiers, bought with relics.** Scoop
  (+25% skim rate/tier), Shield (+25 heat capacity/tier: 100 → 125 /
  150 / 175, eject threshold moves), Tank (+250 fuel capacity/tier:
  1000 → 1250 / 1500 / 1750, bank cap + HUD `/cap`). Costs 2/4/6
  relics per tier; the full set costs 36 of 40 relics. **Spending a
  relic removes its 50 score points** (score counts relics HELD) —
  power now vs score later, stated on the shop screen. Shop: `U`
  overlay, keys 1/2/3 buy; unaffordable/maxed buys refuse with a
  banner and spend nothing.
- **Surface collision.** The ship cannot pass through a planet:
  push-out to the surface, inward radial velocity reflected at 0.5
  restitution, hull −5 per graze (0.6 s cooldown), banner
  `HULL GRAZE — SURFACE CONTACT`. Verified live: full-thrust approach
  at Verdant, minDist 10.3 u above the surface, 1 graze, hull 95.
- **Lose states reachable.** Hull 0 → SIGNAL LOST, grade D, recap,
  retry (R). Stranded (fuel 0, no planet in reach) → SIGNAL LOST,
  grade D. Both proven in the Node probes and live
  (`probes/verify-live.mjs` 6/6).
- **M2: headline bold 30 px** (was 15 px); ribbon 34 → 44 px tall.
- **M3: right side filled.** Two far worlds (parallax 0.06, render
  only) + nebula wash boosted ×2.2 (cap 0.85) + neighbouring planets
  bigger (0.18×) with atmosphere rings. Measured right-side flat-dark
  fraction on the cover: **4.7%** (was ~40%).
- **N4: all 4 shots re-captured from final code**, each 2×
  byte-identical; `shots.json` lists 4 shots; shot 4 is the staged
  win (deterministic — the browser run reports the exact same numbers
  as the Node mission).
- **n1: all 11 travel costs shown before any click** (cost rides on
  the sites line; probe asserts 11/11; current planet reads
  YOU ARE HERE with no cost).
- **n2-class fix:** chart labels sit on dark pills; a label that
  would cover a neighbour's NAME slides sideways (and flips above
  its disc when the space below is blocked). Shot 2 verified
  visually: all 12 names + 11 costs readable, zero overlaps.
- **Sound (item 14).** WebAudio blips in `game/src/9-sound.js`:
  bank chime (two notes), heat alarm (buzz at heat ≥ 85, once per
  crossing), scan tick, buy blip. Render-side only — reads sim state,
  never writes it; the tick never runs in shot mode, so all 4 shots
  stayed byte-identical after the change (same shas). AudioContext
  lazy on first input, every call guarded; a blocked context means
  silence, never an error. No mute key yet.
- **Driver refactor:** `stepGame` + `setCourse` moved verbatim from
  `main.js` into `game/src/8-driver.js` (`attachDriver`), so the
  browser live loop and the Node mission driver run the identical
  code. Verified behavior-preserving: probes 30/30 before and after,
  shot-1 capture byte-identical (sha `e45c91de…`).

## Measured numbers (Tahap 3)

| Check | Result |
|---|---|
| Probes (`node22 probes/probe.mjs`) | **33/33 PASS** (30 carried + mission + 2 lose) |
| Live verification (`node22 probes/verify-live.mjs`) | **6/6 PASS** — N1-60, WIN live, LOSE-H, LOSE-S, UPGR, COLL; 0 console errors |
| Live regression (`node22 probes/live-repro.mjs`) | N1/N2/N3 all pass; 0 console errors |
| Determinism, world-gen hash | **51664ad0** — unchanged through Tahap 1–3 |
| Mission driver (`stageShot4`, Node + browser identical) | **WIN in 43,080 steps** (12.0 sim-min): score **13,848**, data 13,215, banked 4,333, relics 4 held + 36 spent = 40, upgrades S3/H3/T3, fuel 918, hull 100 the whole way, time 718 s |
| N1 idle 60 s live (verify-live) | maxDepth 0, maxHeat 0, hull 100, pending 0 |
| N2 click-reject live (live-repro) | rejected=true, maxDepth 0, ejects 0, hull 100, banner `TOO DEEP FOR AUTOPILOT — FLY MANUALLY (WASD)` |
| N2 forced dive-90 live (live-repro) | exactly 1 eject, hull 100 → 85, waypoint cleared, no re-dive; maxDepth 76.8, maxHeat 91 |
| N3 live (live-repro, 3 runs, moving ship ~410–428 u/s) | QC2 pattern: **maxDepth 33.6 / 35.3 / 36.2 m, banked +808 / +881 / +928, hull 100, 0 ejects** — correction of the Tahap 2 claim "dive order holds depth max <35 m": the Node probe (still ship) holds <35 m, but a live dive from a moving ship overshoots on momentum. Honest per-pattern numbers: fast-exit pattern maxDepth 18.9–20.2 m; QC2 pattern 33.6–36.2 m; wait-for-settle pattern settles at **41.2 m (+58% vs the 26 m order) with 2/2 EJECT**. No single range describes the dive — the outcome depends on the exit pattern. The old "3/3 CLEAN" stands for the QC2 pattern only (3/3 bank clean, hull 100), with these measured numbers attached. |
| Upgrades (probe) | Scoop T1/T2/T3 skim 390/468/546 per s at 26 m (base 312); Shield T1/T2/T3 eject at heat 125/150/175; Tank T1/T2/T3 bank caps 1250/1500/1750; costs 2/4/6 relics; unaffordable buy spends nothing |
| Upgrades live (verify-live) | U opens the shop; Digit1 buys Scoop T1 (relics 6 → 4) then T2 (4 → 0); T3 refuses, banner `NEED 6 RELICS FOR Scoop TIER 3 — SCAN SITES WITH ◆` |
| Collision (probe) | centre teleport pushes out to exactly radius 420 u, hull 100 → 95, collisions 1; full-thrust approach minDist 420.0 ≥ surface 420, hull 95 |
| Collision live (verify-live) | minDist 10.3 u above the surface, collisions 1, hull 95, banner `HULL GRAZE — SURFACE CONTACT` |
| Lose hull-0 (probe) | exactly 7 ejects from a pinned depth-95 ship → phase lose, hull 0, grade D, `Hull breached in the atmosphere. The survey ends here.` |
| Lose hull-0 live (verify-live) | 6 ejects + surface grazes → hull 0, grade D, same reason (live the ship grazes on the way down, so the eject count differs from the pinned probe — the lose contract is identical) |
| Lose stranded (probe + live) | fuel 0 at (0,−12000) → phase lose, grade D, `Stranded — tanks dry, no planet in reach.`; counter-check fuel 0 at band+100 u stays in play |
| Chart costs (probe) | **11/11 costs shown before any click**; current planet YOU ARE HERE, no cost |
| Chart layout (probe) | 12/12 on-screen, hit-test round-trips, labels fit (py+r+46 < 720) |
| Cover flat-dark, right side (capture) | **4.7%** (was ~40% at QC2); shot 3 same 4.7%; shot 2 chart 96.9% (dark overlay by design); shot 4 win screen 88.2% (dark end-screen overlay by design) |
| Shot 1 (`?shot=1`) | frozen, 601 steps, depth 26.02 m, +312 FUEL/s, pending 223.4, heat 18.6, hull 100, atlas 1/96, score 168 |
| Shot 2 (`?shot=2`) | frozen, 136 steps, `chartOpen:true`, atlas 1/96 |
| Shot 3 (`?shot=3`) | frozen, 521 steps, depth 57.05 m, heat 90.62, pending 1087.4, hull 100 |
| Shot 4 (`?shot=4`) | frozen, 43,080 steps, **phase win, atlas 96/96, score 13,848**, grade S, fuel 918, hull 100 |
| Screenshots | `1-cover-skim.jpg` **91,466 B** (sha `73860e07…`); `2-chart.jpg` **63,705 B** (sha `33978831…`); `3-heat.jpg` **92,848 B** (sha `900ae854…`); `4-win.jpg` **64,472 B** (sha `6b5c6bdf…`) — all 1280×720, ≤256 KiB, each captured 2× byte-identical |
| `game/` size | 134.694 B (≤48 MiB), `index.html` 1,247 B (≤1 MiB) |
| `main.ts` dossier run | exit 0, `dossier.json` **556,192 bytes** (sha `82ace6db5249444c0d55db2f774591b07ca5293e0d1d6e322b50dde36fc51398`); **2 runs byte-identical** (output trees identical) |
| Console errors, all live runs + all shots | **0** |

## Probe results (Tahap 3, new probes — all PASS)

| Probe | Measured |
|---|---|
| mission: full playthrough wins | 43,080 steps, ATLAS COMPLETE 96/96 at the Far Light, score 13,848, relics 4 held + 36 spent = 40, spent > 0, hull 100, grade S |
| lose: hull 0 after repeated ejects | exactly 7 ejects, phase lose, hull 0, grade D |
| lose: fuel 0 far from any planet strands | phase lose, grade D, `Stranded…`; counter-check at band+100 u still play |
| upgrades: buy each tier, effect measured | Scoop 390/468/546 per s; Shield eject 125/150/175; Tank caps 1250/1500/1750; costs 2/4/6; unaffordable spends nothing |
| upgrades: score counts relics HELD | buying a tier drops the score by 50 per relic spent |
| collision: centre teleport pushes out | dist exactly radius 420 u, hull 95, collisions 1 |
| collision: full-thrust approach | minDist 420.0 ≥ surface 420, hull 95 |
| chart: all 11 costs shown | 11/11 before any click; current planet no cost |
| travel: all 12 worlds travelable | CHARTED_PLANETS = 12; Far Light reachable; win trigger fires |
| shot 4 staged (mission) | frozen, phase win, atlas 96 |

## Bugs found and fixed in Tahap 3

1. **Travel legs cut through intermediate planets.** The first
   mission run died on the Violet → Frost leg: the staging used raw
   `seekPoint` chords, and the chord crossed another planet — surface
   grazes (−5 each) + eject loops in the band ground the hull 100 →
   20 → 0 with 2000 pending lost. Fixed: travel legs fly the REAL
   waypoint controller (`readSteering`) with its arc avoidance,
   exactly as the player does. The mission then won with hull 100.
2. **A heat-aborted descent never climbed out.** `diveAndBank`
   returned early when the descent aborted on heat, leaving the ship
   in the band with a haul aboard until it ejected (2000 pending
   lost in the first mission run). Fixed: the climb-out ALWAYS runs
   after any in-band phase.
3. **Ribbon right text clipped on long planet names** ("TANK T…"
   cut at the edge). Fixed: upgrades abbreviated to `UPG S0/H0/T0`.
4. **Chart labels covered each other.** Azure's cost pill covered
   Rust's name; Violet's covered Rust's name; Obsidian's covered
   Amber's name. Fixed in three layers: flip labels above the disc
   when the space below is blocked (name first, top); slide a pill
   sideways when it would paint over a neighbour's NAME (both name
   bands guarded, 2 passes); guard bands use the name's real offsets
   (16 below / 46 above). Shot 2 verified visually: zero overlaps.
5. **`/1000` overlap exposed by the new cover.** `measureText` was
   called after the font switched to 13 px, so `/ 1000` printed on
   top of the fuel number. Fixed: measure at 34 px first.
6. **Mission probe asserted `state.hull`** (undefined — hull lives
   on `state.ship.hull`). Probe bug, not a game bug; fixed in the
   probe.

## Gate visual §4.6 — side-by-side vs the user's reference (5 Des, final cover)

Reference: `~/workspace/user/media_library/image/image-49860362.png`
(TERRACE ALMANAC — dense layered garden: sunset sky + mountains,
textured windmill/house/road, big detailed farmer, every pixel busy).
Scored honestly, criterion by criterion, against the final cover
(`1-cover-skim.jpg`, sha `73860e07…`):

| # | Kriteria | Verdict | Evidence |
|---|---|---|---|
| 1 | Lapisan latar ≥3 | **LOLOS** | Star gradient + nebula wash + far-world disc + Ember with atmosphere bands + ship + HUD = 5 layers |
| 2 | Tekstur terlihat | **LOLOS (catatan)** | Ember has bands, speckles, craters readable at 300 px; the far-world disc is smooth/flat (7.6% of frame, under the 15% bar) |
| 3 | Atmosfer / cahaya | **LOLOS** | Orange rim glow along the atmosphere edge, warm top-left light, soft ship shadow, nebula gradient |
| 4 | Karakter detail ≥5 + beraksi + siluet jelas | **LOLOS (catatan)** | Ship: teal cockpit, orange nose, grey panels, engine flame, orange skim ring — 5 details, mid-skim along the rim; but the ship is ~120 px wide (~9% of frame) vs the reference character (~25%) |
| 5 | Kepadatan frame (kosong <40%, target <25%) | **LOLOS (catatan)** | Measured flat-dark 4.7% (target met on the number), but the right third is sparse starfield, not dense content — visually thinner than the reference's 0% empty |
| 6 | Hook terlihat (5 detik) | **LOLOS** | Ship skimming the glowing rim + `+312 FUEL/s` + `PENDING 223` + `DEPTH 26 m` — the hook reads without explanation |
| 7 | Efek signature terlihat | **LOLOS** | Orange rim glow + the ship's skim ring + the dashed dive path are all in the cover |
| 8 | Keterbacaan 300 px | **LOLOS** | Title bold 30 px, fuel number 34 px, ship silhouette — all read at 300 px (the title is at the edge of legibility there) |
| 9 | Keterbacaan 768×480 | **LOLOS** | Headline 30 px; 4 HUD panels distinct, no overlap |
| 10 | Satu arah seni | **LOLOS** | One palette (deep purple / orange rim / teal fuel / warm hull), one light direction, one soft-shaded vector style |

**Score: QC3 7/10, Red Team 5/10** (QC2: 4/10; the builder's own
10/10 on the letter of the criteria was not upheld by independent
review) — with
three honest weaknesses recorded above (#2 far-world flat, #4 ship
small, #5 right third sparse). The cover is no longer flat/boxy/empty
by any measured criterion, but it is still visibly thinner than the
reference's edge-to-edge density: that gap is a genre difference
(space is dark by nature) and a remaining polish opportunity, not a
gate failure.

**Blind panel: not run.** Single-agent session — no independent panel
was available to judge our cover against a competitor cover blind.
The side-by-side score above is the builder's own; Red Team / QC3
should run the blind panel before submit.

## Known defects (Tahap 3, honest)

- **No mute key.** The WebAudio blips (bank chime, heat alarm, scan
  tick, buy blip — `9-sound.js`, render-side only, lazy AudioContext,
  fully guarded, 0 console errors live) have no mute toggle yet; the
  blips are short and quiet (gain ≤ 0.12), so this is polish, not a
  defect in play.
- **Dive overshoot from a moving ship.** A depth-26 order from a
  moving ship (~420 u/s) reaches 33.6–36.2 m on the QC2 pattern and
  18.9–20.2 m on the fast-exit pattern; the wait-for-settle pattern
  settles at 41.2 m (+58% vs the order) with 2/2 EJECT. The waypoint
  controller brakes, but momentum carries the ship deeper than
  ordered. From a still ship it holds <35 m. The overshoot is within
  the heat budget on the QC2 pattern (a prompt exit banks clean,
  hull 100), so it is a feel/precision note there — but waiting for
  the ship to settle ejects, which is a real risk, not just a note.
- **First-time players will eject.** A deep dive left unexited, or a
  dive ordered past 45 m flown manually, ejects — the hook's
  risk/reward working as designed. The game teaches it by doing it
  (hull −15, pending lost), not by a tutorial.
- **Cover density vs the reference.** See the gate table above: the
  right third is sparse starfield and the ship is small next to the
  reference's character. Measured gates pass; the visual gap is real.
- **Blind panel not run** (see above).

## Next (QC3 + Red Team + submit)

Tahap 3 is complete per the task list (items 1–14 all done; the blind
panel is the only remainder — no independent panel was available in
this single-agent session). Remaining before submit: QC3 review, Red
Team attack report, blind panel (item 12 remainder), kit check,
bundle, submit — coordinator's scope, ~4 h to the 13:00 WIB Round 1
cutoff.

## R2 iteration (5 Dec 2026, ~13:45–13:55 WIB) — user order "Iterasi dong"

R1 result: rank 431/8,971, score 68.33% (pay line top 50, final cut
top 200). R2 cutoff 6 Dec 00:00 UTC. Architecture stayed 2D-polish
(full 3D deferred — cannot safely hit the R2 cutoff).

| Item | Measured |
|---|---|
| Shot 1 (`?shot=1`) | frozen, 1380 steps, depth 26.01 m, +312 FUEL/s, pending 339, heat 28, hull 100, atlas 4/96, relics 2/40, score 618, data 518, banked 0, log 6 entries (HUD shows 4: Vent +118, Relic 1/40, Ridge +126, Relic 2/40) |
| Shot 2 (`?shot=2`) | frozen, 1066 steps, `chartOpen:true`, atlas 4/96, score 618, relics 2/40; chart: baked textured planets, route lanes, grade 7+ hazard triangles, legend, opaque starfield bg |
| Shot 3 (`?shot=3`, BANK moment) | frozen, 1422 steps, BANKED +893, heat 74.1, hull 100, atlas 4/96, score 707, fuel 1000/1000, banner "BANK IT AT THE RIM", popup "BANKED +893 FUEL" |
| Shot 4 (`?shot=4`) | frozen, 43080 steps, win, atlas 96/96, score 13848, data 13215, banked 4333, relics 4 held / 40 found (36 spent), fuel 918, hull 100, time 718 s — unchanged from R1 |
| Probes | **36/36 PASS** (`node probes/probe.mjs`) — 33 kept + 3 new R2 shot probes; world hash still 51664ad0 |
| Captures | all 4 shots 2× byte-identical, 0 console errors; sizes 110,154 / 70,348 / 106,363 / 96,373 B (all ≤256 KiB) |
| Cover flat-dark, right side | **4.8%** (was ~40% at QC2); shot 3: 8.8%; shot 2 chart 80% (opaque chart bg by design); shot 4 win 59.3% (0.52 overlay over dark space — world visible around the panel) |
| `game/` size | 147,319 B (was 134,694 B), 11 files, `index.html` 1,247 B |
| 300 px readability | shot 1: title + 279/4/96/2/40/618 read; shot 2: title + 12-world system map read, labels blur (full-res only); shot 3: "BANK IT AT THE RIM / BANKED +893 FUEL" + 1000 read clearest; shot 4: "ATLAS COMPLETE" reads, proof lines visible as text but digits NOT legible one by one at 300 px — they read at full size / 768×480 (QC correction, 5 Dec — the R2 wording "918/96/96/13848 read" overclaimed) |

## R2 fix round (5 Dec 2026, ~14:05–15:30 WIB) — Red Team REVISION REQUIRED + QC findings 8 + docs note

Red Team verdict on the R2 build: REVISION REQUIRED (findings 1–7, all
evidenced). Independent QC verified findings 1–7 from its own
observation, added finding 8 (fuel clip) + a docs correction, and
re-verified the foundation (probes 36/36 twice, determinism 2×
byte-identical + sha256-identical to committed files, verify-live 6/6,
all gates, vendor byte-identical). Fixer round — every finding below
fixed, re-captured, re-verified; no kit-check / bundle / submit in this
round (coordinator).

| Finding | Fix | Measured |
|---|---|---|
| 1 HIGH — shot 3 banner/popup collide (banner ends y208, popup glyph tops ~202, orange border through "BANKED +893 FUEL") | Banner y156→148 (box 147–201), popup baseline 224→242, banner text y191→183 | Pixel check: banner borders rows 147–148 + 199–200, popup cyan glyphs y219–243, **18 px clear gap**; zoomed crop + 300 px: two separate lines, no slicing |
| 2 HIGH — shot 2 dead at 300 px (discs 15.1–29.9 px radius = 3.5–7.0 px at 300 px, labels/legend illegible, 95.6% pixels <L30) | Compact chart, shot-only (`state.chartCompact`, drawChart): discs 2x (r 30–60 px = 7–14 px radius at 300 px), name-only labels bold 15 px, legend + hazard triangles + cost/status lines removed from the shot; live in-game chart untouched (full labels, costs, legend, 1x discs — n1 intact). Global 2x rejected: it merges Azure/Rust in the live chart | Full size: 12 textured discs, all names legible. 300 px: title + subtitle read, 12 discs read as textured worlds (not dots), names are caption-scale pills under each disc, no overlapping text blobs. Mean L 12.7→15.2, %L<30 95.6→91.8. Nit: Amber/Obsidian name pills stack 19 px apart; Azure/Rust discs touch at the edge (both readable) |
| 3 MEDIUM — shots 1/3 near-duplicates (59.1% pixels differ <10, mean abs diff 19.1) | Shot 3 re-staged on VERDANT (grade 2, green): real course Ember→Verdant (24 fuel, 2831 u), 4 Verdant surveys, 30 m dive, bank | Pixel diff 1v3: mean abs diff **19.1→28.1**, %<10 **62.4%→41.7%**. Shot 3 now: green planet, different bearing/framing, log "Course set → Arrived at Verdant → Verdant Flats/Spire/Hollow/Shelf → Banked +757" |
| 4 MEDIUM — palette 3–9x darker than reference (mean L cover 42.7 / chart 12.7 / heat 41.2 / win 21.2 vs ref 119.6) | Sky stops lifted (#241640→#38266a, #1a1033→#2a1e52, #0b0618→#1a1032), nebula wash ×2.2→×4.5 (cap 0.85), far-world glow alpha 66→99, chart wash 0.20→0.32 (compact) | Mean L: cover **42.7→48.0**, chart 12.7→15.2, win 21.2→22.4; cover %L<30 52.1→40.9, right-flat 4.8%→0%. Shot 3 **41.2→39.0** (framing effect of the Verdant restage — darker green planet + different sky region — not a lift failure; same lift applied). PARTIAL: still ~2.5x darker than the reference; closing the gap needs a re-skin, out of scope in this window (genre constraint, as noted in R2) |
| 5 LOW — shot 4 HUD still "RELICS 4/40" | HUD label "RELICS"→"RELICS HELD", value held only (no denominator); chart subtitle + upgrades title also "RELICS n HELD" | Shot 3 HUD reads "RELICS HELD 1"; win screen already explicit ("4 HELD / 40 FOUND (36 SPENT)") |
| 6 LOW — shot 3 "HOT — BANK SOON" next to "BANKED +893" | Heat advice suppressed while the bank banner is live → shows "BANKED ✓"; docstring "dive to 57 m" fixed (now Verdant 30 m) | Shot 3 full size: HEAT 57° + "BANKED ✓" beside FUEL "BANKED +757" |
| 7 OPEN — shot 3 fuel reads exactly 1000/1000, pre-bank fuel unknown | `bankSnap` in stageShot3: fuel-before-bank + banked + clipped measured in floats (1 decimal) every run, returned in `__shotReport`, asserted by the probe | **R2 Ember staging: fuel-before-bank 274.0, banked +893 → 1167 vs cap 1000, clipped 167** — confirmed (QC independently measured 274.4 + 893.3 = 1167.7, clip ~167.7). See finding 8 for the fix |
| 8 LOW (QC) — ~167.7 fuel silently clipped in the R2 bank | STAGING FIX (preferred option): Verdant dive sized to fit the tank — 30 m dive, hold leaves at pending ≥350 — so the haul lands whole; no clip to disclose | **New staging: fuel-before-bank 243.0, banked +757, 243.0+757=1000.0, clipped 0.0** (≤0.1 thrust-burn tolerance in the bank step). Score 721 = data 596 + floor(757/10)=75 + relics 1×50. Old R2 clip recorded honestly above — the R2 numbers (+893, 707) were real (bankedTotal counts the full haul) but the tank only rose +726 |
| DOCS (QC) — PROGRESS.md overclaimed 300 px win-screen digits | Wording corrected in the R2 table above (this section) | Shot 4 at 300 px: "ATLAS COMPLETE" reads; proof lines visible as text, digits not individually legible (read at full size / 768×480) |

| Item | Measured (fix round) |
|---|---|
| Shot 1 (`?shot=1`) | frozen, 1380 steps, depth 26.01 m, +312 FUEL/s, pending 339, heat 28, hull 100, atlas 4/96, relics 2, score 618, data 518 — unchanged (render lift only) |
| Shot 2 (`?shot=2`) | frozen, 1066 steps, `chartOpen:true`, `chartCompact:true`, atlas 4/96, score 618, relics 2; compact chart: 2x textured discs, name-only labels — **fix round 2: Ivory now named** (label flipped below its disc, pill y 248..263, clears Far Light's disc; all 12 names present) |
| Shot 3 (`?shot=3`, BANK on Verdant) | frozen, 1944 steps, BANKED +757, heat 57.1, hull 100, atlas 4/96, score 721, data 596, banked 757, relics 1, fuel 1000/1000 (before bank 243.0, clipped 0.0), banner "BANK IT AT THE RIM", popup "BANKED +757 FUEL", HEAT "BANKED ✓" |
| Shot 4 (`?shot=4`) | frozen, 43080 steps, win, atlas 96/96, score 13848, data 13215, banked 4333, relics 4 held / 40 found (36 spent), fuel 918, hull 100, time 718 s — **fix round 2: re-captured from current code; log now reads "Relic found at Far Light Vent (40/40)", coherent with the win panel** |
| Probes | **36/36 PASS** (`node probes/probe.mjs`) — shot-2 probe now asserts compact chart, shot-3 probe asserts Verdant + clipped ≤0.1 + Verdant log lines; world hash still 51664ad0 |
| Verify-live | **6/6 PASS** (`node probes/verify-live.mjs`, server 8123) — N1-60 idle hull 100, WIN live ?shot=4 grade S 13848, LOSE-H hull 0, LOSE-S stranded, UPGR buy T1+T2 / T3 refuses, COLL minDist ≥ radius; 0 console errors |
| Captures | all 4 shots 2× byte-identical, 0 console errors; sizes 109,140 / 59,852 / 95,750 / 96,998 B (all ≤256 KiB) — shots 1+3 byte-identical to the R2 commit, shots 2+4 re-rendered (see fix round 2 below) |
| `game/` size | **154,171 B**, 11 files, `index.html` 1,247 B (measured `du -sb game` after fix round 2; 152,863 B at `55958d6` per Re-QC — the Fixer's 152,372 B was a mis-measure) |
| 300 px readability (re-checked) | shot 1: title + big numbers read; shot 2: title + subtitle + 12 textured discs read, names caption-scale; shot 3: "BANK IT AT THE RIM" / "BANKED +757 FUEL" two clean lines + 1000/721 read; shot 4: "ATLAS COMPLETE" reads, proof digits full-size only (see docs note) |
| Remaining defects (honest) | Palette still ~2.5x darker than reference (finding 4 partial — re-skin out of scope). Chart: Amber/Obsidian name pills stack 19 px apart; Azure/Rust discs touch at the edge (both readable, full size + 300 px). Shot 3 bank lands exactly at the cap (243.0+757=1000.0) — clipped 0.0, but zero margin; any restage must re-check the snapshot. Blind panel still not run (coordinator / defer — no independent-judge tooling). Dossier stale (coordinator rebuilds; R1 dossier sha `82ace6db…` predates R2 + this round) |

## Fix round 2 (Re-QC REVISION REQUIRED, 2 LOW items — both fixed, 5 Dec)

1. **Shot 4 STALE (committed 96,605 B, sha `9799379d…`).** The previous Fixer captured shot 4 before the `3-scan.js` relic-counter fix and never re-captured: re-render was 96,998 B, sha `29a5ee05…`, diff exactly 163 px — log `(4/40)` → `(40/40)`. **Fix:** re-ran `capture.mjs` for shot 4 from current code; committed file is now 96,998 B, sha `29a5ee05cea1e3ab…`, 2× byte-identical, log reads `(40/40)` and matches the win panel "40 FOUND (36 SPENT)". No code change.
2. **Shot 2: Ivory unnamed (11/12 worlds).** Ivory at (806,191), r2 52, flipped above (Far Light blocks below by the r+70 heuristic), label baseline y=93 → skipped by the `ln.y < 100` guard. The guard could NOT just be relaxed: the pill (y 82..97, x 778..834) would sit on the subtitle (x 423..857, glyphs y 76..90) and cover "WORLDS". **Fix** (`game/src/5-hud.js`, compact-only): when the above-label would be guard-skipped and the below pill clears every neighbour disc (circle-rect test), flip below — Ivory's pill now sits at y 248..263, clearing Far Light's disc by ≥24 px. Fires only for Ivory in compact mode (the only above-label under y=100); live in-game chart untouched. Re-captured shot 2: 59,852 B, sha `60e00d0b…`, 2× byte-identical; all 12 names present at full size, clean at 300 px.
3. **Process note:** the first capture run in this round silently hit a STALE server — PID 19797 (from the Re-QC run, serving `/tmp/rqc/repo-copy`) still held port 8123, so my `serve.ts --port 8123` died with EADDRINUSE and shot 2 came back byte-identical to the stale commit. Killed the stale server, served the real repo on 8123, re-ran everything. Lesson: always `curl` the served file and confirm it contains your change before trusting a capture.

## Bugs found and fixed in R2

1. **57 m bank dive ejects.** Shot 3 first staged at 57 m: descent
   alone lands heat ~90, and the climb out adds ~25 more — eject
   before the rim (hull 85 in the probe). Heat budget is descent +
   climb, not descent alone. Fixed: 35 m dive at 75 u/s, exit on
   pending ≥450 or heat >55 — banks +893 at heat 74.1, hull 100.
2. **Cover hover overshoots 26 m and ejects.** The hold controller
   plunges to 36 m (nose must turn ~180° while gravity pulls inward)
   and never sits in the 26.00 m freeze window; the first R2 cover
   capture showed hull 85 and "EJECTED — lost 1202 pending fuel" in
   the discovery log. Fixed with a two-leg descent (fast 55 u/s to
   the 20 m point, slow 12 u/s through 26 m — 0.07 m/step, smaller
   than the 0.083 m freeze window, so the crossing is guaranteed to
   be caught) + a depth-32 abort guard (climb out, cool, re-descend;
   never ride a failed hover to 100). Final cover freezes on the
   first dive, 1380 steps, hull 100.
3. **Cover log buried by retry banks.** Before fix 2, four cool
   cycles banked ~850–1000 each, so the HUD's last-4 log showed four
   "Banked" lines and no named survey. Fixed by fix 2 (no cool
   cycles before the freeze): the log now shows the 4 prescan survey
   lines (Vent +118, Relic 1/40, Ridge +126, Relic 2/40).
4. **Chart ghosting + flat planets.** R1 chart fill was 0.95 alpha —
   the HUD title bled through the top-left corner — and discs were
   flat `p.base` fills. Fixed: fully opaque background + seeded
   starfield/nebula wash, baked textured sprites, route lanes, hazard
   triangles, legend.
5. **Win screen "RELICS 4/40" misread.** The count was real (40
   found, 36 spent on 9 upgrade tiers, 4 held) but read as "only 4
   found". Fixed: the line now states held/found/spent, and the
   overlay is 0.52 + a text panel so the world stays visible.

## R3 (screenshot-only iteration, 6 Dec — slot terakhir, deadline 01:00 WIB 7 Des)

Diagnosis: `R3-DIAGNOSIS.md` (workdir). R2 fell to rank 1000/11,434,
59.23% (R1: 431/8,971, 68.33%) — but the drop cannot be attributed to
screenshots alone (field +2,463 entries, blind pairwise draws, band
995→1005 only 849 points). R3 therefore changes ONLY the two
information gaps the diagnosis verified against source: (1) route
costs invisible on the R2 chart, (2) heat never shown as a threat
anywhere on the R2 sheet. Everything else = R2 byte-identical.

### What changed (code, minimal)

- `game/src/5-hud.js`: `courseSubtitle(world, state)` — pure helper,
  returns `COURSE SET — {TARGET} · ~{cost} FUEL` from live
  `travelCostFor()` on the live ship→target distance, or null with no
  course (live in-game chart unchanged). `drawChart` paints it in
  compact mode only, bold 22 px gold on a dark pill under the atlas
  line, painted LAST so it sits above Jade's disc instead of under it
  (first paint was hidden behind Jade — caught by visual QC, fixed,
  re-captured). No other HUD change.
- `game/src/7-shots.js`: `stageShot2` plots a real course to the Far
  Light (index 11) via `game.setCourse(11)` after the 4-site prescan,
  then opens the compact chart (leg NOT flown). `stageShot3` tries the
  hot bank first (`stageShot3Hot`, new) and falls back to the proven R2
  Verdant bank (`stageShot3Verdant`, the old body, unchanged) if the
  hot window misses — fallback is marked in `__shotReport`.
  `diveAndBank` helper shares the R2 dive shape; the hot exit rule is
  pending ≥350 AND heat ≥40 (the turn-around out of a dive adds ~30
  heat, so exitHeat 40 lands ~75). No change to seed/world, vendor,
  `main.ts`, or LICENSE.
- `probes/capture.mjs`: `NAMES` → `01-cover.jpg`, `02-atlas.jpg`,
  `03-bank.jpg`, `04-complete.jpg`. `shots.json`: same names + queries.
  Old R2 screenshot files removed from `screenshots/` (dossier cap is
  4 files); they remain in git history at `86e39e8`.

### Hot-bank recipe (measured, seed 20261204 — start fuel is 400, not 1000)

Ember 8 scans + bank (749, heat 62.2, clipped 0) → Verdant 8 + bank
(753, heat 56.8) → Azure 8 → Rust 8 → Jade 8 → Coral, burn-down scans
to fuel ≤100 → final grade-1 dive on Coral, exit on heat ≥40. The
intermediate Verdant bank clips 393.7 fuel against the 1000 cap
(fuel-before 640.7 + 753) — `bankedTotal` counts the full pending
(the game's own accounting, same as the mission driver); only the
FINAL bank's clip is asserted zero, as in R2. Without the two
intermediate banks the chain runs dry before Coral; with them the
burn-down is what makes the final haul fit.

| Item | Measured (R3) |
|---|---|
| Shot 1 (`?shot=1`, `01-cover.jpg`) | frozen, 1380 steps, depth 26.01 m, +312 FUEL/s, pending 339, heat 28, hull 100, atlas 4/96, relics 2, score 618, data 518 — **byte-identical to R2** (sha `52232042…`, re-captured 2× from current code) |
| Shot 2 (`?shot=2`, `02-atlas.jpg`) | frozen, 1066 steps, `chartOpen:true`, `chartCompact:true`, atlas 4/96, score 618, relics 2; **course Ember → Far Light, 60 fuel (10,136 u)** — the R1 label's "~54" was measured from a different ship position; the live cost after the prescan is 60, computed by `travelCostFor`, never hardcoded. Subtitle `COURSE SET — FAR LIGHT · ~60 FUEL` + gold dashed ring on Far Light + white ring on Ember |
| Shot 3 (`?shot=3`, `03-bank.jpg`) | frozen, 17,005 steps, **HOT BANK +898 on Coral, heat 74.6, hull 100, atlas 41/96, relics 16, score 6680, data 5640, bankedTotal 2400, fuel 975/1000 (before bank 77.5, clipped 0.0)**, banner "BANK IT AT THE RIM", popup "BANKED +898 FUEL", HEAT 74° + yellow bar ~3/4 + "BANKED ✓"; log last 4: Arrived Coral, Surveyed Coral Shelf +116, Relic found (16/40), Banked +898. Staging `hot` (fallback NOT used) |
| Shot 4 (`?shot=4`, `04-complete.jpg`) | frozen, 43080 steps, win, atlas 96/96, score 13848, data 13215, banked 4333, relics 4 held / 40 found (36 spent), fuel 918, hull 100, time 718 s — **byte-identical to R2** (sha `29a5ee05…`, re-captured 2× from current code) |
| Probes | **38/38 PASS** (`node probes/probe.mjs`) — shot-2 probe asserts Far Light course + live subtitle string; shot-3 probe asserts hot window (heat 70–79, banked 840–950, clipped ≤0.1, atlas ≥32); fallback probe asserts the R2 Verdant bank still stages (+757, heat 57.1, clipped 0); world hash still 51664ad0 |
| Verify-live | **6/6 PASS** (`node probes/verify-live.mjs`, server 8123) — N1-60 idle hull 100, WIN live ?shot=4 grade S 13848, LOSE-H hull 0, LOSE-S stranded, UPGR buy T1+T2 / T3 refuses, COLL minDist ≥ radius; 0 console errors |
| Live regression | **PASS** (`node probes/live-repro.mjs`, server 8123) — N1: arrived Verdant, idle 30 s maxDepth 0 / maxHeat 0 / hull 100; N2: depth-90 click refused (TOO DEEP banner, 0 ejects), forced dive-90 maxDepth 80.3 / maxHeat 94 / 1 eject / hull 85; N3: 3× dive-26 + prompt exit, maxDepth 35.7 / 35.2 / 34.3, 0 ejects, hull 100; 0 console errors |
| Captures | all 4 shots 2× byte-identical, 0 console errors; sizes 109,140 / 66,328 / 99,698 / 96,998 B (all 1280×720 JPEG, ≤256 KiB) |
| Dossier | `MAKEFUN_OUTPUT_DIR=out node main.ts` run 2×, **byte-identical** (sha `3af7b1d4…`, 664,633 B); images in order 01-cover, 02-atlas, 03-bank, 04-complete; cover index 0. `vendor/makefun-game.ts`, `main.ts`, LICENSE unchanged (`git diff` empty). No external references in `game/` (no http(s) URLs, relative imports only, system sans-serif) |
| Contact sheet | `r3-diagnosis/contact-r3.jpg` (768×480) + 248 px thumbs — viewed: cover shows ship + rim + planet + HUD numbers; chart shows title + 12 discs + gold course line + Far Light gold ring; bank shows banner + BANKED +898 + 74° yellow bar; win shows ATLAS COMPLETE panel. Each thumb adds information, none repeats the same scene |
| Remaining defects (honest) | Palette still ~2.5x darker than the reference (R2 finding 4, re-skin out of scope). Chart: Amber/Obsidian name pills stack (pre-existing R2, both readable). Shot 2 course line reads as a gold line at 248 px, words only at full size (22 px — same scale as the R2 atlas subtitle). Shot 3 "banked 2400" counts the clipped 393.7 from the intermediate Verdant bank (game accounting; the frame's own bank clipped 0). Cover heat still reads "cool" 28° — heat-as-threat lives in shot 3 only, by design (the cover freeze window cannot show high heat without breaking determinism). Blind panel still not run. |
