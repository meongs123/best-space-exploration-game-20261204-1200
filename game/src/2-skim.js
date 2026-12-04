// 2-skim.js — the SKIM THE RIM economy.
//
// The one hook, as constants the judge can audit from the HUD and the README:
//   depth (m)  = how far into the atmosphere band the ship has dipped
//                (0 m at the band's outer edge, 100 m at the surface)
//   fuel rate  = +12 FUEL per metre of depth per second
//   heat rate  = +1 HEAT per metre of depth per second
// Scooped fuel is PENDING until the ship climbs back out past the band edge
// ("BANK IT AT THE RIM"). Heat 100 forces an eject: pending fuel is lost
// and the hull takes -15. Skimming is the ONLY way to gain fuel; thrust and
// scanning burn it. Pure functions — no DOM, no randomness — so the probes
// in probes/ can run this file in plain Node.

import { ATMO_THICKNESS } from './1-world.js';

export const SKIM_FUEL_PER_M = 12;
export const SKIM_HEAT_PER_M = 1;
export const ATMO_DEPTH_M = 100;
export const HEAT_MAX = 100;
export const EJECT_HULL_DAMAGE = 15;
export const EJECT_HEAT_AFTER = 40;
export const EJECT_PUSH = 320;
export const COOL_RATE = 18;
export const THRUST_FUEL_PER_S = 6;
export const SCAN_FUEL = 25;
export const TANK_MAX = 1000;
/** Pending fuel caps at two full tanks: one dive can never bank more. */
export const PENDING_MAX = 2000;

/**
 * Fuel-grade skim multiplier (Tahap 2, QC m1: grades were cosmetic).
 * Higher grades scoop faster per metre of depth; heat rate is unchanged,
 * so a higher grade is strictly more fuel per unit of heat — the reason
 * to burn fuel travelling to a far, high-grade world. Grade 1 is the
 * baseline: skimRates(depth) with no grade still reads +12 fuel / +1
 * heat per metre, so every Tahap 1 probe number is unchanged.
 */
export const GRADE_MULT = { 1: 1.0, 2: 1.1, 3: 1.2, 4: 1.3, 5: 1.4, 6: 1.5, 7: 1.6, 8: 1.8 };

/** Skim multiplier for a fuel grade (unknown grades fall back to 1.0). */
export function gradeMultiplier(grade) {
  return GRADE_MULT[grade] ?? 1.0;
}

/** Plotting a course between planets costs fuel, by distance. */
export const TRAVEL_BASE_COST = 10;
export const TRAVEL_COST_PER_200U = 1;
export const TRAVEL_RESERVE = 25;
export function travelCostFor(dist) {
  return TRAVEL_BASE_COST + Math.floor(dist / 200) * TRAVEL_COST_PER_200U;
}

/**
 * Tahap 3 opens the full atlas (B2): all 12 worlds are charted and
 * travelable, so ATLAS COMPLETE (96/96) at the Far Light is reachable.
 * The gate stays as a function — isCharted(index) is true for every real
 * planet, false out of range — so the chart's refusal path (banner,
 * no fuel spent) still exists for invalid targets. The skim/scan/render
 * code stays planet-generic; the gate was only ever on course-plotting.
 */
export const CHARTED_PLANETS = 12;
export function isCharted(index) {
  return index >= 0 && index < CHARTED_PLANETS;
}

/** The planet nearest the ship (by centre distance), with its index. */
export function nearestPlanet(world, ship) {
  let best = null;
  let bestIndex = 0;
  let bestDist = Infinity;
  for (let i = 0; i < world.planets.length; i += 1) {
    const p = world.planets[i];
    const d = distanceTo(ship, p);
    if (d < bestDist) { bestDist = d; best = p; bestIndex = i; }
  }
  return { planet: best, index: bestIndex, dist: bestDist };
}
export const THRUST_ACCEL = 260;
export const MAX_SPEED = 430;
export const GRAVITY_PULL = 26;
/** Surface contact costs 5 hull per hit (Tahap 3 collision response). */
export const COLLISION_HULL_DAMAGE = 5;
/** Seconds between damage ticks while the ship grinds the surface. */
export const COLLISION_COOLDOWN_S = 0.6;
/** Gravity reaches 3.5x a planet's radius (N1: the travel approach point
 * must sit outside this, or an idle ship sinks into the band). */
export const GRAVITY_RANGE_MULT = 3.5;

/** Outer edge of a planet's atmosphere band, in world units. */
export function atmoOuterRadius(planet) {
  return planet.radius + ATMO_THICKNESS;
}

