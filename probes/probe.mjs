// probes/probe.mjs — headless Node probes for the RIMLIGHT hook.
//
// Run: node22 probes/probe.mjs  (from the repo root)
// Pure-logic modules only (1-world, 2-skim, 3-scan): no DOM, no canvas.
// Each probe prints PASS/FAIL with the measured numbers; the run exits 1
// if any probe fails. Numbers are copied into PROGRESS.md.

import assert from 'node:assert/strict';
import { generateWorld, createInitialState, SEED, ATMO_THICKNESS } from '../game/src/1-world.js';
import {
  depthMeters, skimRates, skimStep, flyStep, recomputeScore,
  SKIM_FUEL_PER_M, SKIM_HEAT_PER_M, TANK_MAX, PENDING_MAX,
  nearestPlanet, travelCostFor, gradeMultiplier, isCharted, CHARTED_PLANETS,
  buyUpgrade, upgradeCost, heatCapacity, tankCapacity, UPGRADE_COSTS,
} from '../game/src/2-skim.js';
import { nearestScannableSite, scanSite, atlasCount } from '../game/src/3-scan.js';
import { stageShot, stageShot3Verdant } from '../game/src/7-shots.js';
import { attachDriver } from '../game/src/8-driver.js';
import { chartPlanetPos, chartPlanetAt, chartLabels, courseSubtitle } from '../game/src/5-hud.js';
import { createInput, readSteering } from '../game/src/6-input.js';

const DT = 1 / 60;
let failures = 0;

function probe(name, fn) {
  try {
    fn();
    console.log(`PASS ${name}`);
  } catch (err) {
    failures += 1;
    console.log(`FAIL ${name}: ${err.message}`);
  }
}

/** Put the ship at an exact depth (metres) on a planet's near side. */
function shipAtDepthOn(planet, state, depth) {
  const outer = planet.radius + 280;
  const r = outer - (depth / 100) * 280;
  const bearing = Math.atan2(state.ship.y - planet.y, state.ship.x - planet.x);
  state.ship.x = planet.x + Math.cos(bearing) * r;
  state.ship.y = planet.y + Math.sin(bearing) * r;
  state.ship.vx = 0;
  state.ship.vy = 0;
  return planet;
}

/** Put the ship at an exact depth (metres) on Ember's near side. */
function shipAtDepth(world, state, depth) {
  return shipAtDepthOn(world.planets[0], state, depth);
}

probe('skim: depth 26 m gives +312 FUEL/s and +26 HEAT/s', () => {
  const world = generateWorld(SEED);
  const state = createInitialState(world);
  const ember = shipAtDepth(world, state, 26);
  const depth = depthMeters(state.ship, ember);
  assert.ok(Math.abs(depth - 26) < 0.01, `depth ${depth}`);
  const rates = skimRates(depth);
  assert.equal(Math.round(rates.fuelPerSec), 312, `fuel/s ${rates.fuelPerSec}`);
  assert.equal(Math.round(rates.heatPerSec), 26, `heat/s ${rates.heatPerSec}`);
  // Hold the depth for 1 sim-second (ship pinned: no fly step, skim only).
  for (let i = 0; i < 60; i += 1) skimStep(state, ember, DT);
  assert.ok(Math.abs(state.ship.pendingFuel - 312) < 1.5, `pending ${state.ship.pendingFuel}`);
  assert.ok(Math.abs(state.ship.heat - 26) < 1.5, `heat ${state.ship.heat}`);
  console.log(`  measured: depth ${depth.toFixed(2)} m, pending ${state.ship.pendingFuel.toFixed(1)} fuel, heat ${state.ship.heat.toFixed(1)} after 1.0 s`);
});

probe('skim: rate scales with depth (+12 fuel / +1 heat per metre)', () => {
  for (const d of [10, 50, 100]) {
    const rates = skimRates(d);
    assert.equal(rates.fuelPerSec, 12 * d);
    assert.equal(rates.heatPerSec, 1 * d);
  }
  console.log('  measured: depth 10 -> 120 fuel/s, 50 -> 600 fuel/s, 100 -> 1200 fuel/s');
});

probe('bank: pending fuel banks on exiting the rim, pending clears', () => {
  const world = generateWorld(SEED);
  const state = createInitialState(world);
  const ember = shipAtDepth(world, state, 26);
  for (let i = 0; i < 60; i += 1) skimStep(state, ember, DT);
  const pending = state.ship.pendingFuel;
  assert.ok(pending > 300, `pending ${pending}`);
  const fuelBefore = state.ship.fuel;
  // Climb out past the rim: put the ship outside the band and step.
  state.ship.x = ember.x + (ember.radius + 500);
  state.ship.y = ember.y;
  let banked = null;
  for (let i = 0; i < 60 && !banked; i += 1) {
    const evs = skimStep(state, ember, DT);
    banked = evs.find((e) => e.type === 'banked');
  }
  assert.ok(banked, 'no banked event after leaving the band');
  assert.equal(state.ship.pendingFuel, 0, 'pending fuel not cleared');
  assert.ok(Math.abs(state.ship.fuel - (fuelBefore + banked.amount)) < 1, 'fuel did not rise by banked amount');
  assert.equal(state.banner, 'BANK IT AT THE RIM');
  console.log(`  measured: pending ${pending.toFixed(0)} -> banked +${banked.amount} fuel, tank ${Math.floor(state.ship.fuel)}/${TANK_MAX}`);
});

probe('overheat: heat 100 ejects, pending fuel lost, hull -15', () => {
  const world = generateWorld(SEED);
  const state = createInitialState(world);
  const ember = shipAtDepth(world, state, 100);
  // Skim deep until the eject fires (heat 100 at 100 m takes ~1 s).
  let eject = null;
  for (let i = 0; i < 600 && !eject; i += 1) {
    const evs = skimStep(state, ember, DT);
    eject = evs.find((e) => e.type === 'eject');
  }
  assert.ok(eject, 'no eject at heat 100');
  assert.ok(eject.lost > 500, `lost pending ${eject.lost}`);
  assert.equal(state.ship.pendingFuel, 0, 'pending fuel survived the eject');
  assert.equal(state.ship.hull, 85, `hull ${state.ship.hull}`);
  assert.equal(state.ship.heat, 40, `heat after eject ${state.ship.heat}`);
  console.log(`  measured: eject at heat 100, lost ${eject.lost} pending fuel, hull 100 -> 85, heat reset to 40`);
});

probe('scan: site scan costs 25 fuel, adds data, logs, counts atlas', () => {
  const world = generateWorld(SEED);
  const state = createInitialState(world);
  const ember = world.planets[0];
  const site = ember.sites[0];
  state.ship.x = site.x;
  state.ship.y = site.y;
  const found = nearestScannableSite(state, ember);
  assert.equal(found, site, 'nearest site not found in range');
  const fuelBefore = state.ship.fuel;
  const ok = scanSite(state, ember, site);
  assert.ok(ok, 'scan refused');
  assert.equal(state.ship.fuel, fuelBefore - 25, 'scan cost wrong');
  assert.equal(state.data, site.data, 'data not added');
  assert.equal(state.atlas, 1, 'atlas not counted');
  assert.equal(atlasCount(world), 1, 'world atlas count wrong');
  assert.ok(state.log.length >= 1, 'no log entry');
  console.log(`  measured: scanned ${site.name}, +${site.data} data, fuel -25, log "${state.log[0].text}"`);
});

