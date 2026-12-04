// 1-world.js — seeded world generation for RIMLIGHT.
//
// Everything in the world comes from one seed (20261204) through mulberry32.
// No Date.now(), no Math.random() anywhere in this file: the same seed always
// builds the same 12 planets, the same 96 sites, the same 40 relics, the same
// stars, nebulae and asteroids. The probe in probes/ hashes this output and
// checks two runs agree byte for byte.

export const SEED = 20261204;

// The twelve worlds of the atlas. Grade numbers repeat on purpose: there are
// 8 fuel grades across 12 planets. Ember (index 0) is the Tahap 1 planet —
// the one the ship starts beside and the one the cover shot skims.
export const PLANET_TABLE = [
  { name: 'Ember',    grade: 1, gradeName: 'Cinder', base: '#c1440e', deep: '#5e1a08', atmo: '#ff9a3c', glow: '#ff6a1a' },
  { name: 'Verdant',  grade: 2, gradeName: 'Leaf',   base: '#3f7d44', deep: '#17351d', atmo: '#7ddc8a', glow: '#4caf6d' },
  { name: 'Azure',   grade: 3, gradeName: 'Tide',   base: '#2b6cb0', deep: '#12294d', atmo: '#6ec6ff', glow: '#2ec4b6' },
  { name: 'Rust',     grade: 4, gradeName: 'Ochre',  base: '#a85b2a', deep: '#4a2410', atmo: '#e8a34c', glow: '#d97b2b' },
  { name: 'Violet',   grade: 5, gradeName: 'Bloom',  base: '#7b4bb3', deep: '#2e1747', atmo: '#c58cff', glow: '#b04a8a' },
  { name: 'Frost',    grade: 6, gradeName: 'Glint',  base: '#9fc4d8', deep: '#33505e', atmo: '#dff2ff', glow: '#a8d8ea' },
  { name: 'Amber',    grade: 7, gradeName: 'Honey',  base: '#c9922e', deep: '#4d3408', atmo: '#ffd76a', glow: '#ffb52e' },
  { name: 'Obsidian', grade: 8, gradeName: 'Coal',   base: '#4a4a55', deep: '#14141c', atmo: '#b9b9d6', glow: '#8a8aa8' },
  { name: 'Coral',    grade: 1, gradeName: 'Reef',   base: '#d96a6a', deep: '#571f24', atmo: '#ff9d9d', glow: '#ff7a6a' },
  { name: 'Jade',     grade: 2, gradeName: 'Moss',   base: '#3d8a6d', deep: '#123527', atmo: '#7fe0b2', glow: '#2ec4b6' },
  { name: 'Ivory',    grade: 3, gradeName: 'Pearl',  base: '#d8d2c0', deep: '#5e5747', atmo: '#fff6dd', glow: '#e8e0c8' },
  { name: 'Far Light',grade: 8, gradeName: 'Dawn',   base: '#e8b64c', deep: '#6b4a12', atmo: '#fff3c4', glow: '#ff9a3c' },
];

// The eight survey-site features on every planet, in ring order.
export const SITE_FEATURES = ['Shelf', 'Vent', 'Ridge', 'Basin', 'Reach', 'Flats', 'Spire', 'Hollow'];

// How far the visible atmosphere band reaches past a planet's surface, in
// world units. Depth in metres maps linearly across this band: 0 m at the
// outer edge, 100 m at the surface (see 2-skim.js).
export const ATMO_THICKNESS = 280;

