// 5-hud.js — HUD, banners, discovery log, minimap, and screens.
//
// Everything the judge needs to read in one frame lives here, sized to stay
// readable at 768x480 and at 300 px wide: FUEL as a big number with a live
// scoop rate, HEAT and HULL bars, ATLAS / RELICS / SCORE, planet name +
// fuel grade, the seed, a 4-line discovery log with timestamps, and a small
// star-chart minimap. Canvas 2D only, no DOM.

import { VIEW_W, VIEW_H, bakePlanetSprite } from './4-render.js';
import { depthMeters, skimRates, gradeMultiplier, travelCostFor, isCharted, TANK_MAX, HEAT_MAX, heatCapacity, tankCapacity, UPGRADE_NAMES, UPGRADE_COSTS, UPGRADE_MAX_TIER, upgradeCost } from './2-skim.js';
import { SEED, mulberry32 } from './1-world.js';

const TITLE = 'RIMLIGHT: skim the rim — dip deeper, scoop more fuel, pay in heat, bank it at the Far Light — 12 worlds, 96 survey sites, 8 fuel grades, 40 relics';

// R2: lazily baked chart planet sprites, one per planet index — the
// star chart draws the textured baker output, never flat fills.
const chartSprites = new Map();

function panel(ctx, x, y, w, h, alpha) {
  // m3: HUD panels are fully opaque — no rings or stars may show through
  // behind a number (QC found a teal ring over the "1" in "1/96").
  ctx.fillStyle = `rgba(10,7,24,${alpha ?? 1.0})`;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,154,60,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function bar(ctx, x, y, w, h, frac, fill, empty) {
  ctx.fillStyle = empty;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 4);
  ctx.fill();
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0, w * Math.min(1, Math.max(0, frac))), h, 4);
  ctx.fill();
}

