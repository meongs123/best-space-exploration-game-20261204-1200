// probes/probe.mjs — headless Node probes for the RIMLIGHT hook.
//
// Run: node22 probes/probe.mjs  (from the repo root)
// Pure-logic modules only (1-world, 2-skim, 3-scan): no DOM, no canvas.
// Each probe prints PASS/FAIL with the measured numbers; the run exits 1
// if any probe fails. Numbers are copied into PROGRESS.md.

import assert from 'node:assert/strict';
import { generateWorld, createInitialState, SEED } from '../game/src/1-world.js';
import {
  depthMeters, skimRates, skimStep, flyStep, recomputeScore,
  SKIM_FUEL_PER_M, SKIM_HEAT_PER_M, TANK_MAX, PENDING_MAX,
} from '../game/src/2-skim.js';
import { nearestScannableSite, scanSite, atlasCount } from '../game/src/3-scan.js';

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

/** Put the ship at an exact depth (metres) on Ember's near side. */
function shipAtDepth(world, state, depth) {
  const ember = world.planets[0];
  const outer = ember.radius + 280;
  const r = outer - (depth / 100) * 280;
  const bearing = Math.atan2(state.ship.y - ember.y, state.ship.x - ember.x);
  state.ship.x = ember.x + Math.cos(bearing) * r;
  state.ship.y = ember.y + Math.sin(bearing) * r;
  state.ship.vx = 0;
  state.ship.vy = 0;
  return ember;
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

console.log(failures === 0 ? 'ALL PROBES PASS' : `${failures} PROBE(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
