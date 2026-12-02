// The six cars, seen from above. Every silhouette is drawn from its own outline so the field
// can be told apart in a still frame: the Kestrel's wing, the Marlin's long nose, the Brindle's
// box, the Vexel's twin fins, the Harrow's wide arches, the Noctis teardrop. Shared furniture —
// wheels, shadow, lights, boost flare, hot tyres — is painted the same way for all of them.

import { clamp } from '../util/mathUtil.js';
import { DATA_FACE, withAlpha } from './typeFaces.js';

/** Metres, as the physics sees them: length along the car, width across. */
export const CAR_SIZES = {
  wedge: { length: 4.85, width: 2.1 },
  gt: { length: 4.95, width: 2.05 },
  rally: { length: 4.15, width: 1.95 },
  dart: { length: 4.7, width: 1.9 },
  widebody: { length: 4.8, width: 2.25 },
  coupe: { length: 4.55, width: 2.0 },
};

function polygon(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
}

/** A side-to-side sheen across the bodywork. */
function bodyGradient(ctx, livery, width) {
  const grad = ctx.createLinearGradient(0, -width / 2, 0, width / 2);
  grad.addColorStop(0, livery.dark);
  grad.addColorStop(0.32, livery.body);
  grad.addColorStop(0.62, livery.body);
  grad.addColorStop(1, livery.dark);
  return grad;
}

function paintWedge(ctx, livery, size) {
  const { length: l, width: w } = size;
  polygon(ctx, [[l / 2, -0.32], [l / 2 - 0.5, -w / 2 + 0.5], [-l / 2 + 1.0, -w / 2], [-l / 2 + 0.3, -w / 2 + 0.2], [-l / 2 + 0.3, w / 2 - 0.2], [-l / 2 + 1.0, w / 2], [l / 2 - 0.5, w / 2 - 0.5], [l / 2, 0.32]]);
  ctx.fillStyle = bodyGradient(ctx, livery, w);
  ctx.fill();
  ctx.fillStyle = livery.accent;
  ctx.fillRect(-l / 2 + 1.1, -0.3, l * 0.62, 0.6);
  ctx.fillStyle = livery.glass;
  polygon(ctx, [[0.9, -0.62], [-0.5, -0.78], [-0.5, 0.78], [0.9, 0.62]]);
  ctx.fill();
  ctx.fillStyle = livery.trim;
  ctx.fillRect(-l / 2 + 0.05, -w / 2 - 0.1, 0.5, w + 0.2);
  ctx.fillStyle = withAlpha('#000000', 0.35);
  ctx.fillRect(-l / 2 + 0.6, -w / 2 + 0.25, 0.4, w - 0.5);
}

function paintGt(ctx, livery, size) {
  const { length: l, width: w } = size;
  polygon(ctx, [[l / 2, -0.5], [l / 2 - 0.3, -w / 2 + 0.35], [0.2, -w / 2], [-l / 2 + 0.7, -w / 2 + 0.1], [-l / 2, -w / 2 + 0.55], [-l / 2, w / 2 - 0.55], [-l / 2 + 0.7, w / 2 - 0.1], [0.2, w / 2], [l / 2 - 0.3, w / 2 - 0.35], [l / 2, 0.5]]);
  ctx.fillStyle = bodyGradient(ctx, livery, w);
  ctx.fill();
  ctx.fillStyle = livery.glass;
  polygon(ctx, [[0.3, -0.72], [-1.3, -0.82], [-1.3, 0.82], [0.3, 0.72]]);
  ctx.fill();
  ctx.fillStyle = livery.accent;
  polygon(ctx, [[l / 2 - 0.2, -0.45], [0.4, -0.95], [-l / 2 + 0.3, -0.8], [-l / 2 + 0.3, 0.8], [0.4, 0.95], [l / 2 - 0.2, 0.45]]);
  ctx.globalAlpha = 0.5;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = livery.trim;
  ctx.fillRect(-l / 2 + 0.2, -w / 2 + 0.1, 0.45, w - 0.2);
}

function paintRally(ctx, livery, size) {
  const { length: l, width: w } = size;
  polygon(ctx, [[l / 2, -w / 2 + 0.45], [l / 2, w / 2 - 0.45], [l / 2 - 0.4, w / 2], [-l / 2 + 0.35, w / 2], [-l / 2, w / 2 - 0.4], [-l / 2, -w / 2 + 0.4], [-l / 2 + 0.35, -w / 2], [l / 2 - 0.4, -w / 2]]);
  ctx.fillStyle = bodyGradient(ctx, livery, w);
  ctx.fill();
  ctx.fillStyle = livery.glass;
  ctx.fillRect(-0.35, -0.8, 1.5, 1.6);
  ctx.fillStyle = livery.accent;
  ctx.fillRect(-l / 2 + 0.2, -w / 2 + 0.2, l - 0.4, 0.45);
  ctx.fillRect(-l / 2 + 0.2, w / 2 - 0.65, l - 0.4, 0.45);
  ctx.fillStyle = livery.trim;
  ctx.fillRect(-l / 2 + 0.1, -0.9, 0.5, 1.8);
}

