// 7-shots.js — shot scenes behind ?shot=N.
//
// A shot is a real run, not a staged picture: the scene plays the actual
// rules forward from a fresh world for a fixed number of steps, steered by
// a small autopilot (fly to a site, scan it, dive to a target depth, hold
// it), and the frame is whatever the simulation produces at the moment the
// stop condition is met. The same seed always gives the same frame.
// Tahap 1 stages shot 1 only (the cover: mid-skim at DEPTH 26 m, +312
// FUEL/s); Tahap 2 adds shot 2 (star chart) and shot 3 (heat danger).
// Shot 4 (win) lands in Tahap 3 — stageShot refuses unknown names
// outright (m4) instead of silently re-staging shot 1.

import { depthMeters } from './2-skim.js';
import { nearestScannableSite, scanSite } from './3-scan.js';

export const STEP = 1 / 60;
const MAX_STEPS = 60 * 90;
const TARGET_DEPTH = 26;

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
 * Stage shot 1 (cover): fly to the nearest site on Ember, scan it for the
 * log, then dive to exactly 26 m depth and hold there until the scoop rate
 * reads +312 FUEL/s with fuel pending and heat still safe. If heat climbs
 * past 85 before the frame freezes, climb out to cool and dive again —
 * the staging never lets the ship eject. Returns the number of steps run
 * and the depth the frame froze at.
 */
export function stageShot1(game) {
  game.reset();
  const { world, state } = game;
  const ember = world.planets[0];

  // Pick the site nearest the ship's start for the opening scan.
  let site = null;
  let siteDist = Infinity;
  for (const s of ember.sites) {
    const d = Math.hypot(s.x - state.ship.x, s.y - state.ship.y);
    if (d < siteDist) { siteDist = d; site = s; }
  }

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

  const siteBearing = Math.atan2(site.y - ember.y, site.x - ember.x);
  let phase = 'siteArc';
  let steps = 0;
  let frozen = false;
  for (steps = 0; steps < MAX_STEPS && !frozen; steps += 1) {
    // Scan whenever a site is in range — a real scan, paid for in fuel.
    const near = nearestScannableSite(state, ember);
    if (near) scanSite(state, ember, near);

    const depth = depthMeters(state.ship, ember);
    // Freeze check first, on the state exactly as it will render: the
    // displayed rate must read exactly +312/s at DEPTH 26 m.
    if (phase === 'hold' && Math.round(12 * depth) === 312 && state.ship.pendingFuel > 40 && state.ship.heat < 88) {
      frozen = true;
      break;
    }
    // Heat safety: too hot to hold the freeze window — climb out, cool,
    // dive again. This keeps the staging from ever ejecting.
    if (state.ship.heat > 85 && phase !== 'cool') phase = 'cool';
    if (phase === 'cool' && depth === 0 && state.ship.heat < 30) phase = 'arc';

    let move;
    if (phase === 'siteArc') {
      const arc = arcStep(siteBearing);
      move = arc.move;
      if (arc.arrived) phase = 'site';
    } else if (phase === 'site') {
      move = seekPoint(state, site.x, site.y, 200);
      if (move.arrived || site.scanned) phase = 'arc';
    } else if (phase === 'arc') {
      const arc = arcStep(bearing);
      move = arc.move;
      if (arc.arrived) phase = 'descend';
    } else if (phase === 'descend') {
      // Radial descent from the safe circle to the hold point: straight
      // down the bearing, depth rising gently to 26 m.
      move = seekPoint(state, hx, hy, 55);
      if (move.arrived) phase = 'hold';
    } else if (phase === 'cool') {
      move = seekPoint(state, cxp, cyp, 180);
    } else {
      // Hold 26 m: hover on the point until the freeze check above fires.
      move = seekPoint(state, hx, hy, 40);
    }
    game.step(move.thrust, move.steer);
    if (state.phase !== 'play') break;
  }
  return { steps, depth: depthMeters(state.ship, ember), frozen };
}

/**
 * Stage shot 2 (star chart): fly to the nearest site on Ember, scan it
 * for the log, then open the star chart over the live frame. The chart
 * shows all 12 planets with their site progress, the ship marker, and
 * the travel cost to each world — proof the atlas is a real map, not a
 * title-screen drawing.
 */
