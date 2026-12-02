// The race itself: the grid, the five red lights, three laps, the flag and the classification.
// It owns the entrants and steps them in a fixed order every tick, settles laps and sectors,
// hands out Surge for a clipped apex, and leaves a trail of events for the audio and messages
// for the HUD. Nothing here draws.

import { CARS, carById, rivalsFor } from '../car/carRoster.js';
import { createCar, resolveContacts, stepCar } from '../car/carPhysics.js';
import { createRivalDriver, driveRival } from '../car/rivalDriver.js';
import { addSkidMark, createEffects, emitBoostFlare, emitConfetti, emitDust, emitSparks, emitTyreSmoke, stepEffects } from './effectsSystem.js';
import { createLapTimer, noteSectorCrossing, SECTOR_COUNT, tickLapTimer } from './lapTimer.js';
import { fastestLap, updateStandings } from './standings.js';
import { clamp, wrap } from '../util/mathUtil.js';

/** Seconds from the first red light to lights out. */
export const LIGHTS_SECONDS = 3.4;
const LIGHT_COUNT = 5;
const FLAG_SECONDS = 4.2;
/** Where the player starts: fourth on the grid, with work to do. */
const PLAYER_GRID_SLOT = 3;

/** True when the lap distance `mark` was passed between `prev` and `now`. */
function crossed(prev, now, mark, length) {
  const advance = wrap(now - prev, length);
  if (advance > length * 0.5) return false;
  return wrap(mark - prev, length) <= advance && advance > 0;
}

/** Grid slot `index`: two abreast, nine metres between rows, behind the start/finish line. */
function gridSlot(track, index) {
  const row = Math.floor(index / 2);
  const side = index % 2 === 0 ? -1 : 1;
  const s = wrap(-12 - row * 9.5, track.length);
  const place = track.pointAt(s, side * 4.1);
  return { x: place.x, y: place.y, heading: place.heading, s };
}

/** A race ready for its first red light. */
export function createRace({ track, playerCarId, seed = 7, autopilot = false }) {
  const field = [];
  const rivals = rivalsFor(playerCarId);
  const player = carById(playerCarId);
  for (let slot = 0, rival = 0; slot < CARS.length; slot++) {
    field.push(slot === PLAYER_GRID_SLOT ? player : rivals[rival++]);
  }
  const entrants = field.map((entry, slot) => {
    const place = gridSlot(track, slot);
    const car = createCar(entry, place);
    car.trackIndex = track.locate(car.x, car.y, 0).index;
    car.lapDistance = place.s;
    car.surge = 0.5;
    const isPlayer = entry.id === playerCarId;
    return {
      entry,
      car,
      isPlayer,
      driver: createRivalDriver(slot, seed + (isPlayer ? 97 : 0), entry.spec),
      timer: createLapTimer(track.laps),
      position: slot + 1,
      gapAhead: 0,
      gapToLeader: 0,
      prevDistance: place.s,
      prevSector: SECTOR_COUNT - 1,
      apexStreak: 0,
      cleanApexes: 0,
      started: false,
      finished: false,
      finishTime: null,
      finishOrder: null,
    };
  });

  const race = {
    track,
    seed,
    entrants,
    player: entrants.find((e) => e.isPlayer),
    order: entrants.slice(),
    phase: 'lights',
    phaseTime: 0,
    raceTime: 0,
    clock: 0,
    lights: 0,
    laps: track.laps,
    autopilot,
    finishers: 0,
    classification: [],
    events: [],
    messages: [],
    effects: createEffects(seed),
  };
  updateStandings(entrants, track);
  return race;
}

/** Queues a HUD callout. `tone` picks its colour: surge, warn, flag or plain. */
export function pushMessage(race, text, sub = '', tone = 'plain', span = 1.8) {
  race.messages.push({ text, sub, tone, span, born: race.clock });
  if (race.messages.length > 6) race.messages.shift();
}

