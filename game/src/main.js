// main.js — RIMLIGHT boot, fixed-step loop, and wiring.
//
// One fixed step (1/60 s) per tick: read input, fly the ship, run the skim
// economy, run scans, check win/lose, then render world + HUD. Simulation
// time comes from accumulated fixed steps, never the wall clock, so a shot
// staged from the same seed always freezes the same frame. In shot mode
// (?shot=N) the scene is staged synchronously at boot and window.__shotReady
// is set after the first render, so a headless capture can wait on it.

import { generateWorld, createInitialState, SEED, ATMO_THICKNESS } from './1-world.js';
import { flyStep, skimStep, recomputeScore, TANK_MAX, nearestPlanet, travelCostFor, TRAVEL_RESERVE, gradeMultiplier, isCharted, GRAVITY_RANGE_MULT, buyUpgrade } from './2-skim.js';
import { nearestScannableSite, scanSite, logDiscovery } from './3-scan.js';
import { drawWorld, bakeShipSprite, bakePlanetSprite, VIEW_W, VIEW_H } from './4-render.js';
import { drawHud, drawChart, drawUpgrades, drawTitle, drawEnd, chartPlanetAt } from './5-hud.js';
import { attachInput, readSteering, clearPresses, trySetWaypoint } from './6-input.js';
import { stageShot, STEP } from './7-shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
ctx.imageSmoothingEnabled = true;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const shotMode = shotName !== null;

const game = {
  world: null,
  state: null,
  sprites: null,
  cam: { x: 950, y: -380 },
  frameMs: 0,
  frames: 0,
};

/** Build a fresh world + state + baked sprites from the seed. */
function buildGame() {
  game.world = generateWorld(SEED);
  game.state = createInitialState(game.world);
  game.sprites = {
    ship: bakeShipSprite(),
    // Planet sprites bake lazily on first sight (see 4-render.js);
    // Ember is baked up front so the first frame is complete.
    planets: { 0: bakePlanetSprite(game.world.planets[0]) },
    planetOrder: [0],
  };
  game.cam.x = game.state.ship.x;
  game.cam.y = game.state.ship.y;
}

/** Reset to a fresh seeded run (R key, and shot staging). */
game.reset = function resetGame() {
  buildGame();
  game.state.phase = 'play';
};

/**
 * Advance one fixed step with the given thrust/steer. Shared by the live
 * loop and the shot autopilot, so a staged frame is a real played frame.
 */
game.step = function stepGame(thrust, steer) {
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
  // (Tahap 2: atlas>=96 alone; Tahap 3 adds the Far Light leg.)
  if (state.atlas >= 96 && state.currentPlanet === 11 && state.phase === 'play') {
    state.phase = 'win';
    state.grade = 'S';
  }
};

function render() {
  const { world, state } = game;
  const planet = nearestPlanet(world, state.ship).planet;
  // Camera chases the ship with a little smoothing.
  const k = Math.min(1, 8 * STEP);
  game.cam.x += (state.ship.x - game.cam.x) * k;
  game.cam.y += (state.ship.y - game.cam.y) * k;
  drawWorld(ctx, world, state, game.sprites, game.cam, state.time);
  if (state.phase === 'title') drawTitle(ctx);
  else if (state.phase === 'win' || state.phase === 'lose') {
    drawHud(ctx, world, state, planet);
    drawEnd(ctx, state);
  } else {
    drawHud(ctx, world, state, planet);
    if (state.chartOpen) drawChart(ctx, world, state);
    else if (state.upgradesOpen) drawUpgrades(ctx, world, state);
  }
}

/**
 * Plot a course to planet `index` from the star chart (Tahap 2 travel).
 * The course costs fuel by distance and needs a 25-fuel reserve to scan
 * on arrival; the waypoint autopilot then flies the ship there. Returns
 * true when the course is set. Exposed as game.setCourse for the
 * headless harness and the probes.
 */
