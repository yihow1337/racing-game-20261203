// Deterministic screenshot modes. `?shot=cover|start|late|end&seed=7` runs the game headless:
// it drops the lights, hands every car to the AI, fast-forwards to a scripted moment of the
// race, settles a few more ticks so the smoke and skid marks are the physics' own, and then
// freezes one frame. Every pixel still comes from the game's renderer — these modes only
// decide where the cars are and which lap it is.

import { createRace, classify, pushMessage, stepRace } from '../race/raceDirector.js';
import { emitConfetti, emitSparks } from '../race/effectsSystem.js';
import { createCamera, snapCamera, updateCamera } from '../render/raceCamera.js';
import { loadTrack } from '../track/trackLibrary.js';
import { wrap } from '../util/mathUtil.js';

const STEP = 1 / 60;

/** The shot named in the page's query string, or null for a normal game. */
export function readShotRequest(search) {
  const params = new URLSearchParams(search);
  const shot = params.get('shot');
  if (shot === null) return null;
  const seed = Number.parseInt(params.get('seed') ?? '7', 10);
  return { shot, seed: Number.isFinite(seed) ? seed : 7 };
}

/** Puts a car on the road at a lap distance and offset, pointing along the circuit. */
function place(track, car, s, lateral, speed, yaw = 0) {
  const point = track.pointAt(wrap(s, track.length), lateral);
  car.x = point.x;
  car.y = point.y;
  car.heading = point.heading + yaw;
  car.vx = Math.cos(point.heading) * speed;
  car.vy = Math.sin(point.heading) * speed;
  car.speed = speed;
  car.forwardSpeed = speed;
  car.trackIndex = track.locate(car.x, car.y, car.trackIndex).index;
  car.lapDistance = wrap(s, track.length);
  car.prevDistance = car.lapDistance;
  return car;
}

/** Writes a plausible, consistent set of lap times onto an entrant's timer. */
function setTiming(track, entrant, { lap, raceTime, lapSoFar, laps = [], best = null }) {
  const timer = entrant.timer;
  entrant.started = true;
  timer.lap = lap;
  timer.laps = laps.slice();
  timer.lastLap = laps.length > 0 ? laps[laps.length - 1] : null;
  timer.bestLap = best === null ? (laps.length > 0 ? Math.min(...laps) : null) : best;
  timer.lapStartTime = raceTime - lapSoFar;
  timer.currentLap = lapSoFar;
  timer.sectorStartTime = raceTime - (lapSoFar % 14);
  timer.sectorTimes = [laps.length > 0 ? 12.9 : null, laps.length > 0 ? 15.4 : null, null];
  timer.bestSectors = [12.8, 15.2, 13.1];
  entrant.prevDistance = entrant.car.lapDistance;
  // The sector the car is standing in, so the next crossing it records is the real one.
  entrant.prevSector = Math.floor(entrant.car.lapDistance / (track.length / 3)) % 3;
}

/** Centres the camera on a group of cars, so a staged battle fills the frame. */
function frameGroup(camera, cars) {
  let x = 0;
  let y = 0;
  for (const car of cars) {
    x += car.x;
    y += car.y;
  }
  camera.x = x / cars.length;
  camera.y = y / cars.length;
}

/**
 * Runs the race forward `seconds`, keeping the camera with it. `control` is what the player's
 * car is told to do while the race is not on autopilot — a staged frame holds the throttle
 * open so the AI's braking point does not bleed the speed away mid-shot.
 */
function advance(race, camera, seconds, control = null) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    stepRace(race, control === null ? { throttle: 0, brake: 0, steer: 0, boost: false } : { ...control }, STEP);
    updateCamera(camera, race.player.car, STEP);
  }
}

/** Runs until `ready` says so, or `limit` seconds have passed. */
function advanceUntil(race, camera, ready, limit = 240) {
  const steps = Math.round(limit / STEP);
  for (let i = 0; i < steps; i++) {
    stepRace(race, { throttle: 0, brake: 0, steer: 0, boost: false }, STEP);
    updateCamera(camera, race.player.car, STEP);
    if (ready(race)) return true;
  }
  return false;
}

/** The cover: second lap, out of the last corner, the chequered line dead ahead. */
function stageCover(race, camera) {
  const track = race.track;
  advance(race, camera, 4.0);
  advanceUntil(race, camera, (r) => r.player.timer.lap >= 2 && r.player.car.lapDistance > track.length - 120);
  // The player is second, hunting the leader out of the final corner onto the straight.
  const order = [race.player, ...race.entrants.filter((e) => !e.isPlayer)];
  const lane = [-2.0, 3.0, 4.6, -5.0, 5.4, -5.8];
  const along = [0, 7.5, -6.5, -16, -27, -39];
  order.forEach((entrant, i) => {
    place(track, entrant.car, track.length - 64 + along[i], lane[i], 52 - i * 0.4, i === 0 ? 0.2 : 0.08 - i * 0.02);
    entrant.car.throttle = 1;
    entrant.car.tyreHeat = 0.7 + i * 0.03;
    entrant.car.surge = i === 0 ? 1 : 0.2 + i * 0.1;
    entrant.car.boostTimer = 0;
    setTiming(track, entrant, { lap: 2, raceTime: 78.4, lapSoFar: 36.1 - i * 0.2, laps: [42.2 + i * 0.3], best: 42.2 + i * 0.3 });
  });
  race.player.car.tyreHeat = 0.84;
  race.player.cleanApexes = 9;
  race.raceTime = 78.4;
  snapCamera(camera, race.player.car);
  race.autopilot = false;
  advance(race, camera, 0.45, { throttle: 1, brake: 0, steer: 0.08, boost: false });
  race.player.car.surge = 1;
  // Frame the hero car and the chequered line together, a little tighter than the chase cam.
  const line = track.pointAt(0, 0);
  const car = race.player.car;
  camera.x = car.x + (line.x - car.x) * 0.58;
  camera.y = car.y + (line.y - car.y) * 0.58;
  camera.zoom = 9.2;
  return { overlay: null };
}