/** The callout the HUD should be showing, or null. */
export function liveMessage(race) {
  for (let i = race.messages.length - 1; i >= 0; i--) {
    const message = race.messages[i];
    if (race.clock - message.born < message.span) return { ...message, age: race.clock - message.born };
  }
  return null;
}

/** Charge for running the Surge Line, and the apex gates that pay the most. */
function awardSurge(race, entrant, dt) {
  const { track } = race;
  const car = entrant.car;
  const lineLateral = track.lineOffsetAt(car.lapDistance);
  const pace = track.paceAt(car.lapDistance);
  const onLine = Math.abs(car.lateral - lineLateral) < 2.1 && !car.offTrack;
  if (onLine && car.speed > pace * 0.78) car.surge = Math.min(1, car.surge + 0.075 * dt);

  for (const corner of track.corners) {
    if (!crossed(entrant.prevDistance, car.lapDistance, corner.apexS, track.length)) continue;
    const miss = Math.abs(car.lateral - track.lineOffsetAt(corner.apexS));
    const carried = car.speed / Math.max(8, corner.speed);
    if (miss < 2.8 && carried > 0.9 && !car.offTrack) {
      entrant.apexStreak += 1;
      entrant.cleanApexes += 1;
      const drifting = car.slip > 2.6;
      const gain = (drifting ? 0.42 : 0.3) + Math.min(5, entrant.apexStreak) * 0.02;
      car.surge = Math.min(1, car.surge + gain);
      race.events.push({ type: 'apex', drifting, entrant });
      if (entrant.isPlayer) {
        const label = drifting ? 'DRIFT APEX' : 'CLEAN APEX';
        const streak = entrant.apexStreak > 1 ? ` ×${entrant.apexStreak}` : '';
        pushMessage(race, `${label}${streak}`, `${corner.name} · +${Math.round(gain * 100)} SURGE`, 'surge', 1.5);
      }
    } else {
      entrant.apexStreak = 0;
    }
  }
}

/** Smoke, dust, sparks, flare and skid marks for one car's current state. */
function leaveTrace(race, entrant, dt) {
  const car = entrant.car;
  const fx = race.effects;
  const fwdX = Math.cos(car.heading);
  const fwdY = Math.sin(car.heading);
  const rightX = -fwdY;
  const rightY = fwdX;
  const slide = clamp((car.slip - 1.8) / 5, 0, 1);
  if ((slide > 0.05 || car.wheelSpin > 0.45) && car.speed > 3) {
    const strength = Math.max(slide, car.wheelSpin * 0.8);
    for (const side of [-1, 1]) {
      const wx = car.x - fwdX * 1.5 + rightX * side * 0.82;
      const wy = car.y - fwdY * 1.5 + rightY * side * 0.82;
      emitTyreSmoke(fx, wx, wy, car.vx, car.vy, strength);
      addSkidMark(fx, wx, wy, car.heading, strength);
    }
  }
  if (car.offTrack && car.speed > 7) {
    for (const side of [-1, 1]) {
      emitDust(fx, car.x - fwdX * 1.4 + rightX * side * 0.8, car.y - fwdY * 1.4 + rightY * side * 0.8, car.vx, car.vy, clamp(car.speed / 40, 0.2, 1), race.track.theme.dust);
    }
  }
  if (car.wallHit > 0.25 && !entrant.sparked) {
    emitSparks(fx, car.x + rightX * Math.sign(car.lateral) * 1.0, car.y + rightY * Math.sign(car.lateral) * 1.0, car.heading, car.wallHit);
    race.events.push({ type: 'wall', strength: car.wallHit, entrant });
    entrant.sparked = true;
  }
  if (car.wallHit <= 0.05) entrant.sparked = false;
  if (car.boostTimer > 2.3 && !entrant.boosted) {
    race.events.push({ type: 'boost', entrant });
    entrant.boosted = true;
    if (entrant.isPlayer) pushMessage(race, 'SURGE', 'BOOST LIT · HOLD IT STRAIGHT', 'surge', 1.2);
  }
  if (car.boostTimer === 0) entrant.boosted = false;
  if (car.boostTimer > 0) emitBoostFlare(fx, car.x - fwdX * 2.3, car.y - fwdY * 2.3, car.heading, clamp(car.boostTimer / 2.4, 0.2, 1));
  if (car.contact > 0.45 && !entrant.rubbed) {
    race.events.push({ type: 'contact', strength: car.contact, entrant });
    entrant.rubbed = true;
  }
  if (car.contact <= 0.08) entrant.rubbed = false;
  void dt;
}

