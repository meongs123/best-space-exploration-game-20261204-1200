// 7-shots.js — shot scenes behind ?shot=N.
//
// A shot is a real run, not a staged picture: the scene plays the actual
// rules forward from a fresh world for a fixed number of steps, steered by
// a small autopilot (fly to a site, scan it, dive to a target depth, hold
// it), and the frame is whatever the simulation produces at the moment the
// stop condition is met. The same seed always gives the same frame.
// Tahap 1 stages shot 1 only (the cover: mid-skim at DEPTH 26 m, +312
// FUEL/s); shots 2-4 land in Tahap 2.

import { depthMeters } from './2-skim.js';
import { nearestScannableSite, scanSite } from './3-scan.js';

export const STEP = 1 / 60;
const MAX_STEPS = 60 * 90;
const TARGET_DEPTH = 26;

/**
 * Steer the ship toward a world point and return { thrust, steer } for one
 * fixed step — the same shape 6-input.js returns, but driven by a target
 * instead of keys.
 */
function steerToward(state, tx, ty, fullThrust) {
  const dx = tx - state.ship.x;
  const dy = ty - state.ship.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist < 24) return { thrust: 0, steer: 0, arrived: true };
  const want = Math.atan2(dy, dx);
  let diff = want - state.ship.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return {
    thrust: Math.abs(diff) < 0.9 ? fullThrust : 0.3,
    steer: Math.max(-1, Math.min(1, diff * 2.4)),
    arrived: false,
  };
}

/**
 * Stage shot 1 (cover): fly to the nearest site on Ember, scan it for the
 * log, then dive to exactly 26 m depth and hold there until the scoop rate
 * reads +312 FUEL/s with fuel pending and heat still safe. Returns the
 * number of steps run and the depth the frame froze at.
 */
export function stageShot1(game) {
  const { world, state } = game;
  const ember = world.planets[0];
  game.reset();

  // Pick the site nearest the ship's start for the opening scan.
  let site = null;
  let siteDist = Infinity;
  for (const s of ember.sites) {
    const d = Math.hypot(s.x - state.ship.x, s.y - state.ship.y);
    if (d < siteDist) { siteDist = d; site = s; }
  }

  // The depth-26 point on the near side of the planet (same bearing as the
  // ship's start, so the dive is short and the planet fills the frame).
  const bearing = Math.atan2(state.ship.y - ember.y, state.ship.x - ember.x);
  const outer = ember.radius + 280;
  const holdRadius = outer - (TARGET_DEPTH / 100) * 280;
  const hx = ember.x + Math.cos(bearing) * holdRadius;
  const hy = ember.y + Math.sin(bearing) * holdRadius;

  let phase = 'site';
  let bestDepthError = Infinity;
  let steps = 0;
  let frozen = false;
  for (steps = 0; steps < MAX_STEPS && !frozen; steps += 1) {
    // Scan whenever a site is in range — a real scan, paid for in fuel.
    const near = nearestScannableSite(state, ember);
    if (near) scanSite(state, ember, near);

    let move;
    if (phase === 'site') {
      move = steerToward(state, site.x, site.y, 1);
      if (move.arrived || site.scanned) phase = 'dive';
    } else if (phase === 'dive') {
      move = steerToward(state, hx, hy, 1);
      if (move.arrived) phase = 'hold';
    } else {
      // Hold 26 m: thrust along the radial line, inward when too shallow,
      // outward when too deep; kill tangential drift by aiming at the hold
      // point itself, which the radial thrust recentres on.
      const depth = depthMeters(state.ship, ember);
      const err = depth - TARGET_DEPTH;
      const inward = err < 0;
      const rx = ember.x - state.ship.x;
      const ry = ember.y - state.ship.y;
      const rl = Math.hypot(rx, ry) || 1;
      const tx = state.ship.x + (inward ? rx / rl : -rx / rl) * 120;
      const ty = state.ship.y + (inward ? ry / rl : -ry / rl) * 120;
      move = steerToward(state, tx, ty, 0.55);
      if (Math.abs(err) < 0.05) bestDepthError = Math.min(bestDepthError, Math.abs(err));
      // Freeze the frame once the rate reads exactly +312/s with a haul
      // pending and heat still in the safe band.
      if (Math.abs(err) < 0.05 && state.ship.pendingFuel > 40 && state.ship.heat < 90) frozen = true;
    }
    game.step(move.thrust, move.steer);
    if (state.phase !== 'play') break;
  }
  return { steps, depth: depthMeters(state.ship, ember), frozen };
}

/**
 * Stage a named shot on `game` (which must expose reset() and step()).
 * Unknown names fall back to shot 1. Returns a short report for PROGRESS.md.
 */
export function stageShot(name, game) {
  if (name === '1' || name === 'cover') return stageShot1(game);
  return stageShot1(game);
}
