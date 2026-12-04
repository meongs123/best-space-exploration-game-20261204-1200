// debug-dive.mjs — trace the capped-dive probe step by step.
import { generateWorld, createInitialState, SEED, ATMO_THICKNESS } from '../game/src/1-world.js';
import { depthMeters, flyStep, skimStep, nearestPlanet } from '../game/src/2-skim.js';
import { createInput, readSteering } from '../game/src/6-input.js';

const DT = 1 / 60;
const world = generateWorld(SEED);
const state = createInitialState(world);
const ember = world.planets[0];
const input = createInput();
const b = Math.atan2(state.ship.y - ember.y, state.ship.x - ember.x);
state.ship.x = ember.x + Math.cos(b) * (ember.radius + ATMO_THICKNESS + 400);
state.ship.y = ember.y + Math.sin(b) * (ember.radius + ATMO_THICKNESS + 400);
state.ship.vx = 0;
state.ship.vy = 0;
const hold = { x: ember.x + Math.cos(b) * (ember.radius + ATMO_THICKNESS - (26 / 100) * ATMO_THICKNESS), y: ember.y + Math.sin(b) * (ember.radius + ATMO_THICKNESS - (26 / 100) * ATMO_THICKNESS) };
input.waypoint = hold;
let maxDepth = 0;
for (let i = 0; i < 3600; i += 1) {
  const { thrust, steer } = readSteering(input, state, world);
  flyStep(state, ember, thrust, steer, DT);
  skimStep(state, ember, DT);
  state.time += DT;
  const d = depthMeters(state.ship, ember);
  if (d > maxDepth) maxDepth = d;
  const spd = Math.hypot(state.ship.vx, state.ship.vy);
  const distHold = Math.hypot(state.ship.x - hold.x, state.ship.y - hold.y);
  if (i % 30 === 0 || (i > 0 && input.waypoint === null)) {
    console.log(`step ${i} t=${state.time.toFixed(2)} depth=${d.toFixed(1)} speed=${spd.toFixed(0)} distHold=${distHold.toFixed(0)} thrust=${thrust.toFixed(2)} steer=${steer.toFixed(2)} wp=${input.waypoint ? 'set' : 'null'} heat=${state.ship.heat.toFixed(0)}`);
  }
  if (input.waypoint === null) { console.log(`ARRIVED step ${i} maxDepth=${maxDepth.toFixed(1)}`); break; }
  if (state.ship.hull < 100) { console.log(`EJECT step ${i} maxDepth=${maxDepth.toFixed(1)}`); break; }
}
console.log(`FINAL maxDepth=${maxDepth.toFixed(1)} hull=${state.ship.hull} heat=${state.ship.heat.toFixed(0)}`);
