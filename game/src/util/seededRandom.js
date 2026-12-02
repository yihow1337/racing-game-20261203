// A tiny deterministic generator, so a seed replays the same scenery, the same rival
// quirks and the same screenshot frame. ?seed=7 in the URL feeds this.

/** A mulberry32 stream with the helpers the game actually asks for. */
export function createRandom(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    /** A float in [low, high). */
    range: (low, high) => low + next() * (high - low),
    /** A whole number in [0, count). */
    below: (count) => Math.floor(next() * count),
    /** A float in [-spread, spread). */
    spread: (spread) => (next() * 2 - 1) * spread,
    pick: (list) => list[Math.floor(next() * list.length)],
    /** True with probability `chance`. */
    chance: (chance) => next() < chance,
  };
}

/** The seed named in the page's query string, else `fallback`. */
export function seedFromQuery(search, fallback = 7) {
  const raw = new URLSearchParams(search).get('seed');
  const parsed = Number.parseInt(raw ?? '', 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}
