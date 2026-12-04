// verify-live.mjs — live (Playwright) verification of the Tahap 3 fixes.
// Run: node22 probes/verify-live.mjs (server on 8123).
// Covers what the Node probes cannot: the real render loop, real input
// (keys), and the real waypoint controller in the browser.
//   N1-60  idle 60 s after arrival — hull 100, depth 0, heat 0.
//   WIN    ?shot=4 in the browser — phase win, atlas 96, grade S.
//   LOSE-H hull 0 via repeated deep dives — SIGNAL LOST, grade D.
//   LOSE-S stranded (fuel 0, no planet in reach) — SIGNAL LOST, grade D;
//          counter-check: fuel 0 at band+100 u stays in play.
//   UPGR   buy Scoop T1+T2 live via U + Digit1 — tiers move, relics spent,
//          unaffordable T3 refuses and spends nothing.
//   COLL   full-thrust approach at Verdant — minDist never < radius,
//          one graze (-5 hull), collisions counted.
import { chromium } from 'playwright-core';

const BASE = 'http://localhost:8123/index.html';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
function check(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);
}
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
    phase: s.phase, grade: s.grade, fuel: +s.ship.fuel.toFixed(1),
    pending: +s.ship.pendingFuel.toFixed(0), heat: +s.ship.heat.toFixed(0),
    hull: s.ship.hull, depth: +depth.toFixed(1), inBand: s.inBand,
    cp: s.currentPlanet, tt: s.travelTarget, wp: !!s.waypoint,
    atlas: s.atlas, score: s.score, relics: s.relics, upgrades: { ...s.upgrades },
    collisions: s.collisions, endReason: s.endReason, showUpgrades: s.upgradesOpen,
    banner: s.banner, time: s.time, banked: s.bankedTotal,
    log: s.log.map((e) => e.text),
  };
});
async function travelTo(planetIdx) {
  await page.goto(BASE);
  await page.waitForFunction(() => window.__rimlight !== undefined, null, { timeout: 15000 });
  await sleep(500);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__rimlight.state.phase === 'play', null, { timeout: 10000 });
  const r = await page.evaluate((idx) => {
    const g = window.__rimlight;
    return { ok: g.setCourse(idx), fuel: g.state.ship.fuel, tt: g.state.travelTarget };
  }, planetIdx);
  let s;
  for (let i = 0; i < 40; i++) { await sleep(500); s = await st(); if (s.cp === planetIdx && s.tt === null) break; }
  return { setCourse: r, arrived: s };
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

// ---- N1-60: idle 60 s after arrival at Verdant ----
{
  const t = await travelTo(1);
  let maxDepth = 0; let maxHeat = 0; let s;
  for (let i = 0; i < 240; i++) {
    await sleep(250); s = await st();
    maxDepth = Math.max(maxDepth, s.depth); maxHeat = Math.max(maxHeat, s.heat);
    if (s.hull < 100) break;
  }
  check('N1-60 idle 60s hull 100', s.hull === 100 && maxDepth === 0 && maxHeat === 0,
    { arrived: t.arrived.cp === 1, maxDepth, maxHeat, hull: s.hull, pending: s.pending, log: s.log.slice(-1) });
}

// ---- WIN live: the staged mission in the browser ----
{
  await page.goto(`${BASE}?shot=4&seed=20261204`);
  await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 120000 });
  const rep = await page.evaluate(() => window.__shotReport);
  const s = await st();
  check('WIN live ?shot=4', rep.phase === 'win' && rep.atlas === 96 && s.grade === 'S' && s.score === 13848,
    { report: rep, grade: s.grade, score: s.score, fuel: s.fuel, hull: s.hull, upgrades: s.upgrades });
}

// ---- LOSE-H live: repeated deep dives to hull 0 ----
{
  await travelTo(1);
  let s; let ejects = 0; let lastHull = 100;
  for (let i = 0; i < 480 && (await st()).phase === 'play'; i++) {
    s = await st();
    if (s.hull < lastHull) { ejects += 1; lastHull = s.hull; }
    if (!s.wp) await setWaypointAtDepth(1, 95);
    await sleep(250);
  }
  s = await st();
  // Live the ship also grazes the surface on the way down (-5 each), so
  // the eject count is 6, not the Node probe's pinned 7 — the lose
  // contract is phase + hull 0 + grade D + the right reason.
  check('LOSE-H hull 0 -> SIGNAL LOST', s.phase === 'lose' && s.hull === 0 && s.grade === 'D' && ejects >= 6,
    { ejects, hull: s.hull, grade: s.grade, endReason: s.endReason, time: s.time });
}

