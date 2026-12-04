// main.js — RIMLIGHT boot, fixed-step loop, and wiring.
//
// One fixed step (1/60 s) per tick: read input, fly the ship, run the skim
// economy, run scans, check win/lose, then render world + HUD. Simulation
// time comes from accumulated fixed steps, never the wall clock, so a shot
// staged from the same seed always freezes the same frame. In shot mode
// (?shot=N) the scene is staged synchronously at boot and window.__shotReady
// is set after the first render, so a headless capture can wait on it.

import { generateWorld, createInitialState, SEED } from './1-world.js';
import { nearestPlanet, buyUpgrade } from './2-skim.js';
import { nearestScannableSite, scanSite, logDiscovery } from './3-scan.js';
import { drawWorld, bakeShipSprite, bakePlanetSprite, VIEW_W, VIEW_H } from './4-render.js';
import { drawHud, drawChart, drawUpgrades, drawTitle, drawEnd, chartPlanetAt } from './5-hud.js';
import { attachInput, readSteering, clearPresses } from './6-input.js';
import { stageShot, STEP } from './7-shots.js';
import { attachDriver } from './8-driver.js';
import { createSound } from './9-sound.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
ctx.imageSmoothingEnabled = true;

// Sound (9-sound.js): blips only, created lazily on first input, fully
// guarded — a blocked AudioContext just means silence, never an error.
const sound = createSound();
// Last-seen values for the blip triggers (render-side only).
let lastBanked = 0;
let heatWasHot = false;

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

// The sim driver (8-driver.js) owns step() + setCourse() — the same code
// the Node mission driver runs, so a staged frame is a real played frame.
attachDriver(game);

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

/** One live-loop tick: poll input, step the sim, render, track frame time. */
function tick() {
  const t0 = performance.now();
  const input = game.input;
  const { state, world } = game;
  const planet = nearestPlanet(world, state.ship).planet;

  // First real input unlocks audio (a user gesture is required); the
  // call is idempotent and a no-op when audio is unavailable.
  if (input.keys.size > 0 || input.clickWorld || input.clickScreen) sound.unlock();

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
        sound.buy();
      }
      input.clickWorld = null;
    }
    if (state.upgradesOpen) input.clickWorld = null;
    // A click on the open star chart plots a course — it never also
    // drops a waypoint (the chart covers the whole screen).
    if (state.chartOpen && input.clickScreen) {
      const idx = chartPlanetAt(world, input.clickScreen.x, input.clickScreen.y);
      if (idx >= 0) game.setCourse(idx);
      input.clickWorld = null;
      input.clickScreen = null;
    }
    if (input.clearWaypointPressed) {
      state.waypoint = null;
      input.waypoint = null;
    }
    if (input.scanPressed) {
      const site = nearestScannableSite(state, planet);
      if (site) {
        scanSite(state, planet, site);
        sound.scan();
      }
    }
    if (input.waypoint === null && state.waypoint) input.waypoint = state.waypoint;
    const { thrust, steer } = readSteering(input, state, world);
    // Station-keeping (N1): idle means no keys, no waypoint — the ship
    // holds position instead of sinking on gravity. Set here, after
    // the waypoint re-arm above, so a dive hover never counts as idle.
    state.stationKeep = input.keys.size === 0 && !input.waypoint && !state.waypoint;
    game.step(thrust, steer);
    // Sound triggers (render-side only — they read the sim, never
    // write it): a bank chimes, heat crossing 85 upward buzzes once.
    if (state.bankedTotal > lastBanked) sound.bank();
    lastBanked = state.bankedTotal;
    if (state.ship.heat >= 85 && !heatWasHot) sound.alarm();
    heatWasHot = state.ship.heat >= 85;
    if (state.ship.heat < 60) heatWasHot = false;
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
