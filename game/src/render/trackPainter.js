// The circuit itself, painted in world metres: gravel apron, barriers, asphalt with its
// rubbered-in groove, white edge lines, red-and-white kerbs through every corner, the braking
// boards and corner-name plates, the glowing Surge Line with its magenta apex gates, the grid
// boxes, and the chequered start/finish line under its light gantry.

import { clamp, smoothstep, wrap } from '../util/mathUtil.js';
import { createRandom } from '../util/seededRandom.js';
import { DATA_FACE, DISPLAY_FACE, withAlpha } from './typeFaces.js';

/** Metres of asphalt covered by the chequered line. */
const LINE_DEPTH = 5.6;
const BARRIER_OUT = 9.5;
const APRON_OUT = 6.4;

/** A 128 px tile of grain, used as the asphalt's texture pattern. */
function buildGrainTile(seed) {
  const tile = document.createElement('canvas');
  tile.width = 128;
  tile.height = 128;
  const ctx = tile.getContext('2d');
  const rng = createRandom(seed);
  const image = ctx.createImageData(128, 128);
  for (let i = 0; i < image.data.length; i += 4) {
    const value = 118 + rng.below(44);
    image.data[i] = value;
    image.data[i + 1] = value;
    image.data[i + 2] = value + 4;
    image.data[i + 3] = 26 + rng.below(26);
  }
  ctx.putImageData(image, 0, 0);
  return tile;
}

/** Everything about one circuit's look that is worth working out only once. */
export function createTrackSkin(track, seed = 7) {
  const grain = buildGrainTile(seed + track.length);
  const rng = createRandom(seed * 13 + 5);
  const sandTraps = track.corners.map((corner) => ({
    corner,
    from: corner.index - 4,
    to: corner.exitIndex + 6,
    side: corner.turnsRight ? -1 : 1,
    speckle: rng.range(0.3, 0.8),
  }));
  const brakeBoards = track.corners
    .filter((corner) => corner.speed < 44)
    .map((corner) => {
      const entrySpeed = track.paceAt(corner.apexS - 120);
      const distance = clamp((entrySpeed * entrySpeed - corner.speed * corner.speed) / (2 * 12.5), 24, 150);
      return { corner, s: wrap(corner.apexS - distance, track.length), side: corner.turnsRight ? 1 : -1 };
    });
  return { grain, grainPattern: null, sandTraps, brakeBoards };
}

