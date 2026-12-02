// Everything beside the asphalt: the ground, the harbour or the salt crust, the grandstands
// and pit block along the start/finish straight, and the trackside props — tyre stacks, pines,
// palms, masts, marshal posts and series banners. The dressing is placed once per circuit from
// the race seed, then painted with a cheap view cull and a single sun direction for shadows.

import { createRandom } from '../util/seededRandom.js';
import { DATA_FACE, withAlpha } from './typeFaces.js';
import { inView } from './raceCamera.js';

const PROP_STEP = 10;
const BANNER_WORDS = ['ION COAST', 'ARCWING', 'TIDEWRIGHT', 'SURGE LINE', 'NULLSPIRE', 'SALTCROSS', 'KOPPER HOLLOW'];

/** Lays out one circuit's scenery. Nothing here depends on the camera. */
export function createSceneDressing(track, seed = 7) {
  const rng = createRandom(seed * 977 + 31);
  const bounds = track.bounds;
  const patches = [];
  for (let i = 0; i < 320; i++) {
    const x = rng.range(bounds.minX - 90, bounds.maxX + 90);
    const y = rng.range(bounds.minY - 90, bounds.maxY + 90);
    const where = track.locate(x, y, 0);
    if (Math.abs(where.lateral) < where.halfWidth + 8) continue;
    patches.push({ x, y, rx: rng.range(3.5, 15), ry: rng.range(2.5, 11), rot: rng.range(0, 3.14), tone: rng.next() });
  }

  const props = [];
  for (let s = 0; s < track.length; s += PROP_STEP) {
    const kinds = track.theme.scenery;
    for (const side of [-1, 1]) {
      if (rng.chance(0.28)) continue;
      const lateral = side * (track.sampleAt(s).hw + rng.range(12, 42));
      const place = track.pointAt(s, lateral);
      const where = track.locate(place.x, place.y, 0);
      if (Math.abs(where.lateral) < where.halfWidth + 10) continue;
      const kind = kinds[rng.below(kinds.length)];
      if (kind === 'grandstand' && s > 220) continue;
      props.push({
        kind,
        x: place.x,
        y: place.y,
        rot: place.heading + (kind === 'banner' || kind === 'grandstand' ? 0 : rng.range(0, 6.28)),
        scale: rng.range(0.8, 1.3),
        word: BANNER_WORDS[rng.below(BANNER_WORDS.length)],
        seats: Array.from({ length: 54 }, () => ({ u: rng.next(), v: rng.next(), tone: rng.next() })),
      });
    }
  }
  // Tyre stacks guard the outside of every corner.
  for (const corner of track.corners) {
    const side = corner.turnsRight ? -1 : 1;
    for (let k = corner.index; k < corner.exitIndex; k += 3) {
      const sample = track.samples[(k + track.count) % track.count];
      const lateral = side * (sample.hw + 8.2);
      props.push({
        kind: 'tyrewall',
        x: sample.x + sample.nx * lateral,
        y: sample.y + sample.ny * lateral,
        rot: sample.heading,
        scale: 1,
        stack: rng.below(3),
      });
    }
  }

  const grandstands = [0, 1, 2].map((i) => {
    const s = 24 + i * 58;
    const place = track.pointAt(s, track.sampleAt(s).hw + 17);
    return {
      x: place.x,
      y: place.y,
      rot: place.heading,
      length: 46,
      depth: 15,
      seats: Array.from({ length: 220 }, () => ({ u: rng.next(), v: rng.next(), tone: rng.next() })),
    };
  });

  const pitPlace = track.pointAt(118, -(track.sampleAt(118).hw + 15));
  const pitBlock = { x: pitPlace.x, y: pitPlace.y, rot: pitPlace.heading, length: 96, depth: 13, doors: 6 };

  return { patches, props, grandstands, pitBlock, water: track.theme.water, sun: track.theme.sun };
}

