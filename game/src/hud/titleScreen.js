// The paddock: the title screen where a car and a circuit are chosen. Six car cards, three
// circuit cards with their own map previews, the spec bars for the current pick and the
// control legend. Arrow keys or the mouse both work; Enter or a click on RACE drops the lights.

import { CARS, specBars } from '../car/carRoster.js';
import { allTracks } from '../track/trackLibrary.js';
import { clamp } from '../util/mathUtil.js';
import { paintCarPortrait } from '../render/carPainter.js';
import { dataFont, displayFont, drawMeter, drawPanel, drawTracked, roundRectPath, textFont, withAlpha } from '../render/typeFaces.js';
import { paintTrackPreview, paintTrackRibbon } from './trackMap.js';
import { paintSeriesLine, paintWordmark } from './seriesWordmark.js';

const VIEW_WIDTH = 1280;
const VIEW_HEIGHT = 720;
const CARD_W = 178;
const CARD_H = 112;
const CARD_X = 64;
const CARD_Y = 214;
const TRACK_X = 660;
const TRACK_Y = 214;
const TRACK_W = 556;
const TRACK_H = 92;
const RACE_BUTTON = { x: 660, y: 566, width: 556, height: 64 };

/** Menu state: which car, which circuit, and what the mouse is over. */
export function createMenuState(seed = 7) {
  return { carIndex: 0, trackIndex: 0, clock: 0, hover: null, seed, tracks: allTracks() };
}

function carCardRect(index) {
  const column = index % 3;
  const row = Math.floor(index / 3);
  return { x: CARD_X + column * (CARD_W + 8), y: CARD_Y + row * (CARD_H + 8), width: CARD_W, height: CARD_H };
}

function trackCardRect(index) {
  return { x: TRACK_X, y: TRACK_Y + index * (TRACK_H + 8), width: TRACK_W, height: TRACK_H };
}

function hit(rect, point) {
  return point.x >= rect.x && point.x <= rect.x + rect.width && point.y >= rect.y && point.y <= rect.y + rect.height;
}

/**
 * One menu tick. Returns `{ start: true }` when the player has committed to a race.
 */
export function stepMenu(menu, input, dt) {
  menu.clock += dt;
  const count = CARS.length;
  if (input.pressed('ArrowRight') || input.pressed('KeyD')) menu.carIndex = (menu.carIndex + 1) % count;
  if (input.pressed('ArrowLeft') || input.pressed('KeyA')) menu.carIndex = (menu.carIndex + count - 1) % count;
  if (input.pressed('ArrowDown') || input.pressed('KeyS')) menu.trackIndex = (menu.trackIndex + 1) % menu.tracks.length;
  if (input.pressed('ArrowUp') || input.pressed('KeyW')) menu.trackIndex = (menu.trackIndex + menu.tracks.length - 1) % menu.tracks.length;

  menu.hover = null;
  const pointer = input.mouse;
  for (let i = 0; i < count; i++) if (hit(carCardRect(i), pointer)) menu.hover = { kind: 'car', index: i };
  for (let i = 0; i < menu.tracks.length; i++) if (hit(trackCardRect(i), pointer)) menu.hover = { kind: 'track', index: i };
  if (hit(RACE_BUTTON, pointer)) menu.hover = { kind: 'race' };

  let start = input.pressed('Enter') || input.pressed('Space');
  for (const click of input.takeClicks()) {
    for (let i = 0; i < count; i++) if (hit(carCardRect(i), click)) menu.carIndex = i;
    for (let i = 0; i < menu.tracks.length; i++) if (hit(trackCardRect(i), click)) menu.trackIndex = i;
    if (hit(RACE_BUTTON, click)) start = true;
  }
  return { start, car: CARS[menu.carIndex], track: menu.tracks[menu.trackIndex] };
}

