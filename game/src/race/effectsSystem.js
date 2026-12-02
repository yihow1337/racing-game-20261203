// Everything the cars leave behind: tyre smoke when the rears let go, dust off the runoff,
// sparks off a barrier, boost flare and the confetti at the flag — plus the skid marks, which
// stay on the asphalt for the rest of the race. The system only holds the state; the painter
// in render/effectsPainter.js decides how it looks.

import { createRandom } from '../util/seededRandom.js';

const MAX_PARTICLES = 760;
const MAX_MARKS = 1500;

/** A fresh particle pool and skid-mark ring for one race. */
export function createEffects(seed) {
  return { particles: [], marks: [], rng: createRandom(seed * 31 + 11), flashes: [] };
}

function push(fx, particle) {
  if (fx.particles.length >= MAX_PARTICLES) fx.particles.shift();
  fx.particles.push(particle);
}

/** White tyre smoke, thrown opposite the slide. */
export function emitTyreSmoke(fx, x, y, vx, vy, strength) {
  push(fx, {
    kind: 'smoke',
    x: x + fx.rng.spread(0.5),
    y: y + fx.rng.spread(0.5),
    vx: vx * 0.22 + fx.rng.spread(1.6),
    vy: vy * 0.22 + fx.rng.spread(1.6),
    life: 0,
    span: 0.3 + strength * 0.34,
    size: 0.5 + strength * 0.7,
    grow: 2.4,
    tint: 232,
    alpha: 0.1 + strength * 0.16,
  });
}

/** Brown or pale dust where a car has dropped a wheel off the asphalt. */
export function emitDust(fx, x, y, vx, vy, strength, colour) {
  push(fx, {
    kind: 'dust',
    x: x + fx.rng.spread(1.1),
    y: y + fx.rng.spread(1.1),
    vx: vx * -0.18 + fx.rng.spread(3.4),
    vy: vy * -0.18 + fx.rng.spread(3.4),
    life: 0,
    span: 0.7 + strength * 0.7,
    size: 0.8 + strength * 1.2,
    grow: 3.4,
    colour,
    alpha: 0.16 + strength * 0.22,
  });
}

/** Sparks off a barrier scrape: short-lived, fast, bright. */
export function emitSparks(fx, x, y, heading, strength) {
  const count = 5 + Math.round(strength * 12);
  for (let i = 0; i < count; i++) {
    const angle = heading + Math.PI + fx.rng.spread(1.1);
    const speed = fx.rng.range(10, 34) * (0.4 + strength);
    push(fx, {
      kind: 'spark',
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0,
      span: fx.rng.range(0.16, 0.42),
      size: fx.rng.range(0.22, 0.5),
      grow: -0.3,
      alpha: 1,
    });
  }
  fx.flashes.push({ x, y, life: 0, span: 0.22, size: 7 * (0.5 + strength) });
}

/** The blue-white flare behind a car spending its Surge. */
export function emitBoostFlare(fx, x, y, heading, strength) {
  if (!fx.rng.chance(0.55)) return;
  push(fx, {
    kind: 'flare',
    x,
    y,
    vx: Math.cos(heading + Math.PI) * 6 + fx.rng.spread(1.5),
    vy: Math.sin(heading + Math.PI) * 6 + fx.rng.spread(1.5),
    life: 0,
    span: 0.2,
    size: 0.45 + strength * 0.5,
    grow: 1.4,
    alpha: 0.55,
  });
}

/** Paper for the winner, thrown over the start/finish line. */
export function emitConfetti(fx, x, y, count) {
  const palette = ['#35e0ff', '#ff3da6', '#ffd33d', '#b8f03a', '#ffffff'];
  for (let i = 0; i < count; i++) {
    push(fx, {
      kind: 'confetti',
      x: x + fx.rng.spread(46),
      y: y + fx.rng.spread(26),
      vx: fx.rng.spread(7),
      vy: fx.rng.range(-2, 9),
      life: 0,
      span: fx.rng.range(1.6, 3.4),
      size: fx.rng.range(0.5, 1.2),
      grow: 0,
      spin: fx.rng.spread(9),
      rot: fx.rng.range(0, 6.28),
      colour: palette[fx.rng.below(palette.length)],
      alpha: 1,
    });
  }
}

/** A black streak under a sliding tyre. Marks outlive the particles. */
export function addSkidMark(fx, x, y, heading, strength) {
  if (fx.marks.length >= MAX_MARKS) fx.marks.shift();
  fx.marks.push({ x, y, heading, width: 0.42, length: 1.5, alpha: Math.min(0.5, 0.14 + strength * 0.3) });
}

/** Ages every particle; dead ones are dropped. */
export function stepEffects(fx, dt) {
  const kept = [];
  for (const p of fx.particles) {
    p.life += dt;
    if (p.life >= p.span) continue;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const slow = p.kind === 'spark' ? 2.6 : p.kind === 'confetti' ? 1.4 : 3.2;
    p.vx -= p.vx * slow * dt;
    p.vy -= p.vy * slow * dt;
    if (p.kind === 'confetti') p.rot += p.spin * dt;
    p.size += p.grow * dt;
    kept.push(p);
  }
  fx.particles = kept;
  fx.flashes = fx.flashes.filter((flash) => {
    flash.life += dt;
    return flash.life < flash.span;
  });
}
