// The finish screen: the chequered flag, where the player came, and the full classification
// with each car's race time, gap and best lap. It is drawn over the live frame — the cars are
// still rolling down to the line under it — so the circuit stays visible behind the result.

import { formatInterval, formatLapTime } from '../race/lapTimer.js';
import { ordinal } from '../race/standings.js';
import { dataFont, displayFont, drawPanel, drawTracked, textFont, withAlpha } from '../render/typeFaces.js';
import { paintTrackPreview } from './trackMap.js';
import { paintWordmark } from './seriesWordmark.js';

const VIEW_WIDTH = 1280;
const VIEW_HEIGHT = 720;

/** A chequered ribbon, used as the board's header rule. */
function paintChequerRule(ctx, x, y, width, height, cell = 10) {
  for (let col = 0; col * cell < width; col++) {
    for (let row = 0; row * cell < height; row++) {
      ctx.fillStyle = (col + row) % 2 === 0 ? '#f4f7fb' : '#10141c';
      ctx.fillRect(x + col * cell, y + row * cell, Math.min(cell, width - col * cell), Math.min(cell, height - row * cell));
    }
  }
}

/** One classification row. */
function paintRow(ctx, row, x, y, width, height, isPlayer) {
  if (isPlayer) {
    ctx.fillStyle = 'rgba(53, 224, 255, 0.16)';
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = '#35e0ff';
    ctx.fillRect(x, y, 3, height);
  } else if (row.position % 2 === 0) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.fillRect(x, y, width, height);
  }
  const baseline = y + height / 2 + 7;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'right';
  ctx.font = displayFont(24);
  ctx.fillStyle = row.position === 1 ? '#ffd33d' : '#e8f1ff';
  ctx.fillText(String(row.position), x + 44, baseline);
  ctx.textAlign = 'left';
  ctx.fillStyle = row.entry.livery.body;
  ctx.fillRect(x + 58, y + 8, 7, height - 16);
  ctx.font = dataFont(20, 700);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(row.entry.number), x + 74, baseline);
  ctx.fillStyle = isPlayer ? '#ffffff' : '#dbe6f6';
  ctx.fillText(row.entry.name.toUpperCase(), x + 108, baseline);
  ctx.font = textFont(15, 600);
  ctx.fillStyle = 'rgba(159, 180, 204, 0.95)';
  ctx.fillText(`${row.entry.driver} · ${row.entry.team}`, x + 282, baseline);
  ctx.textAlign = 'right';
  ctx.font = dataFont(19, 700);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(row.position === 1 ? formatLapTime(row.time) : row.finished ? formatInterval(row.gap) : 'DNF', x + width - 168, baseline);
  ctx.fillStyle = row.fastestLap ? '#c08bff' : '#b8f03a';
  ctx.fillText(formatLapTime(row.bestLap), x + width - 28, baseline);
  if (row.fastestLap) {
    ctx.font = textFont(11, 700);
    ctx.fillStyle = '#c08bff';
    ctx.fillText('FASTEST LAP', x + width - 28, baseline + 15);
  }
  ctx.textAlign = 'left';
}