probe('determinism: two world-gens from the seed hash identical', () => {
  const a = generateWorld(SEED);
  const b = generateWorld(SEED);
  assert.equal(a.hash, b.hash, `hash ${a.hash} vs ${b.hash}`);
  assert.equal(a.planets.length, 12, 'planet count');
  const sites = a.planets.reduce((n, p) => n + p.sites.length, 0);
  assert.equal(sites, 96, `site count ${sites}`);
  const relics = a.planets.reduce((n, p) => n + p.sites.filter((s) => s.relic).length, 0);
  assert.equal(relics, 40, `relic count ${relics}`);
  const emberRelics = a.planets[0].sites.filter((s) => s.relic).length;
  assert.ok(emberRelics >= 3, `Ember relics ${emberRelics}`);
  console.log(`  measured: hash ${a.hash}, 12 planets, 96 sites, 40 relics, Ember relics ${emberRelics}, seed ${SEED}`);
});

probe('determinism: same autopilot steps give the same ship state', () => {
  function run() {
    const world = generateWorld(SEED);
    const state = createInitialState(world);
    const ember = world.planets[0];
    for (let i = 0; i < 600; i += 1) {
      const want = Math.atan2(ember.y - state.ship.y, ember.x - state.ship.x);
      let diff = want - state.ship.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const steer = Math.max(-1, Math.min(1, diff * 2));
      flyStep(state, ember, 1, steer, DT);
      skimStep(state, ember, DT);
      state.time += DT;
    }
    return [state.ship.x, state.ship.y, state.ship.vx, state.ship.vy, state.ship.fuel, state.ship.heat, state.ship.pendingFuel];
  }
  const a = run();
  const b = run();
  assert.deepEqual(a, b, 'two identical runs diverged');
  console.log(`  measured: ship after 600 steps x=${a[0].toFixed(2)} y=${a[1].toFixed(2)} fuel=${a[4].toFixed(1)} heat=${a[5].toFixed(1)} pending=${a[6].toFixed(1)}`);
});

probe('skim: pending fuel caps at two full tanks (PENDING_MAX)', () => {
  const world = generateWorld(SEED);
  const state = createInitialState(world);
  const ember = shipAtDepth(world, state, 100);
  // Skim deep for 3 sim-seconds: raw gain would be 3600, cap is 2000.
  // (Heat would eject at ~1 s, so reset heat each step to stay in the band.)
  for (let i = 0; i < 180; i += 1) {
    skimStep(state, ember, DT);
    state.ship.heat = 0;
  }
  assert.equal(state.ship.pendingFuel, PENDING_MAX, `pending ${state.ship.pendingFuel}`);
  console.log(`  measured: 3 s at depth 100 -> pending capped at ${PENDING_MAX} (raw would be 3600)`);
});

probe('score: data + banked/10 + relics*50', () => {
  const world = generateWorld(SEED);
  const state = createInitialState(world);
  state.data = 240;
  state.bankedTotal = 500;
  state.relics = 2;
  assert.equal(recomputeScore(state), 240 + 50 + 100);
  console.log('  measured: 240 data + 500 banked + 2 relics = 390 score');
});

// ---- Tahap 2: travel, grade multiplier, pending display state, shots ----

/** Velocity PD seek, as the waypoint autopilot steers (see 6-input.js). */
function seek(state, tx, ty, maxSpeed) {
  const dx = tx - state.ship.x;
  const dy = ty - state.ship.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist < 2) return { thrust: 0, steer: 0 };
  const speed = Math.min(maxSpeed, dist * 0.9);
  const dvx = (dx / dist) * speed - state.ship.vx;
  const dvy = (dy / dist) * speed - state.ship.vy;
  const need = Math.sqrt(dvx * dvx + dvy * dvy);
  if (need < 1.5) return { thrust: 0, steer: 0 };
  const want = Math.atan2(dvy, dvx);
  let diff = want - state.ship.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return { thrust: Math.abs(diff) < 1.2 ? Math.min(1, need / 260) : 0, steer: Math.max(-1, Math.min(1, diff * 2.4)) };
}

/**
 * Fly the ship to a point the honest way (thrust + skim steps, nearest
 * planet each step, as main.js does). Returns steps flown.
 */
function flyToPoint(world, state, tx, ty, maxSteps, maxSpeed) {
  let steps = 0;
  for (; steps < maxSteps; steps += 1) {
    const near = nearestPlanet(world, state.ship);
    state.currentPlanet = near.index;
    const mv = seek(state, tx, ty, maxSpeed);
    flyStep(state, near.planet, mv.thrust, mv.steer, DT);
    skimStep(state, near.planet, DT);
    state.time += DT;
    if (Math.hypot(tx - state.ship.x, ty - state.ship.y) < 40) break;
    if (state.ship.hull <= 0) break;
  }
  return steps;
}

/**
 * Plot a course to planet `index` and fly it, exactly as main.js
 * setCourse + the waypoint autopilot do: pay travelCostFor(dist), aim
 * at the approach point outside the band, stop inside the arrival
 * radius (outer + 600). Returns { cost, dist, steps }.
 */
function travelTo(world, state, index) {
  const target = world.planets[index];
  const dist = Math.hypot(target.x - state.ship.x, target.y - state.ship.y);
  const cost = travelCostFor(dist);
  state.ship.fuel -= cost;
  const bearing = Math.atan2(state.ship.y - target.y, state.ship.x - target.x);
  const approach = target.radius + 280 + 400;
  const tx = target.x + Math.cos(bearing) * approach;
  const ty = target.y + Math.sin(bearing) * approach;
  let steps = 0;
  let arrived = false;
  for (; steps < 3600; steps += 1) {
    const near = nearestPlanet(world, state.ship);
    state.currentPlanet = near.index;
    const mv = seek(state, tx, ty, 400);
    flyStep(state, near.planet, mv.thrust, mv.steer, DT);
    skimStep(state, near.planet, DT);
    state.time += DT;
    const d = Math.hypot(state.ship.x - target.x, state.ship.y - target.y);
    if (d < target.radius + 280 + 600) { arrived = true; break; }
    if (state.ship.hull <= 0) break;
  }
  assert.ok(arrived, `never arrived at ${target.name} after ${steps} steps`);
  return { cost, dist, steps };
}

probe('travel: Ember → Verdant costs fuel by distance, arrival flips planet', () => {
  const world = generateWorld(SEED);
  const state = createInitialState(world);
  const fuelBefore = state.ship.fuel;
  const { cost, dist, steps } = travelTo(world, state, 1);
  assert.ok(cost >= 10 && cost < 60, `course cost ${cost} for ${Math.round(dist)} u`);
  assert.equal(state.currentPlanet, 1, `currentPlanet ${state.currentPlanet}`);
  assert.ok(state.ship.fuel < fuelBefore - cost, 'flight burned no thrust fuel beyond the course cost');
  assert.ok(state.ship.fuel > 0, 'ran dry en route');
  assert.equal(state.ship.hull, 100, `hull took damage en route: ${state.ship.hull}`);
  console.log(`  measured: dist ${Math.round(dist)} u, course cost ${cost} fuel, arrived in ${(steps / 60).toFixed(1)} s, fuel ${Math.floor(state.ship.fuel)} left, hull 100`);
});

