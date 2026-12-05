// 3-scan.js — survey sites, scanning, relics, and the discovery log.
//
// A site is an orbital survey point around a planet. Fly within SCAN_RANGE
// and press E (or let the shot autopilot do it): the scan costs 25 fuel,
// banks the site's data value, and may uncover one of the 40 relics. Every
// survey writes one line to the discovery log with a sim-time stamp; the HUD
// shows the last four. Pure logic — no DOM — so probes can run it in Node.

import { SCAN_FUEL, recomputeScore, UPGRADE_COSTS } from './2-skim.js';

export const SCAN_RANGE = 120;

/** Format sim seconds as MM:SS for log timestamps. */
export function formatSimTime(seconds) {
  const total = Math.floor(seconds);
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

/** Push a line to the discovery log (kept to the last 12; HUD shows 4). */
export function logDiscovery(state, text) {
  state.log.push({ t: formatSimTime(state.time), text });
  if (state.log.length > 12) state.log.splice(0, state.log.length - 12);
}

/** The nearest unscanned site to the ship on this planet, within range. */
export function nearestScannableSite(state, planet) {
  let best = null;
  let bestDist = SCAN_RANGE;
  for (const site of planet.sites) {
    if (site.scanned) continue;
    const dx = site.x - state.ship.x;
    const dy = site.y - state.ship.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < bestDist) {
      bestDist = d;
      best = site;
    }
  }
  return best;
}

/**
 * Scan `site` (caller must have checked range). Costs SCAN_FUEL, adds the
 * site's data, counts the atlas, and reveals a relic if the site holds one.
 * Returns false when the ship cannot afford the scan.
 */
export function scanSite(state, planet, site) {
  if (site.scanned) return false;
  if (state.phase !== 'play') return false;
  if (state.ship.fuel < SCAN_FUEL) {
    state.banner = 'NOT ENOUGH FUEL TO SCAN — SKIM THE RIM';
    state.bannerUntil = state.time + 1.8;
    return false;
  }
  state.ship.fuel -= SCAN_FUEL;
  site.scanned = true;
  state.data += site.data;
  state.atlas += 1;
  state.scans += 1;
  const findings = ['cryo-vent', 'mineral seam', 'ancient beacon', 'ice field', 'dust ring', 'thermal bloom'];
  const finding = findings[site.index % findings.length];
  logDiscovery(state, `Surveyed ${site.name}: ${finding} +${site.data} data`);
  if (site.relic) {
    state.relics += 1;
    // R2 fix (finding 5, same class): the counter is relics FOUND out
    // of 40 — not relics HELD, which drops when upgrades are bought
    // (held + spent = found; in the shots nothing is bought, so the
    // staged log lines read identically).
    let spent = 0;
    for (const track of ['scoop', 'shield', 'tank']) {
      const tier = state.upgrades?.[track] ?? 0;
      for (let t = 0; t < tier; t += 1) spent += UPGRADE_COSTS[t];
    }
    const found = state.relics + spent;
    logDiscovery(state, `Relic found at ${site.name} (${found}/40)`);
    state.popup = `RELIC ${found}/40 — ${site.name}`;
    state.popupUntil = state.time + 2.4;
  }
  recomputeScore(state);
  return true;
}

/** How many relics are still unclaimed across every planet. */
export function relicsRemaining(world) {
  let n = 0;
  for (const p of world.planets) for (const s of p.sites) if (s.relic && !s.scanned) n += 1;
  return n;
}

/** How many sites are scanned across every planet (atlas progress). */
export function atlasCount(world) {
  let n = 0;
  for (const p of world.planets) for (const s of p.sites) if (s.scanned) n += 1;
  return n;
}

/** How many relics are found across every planet. */
export function relicCount(world) {
  let n = 0;
  for (const p of world.planets) for (const s of p.sites) if (s.scanned && s.relic) n += 1;
  return n;
}
