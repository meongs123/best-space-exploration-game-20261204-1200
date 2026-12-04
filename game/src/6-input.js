// 6-input.js — keyboard, mouse waypoint, and screen-to-world mapping.
//
// Controls: WASD / arrows thrust + steer, mouse click sets a waypoint the
// ship steers toward on its own, E scans the nearest site in range, M
// toggles the star chart, Enter launches from the title, R restarts after
// win/lose. No input is sampled from the wall clock: keys are read once per
// fixed sim step by main.js.

import { ATMO_THICKNESS } from './1-world.js';
import { nearestPlanet, depthMeters } from './2-skim.js';

/** Deepest dive the waypoint autopilot accepts (N2). A deeper order is
 * refused outright (banner) instead of yo-yoing at the band edge until
 * it ejects: the heat budget cannot fly a 90 m dive and return — the
 * descent alone would cook the ship. The player can still fly deeper
 * by hand (WASD), at their own risk. */
export const MAX_AUTO_DIVE_M = 45;

/**
 * Set a click waypoint, refusing a dive deeper than the autopilot can
 * fly and return from. Returns true when the waypoint is set, false
 * when the order is refused (banner set, nothing plotted).
 */
export function trySetWaypoint(input, state, world, point) {
  if (world) {
    const planet = nearestPlanet(world, point).planet;
    if (depthMeters(point, planet) > MAX_AUTO_DIVE_M) {
      state.banner = 'TOO DEEP FOR AUTOPILOT — FLY MANUALLY (WASD)';
      state.bannerUntil = state.time + 2.6;
      return false;
    }
  }
  state.waypoint = point;
  input.waypoint = point;
  return true;
}

/** Wrap an angle difference to [-PI, PI]. */
function wrapAngle(diff) {
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Closest approach of the segment A→B to point C, in world units.
 * Tells whether a straight waypoint flight would cut through a planet's
 * atmosphere band (or the planet itself — surface collision exists
 * (push-out + hull -5); the controller still avoids aiming through one).
 */
function segmentClosestApproach(ax, ay, bx, by, cx, cy) {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  let t = lenSq === 0 ? 0 : ((cx - ax) * abx + (cy - ay) * aby) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const px = ax + abx * t;
  const py = ay + aby * t;
  return Math.hypot(cx - px, cy - py);
}

export function createInput() {
  return {
    keys: new Set(),
    waypoint: null,
    scanPressed: false,
    chartPressed: false,
    upgradesPressed: false,
    buyPressed: null,
    launchPressed: false,
    restartPressed: false,
    clearWaypointPressed: false,
    clickWorld: null,
    // Screen (canvas-pixel) position of the last click, for overlays
    // such as the star chart that hit-test in screen space.
    clickScreen: null,
  };
}

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
};

/**
 * Wire listeners onto `canvas`. `toWorld` converts a click's client pixels
 * to world coordinates (the canvas is scaled by CSS, so the rect matters).
 * Returns the input object; main.js polls it once per sim step.
 */
export function attachInput(canvas, toWorld) {
  const input = createInput();

  window.addEventListener('keydown', (event) => {
    const action = KEYMAP[event.code];
    if (action) {
      input.keys.add(action);
      event.preventDefault();
      return;
    }
    if (event.code === 'KeyE' && !event.repeat) input.scanPressed = true;
    if (event.code === 'KeyM' && !event.repeat) input.chartPressed = true;
    if (event.code === 'KeyU' && !event.repeat) input.upgradesPressed = true;
    if (event.code === 'Digit1' && !event.repeat) input.buyPressed = 'scoop';
    if (event.code === 'Digit2' && !event.repeat) input.buyPressed = 'shield';
    if (event.code === 'Digit3' && !event.repeat) input.buyPressed = 'tank';
    if (event.code === 'Enter' && !event.repeat) input.launchPressed = true;
    if (event.code === 'KeyR' && !event.repeat) input.restartPressed = true;
    if (event.code === 'Escape' && !event.repeat) input.clearWaypointPressed = true;
  });
  window.addEventListener('keyup', (event) => {
    const action = KEYMAP[event.code];
    if (action) input.keys.delete(action);
  });
  window.addEventListener('blur', () => input.keys.clear());

  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const py = ((event.clientY - rect.top) / rect.height) * canvas.height;
    input.clickScreen = { x: px, y: py };
    input.clickWorld = toWorld(px, py);
  });
  // Right-click sets a waypoint too; never show the browser menu over the game.
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return input;
}

/**
 * Read the current steering intent for one sim step. Returns { thrust 0..1,
 * steer -1..1 }. A waypoint overrides manual steering: the ship turns toward
 * it and thrusts until it arrives (within 40 units), then the waypoint
 * clears itself. Manual keys always win over the waypoint while held.
 * `world` is optional: with it, the controller arcs around a planet's
 * atmosphere instead of cutting a chord through it (see below); without
 * it (headless probes) it seeks the waypoint directly.
 */