function setCourse(index) {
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
game.setCourse = setCourse;

/** One live-loop tick: poll input, step the sim, render, track frame time. */
function tick() {
  const t0 = performance.now();
  const input = game.input;
  const { state, world } = game;
  const planet = nearestPlanet(world, state.ship).planet;

  if (state.phase === 'title') {
    if (input.launchPressed || input.clickWorld) {
      state.phase = 'play';
      input.clickWorld = null;
      logDiscovery(state, 'Launch from the survey tender — Ember ahead, skim the rim.');
    }
  } else if (state.phase === 'win' || state.phase === 'lose') {
    if (input.restartPressed) game.reset();
  } else {
    if (input.chartPressed) {
      state.chartOpen = !state.chartOpen;
      if (state.chartOpen) state.upgradesOpen = false;
    }
    // Upgrades shop (U): a full-screen overlay; buying with keys 1/2/3.
    // A click on the open upgrades overlay does not drop a waypoint.
    if (input.upgradesPressed) {
      state.upgradesOpen = !state.upgradesOpen;
      if (state.upgradesOpen) state.chartOpen = false;
      input.clickWorld = null;
      input.clickScreen = null;
    }
    if (state.upgradesOpen && input.buyPressed) {
      const res = buyUpgrade(state, input.buyPressed);
      state.banner = res.message;
      state.bannerUntil = state.time + (res.ok ? 2.2 : 2.6);
      if (res.ok) {
        logDiscovery(state, `Upgrade bought: ${res.message}`);
        state.popup = res.message;
        state.popupUntil = state.time + 2.2;
      }
      input.clickWorld = null;
    }
    if (state.upgradesOpen) input.clickWorld = null;
    // A click on the open star chart plots a course — it never also
    // drops a waypoint (the chart covers the whole screen).
    if (state.chartOpen && input.clickScreen) {
      const idx = chartPlanetAt(world, input.clickScreen.x, input.clickScreen.y);
      if (idx >= 0) setCourse(idx);
      input.clickWorld = null;
      input.clickScreen = null;
    }
    if (input.clearWaypointPressed) {
      state.waypoint = null;
      input.waypoint = null;
    }
    if (input.scanPressed) {
      const site = nearestScannableSite(state, planet);
      if (site) scanSite(state, planet, site);
    }
    if (input.waypoint === null && state.waypoint) input.waypoint = state.waypoint;
    const { thrust, steer } = readSteering(input, state, world);
    // Station-keeping (N1): idle means no keys, no waypoint — the ship
    // holds position instead of sinking on gravity. Set here, after
    // the waypoint re-arm above, so a dive hover never counts as idle.
    state.stationKeep = input.keys.size === 0 && !input.waypoint && !state.waypoint;
    game.step(thrust, steer);
    if (input.restartPressed) game.reset();
  }
  clearPresses(input);
  render();
  const dt = performance.now() - t0;
  game.frameMs = game.frameMs * 0.95 + dt * 0.05;
  game.frames += 1;
}

buildGame();
game.state.phase = shotMode ? 'play' : 'title';
game.input = attachInput(canvas, (px, py) => ({
  x: game.cam.x + (px - VIEW_W / 2),
  y: game.cam.y + (py - VIEW_H / 2),
}));
window.__rimlight = game;
window.__shotReady = false;

if (shotMode) {
  // Stage the shot synchronously, snap the camera to the ship (a single
  // render has no frames to smooth over), render once, then signal readiness.
  const report = stageShot(shotName, game);
  game.shotReport = report;
  window.__shotReport = report;
  if (report.error) {
    // m4: an unstaged shot is an honest miss, not a silent shot 1.
    console.warn(`RIMLIGHT shot ${shotName}: ${report.error}`);
    render();
    window.__shotReady = false;
  } else {
    console.info(`RIMLIGHT shot ${shotName}: ${report.frozen ? 'frozen' : 'NOT frozen'} at depth ${report.depth.toFixed(2)} m after ${report.steps} steps`);
    game.cam.x = game.state.ship.x;
    game.cam.y = game.state.ship.y;
    render();
    window.__shotReady = true;
  }
} else {
  let last = performance.now();
  let acc = 0;
  const frame = (now) => {
    acc += Math.min(0.1, (now - last) / 1000);
    last = now;
    let n = 0;
    while (acc >= STEP && n < 5) {
      tick();
      acc -= STEP;
      n += 1;
    }
    if (n === 5) acc = 0;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// Keep the screen-reader status line honest about the sim.
const status = document.getElementById('status');
if (status) status.textContent = 'RIMLIGHT: skim the rim. Fly with WASD, click to set a waypoint, E to scan.';
