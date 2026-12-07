// A tiny seeded RNG (mulberry32) so ?seed=N replays the same match, the same
// bounce and the same weather every time. One function, no state outside it.
export function createRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick one entry of `list` with the seeded RNG. */
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

/** Seeded integer in [min, max]. */
export function intBetween(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}
