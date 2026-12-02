// The race HUD, laid out like a broadcast: the wordmark strap across the top, lap and
// position top left, the timing tower and lap times top right, the speed cluster bottom left,
// the mini-map bottom right and the Surge meter across the bottom. Everything is in logical
// 1280x720 pixels and nothing sits over the middle of the road.

import { clamp, toKph } from '../util/mathUtil.js';
import { formatGap, formatLapTime } from '../race/lapTimer.js';
import { liveMessage } from '../race/raceDirector.js';
import { ordinal } from '../race/standings.js';
import { dataFont, displayFont, drawMeter, drawPanel, drawTracked, textFont, withAlpha } from '../render/typeFaces.js';
import { paintTrackMap } from './trackMap.js';
import { paintWordmark } from './seriesWordmark.js';

export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 720;

/** The strap that names the game and the circuit. */
function paintBroadcastStrap(ctx, race) {
  const x = 384;
  const y = 14;
  const width = 512;
  const height = 64;
  drawPanel(ctx, x, y, width, height, { radius: 10, fill: 'rgba(6, 9, 16, 0.84)', stroke: 'rgba(53, 224, 255, 0.38)' });
  paintWordmark(ctx, x + 20, y + 43, 31);
  ctx.fillStyle = 'rgba(104, 136, 176, 0.5)';
  ctx.fillRect(x + 244, y + 12, 1, height - 24);
  ctx.font = dataFont(23, 700);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f2f7ff';
  ctx.fillText(race.track.name.toUpperCase(), x + 262, y + 30);
  ctx.font = textFont(13, 600);
  ctx.fillStyle = 'rgba(159, 180, 204, 0.95)';
  ctx.fillText(`${race.track.locale.toUpperCase()} · ${race.laps} LAPS`, x + 262, y + 50);
}

/** LAP 2/3. */
function paintLapPanel(ctx, race) {
  const timer = race.player.timer;
  const lap = Math.min(timer.lap, timer.totalLaps);
  drawPanel(ctx, 24, 16, 160, 94, { radius: 10, accent: '#35e0ff' });
  ctx.textBaseline = 'alphabetic';
  ctx.font = textFont(14, 700);
  drawTracked(ctx, 'LAP', 44, 42, { tracking: 2.4, fill: 'rgba(159, 180, 204, 0.95)' });
  ctx.font = displayFont(52);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(lap), 42, 94);
  const lapWidth = ctx.measureText(String(lap)).width;
  ctx.font = displayFont(30);
  ctx.fillStyle = 'rgba(190, 208, 232, 0.9)';
  ctx.fillText(`/${timer.totalLaps}`, 46 + lapWidth, 94);
  if (timer.lap === timer.totalLaps && race.phase !== 'classified') {
    ctx.font = textFont(12, 700);
    drawTracked(ctx, 'FINAL', 118, 42, { tracking: 1.6, fill: '#ffd33d' });
  }
}

/** P2 of 6. */
function paintPositionPanel(ctx, race) {
  const player = race.player;
  drawPanel(ctx, 192, 16, 148, 94, { radius: 10, accent: '#ff3da6' });
  ctx.textBaseline = 'alphabetic';
  ctx.font = textFont(14, 700);
  drawTracked(ctx, 'POSITION', 212, 42, { tracking: 2.2, fill: 'rgba(159, 180, 204, 0.95)' });
  ctx.font = displayFont(52);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  const label = `P${player.position}`;
  ctx.fillText(label, 210, 94);
  const width = ctx.measureText(label).width;
  ctx.font = displayFont(26);
  ctx.fillStyle = 'rgba(190, 208, 232, 0.9)';
  ctx.fillText(`/${race.entrants.length}`, 214 + width, 94);
}

