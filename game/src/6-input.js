// 6-input.js — keyboard, mouse waypoint, and screen-to-world mapping.
//
// Controls: WASD / arrows thrust + steer, mouse click sets a waypoint the
// ship steers toward on its own, E scans the nearest site in range, M
// toggles the star chart, Enter launches from the title, R restarts after
// win/lose. No input is sampled from the wall clock: keys are read once per
// fixed sim step by main.js.

export function createInput() {
  return {
    keys: new Set(),
    waypoint: null,
    scanPressed: false,
    chartPressed: false,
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
 */
export function readSteering(input, state) {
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
    const dx = wp.x - state.ship.x;
    const dy = wp.y - state.ship.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 40) {
      input.waypoint = null;
      return { thrust: 0, steer: 0 };
    }
    // Velocity PD seek (same controller as the shot autopilot): the
    // desired closing speed scales with distance, so the ship brakes
    // itself instead of overshooting the waypoint at 400 u/s and
    // plunging through the atmosphere band — or the planet itself.
    const speed = Math.min(430, dist * 0.9);
    const dvx = (dx / dist) * speed - state.ship.vx;
    const dvy = (dy / dist) * speed - state.ship.vy;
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
    // Full reverse stops a 160 u/s inward approach in ~0.6 s; half power
    // took twice as long and left the ship exiting at heat 81.
    if (Math.abs(diff) > 2.0) return { thrust: -1.0, steer };
    const thrust = Math.abs(diff) < 1.2 ? Math.min(1, need / 260) : 0;
    return { thrust, steer };
  }
  return { thrust: 0, steer: 0 };
}

/** Consume one-shot presses after main.js has acted on them. */
export function clearPresses(input) {
  input.scanPressed = false;
  input.chartPressed = false;
  input.launchPressed = false;
  input.restartPressed = false;
  input.clearWaypointPressed = false;
  input.clickWorld = null;
  input.clickScreen = null;
}