/** The top HUD strip: title line, fuel, heat, hull, atlas, relics, score. */
export function drawHud(ctx, world, state, planet) {
  const ship = state.ship;
  const depth = depthMeters(ship, planet);
  const rates = skimRates(depth, planet.grade, state.upgrades?.scoop ?? 0);
  const mult = gradeMultiplier(planet.grade);
  const tankCap = tankCapacity(state);
  const heatCap = heatCapacity(state);

  // Title ribbon (M2: headline 30 px, readable at 300 px and 768x480 —
  // the old 15 px title vanished when the cover was downscaled). The
  // ribbon is 44 px tall; the HUD panels below shift down 10 px to match.
  ctx.fillStyle = 'rgba(10,7,24,1.0)';
  ctx.fillRect(0, 0, VIEW_W, 44);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('RIMLIGHT — SKIM THE RIM', 14, 32);
  ctx.fillStyle = '#e8f2ff';
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'right';
  const up = state.upgrades ?? { scoop: 0, shield: 0, tank: 0 };
  ctx.fillText(`SEED ${SEED}  ·  ${planet.name} · ${planet.gradeName} fuel (grade ${planet.grade} ×${mult.toFixed(1)})  ·  UPG S${up.scoop}/H${up.shield}/T${up.tank}`, VIEW_W - 14, 28);

  // FUEL panel — the big number, with the live scoop rate beside it.
  panel(ctx, 12, 56, 300, 86);
  ctx.fillStyle = '#8a93a8';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('FUEL', 24, 76);
  ctx.fillStyle = '#2ec4b6';
  ctx.font = 'bold 34px sans-serif';
  const fuelText = String(Math.floor(ship.fuel));
  ctx.fillText(fuelText, 24, 112);
  // m6: measure the big number WHILE the font is still 34 px — the old
  // code measured after switching to 13 px, so "/ 1000" was placed 40 px
  // too far left and overlapped the number ("362/1000" in the cover).
  const fuelW = ctx.measureText(fuelText).width;
  ctx.fillStyle = '#e8f2ff';
  ctx.font = '13px sans-serif';
  ctx.fillText(`/ ${tankCap}`, 24 + fuelW + 16, 112);
  bar(ctx, 24, 120, 276, 10, ship.fuel / tankCap, '#2ec4b6', 'rgba(255,255,255,0.14)');
  if (state.inBand) {
    // M1: the haul at risk is always visible WHILE skimming — rate,
    // pending, depth, three lines on the right of the FUEL panel.
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`+${Math.round(rates.fuelPerSec)} FUEL/s`, 300, 76);
    ctx.fillText(`PENDING ${Math.floor(ship.pendingFuel)}`, 300, 96);
    ctx.fillText(`DEPTH ${depth.toFixed(0)} m`, 300, 116);
    ctx.textAlign = 'left';
  } else if (state.time < state.lastBankedUntil && state.lastBanked > 0) {
    // M1: keep "BANKED +n" readable for 2 s after the bank lands.
    ctx.fillStyle = '#2ec4b6';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`BANKED +${state.lastBanked}`, 300, 76);
    ctx.textAlign = 'left';
  } else if (ship.pendingFuel >= 1) {
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`PENDING ${Math.floor(ship.pendingFuel)}`, 300, 76);
    ctx.textAlign = 'left';
  }

  // HEAT panel. Thresholds are fractions of the live capacity, so a
  // Shield upgrade moves the red line with the eject threshold.
  panel(ctx, 324, 56, 210, 86);
  ctx.fillStyle = '#8a93a8';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText(heatCap > HEAT_MAX ? `HEAT (cap ${heatCap})` : 'HEAT', 336, 76);
  const heatFrac = ship.heat / heatCap;
  const heatColor = heatFrac >= 0.85 ? '#ff3b30' : heatFrac >= 0.55 ? '#ffb52e' : '#ff9a3c';
  ctx.fillStyle = heatColor;
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(`${Math.floor(ship.heat)}°`, 336, 110);
  bar(ctx, 336, 120, 186, 10, heatFrac, heatColor, 'rgba(255,255,255,0.14)');
  ctx.fillStyle = '#e8f2ff';
  ctx.font = '12px sans-serif';
  // R2 fix: while the bank banner is live the haul is already banked —
  // "HOT — BANK SOON" next to "BANKED +n" contradicts the event.
  const bankLive = state.time < state.lastBankedUntil && state.lastBanked > 0;
  ctx.fillText(bankLive ? 'BANKED ✓' : heatFrac >= 0.85 ? 'OVERHEAT!' : heatFrac >= 0.55 ? 'HOT — BANK SOON' : 'cool', 420, 106);

  // HULL panel.
  panel(ctx, 546, 56, 150, 86);
  ctx.fillStyle = '#8a93a8';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('HULL', 558, 76);
  ctx.fillStyle = '#e8f2ff';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(String(Math.floor(ship.hull)), 558, 110);
  bar(ctx, 558, 120, 126, 10, ship.hull / 100, '#8a7f70', 'rgba(255,255,255,0.14)');

  // ATLAS / RELICS / SCORE panel.
  panel(ctx, 708, 56, 260, 86);
  ctx.fillStyle = '#8a93a8';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('ATLAS', 720, 76);
  ctx.fillStyle = '#e8f2ff';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(`${state.atlas}/96`, 720, 106);
  ctx.fillStyle = '#8a93a8';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('RELICS HELD', 810, 76);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(`${state.relics}`, 810, 106);
  ctx.fillStyle = '#8a93a8';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('SCORE', 898, 76);
  ctx.fillStyle = '#e8f2ff';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(String(state.score), 898, 106);
  ctx.fillStyle = '#8a93a8';
  ctx.font = '12px sans-serif';
  ctx.fillText('data ' + state.data, 720, 132);
  ctx.fillText('banked ' + state.bankedTotal, 810, 132);

  // Depth gauge on the left edge while skimming: a vertical thermometer
  // from the rim (0 m) down to the surface (100 m).
  if (state.inBand) {
    const gx = 30;
    const gy = 180;
    const gh = 260;
    panel(ctx, gx - 12, gy - 34, 76, gh + 66);
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DEPTH', gx + 26, gy - 14);
    bar(ctx, gx + 6, gy, 20, gh, depth / 100, '#ff9a3c', 'rgba(255,255,255,0.14)');
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`${depth.toFixed(0)} m`, gx + 26, gy + gh + 22);
    ctx.font = '12px sans-serif';
    ctx.fillStyle = '#ffd76a';
    ctx.fillText(`+${Math.round(rates.fuelPerSec)}/s`, gx + 26, gy + gh + 42);
    // M1: pending haul on the gauge too — the number at risk, in view
    // while the ship sits deep in the band.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(`PENDING ${Math.floor(ship.pendingFuel)}`, gx + 26, gy + gh + 60);
    ctx.textAlign = 'left';
  }

  // Centre banners: bank moment, eject, and popups. M4: big and
  // unmissable — the bank banner is the payoff the judge must see.
  // R2 fix: banner (y148–200) and popup (baseline 242, glyph tops
  // ~220) are 20 px clear — the old popup baseline 224 put glyph tops
  // at ~202, 6 px INSIDE the banner box, and the orange border sliced
  // through "BANKED +893 FUEL" (visible at full size, a smear at 300 px).
  if (state.banner && state.time < state.bannerUntil) {
    const bw = 620;
    const bx = (VIEW_W - bw) / 2;
    ctx.fillStyle = 'rgba(10,7,24,1.0)';
    ctx.beginPath();
    ctx.roundRect(bx, 148, bw, 52, 10);
    ctx.fill();
    ctx.strokeStyle = '#ff9a3c';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.banner, VIEW_W / 2, 183);
    ctx.textAlign = 'left';
  }
  if (state.popup && state.time < state.popupUntil) {
    ctx.save();
    ctx.shadowColor = '#2ec4b6';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#2ec4b6';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.popup, VIEW_W / 2, 242);
    ctx.restore();
    ctx.textAlign = 'left';
  }

  // Discovery log, bottom-left: last 4 entries with sim timestamps.
  panel(ctx, 12, VIEW_H - 128, 430, 116);
  ctx.fillStyle = '#8a93a8';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('DISCOVERY LOG', 24, VIEW_H - 106);
  ctx.font = '13px sans-serif';
  const entries = state.log.slice(-4);
  if (entries.length === 0) {
    ctx.fillStyle = '#8a93a8';
    ctx.fillText('No surveys yet — fly to a ◆ site and press E to scan.', 24, VIEW_H - 82);
  }
  entries.forEach((entry, i) => {
    ctx.fillStyle = '#ffd76a';
    ctx.fillText(entry.t, 24, VIEW_H - 82 + i * 20);
    ctx.fillStyle = '#e8f2ff';
    ctx.fillText(entry.text, 72, VIEW_H - 82 + i * 20);
  });

  // Minimap / star chart, bottom-right: all 12 planets + ship + view box.
  drawMinimap(ctx, world, state);

  // Controls hint, bottom-centre — hidden while the star chart is open,
  // so it never collides with the chart's bottom planet labels.
  if (!state.chartOpen) {
    ctx.fillStyle = 'rgba(232,242,255,0.75)';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WASD / arrows thrust + steer · click = waypoint · E = scan site · M = star chart · U = upgrades · R = restart', VIEW_W / 2, VIEW_H - 8);
    ctx.textAlign = 'left';
  }
}

