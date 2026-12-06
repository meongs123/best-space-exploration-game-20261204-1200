// 7-shots.js — shot scenes behind ?shot=N.
//
// A shot is a real run, not a staged picture: the scene plays the actual
// rules forward from a fresh world for a fixed number of steps, steered by
// a small autopilot (fly to a site, scan it, dive to a target depth, hold
// it), and the frame is whatever the simulation produces at the moment the
// stop condition is met. The same seed always gives the same frame.
// Tahap 1 stages shot 1 only (the cover: mid-skim at DEPTH 26 m, +312
// FUEL/s); Tahap 2 adds shot 2 (star chart) and shot 3 (heat danger).
// Tahap 3 adds shot 4 (win): the whole game played to ATLAS COMPLETE.
// Shot 4 IS the mission driver — it travels all 12 worlds, scans all 96
// sites, buys upgrades with the relics found, and ends at the Far Light,
// through the real game.step / game.setCourse (8-driver.js). An
// unimplemented shot returns frozen:false with a clear error —
// it never silently re-stages shot 1 and pretends the shot exists.

import { depthMeters, nearestPlanet, travelCostFor, buyUpgrade, UPGRADE_TRACKS, upgradeCost, tankCapacity } from './2-skim.js';
import { nearestScannableSite, scanSite } from './3-scan.js';
import { readSteering } from './6-input.js';

export const STEP = 1 / 60;
const MAX_STEPS = 60 * 90;
const TARGET_DEPTH = 26;
/** Sim-step cap for the full playthrough (shot 4): 30 sim-minutes. */
const MAX_MISSION_STEPS = 60 * 1800;

/**
 * Velocity PD seek: return { thrust, steer } that drives the ship toward a
 * world point and arrives slow. Desired velocity scales with distance
 * (fast far away, crawling close), and the thrust points along the
 * acceleration the velocity error asks for — so the ship brakes itself
 * instead of overshooting the point at 400 u/s and plunging through the
 * band. `maxSpeed` caps the approach (tight hover = small cap).
 */
function seekPoint(state, tx, ty, maxSpeed) {
  const dx = tx - state.ship.x;
  const dy = ty - state.ship.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist < 2) return { thrust: 0, steer: 0, arrived: true };
  const speed = Math.min(maxSpeed, dist * 0.9);
  const dvx = (dx / dist) * speed - state.ship.vx;
  const dvy = (dy / dist) * speed - state.ship.vy;
  const need = Math.sqrt(dvx * dvx + dvy * dvy);
  if (need < 1.5) return { thrust: 0, steer: 0, arrived: dist < 24 };
  const want = Math.atan2(dvy, dvx);
  let diff = want - state.ship.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  // Thrust along the ship's nose only helps when the nose is roughly on
  // the acceleration we need; otherwise turn first.
  const thrust = Math.abs(diff) < 1.2 ? Math.min(1, need / 260) : 0;
  return { thrust, steer: Math.max(-1, Math.min(1, diff * 2.4)), arrived: dist < 24 };
}

/**
 * R2 helper: fly the safe-circle arc + seek to the nearest unscanned
 * sites on `planet` and scan `count` of them, through the real
 * scanSite (25 fuel each, real log lines, real atlas/relic counts).
 * Returns { scanned, steps }. Shared by shots 1, 2 and 3 so every shot
 * opens with a full 4-entry discovery log and real ATLAS/SCORE
 * progress — never a staged picture with an empty log. Caps at
 * MAX_STEPS; a site that cannot be reached just ends the attempt short.
 */
function scanSitesOn(game, planet, count) {
  const { state } = game;
  const outer = planet.radius + 280;
  const SAFE_R = outer + 160;
  const startAtlas = state.atlas;
  function bearingDiff(goal, current) {
    let d = goal - current;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }
  function arcStep(goalBearing) {
    const current = Math.atan2(state.ship.y - planet.y, state.ship.x - planet.x);
    const diff = bearingDiff(goalBearing, current);
    const step = current + Math.max(-0.22, Math.min(0.22, diff));
    const tx = planet.x + Math.cos(step) * SAFE_R;
    const ty = planet.y + Math.sin(step) * SAFE_R;
    return { move: seekPoint(state, tx, ty, 150), arrived: Math.abs(diff) < 0.08 };
  }
  function pickSite() {
    let best = null;
    let bestDist = Infinity;
    for (const s of planet.sites) {
      if (s.scanned) continue;
      const d = Math.hypot(s.x - state.ship.x, s.y - state.ship.y);
      if (d < bestDist) { bestDist = d; best = s; }
    }
    return best;
  }
  let site = pickSite();
  let phase = 'arc';
  let steps = 0;
  while (steps < MAX_STEPS && state.phase === 'play' && state.atlas - startAtlas < count && site) {
    const near = nearestScannableSite(state, planet);
    if (near) scanSite(state, planet, near);
    if (state.atlas - startAtlas >= count) break;
    if (site.scanned) {
      site = pickSite();
      phase = 'arc';
      if (!site) break;
    }
    const siteBearing = Math.atan2(site.y - planet.y, site.x - planet.x);
    let move;
    if (phase === 'arc') {
      const arc = arcStep(siteBearing);
      move = arc.move;
      if (arc.arrived) phase = 'site';
    } else {
      move = seekPoint(state, site.x, site.y, 200);
    }
    game.step(move.thrust, move.steer);
    steps += 1;
  }
  return { scanned: state.atlas - startAtlas, steps };
}