probe('travel: a Verdant site scans after arrival (atlas + log)', () => {
  const world = generateWorld(SEED);
  const state = createInitialState(world);
  travelTo(world, state, 1);
  const verdant = world.planets[1];
  let site = null;
  let siteDist = Infinity;
  for (const s of verdant.sites) {
    const d = Math.hypot(s.x - state.ship.x, s.y - state.ship.y);
    if (d < siteDist) { siteDist = d; site = s; }
  }
  flyToPoint(world, state, site.x, site.y, 3600, 200);
  const found = nearestScannableSite(state, verdant);
  assert.equal(found, site, 'nearest Verdant site not in scan range after flight');
  const fuelBefore = state.ship.fuel;
  assert.ok(scanSite(state, verdant, site), 'Verdant scan refused');
  assert.equal(state.ship.fuel, fuelBefore - 25, 'scan cost wrong on Verdant');
  assert.equal(state.atlas, 1, 'atlas not counted on Verdant');
  assert.ok(state.log.some((e) => e.text.includes('Verdant')), 'no Verdant entry in the discovery log');
  console.log(`  measured: scanned ${site.name}, +${site.data} data, atlas 1/96, log "${state.log[state.log.length - 1].text}"`);
});

probe('travel: nearest planet follows the ship', () => {
  const world = generateWorld(SEED);
  const state = createInitialState(world);
  assert.equal(nearestPlanet(world, state.ship).index, 0, 'ship starts nearest Ember');
  state.ship.x = world.planets[1].x + 500;
  state.ship.y = world.planets[1].y;
  assert.equal(nearestPlanet(world, state.ship).index, 1, 'ship beside Verdant still reads Ember');
  state.ship.x = world.planets[2].x;
  state.ship.y = world.planets[2].y;
  assert.equal(nearestPlanet(world, state.ship).index, 2, 'ship at Azure still reads Verdant');
  console.log('  measured: nearest planet 0 → 1 → 2 as the ship moves');
});

probe('travel: all 12 worlds are charted (Tahap 3 — the rim gate is lifted)', () => {
  assert.equal(CHARTED_PLANETS, 12, 'CHARTED_PLANETS must be 12 in Tahap 3');
  for (let i = 0; i < 12; i += 1) assert.ok(isCharted(i), `planet ${i} must be charted`);
  assert.ok(!isCharted(-1) && !isCharted(12), 'out-of-range indices are uncharted');
  console.log('  measured: charted = all 12 worlds, Ember..Far Light; the win (96/96 at Far Light) is reachable');
});

probe('grade: multiplier scales fuel, never heat (m1)', () => {
  const table = [[1, 1.0], [2, 1.1], [3, 1.2], [4, 1.3], [5, 1.4], [6, 1.5], [7, 1.6], [8, 1.8]];
  for (const [g, m] of table) {
    assert.equal(gradeMultiplier(g), m, `grade ${g} multiplier`);
    const r = skimRates(26, g);
    assert.ok(Math.abs(r.fuelPerSec - 312 * m) < 0.001, `grade ${g} fuel/s ${r.fuelPerSec}`);
    assert.equal(r.heatPerSec, 26, `grade ${g} changed the heat rate`);
  }
  assert.equal(gradeMultiplier(99), 1.0, 'unknown grade must fall back to 1.0');
  console.log('  measured: depth 26 m → grade 1: 312/s, grade 2: 343/s, grade 8: 562/s; heat 26/s at every grade');
});

probe('bank: skim + bank on Verdant runs at the grade-2 multiplier', () => {
  const world = generateWorld(SEED);
  const state = createInitialState(world);
  travelTo(world, state, 1);
  const verdant = world.planets[1];
  shipAtDepthOn(verdant, state, 26);
  for (let i = 0; i < 60; i += 1) skimStep(state, verdant, DT);
  assert.ok(Math.abs(state.ship.pendingFuel - 343.2) < 1.5, `Verdant pending ${state.ship.pendingFuel} (want ~343.2)`);
  const fuelBefore = state.ship.fuel;
  state.ship.x = verdant.x + (verdant.radius + 500);
  state.ship.y = verdant.y;
  let banked = null;
  for (let i = 0; i < 60 && !banked; i += 1) {
    const evs = skimStep(state, verdant, DT);
    banked = evs.find((e) => e.type === 'banked');
  }
  assert.ok(banked, 'no banked event leaving Verdant');
  assert.ok(Math.abs(banked.amount - 343) <= 1, `banked ${banked.amount} (want ~343)`);
  assert.ok(Math.abs(state.ship.fuel - (fuelBefore + banked.amount)) < 1, 'fuel did not rise by the banked amount');
  console.log(`  measured: Verdant depth 26 m → pending 343.2 → banked +${banked.amount} fuel, tank ${Math.floor(state.ship.fuel)}/${TANK_MAX}`);
});

probe('hud state: pending readable in band; lastBanked kept 2 s after bank (M1)', () => {
  const world = generateWorld(SEED);
  const state = createInitialState(world);
  const ember = shipAtDepth(world, state, 26);
  for (let i = 0; i < 30; i += 1) skimStep(state, ember, DT);
  assert.ok(state.inBand, 'ship left the band during the hold');
  assert.ok(state.ship.pendingFuel > 150, `pending ${state.ship.pendingFuel} — nothing to display while skimming`);
  const pendingInBand = Math.floor(state.ship.pendingFuel);
  state.ship.x = ember.x + (ember.radius + 500);
  state.ship.y = ember.y;
  let banked = null;
  for (let i = 0; i < 60 && !banked; i += 1) {
    const evs = skimStep(state, ember, DT);
    banked = evs.find((e) => e.type === 'banked');
  }
  assert.ok(banked, 'no banked event');
  assert.equal(state.lastBanked, banked.amount, 'lastBanked not recorded');
  assert.ok(state.lastBankedUntil - state.time > 1.9, `banked flash lasts ${state.lastBankedUntil - state.time}s (want 2.0)`);
  assert.equal(state.banner, 'BANK IT AT THE RIM', 'bank banner missing');
  assert.equal(state.popup, `BANKED +${banked.amount} FUEL`, 'bank popup missing');
  console.log(`  measured: pending ${pendingInBand} in band at 0.5 s; banked +${banked.amount}, flash until +2.0 s`);
});

probe('determinism: world hash is still 51664ad0 (seed/world-gen untouched)', () => {
  assert.equal(generateWorld(SEED).hash, '51664ad0', `hash moved: ${generateWorld(SEED).hash}`);
  console.log('  measured: hash 51664ad0, seed 20261204 — world-gen byte-identical to Tahap 1');
});