/** The slow drift of light behind the menu. */
function paintBackdrop(ctx, menu) {
  const grad = ctx.createLinearGradient(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  grad.addColorStop(0, '#0a1020');
  grad.addColorStop(0.45, '#0c1526');
  grad.addColorStop(1, '#060a12');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

  const track = menu.tracks[menu.trackIndex];
  ctx.save();
  ctx.globalAlpha = 0.16;
  const scale = Math.min(900 / track.bounds.width, 620 / track.bounds.height);
  const fit = {
    to: (x, y) => ({
      x: VIEW_WIDTH / 2 + (x - (track.bounds.minX + track.bounds.width / 2)) * scale,
      y: VIEW_HEIGHT / 2 + (y - (track.bounds.minY + track.bounds.height / 2)) * scale,
    }),
  };
  paintTrackRibbon(ctx, track, fit, { width: 16, colour: '#3f5878' });
  ctx.restore();

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 7; i++) {
    const y = ((menu.clock * (28 + i * 13) + i * 190) % (VIEW_HEIGHT + 300)) - 150;
    const grad2 = ctx.createLinearGradient(0, y, VIEW_WIDTH, y + 60);
    grad2.addColorStop(0, 'rgba(53, 224, 255, 0)');
    grad2.addColorStop(0.5, `rgba(53, 224, 255, ${0.05 + (i % 3) * 0.015})`);
    grad2.addColorStop(1, 'rgba(255, 61, 166, 0)');
    ctx.fillStyle = grad2;
    ctx.fillRect(0, y, VIEW_WIDTH, 26);
  }
  ctx.restore();
}

/** One car card: silhouette, number, name. */
function paintCarCard(ctx, entry, rect, selected, hovered) {
  drawPanel(ctx, rect.x, rect.y, rect.width, rect.height, {
    radius: 10,
    fill: selected ? 'rgba(18, 36, 52, 0.92)' : hovered ? 'rgba(12, 20, 32, 0.9)' : 'rgba(8, 12, 20, 0.78)',
    stroke: selected ? '#35e0ff' : 'rgba(132, 164, 208, 0.3)',
  });
  if (selected) {
    ctx.save();
    roundRectPath(ctx, rect.x, rect.y, rect.width, rect.height, 10);
    ctx.clip();
    const glow = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.height);
    glow.addColorStop(0, withAlpha(entry.livery.body, 0.26));
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
    ctx.restore();
  }
  paintCarPortrait(ctx, entry, rect.x + rect.width / 2, rect.y + 50, 17, -Math.PI / 2);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.font = dataFont(15, 700);
  ctx.fillStyle = selected ? '#ffffff' : '#c6d6ea';
  ctx.fillText(entry.name.toUpperCase(), rect.x + 10, rect.y + rect.height - 10);
  ctx.textAlign = 'right';
  ctx.font = displayFont(19);
  ctx.fillStyle = entry.livery.body;
  ctx.fillText(String(entry.number), rect.x + rect.width - 10, rect.y + rect.height - 9);
  ctx.textAlign = 'left';
}

/** The spec panel for the chosen car. */
function paintCarSpecs(ctx, entry) {
  const x = CARD_X;
  const y = 450;
  const width = 556;
  const height = 180;
  drawPanel(ctx, x, y, width, height, { radius: 12, accent: entry.livery.body, accentWidth: 5 });
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.font = displayFont(34);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(entry.name.toUpperCase(), x + 22, y + 44);
  ctx.font = textFont(14, 700);
  drawTracked(ctx, `${entry.team.toUpperCase()} · ${entry.driver.toUpperCase()} · NO ${entry.number}`, x + 22, y + 66, {
    tracking: 1.6,
    fill: withAlpha(entry.livery.body, 0.95),
  });
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 16, y + 74, width - 190, 26);
  ctx.clip();
  ctx.font = textFont(15, 500);
  ctx.fillStyle = 'rgba(206, 222, 244, 0.9)';
  ctx.fillText(entry.blurb, x + 22, y + 92);
  ctx.restore();
  const bars = specBars(entry);
  bars.forEach((bar, i) => {
    const barY = y + 110 + i * 17;
    ctx.font = textFont(11, 700);
    drawTracked(ctx, bar.label, x + 22, barY + 9, { tracking: 1.4, fill: 'rgba(159, 180, 204, 0.9)' });
    drawMeter(ctx, x + 116, barY, 180, 8, clamp(bar.value, 0.08, 1), { fill: entry.livery.body, glow: false });
  });
  paintCarPortrait(ctx, entry, x + width - 110, y + height / 2, 24, 0.1);
}