/**
 * Laps and sectors for one entrant. A crossing only counts when the car moved forward over
 * the mark by a believable step, so a car weaving over the line or a reading that jumps
 * cannot invent a lap.
 */
function settleProgress(race, entrant) {
  const { track } = race;
  const car = entrant.car;
  const moved = wrap(car.lapDistance - entrant.prevDistance, track.length);
  if (moved > 0 && moved < 60) {
    const sectorLength = track.length / SECTOR_COUNT;
    for (let sector = 0; sector < SECTOR_COUNT; sector++) {
      if (!crossed(entrant.prevDistance, car.lapDistance, sector * sectorLength, track.length)) continue;
      if (sector === 0 && !entrant.started) {
        // Leaving the grid: the first time over the line is where lap one actually begins.
        entrant.started = true;
        entrant.timer.lapStartTime = race.raceTime;
        entrant.timer.sectorStartTime = race.raceTime;
        entrant.timer.sector = 0;
        continue;
      }
      if (sector === 0 && race.raceTime - entrant.timer.lapStartTime < 6) continue;
      const lapTime = noteSectorCrossing(entrant.timer, sector, race.raceTime);
      if (sector === 0 && lapTime !== null) onLapComplete(race, entrant, lapTime);
    }
  }
  tickLapTimer(entrant.timer, race.raceTime);
  entrant.prevDistance = car.lapDistance;
}

/** A completed lap: the flag when the last one is done, a callout when it is the player's. */
function onLapComplete(race, entrant, lapTime) {
  const timer = entrant.timer;
  if (timer.lap > timer.totalLaps) {
    entrant.finished = true;
    entrant.finishTime = race.raceTime;
    race.finishers += 1;
    entrant.finishOrder = race.finishers;
    race.events.push({ type: 'finish', entrant });
    if (entrant.isPlayer) {
      race.phase = 'flag';
      race.phaseTime = 0;
      const line = race.track.pointAt(0, 0);
      emitConfetti(race.effects, line.x, line.y, 150);
      pushMessage(race, 'CHEQUERED FLAG', `${entrant.entry.name} · P${entrant.position}`, 'flag', 3.4);
    }
    return;
  }
  if (!entrant.isPlayer) return;
  const best = entrant.timer.bestLap !== null && lapTime <= entrant.timer.bestLap;
  if (timer.lap === timer.totalLaps) pushMessage(race, 'FINAL LAP', `${race.track.name} · P${entrant.position}`, 'warn', 2.4);
  else pushMessage(race, `LAP ${timer.lap}/${timer.totalLaps}`, best ? 'PERSONAL BEST LAP' : `P${entrant.position} OF ${race.entrants.length}`, best ? 'surge' : 'plain', 2.2);
}

/**
 * Keeps the field honest: a rival adrift gets a breath of pace back, and a leader driving
 * away from the player loses a touch of it. The corrections are small — a couple of per cent
 * of corner speed — so the order is still raced for, not handed out.
 */