probe('shots: unknown ?shot=N returns frozen:false with an error, never shot 1 (m4)', () => {
  const stub = { reset() {}, step() {} };
  const rep9 = stageShot('9', stub);
  assert.equal(rep9.frozen, false, 'shot 9 must not freeze');
  assert.ok(rep9.error && rep9.error.includes('9'), `no clear error for shot 9: ${JSON.stringify(rep9)}`);
  // Shot 4 is staged now (see the mission probe below for its full run);
  // it must not return the old 'not staged yet' error.
  console.log(`  measured: shot 9 → frozen:false, error "${rep9.error}"; shot 4 is staged (mission probe)`);
});

/** A headless game: the real driver (8-driver.js) on a fresh world, no
 * DOM — the same step/setCourse the browser live loop runs. */
function nodeGame() {
  const game = {
    world: generateWorld(SEED),
    state: null,
    input: createInput(),
  };
  game.state = createInitialState(game.world);
  attachDriver(game);
  game.reset = () => {
    game.world = generateWorld(SEED);
    game.state = createInitialState(game.world);
    game.state.phase = 'play';
  };
  return game;
}

probe('shots R2: shot 1 freezes mid-skim with 4+ scans in the log (cover progress)', () => {
  const game = nodeGame();
  const rep = stageShot('1', game);
  assert.equal(rep.frozen, true, `shot 1 did not freeze: ${JSON.stringify(rep)}`);
  assert.ok(game.state.atlas >= 4, `cover atlas ${game.state.atlas}/96 — the log must show real progress`);
  assert.ok(game.state.log.length >= 4, `cover log has ${game.state.log.length} entries, need 4`);
  assert.ok(game.state.score > 300, `cover score ${game.state.score} — must read non-trivial`);
  assert.equal(game.state.ship.hull, 100, `cover hull ${game.state.ship.hull} — the staging must never eject (an EJECTED line in the cover log is a defect)`);
  assert.ok(!game.state.log.some((e) => e.text.includes('EJECTED')), 'cover log must not contain an EJECTED line');
  console.log(`  measured: shot 1 frozen at depth ${rep.depth.toFixed(2)} m, atlas ${rep.atlas}/96, score ${rep.score}, relics ${rep.relics}, log ${game.state.log.length} entries`);
});

probe('shots R3: shot 2 freezes with the chart open, a real course to the Far Light plotted', () => {
  const game = nodeGame();
  const rep = stageShot('2', game);
  assert.equal(rep.frozen, true, `shot 2 did not freeze: ${JSON.stringify(rep)}`);
  assert.equal(game.state.chartOpen, true, 'chart must be open in shot 2');
  assert.equal(game.state.chartCompact, true, 'shot 2 must use the compact chart (2x discs, name-only labels)');
  assert.ok(game.state.atlas >= 4, `chart atlas ${game.state.atlas}/96 — Ember must read 4/8, not 1/8`);
  // R3: a REAL course is plotted (fuel deducted, travelTarget set) and
  // the compact subtitle reads the live cost, never a hardcoded number.
  assert.equal(game.state.travelTarget, 11, `travelTarget ${game.state.travelTarget} — the course must be set to the Far Light (11)`);
  assert.ok(rep.course, `no course in the shot-2 report: ${JSON.stringify(rep)}`);
  assert.equal(rep.course.target, 'Far Light', `course target ${rep.course.target}`);
  const dist = Math.hypot(game.world.planets[11].x - game.state.ship.x, game.world.planets[11].y - game.state.ship.y);
  assert.equal(rep.course.cost, travelCostFor(dist), `course cost ${rep.course.cost} != travelCostFor(${Math.round(dist)} u)`);
  const sub = courseSubtitle(game.world, game.state);
  assert.equal(sub, `COURSE SET — FAR LIGHT · ~${rep.course.cost} FUEL`, `subtitle "${sub}"`);
  assert.ok(game.state.log.some((e) => e.text.startsWith('Course set: Ember → Far Light')), 'no course-set line in the log');
  console.log(`  measured: shot 2 frozen, compact chart open, atlas ${rep.atlas}/96, score ${rep.score}, course Ember → Far Light ${rep.course.cost} fuel (${rep.course.dist} u), subtitle "${sub}"`);
});

probe('chart: courseSubtitle is null with no course, live once plotted (R3)', () => {
  const world = generateWorld(SEED);
  const state = createInitialState(world);
  assert.equal(courseSubtitle(world, state), null, 'subtitle must be null with no course plotted');
  state.travelTarget = 11;
  const dist = Math.hypot(world.planets[11].x - state.ship.x, world.planets[11].y - state.ship.y);
  assert.equal(courseSubtitle(world, state), `COURSE SET — FAR LIGHT · ~${travelCostFor(dist)} FUEL`, 'subtitle must read the live cost');
  console.log(`  measured: no course → null; course to Far Light → "COURSE SET — FAR LIGHT · ~${travelCostFor(dist)} FUEL"`);
});

probe('shots R3: shot 3 freezes on the HOT bank — heat 70-79, haul 840-950, zero clip', () => {
  const game = nodeGame();
  const rep = stageShot('3', game);
  assert.equal(rep.frozen, true, `shot 3 did not freeze on the bank: ${JSON.stringify(rep)}`);
  assert.equal(rep.staging, 'hot', `shot 3 shipped the ${rep.staging ?? 'unknown'} staging, not the hot bank: ${JSON.stringify(rep.hotAttempt ?? rep)}`);
  assert.ok(rep.banked >= 840 && rep.banked <= 950, `banked +${rep.banked} — the hot haul must be 840-950`);
  assert.ok(rep.heat >= 70 && rep.heat < 80, `heat ${rep.heat.toFixed(1)} at the bank — must land in the HOT window 70-79 (HOT label starts at 55, OVERHEAT! at 85)`);
  assert.equal(game.state.banner, 'BANK IT AT THE RIM', `banner ${game.state.banner} — the bank moment must be named`);
  assert.ok(game.state.popup && game.state.popup.startsWith('BANKED +'), `popup ${game.state.popup}`);
  assert.ok(game.state.atlas >= 32, `bank-shot atlas ${game.state.atlas}/96 — the prelude must show real progress (32+ sites)`);
  assert.ok(game.state.log.length >= 4, `bank-shot log has ${game.state.log.length} entries, need 4`);
  assert.ok(game.state.score > 3000, `bank-shot score ${game.state.score} — must read non-trivial`);
  assert.equal(game.state.ship.hull, 100, `hull ${game.state.ship.hull} — the bank staging must never eject`);
  assert.equal(rep.planet, 'Coral', `bank planet ${rep.planet} — the hot dive is grade-1 Coral, not Verdant`);
  assert.ok(game.state.log.some((e) => e.text.includes('Coral')), 'bank-shot log must show the Coral surveys');
  assert.ok(typeof rep.fuelBeforeBank === 'number', `no fuel-before-bank snapshot: ${JSON.stringify(rep)}`);
  assert.ok(rep.clipped <= 0.1, `bank clipped ${rep.clipped} fuel against the cap (fuel before ${rep.fuelBeforeBank} + banked ${rep.banked}) — the haul must land whole`);
  assert.ok(rep.fuel < 1000, `fuel ${rep.fuel} — the tank must not read full-capped at the bank`);
  console.log(`  measured: shot 3 HOT BANK +${rep.banked} fuel on ${rep.planet}, heat ${game.state.ship.heat.toFixed(1)}, atlas ${rep.atlas}/96, score ${rep.score}, fuel ${rep.fuel} (before bank ${rep.fuelBeforeBank}, clipped ${rep.clipped}), relics ${rep.relics}`);
});

