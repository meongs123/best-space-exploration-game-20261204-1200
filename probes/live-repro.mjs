// live-repro.mjs — reproduce QC Tahap 2 N1/N2/N3 against the CURRENT code,
// before any Tahap 3 fix. Run: node22 probes/live-repro.mjs (server on 8123).
// N1: idle 30 s after arrival at Verdant. N2: dive-90 waypoint. N3: dive-26
// from a moving ship + prompt exit, 3 runs.
import { chromium } from 'playwright-core';

const BASE = 'http://localhost:8123/index.html';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({
  executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
  args: ['--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });

const st = () => page.evaluate(() => {
  const g = window.__rimlight; const s = g.state;
  const p = g.world.planets[s.currentPlanet];
  const d = Math.hypot(s.ship.x - p.x, s.ship.y - p.y);
  const depth = Math.max(0, Math.min(100, ((p.radius + 280 - d) / 280) * 100));
  return {
    phase: s.phase, fuel: +s.ship.fuel.toFixed(1), pending: +s.ship.pendingFuel.toFixed(0),
    heat: +s.ship.heat.toFixed(0), hull: s.ship.hull, depth: +depth.toFixed(1),
    inBand: s.inBand, cp: s.currentPlanet, tt: s.travelTarget, wp: !!s.waypoint,
    speed: +Math.hypot(s.ship.vx, s.ship.vy).toFixed(0), banked: s.bankedTotal,
    banner: s.banner, bannerUntil: s.bannerUntil, time: s.time,
    log: s.log.map((e) => e.text),
  };
});
const w2s = (wx, wy, cam) => ({ x: wx - cam.x + 640, y: wy - cam.y + 360 });
async function travelToVerdant() {
  await page.goto(BASE);
  await page.waitForFunction(() => window.__rimlight !== undefined, null, { timeout: 15000 });
  await sleep(500);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__rimlight.state.phase === 'play', null, { timeout: 10000 });
  const r = await page.evaluate(() => {
    const g = window.__rimlight;
    return { ok: g.setCourse(1), fuel: g.state.ship.fuel, tt: g.state.travelTarget };
  });
  let s;
  for (let i = 0; i < 40; i++) { await sleep(500); s = await st(); if (s.cp === 1 && s.tt === null) break; }
  return { setCourse: r, arrived: s };
}
// Order a dive the way a player does: a click in world coordinates.
// The click goes through trySetWaypoint (main.js), which rejects dives
// deeper than 45 m — the real N2 rejection path.
async function clickAtDepth(planetIdx, depthM) {
  return page.evaluate(({ planetIdx, depthM }) => {
    const g = window.__rimlight; const p = g.world.planets[planetIdx]; const sh = g.state.ship;
    const b = Math.atan2(sh.y - p.y, sh.x - p.x);
    const outer = p.radius + 280;
    const w = { x: p.x + Math.cos(b) * (outer - (depthM / 100) * 280), y: p.y + Math.sin(b) * (outer - (depthM / 100) * 280) };
    g.input.clickWorld = w;
    return w;
  }, { planetIdx, depthM });
}
async function setWaypointAtDepth(planetIdx, depthM) {
  return page.evaluate(({ planetIdx, depthM }) => {
    const g = window.__rimlight; const p = g.world.planets[planetIdx]; const sh = g.state.ship;
    const b = Math.atan2(sh.y - p.y, sh.x - p.x);
    const outer = p.radius + 280;
    const w = { x: p.x + Math.cos(b) * (outer - (depthM / 100) * 280), y: p.y + Math.sin(b) * (outer - (depthM / 100) * 280) };
    g.state.waypoint = w; g.input.waypoint = w;
    return w;
  }, { planetIdx, depthM });
}
async function setWaypointOutside(planetIdx, extra) {
  return page.evaluate(({ planetIdx, extra }) => {
    const g = window.__rimlight; const p = g.world.planets[planetIdx]; const sh = g.state.ship;
    const b = Math.atan2(sh.y - p.y, sh.x - p.x);
    const outer = p.radius + 280;
    const w = { x: p.x + Math.cos(b) * (outer + extra), y: p.y + Math.sin(b) * (outer + extra) };
    g.state.waypoint = w; g.input.waypoint = w;
    return w;
  }, { planetIdx, extra });
}

// ---- N1: idle 30 s after arrival ----
let s = await travelToVerdant();
console.log('N1_ARRIVED', JSON.stringify(s.arrived));
let maxDepth = 0; let maxHeat = 0;
for (let i = 0; i < 120; i++) {
  await sleep(250); s = await st();
  maxDepth = Math.max(maxDepth, s.depth); maxHeat = Math.max(maxHeat, s.heat);
  if (s.hull < 100) break;
}
console.log('N1_IDLE_30S', JSON.stringify({ maxDepth, maxHeat, hull: s.hull, depth: s.depth, heat: s.heat, pending: s.pending, inBand: s.inBand, wp: s.wp, log: s.log.slice(-2) }));

// ---- N2: dive-90 waypoint (fresh page) ----
// N2a — the player path: a CLICK on a depth-90 point. trySetWaypoint
// must REJECT it with the TOO DEEP banner; the ship never dives,
// hull stays 100, no eject, no waypoint is plotted.
s = await travelToVerdant();
await clickAtDepth(1, 90);
let rejected = false; let maxD2a = 0; let ejectCountA = 0; let lastHullA = 100;
for (let i = 0; i < 40; i++) {
  await sleep(250); s = await st();
  maxD2a = Math.max(maxD2a, s.depth);
  if (s.banner && s.banner.includes('TOO DEEP')) rejected = true;
  if (s.hull < lastHullA) { ejectCountA += 1; lastHullA = s.hull; }
}
console.log('N2_CLICK_REJECT', JSON.stringify({ rejected, maxDepth: maxD2a, ejects: ejectCountA, hull: s.hull, depth: s.depth, wp: s.wp, banner: s.banner }));
// N2b — the direct-set path (a dive forced past the rejection, e.g. a
// stale waypoint): one eject at most, and the eject CLEARS the
// waypoint — no re-dive loop back to the same point.
s = await travelToVerdant();
await setWaypointAtDepth(1, 90);
let maxD2 = 0; let maxH2 = 0; let ejectCount = 0; let lastHull = 100;
for (let i = 0; i < 120; i++) {
  await sleep(250); s = await st();
  maxD2 = Math.max(maxD2, s.depth); maxH2 = Math.max(maxH2, s.heat);
  if (s.hull < lastHull) { ejectCount += 1; lastHull = s.hull; }
}
console.log('N2_DIVE90', JSON.stringify({ maxDepth: maxD2, maxHeat: maxH2, ejects: ejectCount, hull: s.hull, depth: s.depth, heat: s.heat, wpStillSet: s.wp, log: s.log.slice(-2) }));

// ---- N3: dive-26 from a MOVING ship + prompt exit, 3 runs ----
for (let run = 1; run <= 3; run += 1) {
  s = await travelToVerdant();
  // Give the ship motion: fly it sideways for 2 s with W, then order the dive.
  await page.keyboard.down('KeyW');
  await sleep(2000);
  await page.keyboard.up('KeyW');
  const moving = await st();
  await setWaypointAtDepth(1, 26);
  let maxD3 = 0; let banked0 = (await st()).banked; let hull0 = (await st()).hull;
  let diveMaxDepth = 0; let ejected = false;
  // Watch the dive for up to 20 s; exit as soon as depth is in band and heat > 25.
  let exited = false;
  for (let i = 0; i < 80; i++) {
    await sleep(250); s = await st();
    diveMaxDepth = Math.max(diveMaxDepth, s.depth);
    if (s.hull < hull0) { ejected = true; break; }
    if (!exited && s.inBand && s.heat >= 25) {
      await setWaypointOutside(1, 220);
      exited = true;
    }
    if (exited && s.banked > banked0) break;
  }
  const after = await st();
  console.log(`N3_RUN${run}`, JSON.stringify({
    speedAtOrder: moving.speed, maxDepth: diveMaxDepth, ejected,
    bankedAmt: after.banked - banked0, hull: after.hull, heat: after.heat,
    pending: after.pending, log: after.log.slice(-2),
  }));
}
console.log('ERRORS', JSON.stringify(errs));
await browser.close();