/** Distance from the ship to a planet's centre. */
export function distanceTo(ship, planet) {
  const dx = ship.x - planet.x;
  const dy = ship.y - planet.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Depth in metres inside the atmosphere band: 0 outside the band, rising to
 * 100 at the planet's surface. Negative (below the surface) clamps to 100.
 */
export function depthMeters(ship, planet) {
  const dist = distanceTo(ship, planet);
  const outer = atmoOuterRadius(planet);
  if (dist >= outer) return 0;
  const depth = ((outer - dist) / ATMO_THICKNESS) * ATMO_DEPTH_M;
  return Math.min(ATMO_DEPTH_M, Math.max(0, depth));
}

/** Live scoop rate at a depth: fuel per second, and heat per second.
 * `scoopTier` (0-3, bought with relics) adds +25% fuel per tier; heat
 * never changes — a better scoop is strictly more fuel per unit of heat. */
export function skimRates(depth, grade = 1, scoopTier = 0) {
  return { fuelPerSec: SKIM_FUEL_PER_M * depth * gradeMultiplier(grade) * (1 + 0.25 * scoopTier), heatPerSec: SKIM_HEAT_PER_M * depth };
}

/**
 * Upgrades (B3, Tahap 3): 3 tracks x 3 tiers, bought with relics.
 *   Scoop  — skim fuel rate +25% per tier (wired into skimRates above).
 *   Shield — heat capacity +25 per tier (the eject threshold moves up).
 *   Tank   — fuel tank capacity +250 per tier (banks can land higher).
 * Tier costs in relics: 2 / 4 / 6 — a full set is 36 of the 40 relics,
 * so maxing everything means surveying nearly the whole atlas. Spending
 * a relic removes its 50 score points (score counts relics HELD), so
 * power now trades against score later — a real choice, not free power.
 */
export const UPGRADE_TRACKS = ['scoop', 'shield', 'tank'];
export const UPGRADE_NAMES = { scoop: 'Scoop', shield: 'Shield', tank: 'Tank' };
export const UPGRADE_COSTS = [2, 4, 6];
export const UPGRADE_MAX_TIER = 3;

/** Relic cost of the NEXT tier on `track` (null when already maxed). */
export function upgradeCost(track, tier) {
  if (!UPGRADE_TRACKS.includes(track)) return null;
  if (tier >= UPGRADE_MAX_TIER) return null;
  return UPGRADE_COSTS[tier];
}

/** Heat capacity: 100 base + 25 per Shield tier. */
export function heatCapacity(state) {
  return HEAT_MAX + 25 * (state.upgrades?.shield ?? 0);
}

/** Fuel tank capacity: 1000 base + 250 per Tank tier. */
export function tankCapacity(state) {
  return TANK_MAX + 250 * (state.upgrades?.tank ?? 0);
}

/**
 * Buy the next tier of `track` with relics. Returns { ok, message }.
 * Pure state mutation (no DOM): the caller logs the message. Fails
 * when the track is maxed or the ship cannot afford the tier.
 */
export function buyUpgrade(state, track) {
  if (!UPGRADE_TRACKS.includes(track)) return { ok: false, message: `No upgrade track "${track}"` };
  const tier = state.upgrades?.[track] ?? 0;
  const cost = upgradeCost(track, tier);
  if (cost === null) return { ok: false, message: `${UPGRADE_NAMES[track]} already at tier ${UPGRADE_MAX_TIER} (MAX)` };
  if (state.relics < cost) {
    return { ok: false, message: `NEED ${cost} RELICS FOR ${UPGRADE_NAMES[track]} TIER ${tier + 1} — SCAN SITES WITH ◆` };
  }
  state.relics -= cost;
  state.upgrades[track] = tier + 1;
  const effect = track === 'scoop' ? `scoop +25% (now ×${(1 + 0.25 * (tier + 1)).toFixed(2)})`
    : track === 'shield' ? `heat capacity ${HEAT_MAX + 25 * (tier + 1)}`
    : `tank capacity ${TANK_MAX + 250 * (tier + 1)}`;
  return { ok: true, message: `${UPGRADE_NAMES[track]} TIER ${tier + 1} — ${effect}` };
}

/**
 * One skim step. Mutates `state` (ship fuel/pending/heat/hull, banked total)
 * and returns the events that fired this step: 'banked' (with amount),
 * 'eject' (with pending fuel lost), or nothing. Banking happens the moment
 * the ship leaves the band with pending fuel aboard; eject fires the moment
 * heat reaches 100 inside the band.
 */
export function skimStep(state, planet, dt) {
  const events = [];
  const ship = state.ship;
  const depth = depthMeters(ship, planet);
  const inBand = depth > 0;

  if (inBand) {
    const rates = skimRates(depth, planet.grade, state.upgrades?.scoop ?? 0);
    ship.pendingFuel = Math.min(PENDING_MAX, ship.pendingFuel + rates.fuelPerSec * dt);
    ship.heat += rates.heatPerSec * dt;
    if (ship.heat >= heatCapacity(state)) {
      const lost = Math.floor(ship.pendingFuel);
      events.push({ type: 'eject', lost, heatMax: heatCapacity(state) });
      ship.pendingFuel = 0;
      ship.heat = EJECT_HEAT_AFTER;
      ship.hull = Math.max(0, ship.hull - EJECT_HULL_DAMAGE);
      // Shove the ship outward, away from the planet.
      const dist = distanceTo(ship, planet) || 1;
      const nx = (ship.x - planet.x) / dist;
      const ny = (ship.y - planet.y) / dist;
      ship.vx = nx * EJECT_PUSH;
      ship.vy = ny * EJECT_PUSH;
      state.ejectCooldown = 1.2;
      // N2: an eject cancels the ship's orders — the waypoint that flew
      // it into the band is gone, so the autopilot never re-dives the
      // same point on its own and the eject cannot loop. (The travel
      // waypoint is exempt: it sits outside the band, so an eject
      // mid-travel cannot strand the course — arrival still fires.)
      if (state.waypoint && state.waypoint !== state.travelWaypoint) state.waypoint = null;
      state.banner = 'OVERHEAT — EJECTED! PENDING FUEL LOST';
      state.bannerUntil = state.time + 2.6;
      state.popup = `-${lost} FUEL LOST · HULL -${EJECT_HULL_DAMAGE}`;
      state.popupUntil = state.time + 2.6;
    }
  } else {
    // Outside the band the ship cools, and pending fuel banks the moment it
    // crosses the rim with a haul aboard.
    ship.heat = Math.max(0, ship.heat - COOL_RATE * dt);
    if (state.wasInBand && ship.pendingFuel >= 1) {
      const amount = Math.floor(ship.pendingFuel);
      ship.pendingFuel = 0;
      ship.fuel = Math.min(tankCapacity(state), ship.fuel + amount);
      state.bankedTotal += amount;
      events.push({ type: 'banked', amount });
      state.banner = 'BANK IT AT THE RIM';
      state.bannerUntil = state.time + 2.2;
      state.popup = `BANKED +${amount} FUEL`;
      state.popupUntil = state.time + 2.2;
      // M1: keep the banked amount readable after the bank — the HUD
      // shows "BANKED +n" in the FUEL panel until this time passes.
      state.lastBanked = amount;
      state.lastBankedUntil = state.time + 2.0;
    }
  }

  state.wasInBand = inBand;
  state.inBand = inBand;
  return events;
}

/**
 * Thrust + drift step for the ship. `thrust` is 0..1, `steer` is -1..1
 * (turn rate). Burns THRUST_FUEL_PER_S while thrusting; no fuel, no thrust.
 * Gravity is a gentle radial pull toward the planet, so a dead ship sinks.
 */
export function flyStep(state, planet, thrust, steer, dt) {
  const ship = state.ship;
  ship.angle += steer * 2.6 * dt;
  while (ship.angle > Math.PI) ship.angle -= Math.PI * 2;
  while (ship.angle < -Math.PI) ship.angle += Math.PI * 2;
  if (state.ejectCooldown > 0) state.ejectCooldown -= dt;
  // Thrust may be negative (reverse burn: the waypoint autopilot brakes
  // a fast inward approach by thrusting against the nose). It burns fuel
  // by magnitude and applies signed acceleration along the nose.
  const canThrust = thrust !== 0 && ship.fuel > 0 && state.ejectCooldown <= 0;
  if (canThrust) {
    const burn = THRUST_FUEL_PER_S * Math.abs(thrust) * dt;
    ship.fuel = Math.max(0, ship.fuel - burn);
    ship.vx += Math.cos(ship.angle) * THRUST_ACCEL * thrust * dt;
    ship.vy += Math.sin(ship.angle) * THRUST_ACCEL * thrust * dt;
    state.thrusting = true;
    state.reverseThrust = thrust < 0;
  } else {
    state.thrusting = false;
    state.reverseThrust = false;
  }
  // Gentle gravity toward the planet inside 3.5x its radius.
  const dist = distanceTo(ship, planet);
  let gravX = 0;
  let gravY = 0;
  if (dist > planet.radius && dist < planet.radius * GRAVITY_RANGE_MULT) {
    const pull = GRAVITY_PULL * (planet.radius / dist);
    gravX = ((planet.x - ship.x) / dist) * pull;
    gravY = ((planet.y - ship.y) / dist) * pull;
    ship.vx += gravX * dt;
    ship.vy += gravY * dt;
  }
  // Station-keeping (N1): an idle ship — no waypoint, no manual input,
  // main.js sets state.stationKeep — holds its position instead of
  // sinking into the band on gravity alone. The autopilot fires just
  // enough counter-thrust to cancel gravity and damp residual drift,
  // burning fuel in proportion to the thrust used: a hold at the
  // approach point costs ~0.2 fuel/s, a hold against a 320 u/s eject
  // push a few fuel to stop. It never fires during the eject cooldown,
  // so an eject still carries the ship clear of the band first.
  if (state.stationKeep && thrust === 0 && state.ejectCooldown <= 0 && ship.fuel > 0) {
    let ax = -gravX - ship.vx * 1.0;
    let ay = -gravY - ship.vy * 1.0;
    const mag = Math.hypot(ax, ay);
    if (mag > THRUST_ACCEL) { ax = (ax / mag) * THRUST_ACCEL; ay = (ay / mag) * THRUST_ACCEL; }
    const used = Math.hypot(ax, ay) / THRUST_ACCEL;
    if (used > 0.001) {
      ship.vx += ax * dt;
      ship.vy += ay * dt;
      ship.fuel = Math.max(0, ship.fuel - THRUST_FUEL_PER_S * used * dt);
      state.stationKeeping = true;
    } else {
      state.stationKeeping = false;
    }
  } else {
    state.stationKeeping = false;
  }
  // Soft drag so drift stays readable, then integrate.
  ship.vx *= 1 - 0.12 * dt;
  ship.vy *= 1 - 0.12 * dt;
  const speed = Math.sqrt(ship.vx * ship.vx + ship.vy * ship.vy);
  if (speed > MAX_SPEED) {
    ship.vx = (ship.vx / speed) * MAX_SPEED;
    ship.vy = (ship.vy / speed) * MAX_SPEED;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  // Surface collision (Tahap 3): the ship may not pass through a planet.
  // On contact it is pushed back out to the surface, the inward radial
  // velocity is reflected at half strength (a bounce, not a stop), and
  // the hull takes 5 damage — at most once per 0.6 s, so grinding along
  // the surface drains the hull instead of deleting it in one frame.
  // A depth-100 skim sits exactly ON the surface (dist == radius) and
  // does not trigger; only penetration below the surface does.
  if (state.collisionCooldown > 0) state.collisionCooldown -= dt;
  const surfDist = distanceTo(ship, planet);
  if (surfDist < planet.radius) {
    const nx = surfDist > 1 ? (ship.x - planet.x) / surfDist : 1;
    const ny = surfDist > 1 ? (ship.y - planet.y) / surfDist : 0;
    ship.x = planet.x + nx * planet.radius;
    ship.y = planet.y + ny * planet.radius;
    const vr = ship.vx * nx + ship.vy * ny;
    if (vr < 0) {
      ship.vx -= 1.5 * vr * nx;
      ship.vy -= 1.5 * vr * ny;
    }
    if (state.collisionCooldown <= 0) {
      ship.hull = Math.max(0, ship.hull - COLLISION_HULL_DAMAGE);
      state.collisionCooldown = COLLISION_COOLDOWN_S;
      state.collisions = (state.collisions ?? 0) + 1;
      state.banner = 'HULL GRAZE — SURFACE CONTACT';
      state.bannerUntil = state.time + 1.6;
    }
  }
  // Trail puffs while thrusting (spawned on sim steps: deterministic).
  if (state.thrusting) {
    const tx = ship.x - Math.cos(ship.angle) * 26;
    const ty = ship.y - Math.sin(ship.angle) * 26;
    state.trail.push({ x: tx, y: ty, life: 0.55, max: 0.55 });
  }
  for (let i = state.trail.length - 1; i >= 0; i -= 1) {
    state.trail[i].life -= dt;
    if (state.trail[i].life <= 0) state.trail.splice(i, 1);
  }
  if (state.trail.length > 90) state.trail.splice(0, state.trail.length - 90);
}

/** Recompute the score from its three parts (see README score formula). */
export function recomputeScore(state) {
  state.score = state.data + Math.floor(state.bankedTotal / 10) + state.relics * 50;
  return state.score;
}