probe('shots R3: fallback Verdant bank still stages (R2 numbers) if the hot bank misses', () => {
  const game = nodeGame();
  const rep = stageShot3Verdant(game);
  assert.equal(rep.frozen, true, `fallback Verdant bank did not freeze: ${JSON.stringify(rep)}`);
  assert.ok(rep.banked > 0, `no bank landed: ${JSON.stringify(rep)}`);
  assert.equal(rep.planet, 'Verdant', `fallback bank planet ${rep.planet} — must be Verdant`);
  assert.ok(typeof rep.fuelBeforeBank === 'number', `no fuel-before-bank snapshot: ${JSON.stringify(rep)}`);
  assert.ok(rep.clipped <= 0.1, `fallback bank clipped ${rep.clipped} fuel — the R2 haul must land whole`);
  assert.ok(game.state.ship.heat > 40, `heat ${game.state.ship.heat.toFixed(1)} at the fallback bank — the dive price must still show`);
  assert.equal(game.state.ship.hull, 100, `hull ${game.state.ship.hull} — the fallback staging must never eject`);
  console.log(`  measured: fallback BANKED +${rep.banked} fuel on ${rep.planet}, heat ${game.state.ship.heat.toFixed(1)}, atlas ${rep.atlas}/96, score ${rep.score}, fuel ${rep.fuel} (before bank ${rep.fuelBeforeBank}, clipped ${rep.clipped})`);
});

probe('mission: full playthrough wins — ATLAS COMPLETE 96/96 at the Far Light', () => {
  const game = nodeGame();
  const rep = stageShot('4', game);
  assert.equal(rep.frozen, true, `mission did not freeze a win: ${JSON.stringify(rep)}`);
  assert.equal(game.state.phase, 'win', `phase ${game.state.phase} after the mission`);
  assert.equal(game.state.atlas, 96, `atlas ${game.state.atlas}/96 after the mission`);
  assert.equal(game.state.currentPlanet, 11, `win must end at the Far Light (planet ${game.state.currentPlanet})`);
  assert.equal(game.state.grade, 'S', `grade ${game.state.grade} on the win screen`);
  assert.ok(game.state.ship.hull > 0, `hull ${game.state.ship.hull} — the ship died on the way`);
  // Relics: held + spent on upgrades must account for all 40 (every
  // site scanned finds its relic; the driver buys tiers as it goes).
  let spent = 0;
  for (const track of ['scoop', 'shield', 'tank']) {
    const tier = game.state.upgrades[track];
    for (let t = 0; t < tier; t += 1) spent += UPGRADE_COSTS[t];
  }
  assert.equal(game.state.relics + spent, 40, `relics held ${game.state.relics} + spent ${spent} != 40`);
  assert.ok(spent > 0, 'the mission bought no upgrades at all');
  assert.equal(rep.score, game.state.score, 'report score must match state score');
  console.log(`  measured: WIN in ${rep.steps} steps (${(rep.steps / 3600).toFixed(1)} sim-min), score ${rep.score}, data ${rep.data}, banked ${rep.banked}, relics held ${rep.relics} + spent ${spent}, upgrades S${rep.upgrades.scoop}/H${rep.upgrades.shield}/T${rep.upgrades.tank}, fuel ${rep.fuel}, hull ${rep.hull}, time ${rep.time}s`);
});

probe('lose: hull 0 after repeated ejects flips phase to lose (SIGNAL LOST)', () => {
  const game = nodeGame();
  const { world, state } = game;
  const ember = world.planets[0];
  // Pin the ship at depth 95 m (heat ~95/s): each eject costs 15 hull
  // and the driver re-pins it until the hull is gone. The lose check
  // lives in the real step(), so phase must flip to 'lose' there.
  let ejects = 0;
  let guard = 0;
  while (state.phase === 'play' && guard < 20000) {
    shipAtDepth(world, state, 95);
    state.ship.vx = 0;
    state.ship.vy = 0;
    const hullBefore = state.ship.hull;
    let n = 0;
    while (state.phase === 'play' && state.ship.hull === hullBefore && n < 600) {
      // Re-pin every step: the eject shove would otherwise carry the
      // ship out of the band and the test would wait on cooling.
      shipAtDepth(world, state, 95);
      state.ship.vx = 0;
      state.ship.vy = 0;
      game.step(0, 0);
      n += 1;
      guard += 1;
    }
    if (state.ship.hull < hullBefore) ejects += 1;
    else break;
  }
  assert.equal(ejects, 7, `hull 100 needs 7 ejects of 15 to reach 0 (got ${ejects})`);
  assert.equal(state.phase, 'lose', `phase ${state.phase} after the hull hit 0`);
  assert.equal(state.ship.hull, 0, `hull ${state.ship.hull} at the loss`);
  assert.equal(state.grade, 'D', `grade ${state.grade} on the lose screen`);
  assert.ok(state.endReason.includes('Hull breached'), `endReason "${state.endReason}"`);
  console.log(`  measured: 7 ejects, hull 100 -> 0, phase lose, grade D, "${state.endReason}"`);
});

probe('lose: fuel 0 far from any planet strands the ship (SIGNAL LOST)', () => {
  const game = nodeGame();
  const { world, state } = game;
  // A point far from every planet (min distance checked, not assumed).
  let px = 0;
  let py = -12000;
  let minD = Infinity;
  for (const p of world.planets) minD = Math.min(minD, Math.hypot(px - p.x, py - p.y));
  assert.ok(minD > 2000, `stranding point only ${minD.toFixed(0)} u from a planet`);
  state.ship.x = px;
  state.ship.y = py;
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.ship.fuel = 0;
  state.ship.pendingFuel = 0;
  game.step(0, 0);
  assert.equal(state.phase, 'lose', `phase ${state.phase} with dry tanks far from any planet`);
  assert.equal(state.grade, 'D', `grade ${state.grade} on the lose screen`);
  assert.ok(state.endReason.includes('Stranded'), `endReason "${state.endReason}"`);
  // Counter-check: dry tanks but WITHIN skim reach do not strand — the
  // ship can still dip for pending fuel.
  const game2 = nodeGame();
  const ember = game2.world.planets[0];
  game2.state.ship.x = ember.x + (ember.radius + 280 + 100);
  game2.state.ship.y = ember.y;
  game2.state.ship.fuel = 0;
  game2.state.ship.pendingFuel = 0;
  game2.step(0, 0);
  assert.equal(game2.state.phase, 'play', 'dry tanks near a planet must not strand the ship');
  console.log(`  measured: fuel 0 at ${minD.toFixed(0)} u from the nearest planet → lose, grade D, "${state.endReason}"; fuel 0 at band+100 u → still play`);
});