/** One circuit card: map preview, name, length and corner count. */
function paintTrackCard(ctx, track, rect, selected, hovered) {
  drawPanel(ctx, rect.x, rect.y, rect.width, rect.height, {
    radius: 10,
    fill: selected ? 'rgba(18, 36, 52, 0.92)' : hovered ? 'rgba(12, 20, 32, 0.9)' : 'rgba(8, 12, 20, 0.78)',
    stroke: selected ? '#35e0ff' : 'rgba(132, 164, 208, 0.3)',
  });
  paintTrackPreview(ctx, track, rect.x + 8, rect.y + 6, 112, rect.height - 12, { ribbon: 4.4 });
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.font = displayFont(24);
  ctx.fillStyle = selected ? '#ffffff' : '#cfdcee';
  ctx.fillText(track.name.toUpperCase(), rect.x + 132, rect.y + 34);
  ctx.font = textFont(13, 700);
  drawTracked(ctx, `${(track.length / 1000).toFixed(2)} KM · ${track.corners.length} CORNERS · ${track.laps} LAPS`, rect.x + 132, rect.y + 54, {
    tracking: 1.5,
    fill: selected ? '#35e0ff' : 'rgba(159, 180, 204, 0.95)',
  });
  ctx.font = textFont(14, 500);
  ctx.fillStyle = 'rgba(198, 216, 240, 0.85)';
  ctx.fillText(track.locale, rect.x + 132, rect.y + 76);
}

/** The RACE button and the control legend. */
function paintRaceButton(ctx, menu, hovered) {
  const { x, y, width, height } = RACE_BUTTON;
  const pulse = 0.72 + 0.28 * Math.sin(menu.clock * 3.4);
  drawPanel(ctx, x, y, width, height, {
    radius: 12,
    fill: hovered ? 'rgba(53, 224, 255, 0.22)' : 'rgba(10, 30, 42, 0.85)',
    stroke: `rgba(53, 224, 255, ${pulse})`,
  });
  ctx.textBaseline = 'alphabetic';
  ctx.font = displayFont(30);
  drawTracked(ctx, 'ENTER — DROP THE LIGHTS', x + width / 2, y + 42, { tracking: 3, align: 'center', fill: '#ffffff' });
}

/** Paints the whole title screen. */
export function paintTitleScreen(ctx, menu) {
  paintBackdrop(ctx, menu);
  const entry = CARS[menu.carIndex];
  const track = menu.tracks[menu.trackIndex];

  paintWordmark(ctx, VIEW_WIDTH / 2, 112, 76, { align: 'center' });
  paintSeriesLine(ctx, VIEW_WIDTH / 2, 146, 17, 'ION COAST SERIES · THREE CIRCUITS · SIX CARS · ONE LINE TO FIND');
  ctx.font = textFont(15, 600);
  drawTracked(ctx, 'RIDE THE GLOWING SURGE LINE · CLIP THE MAGENTA APEX GATES TO CHARGE · SPEND IT WITH SHIFT', VIEW_WIDTH / 2, 176, {
    tracking: 1.8,
    align: 'center',
    fill: 'rgba(255, 61, 166, 0.95)',
  });

  ctx.font = textFont(13, 700);
  drawTracked(ctx, 'CHOOSE YOUR CAR — ARROWS OR CLICK', CARD_X + 2, CARD_Y - 12, { tracking: 2.2, fill: 'rgba(159, 180, 204, 0.95)' });
  drawTracked(ctx, 'CHOOSE A CIRCUIT', TRACK_X + 2, TRACK_Y - 12, { tracking: 2.2, fill: 'rgba(159, 180, 204, 0.95)' });

  CARS.forEach((car, i) => {
    paintCarCard(ctx, car, carCardRect(i), i === menu.carIndex, menu.hover !== null && menu.hover.kind === 'car' && menu.hover.index === i);
  });
  paintCarSpecs(ctx, entry);
  menu.tracks.forEach((candidate, i) => {
    paintTrackCard(ctx, candidate, trackCardRect(i), i === menu.trackIndex, menu.hover !== null && menu.hover.kind === 'track' && menu.hover.index === i);
  });

  drawPanel(ctx, TRACK_X, 500, TRACK_W, 54, { radius: 10, fill: 'rgba(8, 12, 20, 0.8)' });
  ctx.font = textFont(14, 600);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(206, 222, 244, 0.92)';
  ctx.fillText(track.summary, TRACK_X + 18, 523);
  ctx.font = textFont(12, 600);
  ctx.fillStyle = 'rgba(150, 170, 196, 0.9)';
  ctx.fillText('ARROWS / WASD STEER · UP THROTTLE · DOWN BRAKE · SHIFT SURGE · M MUTES · MOUSE ALSO STEERS', TRACK_X + 18, 543);
  paintRaceButton(ctx, menu, menu.hover !== null && menu.hover.kind === 'race');
  ctx.textAlign = 'left';
}