/** Traces one edge of the asphalt as a closed loop. `offset` is metres right of centre. */
function traceEdge(ctx, track, offsetAt, reverse = false) {
  const n = track.count;
  for (let k = 0; k < n; k++) {
    const i = reverse ? n - 1 - k : k;
    const s = track.samples[i];
    const off = offsetAt(s, i);
    const x = s.x + s.nx * off;
    const y = s.y + s.ny * off;
    if (k === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/** The band between two offsets, as an even-odd pair of loops. */
function bandPath(ctx, track, inner, outer) {
  ctx.beginPath();
  traceEdge(ctx, track, outer);
  traceEdge(ctx, track, inner, true);
}

/** Gravel apron and barriers: what keeps the circuit from bleeding into the scenery. */
export function paintApron(ctx, track) {
  const theme = track.theme;
  bandPath(ctx, track, (s) => -(s.hw + BARRIER_OUT + 1.2), (s) => s.hw + BARRIER_OUT + 1.2);
  ctx.fillStyle = withAlpha(theme.gravel, 0.55);
  ctx.fill('evenodd');
  bandPath(ctx, track, (s) => -(s.hw + APRON_OUT), (s) => s.hw + APRON_OUT);
  ctx.fillStyle = theme.gravel;
  ctx.fill('evenodd');
}

/** Sand traps on the outside of every corner, where a missed apex puts you. */
export function paintSandTraps(ctx, track, skin) {
  ctx.fillStyle = track.theme.runoff;
  for (const trap of skin.sandTraps) {
    ctx.beginPath();
    for (let k = trap.from; k <= trap.to; k++) {
      const s = track.samples[(k + track.count) % track.count];
      const off = trap.side * (s.hw + 0.6);
      const point = { x: s.x + s.nx * off, y: s.y + s.ny * off };
      if (k === trap.from) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    }
    for (let k = trap.to; k >= trap.from; k--) {
      const s = track.samples[(k + track.count) % track.count];
      const edge = smoothstep(trap.from, trap.from + 5, k) * smoothstep(trap.to, trap.to - 5, k);
      const off = trap.side * (s.hw + 0.6 + (APRON_OUT - 0.6) * (0.35 + 0.65 * edge));
      ctx.lineTo(s.x + s.nx * off, s.y + s.ny * off);
    }
    ctx.closePath();
    ctx.fill();
  }
}

/** The armco: a bright rail with posts, set back from the asphalt. */
export function paintBarriers(ctx, track) {
  for (const side of [-1, 1]) {
    ctx.beginPath();
    traceEdge(ctx, track, (s) => side * (s.hw + BARRIER_OUT));
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = '#aeb9c8';
    ctx.stroke();
    ctx.lineWidth = 0.42;
    ctx.strokeStyle = 'rgba(14, 18, 26, 0.75)';
    ctx.stroke();
  }
  ctx.fillStyle = '#596475';
  for (let i = 0; i < track.count; i += 4) {
    const s = track.samples[i];
    for (const side of [-1, 1]) {
      const off = side * (s.hw + BARRIER_OUT + 0.55);
      ctx.fillRect(s.x + s.nx * off - 0.3, s.y + s.ny * off - 0.3, 0.6, 0.6);
    }
  }
}

/** Asphalt, grain, groove and the white lines down each edge. */
export function paintAsphalt(ctx, track, skin) {
  bandPath(ctx, track, (s) => -s.hw, (s) => s.hw);
  const grad = ctx.createLinearGradient(track.bounds.minX, track.bounds.minY, track.bounds.maxX, track.bounds.maxY);
  grad.addColorStop(0, '#2e333e');
  grad.addColorStop(0.45, '#272c35');
  grad.addColorStop(1, '#1d212a');
  ctx.fillStyle = grad;
  ctx.fill('evenodd');

  ctx.save();
  bandPath(ctx, track, (s) => -s.hw, (s) => s.hw);
  ctx.clip('evenodd');
  if (skin.grainPattern === null) skin.grainPattern = ctx.createPattern(skin.grain, 'repeat');
  if (skin.grainPattern !== null) {
    ctx.save();
    ctx.scale(0.07, 0.07);
    ctx.fillStyle = skin.grainPattern;
    ctx.globalAlpha = 0.5;
    ctx.fillRect(track.bounds.minX / 0.07, track.bounds.minY / 0.07, track.bounds.width / 0.07, track.bounds.height / 0.07);
    ctx.restore();
  }
  // The groove: rubber laid down on the racing line, race after race.
  ctx.globalAlpha = 1;
  ctx.beginPath();
  for (let i = 0; i <= track.count; i++) {
    const idx = i % track.count;
    const s = track.samples[idx];
    const off = track.lineOffset[idx];
    const x = s.x + s.nx * off;
    const y = s.y + s.ny * off;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.lineWidth = 5.6;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(9, 10, 14, 0.3)';
  ctx.stroke();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = 'rgba(9, 10, 14, 0.22)';
  ctx.stroke();
  ctx.restore();

  for (const side of [-1, 1]) {
    ctx.beginPath();
    traceEdge(ctx, track, (s) => side * (s.hw - 0.42));
    ctx.lineWidth = 0.46;
    ctx.strokeStyle = 'rgba(238, 243, 250, 0.9)';
    ctx.stroke();
  }
}

/** Red-and-white kerbs on both sides of every corner. */
export function paintKerbs(ctx, track) {
  const theme = track.theme;
  for (const corner of track.corners) {
    const from = corner.index - 3;
    const to = corner.exitIndex + 3;
    for (let k = from; k < to; k++) {
      const a = track.samples[(k + track.count) % track.count];
      const b = track.samples[(k + 1 + track.count) % track.count];
      const colour = Math.floor((k + track.count) / 2) % 2 === 0 ? theme.kerbA : theme.kerbB;
      for (const side of [-1, 1]) {
        const inner = side * a.hw;
        const outer = side * (a.hw + 1.45);
        const innerB = side * b.hw;
        const outerB = side * (b.hw + 1.45);
        ctx.beginPath();
        ctx.moveTo(a.x + a.nx * inner, a.y + a.ny * inner);
        ctx.lineTo(a.x + a.nx * outer, a.y + a.ny * outer);
        ctx.lineTo(b.x + b.nx * outerB, b.y + b.ny * outerB);
        ctx.lineTo(b.x + b.nx * innerB, b.y + b.ny * innerB);
        ctx.closePath();
        ctx.fillStyle = colour;
        ctx.fill();
      }
    }
  }
}

/** Braking boards and the corner-name plate, out on the apron where they belong. */
export function paintCornerFurniture(ctx, track, skin) {
  ctx.lineCap = 'butt';
  for (const board of skin.brakeBoards) {
    for (let step = 0; step < 3; step++) {
      const s = wrap(board.s + step * 16, track.length);
      const point = track.pointAt(s, board.side * (track.sampleAt(s).hw + 3.4));
      ctx.save();
      ctx.translate(point.x, point.y);
      ctx.rotate(point.heading);
      ctx.fillStyle = 'rgba(12, 16, 24, 0.85)';
      ctx.fillRect(-1.6, -1.5, 3.2, 3.0);
      ctx.fillStyle = step === 0 ? '#ff5f4a' : '#f2f5fa';
      for (let bar = 0; bar < 3 - step; bar++) {
        ctx.fillRect(-1.2 + bar * 0.9, -1.1, 0.5, 2.2);
      }
      ctx.restore();
    }
  }
  for (const corner of track.corners) {
    const s = track.samples[corner.index];
    const side = corner.turnsRight ? 1 : -1;
    const off = side * (s.hw + 7.4);
    const x = s.x + s.nx * off;
    const y = s.y + s.ny * off;
    ctx.save();
    ctx.translate(x, y);
    let angle = s.heading;
    if (Math.cos(angle) < 0) angle += Math.PI;
    ctx.rotate(angle);
    ctx.font = `700 2.5px ${DATA_FACE}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = corner.name.toUpperCase();
    const width = ctx.measureText(label).width + 2.2;
    ctx.fillStyle = 'rgba(10, 14, 22, 0.86)';
    ctx.fillRect(-width / 2, -1.8, width, 3.6);
    ctx.fillStyle = '#35e0ff';
    ctx.fillRect(-width / 2, -1.8, 0.5, 3.6);
    ctx.fillStyle = '#e9f2ff';
    ctx.fillText(label, 0, 0.1);
    ctx.restore();
  }
}

/** The Surge Line and its apex gates: the game's hook, drawn on the road. */
export function paintSurgeLine(ctx, track, clock, apexGlow = 1) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.setLineDash([5.5, 4.5]);
  ctx.lineDashOffset = -wrap(clock * 9, 10);
  ctx.beginPath();
  for (let i = 0; i <= track.count; i++) {
    const idx = i % track.count;
    const s = track.samples[idx];
    const off = track.lineOffset[idx];
    const x = s.x + s.nx * off;
    const y = s.y + s.ny * off;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.shadowColor = 'rgba(53, 224, 255, 0.85)';
  ctx.shadowBlur = 14;
  ctx.lineWidth = 0.55;
  ctx.strokeStyle = 'rgba(141, 240, 255, 0.85)';
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  for (const corner of track.corners) {
    const point = track.pointAt(corner.apexS, track.lineOffsetAt(corner.apexS));
    const pulse = 0.55 + 0.45 * Math.sin(clock * 3.4 + corner.number);
    ctx.save();
    ctx.translate(point.x, point.y);
    ctx.rotate(point.heading);
    ctx.shadowColor = 'rgba(255, 61, 166, 0.9)';
    ctx.shadowBlur = 12 * apexGlow;
    ctx.fillStyle = `rgba(255, 61, 166, ${0.55 + pulse * 0.4})`;
    ctx.fillRect(-0.45, -2.6, 0.9, 5.2);
    ctx.fillStyle = `rgba(255, 190, 228, ${0.6 + pulse * 0.4})`;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-1.9, side * 3.0);
      ctx.lineTo(1.9, side * 3.0);
      ctx.lineTo(0, side * 1.5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

/** Grid boxes behind the line, numbered the way the cars line up. */
export function paintGridBoxes(ctx, track, fieldSize) {
  ctx.save();
  ctx.lineWidth = 0.3;
  ctx.strokeStyle = 'rgba(236, 242, 250, 0.72)';
  ctx.font = `700 2.6px ${DATA_FACE}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let slot = 0; slot < fieldSize; slot++) {
    const row = Math.floor(slot / 2);
    const side = slot % 2 === 0 ? -1 : 1;
    const s = wrap(-12 - row * 9.5, track.length);
    const place = track.pointAt(s, side * 4.1);
    ctx.save();
    ctx.translate(place.x, place.y);
    ctx.rotate(place.heading);
    ctx.strokeRect(-3.1, -1.7, 6.2, 3.4);
    ctx.fillStyle = 'rgba(236, 242, 250, 0.68)';
    ctx.fillText(String(slot + 1), -4.6, 0);
    ctx.restore();
  }
  ctx.restore();
}

/** The chequered line, the painted track name and the gantry that carries the start lights. */
export function paintStartLine(ctx, track, { lights = 0, green = false, fieldSize = 6, showGrid = true } = {}) {
  const centre = track.sampleAt(0);
  const halfWidth = centre.hw;
  ctx.save();
  ctx.translate(centre.x, centre.y);
  ctx.rotate(centre.heading);

  // Chequers: four rows across the full width of the asphalt.
  const columns = Math.max(10, Math.round((halfWidth * 2) / 1.5));
  const cell = (halfWidth * 2) / columns;
  const rows = Math.max(2, Math.round(LINE_DEPTH / cell));
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#f4f7fb' : '#15181f';
      ctx.fillRect(-LINE_DEPTH / 2 + row * (LINE_DEPTH / rows), -halfWidth + col * cell, LINE_DEPTH / rows, cell);
    }
  }
  ctx.fillStyle = 'rgba(244, 247, 251, 0.95)';
  ctx.fillRect(LINE_DEPTH / 2, -halfWidth, 0.5, halfWidth * 2);

  // The circuit's name, painted along the asphalt on the approach to the line.
  ctx.save();
  ctx.font = `7.5px ${DISPLAY_FACE}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(232, 240, 252, 0.11)';
  ctx.fillText(track.name.toUpperCase(), -34, 0);
  ctx.restore();

  // The gantry: a beam over the asphalt carrying five lights.
  const beam = 2.6;
  ctx.fillStyle = 'rgba(8, 11, 17, 0.45)';
  ctx.fillRect(2.4, -halfWidth - 7, beam, halfWidth * 2 + 14);
  ctx.fillStyle = '#1b2130';
  ctx.fillRect(1.2, -halfWidth - 7, beam, halfWidth * 2 + 14);
  ctx.fillStyle = '#2c3545';
  for (const side of [-1, 1]) {
    ctx.fillRect(0.4, side * (halfWidth + 6.4) - 0.9, 4.2, 1.8);
  }
  const lightCount = 5;
  const spacing = 3.4;
  for (let i = 0; i < lightCount; i++) {
    const y = (i - (lightCount - 1) / 2) * spacing;
    const on = green ? false : i < lights;
    ctx.beginPath();
    ctx.arc(2.4, y, 1.15, 0, Math.PI * 2);
    ctx.fillStyle = on ? '#ff2a2a' : green ? '#2bff7a' : '#241317';
    if (on || green) {
      ctx.shadowColor = on ? 'rgba(255, 42, 42, 0.95)' : 'rgba(43, 255, 122, 0.95)';
      ctx.shadowBlur = 16;
    }
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(8, 11, 17, 0.9)';
    ctx.lineWidth = 0.22;
    ctx.stroke();
  }
  ctx.restore();
  if (showGrid) paintGridBoxes(ctx, track, fieldSize);
}