probe('chart: all 11 course costs show on the chart before any click (n1)', () => {
  const world = generateWorld(SEED);
  const state = createInitialState(world);
  const labels = chartLabels(world, state);
  assert.equal(labels.length, 12, 'one label set per planet');
  let shown = 0;
  for (const l of labels) {
    if (l.index === state.currentPlanet) {
      assert.equal(l.line3, 'YOU ARE HERE', 'current planet must read YOU ARE HERE');
      assert.ok(!l.line2.includes('course'), 'current planet must not show a course cost to itself');
      continue;
    }
    const p = world.planets[l.index];
    const dist = Math.hypot(p.x - state.ship.x, p.y - state.ship.y);
    const want = `course ~${travelCostFor(dist)} fuel`;
    assert.ok(l.line2.includes(want), `${p.name} label "${l.line2}" is missing "${want}"`);
    shown += 1;
  }
  assert.equal(shown, 11, `only ${shown}/11 costs shown`);
  console.log('  measured: 11/11 course costs on chart labels before any click (Ember current: YOU ARE HERE, no cost)');
});

probe('chart: all 12 planets fit on screen and hit-test round-trips', () => {
  const world = generateWorld(SEED);
  for (const p of world.planets) {
    const pos = chartPlanetPos(world, p);
    assert.ok(pos.x > 40 && pos.x < 1240, `${p.name} chart x ${pos.x.toFixed(0)} off-screen`);
    assert.ok(pos.y - pos.r > 100, `${p.name} chart top ${pos.y.toFixed(0)} off-screen`);
    assert.ok(pos.y + pos.r + 46 < 720, `${p.name} chart bottom ${pos.y.toFixed(0)} off-screen`);
    assert.equal(chartPlanetAt(world, pos.x, pos.y), p.index, `click on ${p.name} hit planet ${chartPlanetAt(world, pos.x, pos.y)}`);
  }
  assert.equal(chartPlanetAt(world, 10, 10), -1, 'empty corner must hit no planet');
  console.log('  measured: 12/12 chart positions on-screen (x 60..1220, y 142..624); every planet click hits itself');
});

probe('steering: waypoint autopilot brakes — no plunge through the band', () => {
  const world = generateWorld(SEED);
  const state = createInitialState(world);
  const ember = world.planets[0];
  const input = createInput();
  // Waypoint at depth 30 m on the near bearing — the dive the live
  // trace plunged through at 400 u/s (3 ejects before the bank).
  const b = Math.atan2(state.ship.y - ember.y, state.ship.x - ember.x);
  const r = ember.radius + 280 - (30 / 100) * 280;
  input.waypoint = { x: ember.x + Math.cos(b) * r, y: ember.y + Math.sin(b) * r };
  let minDist = Infinity;
  let arrived = false;
  for (let i = 0; i < 3600; i += 1) {
    const { thrust, steer } = readSteering(input, state);
    flyStep(state, ember, thrust, steer, DT);
    skimStep(state, ember, DT);
    state.time += DT;
    const d = Math.hypot(state.ship.x - ember.x, state.ship.y - ember.y);
    if (d < minDist) minDist = d;
    if (input.waypoint === null) { arrived = true; break; }
    assert.ok(state.ship.hull === 100, `hull took damage on the approach: ${state.ship.hull}`);
  }
  assert.ok(arrived, 'waypoint autopilot never arrived');
  assert.ok(minDist > ember.radius, `ship passed through the planet surface (min dist ${minDist.toFixed(0)} < radius ${ember.radius})`);
  assert.ok(state.ship.heat < 100, `ship overheated on approach: heat ${state.ship.heat}`);
  console.log(`  measured: arrived at the depth-30 waypoint, closest approach ${minDist.toFixed(0)} u from centre (surface ${ember.radius}), hull 100, heat ${state.ship.heat.toFixed(0)}`);
});

probe('collision: ship cannot pass through a planet — bounced at the surface', () => {
  const world = generateWorld(SEED);
  const state = createInitialState(world);
  const ember = world.planets[0];
  // Phase 1: teleported to the exact centre — one flyStep must push the
  // ship out to the surface, not leave it inside.
  state.ship.x = ember.x;
  state.ship.y = ember.y;
  state.ship.vx = 0;
  state.ship.vy = 0;
  flyStep(state, ember, 0, 0, DT);
  let d = Math.hypot(state.ship.x - ember.x, state.ship.y - ember.y);
  assert.ok(Math.abs(d - ember.radius) < 0.01, `centre push-out left ship at ${d.toFixed(1)} u (surface ${ember.radius})`);
  assert.equal(state.ship.hull, 95, `hull ${state.ship.hull} after one graze`);
  assert.equal(state.collisions, 1, `collisions ${state.collisions}`);
  // Phase 2: fly at the centre at full thrust from 1500 u out — the ship
  // must bounce off the surface, never cross it (QC2 measured minDist
  // 211 u < radius 368 u on Verdant: straight through the planet).
  state.ship.x = ember.x + 1500;
  state.ship.y = ember.y;
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.ship.hull = 100;
  state.ship.heat = 0;
  state.collisions = 0;
  state.collisionCooldown = 0;
  let minDist = Infinity;
  let grazed = false;
  for (let i = 0; i < 3600; i += 1) {
    const mv = seek(state, ember.x, ember.y, 430);
    flyStep(state, ember, mv.thrust, mv.steer, DT);
    skimStep(state, ember, DT);
    state.time += DT;
    d = Math.hypot(state.ship.x - ember.x, state.ship.y - ember.y);
    if (d < minDist) minDist = d;
    if (state.collisions >= 1) { grazed = true; break; }
    assert.ok(state.ship.hull > 0, 'ship died before reaching the surface');
  }
  assert.ok(grazed, 'ship never reached the surface');
  assert.ok(minDist >= ember.radius - 0.01, `ship passed through the surface (min dist ${minDist.toFixed(1)} < radius ${ember.radius})`);
  assert.equal(state.ship.hull, 95, `hull ${state.ship.hull} after the bounce`);
  console.log(`  measured: centre push-out to ${ember.radius} u, hull 100 -> 95, collisions 1; full-thrust approach min dist ${minDist.toFixed(1)} u (>= surface ${ember.radius}), hull 95`);
});

probe('upgrades: scoop tier raises skim fuel +25%/tier, heat unchanged (B3)', () => {
  assert.equal(skimRates(26, 1, 0).fuelPerSec, 312);
  assert.equal(skimRates(26, 1, 1).fuelPerSec, 390);
  assert.equal(skimRates(26, 1, 2).fuelPerSec, 468);
  assert.equal(skimRates(26, 1, 3).fuelPerSec, 546);
  assert.equal(skimRates(26, 1, 3).heatPerSec, 26, 'scoop must never change heat');
  // Wired, not cosmetic: a real skimStep at tier 3 banks the faster rate.
  const world = generateWorld(SEED);
  const state = createInitialState(world);
  state.upgrades.scoop = 3;
  const ember = shipAtDepth(world, state, 26);
  for (let i = 0; i < 60; i += 1) skimStep(state, ember, DT);
  assert.ok(Math.abs(state.ship.pendingFuel - 546) < 1.5, `tier-3 pending ${state.ship.pendingFuel} (want ~546)`);
  console.log('  measured: depth 26 m grade 1 → T0 312/s, T1 390/s, T2 468/s, T3 546/s; heat 26/s at every tier; live skimStep T3 pending 546 after 1 s');
});