/** The timing tower: the whole field, with the gap to the car ahead. */
function paintTimingTower(ctx, race) {
  const x = 974;
  const y = 16;
  const width = 282;
  const rowHeight = 25;
  const height = 34 + race.order.length * rowHeight + 8;
  drawPanel(ctx, x, y, width, height, { radius: 10, fill: 'rgba(6, 9, 16, 0.8)' });
  ctx.textBaseline = 'alphabetic';
  ctx.font = textFont(12, 700);
  drawTracked(ctx, 'RUNNING ORDER', x + 14, y + 23, { tracking: 2, fill: 'rgba(159, 180, 204, 0.9)' });
  ctx.textAlign = 'right';
  drawTracked(ctx, 'INTERVAL', x + width - 14, y + 23, { tracking: 1.6, align: 'right', fill: 'rgba(159, 180, 204, 0.9)' });
  ctx.textAlign = 'left';

  race.order.forEach((entrant, index) => {
    const rowY = y + 32 + index * rowHeight;
    if (entrant.isPlayer) {
      ctx.fillStyle = 'rgba(53, 224, 255, 0.16)';
      ctx.fillRect(x + 6, rowY, width - 12, rowHeight - 2);
      ctx.fillStyle = '#35e0ff';
      ctx.fillRect(x + 6, rowY, 2.5, rowHeight - 2);
    }
    const baseline = rowY + 18;
    ctx.font = dataFont(17, 700);
    ctx.fillStyle = 'rgba(206, 222, 244, 0.95)';
    ctx.textAlign = 'right';
    ctx.fillText(String(index + 1), x + 30, baseline);
    ctx.textAlign = 'left';
    ctx.fillStyle = entrant.entry.livery.body;
    ctx.fillRect(x + 38, rowY + 4, 6, rowHeight - 10);
    ctx.font = dataFont(17, 700);
    ctx.fillStyle = entrant.isPlayer ? '#ffffff' : '#dde7f6';
    ctx.fillText(`${entrant.entry.number}`, x + 50, baseline);
    ctx.fillStyle = entrant.isPlayer ? '#ffffff' : '#b9c8dd';
    ctx.fillText(entrant.entry.tag, x + 78, baseline);
    ctx.font = textFont(13, 600);
    ctx.fillStyle = 'rgba(150, 170, 196, 0.9)';
    ctx.fillText(entrant.entry.driver, x + 118, baseline);
    ctx.textAlign = 'right';
    ctx.font = dataFont(17, 700);
    if (entrant.finished) {
      ctx.fillStyle = '#b8f03a';
      ctx.fillText('FIN', x + width - 14, baseline);
    } else if (index === 0) {
      ctx.fillStyle = '#ffd33d';
      ctx.fillText('LEADER', x + width - 14, baseline);
    } else {
      ctx.fillStyle = entrant.isPlayer ? '#ffffff' : '#cfdcee';
      ctx.fillText(formatGap(entrant.gapAhead), x + width - 14, baseline);
    }
    ctx.textAlign = 'left';
  });
  return y + height;
}

/** Best and last lap, with the sector lights for the lap in progress. */
function paintLapTimes(ctx, race, top) {
  const x = 974;
  const width = 282;
  const height = 74;
  drawPanel(ctx, x, top + 8, width, height, { radius: 10, fill: 'rgba(6, 9, 16, 0.8)' });
  const timer = race.player.timer;
  ctx.textBaseline = 'alphabetic';
  ctx.font = textFont(12, 700);
  drawTracked(ctx, 'THIS LAP', x + 14, top + 30, { tracking: 1.8, fill: 'rgba(159, 180, 204, 0.9)' });
  ctx.font = dataFont(26, 700);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(formatLapTime(timer.currentLap), x + 14, top + 58);
  ctx.textAlign = 'right';
  ctx.font = textFont(12, 700);
  drawTracked(ctx, 'BEST', x + width - 14, top + 30, { tracking: 1.8, align: 'right', fill: 'rgba(159, 180, 204, 0.9)' });
  ctx.font = dataFont(22, 700);
  ctx.fillStyle = timer.bestLap === null ? 'rgba(206, 222, 244, 0.6)' : '#b8f03a';
  ctx.fillText(formatLapTime(timer.bestLap), x + width - 14, top + 56);
  ctx.textAlign = 'left';
  for (let i = 0; i < 3; i++) {
    const done = timer.sectorTimes[i] !== null;
    const best = done && timer.bestSectors[i] !== null && timer.sectorTimes[i] <= timer.bestSectors[i];
    ctx.fillStyle = !done ? 'rgba(120, 140, 166, 0.35)' : best ? '#b8f03a' : '#ffd33d';
    ctx.fillRect(x + 150 + i * 24, top + 44, 18, 5);
  }
}