export function stageShot2(game) {
  game.reset();
  const { world, state } = game;
  const ember = world.planets[0];

  let site = null;
  let siteDist = Infinity;
  for (const s of ember.sites) {
    const d = Math.hypot(s.x - state.ship.x, s.y - state.ship.y);
    if (d < siteDist) { siteDist = d; site = s; }
  }

  const bearing = Math.atan2(state.ship.y - ember.y, state.ship.x - ember.x);
  const outer = ember.radius + 280;
  const SAFE_R = outer + 160;
  const siteBearing = Math.atan2(site.y - ember.y, site.x - ember.x);

  function bearingDiff(goal, current) {
    let d = goal - current;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  // Arc transit on the safe circle, as in shot 1: a straight chord
  // between two orbital points can dip into the band and cook the ship.
  function arcStep(goalBearing) {
    const current = Math.atan2(state.ship.y - ember.y, state.ship.x - ember.x);
    const diff = bearingDiff(goalBearing, current);
    const step = current + Math.max(-0.22, Math.min(0.22, diff));
    const tx = ember.x + Math.cos(step) * SAFE_R;
    const ty = ember.y + Math.sin(step) * SAFE_R;
    return { move: seekPoint(state, tx, ty, 150), arrived: Math.abs(diff) < 0.08 };
  }

  let phase = 'arc';
  let steps = 0;
  let frozen = false;
  for (steps = 0; steps < MAX_STEPS && !frozen; steps += 1) {
    const near = nearestScannableSite(state, ember);
    if (near) scanSite(state, ember, near);
    if (site.scanned) {
      state.chartOpen = true;
      frozen = true;
      break;
    }
    let move;
    if (phase === 'arc') {
      const arc = arcStep(siteBearing);
      move = arc.move;
      if (arc.arrived) phase = 'site';
    } else {
      move = seekPoint(state, site.x, site.y, 200);
      if (move.arrived || site.scanned) phase = 'site';
    }
    game.step(move.thrust, move.steer);
    if (state.phase !== 'play') break;
  }
  return { steps, depth: depthMeters(state.ship, ember), frozen, chart: state.chartOpen };
}

/**
 * Stage shot 3 (heat danger): dive to 48 m and hold until heat reads
 * ~90 — the frame the hook's price is visible: a big pending haul
 * (hundreds of fuel), HEAT 90 in red, "HOT — BANK SOON". The freeze
 * check runs before every step, so heat can never reach 100 mid-stage.
 */
export function stageShot3(game) {
  game.reset();
  const { world, state } = game;
  const ember = world.planets[0];

  const bearing = Math.atan2(state.ship.y - ember.y, state.ship.x - ember.x);
  const outer = ember.radius + 280;
  const holdRadius = outer - (48 / 100) * 280;
  const hx = ember.x + Math.cos(bearing) * holdRadius;
  const hy = ember.y + Math.sin(bearing) * holdRadius;

  let phase = 'descend';
  let steps = 0;
  let frozen = false;
  for (steps = 0; steps < MAX_STEPS && !frozen; steps += 1) {
    // Freeze on the state exactly as it will render: deep in the band,
    // heat 90-92, pending fuel aboard, no eject yet.
    if (state.inBand && state.ship.heat >= 90 && state.ship.heat < 100 && state.ship.pendingFuel > 100) {
      frozen = true;
      break;
    }
    let move;
    if (phase === 'descend') {
      // Radial descent down the start bearing: a straight line inward
      // from open space, depth rising gently to 48 m.
      move = seekPoint(state, hx, hy, 60);
      if (move.arrived) phase = 'hold';
    } else {
      move = seekPoint(state, hx, hy, 40);
    }
    game.step(move.thrust, move.steer);
    if (state.phase !== 'play') break;
  }
  return { steps, depth: depthMeters(state.ship, ember), frozen, heat: state.ship.heat };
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
  return { steps: 0, depth: 0, frozen: false, error: `shot ${name} is not staged yet` };
}