// ---- LOSE-S live: stranded + counter-check ----
{
  await travelTo(1);
  // Counter-check first: fuel 0 just outside the band stays in play.
  await page.evaluate(() => {
    const g = window.__rimlight; const p = g.world.planets[1];
    g.state.ship.fuel = 0; g.state.ship.pendingFuel = 0;
    g.state.ship.x = p.x; g.state.ship.y = p.y - (p.radius + 280 + 100);
    g.state.ship.vx = 0; g.state.ship.vy = 0;
  });
  await sleep(3000);
  let s = await st();
  const stillPlay = s.phase === 'play';
  // Now strand it: fuel 0, 12,000 u from every planet.
  await page.evaluate(() => {
    const g = window.__rimlight;
    g.state.ship.fuel = 0; g.state.ship.pendingFuel = 0;
    g.state.ship.x = 0; g.state.ship.y = -12000;
    g.state.ship.vx = 0; g.state.ship.vy = 0;
  });
  await sleep(1000);
  s = await st();
  check('LOSE-S stranded -> SIGNAL LOST', stillPlay && s.phase === 'lose' && s.grade === 'D' && s.endReason.startsWith('Stranded'),
    { counterCheckPlay: stillPlay, phase: s.phase, grade: s.grade, endReason: s.endReason });
}

// ---- UPGR live: buy Scoop T1+T2 with keys, T3 refuses ----
{
  await travelTo(1);
  await page.evaluate(() => { window.__rimlight.state.relics = 6; });
  await page.keyboard.press('KeyU');
  await sleep(300);
  let s = await st();
  const shopOpen = s.showUpgrades === true;
  await page.keyboard.press('Digit1'); // Scoop T1, cost 2
  await sleep(300);
  s = await st();
  const t1 = s.upgrades.scoop === 1 && s.relics === 4;
  await page.keyboard.press('Digit1'); // Scoop T2, cost 4
  await sleep(300);
  s = await st();
  const t2 = s.upgrades.scoop === 2 && s.relics === 0;
  await page.keyboard.press('Digit1'); // Scoop T3, cost 6 — unaffordable
  await sleep(300);
  s = await st();
  const t3refused = s.upgrades.scoop === 2 && s.relics === 0;
  check('UPGR live buy T1+T2, T3 refuses', shopOpen && t1 && t2 && t3refused,
    { shopOpen, afterT1: { scoop: 1, relics: 4 }, afterT2: { scoop: s.upgrades.scoop, relics: s.relics }, banner: s.banner });
  await page.keyboard.press('KeyU'); // close the shop
}

// ---- COLL live: full-thrust approach at Verdant ----
// A coasting ship never reaches the surface — station-keeping (N1)
// damps the drift to a stop. The real approach is a player holding W
// at the planet: manual thrust overrides station-keeping, so the ship
// must bounce off the surface instead of passing through it.
{
  await travelTo(1);
  const setup = await page.evaluate(() => {
    const g = window.__rimlight; const p = g.world.planets[1];
    g.state.ship.x = p.x + (p.radius + 600); g.state.ship.y = p.y;
    g.state.ship.vx = 0; g.state.ship.vy = 0;
    g.state.ship.angle = Math.PI; // nose at the planet
    return { radius: p.radius };
  });
  let minDist = Infinity; let s;
  await page.keyboard.down('KeyW');
  for (let i = 0; i < 80; i++) {
    await sleep(100);
    const d = await page.evaluate(() => {
      const g = window.__rimlight; const p = g.world.planets[g.state.currentPlanet];
      return { dist: Math.hypot(g.state.ship.x - p.x, g.state.ship.y - p.y) - p.radius, coll: g.state.collisions, hull: g.state.ship.hull };
    });
    minDist = Math.min(minDist, d.dist);
    if (d.coll >= 1) break;
  }
  await page.keyboard.up('KeyW');
  s = await st();
  check('COLL live minDist >= radius', minDist >= 0 && s.collisions >= 1 && s.hull === 95,
    { minDist: +minDist.toFixed(1), radius: setup.radius, collisions: s.collisions, hull: s.hull, banner: s.banner });
}

console.log('ERRORS', JSON.stringify(errs));
console.log(`VERIFY-LIVE ${results.filter((r) => r.ok).length}/${results.length} PASS`);
await browser.close();
if (results.some((r) => !r.ok) || errs.length) process.exitCode = 1;