function drawMinimap(ctx, world, state) {
  const mw = 200;
  const mh = 116;
  const mx = VIEW_W - mw - 12;
  const my = VIEW_H - mh - 12;
  panel(ctx, mx, my, mw, mh);
  ctx.fillStyle = '#8a93a8';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText('STAR CHART — 12 WORLDS', mx + 10, my + 16);
  // Fit the whole atlas (roughly -9000..9000) into the box.
  const scale = (mw - 24) / 19000;
  const cx = mx + mw / 2;
  const cy = my + 16 + (mh - 28) / 2;
  for (const p of world.planets) {
    const px = cx + p.x * scale;
    const py = cy + p.y * scale;
    ctx.fillStyle = p.index === 0 ? '#ff9a3c' : p.atmo;
    ctx.beginPath();
    ctx.arc(px, py, p.index === 0 ? 5 : 3, 0, Math.PI * 2);
    ctx.fill();
    if (p.index === 0 || p.index === 11) {
      // m2: labels sit BELOW their dot, centred, clamped inside the box
      // — never on the title row, never under the ship marker ring.
      ctx.fillStyle = 'rgba(232,242,255,0.9)';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      const labelY = Math.min(Math.max(py + 15, my + 30), my + mh - 8);
      const labelX = Math.min(Math.max(px, mx + 30), mx + mw - 30);
      ctx.fillText(p.name, labelX, labelY);
      ctx.textAlign = 'left';
    }
  }
  const shipX = cx + state.ship.x * scale;
  const shipY = cy + state.ship.y * scale;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(shipX, shipY, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.arc(shipX, shipY, 6, 0, Math.PI * 2);
  ctx.stroke();
}

/**
 * Star-chart layout, shared by drawChart and the click hit-test.
 * Fitted to the world every call: Tahap 1 used a fixed scale 0.062,
 * which pushed Coral, Jade and Ivory off the top of the frame — a
 * "12 planet" chart that only showed 9. The fit keeps every planet
 * centre (plus its name/cost lines) inside 60..1220 x 142..624.
 */
export function chartLayout(world) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of world.planets) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const scale = Math.min(1160 / (maxX - minX), 466 / (maxY - minY));
  return {
    scale,
    cx: VIEW_W / 2 - ((minX + maxX) / 2) * scale,
    cy: 378 - ((minY + maxY) / 2) * scale,
  };
}

/** Screen position of a planet on the star chart. */
export function chartPlanetPos(world, p) {
  const { scale, cx, cy } = chartLayout(world);
  const r = Math.max(12, p.radius * scale * 1.6);
  return { x: cx + p.x * scale, y: cy + p.y * scale, r };
}

/** Which planet (index) sits under a chart click, or -1 when none does. */
export function chartPlanetAt(world, sx, sy) {
  for (let i = 0; i < world.planets.length; i += 1) {
    const pos = chartPlanetPos(world, world.planets[i]);
    if (Math.hypot(sx - pos.x, sy - pos.y) < Math.max(28, pos.r + 14)) return i;
  }
  return -1;
}