/** The whole result board. */
export function paintResultBoard(ctx, race) {
  const player = race.player;
  const result = race.classification.find((row) => row.entrant === player) ?? race.classification[0];
  ctx.fillStyle = 'rgba(4, 7, 13, 0.58)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

  const x = 108;
  const y = 52;
  const width = VIEW_WIDTH - x * 2;
  const height = VIEW_HEIGHT - y * 2;
  drawPanel(ctx, x, y, width, height, { radius: 16, fill: 'rgba(7, 10, 18, 0.93)', stroke: 'rgba(53, 224, 255, 0.4)' });
  paintChequerRule(ctx, x + 1, y + 1, width - 2, 10, 10);

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.font = textFont(14, 700);
  drawTracked(ctx, 'RACE RESULT · OFFICIAL CLASSIFICATION', x + 28, y + 44, { tracking: 2.4, fill: 'rgba(159, 180, 204, 0.95)' });
  ctx.font = displayFont(52);
  drawTracked(ctx, 'CHEQUERED FLAG', x + 26, y + 92, { tracking: 2, fill: '#ffffff' });
  ctx.font = dataFont(20, 700);
  ctx.fillStyle = '#35e0ff';
  ctx.fillText(`${race.track.name.toUpperCase()} · ${race.track.locale.toUpperCase()} · ${race.laps} LAPS`, x + 28, y + 118);

  // The player's own result, large on the right.
  const resultX = x + width - 300;
  drawPanel(ctx, resultX, y + 30, 272, 104, { radius: 12, fill: 'rgba(12, 22, 34, 0.9)', stroke: withAlpha(player.entry.livery.body, 0.75) });
  ctx.font = textFont(13, 700);
  drawTracked(ctx, 'YOUR RESULT', resultX + 18, y + 54, { tracking: 2.2, fill: 'rgba(159, 180, 204, 0.95)' });
  ctx.font = displayFont(58);
  ctx.fillStyle = result.position === 1 ? '#ffd33d' : '#ffffff';
  ctx.fillText(ordinal(result.position), resultX + 16, y + 116);
  ctx.font = textFont(15, 700);
  ctx.fillStyle = 'rgba(206, 222, 244, 0.95)';
  ctx.fillText(`OF ${race.entrants.length} · ${player.entry.name.toUpperCase()}`, resultX + 120, y + 92);
  ctx.font = dataFont(22, 700);
  ctx.fillStyle = player.entry.livery.body;
  ctx.fillText(formatLapTime(result.time ?? player.timer.bestLap), resultX + 120, y + 116);

  // Column header.
  const tableX = x + 24;
  const tableWidth = width - 48;
  const headerY = y + 146;
  ctx.font = textFont(12, 700);
  ctx.fillStyle = 'rgba(159, 180, 204, 0.9)';
  ctx.fillText('POS', tableX + 18, headerY);
  ctx.fillText('CAR', tableX + 108, headerY);
  ctx.fillText('DRIVER · TEAM', tableX + 282, headerY);
  ctx.textAlign = 'right';
  ctx.fillText('RACE TIME / GAP', tableX + tableWidth - 168, headerY);
  ctx.fillText('BEST LAP', tableX + tableWidth - 28, headerY);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(132, 164, 208, 0.3)';
  ctx.fillRect(tableX, headerY + 8, tableWidth, 1);

  const rowHeight = 50;
  race.classification.forEach((row, index) => {
    paintRow(ctx, row, tableX, headerY + 14 + index * rowHeight, tableWidth, rowHeight - 4, row.entrant === player);
  });

  // Footnotes: the player's own race in numbers, plus the circuit map.
  const footY = headerY + 20 + race.classification.length * rowHeight;
  const stats = [
    ['BEST LAP', formatLapTime(player.timer.bestLap)],
    ['APEX GATES CLIPPED', String(player.cleanApexes)],
    ['POSITIONS GAINED', `${Math.max(0, 4 - result.position)}`],
    ['FASTEST LAP OF RACE', race.fastest === undefined || race.fastest === null ? '--' : race.fastest.entrant.entry.tag],
  ];
  stats.forEach((stat, i) => {
    const sx = tableX + i * 212;
    ctx.font = textFont(11, 700);
    drawTracked(ctx, stat[0], sx, footY + 16, { tracking: 1.6, fill: 'rgba(159, 180, 204, 0.9)' });
    ctx.font = dataFont(23, 700);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(stat[1], sx, footY + 44);
  });
  paintTrackPreview(ctx, race.track, tableX + tableWidth - 136, footY - 2, 128, 56, { ribbon: 2.6 });

  paintWordmark(ctx, tableX, y + height - 24, 20, { subdued: true });
  ctx.font = textFont(15, 700);
  drawTracked(ctx, 'R — RACE AGAIN     ENTER — BACK TO THE PADDOCK', tableX + tableWidth, y + height - 24, {
    tracking: 2.2,
    align: 'right',
    fill: '#35e0ff',
  });
}