function paintDart(ctx, livery, size) {
  const { length: l, width: w } = size;
  polygon(ctx, [[l / 2, 0], [l / 2 - 1.1, -w / 2 + 0.25], [-l / 2 + 0.9, -w / 2], [-l / 2 + 0.2, -w / 2 + 0.45], [-l / 2 + 0.2, w / 2 - 0.45], [-l / 2 + 0.9, w / 2], [l / 2 - 1.1, w / 2 - 0.25]]);
  ctx.fillStyle = bodyGradient(ctx, livery, w);
  ctx.fill();
  ctx.fillStyle = livery.glass;
  polygon(ctx, [[0.6, 0], [-0.4, -0.7], [-1.4, -0.55], [-1.4, 0.55], [-0.4, 0.7]]);
  ctx.fill();
  ctx.fillStyle = livery.trim;
  for (const side of [-1, 1]) {
    polygon(ctx, [[-l / 2 + 0.3, side * (w / 2 - 0.1)], [-l / 2 + 1.5, side * (w / 2 - 0.3)], [-l / 2 + 1.3, side * (w / 2 + 0.35)], [-l / 2 + 0.2, side * (w / 2 + 0.3)]]);
    ctx.fill();
  }
  ctx.fillStyle = livery.accent;
  ctx.fillRect(-0.2, -0.22, l * 0.42, 0.44);
}

function paintWidebody(ctx, livery, size) {
  const { length: l, width: w } = size;
  polygon(ctx, [[l / 2 - 0.2, -w / 2 + 0.7], [l / 2, -w / 2 + 1.1], [l / 2 - 0.1, w / 2 - 1.1], [l / 2 - 0.2, w / 2 - 0.7], [0.9, w / 2], [-1.2, w / 2], [-l / 2 + 0.2, w / 2 - 0.5], [-l / 2 + 0.2, -w / 2 + 0.5], [-1.2, -w / 2], [0.9, -w / 2]]);
  ctx.fillStyle = bodyGradient(ctx, livery, w);
  ctx.fill();
  ctx.fillStyle = livery.glass;
  polygon(ctx, [[0.5, -0.78], [-1.0, -0.88], [-1.0, 0.88], [0.5, 0.78]]);
  ctx.fill();
  ctx.fillStyle = livery.accent;
  ctx.fillRect(-l / 2 + 0.3, -w / 2 + 0.15, l - 0.6, 0.4);
  ctx.fillRect(-l / 2 + 0.3, w / 2 - 0.55, l - 0.6, 0.4);
  ctx.fillStyle = livery.trim;
  ctx.fillRect(-l / 2 + 0.05, -w / 2 + 0.4, 0.45, w - 0.8);
}

