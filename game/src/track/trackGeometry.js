// Turns a circuit's hand-placed control points into the geometry everything else reads:
// a closed centreline sampled at an even spacing, each sample's tangent, normal, half-width
// and curvature; the relaxed racing line (the Surge Line the player chases); the corner list
// with apex, radius and a name; and a pace profile — the fastest speed a car can carry at
// every metre of the lap once braking is accounted for, which the rival AI and the HUD's
// brake markers both use.

import { angleDelta, clamp, hypot2, lerp, wrap } from '../util/mathUtil.js';

const SAMPLE_SPACING = 3.2;
const DENSE_PER_SEGMENT = 48;
/** Reference grip for the pace profile, in m/s^2: lateral hold and braking. */
const PACE_LATERAL = 10.6;
const PACE_BRAKE = 12.6;
const PACE_ACCEL = 8.4;
const PACE_TOP = 92;

/** Knot spacing for a centripetal Catmull-Rom: the square root of the chord length. */
function knotAfter(knot, a, b) {
  return knot + Math.sqrt(hypot2(b.x - a.x, b.y - a.y)) || knot + 1e-4;
}

/**
 * One centripetal Catmull-Rom step through four control points. Centripetal knots (alpha =
 * 1/2) are what keep a hairpin from looping back on itself: a uniform spline overshoots at a
 * sharp control point and turns a 40 m corner into a 12 m cusp.
 */
function catmullPoint(p0, p1, p2, p3, t) {
  const t0 = 0;
  const t1 = knotAfter(t0, p0, p1);
  const t2 = knotAfter(t1, p1, p2);
  const t3 = knotAfter(t2, p2, p3);
  const time = t1 + (t2 - t1) * t;
  const mix = (a, b, ta, tb, key) => ((tb - time) * a[key] + (time - ta) * b[key]) / Math.max(1e-6, tb - ta);
  const out = {};
  for (const key of ['x', 'y', 'hw']) {
    const a1 = mix(p0, p1, t0, t1, key);
    const a2 = mix(p1, p2, t1, t2, key);
    const a3 = mix(p2, p3, t2, t3, key);
    const b1 = ((t2 - time) * a1 + (time - t0) * a2) / Math.max(1e-6, t2 - t0);
    const b2 = ((t3 - time) * a2 + (time - t1) * a3) / Math.max(1e-6, t3 - t1);
    out[key] = ((t2 - time) * b1 + (time - t1) * b2) / Math.max(1e-6, t2 - t1);
  }
  return out;
}

/** The closed spline through `points`, densely sampled, carrying each point's half-width. */
function denseSpline(points) {
  const count = points.length;
  const dense = [];
  for (let i = 0; i < count; i++) {
    const p0 = points[(i - 1 + count) % count];
    const p1 = points[i];
    const p2 = points[(i + 1) % count];
    const p3 = points[(i + 2) % count];
    for (let step = 0; step < DENSE_PER_SEGMENT; step++) {
      dense.push(catmullPoint(p0, p1, p2, p3, step / DENSE_PER_SEGMENT));
    }
  }
  return dense;
}

/** Walks the dense spline and lays samples down every SAMPLE_SPACING metres. */
function resample(dense) {
  const cum = [0];
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1];
    const b = dense[i % dense.length];
    cum.push(cum[i - 1] + hypot2(b.x - a.x, b.y - a.y));
  }
  const length = cum[dense.length];
  const count = Math.max(64, Math.round(length / SAMPLE_SPACING));
  const spacing = length / count;
  const samples = [];
  let cursor = 0;
  for (let i = 0; i < count; i++) {
    const target = i * spacing;
    while (cursor < dense.length - 1 && cum[cursor + 1] < target) cursor++;
    const span = cum[cursor + 1] - cum[cursor] || 1;
    const t = (target - cum[cursor]) / span;
    const a = dense[cursor];
    const b = dense[(cursor + 1) % dense.length];
    samples.push({
      x: lerp(a.x, b.x, t),
      y: lerp(a.y, b.y, t),
      hw: lerp(a.hw, b.hw, t),
      s: target,
      tx: 0, ty: 0, nx: 0, ny: 0, heading: 0, curv: 0,
    });
  }
  return { samples, length, spacing };
}

