// main.js — RIMLIGHT boot, fixed-step loop, and wiring.
//
// One fixed step (1/60 s) per tick: read input, fly the ship, run the skim
// economy, run scans, check win/lose, then render world + HUD. Simulation
// time comes from accumulated fixed steps, never the wall clock, so a shot
// staged from the same seed always freezes the same frame. In shot mode
// (?shot=N) the scene is staged synchronously at boot and window.__shotReady
// is set after the first render, so a headless capture can wait on it.

import { generateWorld, createInitialState, SEED } from './1-world.js';
import { flyStep, skimStep, recomputeScore, TANK_MAX } from './2-skim.js';
import { nearestScannableSite, scanSite, logDiscovery } from './3-scan.js';
import { drawWorld, bakeShipSprite, bakePlanetSprite, VIEW_W, VIEW_H } from './4-render.js';
import { drawHud, drawChart, drawTitle, drawEnd } from './5-hud.js';
import { attachInput, readSteering, clearPresses } from './6-input.js';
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
    planets: [bakePlanetSprite(game.world.planets[0])],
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
  const ember = world.planets[0];
  state.time += STEP;
  flyStep(state, ember, thrust, steer, STEP);
  const events = skimStep(state, ember, STEP);
  for (const ev of events) {
    if (ev.type === 'banked') {
      logDiscovery(state, `Banked +${ev.amount} fuel at the rim`);
      recomputeScore(state);
    }
    if (ev.type === 'eject') {
      logDiscovery(state, `EJECTED at heat 100 — lost ${ev.lost} pending fuel, hull -15`);
      recomputeScore(state);
    }
  }
  // A click sets the waypoint (in world coordinates, via the camera).
  if (game.input && game.input.clickWorld) {
    state.waypoint = game.input.clickWorld;
    game.input.clickWorld = null;
    game.input.waypoint = state.waypoint;
  }
  // Lose: hull gone, or stranded (no fuel, out of reach of any skim).
  if (state.ship.hull <= 0 && state.phase === 'play') {
    state.phase = 'lose';
    state.endReason = 'Hull breached in the atmosphere. The survey ends here.';
    state.grade = 'D';
  } else if (state.ship.fuel <= 0 && state.ship.pendingFuel < 1 && state.phase === 'play') {
    const d = Math.hypot(state.ship.x - ember.x, state.ship.y - ember.y);
    if (d > ember.radius + 280 + 600) {
      state.phase = 'lose';
      state.endReason = 'Stranded — tanks dry, no planet in reach.';
      state.grade = 'D';
    }
  }
  // Win: full atlas (96/96) — reachable once Tahap 2 opens travel to the
  // other eleven worlds; in Tahap 1 the atlas caps at Ember's 8 sites.
  if (state.atlas >= 96 && state.phase === 'play') {
    state.phase = 'win';
    state.grade = 'S';
  }
};

function render() {
  const { world, state } = game;
  const ember = world.planets[0];
  // Camera chases the ship with a little smoothing.
  const k = Math.min(1, 8 * STEP);
  game.cam.x += (state.ship.x - game.cam.x) * k;
  game.cam.y += (state.ship.y - game.cam.y) * k;
  drawWorld(ctx, world, state, game.sprites, game.cam, state.time);
  if (state.phase === 'title') drawTitle(ctx);
  else if (state.phase === 'win' || state.phase === 'lose') {
    drawHud(ctx, world, state, ember);
    drawEnd(ctx, state);
  } else {
    drawHud(ctx, world, state, ember);
    if (state.chartOpen) drawChart(ctx, world, state);
  }
}

/** One live-loop tick: poll input, step the sim, render, track frame time. */
function tick() {
  const t0 = performance.now();
  const input = game.input;
  const { state, world } = game;
  const ember = world.planets[0];

  if (state.phase === 'title') {
    if (input.launchPressed || input.clickWorld) {
      state.phase = 'play';
      input.clickWorld = null;
      logDiscovery(state, 'Launch from the survey tender — Ember ahead, skim the rim.');
    }
  } else if (state.phase === 'win' || state.phase === 'lose') {
    if (input.restartPressed) game.reset();
  } else {
    if (input.chartPressed) state.chartOpen = !state.chartOpen;
    if (input.clearWaypointPressed) {
      state.waypoint = null;
      input.waypoint = null;
    }
    if (input.scanPressed) {
      const site = nearestScannableSite(state, ember);
      if (site) scanSite(state, ember, site);
    }
    if (input.waypoint === null && state.waypoint) input.waypoint = state.waypoint;
    const { thrust, steer } = readSteering(input, state);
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
  console.info(`RIMLIGHT shot ${shotName}: ${report.frozen ? 'frozen' : 'NOT frozen'} at depth ${report.depth.toFixed(2)} m after ${report.steps} steps`);
  game.cam.x = game.state.ship.x;
  game.cam.y = game.state.ship.y;
  render();
  window.__shotReady = true;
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