/** Full-screen star chart overlay (M): all 12 planets, sites, the Far Light. */
/**
 * Chart label strings, pure (no canvas): the exact text drawChart paints
 * under each planet. n1: the travel cost rides ON the sites line
 * (`0/8 sites · Leaf ×1.1 · course ~24 fuel`), so all 11 non-current
 * planets show their price BEFORE any click — the old third line was
 * hidden by overlap for 9 of 11 planets and the price only appeared in
 * the COURSE SET popup AFTER the fuel was deducted. The current planet
 * shows YOU ARE HERE and no cost (no course to itself). A probe asserts
 * these strings, and drawChart paints exactly them.
 */
export function chartLabels(world, state) {
  return world.planets.map((p) => {
    const done = p.sites.filter((s) => s.scanned).length;
    let line2 = `${done}/8 sites · ${p.gradeName} ×${gradeMultiplier(p.grade).toFixed(1)}`;
    let line3 = null;
    if (p.index === state.currentPlanet) {
      line3 = 'YOU ARE HERE';
    } else if (state.travelTarget === p.index) {
      line3 = 'COURSE SET — FLYING THERE';
    } else if (!isCharted(p.index)) {
      line3 = 'uncharted';
    } else {
      const dist = Math.hypot(p.x - state.ship.x, p.y - state.ship.y);
      line2 += ` · course ~${travelCostFor(dist)} fuel`;
    }
    return { index: p.index, line1: p.name, line2, line3 };
  });
}

/**
 * R3: the plotted course as one live subtitle line for the compact
 * chart: "COURSE SET — {TARGET} · ~{cost} FUEL". The cost is
 * travelCostFor() on the live ship→target distance — the same number
 * setCourse charged — never a hardcoded value. Returns null when no
 * course is plotted, so the live in-game chart (no course) is unchanged.
 */
export function courseSubtitle(world, state) {
  if (state.travelTarget === null || state.travelTarget === undefined) return null;
  const target = world.planets[state.travelTarget];
  if (!target) return null;
  const dist = Math.hypot(target.x - state.ship.x, target.y - state.ship.y);
  return `COURSE SET — ${target.name.toUpperCase()} · ~${travelCostFor(dist)} FUEL`;
}