/** Fills in tangent, normal (positive to the driver's right), heading and curvature. */
function orient(samples, spacing) {
  const n = samples.length;
  for (let i = 0; i < n; i++) {
    const a = samples[(i - 1 + n) % n];
    const b = samples[(i + 1) % n];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = hypot2(dx, dy) || 1;
    const s = samples[i];
    s.tx = dx / len;
    s.ty = dy / len;
    s.nx = -s.ty;
    s.ny = s.tx;
    s.heading = Math.atan2(s.ty, s.tx);
  }
  for (let i = 0; i < n; i++) {
    const before = samples[(i - 1 + n) % n].heading;
    const after = samples[(i + 1) % n].heading;
    samples[i].curv = angleDelta(before, after) / (2 * spacing);
  }
}

/** Relaxes a minimum-curvature line inside the kerbs: the glowing Surge Line players chase. */
function relaxRacingLine(samples, iterations = 220) {
  const n = samples.length;
  const offset = new Float32Array(n);
  const at = (i, off) => {
    const s = samples[i];
    return { x: s.x + s.nx * off, y: s.y + s.ny * off };
  };
  for (let pass = 0; pass < iterations; pass++) {
    const next = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const prev = at((i - 1 + n) % n, offset[(i - 1 + n) % n]);
      const here = at(i, offset[i]);
      const after = at((i + 1) % n, offset[(i + 1) % n]);
      const midX = (prev.x + after.x) * 0.5;
      const midY = (prev.y + after.y) * 0.5;
      const s = samples[i];
      const pull = (midX - here.x) * s.nx + (midY - here.y) * s.ny;
      const limit = Math.max(0, s.hw - 2.6);
      next[i] = clamp(offset[i] + pull * 0.42, -limit, limit);
    }
    offset.set(next);
  }
  return offset;
}

/** Curvature of the racing line itself, used for the pace profile. */
function lineCurvature(samples, offset, spacing) {
  const n = samples.length;
  const headings = new Float32Array(n);
  const point = (i) => ({ x: samples[i].x + samples[i].nx * offset[i], y: samples[i].y + samples[i].ny * offset[i] });
  for (let i = 0; i < n; i++) {
    const a = point((i - 1 + n) % n);
    const b = point((i + 1) % n);
    headings[i] = Math.atan2(b.y - a.y, b.x - a.x);
  }
  const curv = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    curv[i] = angleDelta(headings[(i - 1 + n) % n], headings[(i + 1) % n]) / (2 * spacing);
  }
  return curv;
}

/**
 * The fastest speed carryable at every sample: the corner's own grip limit, then two
 * backward passes for braking and one forward pass for acceleration, around the loop.
 */
function paceProfileFrom(curv, spacing) {
  const n = curv.length;
  const pace = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const radius = 1 / Math.max(1e-4, Math.abs(curv[i]));
    pace[i] = Math.min(PACE_TOP, Math.sqrt(PACE_LATERAL * radius));
  }
  for (let pass = 0; pass < 3; pass++) {
    for (let k = n; k > 0; k--) {
      const i = (k - 1) % n;
      const ahead = pace[(i + 1) % n];
      pace[i] = Math.min(pace[i], Math.sqrt(ahead * ahead + 2 * PACE_BRAKE * spacing));
    }
    for (let k = 0; k < n; k++) {
      const i = k % n;
      const behind = pace[(i - 1 + n) % n];
      pace[i] = Math.min(pace[i], Math.sqrt(behind * behind + 2 * PACE_ACCEL * spacing));
    }
  }
  return pace;
}

/** Named corners: runs of real curvature, each with its apex, radius and braking point. */
function findCorners(samples, pace, spacing, names) {
  const n = samples.length;
  const smooth = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let k = -2; k <= 2; k++) sum += samples[(i + k + n) % n].curv;
    smooth[i] = sum / 5;
  }
  const threshold = 1 / 185;
  const isCorner = (i) => Math.abs(smooth[(i + n) % n]) > threshold;
  // Start the sweep on a straight so a corner that spans the start line is read as one run.
  let start = 0;
  while (start < n && isCorner(start)) start++;
  const corners = [];
  let run = null;
  for (let k = 0; k <= n; k++) {
    const index = (start + k) % n;
    if (isCorner(index)) {
      if (run === null) run = { indices: [index] };
      else run.indices.push(index);
    } else if (run !== null) {
      if (run.indices.length * spacing > 16) corners.push(run);
      run = null;
    }
  }
  return corners.map((run, order) => {
    let apex = run.indices[0];
    for (const index of run.indices) if (Math.abs(smooth[index]) > Math.abs(smooth[apex])) apex = index;
    const radius = 1 / Math.max(1e-4, Math.abs(smooth[apex]));
    const entry = run.indices[0];
    return {
      index: entry,
      exitIndex: run.indices[run.indices.length - 1],
      indices: run.indices,
      apexIndex: apex,
      s: samples[entry].s,
      apexS: samples[apex].s,
      exitS: samples[run.indices[run.indices.length - 1]].s,
      metres: run.indices.length * spacing,
      turnsRight: smooth[apex] > 0,
      radius,
      speed: pace[apex],
      name: names[order] ?? `Turn ${order + 1}`,
      number: order + 1,
    };
  });
}

