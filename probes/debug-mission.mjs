// debug-mission.mjs — trace stageShot4 leg by leg (Node, real driver).
import { generateWorld, createInitialState, SEED } from '../game/src/1-world.js';
import { attachDriver } from '../game/src/8-driver.js';
import { createInput } from '../game/src/6-input.js';
import { nearestPlanet, travelCostFor } from '../game/src/2-skim.js';

const game = { world: generateWorld(SEED), state: null, input: createInput() };
game.state = createInitialState(game.world);
attachDriver(game);
game.reset = () => {
  game.world = generateWorld(SEED);
  game.state = createInitialState(game.world);
  game.state.phase = 'play';
};

// Wrap step to sample the state every 600 steps during travel legs.
const origStep = game.step;
let stepCount = 0;
let lastLog = '';
game.step = (t, s) => {
  origStep(t, s);
  stepCount += 1;
  const st = game.state;
  if (st.phase !== 'play') {
    console.log(`PHASE ${st.phase} at step ${stepCount}: fuel ${st.ship.fuel.toFixed(0)} hull ${st.ship.hull} atlas ${st.atlas} cp ${st.currentPlanet} tt ${st.travelTarget} reason "${st.endReason}"`);
  }
};

// Monkey-patch setCourse to log each leg.
const origCourse = game.setCourse;
game.setCourse = (idx) => {
  const st = game.state;
  const target = game.world.planets[idx];
  const dist = Math.hypot(target.x - st.ship.x, target.y - st.ship.y);
  console.log(`LEG ${st.currentPlanet} -> ${idx} ${target.name}: dist ${Math.round(dist)} cost ${travelCostFor(dist)} fuel ${st.ship.fuel.toFixed(0)} hull ${st.ship.hull} atlas ${st.atlas}`);
  const ok = origCourse(idx);
  console.log(`  setCourse -> ${ok}, fuel now ${st.ship.fuel.toFixed(0)}`);
  return ok;
};

import { stageShot } from '../game/src/7-shots.js';
const rep = stageShot('4', game);
console.log('REPORT', JSON.stringify(rep));
console.log('LOG tail:', game.state.log.slice(-4).map((e) => e.text));