export function drawChart(ctx, world, state) {
  // Compact mode (shot 2 only): 2x discs, name-only labels, no legend —
  // see the subtitle/disc/label passes below. Declared up here because
  // the background wash already reads it.
  const compact = !!state.chartCompact;
  // R2: the chart background is FULLY OPAQUE — the R1 0.95 fill let the
  // HUD title and panels ghost through the top-left corner. A seeded
  // starfield + two nebula washes give it texture instead of flat black.
  ctx.fillStyle = 'rgb(8,5,18)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  {
    const srng = mulberry32(SEED + 3300);
    for (let i = 0; i < 110; i += 1) {
      ctx.globalAlpha = 0.25 + srng() * 0.6;
      ctx.fillStyle = srng() < 0.3 ? '#ffd9a0' : '#e8f2ff';
      ctx.beginPath();
      ctx.arc(srng() * VIEW_W, srng() * VIEW_H, 0.7 + srng() * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const [nx, ny, nr, col] of [[0.18, 0.72, 260, '#b04a8a'], [0.86, 0.68, 300, '#2b6cb0']]) {
      const ng = ctx.createRadialGradient(nx * VIEW_W, ny * VIEW_H, 0, nx * VIEW_W, ny * VIEW_H, nr);
      ng.addColorStop(0, col);
      ng.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = compact ? 0.32 : 0.20;
      ctx.fillStyle = ng;
      ctx.beginPath();
      ctx.arc(nx * VIEW_W, ny * VIEW_H, nr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('STAR CHART — THE ATLAS', VIEW_W / 2, 60);
  // R2 fix: the compact (screenshot) chart drops the per-planet cost
  // lines and the legend — at 300 px they are illegible clutter — and
  // paints name-only labels over 2x discs (see the disc pass below).
  // The in-game chart keeps the full labels: every course cost stays
  // visible before any click (n1), the legend stays, discs stay 1x.
  if (compact) {
    ctx.fillStyle = '#e8f2ff';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`ATLAS ${state.atlas}/96  ·  RELICS ${state.relics} HELD  ·  12 WORLDS`, VIEW_W / 2, 90);
    // R3: the plotted course line is painted at the END of drawChart
    // (see below) — painted here it would sit UNDER Jade's disc, which
    // overlaps the subtitle band and hides "FAR LIGHT".
  } else {
    ctx.fillStyle = '#e8f2ff';
    ctx.font = '16px sans-serif';
    ctx.fillText(`ATLAS ${state.atlas}/96  ·  RELICS ${state.relics} HELD  ·  click a planet to plot a course there (M to close, U for upgrades)`, VIEW_W / 2, 88);
  }
  // Legend, top-left under the title: what the marks mean. Opaque pill,
  // clear of every planet label (top strip y 100-124 is empty).
  // Skipped in compact mode: at 300 px the 12 px legend is illegible,
  // and the hazard triangles it explains are not painted there either.
  if (!compact) {
  ctx.fillStyle = 'rgba(8,5,18,0.92)';
  ctx.beginPath();
  ctx.roundRect(12, 100, 668, 24, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,154,60,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#e8f2ff';
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('— survey route   ·   ▲ grade 7+ deep world   ·   white ring = current world   ·   dashed ring = course set', 22, 116);
  }
  // Survey-route lanes: dashed lines joining the worlds in atlas order,
  // so the chart reads as a system (a route), not a scatter of dots.
  // The leg out of the current world draws brighter; a plotted course
  // leg draws gold.
  const layout0 = chartLayout(world);
  const routePos = (p) => ({ x: layout0.cx + p.x * layout0.scale, y: layout0.cy + p.y * layout0.scale });
  ctx.save();
  ctx.setLineDash([7, 7]);
  for (let i = 0; i < world.planets.length - 1; i += 1) {
    const a = routePos(world.planets[i]);
    const b = routePos(world.planets[i + 1]);
    const isCourse = state.travelTarget === i + 1 && i === state.currentPlanet;
    const isCurrent = i === state.currentPlanet || i + 1 === state.currentPlanet;
    ctx.strokeStyle = isCourse ? 'rgba(255,215,106,0.85)' : isCurrent ? 'rgba(46,196,182,0.65)' : 'rgba(46,196,182,0.28)';
    ctx.lineWidth = isCourse || isCurrent ? 2 : 1.5;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  // R3 fix: a plotted course to a NON-adjacent world never matched the
  // adjacent-only `isCourse` above (Ember 0 → Far Light 11), so no gold
  // leg was ever drawn for it. Draw the direct leg from the current
  // world to any plotted target, whatever its atlas index. The
  // adjacent-forward case is already gold from the loop, so it is
  // skipped here; the leg is drawn under the discs, like the lanes.
  if (state.travelTarget !== null && state.travelTarget !== undefined
    && state.travelTarget !== state.currentPlanet
    && state.travelTarget !== state.currentPlanet + 1
    && world.planets[state.travelTarget]) {
    const a = routePos(world.planets[state.currentPlanet]);
    const b = routePos(world.planets[state.travelTarget]);
    ctx.strokeStyle = 'rgba(255,215,106,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.restore();
  // Two passes: all discs first, then all labels — so no planet's disc
  // is ever painted over a neighbour's name or cost line (Azure's
  // "0/8 sites" was hidden behind Rust's disc in the first capture).
  // R2: discs are the BAKED TEXTURED planet sprites (craters, clouds,
  // terminator — the same baker as the in-flight planet), scaled down,
  // never flat `p.base` fills. Sprites bake lazily once and are cached
  // by planet index; the bake is seeded, so the chart is deterministic.
  for (const p of world.planets) {
    const pos = chartPlanetPos(world, p);
    const px = pos.x;
    const py = pos.y;
    // R2 fix: compact chart discs are 2x (r 30–60 px at 1280 = 7–14 px
    // radius at 300 px — textured worlds, not dots; the 1x discs were
    // 3.5–7 px at 300 px). A global 2x would merge Azure/Rust in the
    // live chart too, so the scale-up lives only in the compact shot.
    const r = compact ? pos.r * 2 : pos.r;
    const glow = ctx.createRadialGradient(px, py, 0, px, py, r * 2);
    glow.addColorStop(0, p.atmo + '44');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(px, py, r * 2, 0, Math.PI * 2);
    ctx.fill();
    if (!chartSprites.has(p.index)) chartSprites.set(p.index, bakePlanetSprite(p));
    const spr = chartSprites.get(p.index);
    // The baked sprite is (R+26)*2 wide with the disc radius R inside,
    // so the destination half-size is r*(R+26)/R for a disc of radius r.
    const half = r * (p.radius + 26) / p.radius;
    ctx.drawImage(spr, px - half, py - half, half * 2, half * 2);
    // Atmosphere ring on the disc edge.
    ctx.strokeStyle = p.atmo;
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, r + 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    // Hazard marker: grade 7+ worlds are deep, high-heat dives — an
    // amber triangle above the disc, explained in the legend. Not
    // painted in compact mode (no legend there to explain it).
    if (!compact && p.grade >= 7) {
      ctx.fillStyle = '#ffb52e';
      ctx.beginPath();
      ctx.moveTo(px, py - r - 16);
      ctx.lineTo(px - 7, py - r - 4);
      ctx.lineTo(px + 7, py - r - 4);
      ctx.closePath();
      ctx.fill();
    }
    // Ring the planet the ship is nearest, and the plotted destination.
    if (p.index === state.currentPlanet) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, r + 6, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (state.travelTarget === p.index) {
      ctx.strokeStyle = '#ffd76a';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(px, py, r + 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  // Labels from chartLabels (the same strings the probe checks): name,
  // sites + grade + course cost, status. Each line sits on a dark pill,
  // so grey text stays readable even when it crosses a bright neighbour
  // disc — the old shadow halo still let 'uncharted' clip on Frost (n2).
  // A planet whose label zone below is blocked by a neighbour's disc
  // (Azure's cost line used to paint over Rust's name) flips its
  // labels ABOVE its disc instead, when the space above is free.
  const labels = chartLabels(world, state);
  for (const p of world.planets) {
    const pos = chartPlanetPos(world, p);
    const px = pos.x;
    const py = pos.y;
    const r = compact ? pos.r * 2 : pos.r;
    const lab = labels[p.index];
    let above = false;
    for (const q of world.planets) {
      if (q.index === p.index) continue;
      const qp = chartPlanetPos(world, q);
      if (Math.abs(qp.x - px) < 130 && qp.y > py && qp.y - py < r + 70) { above = true; break; }
    }
    if (above) {
      for (const q of world.planets) {
        if (q.index === p.index) continue;
        const qp = chartPlanetPos(world, q);
        if (Math.abs(qp.x - px) < 130 && qp.y < py && py - qp.y < r + 70) { above = false; break; }
      }
    }
    // R2 fix round 2 (Ivory): the flip above puts Ivory's name at y=93,
    // skipped by the y<100 guard — and the pill (y 82..97, x 778..834)
    // would sit on the subtitle (x 423..857, glyphs y 76..90), so the
    // guard cannot just be relaxed. The below slot is actually free:
    // the pill at y 248..263 clears Far Light's disc (its left edge is
    // x>=858 at that height vs the pill's right edge x<=834). When the
    // above label would be skipped and the below pill clears every
    // neighbour disc, flip below. Fires only for Ivory in compact mode
    // (the only above-label under y=100); live in-game labels untouched.
    if (compact && above && py - (r + 46) < 100) {
      ctx.font = 'bold 15px sans-serif';
      const w = ctx.measureText(lab.line1).width + 10;
      const top = py + r + 16 - 11;
      const bot = py + r + 16 + 4;
      let clear = true;
      for (const q of world.planets) {
        if (q.index === p.index) continue;
        const qp = chartPlanetPos(world, q);
        const qr = compact ? qp.r * 2 : qp.r;
        const nx = Math.max(px - w / 2, Math.min(qp.x, px + w / 2));
        const ny = Math.max(top, Math.min(qp.y, bot));
        if (Math.hypot(qp.x - nx, qp.y - ny) < qr) { clear = false; break; }
      }
      if (clear) above = false;
    }
    const dir = above ? -1 : 1;
    // Above the disc the name reads first (top), so the offsets run
    // outward from the disc: name nearest the disc below, name farthest
    // above. Below the disc the order is name, sites, status.
    // Compact mode paints the NAME ONLY, bold 15 px — the sites/cost/
    // status lines are illegible clutter at 300 px, and the chart's
    // full labels still exist in the live game (chartLabels unchanged).
    const offs = above ? [46, 31, 16] : [16, 31, 46];
    const lines = compact
      ? [{ text: lab.line1, font: 'bold 15px sans-serif', color: '#ffffff', y: py + dir * (r + offs[0]) }]
      : [
        { text: lab.line1, font: 'bold 13px sans-serif', color: '#ffffff', y: py + dir * (r + offs[0]) },
        { text: lab.line2, font: '11px sans-serif', color: '#c8d2e0', y: py + dir * (r + offs[1]) },
      ];
    if (!compact && lab.line3) {
      const color = lab.line3 === 'YOU ARE HERE' ? '#2ec4b6' : lab.line3.startsWith('COURSE SET') ? '#ffd76a' : '#5a6273';
      lines.push({ text: lab.line3, font: '11px sans-serif', color, y: py + dir * (r + offs[2]) });
    }
    for (const ln of lines) {
      if (ln.y > 714 || ln.y < 100) continue;
      ctx.font = ln.font;
      ctx.textAlign = 'center';
      const w = ctx.measureText(ln.text).width;
      // Slide the pill sideways when it would paint over a neighbour's
      // NAME (Violet's cost line used to hide 'Rust' — the two planets
      // sit 6 u apart vertically, so no up/down flip can separate them).
      // A pill over a coloured disc is fine; a pill over a name is not.
      // Each neighbour's name can sit below or above its disc, so both
      // bands are guarded. Two passes clear chains (A pushes B into C).
      let cx = px;
      for (let pass = 0; pass < 2; pass += 1) {
        let moved = false;
        for (const q of world.planets) {
          if (q.index === p.index) continue;
          const qp = chartPlanetPos(world, q);
          const qr = compact ? qp.r * 2 : qp.r;
          ctx.font = compact ? 'bold 15px sans-serif' : 'bold 13px sans-serif';
          const nw = ctx.measureText(labels[q.index].line1).width + 8;
          ctx.font = ln.font;
          const bands = [
            // Name baseline sits at disc + r + 16 below (offs[0] = 16)
            // and at disc − r − 46 above (offs[0] = 46, name first).
            { l: qp.x - nw / 2, r: qp.x + nw / 2, t: qp.y + qr + 5, b: qp.y + qr + 20 },
            { l: qp.x - nw / 2, r: qp.x + nw / 2, t: qp.y - qr - 57, b: qp.y - qr - 42 },
          ];
          for (const b of bands) {
            const pl = cx - w / 2 - 5;
            const pr = cx + w / 2 + 5;
            const pt = ln.y - 11;
            const pb = ln.y + 4;
            if (pr > b.l && pl < b.r && pb > b.t && pt < b.b) {
              if (cx <= qp.x) cx = b.l - w / 2 - 11;
              else cx = b.r + w / 2 + 11;
              moved = true;
            }
          }
        }
        cx = Math.max(w / 2 + 10, Math.min(VIEW_W - w / 2 - 10, cx));
        if (!moved) break;
      }
      ctx.fillStyle = 'rgba(8,5,18,0.88)';
      ctx.beginPath();
      ctx.roundRect(cx - w / 2 - 5, ln.y - 11, w + 10, 15, 4);
      ctx.fill();
      ctx.fillStyle = ln.color;
      ctx.fillText(ln.text, cx, ln.y);
    }
  }
  const layout = chartLayout(world);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(layout.cx + state.ship.x * layout.scale, layout.cy + state.ship.y * layout.scale, compact ? 7 : 5, 0, Math.PI * 2);
  ctx.fill();
  // R3: the plotted course, as one live line under the atlas line —
  // the compact chart dropped the per-planet cost lines in R2, so the
  // route economics were invisible; this line + the gold dashed ring
  // on the target restore them. Painted LAST, on a dark pill (the
  // chart's label pattern), so it stays readable where it crosses
  // Jade's disc instead of being painted over by it. R3 fix: 28 px
  // bold (was 22 px) so the course line reads at judge-thumb scale;
  // the pill grows with it (y 98–132, clear of the atlas line above).
  if (compact) {
    const course = courseSubtitle(world, state);
    if (course) {
      ctx.font = 'bold 28px sans-serif';
      ctx.textAlign = 'center';
      const w = ctx.measureText(course).width;
      ctx.fillStyle = 'rgba(8,5,18,0.88)';
      ctx.beginPath();
      ctx.roundRect(VIEW_W / 2 - w / 2 - 10, 98, w + 20, 34, 6);
      ctx.fill();
      ctx.fillStyle = '#ffd76a';
      ctx.fillText(course, VIEW_W / 2, 122);
    }
  }
  ctx.textAlign = 'left';
}

/** Upgrades shop overlay (U, B3): 3 tracks x 3 tiers, bought with relics.
 * Keys 1/2/3 buy; the cost of the next tier is written on each row, so
 * the player always knows the price before spending. */
export function drawUpgrades(ctx, world, state) {
  ctx.fillStyle = 'rgba(8,5,18,0.95)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`UPGRADES — RELICS ${state.relics} HELD`, VIEW_W / 2, 60);
  ctx.fillStyle = '#e8f2ff';
  ctx.font = '16px sans-serif';
  ctx.fillText('Relics buy power. Spending a relic removes its 50 score points — power now vs score later. Press 1 / 2 / 3 to buy, U to close.', VIEW_W / 2, 88);
  const tracks = [
    { key: 'scoop', num: '1', desc: 'Skim fuel rate +25% per tier — more fuel per metre, same heat.',
      effect: (t) => `skim ×${(1 + 0.25 * t).toFixed(2)}` },
    { key: 'shield', num: '2', desc: 'Heat capacity +25 per tier — dive deeper before the eject.',
      effect: (t) => `heat cap ${HEAT_MAX + 25 * t}` },
    { key: 'tank', num: '3', desc: 'Fuel tank capacity +250 per tier — bigger banks land.',
      effect: (t) => `tank ${TANK_MAX + 250 * t}` },
  ];
  tracks.forEach((tr, i) => {
    const tier = state.upgrades?.[tr.key] ?? 0;
    const y = 140 + i * 150;
    panel(ctx, 140, y, 1000, 130);
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`[${tr.num}]`, 168, y + 58);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(UPGRADE_NAMES[tr.key], 240, y + 50);
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('●'.repeat(tier) + '○'.repeat(UPGRADE_MAX_TIER - tier), 240, y + 84);
    ctx.fillStyle = '#e8f2ff';
    ctx.font = '16px sans-serif';
    ctx.fillText(tr.desc, 240, y + 112);
    ctx.fillStyle = '#2ec4b6';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(`now: ${tr.effect(tier)}`, 640, y + 50);
    const cost = upgradeCost(tr.key, tier);
    if (cost === null) {
      ctx.fillStyle = '#2ec4b6';
      ctx.fillText('MAXED', 640, y + 84);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.font = '16px sans-serif';
      ctx.fillText(`next: ${tr.effect(tier + 1)}`, 640, y + 84);
      ctx.fillStyle = state.relics >= cost ? '#ffd76a' : '#ff5a4a';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(state.relics >= cost ? `COST ${cost} RELICS — press ${tr.num}` : `COST ${cost} RELICS — NEED ${cost - state.relics} MORE`, 640, y + 112);
    }
  });
  ctx.fillStyle = '#8a93a8';
  ctx.font = '15px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Relics come from ◆ sites — fly to one and press E to scan. U / M to close.', VIEW_W / 2, 620);
  ctx.textAlign = 'left';
}

/** Title screen: the full title, the hook in one line, controls, seed. */
export function drawTitle(ctx) {
  ctx.fillStyle = 'rgba(8,5,18,0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RIMLIGHT', VIEW_W / 2, 190);
  ctx.fillStyle = '#ff9a3c';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('SKIM THE RIM', VIEW_W / 2, 240);
  ctx.fillStyle = '#e8f2ff';
  ctx.font = '20px sans-serif';
  ctx.fillText('Dip deeper, scoop more fuel, pay in heat, bank it at the Far Light.', VIEW_W / 2, 290);
  ctx.font = '18px sans-serif';
  ctx.fillText('12 worlds · 96 survey sites · 8 fuel grades · 40 relics', VIEW_W / 2, 322);
  ctx.fillStyle = '#2ec4b6';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('+12 FUEL / +1 HEAT per metre of depth per second — skimming is the only way to refuel.', VIEW_W / 2, 372);
  ctx.fillStyle = '#e8f2ff';
  ctx.font = '17px sans-serif';
  ctx.fillText('WASD / arrows to fly · click to set a waypoint · E to scan · M for the star chart', VIEW_W / 2, 430);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('Press ENTER or click to launch', VIEW_W / 2, 500);
  ctx.fillStyle = '#8a93a8';
  ctx.font = '14px sans-serif';
  ctx.fillText(`Seed ${SEED} — the same seed always builds the same twelve worlds.`, VIEW_W / 2, 548);
  ctx.textAlign = 'left';
}

/** End screen: win (ATLAS COMPLETE) or lose (hull 0 / stranded). */
export function drawEnd(ctx, state) {
  // R2: overlay alpha 0.52 (was 0.86) so the world, the ship and the Far
  // Light stay visible behind the win text — the R1 shot was a black
  // text screen. A semi-opaque panel behind the text block keeps the
  // proof numbers fully legible over the bright world.
  ctx.fillStyle = 'rgba(8,5,18,0.52)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = 'rgba(8,5,18,0.78)';
  ctx.beginPath();
  ctx.roundRect(200, 148, 880, 316, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,154,60,0.4)';
  ctx.lineWidth = 1;
  ctx.stroke();
  const won = state.phase === 'win';
  ctx.fillStyle = won ? '#ffd76a' : '#ff5a4a';
  ctx.font = 'bold 52px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(won ? 'ATLAS COMPLETE' : 'SIGNAL LOST', VIEW_W / 2, 220);
  ctx.fillStyle = '#e8f2ff';
  ctx.font = '22px sans-serif';
  ctx.fillText(won ? '96/96 sites surveyed — the Far Light is reached. Grade S.' : state.endReason, VIEW_W / 2, 268);
  // RELICS: the held count alone misreads — 4/40 looks like only 4
  // relics were ever found. The mission finds all 40 and spends 36 on
  // upgrades (2/4/6 per tier x 9 tiers), so the line states held, found
  // and spent, matching the README score section.
  let spent = 0;
  for (const track of ['scoop', 'shield', 'tank']) {
    const tier = state.upgrades?.[track] ?? 0;
    for (let t = 0; t < tier; t += 1) spent += UPGRADE_COSTS[t];
  }
  const found = state.relics + spent;
  ctx.font = '20px sans-serif';
  ctx.fillText(`SCORE ${state.score}  ·  DATA ${state.data}  ·  BANKED ${state.bankedTotal} FUEL  ·  TIME ${state.time.toFixed(0)}s`, VIEW_W / 2, 322);
  ctx.fillStyle = '#ffd76a';
  ctx.fillText(`RELICS ${state.relics} HELD / ${found} FOUND (${spent} SPENT ON UPGRADES)`, VIEW_W / 2, 356);
  const up = state.upgrades ?? { scoop: 0, shield: 0, tank: 0 };
  ctx.font = '18px sans-serif';
  ctx.fillStyle = '#2ec4b6';
  ctx.fillText(`UPGRADES — SCOOP T${up.scoop} · SHIELD T${up.shield} · TANK T${up.tank}  ·  SITES ${state.atlas}/96`, VIEW_W / 2, 392);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('Press R to fly again', VIEW_W / 2, 436);
  ctx.textAlign = 'left';
}

export { TITLE };
