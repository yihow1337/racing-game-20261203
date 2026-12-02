// The game's type and panel furniture, in one place so every screen looks like the same
// broadcast. Font stacks name locally installed families and fall back to the browser's own
// sans: nothing is ever fetched. Letter tracking is done by hand, a glyph at a time, so a
// headline looks the same in any browser.

/** Heavy condensed display face, for the wordmark, the speed and the headlines. */
export const DISPLAY_FACE = "'Anton', 'Archivo Black', 'Arial Black', 'Helvetica Neue', system-ui, sans-serif";
/** Condensed numerals and labels for the timing panels. */
export const DATA_FACE = "'Barlow Condensed', 'Oswald', 'Arial Narrow', system-ui, sans-serif";
/** The everyday interface face. */
export const TEXT_FACE = "'Barlow Semi Condensed', 'Barlow', system-ui, sans-serif";

export function displayFont(size) {
  return `${size}px ${DISPLAY_FACE}`;
}

export function dataFont(size, weight = 700) {
  return `${weight} ${size}px ${DATA_FACE}`;
}

export function textFont(size, weight = 600) {
  return `${weight} ${size}px ${TEXT_FACE}`;
}

/** Width of `label` once `tracking` pixels are added between glyphs. */
export function trackedWidth(ctx, label, tracking) {
  let width = 0;
  for (const glyph of label) width += ctx.measureText(glyph).width + tracking;
  return Math.max(0, width - tracking);
}

/**
 * Draws `label` with letter tracking. `align` is 'left', 'center' or 'right'; when `stroke`
 * is given each glyph is outlined first, which keeps a headline readable over the asphalt.
 */
export function drawTracked(ctx, label, x, y, { tracking = 2, align = 'left', fill, stroke, strokeWidth = 4 } = {}) {
  const width = trackedWidth(ctx, label, tracking);
  let cursor = align === 'center' ? x - width / 2 : align === 'right' ? x - width : x;
  const previousAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  for (const glyph of label) {
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = strokeWidth;
      ctx.lineJoin = 'round';
      ctx.strokeText(glyph, cursor, y);
    }
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fillText(glyph, cursor, y);
    }
    cursor += ctx.measureText(glyph).width + tracking;
  }
  ctx.textAlign = previousAlign;
  return width;
}

/** A rounded rectangle path, ready to fill or stroke. */
export function roundRectPath(ctx, x, y, width, height, radius = 6) {
  const r = Math.min(radius, Math.abs(width) / 2, Math.abs(height) / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/** One HUD panel: smoked glass, a hairline edge and an optional accent rule up its left side. */
export function drawPanel(ctx, x, y, width, height, { radius = 8, fill = 'rgba(8, 12, 20, 0.72)', stroke = 'rgba(132, 164, 208, 0.35)', accent = null, accentWidth = 4 } = {}) {
  roundRectPath(ctx, x, y, width, height, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  if (accent) {
    ctx.save();
    roundRectPath(ctx, x, y, width, height, radius);
    ctx.clip();
    ctx.fillStyle = accent;
    ctx.fillRect(x, y, accentWidth, height);
    ctx.restore();
  }
}

/** A left-to-right meter: `value` is 0..1. */
export function drawMeter(ctx, x, y, width, height, value, { fill = '#35e0ff', back = 'rgba(255,255,255,0.14)', radius = 3, glow = true } = {}) {
  roundRectPath(ctx, x, y, width, height, radius);
  ctx.fillStyle = back;
  ctx.fill();
  const filled = Math.max(0, Math.min(1, value)) * width;
  if (filled <= 0.5) return;
  ctx.save();
  roundRectPath(ctx, x, y, width, height, radius);
  ctx.clip();
  if (glow) {
    ctx.shadowColor = fill;
    ctx.shadowBlur = 10;
  }
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, filled, height);
  ctx.restore();
}

/** `rgba()` from a `#rrggbb` string. */
export function withAlpha(hex, alpha) {
  const value = hex.replace('#', '');
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value;
  const r = Number.parseInt(full.slice(0, 2), 16);
  const g = Number.parseInt(full.slice(2, 4), 16);
  const b = Number.parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