function balanceField(race) {
  const playerGap = race.player.gapToLeader;
  for (const entrant of race.entrants) {
    if (entrant.isPlayer) continue;
    let scale = 1;
    if (entrant.gapToLeader > 1.5) scale += clamp((entrant.gapToLeader - 1.5) * 0.006, 0, 0.04);
    if (entrant.position === 1 && playerGap > 2.5) scale -= clamp((playerGap - 2.5) * 0.005, 0, 0.03);
    entrant.driver.paceScale = scale;
  }
}

/** One fixed tick of the race. `playerControl` is ignored while the lights are still on. */
export function stepRace(race, playerControl, dt) {
  race.clock += dt;
  race.phaseTime += dt;
  const { track } = race;

  if (race.phase === 'lights') {
    const lit = Math.min(LIGHT_COUNT, Math.floor(race.phaseTime / 0.56));
    if (lit !== race.lights) {
      race.lights = lit;
      if (lit > 0) race.events.push({ type: 'light', index: lit });
    }
    // Revving on the grid: the engine note and a puff of smoke, but nobody moves.
    for (const entrant of race.entrants) {
      const car = entrant.car;
      const want = entrant.isPlayer && !race.autopilot ? playerControl.throttle : 0.55 + Math.sin(race.clock * 9 + entrant.position) * 0.35;
      car.throttle = clamp(want, 0, 1);
      car.rpm = clamp(0.3 + car.throttle * 0.62, 0.2, 1);
      car.wheelSpin = car.throttle * 0.35;
      if (car.throttle > 0.75 && race.effects.rng.chance(0.3)) {
        emitTyreSmoke(race.effects, car.x - Math.cos(car.heading) * 1.6, car.y - Math.sin(car.heading) * 1.6, 0, 0, 0.3);
      }
    }
    stepEffects(race.effects, dt);
    if (race.phaseTime >= LIGHTS_SECONDS) {
      race.phase = 'racing';
      race.phaseTime = 0;
      race.lights = 0;
      race.events.push({ type: 'green' });
      pushMessage(race, 'GO!', `${track.name.toUpperCase()} · ${track.laps} LAPS`, 'surge', 2.8);
    }
    return race;
  }

  if (race.phase === 'classified') {
    stepEffects(race.effects, dt);
    return race;
  }

  race.raceTime += dt;
  for (const entrant of race.entrants) {
    const car = entrant.car;
    const manual = entrant.isPlayer && !race.autopilot && !entrant.finished;
    const control = manual
      ? playerControl
      : driveRival(entrant.driver, car, track, race.entrants.map((e) => e.car), race.clock, dt);
    if (entrant.finished) control.throttle *= 0.35;
    stepCar(car, control, track, dt);
  }
  resolveContacts(race.entrants.map((e) => e.car));
  for (const entrant of race.entrants) {
    awardSurge(race, entrant, dt);
    settleProgress(race, entrant);
    leaveTrace(race, entrant, dt);
  }
  race.order = updateStandings(race.entrants, track);
  balanceField(race);
  stepEffects(race.effects, dt);

  if (race.phase === 'flag' && race.phaseTime >= FLAG_SECONDS) classify(race);
  return race;
}

/** Freezes the result: everyone who finished by time, everyone else by position. */
export function classify(race) {
  race.phase = 'classified';
  const best = fastestLap(race.entrants);
  race.classification = race.order.map((entrant, index) => ({
    position: index + 1,
    entrant,
    entry: entrant.entry,
    finished: entrant.finished,
    time: entrant.finished ? entrant.finishTime : null,
    gap: entrant.finished && race.order[0].finished ? entrant.finishTime - race.order[0].finishTime : entrant.gapToLeader,
    bestLap: entrant.timer.bestLap,
    fastestLap: best !== null && best.entrant === entrant,
    laps: Math.min(race.laps, entrant.timer.lap - 1 + (entrant.finished ? 1 : 0)),
  }));
  race.fastest = best;
  return race.classification;
}

/** Events the audio has not heard yet. */
export function takeEvents(race) {
  const events = race.events;
  race.events = [];
  return events;
}