/** Ground, water and the soft colour variation that keeps it from looking flat. */
export function paintGround(ctx, track, dressing, bounds) {
  const theme = track.theme;
  ctx.fillStyle = theme.ground;
  ctx.fillRect(bounds.minX - 10, bounds.minY - 10, bounds.maxX - bounds.minX + 20, bounds.maxY - bounds.minY + 20);

  // Water sits beyond the circuit's northern edge: the harbour at Vantor Bay, with a strip
  // of quayside left between the barriers and the sea wall.
  const shore = track.bounds.minY - 44;
  if (bounds.minY < shore) {
    ctx.fillStyle = theme.water;
    ctx.fillRect(bounds.minX - 10, bounds.minY - 10, bounds.maxX - bounds.minX + 20, shore - bounds.minY + 10);
    ctx.fillStyle = withAlpha('#ffffff', 0.08);
    for (let x = Math.floor(bounds.minX / 18) * 18; x < bounds.maxX; x += 18) {
      ctx.fillRect(x, shore - 14 - ((x * 7) % 40), 11, 1.2);
    }
    ctx.fillStyle = '#4b4336';
    ctx.fillRect(bounds.minX - 10, shore - 2.4, bounds.maxX - bounds.minX + 20, 2.6);
  }

  for (const patch of dressing.patches) {
    if (!inView(bounds, patch.x, patch.y, 40)) continue;
    ctx.save();
    ctx.translate(patch.x, patch.y);
    ctx.rotate(patch.rot);
    ctx.globalAlpha = 0.18 + patch.tone * 0.26;
    ctx.fillStyle = patch.tone > 0.62 ? theme.groundAlt : patch.tone > 0.3 ? theme.gravel : '#0d1a14';
    ctx.beginPath();
    ctx.ellipse(0, 0, patch.rx, patch.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/** Rough ground radius of each prop kind, for its shadow. */
const PROP_RADIUS = { tyrewall: 2.6, pine: 2.8, palm: 2.4, mast: 2.0, banner: 5.5, marshal: 1.4, spire: 4.4, pylon: 2.6, logpile: 3.2, cabin: 4.4 };

/** The soft ground shadow a prop throws, cast by the circuit's low sun. */
function paintPropShadow(ctx, dressing, prop) {
  const radius = (PROP_RADIUS[prop.kind] ?? 2) * (prop.scale ?? 1);
  ctx.save();
  ctx.translate(Math.cos(dressing.sun) * 2.8, Math.sin(dressing.sun) * 2.8);
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = '#05070b';
  ctx.beginPath();
  ctx.ellipse(0, 0, radius * 0.8, radius * 0.52, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function paintTyreWall(ctx, prop) {
  ctx.fillStyle = '#15181e';
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.arc(i * 1.5, 0, 0.95, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = prop.stack === 0 ? '#38404d' : prop.stack === 1 ? '#8c3b33' : '#2b4c58';
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.arc(i * 1.5, 0, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintPine(ctx, prop) {
  const r = 2.6 * prop.scale;
  ctx.fillStyle = '#10251a';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1d4a30';
  ctx.beginPath();
  ctx.arc(-r * 0.2, -r * 0.2, r * 0.72, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2f6b42';
  ctx.beginPath();
  ctx.arc(-r * 0.32, -r * 0.34, r * 0.38, 0, Math.PI * 2);
  ctx.fill();
}

function paintPalm(ctx, prop) {
  const r = 2.2 * prop.scale;
  ctx.fillStyle = '#3a2a18';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2b6b46';
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + prop.rot;
    ctx.beginPath();
    ctx.ellipse(Math.cos(angle) * r * 0.8, Math.sin(angle) * r * 0.8, r * 0.78, r * 0.3, angle, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintMast(ctx, prop) {
  ctx.fillStyle = '#3b4454';
  ctx.fillRect(-0.7, -0.7, 1.4, 1.4);
  ctx.fillStyle = '#eef4ff';
  ctx.fillRect(-1.8, -2.6, 3.6, 1.1);
  ctx.fillStyle = withAlpha('#ffffff', 0.05);
  ctx.beginPath();
  ctx.moveTo(-1.6, -1.2);
  ctx.lineTo(1.6, -1.2);
  ctx.lineTo(3.4, 5.5);
  ctx.lineTo(-3.4, 5.5);
  ctx.closePath();
  ctx.fill();
}

function paintBanner(ctx, prop) {
  // Keep the lettering the right way up wherever round the lap the hoarding stands.
  if (Math.cos(prop.rot) < 0) ctx.rotate(Math.PI);
  const length = 11 * prop.scale;
  ctx.fillStyle = '#0d1420';
  ctx.fillRect(-length / 2, -1.5, length, 3);
  ctx.fillStyle = '#35e0ff';
  ctx.fillRect(-length / 2, -1.5, length, 0.5);
  ctx.font = `700 2.1px ${DATA_FACE}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#dceaff';
  ctx.fillText(prop.word, 0, 0.3);
}

function paintMarshal(ctx) {
  ctx.fillStyle = '#121822';
  ctx.fillRect(-1.3, -1.3, 2.6, 2.6);
  ctx.fillStyle = '#ff8a1f';
  ctx.beginPath();
  ctx.arc(0, 0, 0.75, 0, Math.PI * 2);
  ctx.fill();
}

function paintSpire(ctx, prop) {
  const r = 4.2 * prop.scale;
  ctx.fillStyle = '#6d6a74';
  ctx.beginPath();
  ctx.moveTo(-r, r * 0.5);
  ctx.lineTo(-r * 0.3, -r);
  ctx.lineTo(r * 0.5, -r * 0.2);
  ctx.lineTo(r * 0.9, r * 0.7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8f8c96';
  ctx.beginPath();
  ctx.moveTo(-r * 0.3, -r);
  ctx.lineTo(r * 0.5, -r * 0.2);
  ctx.lineTo(-r * 0.1, r * 0.2);
  ctx.closePath();
  ctx.fill();
}

function paintPylon(ctx, prop) {
  const r = 2.4 * prop.scale;
  ctx.strokeStyle = '#555c6b';
  ctx.lineWidth = 0.4;
  ctx.beginPath();
  ctx.moveTo(-r, -r);
  ctx.lineTo(r, r);
  ctx.moveTo(r, -r);
  ctx.lineTo(-r, r);
  ctx.stroke();
  ctx.strokeRect(-r, -r, r * 2, r * 2);
}

function paintLogPile(ctx, prop) {
  const length = 6 * prop.scale;
  ctx.fillStyle = '#4a3521';
  ctx.fillRect(-length / 2, -1.6, length, 3.2);
  ctx.fillStyle = '#c3a77c';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(-length / 2 + 0.2, -1.1 + i * 0.75, 0.36, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintCabin(ctx, prop) {
  const w = 8 * prop.scale;
  const d = 6 * prop.scale;
  ctx.fillStyle = '#3a2b1d';
  ctx.fillRect(-w / 2, -d / 2, w, d);
  ctx.fillStyle = '#56402a';
  ctx.fillRect(-w / 2, -d / 2, w, d * 0.42);
  ctx.fillStyle = '#1b2029';
  ctx.fillRect(-w / 2 + 0.6, -d / 2 + 0.6, w - 1.2, 0.8);
}

const PAINTERS = {
  tyrewall: paintTyreWall,
  pine: paintPine,
  palm: paintPalm,
  mast: paintMast,
  banner: paintBanner,
  marshal: paintMarshal,
  spire: paintSpire,
  pylon: paintPylon,
  logpile: paintLogPile,
  cabin: paintCabin,
};

/** The grandstand roof, its seating and a crowd of dots. */
function paintGrandstand(ctx, stand) {
  const half = stand.length / 2;
  // Roof over the back rows, with the shadow it throws forward.
  ctx.fillStyle = '#0a0f18';
  ctx.fillRect(-half - 0.6, -stand.depth - 0.6, stand.length + 1.2, stand.depth * 0.55);
  ctx.fillStyle = '#243041';
  ctx.fillRect(-half, -stand.depth, stand.length, stand.depth * 0.46);
  ctx.fillStyle = '#2f3d52';
  ctx.fillRect(-half, -stand.depth, stand.length, 1.1);
  // Seating terraces: eight rows stepping down toward the track.
  const rows = 8;
  const rowDepth = (stand.depth * 0.52) / rows;
  for (let row = 0; row < rows; row++) {
    const y = -stand.depth * 0.5 + row * rowDepth;
    ctx.fillStyle = row % 2 === 0 ? '#1b2432' : '#17202c';
    ctx.fillRect(-half, y, stand.length, rowDepth);
    const perRow = Math.floor(stand.length / 1.25);
    for (let i = 0; i < perRow; i++) {
      const seat = stand.seats[(row * perRow + i) % stand.seats.length];
      if (seat.tone < 0.22) continue;
      ctx.fillStyle = seat.tone > 0.88 ? '#ffd33d' : seat.tone > 0.68 ? '#dbe6f7' : seat.tone > 0.45 ? '#35e0ff' : '#ff3da6';
      ctx.fillRect(-half + 0.4 + i * 1.25, y + rowDepth * 0.2, 0.7, rowDepth * 0.55);
    }
  }
  // Debris fence and the hoarding along the front.
  ctx.fillStyle = '#0c121c';
  ctx.fillRect(-half, -1.8, stand.length, 1.8);
  ctx.fillStyle = '#35e0ff';
  ctx.fillRect(-half, -1.8, stand.length, 0.36);
}

/** The pit block: a long garage with roller doors facing the track. */
function paintPitBlock(ctx, block) {
  ctx.fillStyle = '#131a26';
  ctx.fillRect(-block.length / 2, -block.depth, block.length, block.depth);
  ctx.fillStyle = '#1d2634';
  ctx.fillRect(-block.length / 2, -block.depth, block.length, 2.2);
  const span = block.length / block.doors;
  for (let i = 0; i < block.doors; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2b3545' : '#222b39';
    ctx.fillRect(-block.length / 2 + i * span + 1.2, -4.6, span - 2.4, 4.2);
  }
  ctx.fillStyle = '#ffd33d';
  ctx.fillRect(-block.length / 2, -0.4, block.length, 0.4);
}

/** Paints every prop the camera can see, shadow first. */
export function paintProps(ctx, track, dressing, bounds) {
  for (const stand of dressing.grandstands) {
    if (!inView(bounds, stand.x, stand.y, 46)) continue;
    ctx.save();
    ctx.translate(stand.x, stand.y);
    ctx.rotate(stand.rot);
    paintGrandstand(ctx, stand);
    ctx.restore();
  }
  const block = dressing.pitBlock;
  if (inView(bounds, block.x, block.y, 90)) {
    ctx.save();
    ctx.translate(block.x, block.y);
    ctx.rotate(block.rot);
    ctx.scale(1, -1);
    paintPitBlock(ctx, block);
    ctx.restore();
  }
  for (const prop of dressing.props) {
    if (!inView(bounds, prop.x, prop.y, 12)) continue;
    const painter = PAINTERS[prop.kind];
    if (painter === undefined) continue;
    ctx.save();
    ctx.translate(prop.x, prop.y);
    ctx.rotate(prop.rot);
    paintPropShadow(ctx, dressing, prop);
    painter(ctx, prop);
    ctx.restore();
  }
}