/** mulberry32 — small fast seeded PRNG. `seed` is a 32-bit integer. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a 32-bit hash of a string, returned as 8 hex digits. */
export function fnv1a(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

/**
 * Build the whole world from `seed`. Returns planets (with sites and relic
 * flags), three parallax star layers, nebula blobs, asteroids near Ember,
 * and drifting debris — plus a hash of the generated content for the
 * determinism probe.
 */
export function generateWorld(seed) {
  const rng = mulberry32(seed);
  const planets = [];
  for (let i = 0; i < PLANET_TABLE.length; i += 1) {
    const def = PLANET_TABLE[i];
    let x = 0;
    let y = 0;
    let radius = 420;
    if (i === 0) {
      // Ember sits at the origin: the Tahap 1 stage.
      x = 0;
      y = 0;
      radius = 420;
    } else {
      const angle = (i / PLANET_TABLE.length) * Math.PI * 2 + (rng() - 0.5) * 0.35;
      const dist = 2600 + i * 620 + rng() * 320;
      x = Math.cos(angle) * dist;
      y = Math.sin(angle) * dist;
      radius = 260 + Math.floor(rng() * 260);
    }
    const sites = [];
    for (let s = 0; s < 8; s += 1) {
      const angle = (s / 8) * Math.PI * 2 + (rng() - 0.5) * 0.3;
      const orbit = radius + ATMO_THICKNESS + 90 + rng() * 60;
      sites.push({
        index: s,
        name: `${def.name} ${SITE_FEATURES[s]}`,
        angle,
        x: x + Math.cos(angle) * orbit,
        y: y + Math.sin(angle) * orbit,
        data: 100 + s * 8 + Math.floor(rng() * 20),
        scanned: false,
        relic: false,
      });
    }
    // Seeded surface texture: craters and cloud bands baked at render time.
    const craters = [];
    const craterCount = 9 + Math.floor(rng() * 6);
    for (let c = 0; c < craterCount; c += 1) {
      craters.push({
        a: rng() * Math.PI * 2,
        d: rng() * 0.72,
        r: 0.05 + rng() * 0.11,
      });
    }
    const clouds = [];
    for (let c = 0; c < 5; c += 1) {
      clouds.push({ y: -0.7 + c * 0.32 + (rng() - 0.5) * 0.1, w: 0.5 + rng() * 0.8, a: 0.10 + rng() * 0.12 });
    }
    planets.push({
      index: i, name: def.name, grade: def.grade, gradeName: def.gradeName,
      base: def.base, deep: def.deep, atmo: def.atmo, glow: def.glow,
      x, y, radius, sites, craters, clouds,
    });
  }

  // 40 relics hidden on 40 of the 96 sites, seeded — Ember always holds
  // at least 3 so the Tahap 1 stage can pay out relics (this seed gives
  // Ember 4; the shuffle below only ever adds, never removes, below 3).
  const allSites = [];
  for (const p of planets) for (const s of p.sites) allSites.push(s);
  for (let i = allSites.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = allSites[i];
    allSites[i] = allSites[j];
    allSites[j] = tmp;
  }
  for (let i = 0; i < 40; i += 1) allSites[i].relic = true;
  let emberRelics = planets[0].sites.filter((s) => s.relic).length;
  for (let s = 0; emberRelics < 3 && s < 8; s += 1) {
    if (!planets[0].sites[s].relic) {
      planets[0].sites[s].relic = true;
      emberRelics += 1;
      // Keep the total at exactly 40: take one relic off a far planet.
      for (const p of planets.slice(1)) {
        const donor = p.sites.find((site) => site.relic);
        if (donor) { donor.relic = false; break; }
      }
    }
  }

  // Three parallax star layers across a 4000x4000 field around the origin.
  const starLayers = [];
  const layerCounts = [90, 70, 50];
  for (let layer = 0; layer < 3; layer += 1) {
    const stars = [];
    for (let i = 0; i < layerCounts[layer]; i += 1) {
      stars.push({
        x: (rng() - 0.5) * 4000,
        y: (rng() - 0.5) * 4000,
        r: 0.8 + rng() * 1.9,
        tw: rng() * Math.PI * 2,
        warm: rng() < 0.3,
      });
    }
    starLayers.push(stars);
  }

  // Nebula blobs: layered magenta / orange / teal wash, seeded positions.
  const nebulae = [];
  const nebulaColors = ['#b04a8a', '#ff9a3c', '#2ec4b6', '#6a3fb5', '#c1440e', '#2b6cb0'];
  for (let i = 0; i < 6; i += 1) {
    nebulae.push({
      x: (rng() - 0.5) * 5200,
      y: (rng() - 0.5) * 3800,
      r: 520 + rng() * 620,
      color: pick(rng, nebulaColors),
      a: 0.15 + rng() * 0.11,
    });
  }

  // Asteroid / debris field around Ember: 24 lumpy rocks, each with its own
  // seeded blob outline, craters, spin rate and drift.
  const asteroids = [];
  for (let i = 0; i < 24; i += 1) {
    const angle = rng() * Math.PI * 2;
    const dist = 700 + rng() * 1900;
    const points = [];
    const n = 7 + Math.floor(rng() * 3);
    for (let k = 0; k < n; k += 1) points.push(0.72 + rng() * 0.5);
    const craters = [];
    const nc = 3 + Math.floor(rng() * 3);
    for (let c = 0; c < nc; c += 1) craters.push({ a: rng() * Math.PI * 2, d: rng() * 0.55, r: 0.10 + rng() * 0.14 });
    asteroids.push({
      x: Math.cos(angle) * dist,
      y: Math.sin(angle) * dist,
      r: 14 + rng() * 46,
      points,
      craters,
      spin: (rng() - 0.5) * 0.25,
      phase: rng() * Math.PI * 2,
      shade: 0.75 + rng() * 0.4,
    });
  }

  // Fine drifting debris sparkles near the stage.
  const debris = [];
  for (let i = 0; i < 42; i += 1) {
    debris.push({
      x: (rng() - 0.5) * 3200,
      y: (rng() - 0.5) * 2400,
      r: 1 + rng() * 1.6,
      drift: 4 + rng() * 10,
      ph: rng() * Math.PI * 2,
    });
  }

  const content = { planets, starLayers, nebulae, asteroids, debris };
  const hash = fnv1a(JSON.stringify(content));
  return { seed, ...content, hash };
}

/** Fresh play state for a world. Ship starts beside Ember, tank part-full. */
export function createInitialState(world) {
  return {
    time: 0,
    ship: {
      x: 950, y: -380, vx: 0, vy: 0, angle: Math.PI * 0.78,
      fuel: 400, pendingFuel: 0, heat: 0, hull: 100,
    },
    bankedTotal: 0,
    data: 0,
    relics: 0,
    score: 0,
    atlas: 0,
    inBand: false,
    wasInBand: false,
    ejectCooldown: 0,
    log: [],
    banner: null,
    bannerUntil: 0,
    popup: null,
    popupUntil: 0,
    // Tahap 2 — travel + bank flash (M1): which planet the ship is
    // nearest (drives skim/scan/render/HUD), the plotted destination,
    // and the last banked haul kept readable for 2 s after the bank.
    currentPlanet: 0,
    travelTarget: null,
    travelWaypoint: null,
    lastBanked: 0,
    lastBankedUntil: 0,
    trail: [],
    waypoint: null,
    chartOpen: false,
    phase: 'play',
    grade: null,
    endReason: '',
    scans: 0,
    // Tahap 3 — station-keeping (N1): set by main.js each tick when the
    // ship is idle (no keys, no waypoint); flyStep holds position then.
    stationKeep: false,
    stationKeeping: false,
    // Tahap 3 — surface collision: seconds until the next graze can
    // damage the hull, and the running count of grazes.
    collisionCooldown: 0,
    collisions: 0,
    // Tahap 3 — upgrades (B3): tiers 0-3 per track, bought with relics.
    upgrades: { scoop: 0, shield: 0, tank: 0 },
    // Tahap 3 — upgrades overlay (U): the shop screen.
    upgradesOpen: false,
  };
}
