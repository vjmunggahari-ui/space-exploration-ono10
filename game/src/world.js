// world.js — builds the star sector from one seed: six named planets, two
// anomaly sites, two helium caches, the starfield and the nebulae.
// Also creates the fresh game state every run (and every screenshot) starts from.
import { CONFIG } from './config.js';
import { mulberry32, rangeRandom, intRandom } from './random.js';

// Original bodies, each a place worth flying to. he3 is the Helium-3 a survey
// brings home; relic marks the two sites that hide a Precursor relic.
const BODY_DEFS = [
  {
    id: 'ember-vey', name: 'EMBER VEY', kind: 'planet', radius: 64,
    colors: ['#ff9a3d', '#c33d12', '#7a1e05'], he3: 90, relic: false,
    blurb: 'a scorched ember world, its dunes glassed by an old flare',
  },
  {
    id: 'thalassa-veil', name: 'THALASSA VEIL', kind: 'planet', radius: 58,
    colors: ['#3dc8ff', '#0e6fb8', '#062f52'], he3: 110, relic: false,
    blurb: 'one unbroken ocean under a thin veil of cloud',
  },
  {
    id: 'kestrels-ring', name: "KESTREL'S RING", kind: 'planet', radius: 72,
    colors: ['#ffd97a', '#c98f2e', '#7a4d12'], he3: 70, relic: false, ringed: true,
    blurb: 'a ringed giant whose shepherd moons herd bright ice',
  },
  {
    id: 'marrowdrift', name: 'MARROWDRIFT', kind: 'planet', radius: 46,
    colors: ['#bfefff', '#5fa8c9', '#274b63'], he3: 120, relic: false,
    blurb: 'a drifting field of blue icebergs, rich in trapped gas',
  },
  {
    id: 'cinder-hollow', name: 'CINDER HOLLOW', kind: 'planet', radius: 56,
    colors: ['#ff5a3c', '#8f1d0e', '#3d0a05'], he3: 60, relic: false,
    blurb: 'a volcanic world that breathes through a hundred vents',
  },
  {
    id: 'aurelia-shallows', name: 'AURELIA SHALLOWS', kind: 'planet', radius: 60,
    colors: ['#ffe9a8', '#d9a441', '#6b4d16'], he3: 100, relic: false,
    blurb: 'golden shallows where aurorae pool like spilled light',
  },
  {
    id: 'hollow-lantern', name: 'HOLLOW LANTERN', kind: 'station', radius: 34,
    colors: ['#ffb347', '#8a6d3b', '#3a2c14'], he3: 40, relic: true,
    blurb: 'a derelict survey station, its lantern still turning',
  },
  {
    id: 'pale-choir', name: 'PALE CHOIR', kind: 'anomaly', radius: 30,
    colors: ['#d9a7ff', '#7a3dc9', '#2e1048'], he3: 50, relic: true,
    blurb: 'a signal that sings in prime numbers, source unknown',
  },
];

const NEBULA_COLORS = ['#1c2f6e', '#4b1c6e', '#0e4b4b', '#6e1c2f', '#274b1c', '#3d2f6e'];

