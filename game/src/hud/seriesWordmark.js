// The APEX SURGE wordmark, drawn as vector type so it reads the same everywhere: a double
// chevron, APEX in white, SURGE in Surge cyan, on an underline rule. Used by the title screen,
// the broadcast strap during a race and the result board.

import { displayFont, drawTracked, trackedWidth } from '../render/typeFaces.js';

export const SURGE_CYAN = '#35e0ff';
export const APEX_PINK = '#ff3da6';

/**
 * Paints the wordmark with its baseline at `y`. Returns its width so callers can lay out
 * around it. `align` is 'left' or 'center'.
 */
export function paintWordmark(ctx, x, y, size, { align = 'left', glow = true, subdued = false } = {}) {
  const tracking = size * 0.045;
  ctx.save();
  ctx.font = displayFont(size);
  ctx.textBaseline = 'alphabetic';
  const apexWidth = trackedWidth(ctx, 'APEX', tracking);
  const surgeWidth = trackedWidth(ctx, 'SURGE', tracking);
  const chevron = size * 0.74;
  const gap = size * 0.26;
  const total = chevron + gap * 0.6 + apexWidth + gap + surgeWidth;
  const left = align === 'center' ? x - total / 2 : x;

  // Double chevron, leaning into the type.
  ctx.save();
  ctx.translate(left, y);
  if (glow) {
    ctx.shadowColor = 'rgba(53, 224, 255, 0.55)';
    ctx.shadowBlur = size * 0.4;
  }
  for (let i = 0; i < 2; i++) {
    const offset = i * size * 0.3;
    ctx.fillStyle = i === 0 ? SURGE_CYAN : APEX_PINK;
    ctx.beginPath();
    ctx.moveTo(offset, -size * 0.74);
    ctx.lineTo(offset + size * 0.3, -size * 0.74);
    ctx.lineTo(offset + size * 0.16, -size * 0.37);
    ctx.lineTo(offset + size * 0.3, 0);
    ctx.lineTo(offset, 0);
    ctx.lineTo(offset - size * 0.14, -size * 0.37);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  let cursor = left + chevron + gap * 0.6;
  ctx.save();
  if (glow) {
    ctx.shadowColor = 'rgba(8, 12, 20, 0.85)';
    ctx.shadowBlur = size * 0.2;
  }
  drawTracked(ctx, 'APEX', cursor, y, { tracking, fill: subdued ? '#c4d2e6' : '#ffffff' });
  cursor += apexWidth + gap;
  drawTracked(ctx, 'SURGE', cursor, y, { tracking, fill: subdued ? '#6fb9cc' : SURGE_CYAN });
  ctx.restore();

  ctx.fillStyle = subdued ? 'rgba(111, 185, 204, 0.45)' : 'rgba(53, 224, 255, 0.75)';
  ctx.fillRect(left, y + size * 0.14, total, Math.max(1.5, size * 0.045));
  ctx.restore();
  return total;
}

/** The series line that sits under the wordmark on the title screen. */
export function paintSeriesLine(ctx, x, y, size, label) {
  ctx.save();
  ctx.font = `600 ${size}px 'Barlow Semi Condensed', system-ui, sans-serif`;
  ctx.textBaseline = 'alphabetic';
  drawTracked(ctx, label, x, y, { tracking: size * 0.26, align: 'center', fill: 'rgba(206, 224, 246, 0.82)' });
  ctx.restore();
}
