// 8-driver.js — the pure simulation driver: one fixed step + course plotting.
//
// Moved verbatim out of main.js (Tahap 3) so the SAME step/setCourse code
// runs in two places: the browser live loop (main.js) and the Node
// mission driver (probes/probe.mjs), with no DOM anywhere in this file.
// `attachDriver(game)` defines game.step(thrust, steer) and
// game.setCourse(index) on a game-like { world, state, input } object;
// the methods read game.world / game.state fresh on every call, so a
// reset that swaps in a fresh world/state needs no re-attach.
// Simulation time comes from accumulated fixed steps (STEP = 1/60 s),
// never the wall clock.

import { ATMO_THICKNESS } from './1-world.js';
import {
  flyStep, skimStep, recomputeScore, nearestPlanet, travelCostFor,
  TRAVEL_RESERVE, gradeMultiplier, isCharted, GRAVITY_RANGE_MULT,
} from './2-skim.js';
import { logDiscovery } from './3-scan.js';
import { trySetWaypoint } from './6-input.js';
import { STEP } from './7-shots.js';

/**
 * Advance one fixed step with the given thrust/steer. Shared by the live
 * loop and the shot autopilot, so a staged frame is a real played frame.
 */
function stepGame(game, thrust, steer) {
  const { world, state } = game;
  // Tahap 2: the ship flies, skims and scans around the NEAREST planet,
  // not Ember — travel only works if every system follows the ship.
  const near = nearestPlanet(world, state.ship);
  const planet = near.planet;
  state.currentPlanet = near.index;
  state.time += STEP;
  flyStep(state, planet, thrust, steer, STEP);
  const events = skimStep(state, planet, STEP);
  for (const ev of events) {
    if (ev.type === 'banked') {
      logDiscovery(state, `Banked +${ev.amount} fuel at the rim`);
      recomputeScore(state);
    }
    if (ev.type === 'eject') {
      logDiscovery(state, `EJECTED at heat ${ev.heatMax ?? 100} — lost ${ev.lost} pending fuel, hull -15`);
      recomputeScore(state);
      // N2: the eject already cleared state.waypoint in skimStep; drop
      // the input copy too, or the autopilot would steer straight back
      // to the dive point that just cooked the ship.
      if (game.input) game.input.waypoint = null;
    }
  }
  // Arrival: the plotted destination is reached when the ship comes
  // within the planet's outer band + 600 units of its centre. Only the
  // TRAVEL waypoint is cleared here: a waypoint the player set after
  // the course was plotted (a site click on final approach) is a
  // different object and must survive arrival — the old code cleared
  // any waypoint, so a site click made in the arrival window vanished
  // and the ship coasted ballistically through the band instead.
  if (state.travelTarget !== null) {
    const target = world.planets[state.travelTarget];
    const d = Math.hypot(state.ship.x - target.x, state.ship.y - target.y);
    // Arrival: within the gravity range + 600 of the destination — the
    // approach point (gravity range + 400, N1) sits inside this radius,
    // so arrival fires when the ship reaches it and stops there.
    if (d < target.radius * GRAVITY_RANGE_MULT + 600) {
      state.travelTarget = null;
      if (state.waypoint === state.travelWaypoint) {
        state.waypoint = null;
        if (game.input) game.input.waypoint = null;
      }
      state.travelWaypoint = null;
      state.currentPlanet = target.index;
      logDiscovery(state, `Arrived at ${target.name} — ${target.gradeName} fuel ×${gradeMultiplier(target.grade).toFixed(1)}`);
      state.popup = `ARRIVED — ${target.name.toUpperCase()}`;
      state.popupUntil = state.time + 2.4;
      recomputeScore(state);
    }
  }
  // A click sets the waypoint (in world coordinates, via the camera).
  // Deep dives are refused by trySetWaypoint (N2) instead of plotted.
  if (game.input && game.input.clickWorld) {
    trySetWaypoint(game.input, state, world, game.input.clickWorld);
    game.input.clickWorld = null;
  }
  // Lose: hull gone, or stranded (no fuel, out of reach of any skim).
  if (state.ship.hull <= 0 && state.phase === 'play') {
    state.phase = 'lose';
    state.endReason = 'Hull breached in the atmosphere. The survey ends here.';
    state.grade = 'D';
  } else if (state.ship.fuel <= 0 && state.ship.pendingFuel < 1 && state.phase === 'play') {
    const d = Math.hypot(state.ship.x - planet.x, state.ship.y - planet.y);
    if (d > planet.radius + ATMO_THICKNESS + 600) {
      state.phase = 'lose';
      state.endReason = 'Stranded — tanks dry, no planet in reach.';
      state.grade = 'D';
    }
  }
  // Win: full atlas (96/96) AND the ship at the Far Light — the atlas
  // is only complete when the survey ends where it is named to end.
  if (state.atlas >= 96 && state.currentPlanet === 11 && state.phase === 'play') {
    state.phase = 'win';
    state.grade = 'S';
  }
}