function distanceBetween(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

// Place bodies around the sector centre on spread-out bearings so no two
// targets crowd each other and every route is a real choice.
export function createSector(seed) {
  const rng = mulberry32(seed);
  const cx = CONFIG.sectorWidth / 2;
  const cy = CONFIG.sectorHeight / 2;
  const bodies = [];
  const placed = [];
  for (let i = 0; i < BODY_DEFS.length; i++) {
    const def = BODY_DEFS[i];
    let x = cx;
    let y = cy;
    let tries = 0;
    do {
      const angle = (i / BODY_DEFS.length) * Math.PI * 2 + rangeRandom(rng, -0.35, 0.35);
      const radius = rangeRandom(rng, 380, 980);
      x = cx + Math.cos(angle) * radius;
      y = cy + Math.sin(angle) * radius * 0.78;
      x = Math.max(140, Math.min(CONFIG.sectorWidth - 140, x));
      y = Math.max(140, Math.min(CONFIG.sectorHeight - 140, y));
      tries++;
    } while (
      tries < 60 &&
      placed.some((p) => distanceBetween(x, y, p.x, p.y) < 360)
    );
    placed.push({ x, y });
    const craters = [];
    const craterCount = def.kind === 'planet' ? intRandom(rng, 4, 8) : 0;
    for (let c = 0; c < craterCount; c++) {
      craters.push({
        x: rangeRandom(rng, -0.55, 0.55),
        y: rangeRandom(rng, -0.55, 0.55),
        r: rangeRandom(rng, 0.08, 0.2),
      });
    }
    bodies.push({
      ...def,
      x,
      y,
      craters,
      charted: false,
      revealed: false,
    });
  }

  const caches = [];
  for (let i = 0; i < 2; i++) {
    caches.push({
      id: `helium-cache-${i + 1}`,
      name: 'HELIUM CACHE',
      x: rangeRandom(rng, 200, CONFIG.sectorWidth - 200),
      y: rangeRandom(rng, 200, CONFIG.sectorHeight - 200),
      collected: false,
    });
  }

  const stars = [];
  for (let i = 0; i < 260; i++) {
    stars.push({
      x: rangeRandom(rng, 0, CONFIG.sectorWidth),
      y: rangeRandom(rng, 0, CONFIG.sectorHeight),
      layer: intRandom(rng, 0, 2),
      size: rangeRandom(rng, 0.6, 2.2),
      phase: rangeRandom(rng, 0, Math.PI * 2),
    });
  }

  const nebulae = [];
  for (let i = 0; i < 6; i++) {
    nebulae.push({
      x: rangeRandom(rng, 0, CONFIG.sectorWidth),
      y: rangeRandom(rng, 0, CONFIG.sectorHeight),
      r: rangeRandom(rng, 260, 520),
      color: NEBULA_COLORS[i % NEBULA_COLORS.length],
    });
  }

  // Drifting rock hazards: a shortcut through the belt is fast but a hull
  // scrape costs fuel, so the safe lane and the fast lane are different
  // routes. Positions are a pure function of the step count, so the belt
  // is deterministic from the seed.
  const asteroids = [];
  for (let i = 0; i < CONFIG.asteroidCount; i++) {
    asteroids.push({
      x: rangeRandom(rng, 150, CONFIG.sectorWidth - 150),
      y: rangeRandom(rng, 150, CONFIG.sectorHeight - 150),
      vx: rangeRandom(rng, -14, 14),
      vy: rangeRandom(rng, -10, 10),
      r: rangeRandom(rng, 14, 26),
    });
  }

  return { seed, bodies, caches, stars, nebulae, asteroids };
}

export function createShip() {
  return {
    x: CONFIG.sectorWidth / 2,
    y: CONFIG.sectorHeight / 2 + 260,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    thrusting: false,
  };
}

// A fresh game: title screen, full tanks, an empty log, nothing charted.
export function createGame(seed) {
  const sector = createSector(seed);
  const state = {
    seed,
    step: 0,
    screen: 'title',
    sector,
    ship: createShip(),
    fuel: CONFIG.fuelMax,
    he3: 0,
    relics: 0,
    relicsTotal: sector.bodies.filter((b) => b.relic).length,
    chartedCount: 0,
    log: [],
    scan: null,
    surveyTargetId: null,
    surveyProgress: 0,
    asteroidCooldown: 0,
    endReason: null,
    score: 0,
  };
  addLogLine(state, 'Launch from Meridian Gate — sector chart 0/8, tanks full.');
  return state;
}

export function addLogLine(state, text) {
  const totalSeconds = Math.floor(state.step * CONFIG.stepDt);
  const mm = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const ss = String(totalSeconds % 60).padStart(2, '0');
  state.log.push({ t: `T+${mm}:${ss}`, text });
  if (state.log.length > 40) state.log.shift();
}

export function missionClock(state) {
  return Math.floor(state.step * CONFIG.stepDt);
}

export function formatClock(totalSeconds) {
  const mm = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const ss = String(totalSeconds % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function computeScore(state) {
  return (
    state.he3 +
    state.relics * CONFIG.relicScore +
    state.chartedCount * CONFIG.chartScore -
    missionClock(state)
  );
}
