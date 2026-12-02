// The mini-map: the whole circuit's shape in one panel, with the start/finish line marked,
// the Surge Line's own route and a dot for every car in the field. It is the element that lets
// a single frame say which circuit this is.

import { drawPanel, dataFont, withAlpha } from '../render/typeFaces.js';

/** Fits the circuit's bounds into a box and returns the world-to-panel transform. */
function mapFit(track, x, y, width, height, pad = 12) {
  const bounds = track.bounds;
  const scale = Math.min((width - pad * 2) / bounds.width, (height - pad * 2) / bounds.height);
  const offsetX = x + width / 2 - (bounds.minX + bounds.width / 2) * scale;
  const offsetY = y + height / 2 - (bounds.minY + bounds.height / 2) * scale;
  return { scale, offsetX, offsetY, to: (wx, wy) => ({ x: offsetX + wx * scale, y: offsetY + wy * scale }) };
}

/** The circuit's ribbon, as a thick stroke with a thin centre dash. */
export function paintTrackRibbon(ctx, track, fit, { width = 5, colour = '#313b4c', line = true } = {}) {
  ctx.beginPath();
  for (let i = 0; i <= track.count; i++) {
    const s = track.samples[i % track.count];
    const point = fit.to(s.x, s.y);
    if (i === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  }
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = width + 2;
  ctx.strokeStyle = 'rgba(6, 9, 15, 0.85)';
  ctx.stroke();
  ctx.lineWidth = width;
  ctx.strokeStyle = colour;
  ctx.stroke();
  if (!line) return;
  ctx.save();
  ctx.setLineDash([3, 4]);
  ctx.lineWidth = Math.max(1, width * 0.22);
  ctx.strokeStyle = 'rgba(53, 224, 255, 0.75)';
  ctx.beginPath();
  for (let i = 0; i <= track.count; i++) {
    const idx = i % track.count;
    const s = track.samples[idx];
    const off = track.lineOffset[idx];
    const point = fit.to(s.x + s.nx * off, s.y + s.ny * off);
    if (i === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

/** The chequered tick across the circuit at s = 0. */
export function paintStartTick(ctx, track, fit, size = 7) {
  const start = track.sampleAt(0);
  const a = fit.to(start.x + start.nx * start.hw, start.y + start.ny * start.hw);
  const b = fit.to(start.x - start.nx * start.hw, start.y - start.ny * start.hw);
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.lineWidth = size * 0.42;
  ctx.setLineDash([size * 0.32, size * 0.32]);
  ctx.strokeStyle = '#f6f8fc';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

/** The whole mini-map panel, as the HUD shows it during a race. */
export function paintTrackMap(ctx, race, x, y, width, height) {
  const track = race.track;
  drawPanel(ctx, x, y, width, height, { radius: 10, fill: 'rgba(7, 10, 17, 0.78)', accent: '#35e0ff' });
  const fit = mapFit(track, x, y + 6, width, height - 26, 16);
  paintTrackRibbon(ctx, track, fit, { width: 5.5 });
  paintStartTick(ctx, track, fit, 8);

  for (const entrant of race.entrants) {
    const car = entrant.car;
    const point = fit.to(car.x, car.y);
    ctx.beginPath();
    ctx.arc(point.x, point.y, entrant.isPlayer ? 4.6 : 3.4, 0, Math.PI * 2);
    ctx.fillStyle = entrant.entry.livery.body;
    ctx.fill();
    ctx.lineWidth = entrant.isPlayer ? 1.8 : 1;
    ctx.strokeStyle = entrant.isPlayer ? '#ffffff' : 'rgba(5, 8, 14, 0.9)';
    ctx.stroke();
  }

  ctx.font = dataFont(15, 700);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#e8f1ff';
  ctx.fillText(track.name.toUpperCase(), x + 12, y + height - 8);
  ctx.textAlign = 'right';
  ctx.fillStyle = withAlpha('#9fb4cc', 0.95);
  ctx.fillText(`${(track.length / 1000).toFixed(2)} KM`, x + width - 12, y + height - 8);
  ctx.textAlign = 'left';
}

/** A map preview for the menu's circuit cards. */
export function paintTrackPreview(ctx, track, x, y, width, height, { ribbon = 4 } = {}) {
  const fit = mapFit(track, x, y, width, height, 10);
  paintTrackRibbon(ctx, track, fit, { width: ribbon, colour: '#3a4557' });
  paintStartTick(ctx, track, fit, 6);
}