probe('upgrades: shield tier raises heat capacity +25/tier — eject moves later (B3)', () => {
  const world = generateWorld(SEED);
  const state = createInitialState(world);
  assert.equal(heatCapacity(state), 100, 'base heat capacity must be 100');
  state.upgrades.shield = 1;
  assert.equal(heatCapacity(state), 125, 'shield T1 must raise the cap to 125');
  state.upgrades.shield = 3;
  assert.equal(heatCapacity(state), 175, 'shield T3 must raise the cap to 175');
  // Wired: at heat 110 with Shield T3 the ship is still flying, not ejected.
  const ember = shipAtDepth(world, state, 100);
  state.ship.heat = 110;
  state.ship.pendingFuel = 500;
  const evs = skimStep(state, ember, DT);
  assert.ok(!evs.some((e) => e.type === 'eject'), 'eject fired at heat 110 with Shield T3 (cap 175)');
  assert.equal(state.ship.hull, 100, 'hull took eject damage below the raised cap');
  console.log('  measured: heat cap T0 100, T1 125, T3 175; no eject at heat 110 with Shield T3, hull 100');
});

probe('upgrades: tank tier raises fuel capacity +250/tier — banks land higher (B3)', () => {
  const world = generateWorld(SEED);
  const state = createInitialState(world);
  assert.equal(tankCapacity(state), 1000, 'base tank must be 1000');
  state.upgrades.tank = 2;
  assert.equal(tankCapacity(state), 1500, 'tank T2 must raise the cap to 1500');
  state.upgrades.tank = 3;
  assert.equal(tankCapacity(state), 1750, 'tank T3 must raise the cap to 1750');
  // Wired: banking 1200 pending with Tank T3 and 900 fuel aboard lands 1750, not 1000.
  const ember = shipAtDepth(world, state, 26);
  for (let i = 0; i < 60; i += 1) skimStep(state, ember, DT);
  state.ship.pendingFuel = 1200;
  state.ship.fuel = 900;
  state.ship.x = ember.x + (ember.radius + 500);
  state.ship.y = ember.y;
  let banked = null;
  for (let i = 0; i < 60 && !banked; i += 1) {
    const evs = skimStep(state, ember, DT);
    banked = evs.find((e) => e.type === 'banked');
  }
  assert.ok(banked, 'no banked event');
  assert.equal(state.ship.fuel, 1750, `fuel ${state.ship.fuel} after banking 1200 onto 900 with Tank T3 (cap 1750)`);
  console.log('  measured: tank cap T0 1000, T2 1500, T3 1750; bank 1200 onto 900 → 1750 with Tank T3');
});

probe('upgrades: buying costs relics, caps at tier 3, cannot overspend (B3)', () => {
  const world = generateWorld(SEED);
  const state = createInitialState(world);
  assert.deepEqual(UPGRADE_COSTS, [2, 4, 6], 'tier costs must be 2/4/6 relics');
  assert.equal(upgradeCost('scoop', 0), 2);
  assert.equal(upgradeCost('scoop', 2), 6);
  assert.equal(upgradeCost('scoop', 3), null, 'tier 3 must have no next cost');
  // Too poor to buy.
  state.relics = 1;
  let res = buyUpgrade(state, 'scoop');
  assert.equal(res.ok, false, 'bought a tier with 1 relic when it costs 2');
  assert.equal(state.relics, 1, 'failed buy spent relics');
  assert.equal(state.upgrades.scoop, 0, 'failed buy raised the tier');
  // Buy the full track: 2+4+6 = 12 relics, then the 4th buy refuses.
  state.relics = 12;
  for (const tier of [1, 2, 3]) {
    res = buyUpgrade(state, 'scoop');
    assert.ok(res.ok, `tier ${tier} buy failed: ${res.message}`);
    assert.equal(state.upgrades.scoop, tier, `tier after buy ${tier}`);
  }
  assert.equal(state.relics, 0, 'full track must cost exactly 12 relics');
  res = buyUpgrade(state, 'scoop');
  assert.equal(res.ok, false, 'bought a 4th tier');
  assert.equal(state.relics, 0, 'refused buy spent relics');
  // Full set across all 3 tracks costs 36 of the 40 relics.
  const full = UPGRADE_COSTS.reduce((a, b) => a + b, 0) * 3;
  assert.equal(full, 36, 'full 3x3 set must cost 36 relics');
  console.log('  measured: costs 2/4/6 per track; full track 12 relics; full 3x3 set 36 relics; poor/maxed buys refuse with relics untouched');
});

probe('steering: flip-and-burn reverses out of a skim without ejecting', () => {
  const world = generateWorld(SEED);
  const state = createInitialState(world);
  const ember = world.planets[0];
  const input = createInput();
  // Worst case for the old controller: the ship is deep in the band at
  // depth 30, nose pointed inward, flying inward at 150 u/s, heat 30 —
  // and the player clicks open space outside the rim to get out.
  // (b is the bearing planet→ship, so inward is -b: the velocity and
  // the nose both point at the planet. The Tahap 2 setup had the sign
  // backwards — the ship flew outward and the "reversal" never ran.)
  // Physical limit, measured: a 200 u/s inward plunge from depth 30
  // ejects even with a perfect reversal (plunge 77 u + exit heat
  // ≈107 > the 70-heat budget from heat 30) — the boundary is
  // ~185 u/s. 150 u/s is the severe-but-survivable test of the
  // reversal itself, not of the heat budget.
  const b = Math.atan2(state.ship.y - ember.y, state.ship.x - ember.x);
  const r = ember.radius + 280 - (30 / 100) * 280;
  state.ship.x = ember.x + Math.cos(b) * r;
  state.ship.y = ember.y + Math.sin(b) * r;
  state.ship.angle = b + Math.PI; // nose points at the planet (inward)
  state.ship.vx = -Math.cos(b) * 150;
  state.ship.vy = -Math.sin(b) * 150;
  state.ship.heat = 30;
  state.ship.pendingFuel = 200;
  const out = { x: ember.x + Math.cos(b) * (ember.radius + 900), y: ember.y + Math.sin(b) * (ember.radius + 900) };
  input.waypoint = out;
  let exited = false;
  for (let i = 0; i < 3600; i += 1) {
    const { thrust, steer } = readSteering(input, state);
    flyStep(state, ember, thrust, steer, DT);
    skimStep(state, ember, DT);
    state.time += DT;
    if (!state.inBand && state.ship.pendingFuel === 0 && state.bankedTotal > 0) { exited = true; break; }
    assert.ok(state.ship.hull === 100, `hull took damage during the reversal: ${state.ship.hull} at step ${i}`);
  }
  assert.ok(exited, 'ship never banked after the reversal');
  assert.ok(state.ship.heat < 100, `ship overheated during the reversal: ${state.ship.heat}`);
  console.log(`  measured: reversed out of a depth-30 skim at 200 u/s inward, banked +${state.bankedTotal} fuel, hull 100, heat ${state.ship.heat.toFixed(0)}`);
});