/** Speed, gear and the rev arc: the loudest thing on the screen. */
function paintSpeedCluster(ctx, race) {
  const car = race.player.car;
  const x = 24;
  const y = 568;
  const width = 322;
  const height = 128;
  drawPanel(ctx, x, y, width, height, { radius: 12, fill: 'rgba(6, 9, 16, 0.8)' });

  // Rev arc over the top of the panel.
  const cx = x + 150;
  const cy = y + 112;
  const radius = 104;
  ctx.lineCap = 'butt';
  ctx.lineWidth = 9;
  ctx.strokeStyle = 'rgba(132, 164, 208, 0.22)';
  ctx.beginPath();
  ctx.arc(cx, cy, radius, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();
  const rev = clamp(car.rpm, 0, 1.05);
  const sweep = Math.PI * 1.08 + rev * Math.PI * 0.84;
  ctx.strokeStyle = rev > 0.92 ? '#ff4d6a' : rev > 0.74 ? '#ffd33d' : '#35e0ff';
  ctx.shadowColor = ctx.strokeStyle;
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, Math.PI * 1.08, sweep);
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'right';
  ctx.font = displayFont(76);
  ctx.fillStyle = '#ffffff';
  const kph = String(Math.max(0, toKph(car.speed)));
  ctx.fillText(kph, x + 186, y + 104);
  ctx.textAlign = 'left';
  ctx.font = textFont(18, 700);
  drawTracked(ctx, 'KM/H', x + 194, y + 104, { tracking: 2, fill: '#9fb4cc' });
  ctx.font = textFont(12, 700);
  drawTracked(ctx, 'GEAR', x + 250, y + 42, { tracking: 2, fill: 'rgba(159, 180, 204, 0.9)' });
  ctx.font = displayFont(54);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd33d';
  ctx.fillText(String(car.gear), x + 274, y + 100);
  ctx.textAlign = 'left';
}

/** The Surge meter and the tyre temperature bar: the hook, in one strip. */
function paintSurgeMeter(ctx, race) {
  const car = race.player.car;
  const width = 404;
  const x = (VIEW_WIDTH - width) / 2;
  const y = 626;
  const height = 70;
  const ready = car.surge >= 1;
  const boosting = car.boostTimer > 0;
  drawPanel(ctx, x, y, width, height, {
    radius: 12,
    fill: 'rgba(6, 9, 16, 0.82)',
    stroke: ready || boosting ? 'rgba(53, 224, 255, 0.8)' : 'rgba(132, 164, 208, 0.3)',
  });
  ctx.textBaseline = 'alphabetic';
  ctx.font = textFont(13, 700);
  drawTracked(ctx, boosting ? 'SURGE LIT' : ready ? 'SURGE READY — SHIFT' : 'SURGE', x + 16, y + 26, {
    tracking: 2.2,
    fill: ready || boosting ? '#35e0ff' : 'rgba(159, 180, 204, 0.95)',
  });
  ctx.textAlign = 'right';
  ctx.font = dataFont(15, 700);
  ctx.fillStyle = 'rgba(190, 208, 232, 0.9)';
  ctx.fillText(`${Math.round(car.surge * 100)}%`, x + width - 16, y + 26);
  ctx.textAlign = 'left';
  const pulse = ready ? 0.7 + 0.3 * Math.sin(race.clock * 7) : 1;
  ctx.save();
  ctx.globalAlpha = pulse;
  drawMeter(ctx, x + 16, y + 32, width - 32, 14, boosting ? car.boostTimer / 2.4 : car.surge, {
    fill: boosting ? '#ffffff' : '#35e0ff',
  });
  ctx.restore();
  ctx.font = textFont(11, 700);
  drawTracked(ctx, 'TYRES', x + 16, y + 62, { tracking: 1.8, fill: 'rgba(159, 180, 204, 0.8)' });
  const heat = clamp(car.tyreHeat / 1.2, 0, 1);
  drawMeter(ctx, x + 60, y + 52, width - 76, 8, heat, {
    fill: heat > 0.72 ? '#ff5f4a' : heat > 0.4 ? '#ffd33d' : '#7fd4ff',
    glow: false,
  });
}

/** The big centre callout: apexes, lap changes, the flag. */
function paintCallout(ctx, race) {
  const message = liveMessage(race);
  if (message === null) return;
  const fade = clamp(1 - (message.age / message.span) ** 3, 0, 1);
  const rise = (1 - clamp(message.age / 0.3, 0, 1)) * 14;
  const colour = message.tone === 'surge' ? '#35e0ff' : message.tone === 'warn' ? '#ffd33d' : message.tone === 'flag' ? '#ffffff' : '#e8f1ff';
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.textBaseline = 'alphabetic';
  ctx.font = displayFont(58);
  drawTracked(ctx, message.text, VIEW_WIDTH / 2, 200 + rise, {
    tracking: 3,
    align: 'center',
    fill: colour,
    stroke: 'rgba(4, 7, 12, 0.85)',
    strokeWidth: 7,
  });
  if (message.sub !== '') {
    ctx.font = textFont(19, 700);
    drawTracked(ctx, message.sub, VIEW_WIDTH / 2, 228 + rise, {
      tracking: 2.6,
      align: 'center',
      fill: 'rgba(226, 238, 252, 0.95)',
      stroke: 'rgba(4, 7, 12, 0.8)',
      strokeWidth: 5,
    });
  }
  ctx.restore();
}

