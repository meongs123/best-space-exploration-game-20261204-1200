# DESIGN.md — RIMLIGHT

## THE BAR

The user's reference image (a dense layered garden scene: sunset gradient
sky + mountains, textured windmill, house + stone road + harvest baskets,
lush trees, butterflies, sparkle, a big detailed farmer with water drops,
leafy pumpkins, textured soil, atmosphere + light) is the visual bar for
this game — not decoration. The rule, in the user's words: "no grafik
geometris, kotak kotak, neon, kosong. harus mewah, padat, jelas, karakter
dan lingkungan nya." Every frame of RIMLIGHT is judged against it:
layered, textured, atmospheric, detailed characters — never flat, never a
big empty black field, never a plain triangle ship.

## Competitor breakdown (from research/RESEARCH-REPORT.md)

### Axis 1 — Hook readable in one screenshot

| Entry | What works | What RIMLIGHT takes | What RIMLIGHT avoids |
|---|---|---|---|
| LITHO GRAND PRIX (#1 racing, 88.20%) | "brake before the line" — one timing decision per corner, payoff +2 km/h per item, bank at the finish line; readable in the title alone | One decision (how deep to dip), one payoff (+12 fuel/m), one named bank moment (BANK IT AT THE RIM) | Copying the brake/line wording or the worm/berry/clam payoff |
| Early Bird Cup (#2 racing, 87.05%) | Same hook structure in a different theme (birds) — proves the jury scores the structure, not the theme | Structure only: decision + per-unit payoff + bank moment, with original space content | The bird theme, the "grow a worm" mechanic |
| AETHER KART (rank 333, 58.43%) | Strong local QC (83 probes) | Nothing from the hook | Its hook: passive accumulation (collect fruit → buff) with no timing decision, no risk, no bank moment. RIMLIGHT's skim is the opposite: every dip is a timed risk |

### Axis 2 — HUD density and readability

| Entry | What works | What RIMLIGHT takes | What RIMLIGHT avoids |
|---|---|---|---|
| Jadewater (#1 gardening, 89.83%) | Dense HUD: big resource numbers, weather, festival bar — readable at 300 px | FUEL as the biggest number on screen, live rate beside it, 5 panels across the top | Small grey-on-grey numbers; a single score with no rates |
| CHIMNEYPOT (#2 gardening, 86.42%) | The mechanic IS visible: the clock tower's shadow decides growth; numbers change with it | The depth gauge + live "+312 FUEL/s": the hook's numbers are on the ship and in the HUD at once | A hook that lives only in code or README |
| Loamwise (#3 gardening, 85.62%) | Soil bands show history; the bed remembers | The discovery log (last 4 entries + timestamps) + minimap star chart: history visible in-frame | A bare score with no log of what was found |

### Axis 3 — Art direction: layered, textured, one style

| Entry | What works | What RIMLIGHT takes | What RIMLIGHT avoids |
|---|---|---|---|
| Jadewater / Loamwise (2D drawn) | 24–60 items × 5–6 drawn stages; every stage a different silhouette + colour; dense beds filling the frame | Baked layered sprites (ship: fuselage + glass cockpit + scoop ring + fins + panel lines + shadow; planet: gradient + craters + clouds + terminator + rim light) | Flat fills, neon outlines, primitive ships (triangle + circle) |
| CHIMNEYPOT / SAFFRON STEPS (3D stylized) | One art family + one lighting across everything; toon shading with hard tone steps | One palette, one light direction (top-right) across ship, planet, asteroids, HUD | Mixing realistic + cartoon, or neon + pastel in one frame |
| TERRACE ALMANAC (our own miss) | Layout was right | The layout lesson: title ribbon + panels + big character | The failure: flat empty beds (28.5% of frame), square brown fields, tiny sparse plants. RIMLIGHT's cover fills ~60%+ of the frame with planet + ship + HUD |

## Art Bible

- **Palette (5 colours, locked as constants):**
  - deep space `#1a1033` — sky base, HUD panels
  - nebula magenta `#b04a8a` — nebula wash, Violet planet
  - rimlight orange `#ff9a3c` — atmosphere band, scoop ring, key accents
  - fuel teal `#2ec4b6` — fuel numbers, site markers, waypoint, scan
  - warm hull grey `#8a7f70` — ship fuselage, hull bar
- **Light:** one direction, top-right, everywhere. Planet day side, ship
  spine highlight, asteroid top-light, HUD glow all agree on it.
- **Ship:** baked 256×256 OffscreenCanvas sprite — soft shadow, dorsal +
  ventral fins, 3-tone metal fuselage, burnt-orange nose, teal glass
  cockpit with white glint, orange scoop ring (the hook, worn on the
  ship), panel seams, rivets, thruster nozzle. Flame is drawn live (3
  layered gradient teardrops, flickering) so thrust reads in motion.
- **Planet (Ember):** baked sprite — radial day gradient, 9–14 seeded
  craters with lit rims, 5 translucent cloud bands, soft terminator
  (night side), warm rim highlight; atmosphere band drawn live as a
  glowing annulus + bright rim + dashed skim-depth line while skimming.
- **Sky:** never flat black — 3-stop gradient + 6 nebula blobs (parallax
  0.3) + 3 parallax star layers (210 stars, 10% twinkle) + 42 drifting
  debris sparkles + 24 lumpy seeded asteroids with craters and spin.
- **Density target:** gameplay elements ≥60% of the frame; empty flat
  area <25%. Cover frame check (measured 5 Des, shot 1, final code):
  planet ~40% + ship + HUD + log + minimap + asteroid + stars ≈ 70%
  filled; right-side flat-dark fraction 4.7% (was ~40% at QC2) after
  Tahap 3 put two far worlds + boosted nebula wash there. The right
  third is still the sparsest area (starfield, not dense content) —
  recorded honestly in the §4.6 gate table in PROGRESS.md.
- **Readability:** headline 30–34 px; FUEL number 34 px bold; depth
  gauge 20 px; tested at 1280×720, 768×480, and 300 px wide. The cover
  shot is staged, not drawn: a real autopilot flies the real sim to a
  site, scans it, arcs around the planet at a safe radius, descends
  radially to 26 m, and freezes the frame the moment the displayed rate
  reads +312/s (`7-shots.js`).

## The hook, stated once

SKIM THE RIM: dip into a planet's glowing atmosphere band. Depth 0–100 m.
+12 FUEL and +1 HEAT per metre per second. Fuel is PENDING until the ship
climbs back out past the rim — BANK IT AT THE RIM. Heat 100 → forced
eject, pending fuel lost, hull −15. Skimming is the only way to refuel;
thrust burns 6/s, a scan costs 25. Score = data + banked/10 + relics×50.
Win: ATLAS COMPLETE (96/96) at the Far Light. Lose: hull 0 or stranded.

## Tahap 2 — travel, grades, the charted rim

- **Grades are a mechanic, not a label.** Skim fuel multiplies by the
  planet's fuel grade (×1.0–×1.8); heat never changes. Ember's Cinder
  scoops 312 FUEL/s at 26 m; the Far Light's Dawn scoops 562 at the
  same depth. That is the reason to spend fuel travelling: a far,
  high-grade world pays the trip back. The multiplier shows in the HUD
  ribbon next to the planet name and on every chart label.
- **Travel costs fuel, by distance.** Plotting a course costs
  10 + 1 per 200 u, plus a 25-fuel reserve to scan on arrival.
  Ember → Verdant is 2,832 u, 24 fuel. The waypoint autopilot flies
  the ship to an approach point outside the destination's atmosphere,
  brakes on arrival (velocity PD controller), and arrival is logged.
  Skim, scan, render and HUD all follow the nearest planet, so a new
  world's 8 sites scan exactly like Ember's.
- **The charted rim (scope gate).** Tahap 2 charts 3 worlds — Ember,
  Verdant, Azure. The other nine are drawn on the star chart with
  their grades, but marked `uncharted`: the chart refuses to plot a
  course there (banner UNCHARTED — RUST LIES BEYOND THE SURVEY RIM,
  no fuel spent). The full 12-world atlas, upgrades, and a reachable
  win are Tahap 3; the gate keeps Tahap 2 honest about that instead
  of quietly shipping it.
- **Steering.** The waypoint autopilot brakes (PD seek) and flips-and-
  burns: when the nose points away from the needed acceleration, it
  reverse-thrusts at full power (bow flame) instead of coasting
  through a slow turn. A deep skim that orders an exit reverses out
  and banks; lingering deep still ejects — the hook's risk/reward,
  by design.
- **Chart legibility.** Discs first, labels second (no disc ever
  covers a neighbour's label); cost lines shown only on a true
  x-overlap clearance; dark halo under labels; footer hint hidden
  while the chart is open. Verdant / Azure / Amber costs are hidden
  by real overlap and shown in the COURSE SET popup on click.

## Tahap 3 — the full atlas, upgrades, collision, win/lose

- **All 12 worlds, one mission.** The charted-rim gate is lifted
  (`CHARTED_PLANETS` 3 → 12). The win is proven by a mission driver
  (`stageShot4`): it plays the whole game through the real driver —
  real paid courses, real scans, real dives, upgrades bought
  cheapest-first — and wins in 43,080 steps: score 13,848, data
  13,215, banked 4,333, relics 4 held + 36 spent, upgrades S3/H3/T3,
  hull 100 throughout. The same driver runs in the browser (`?shot=4`)
  and in the Node probes, because `stepGame` + `setCourse` live in
  `8-driver.js` and are shared verbatim by both.
- **Upgrades are a score trade-off, not a free power-up.** Three
  tracks × three tiers, paid in relics — and a spent relic loses its
  50 score points. The full set costs 36 of 40 relics, so a maxed-out
  ship finishes with 4 relics held (200 points) instead of 40 (2000).
  The choice is visible on the shop screen and in the win recap.
  Scoop multiplies the skim rate (+25%/tier); Shield raises the heat
  capacity (100 → 175) so the eject line moves; Tank raises the fuel
  capacity (1000 → 1750) so the bank cap moves. All three are wired
  into the real mechanics, not the HUD.
- **Surface collision.** The ship cannot pass through a planet: it is
  pushed back out to the surface, the inward velocity reflects at
  half strength, and the hull takes −5 per graze (0.6 s cooldown, so
  grinding the surface drains the hull instead of deleting it). The
  banner names it (`HULL GRAZE — SURFACE CONTACT`). A depth-100 skim
  sits exactly ON the surface and does not trigger — only penetration
  does.
- **Lose states are part of the design.** Hull 0 → SIGNAL LOST,
  grade D. Stranded (fuel 0, no planet in reach) → SIGNAL LOST,
  grade D. Both are reachable by play (repeated deep dives; running
  the tanks dry far from a world) and both are proven live.
- **M2/M3 polish.** Headline bold 30 px; two far worlds + boosted
  nebula wash fill the right side (measured flat-dark 4.7%, was
  ~40%). Chart labels sit on dark pills and never cover another
  planet's name — they flip above their disc when the space below is
  blocked, and slide sideways when a pill would paint over a
  neighbour's name.
- **Gate visual §4.6 (final cover vs the user's reference): QC3 7/10,
  Red Team 5/10** (QC2: 4/10; the builder's own 10/10 on the letter of
  the criteria was not upheld by independent review), with three honest
  weaknesses in PROGRESS.md — the far-world disc is smooth, the ship
  is small next to the reference character, the right third is sparse
  starfield. Blind panel was not run (single-agent session).
- **Sound.** WebAudio blips (`9-sound.js`): bank chime, heat alarm,
  scan tick, buy blip — render-side only, lazy AudioContext, fully
  guarded; no mute key yet.