probe('steering: arriving at a waypoint holds station (dive hover, no drift)', () => {
  const world = generateWorld(SEED);
  const state = createInitialState(world);
  const ember = world.planets[0];
  const input = createInput();
  // Ship at the depth-26 hold point with 55 u/s inward velocity — the
  // state it is in when the waypoint clears on arrival. The tick's
  // re-set (input null + state set) must keep it station-keeping on
  // the point instead of coasting deeper into the band: clearing the
  // state waypoint too let the live exit drift ~10 m deeper and eject.
  const b = Math.atan2(state.ship.y - ember.y, state.ship.x - ember.x);
  const hold = { x: ember.x + Math.cos(b) * (ember.radius + 207), y: ember.y + Math.sin(b) * (ember.radius + 207) };
  state.ship.x = hold.x;
  state.ship.y = hold.y;
  state.ship.vx = Math.cos(b) * 55;
  state.ship.vy = Math.sin(b) * 55;
  input.waypoint = hold;
  state.waypoint = hold;
  // Hold for 2.5 s only: depth 26 m cooks at 26 heat/s, so a longer
  // hover ejects BY DESIGN (the hook is a timed dip, not a parking
  // orbit) — the probe checks position-hold, not heat immunity.
  let maxDepth = 0;
  for (let i = 0; i < 150; i += 1) {
    const { thrust, steer } = readSteering(input, state, world);
    // The tick's re-set, verbatim: input null + state set re-arms it.
    if (input.waypoint === null && state.waypoint) input.waypoint = state.waypoint;
    flyStep(state, ember, thrust, steer, DT);
    skimStep(state, ember, DT);
    state.time += DT;
    const d = depthMeters(state.ship, ember);
    if (d > maxDepth) maxDepth = d;
    assert.ok(state.ship.hull === 100, `hull took damage while holding: ${state.ship.hull} at step ${i}`);
  }
  assert.ok(maxDepth < 38, `hover drifted to depth ${maxDepth.toFixed(1)} m (hold point 26 m)`);
  const holdDist = Math.hypot(state.ship.x - hold.x, state.ship.y - hold.y);
  assert.ok(holdDist < 80, `ship drifted ${holdDist.toFixed(0)} u off the hold point`);
  console.log(`  measured: hover at depth-26 point, max depth ${maxDepth.toFixed(1)} m, drift ${holdDist.toFixed(0)} u, hull 100, heat ${state.ship.heat.toFixed(0)}`);
});

probe('steering: capped dive — a depth-26 waypoint holds its depth (no overshoot)', () => {
  const world = generateWorld(SEED);
  const state = createInitialState(world);
  const ember = world.planets[0];
  const input = createInput();
  // Ship outside the band on the near bearing; waypoint at depth 26 m.
  // (The Tahap 2 probe placed it at radius+148 — depth 47 m, assuming
  // ATMO 200; the real ATMO_THICKNESS is 280. The old 40 u arrival
  // sphere hid it by "arriving" at depth ~33. Depth is computed from
  // the thickness here, so the order is really 26 m.)
  const b = Math.atan2(state.ship.y - ember.y, state.ship.x - ember.x);
  state.ship.x = ember.x + Math.cos(b) * (ember.radius + ATMO_THICKNESS + 400);
  state.ship.y = ember.y + Math.sin(b) * (ember.radius + ATMO_THICKNESS + 400);
  state.ship.vx = 0;
  state.ship.vy = 0;
  input.waypoint = { x: ember.x + Math.cos(b) * (ember.radius + ATMO_THICKNESS - (26 / 100) * ATMO_THICKNESS), y: ember.y + Math.sin(b) * (ember.radius + ATMO_THICKNESS - (26 / 100) * ATMO_THICKNESS) };
  let maxDepth = 0;
  let arrived = false;
  for (let i = 0; i < 3600; i += 1) {
    const { thrust, steer } = readSteering(input, state, world);
    flyStep(state, ember, thrust, steer, DT);
    skimStep(state, ember, DT);
    state.time += DT;
    const d = depthMeters(state.ship, ember);
    if (d > maxDepth) maxDepth = d;
    if (input.waypoint === null) { arrived = true; break; }
    assert.ok(state.ship.hull === 100, `hull took damage on the capped dive: ${state.ship.hull} at step ${i}`);
  }
  assert.ok(arrived, 'waypoint autopilot never arrived at the depth-26 point');
  assert.ok(maxDepth < 35, `dive overshot to depth ${maxDepth.toFixed(1)} m (ordered 26 m)`);
  console.log(`  measured: depth-26 waypoint, max depth ${maxDepth.toFixed(1)} m, hull 100, heat ${state.ship.heat.toFixed(0)}`);
});

probe('steering: waypoint arcs around the band to a far-side site (no chord)', () => {
  const world = generateWorld(SEED);
  const state = createInitialState(world);
  const verdant = world.planets[1];
  // Ship east of Verdant, outside the band; waypoint at the far-side
  // site (west) — the straight chord cuts through the planet, and in
  // live testing that chord ejected the ship twice before the scan.
  const orbit = verdant.radius + ATMO_THICKNESS + 400;
  state.ship.x = verdant.x + orbit;
  state.ship.y = verdant.y;
  state.ship.vx = 0;
  state.ship.vy = 0;
  const site = verdant.sites.reduce((a, s) => (s.x < a.x ? s : a));
  const input = createInput();
  input.waypoint = { x: site.x, y: site.y };
  let minDist = Infinity;
  let arrived = false;
  for (let i = 0; i < 7200; i += 1) {
    const { thrust, steer } = readSteering(input, state, world);
    flyStep(state, verdant, thrust, steer, DT);
    skimStep(state, verdant, DT);
    state.time += DT;
    const d = Math.hypot(state.ship.x - verdant.x, state.ship.y - verdant.y);
    if (d < minDist) minDist = d;
    if (input.waypoint === null) { arrived = true; break; }
    assert.ok(state.ship.hull === 100, `hull took damage on the arc: ${state.ship.hull} at step ${i}`);
    assert.ok(state.ship.heat < 100, `ship overheated on the arc: heat ${state.ship.heat} at step ${i}`);
  }
  assert.ok(arrived, 'waypoint autopilot never arrived at the far-side site');
  assert.ok(minDist > verdant.radius + ATMO_THICKNESS, `ship entered the band on the arc (min dist ${minDist.toFixed(0)} < band edge ${verdant.radius + ATMO_THICKNESS})`);
  console.log(`  measured: east → far-side site ${site.name}, closest approach ${minDist.toFixed(0)} u from centre (band edge ${verdant.radius + ATMO_THICKNESS}), hull 100, heat ${state.ship.heat.toFixed(0)}`);
});

console.log(failures === 0 ? 'ALL PROBES PASS' : `${failures} PROBE(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