function paintCoupe(ctx, livery, size) {
  const { length: l, width: w } = size;
  ctx.beginPath();
  ctx.ellipse(0, 0, l / 2, w / 2, 0, 0, Math.PI * 2);
  ctx.fillStyle = bodyGradient(ctx, livery, w);
  ctx.fill();
  ctx.fillStyle = livery.glass;
  ctx.beginPath();
  ctx.ellipse(-0.3, 0, 1.5, 0.82, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = livery.accent;
  ctx.fillRect(-l / 2 + 0.6, -0.26, l - 1.2, 0.52);
  ctx.fillStyle = livery.trim;
  polygon(ctx, [[-l / 2 + 0.1, -0.9], [-l / 2 + 0.6, -1.0], [-l / 2 + 0.6, 1.0], [-l / 2 + 0.1, 0.9]]);
  ctx.fill();
}

const BODY_PAINTERS = {
  wedge: paintWedge,
  gt: paintGt,
  rally: paintRally,
  dart: paintDart,
  widebody: paintWidebody,
  coupe: paintCoupe,
};

/** Four tyres, the fronts turned with the wheel. */
function paintWheels(ctx, size, steer, blur) {
  const halfL = size.length / 2 - 0.75;
  const halfW = size.width / 2 - 0.18;
  ctx.fillStyle = '#0b0d12';
  for (const [dx, dy, turn] of [[halfL, -halfW, steer], [halfL, halfW, steer], [-halfL, -halfW, 0], [-halfL, halfW, 0]]) {
    ctx.save();
    ctx.translate(dx, dy);
    ctx.rotate(turn * 0.45);
    ctx.fillRect(-0.62, -0.32, 1.24, 0.64);
    if (blur > 0.2) {
      ctx.fillStyle = withAlpha('#9fb4cc', 0.18 * blur);
      ctx.fillRect(-0.62, -0.1, 1.24, 0.2);
      ctx.fillStyle = '#0b0d12';
    }
    ctx.restore();
  }
}

/** The car's ground shadow, offset toward the circuit's sun. */
function paintCarShadow(ctx, size, sun) {
  ctx.save();
  ctx.translate(Math.cos(sun) * 1.1, Math.sin(sun) * 1.1);
  ctx.globalAlpha = 0.38;
  ctx.fillStyle = '#04060a';
  ctx.beginPath();
  ctx.ellipse(0, 0, size.length * 0.52, size.width * 0.56, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Paints one car at its world position. `options.highlight` rings the player's car,
 * `options.sun` is the circuit's light direction.
 */
export function paintCar(ctx, car, { sun = -2.3, highlight = false, clock = 0 } = {}) {
  const entry = car.entry;
  const size = CAR_SIZES[entry.silhouette] ?? CAR_SIZES.coupe;
  const livery = entry.livery;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.heading);
  paintCarShadow(ctx, size, sun);

  if (highlight) {
    ctx.save();
    ctx.globalAlpha = 0.55 + 0.25 * Math.sin(clock * 4.2);
    ctx.strokeStyle = '#35e0ff';
    ctx.lineWidth = 0.16;
    ctx.beginPath();
    ctx.ellipse(0, 0, size.length * 0.62, size.width * 0.72, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (car.boostTimer > 0) {
    const power = clamp(car.boostTimer / 2.4, 0.25, 1);
    ctx.save();
    ctx.globalAlpha = 0.85;
    const flame = ctx.createLinearGradient(-size.length / 2 - 4 * power, 0, -size.length / 2, 0);
    flame.addColorStop(0, 'rgba(53, 224, 255, 0)');
    flame.addColorStop(0.5, 'rgba(93, 233, 255, 0.55)');
    flame.addColorStop(1, 'rgba(234, 252, 255, 0.95)');
    ctx.fillStyle = flame;
    polygon(ctx, [[-size.length / 2, -0.62], [-size.length / 2 - 4.6 * power, 0], [-size.length / 2, 0.62]]);
    ctx.fill();
    ctx.restore();
  }

  paintWheels(ctx, size, car.steer, clamp(car.speed / 40, 0, 1));
  (BODY_PAINTERS[entry.silhouette] ?? paintCoupe)(ctx, livery, size);

  // Rim light down the sunward flank.
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = '#ffe9c4';
  ctx.lineWidth = 0.1;
  ctx.beginPath();
  ctx.ellipse(0, Math.sin(sun) > 0 ? size.width * 0.36 : -size.width * 0.36, size.length * 0.4, 0.1, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Race number on the engine cover.
  ctx.save();
  ctx.font = `700 1.5px ${DATA_FACE}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = withAlpha('#06080c', 0.75);
  ctx.fillText(String(entry.number), 0, -size.length * 0.26);
  ctx.fillStyle = '#f4f8ff';
  ctx.fillText(String(entry.number), 0, -size.length * 0.28);
  ctx.restore();

  // Lights: headlights always, brake lights under braking.
  ctx.fillStyle = 'rgba(255, 246, 214, 0.95)';
  for (const side of [-1, 1]) ctx.fillRect(size.length / 2 - 0.5, side * (size.width * 0.3) - 0.14, 0.42, 0.28);
  if (car.brake > 0.1) {
    ctx.save();
    ctx.shadowColor = 'rgba(255, 60, 60, 0.9)';
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#ff3b3b';
    for (const side of [-1, 1]) ctx.fillRect(-size.length / 2 + 0.1, side * (size.width * 0.28) - 0.16, 0.34, 0.32);
    ctx.restore();
  }

  // Tyres glowing when they have been worked too hard.
  if (car.tyreHeat > 0.78) {
    const heat = clamp((car.tyreHeat - 0.78) / 0.4, 0, 1);
    ctx.save();
    ctx.globalAlpha = 0.5 * heat;
    ctx.shadowColor = 'rgba(255, 120, 40, 0.9)';
    ctx.shadowBlur = 9;
    ctx.fillStyle = '#ff7a28';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(-size.length / 2 + 0.75, side * (size.width / 2 - 0.18), 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

/** The same body, drawn flat for the menu's car cards (no wheels turned, no lights). */
export function paintCarPortrait(ctx, entry, x, y, scale, angle = 0) {
  const size = CAR_SIZES[entry.silhouette] ?? CAR_SIZES.coupe;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = '#04060a';
  ctx.beginPath();
  ctx.ellipse(0.5, 0.7, size.length * 0.54, size.width * 0.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  paintWheels(ctx, size, 0, 0);
  (BODY_PAINTERS[entry.silhouette] ?? paintCoupe)(ctx, entry.livery, size);
  ctx.restore();
}