export function readSteering(input, state, world) {
  const keys = input.keys;
  const manual = keys.has('up') || keys.has('down') || keys.has('left') || keys.has('right');
  if (manual) {
    input.waypoint = null;
    const thrust = keys.has('up') ? 1 : keys.has('down') ? 0.35 : 0;
    let steer = 0;
    if (keys.has('left')) steer -= 1;
    if (keys.has('right')) steer += 1;
    return { thrust, steer };
  }
  const wp = input.waypoint;
  if (wp) {
    // Velocity PD seek, shared by the brake-first phase and the main
    // approach: given the velocity error (desired minus actual), return
    // the thrust/steer that produces it — flip-and-burn (reverse thrust)
    // when the nose points away from the acceleration it needs.
    function steerFor(dvx, dvy) {
      const need = Math.sqrt(dvx * dvx + dvy * dvy);
      if (need < 1.5) return { thrust: 0, steer: 0 };
      const want = Math.atan2(dvy, dvx);
      let diff = want - state.ship.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const steer = Math.max(-1, Math.min(1, diff * 2.4));
      // Flip-and-burn: when the nose points more than ~115° away from the
      // acceleration the ship needs (e.g. reversing out of a skim), thrust
      // backwards at full power instead of coasting through a 1.2 s turn —
      // coasting inward while hot is what cooked the ship in live testing.
      // Hold the nose steady while reverse-thrusting: turning at the same
      // time rotates the reverse-thrust vector off the braking axis and
      // the ship keeps plunging (the old code turned while burning, and
      // the reversal ejected at step 71 of the flip-and-burn probe).
      // Full reverse stops a 160 u/s inward approach in ~0.6 s; half power
      // took twice as long and left the ship exiting at heat 81.
      if (Math.abs(diff) > 2.0) return { thrust: -1.0, steer: 0 };
      const thrust = Math.abs(diff) < 1.2 ? Math.min(1, need / 260) : 0;
      return { thrust, steer };
    }

    // Planet metrics for the staged dive (world present in the game;
    // headless probes may omit it and steer directly at the waypoint).
    let outerR = 0;
    let blockR = 0;
    let safeR = 0;
    let shipDist = Infinity;
    let wpDist = Infinity;
    let speedNow = 0;
    let planet = null;
    if (world) {
      planet = nearestPlanet(world, state.ship).planet;
      outerR = planet.radius + ATMO_THICKNESS;
      blockR = outerR + 60;
      safeR = outerR + 320;
      shipDist = Math.hypot(state.ship.x - planet.x, state.ship.y - planet.y);
      wpDist = Math.hypot(wp.x - planet.x, wp.y - planet.y);
      speedNow = Math.hypot(state.ship.vx, state.ship.vy);
    }

    // Arrival: a dive waypoint is a hover, not a pass-through — the
    // deadband is tight (20 u) inside the band so the hold stays
    // within ~7 m of its ordered depth (N3), and 40 u outside it.
    // Clear the input copy only. The state copy stays so the tick's
    // re-set keeps the ship station-keeping on the point (a dive
    // waypoint is a hover, not a pass-through) — clearing both lets
    // the ship coast on with its arrival velocity, and inside the band
    // that drift sinks it ~10 m deeper before the player can order
    // the exit, which is what cooked the live exit. The marker is
    // hidden once arrived (see 4-render.js).
    const arriveR = (world && wpDist < blockR) ? 20 : 40;
    const wdx = wp.x - state.ship.x;
    const wdy = wp.y - state.ship.y;
    const wdist = Math.sqrt(wdx * wdx + wdy * wdy);
    // A dive hold only counts as arrived when the ship is close AND
    // slow: arriving at 58 u/s inside the band coasts it ~16 m deeper
    // before the hover can catch it (the capped-dive trace arrived at
    // depth 42 on a depth-26 order). Outside the band, distance alone
    // is enough — the ship stops on open space.
    const arrived = wdist < arriveR && (!world || wpDist >= blockR || speedNow < 50);
    if (arrived) {
      input.waypoint = null;
      return { thrust: 0, steer: 0 };
    }
    // Waypoint targeting, in stages (same pattern as the shot
    // autopilot: arc, then a radial descent — never a chord through
    // the band). A waypoint inside the band is an explicit order to
    // go in, so the controller first aims at the band-edge point on
    // the waypoint's bearing and only then descends radially: the
    // old code flew straight at the dive point, arrived at 100+ u/s
    // with the nose anywhere, overshot 20–30 m deeper, and the exit
    // then ejected (live: 4 of 6 exits). A far-side target arcs
    // around the safe circle first, like a site on the far side.
    let tx = wp.x;
    let ty = wp.y;
    let edgeTarget = false;
    let arcTarget = false;
    if (world) {
      // Stage 1 — the intermediate target: the band-edge point on the
      // waypoint's bearing when the waypoint is inside the band. The
      // target switches to the real waypoint only once the ship is
      // close to the edge point AND slow. Outside the band this is
      // the approach; inside, it is a retreat — but only for a ship
      // genuinely out of control (>120 u/s): a controlled descent
      // runs at up to 90 u/s, and the old 40 u/s retreat threshold
      // fought it and yo-yoed the ship at the edge (QC N2: max
      // depth 52.5 m, eject, waypoint still set, re-dive loop).
      let ix = wp.x;
      let iy = wp.y;
      if (wpDist < blockR) {
        const wb = Math.atan2(wp.y - planet.y, wp.x - planet.x);
        const ex = planet.x + Math.cos(wb) * (outerR + 30);
        const ey = planet.y + Math.sin(wb) * (outerR + 30);
        const dEdge = Math.hypot(state.ship.x - ex, state.ship.y - ey);
        const needEdge = shipDist > outerR ? (dEdge > 50 || speedNow > 30) : (speedNow > 120);
        if (needEdge) {
          ix = ex;
          iy = ey;
          edgeTarget = true;
        }
      }
      // Stage 2 — arc: if the straight flight to the intermediate
      // target would cut the band, walk the safe circle to its
      // bearing first (0.35 rad per frame, recomputed every frame).
      const cutsBand = segmentClosestApproach(state.ship.x, state.ship.y, ix, iy, planet.x, planet.y) < blockR;
      if (cutsBand && shipDist > blockR) {
        const shipBearing = Math.atan2(state.ship.y - planet.y, state.ship.x - planet.x);
        const itBearing = Math.atan2(iy - planet.y, ix - planet.x);
        const diff = wrapAngle(itBearing - shipBearing);
        if (Math.abs(diff) > 0.12) {
          const step = shipBearing + Math.max(-0.35, Math.min(0.35, diff));
          tx = planet.x + Math.cos(step) * safeR;
          ty = planet.y + Math.sin(step) * safeR;
          arcTarget = true;
        } else {
          tx = ix;
          ty = iy;
        }
      } else {
        tx = ix;
        ty = iy;
      }
      // Brake first (N3): a dive ordered while the ship is barrelling
      // along at 50+ u/s cannot bleed speed in the short run from the
      // band edge to the dive point — the old code flew it straight
      // in, and the exit then ejected (QC: pending +566/s, depth
      // ~43 m on a depth-26 order, from a moving ship). On the final
      // approach to the edge point (within 250 u of the band, never
      // while arcing around the safe circle, never on the long transit
      // where the braking-distance cap already governs), kill the
      // velocity to a stop in open space first; the staged dive then
      // starts from rest.
      if (edgeTarget && !arcTarget && shipDist > outerR && shipDist < outerR + 250 && speedNow > 50) {
        return steerFor(-state.ship.vx, -state.ship.vy);
      }
    }
    const dx = tx - state.ship.x;
    const dy = ty - state.ship.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 2) return { thrust: 0, steer: 0 };
    // Desired closing speed: the PD's dist*0.9 alone lets the ship
    // arrive at 300+ u/s and overshoot the waypoint by ~100 u before
    // full reverse thrust can stop it — inside the band that is 50 m
    // of extra depth. Cap it by the braking distance as well, with a
    // conservative decel (quarter thrust) so the proportional controller
    // has margin: the ship can always stop at the waypoint now.
    let speed = Math.min(430, dist * 0.9, Math.sqrt(2 * 65 * dist));
    // Speed cap for a waypoint inside the band: the descent runs at up
    // to 90 u/s — fast enough that the heat budget survives the trip
    // (descent heat is D^2 / 2r, so a quicker descent arrives cooler),
    // slow enough that the braking-distance cap above always brings
    // the ship to the hold point near rest. And the edge point itself
    // is a stop, not a fly-through: the ship must crawl to it (25 u/s)
    // so the descent starts from ~0 velocity — a dive ordered right
    // after a fast site approach otherwise arrives at the edge
    // carrying 100+ u/s and blows straight past the hold point to
    // max depth (live: 4 of 6 exits ejected).
    if (world && wpDist < blockR && shipDist < outerR + 150) speed = Math.min(speed, 90);
    if (world && edgeTarget && dist < 150) speed = Math.min(speed, 25);
    const dvx = (dx / dist) * speed - state.ship.vx;
    const dvy = (dy / dist) * speed - state.ship.vy;
    return steerFor(dvx, dvy);
  }
  return { thrust: 0, steer: 0 };
}

/** Consume one-shot presses after main.js has acted on them. */
export function clearPresses(input) {
  input.scanPressed = false;
  input.chartPressed = false;
  input.upgradesPressed = false;
  input.buyPressed = null;
  input.launchPressed = false;
  input.restartPressed = false;
  input.clearWaypointPressed = false;
  input.clickWorld = null;
  input.clickScreen = null;
}