/**
 * Plot a course to planet `index` from the star chart (Tahap 2 travel).
 * The course costs fuel by distance and needs a 25-fuel reserve to scan
 * on arrival; the waypoint autopilot then flies the ship there. Returns
 * true when the course is set. Exposed as game.setCourse for the
 * headless harness and the probes.
 */
function setCourse(game, index) {
  const { world, state } = game;
  const target = world.planets[index];
  if (!target || state.phase !== 'play') return false;
  if (index === state.currentPlanet) {
    state.chartOpen = false;
    return false;
  }
  // Tahap 3: all 12 worlds are charted — the refusal below only fires
  // for an out-of-range target now. The gate stays: a refused course
  // spends no fuel and says so on a banner.
  if (!isCharted(index)) {
    state.banner = `UNCHARTED — ${target.name.toUpperCase()} LIES BEYOND THE SURVEY RIM`;
    state.bannerUntil = state.time + 2.2;
    return false;
  }
  const dist = Math.hypot(target.x - state.ship.x, target.y - state.ship.y);
  const cost = travelCostFor(dist);
  if (state.ship.fuel < cost + TRAVEL_RESERVE) {
    state.banner = `NEED ${cost + TRAVEL_RESERVE} FUEL TO PLOT COURSE — SKIM FIRST`;
    state.bannerUntil = state.time + 2.2;
    return false;
  }
  state.ship.fuel -= cost;
  state.travelTarget = index;
  // Approach point: outside the destination's gravity range, on the
  // bearing from the planet toward the ship, so the autopilot arrives
  // from open space — and an idle ship after arrival is never pulled
  // into the band (N1: the old point sat inside gravity range and the
  // ship sank, ejected, and sank again). Arrival fires at gravity
  // range + 600, which contains this point.
  const bearing = Math.atan2(state.ship.y - target.y, state.ship.x - target.x);
  const approach = target.radius * GRAVITY_RANGE_MULT + 400;
  state.waypoint = {
    x: target.x + Math.cos(bearing) * approach,
    y: target.y + Math.sin(bearing) * approach,
  };
  // Remember which waypoint object is the travel one, so the arrival
  // handler can clear it without touching a waypoint set later.
  state.travelWaypoint = state.waypoint;
  if (game.input) game.input.waypoint = state.waypoint;
  const from = world.planets[state.currentPlanet];
  logDiscovery(state, `Course set: ${from.name} → ${target.name} — ${cost} fuel plotted, ${Math.round(dist)} u`);
  state.popup = `COURSE SET — ${target.name.toUpperCase()} (${cost} FUEL)`;
  state.popupUntil = state.time + 2.4;
  state.chartOpen = false;
  return true;
}

/** Define game.step + game.setCourse on a game-like object. */
export function attachDriver(game) {
  game.step = (thrust, steer) => stepGame(game, thrust, steer);
  game.setCourse = (index) => setCourse(game, index);
  return game;
}