/** Builds every derived form of one circuit definition. */
export function buildTrack(def) {
  const { samples, length, spacing } = resample(denseSpline(def.points));
  orient(samples, spacing);
  const lineOffset = relaxRacingLine(samples);
  const lineCurv = lineCurvature(samples, lineOffset, spacing);
  const pace = paceProfileFrom(lineCurv, spacing);
  const corners = findCorners(samples, pace, spacing, def.corners ?? []);

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of samples) {
    minX = Math.min(minX, s.x - s.hw - 14);
    maxX = Math.max(maxX, s.x + s.hw + 14);
    minY = Math.min(minY, s.y - s.hw - 14);
    maxY = Math.max(maxY, s.y + s.hw + 14);
  }

  const count = samples.length;
  const indexAt = (s) => Math.floor(wrap(s, length) / spacing) % count;

  const track = {
    id: def.id,
    name: def.name,
    locale: def.locale,
    summary: def.summary,
    theme: def.theme,
    laps: def.laps ?? 3,
    gridHeading: samples[0].heading,
    samples,
    count,
    spacing,
    length,
    lineOffset,
    lineCurv,
    pace,
    corners,
    bounds: { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY },
    indexAt,
    /** The interpolated centreline at distance `s` along the lap. */
    sampleAt(s) {
      const d = wrap(s, length);
      const i = indexAt(d);
      const j = (i + 1) % count;
      const t = (d - samples[i].s) / spacing;
      const a = samples[i];
      const b = samples[j];
      const heading = a.heading + angleDelta(a.heading, b.heading) * t;
      return {
        index: i,
        x: lerp(a.x, b.x, t),
        y: lerp(a.y, b.y, t),
        hw: lerp(a.hw, b.hw, t),
        heading,
        tx: Math.cos(heading),
        ty: Math.sin(heading),
        nx: -Math.sin(heading),
        ny: Math.cos(heading),
        curv: lerp(a.curv, b.curv, t),
      };
    },
    /** A world point `lateral` metres right of the centreline at `s`. */
    pointAt(s, lateral) {
      const p = track.sampleAt(s);
      return { x: p.x + p.nx * lateral, y: p.y + p.ny * lateral, heading: p.heading, hw: p.hw };
    },
    /** The Surge Line's lateral offset at `s`. */
    lineOffsetAt(s) {
      const i = indexAt(s);
      const j = (i + 1) % count;
      const t = (wrap(s, length) - samples[i].s) / spacing;
      return lerp(lineOffset[i], lineOffset[j], t);
    },
    /** The pace profile's speed at `s`, in m/s. */
    paceAt(s) {
      return pace[indexAt(s)];
    },
    /**
     * Where a world point sits on the lap: searching outward from `hint` keeps this O(1)
     * for a car that moved a few metres since the last step.
     */
    locate(x, y, hint = 0) {
      let best = hint;
      let bestDist = Infinity;
      // A narrow window keeps the answer continuous: where the circuit doubles back on
      // itself, the nearest sample in the world can belong to the other leg of the lap.
      const window = 9;
      for (let k = -window; k <= window; k++) {
        const i = (hint + k + count * 2) % count;
        const dx = x - samples[i].x;
        const dy = y - samples[i].y;
        const d = dx * dx + dy * dy;
        if (d < bestDist) { bestDist = d; best = i; }
      }
      if (bestDist > 900) {
        for (let i = 0; i < count; i++) {
          const dx = x - samples[i].x;
          const dy = y - samples[i].y;
          const d = dx * dx + dy * dy;
          if (d < bestDist) { bestDist = d; best = i; }
        }
      }
      const s = samples[best];
      const dx = x - s.x;
      const dy = y - s.y;
      const along = dx * s.tx + dy * s.ty;
      const lateral = dx * s.nx + dy * s.ny;
      return { index: best, s: wrap(s.s + along, length), lateral, halfWidth: s.hw };
    },
  };
  return track;
}

/** The world polyline of one side of the asphalt: `side` is -1 (left) or 1 (right). */
export function edgePoints(track, side, inflate = 0) {
  return track.samples.map((s) => ({
    x: s.x + s.nx * side * (s.hw + inflate),
    y: s.y + s.ny * side * (s.hw + inflate),
  }));
}