/** The start: lights out, six cars off the grid, the line under their wheels. */
function stageStart(race, camera) {
  advanceUntil(race, camera, (r) => r.phase === 'racing', 8);
  advance(race, camera, 1.9);
  for (const entrant of race.entrants) entrant.car.tyreHeat = 0.34;
  frameGroup(camera, race.entrants.map((entrant) => entrant.car));
  camera.zoom = 10.4;
  return { overlay: null };
}

/** The last lap: three cars abreast into the Hook, Surge lit, sparks off the barrier. */
function stageLate(race, camera) {
  const track = race.track;
  // A medium-speed corner with kerbs on both sides, where three cars still fit abreast.
  const sweep = track.corners.reduce((best, corner) => (Math.abs(corner.speed - 26) < Math.abs(best.speed - 26) ? corner : best), track.corners[0]);
  advance(race, camera, 4.0);
  const order = [race.player, ...race.entrants.filter((e) => !e.isPlayer)];
  const lane = [-0.6, 4.4, -5.4, 1.8, 6.2, -6.4];
  const back = [0, 1.0, 2.2, 15, 24, 36];
  order.forEach((entrant, i) => {
    place(track, entrant.car, sweep.apexS - 10 - back[i], lane[i], 46 - i * 0.5, i === 0 ? 0.3 : 0.18 - i * 0.03);
    entrant.car.throttle = 0.9;
    entrant.car.brake = i === 1 ? 0.35 : 0;
    entrant.car.tyreHeat = 0.95 - i * 0.04;
    setTiming(track, entrant, { lap: 3, raceTime: 118.6, lapSoFar: 29.4 + i * 0.4, laps: [42.4 + i * 0.3, 41.9 + i * 0.25], best: 41.9 + i * 0.25 });
  });
  const player = race.player.car;
  player.surge = 1;
  player.boostTimer = 1.5;
  race.raceTime = 118.6;
  pushMessage(race, 'FINAL LAP', `${sweep.name.toUpperCase()} · THREE ABREAST`, 'warn', 6);
  snapCamera(camera, race.player.car);
  race.autopilot = false;
  advance(race, camera, 0.5, { throttle: 1, brake: 0, steer: 0.14, boost: false });
  const scraper = race.entrants.find((e) => !e.isPlayer);
  scraper.car.wallHit = 0.8;
  emitSparks(race.effects, scraper.car.x, scraper.car.y, scraper.car.heading, 0.9);
  advance(race, camera, 0.18, { throttle: 1, brake: 0, steer: 0.14, boost: false });
  player.boostTimer = 1.1;
  frameGroup(camera, order.slice(0, 4).map((entrant) => entrant.car));
  camera.zoom = 9.6;
  return { overlay: null };
}

/** The flag: everyone crosses the line, then the classification is frozen on screen. */
function stageEnd(race, camera) {
  const track = race.track;
  advance(race, camera, 3.0);
  const order = [race.player, ...race.entrants.filter((e) => !e.isPlayer)];
  const lane = [-0.8, 3.2, -3.8, 2.6, -4.8, 4.4];
  const back = [0, 11, 19, 34, 48, 63];
  const lapSets = [
    [41.6, 40.9],
    [41.9, 41.2],
    [42.4, 41.6],
    [42.1, 42.0],
    [42.8, 42.3],
    [43.2, 42.6],
  ];
  order.forEach((entrant, i) => {
    place(track, entrant.car, track.length - 9 - back[i], lane[i], 54 - i * 0.5, 0);
    entrant.car.throttle = 1;
    entrant.car.tyreHeat = 0.8;
    setTiming(track, entrant, { lap: 3, raceTime: 124.2, lapSoFar: 41.4 - i * 0.05, laps: lapSets[i], best: Math.min(...lapSets[i]) });
  });
  race.raceTime = 124.2;
  race.player.cleanApexes = 14;
  snapCamera(camera, race.player.car);
  advanceUntil(race, camera, (r) => r.phase === 'classified', 20);
  if (race.phase !== 'classified') classify(race);
  const line = track.pointAt(0, 0);
  emitConfetti(race.effects, line.x, line.y, 90);
  advance(race, camera, 0.4);
  return { overlay: 'result' };
}

const RECIPES = {
  cover: { track: 'vantor-bay', car: 'kestrel', stage: stageCover },
  start: { track: 'vantor-bay', car: 'kestrel', stage: stageStart },
  late: { track: 'hollowpine-rise', car: 'brindle', stage: stageLate },
  mid: { track: 'saltspire-flats', car: 'marlin', stage: stageLate },
  end: { track: 'vantor-bay', car: 'kestrel', stage: stageEnd },
};

/**
 * Builds the frozen race one screenshot mode wants. Returns the race, a camera already on the
 * car and which overlay the frame should carry.
 */
export function prepareShot(request, viewWidth, viewHeight) {
  const recipe = RECIPES[request.shot] ?? RECIPES.cover;
  const track = loadTrack(recipe.track);
  const race = createRace({ track, playerCarId: recipe.car, seed: request.seed, autopilot: true });
  const camera = createCamera(viewWidth, viewHeight);
  snapCamera(camera, race.player.car);
  const { overlay } = recipe.stage(race, camera);
  return { race, camera, overlay };
}