/**
 * Stage shot 1 (cover): scan 4 sites on Ember first (real log, real
 * ATLAS/SCORE progress), then dive to exactly 26 m depth and hold there
 * until the scoop rate reads +312 FUEL/s with fuel pending and heat
 * still safe. If heat climbs past 85 before the frame freezes, climb
 * out to cool and dive again — the staging never lets the ship eject.
 * Returns the number of steps run and the depth the frame froze at.
 */
export function stageShot1(game) {
  game.reset();
  const { world, state } = game;
  const ember = world.planets[0];

  // R2: open with 4 real scans — the cover's discovery log shows 4
  // named finds and ATLAS reads 4/96, not 1/96 with a 1-line log.
  const prescan = scanSitesOn(game, ember, 4);

  // The depth-26 point on the near side of the planet (same bearing as the
  // ship's start, so the dive is short and the planet fills the frame).
  // All transit arcs around the planet at a safe radius (860) instead of
  // cutting chords: a straight line between two orbital points can dip deep
  // into the band and cook the ship before the shot is staged.
  const bearing = Math.atan2(state.ship.y - ember.y, state.ship.x - ember.x);
  const outer = ember.radius + 280;
  const holdRadius = outer - (TARGET_DEPTH / 100) * 280;
  const hx = ember.x + Math.cos(bearing) * holdRadius;
  const hy = ember.y + Math.sin(bearing) * holdRadius;
  // R2 two-leg descent: fast (55 u/s) to the 20 m point, then slow
  // (12 u/s) through 26 m. The slow leg moves depth 0.07 m per step —
  // smaller than the 0.083 m freeze window — so the freeze check below
  // is GUARANTEED to catch the crossing (the old single-leg hover
  // oscillated ±2 m around the point and missed the window for whole
  // heat cycles, banking four times before it froze — the cover log
  // showed four "Banked" lines and no named survey).
  const ix = ember.x + Math.cos(bearing) * (outer - (20 / 100) * 280);
  const iy = ember.y + Math.sin(bearing) * (outer - (20 / 100) * 280);
  const SAFE_R = outer + 160;
  // The cool-out point: just past the rim on the same bearing.
  const cxp = ember.x + Math.cos(bearing) * (outer + 160);
  const cyp = ember.y + Math.sin(bearing) * (outer + 160);

  /** Wrapped bearing difference, goal minus current, in [-PI, PI]. */
  function bearingDiff(goal, current) {
    let d = goal - current;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  /**
   * Arc step: chase a carrot 0.22 rad ahead on the safe circle toward
   * `goalBearing`, so the flight path hugs the circle instead of cutting a
   * chord through the atmosphere. Returns { move, arrived }.
   */
  function arcStep(goalBearing) {
    const current = Math.atan2(state.ship.y - ember.y, state.ship.x - ember.x);
    const diff = bearingDiff(goalBearing, current);
    const step = current + Math.max(-0.22, Math.min(0.22, diff));
    const tx = ember.x + Math.cos(step) * SAFE_R;
    const ty = ember.y + Math.sin(step) * SAFE_R;
    return { move: seekPoint(state, tx, ty, 150), arrived: Math.abs(diff) < 0.08 };
  }

  let phase = 'arc';
  let steps = prescan.steps;
  let frozen = false;
  for (; steps < MAX_STEPS && !frozen; steps += 1) {
    // Scan whenever a site is in range — a real scan, paid for in fuel.
    const near = nearestScannableSite(state, ember);
    if (near) scanSite(state, ember, near);

    const depth = depthMeters(state.ship, ember);
    // Freeze check first, on the state exactly as it will render: the
    // displayed rate must read exactly +312/s at DEPTH 26 m. R2: the
    // check runs in descend/slow/hold alike — the slow leg is built to
    // cross the window, so the freeze fires mid-descent on the first
    // dive, before heat or a cool cycle can bury the survey log.
    if ((phase === 'hold' || phase === 'descend' || phase === 'slow') && Math.round(12 * depth) === 312 && state.ship.pendingFuel > 40 && state.ship.heat < 88) {
      frozen = true;
      break;
    }
    // Heat safety: too hot to hold the freeze window — climb out, cool,
    // dive again. This keeps the staging from ever ejecting.
    if (state.ship.heat > 85 && phase !== 'cool') phase = 'cool';
    if (phase === 'cool' && depth === 0 && state.ship.heat < 30) phase = 'arc';
    // R2 hover guard: the hold controller can overshoot the 26 m point
    // (the nose must turn ~180° while gravity pulls inward, so the ship
    // can plunge to 36 m and never sit in the 26.00 m freeze window —
    // the R2 first capture ejected exactly this way, hull 85, "EJECTED"
    // in the cover log). Past 32 m the dive is abandoned: climb out,
    // cool, and re-descend from just past the rim — a short radial
    // descent that settles in-window. Never ride a failed hover to 100.
    if (depth > 32 && (phase === 'descend' || phase === 'slow' || phase === 'hold') && phase !== 'cool') phase = 'cool';

    let move;
    if (phase === 'arc') {
      const arc = arcStep(bearing);
      move = arc.move;
      if (arc.arrived) phase = 'descend';
    } else if (phase === 'descend') {
      // Fast leg to the 20 m point (55 u/s), then the slow leg creeps
      // through 26 m at 12 u/s — the freeze check above catches the
      // crossing on the first dive.
      move = seekPoint(state, ix, iy, 55);
      if (move.arrived) phase = 'slow';
    } else if (phase === 'slow') {
      move = seekPoint(state, hx, hy, 12);
      if (move.arrived) phase = 'hold';
    } else if (phase === 'cool') {
      move = seekPoint(state, cxp, cyp, 180);
    } else {
      // Hold 26 m: hover on the point until the freeze check above fires.
      // R2: 25 u/s (was 40) — gentler station-keeping around the point.
      move = seekPoint(state, hx, hy, 25);
    }
    game.step(move.thrust, move.steer);
    if (state.phase !== 'play') break;
  }
  return { steps, depth: depthMeters(state.ship, ember), frozen, atlas: state.atlas, score: state.score, relics: state.relics };
}

/**
 * Stage shot 2 (star chart): scan 4 sites on Ember first (real log,
 * ATLAS 4/96, Ember 4/8 on the chart), then open the star chart over
 * the live frame. The chart shows all 12 planets with their site
 * progress, the ship marker, and the travel cost to each world — proof
 * the atlas is a real map, not a title-screen drawing.
 * R3: plot a REAL course to the Far Light (index 11, grade 8 Dawn)
 * before opening the chart — the compact chart's course subtitle reads
 * the live travelTarget + travelCostFor, and the gold dashed ring marks
 * the destination. Fuel after the prescan (~280) covers the ~53 fuel
 * cost + 25 reserve. The leg is NOT flown: the frame must show the
 * chart, not the flight.
 */
export function stageShot2(game) {
  game.reset();
  const { world, state } = game;
  const ember = world.planets[0];

  const prescan = scanSitesOn(game, ember, 4);
  if (prescan.scanned < 4 || state.phase !== 'play') {
    return { steps: prescan.steps, depth: depthMeters(state.ship, ember), frozen: false, error: `chart staging scanned ${prescan.scanned}/4 sites`, atlas: state.atlas, chart: false };
  }
  const target = world.planets[11];
  const dist = Math.hypot(target.x - state.ship.x, target.y - state.ship.y);
  const cost = travelCostFor(dist);
  if (!game.setCourse(11)) {
    return { steps: prescan.steps, depth: depthMeters(state.ship, ember), frozen: false, error: `could not plot course to Far Light (${cost} fuel)`, atlas: state.atlas, chart: false };
  }
  state.chartOpen = true;
  // R2 fix: the compact chart — 2x discs, name-only labels, no legend
  // (drawChart, 5-hud.js). The live in-game chart is untouched.
  state.chartCompact = true;
  return { steps: prescan.steps, depth: depthMeters(state.ship, ember), frozen: true, chart: state.chartOpen, chartCompact: state.chartCompact, atlas: state.atlas, score: state.score, relics: state.relics, course: { target: 'Far Light', cost, dist: Math.round(dist) } };
}

/**
 * Stage shot 3 (the BANK moment — R2 fix, was Ember): fly a real course
 * to VERDANT (grade 2, green — a different planet, bearing and palette
 * from the Ember cover, so shots 1 and 3 stop being near-duplicates),
 * scan 4 sites there, dive to 30 m, build a pending haul, then climb
 * out past the rim and freeze the instant the bank lands — banner
 * "BANK IT AT THE RIM", popup "BANKED +n FUEL", FUEL panel "BANKED +n",
 * heat still hot from the dive, and a 4-entry log with real ATLAS/SCORE
 * progress (plus the course/arrival lines above it).
 * QC finding 8 (clip): the R2 Ember staging banked +893 with fuel 274
 * before the bank — 274+893=1167 vs the 1000 cap, so 167 fuel was
 * silently clipped and the tank only rose +726. This staging banks a
 * haul sized to FIT the tank: fuel-before-bank + banked <= cap, with
 * margin — the dive is 30 m (not 35 m) and the hold leaves at pending
 * >= 350, so the banked haul lands whole. bankSnap (fuelBeforeBank /
 * clipped) is measured every run and the probe asserts clipped == 0.
 * The R1 shot showed an empty log, ATLAS 0/96, SCORE 0 and no bank at
 * all; this frame is the named hook moment.
 */
export function stageShot3Verdant(game) {
  game.reset();
  const { world, state } = game;
  const verdant = world.planets[1];

  // Real course Ember -> Verdant (24 fuel by distance, same controller
  // the player uses), then the arrival flips currentPlanet to Verdant.
  let steps = 0;
  if (!game.setCourse(1)) {
    return { steps, depth: 0, frozen: false, error: 'could not plot course to Verdant', atlas: state.atlas, heat: state.ship.heat };
  }
  let guard = 0;
  while (state.travelTarget !== null && guard < 7200 && state.phase === 'play') {
    const mv = readSteering(game.input, state, world);
    game.step(mv.thrust, mv.steer);
    steps += 1;
    guard += 1;
  }
  if (state.travelTarget !== null || state.phase !== 'play') {
    return { steps, depth: depthMeters(state.ship, verdant), frozen: false, error: `never arrived at Verdant (phase ${state.phase})`, atlas: state.atlas, heat: state.ship.heat };
  }

  const prescan = scanSitesOn(game, verdant, 4);
  steps += prescan.steps;
  if (prescan.scanned < 4 || state.phase !== 'play') {
    return { steps, depth: depthMeters(state.ship, verdant), frozen: false, error: `bank staging scanned ${prescan.scanned}/4 sites on Verdant`, atlas: state.atlas, heat: state.ship.heat };
  }

  const bearing = Math.atan2(state.ship.y - verdant.y, state.ship.x - verdant.x);
  const outer = verdant.radius + 280;
  // 30 m dive at 75 u/s: grade-2 skim is 12*30*1.1 = 396 fuel/s, heat
  // 30/s — the climb adds ~35 heat while the ship turns and exits,
  // landing heat in the 60s with margin to the eject.
  const holdRadius = outer - (30 / 100) * 280;
  const hx = verdant.x + Math.cos(bearing) * holdRadius;
  const hy = verdant.y + Math.sin(bearing) * holdRadius;
  // Exit point: just past the rim on the same bearing — the bank fires
  // on the crossing.
  const ex = verdant.x + Math.cos(bearing) * (outer + 160);
  const ey = verdant.y + Math.sin(bearing) * (outer + 160);

  let phase = 'descend';
  let frozen = false;
  // R2 fix (finding 7): snapshot the tank the step the bank lands, so
  // fuel-before-bank vs the 1000 cap is a measured number, not a guess.
  // clipped = fuel that overflowed the cap (thrust burn inside the bank
  // step is <=0.1 fuel, so this is accurate to ~0.1).
  let bankSnap = null;
  for (; steps < MAX_STEPS && !frozen; steps += 1) {
    const near = nearestScannableSite(state, verdant);
    if (near) scanSite(state, verdant, near);
    // Freeze the instant the bank lands: banner + popup + FUEL-panel
    // "BANKED +n" are all live for ~2 s, the ship is just past the rim.
    if (state.lastBanked > 0 && state.time < state.lastBankedUntil && !state.inBand) {
      frozen = true;
      break;
    }
    const depth = depthMeters(state.ship, verdant);
    let move;
    if (phase === 'descend') {
      // Radial descent (75 u/s — fast enough to limit heat, slow
      // enough not to overshoot deep past the hold point). Abort to
      // the exit early if heat ever passes 70 (the bank still lands).
      if (state.ship.heat > 55) phase = 'exit';
      move = seekPoint(state, hx, hy, 75);
      if (move.arrived) phase = 'hold';
    } else if (phase === 'hold') {
      // Leave as soon as the haul is bankable (pending >= 350) or heat
      // says go — lingering deep only buys eject risk, not score, and
      // a bigger haul would clip against the 1000 tank cap (QC 8).
      if (state.ship.pendingFuel >= 350 || state.ship.heat > 55) phase = 'exit';
      move = seekPoint(state, hx, hy, 40);
    } else {
      move = seekPoint(state, ex, ey, 250);
    }
    const prevFuel = state.ship.fuel;
    const prevBanked = state.bankedTotal;
    game.step(move.thrust, move.steer);
    if (bankSnap === null && state.bankedTotal > prevBanked) {
      const banked = state.bankedTotal - prevBanked;
      // Floats, 1 decimal — floor math would hide up to ~1 fuel of
      // clip (QC measured the R2 clip in floats: 274.4 + 893.3).
      bankSnap = {
        fuelBeforeBank: +prevFuel.toFixed(1), banked,
        fuelAfterBank: +state.ship.fuel.toFixed(1),
        clipped: Math.max(0, +(prevFuel + banked - tankCapacity(state)).toFixed(1)),
      };
    }
    if (state.phase !== 'play') break;
  }
  const ok = frozen && state.lastBanked > 0;
  return {
    steps, depth: depthMeters(state.ship, verdant), frozen: ok,
    heat: state.ship.heat, banked: state.lastBanked, atlas: state.atlas,
    score: state.score, relics: state.relics, fuel: Math.floor(state.ship.fuel),
    planet: 'Verdant',
    ...(bankSnap ?? {}),
    ...(ok ? {} : { error: `bank never landed (phase ${state.phase}, pending ${Math.floor(state.ship.pendingFuel)}, heat ${state.ship.heat.toFixed(1)})` }),
  };
}

/**
 * R3 helper: plot a real course to planet `index` and fly it with the
 * waypoint autopilot, exactly as stageShot3Verdant does. Returns
 * { ok, steps, why }.
 */
function flyLeg(game, index) {
  const { world, state } = game;
  if (!game.setCourse(index)) return { ok: false, steps: 0, why: `setCourse to ${world.planets[index]?.name ?? index} refused` };
  let guard = 0;
  let steps = 0;
  while (state.travelTarget !== null && guard < 7200 && state.phase === 'play') {
    const mv = readSteering(game.input, state, world);
    game.step(mv.thrust, mv.steer);
    steps += 1;
    guard += 1;
  }
  const ok = state.travelTarget === null && state.phase === 'play';
  return { ok, steps, why: ok ? '' : `never arrived at ${world.planets[index].name} (phase ${state.phase})` };
}

/**
 * R3 helper: dive to `depthM` on `planet`, hold, climb out past the rim
 * and freeze the instant the bank lands. Same descent/hold/exit shape
 * as the R2 Verdant dive, with the exit rule switched by `hot`:
 *  - hot=false (R2 rule): leave when pending >= minPending OR heat >
 *    exitHeat — the haul lands whole at heat ~57-62.
 *  - hot=true (R3 final dive): leave only when pending >= minPending
 *    AND heat >= exitHeat — pending is ~12x heat per metre-grade, so
 *    the heat rule decides; the turn-around out of the dive adds
 *    ~30 heat, so exitHeat 40 lands the bank at heat ~75 with a haul
 *    of ~900. Safety: heat > 85 always exits (never ride to eject).
 * Returns the dive's own bankSnap (fuelBeforeBank / banked / clipped).
 */
function diveAndBank(game, planet, depthM, exitHeat, minPending, hot, maxSteps) {
  const { state } = game;
  const bearing = Math.atan2(state.ship.y - planet.y, state.ship.x - planet.x);
  const outer = planet.radius + 280;
  const holdRadius = outer - (depthM / 100) * 280;
  const hx = planet.x + Math.cos(bearing) * holdRadius;
  const hy = planet.y + Math.sin(bearing) * holdRadius;
  const ex = planet.x + Math.cos(bearing) * (outer + 160);
  const ey = planet.y + Math.sin(bearing) * (outer + 160);
  let phase = 'descend';
  let steps = 0;
  let bankSnap = null;
  const cap = tankCapacity(state);
  for (; steps < (maxSteps ?? MAX_STEPS); steps += 1) {
    const near = nearestScannableSite(state, planet);
    if (near) scanSite(state, planet, near);
    if (state.lastBanked > 0 && state.time < state.lastBankedUntil && !state.inBand) {
      return {
        ok: true, steps, banked: state.lastBanked, heatAtBank: state.ship.heat,
        fuel: Math.floor(state.ship.fuel), ...(bankSnap ?? {}),
      };
    }
    const depth = depthMeters(state.ship, planet);
    let move;
    if (phase === 'descend') {
      if (state.ship.heat > exitHeat || state.ship.heat > 85) phase = 'exit';
      move = seekPoint(state, hx, hy, 75);
      if (move.arrived) phase = 'hold';
    } else if (phase === 'hold') {
      const leave = hot
        ? (state.ship.pendingFuel >= minPending && state.ship.heat >= exitHeat)
        : (state.ship.pendingFuel >= minPending || state.ship.heat > exitHeat);
      if (leave || state.ship.heat > 85) phase = 'exit';
      move = seekPoint(state, hx, hy, 40);
    } else {
      move = seekPoint(state, ex, ey, 250);
    }
    const prevFuel = state.ship.fuel;
    const prevBanked = state.bankedTotal;
    game.step(move.thrust, move.steer);
    if (bankSnap === null && state.bankedTotal > prevBanked) {
      const banked = state.bankedTotal - prevBanked;
      bankSnap = {
        fuelBeforeBank: +prevFuel.toFixed(1), banked,
        fuelAfterBank: +state.ship.fuel.toFixed(1),
        clipped: Math.max(0, +(prevFuel + banked - cap).toFixed(1)),
      };
    }
    if (state.phase !== 'play') break;
  }
  return {
    ok: false, steps,
    why: `no bank on ${planet.name} (phase ${state.phase}, pending ${Math.floor(state.ship.pendingFuel)}, heat ${state.ship.heat.toFixed(1)})`,
    ...(bankSnap ?? {}),
  };
}

/**
 * R3 hot bank (stageShot3 primary): the R2 Verdant bank showed the
 * moment but never the danger — heat 57° reads "BANKED ✓", safe.
 * This staging plays a long prelude through the real rules so the
 * final bank lands HOT and WHOLE:
 *   Ember 8 scans + bank (fuel 400 -> ~915) -> Verdant 8 + bank
 *   (-> 1000, intermediate clip noted in the report) -> Azure 8 ->
 *   Rust 8 -> Jade 8 -> Coral, burn-down scans to fuel <= 100 ->
 *   final grade-1 dive on Coral, exiting on heat >= 40, landing
 *   heat ~75, BANKED +~900, clipped 0.
 * Measured (Node, seed 20261204): heat 74.6, banked +898, fuel
 * 975/1000, clipped 0, atlas 41/96, relics 16, score 6680, ~17k steps.
 * Start fuel is 400 (not 1000): without the two intermediate banks
 * the chain runs dry before Coral, and with them the fuel is high
 * enough to need the burn-down — the recipe is tuned to the measured
 * chain, and the dispatcher below validates the landing window.
 * The intermediate Verdant bank clips ~394 fuel against the 1000 cap
 * (bankedTotal counts the full pending — the game's own accounting);
 * only the FINAL bank's clip is asserted zero, as in R2.
 */
export function stageShot3Hot(game) {
  game.reset();
  const { world, state } = game;
  let steps = 0;
  const fail = (error, extra) => ({
    steps, depth: 0, frozen: false, error, atlas: state.atlas, heat: state.ship.heat,
    ...(extra ?? {}),
  });
  const intermediateClips = [];

  const ember = world.planets[0];
  let r = scanSitesOn(game, ember, 8);
  steps += r.steps;
  if (r.scanned < 8 || state.phase !== 'play') return fail(`hot prelude scanned ${r.scanned}/8 sites on Ember`);
  let d = diveAndBank(game, ember, 30, 55, 350, false);
  steps += d.steps;
  if (!d.ok) return fail(`hot prelude: Ember bank failed (${d.why})`);
  intermediateClips.push(d.clipped ?? 0);

  // Verdant 8 + bank, Azure 8, Rust 8, Jade 8 — each a real leg
  // (setCourse + waypoint flight) and 8 real scans.
  for (const [idx, bank] of [[1, true], [2, false], [3, false], [9, false]]) {
    const planet = world.planets[idx];
    const leg = flyLeg(game, idx);
    steps += leg.steps;
    if (!leg.ok) return fail(`hot prelude: ${leg.why}`);
    r = scanSitesOn(game, planet, 8);
    steps += r.steps;
    if (r.scanned < 8 || state.phase !== 'play') {
      return fail(`hot prelude scanned ${r.scanned}/8 sites on ${planet.name}`);
    }
    if (bank) {
      d = diveAndBank(game, planet, 30, 55, 350, false);
      steps += d.steps;
      if (!d.ok) return fail(`hot prelude: ${planet.name} bank failed (${d.why})`);
      intermediateClips.push(d.clipped ?? 0);
    }
  }

  // Coral (grade 1): burn-down scans until the tank is low enough
  // that the final ~900 haul fits under the 1000 cap.
  const leg = flyLeg(game, 8);
  steps += leg.steps;
  if (!leg.ok) return fail(`hot prelude: ${leg.why}`);
  const coral = world.planets[8];
  let burn = 0;
  while (state.ship.fuel > 100 && state.phase === 'play' && burn < 8) {
    r = scanSitesOn(game, coral, 1);
    steps += r.steps;
    burn += 1;
    if (r.scanned < 1) break;
  }
  if (state.phase !== 'play') return fail('hot prelude: ship left play during the Coral burn-down');

  d = diveAndBank(game, coral, 30, 40, 350, true, 60 * 300);
  steps += d.steps;
  if (!d.ok) return fail(`hot final dive failed (${d.why})`, { intermediateClips });
  const ok = state.lastBanked > 0;
  return {
    steps, depth: depthMeters(state.ship, coral), frozen: ok,
    heat: state.ship.heat, banked: state.lastBanked, atlas: state.atlas,
    score: state.score, relics: state.relics, fuel: Math.floor(state.ship.fuel),
    planet: 'Coral', intermediateClips,
    ...(d.fuelBeforeBank !== undefined ? {
      fuelBeforeBank: d.fuelBeforeBank, clipped: d.clipped,
      fuelAfterBank: d.fuelAfterBank,
    } : {}),
    ...(ok ? {} : { error: 'hot bank never landed' }),
  };
}

/**
 * Stage shot 3 (the BANK moment): try the R3 hot bank first — the bank
 * landing at heat 70-79 with a haul of 800-1000 and zero clip. If the
 * hot staging misses the window (or fails outright), fall back to the
 * proven R2 Verdant bank (BANKED +757, heat 57°) rather than shipping
 * a frame that shows neither the bank nor the heat. The fallback is
 * marked in the report so the builder can see which one shipped.
 */
export function stageShot3(game) {
  const hot = stageShot3Hot(game);
  if (hot.frozen && hot.heat >= 70 && hot.heat < 80 && hot.banked >= 800 && hot.banked <= 1000 && (hot.clipped ?? 1) <= 0.1) {
    return { ...hot, staging: 'hot' };
  }
  const r2 = stageShot3Verdant(game);
  return {
    ...r2, fallback: true, staging: 'r2-verdant',
    hotAttempt: {
      frozen: hot.frozen, heat: hot.heat, banked: hot.banked,
      clipped: hot.clipped, error: hot.error,
    },
  };
}

/**
 * Stage shot 4 (win) — the mission driver: play the whole game from a
 * fresh world to ATLAS COMPLETE at the Far Light. Travels all 12 worlds
 * (real setCourse, paid in fuel), scans all 96 sites (real scanSite,
 * paid 25 fuel each), skims for fuel whenever the tank runs low (real
 * skim/bank), and buys affordable upgrades with the relics found. The
 * frame freezes the moment phase flips to 'win': the ATLAS COMPLETE
 * screen with the recap. Returns the run's measured numbers for
 * PROGRESS.md. Deterministic: same seed, same run, same frame.
 */
export function stageShot4(game) {
  game.reset();
  const { world, state } = game;
  let steps = 0;
  const fail = (error) => ({
    steps, depth: depthMeters(state.ship, world.planets[11]),
    frozen: false, error, atlas: state.atlas, phase: state.phase,
  });

  /** Steer toward a point until close, or the stop condition fires. */
  function stepTo(tx, ty, maxSpeed, maxSteps, stop) {
    let n = 0;
    while (n < maxSteps && state.phase === 'play' && !(stop && stop())) {
      const mv = seekPoint(state, tx, ty, maxSpeed);
      game.step(mv.thrust, mv.steer);
      steps += 1;
      n += 1;
      if (Math.hypot(tx - state.ship.x, ty - state.ship.y) < 24) return true;
    }
    return Math.hypot(tx - state.ship.x, ty - state.ship.y) < 40;
  }

  /** Wrap a bearing difference into [-PI, PI]. */
  function bearingDiff(goal, current) {
    let d = goal - current;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  /** Closest approach of the segment A→B to point C (does a straight
   * flight cut the band?). Same geometry as the waypoint controller. */
  function segmentClosestApproach(ax, ay, bx, by, cx, cy) {
    const abx = bx - ax;
    const aby = by - ay;
    const lenSq = abx * abx + aby * aby;
    let t = lenSq === 0 ? 0 : ((cx - ax) * abx + (cy - ay) * aby) / lenSq;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(cx - (ax + abx * t), cy - (ay + aby * t));
  }

  /** Arc around a planet on its safe circle to a goal bearing. */
  function arcToBearing(planet, goalBearing) {
    const safeR = planet.radius + 280 + 160;
    let n = 0;
    while (n < 3600 && state.phase === 'play') {
      const current = Math.atan2(state.ship.y - planet.y, state.ship.x - planet.x);
      const diff = bearingDiff(goalBearing, current);
      if (Math.abs(diff) < 0.08) return true;
      const step = current + Math.max(-0.3, Math.min(0.3, diff));
      const tx = planet.x + Math.cos(step) * safeR;
      const ty = planet.y + Math.sin(step) * safeR;
      const mv = seekPoint(state, tx, ty, 250);
      game.step(mv.thrust, mv.steer);
      steps += 1;
      n += 1;
    }
    return false;
  }

  /** Fly to a site without cutting a chord through the band: a straight
   * flight when the chord stays outside the band (the common case for
   * neighbouring sites), the safe-circle arc otherwise. */
  function flyToSite(planet, site) {
    const blockR = planet.radius + 280 + 60;
    const cutsBand = segmentClosestApproach(
      state.ship.x, state.ship.y, site.x, site.y, planet.x, planet.y,
    ) < blockR;
    if (cutsBand) {
      const siteBearing = Math.atan2(site.y - planet.y, site.x - planet.x);
      if (!arcToBearing(planet, siteBearing)) return false;
    }
    return stepTo(site.x, site.y, 200, 3600);
  }

  /** Dive to 26 m on the current bearing, hold until the haul is big
   * enough (or heat says leave), climb out and bank. Returns the fuel
   * banked by this dive (0 when nothing banked — the caller must not
   * loop on it forever). The climb-out ALWAYS runs: a descent aborted
   * on heat still leaves the ship in the band with a haul aboard, and
   * leaving it there ejects it (the first mission run lost 2000 pending
   * + 15 hull exactly this way). */
  function diveAndBank(planet, minPending) {
    const bearing = Math.atan2(state.ship.y - planet.y, state.ship.x - planet.x);
    const outer = planet.radius + 280;
    const holdR = outer - (TARGET_DEPTH / 100) * 280;
    const hx = planet.x + Math.cos(bearing) * holdR;
    const hy = planet.y + Math.sin(bearing) * holdR;
    const ex = planet.x + Math.cos(bearing) * (outer + 160);
    const ey = planet.y + Math.sin(bearing) * (outer + 160);
    const bankedBefore = state.bankedTotal;
    if (!arcToBearing(planet, bearing)) {
      if (state.inBand) stepTo(ex, ey, 180, 3600);
      return state.bankedTotal - bankedBefore;
    }
    // Descend radially to the hold point (aborts when heat passes 85 —
    // the exit below still runs, so the haul is banked, not lost).
    stepTo(hx, hy, 55, 3600, () => state.ship.heat > 85);
    // Hold until the haul is big enough or heat says leave.
    let n = 0;
    while (n < 3600 && state.phase === 'play' && state.ship.pendingFuel < minPending && state.ship.heat < 75) {
      const mv = seekPoint(state, hx, hy, 40);
      game.step(mv.thrust, mv.steer);
      steps += 1;
      n += 1;
    }
    // Climb out past the rim: the bank fires on the crossing.
    if (state.inBand || depthMeters(state.ship, planet) > 0) stepTo(ex, ey, 180, 3600);
    return state.bankedTotal - bankedBefore;
  }

  /** Make sure the tank holds `needed` fuel, skimming on the nearest
   * planet when it does not. Never loops forever: two fruitless dives
   * in a row end the attempt (the caller then reports the shortfall). */
  function ensureFuel(needed) {
    let dudDives = 0;
    while (state.ship.fuel < needed && state.phase === 'play' && dudDives < 2) {
      const planet = nearestPlanet(world, state.ship).planet;
      const got = diveAndBank(planet, 500);
      if (got <= 0) dudDives += 1;
      else dudDives = 0;
      if (steps > MAX_MISSION_STEPS) break;
    }
    return state.ship.fuel >= needed;
  }

  /** Buy the cheapest affordable upgrade tier, cheapest-first, until
   * nothing affordable is left. Returns how many tiers were bought. */
  function buyAffordable() {
    let bought = 0;
    for (;;) {
      let best = null;
      let bestCost = Infinity;
      for (const track of UPGRADE_TRACKS) {
        const tier = state.upgrades?.[track] ?? 0;
        const cost = upgradeCost(track, tier);
        if (cost !== null && state.relics >= cost && cost < bestCost) {
          best = track;
          bestCost = cost;
        }
      }
      if (!best) break;
      const res = buyUpgrade(state, best);
      if (!res.ok) break;
      bought += 1;
    }
    return bought;
  }

  for (let idx = 0; idx < 12; idx += 1) {
    const planet = world.planets[idx];
    if (steps > MAX_MISSION_STEPS) return fail('mission step cap reached');
    if (state.phase !== 'play') break;
    if (idx > 0) {
      const dist = Math.hypot(planet.x - state.ship.x, planet.y - state.ship.y);
      const cost = travelCostFor(dist);
      if (!ensureFuel(cost + 25 + 150)) {
        return fail(`could not raise fuel for the ${planet.name} leg (need ${cost + 25 + 150}, have ${Math.floor(state.ship.fuel)})`);
      }
      if (!game.setCourse(idx)) return fail(`could not plot course to ${planet.name}`);
      // Fly the leg with the REAL waypoint controller (readSteering),
      // not a raw seek chord: the straight line between two worlds can
      // cut through an intermediate planet — the first mission run
      // ground its hull to 0 that way (surface grazes + eject loops).
      // The controller arcs around whichever planet's band the chord
      // would cut, exactly as it does for the player.
      let guard = 0;
      while (state.travelTarget !== null && guard < 7200 && state.phase === 'play') {
        const mv = readSteering(game.input, state, world);
        game.step(mv.thrust, mv.steer);
        steps += 1;
        guard += 1;
      }
      if (state.travelTarget !== null) return fail(`never arrived at ${planet.name}`);
    }
    // Scan all 8 sites, nearest first, refuelling between them.
    for (let s = 0; s < 8; s += 1) {
      let site = null;
      let siteDist = Infinity;
      for (const cand of planet.sites) {
        if (cand.scanned) continue;
        const d = Math.hypot(cand.x - state.ship.x, cand.y - state.ship.y);
        if (d < siteDist) { siteDist = d; site = cand; }
      }
      if (!site) break;
      if (!ensureFuel(25 + 150)) {
        return fail(`could not raise fuel to scan ${site.name} (have ${Math.floor(state.ship.fuel)})`);
      }
      if (!flyToSite(planet, site)) return fail(`could not reach ${site.name}`);
      const near = nearestScannableSite(state, planet);
      if (near) scanSite(state, planet, near);
      if (!site.scanned) {
        stepTo(site.x, site.y, 120, 1200);
        const near2 = nearestScannableSite(state, planet);
        if (near2) scanSite(state, planet, near2);
      }
      if (!site.scanned) return fail(`could not scan ${site.name}`);
      if (state.phase !== 'play') break;
    }
    buyAffordable();
  }

  // The win check lives in game.step: after the 96th scan, step a few
  // times so it fires (the ship is at the Far Light already — the
  // nearest planet is 11, so one step is enough; ten is the guard).
  if (state.atlas >= 96 && state.phase === 'play') {
    for (let i = 0; i < 10 && state.phase === 'play'; i += 1) {
      game.step(0, 0);
      steps += 1;
    }
  }

  const farLight = world.planets[11];
  const won = state.phase === 'win';
  return {
    steps,
    depth: depthMeters(state.ship, farLight),
    frozen: won,
    atlas: state.atlas,
    phase: state.phase,
    score: state.score,
    data: state.data,
    banked: state.bankedTotal,
    relics: state.relics,
    upgrades: { ...(state.upgrades ?? {}) },
    fuel: Math.floor(state.ship.fuel),
    hull: state.ship.hull,
    time: +state.time.toFixed(1),
    ...(won ? {} : { error: `mission ended in phase ${state.phase} with atlas ${state.atlas}/96` }),
  };
}

/**
 * Stage a named shot on `game` (which must expose reset() and step()).
 * m4: an unimplemented shot returns frozen:false with a clear error —
 * it never silently re-stages shot 1 and pretends the shot exists.
 * Returns a short report for PROGRESS.md.
 */
export function stageShot(name, game) {
  if (name === '1' || name === 'cover') return stageShot1(game);
  if (name === '2' || name === 'chart') return stageShot2(game);
  if (name === '3' || name === 'heat') return stageShot3(game);
  if (name === '4' || name === 'win') return stageShot4(game);
  return { steps: 0, depth: 0, frozen: false, error: `shot ${name} is not staged yet` };
}