/** Five reds over the frame while the grid waits. */
function paintStartLights(ctx, race) {
  if (race.phase !== 'lights') return;
  const count = 5;
  const spacing = 74;
  const y = 158;
  ctx.save();
  drawPanel(ctx, VIEW_WIDTH / 2 - 212, y - 48, 424, 96, { radius: 14, fill: 'rgba(6, 9, 16, 0.72)' });
  for (let i = 0; i < count; i++) {
    const x = VIEW_WIDTH / 2 + (i - (count - 1) / 2) * spacing;
    const on = i < race.lights;
    ctx.beginPath();
    ctx.arc(x, y, 25, 0, Math.PI * 2);
    ctx.fillStyle = on ? '#ff2a2a' : 'rgba(40, 20, 26, 0.9)';
    if (on) {
      ctx.shadowColor = 'rgba(255, 42, 42, 0.95)';
      ctx.shadowBlur = 26;
    }
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(140, 160, 190, 0.5)';
    ctx.stroke();
  }
  ctx.restore();
  ctx.font = textFont(16, 700);
  drawTracked(ctx, 'HOLD THE REVS — LIGHTS OUT WHEN THEY GO DARK', VIEW_WIDTH / 2, 248, {
    tracking: 2.6,
    align: 'center',
    fill: 'rgba(226, 238, 252, 0.9)',
    stroke: 'rgba(4, 7, 12, 0.75)',
    strokeWidth: 4,
  });
}

/** The control reminder, shown while the grid waits and on the opening lap. */
function paintControlHint(ctx, race) {
  if (race.phase !== 'lights' && race.raceTime > 9) return;
  ctx.save();
  ctx.globalAlpha = race.phase === 'lights' ? 0.95 : clamp((9 - race.raceTime) / 3, 0, 1);
  ctx.font = textFont(14, 600);
  drawTracked(ctx, 'ARROWS STEER · UP THROTTLE · DOWN BRAKE · SHIFT SPENDS SURGE', VIEW_WIDTH / 2, 560, {
    tracking: 1.4,
    align: 'center',
    fill: 'rgba(198, 216, 240, 0.9)',
    stroke: 'rgba(4, 7, 12, 0.8)',
    strokeWidth: 4,
  });
  ctx.restore();
}

/** A tag over the car directly ahead of the player, so a battle reads in one frame. */
export function paintBattleTag(ctx, race, camera) {
  const player = race.player;
  const target = race.order[player.position - 2];
  if (target === undefined || target === player) return;
  const car = target.car;
  const screenX = (car.x - camera.x) * camera.zoom + VIEW_WIDTH / 2;
  const screenY = (car.y - camera.y) * camera.zoom + VIEW_HEIGHT / 2;
  if (screenX < 40 || screenX > VIEW_WIDTH - 40 || screenY < 40 || screenY > VIEW_HEIGHT - 120) return;
  const label = `P${target.position} ${target.entry.tag}`;
  const gap = formatGap(player.gapAhead);
  ctx.save();
  ctx.font = dataFont(15, 700);
  const width = ctx.measureText(`${label}  ${gap}`).width + 20;
  drawPanel(ctx, screenX - width / 2, screenY - 54, width, 24, { radius: 6, fill: 'rgba(6, 9, 16, 0.78)', stroke: withAlpha(target.entry.livery.body, 0.8) });
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = target.entry.livery.body;
  ctx.fillText(label, screenX - width / 2 + 10, screenY - 37);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(gap, screenX + width / 2 - 10, screenY - 37);
  ctx.textAlign = 'left';
  ctx.restore();
}

/** Draws the whole HUD for the current race state. */
export function paintHud(ctx, race, camera) {
  paintBroadcastStrap(ctx, race);
  paintLapPanel(ctx, race);
  paintPositionPanel(ctx, race);
  const towerBottom = paintTimingTower(ctx, race);
  paintLapTimes(ctx, race, towerBottom);
  paintSpeedCluster(ctx, race);
  paintSurgeMeter(ctx, race);
  paintTrackMap(ctx, race, VIEW_WIDTH - 24 - 212, VIEW_HEIGHT - 24 - 212, 212, 212);
  paintBattleTag(ctx, race, camera);
  paintStartLights(ctx, race);
  paintControlHint(ctx, race);
  paintCallout(ctx, race);
}

/** The ordinal the finish overlay prints, re-exported so the result board shares it. */
export { ordinal };
