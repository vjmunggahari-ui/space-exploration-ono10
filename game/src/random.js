// random.js — small seeded RNG (mulberry32) so the sector, the autopilot
// screenshots and every test run reproduce byte-for-byte from one seed.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rangeRandom(rng, min, max) {
  return min + rng() * (max - min);
}

export function intRandom(rng, min, max) {
  return Math.floor(rangeRandom(rng, min, max + 1));
}

export function pickRandom(rng, list) {
  return list[Math.floor(rng() * list.length)];
}
