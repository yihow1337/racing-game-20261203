// The look of speed: skid marks burned into the asphalt, tyre smoke and dust under the cars,
// sparks and confetti over them, radial streaks across the frame and a vignette that tightens
// as the speed climbs. Screen-space passes take the raw canvas size; world passes run inside
// the camera transform.

import { clamp } from '../util/mathUtil.js';
import { inView } from './raceCamera.js';
import { withAlpha } from './typeFaces.js';

/** Rubber left on the road. Marks are drawn under everything the cars do next. */
export function paintSkidMarks(ctx, fx, bounds) {
  ctx.save();
  ctx.fillStyle = '#0a0b0e';
  for (const mark of fx.marks) {
    if (!inView(bounds, mark.x, mark.y, 2)) continue;
    ctx.globalAlpha = mark.alpha;
    ctx.save();
    ctx.translate(mark.x, mark.y);
    ctx.rotate(mark.heading);
    ctx.fillRect(-mark.length / 2, -mark.width / 2, mark.length, mark.width);
    ctx.restore();
  }
  ctx.restore();
}

/** Smoke and dust: the clouds that sit on the ground, painted before the cars. */
export function paintGroundParticles(ctx, fx, bounds) {
  ctx.save();
  for (const p of fx.particles) {
    if (p.kind !== 'smoke' && p.kind !== 'dust') continue;
    if (!inView(bounds, p.x, p.y, p.size + 4)) continue;
    const fade = 1 - p.life / p.span;
    ctx.globalAlpha = p.alpha * fade * fade;
    ctx.fillStyle = p.kind === 'smoke' ? `rgb(${p.tint}, ${p.tint}, ${p.tint + 6})` : p.colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Sparks, boost flare, confetti and impact flashes: painted over the cars. */
export function paintAirParticles(ctx, fx, bounds) {
  ctx.save();
  for (const flash of fx.flashes) {
    if (!inView(bounds, flash.x, flash.y, flash.size + 4)) continue;
    const fade = 1 - flash.life / flash.span;
    const glow = ctx.createRadialGradient(flash.x, flash.y, 0, flash.x, flash.y, flash.size);
    glow.addColorStop(0, `rgba(255, 226, 170, ${0.8 * fade})`);
    glow.addColorStop(1, 'rgba(255, 170, 60, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(flash.x, flash.y, flash.size, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const p of fx.particles) {
    if (p.kind === 'smoke' || p.kind === 'dust') continue;
    if (!inView(bounds, p.x, p.y, p.size + 4)) continue;
    const fade = 1 - p.life / p.span;
    if (p.kind === 'spark') {
      ctx.globalAlpha = fade;
      ctx.strokeStyle = fade > 0.6 ? '#fff6d8' : '#ff9d3a';
      ctx.lineWidth = p.size * 0.5;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
      ctx.stroke();
    } else if (p.kind === 'flare') {
      ctx.globalAlpha = fade * 0.7;
      ctx.fillStyle = '#9ef0ff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'confetti') {
      ctx.globalAlpha = fade;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.colour;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    }
  }
  ctx.restore();
}

/** Radial streaks from the centre of the frame: the faster the car, the longer they run. */
export function paintSpeedLines(ctx, width, height, speedShare, clock, boosting) {
  const strength = clamp((speedShare - 0.34) / 0.66, 0, 1);
  if (strength <= 0.02 && !boosting) return;
  const count = 46;
  const cx = width / 2;
  const cy = height / 2;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.sin(i * 12.9898) * 0.4;
    const spin = ((i * 37 + clock * 140) % 100) / 100;
    const inner = 300 + spin * 230;
    const length = (60 + strength * 190) * (0.4 + spin * 0.8);
    const alpha = (boosting ? 0.2 : 0.11) * strength * (1 - spin * 0.5);
    ctx.strokeStyle = boosting ? `rgba(150, 236, 255, ${alpha})` : `rgba(214, 232, 255, ${alpha})`;
    ctx.lineWidth = 1.6 + strength * 2.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner * 0.62);
    ctx.lineTo(cx + Math.cos(angle) * (inner + length), cy + Math.sin(angle) * (inner + length) * 0.62);
    ctx.stroke();
  }
  ctx.restore();
}

/** A vignette that closes in with speed, plus a cyan wash while the Surge is lit. */
export function paintVignette(ctx, width, height, speedShare, boosting) {
  const grad = ctx.createRadialGradient(width / 2, height / 2, height * 0.3, width / 2, height / 2, height * (0.98 - speedShare * 0.22));
  grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  grad.addColorStop(1, `rgba(2, 4, 9, ${0.5 + speedShare * 0.22})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  if (boosting) {
    ctx.fillStyle = withAlpha('#35e0ff', 0.07);
    ctx.fillRect(0, 0, width, height);
  }
}

/** Dust haze tint over the whole frame when the car is off the asphalt. */
export function paintOffTrackHaze(ctx, width, height, colour, strength) {
  if (strength <= 0.01) return;
  ctx.fillStyle = withAlpha(colour, 0.16 * strength);
  ctx.fillRect(0, 0, width, height);
}
