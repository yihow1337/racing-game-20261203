// The rival drivers. Each one aims at a point down the Surge Line, reads the circuit's pace
// profile far enough ahead to brake for a corner it cannot see yet, and defends or passes
// when it finds traffic. Skill, aggression and a line bias of its own make five rivals that
// are recognisably different drivers rather than one driver copied five times.

import { angleDelta, clamp, damp, hypot2 } from '../util/mathUtil.js';
import { createRandom } from '../util/seededRandom.js';

/** Hand-tuned personalities, dealt out in grid order. */
const PROFILES = [
  { name: 'measured', skill: 0.985, aggression: 0.55, lineBias: 0.0, patience: 1.0 },
  { name: 'late braker', skill: 0.975, aggression: 0.85, lineBias: -0.5, patience: 0.7 },
  { name: 'smooth', skill: 0.98, aggression: 0.45, lineBias: 0.4, patience: 1.2 },
  { name: 'scrapper', skill: 0.97, aggression: 0.95, lineBias: -0.9, patience: 0.6 },
  { name: 'metronome', skill: 0.978, aggression: 0.6, lineBias: 0.2, patience: 1.1 },
];

/**
 * One AI driver's head: its profile, its wobble and what it is currently avoiding. `spec` is
 * the car it has been handed — a low-grip, lazy-steering car is driven to its own pace, not
 * to the circuit's reference pace, so the Marlin runs wide of the Brindle in the tight stuff.
 */
export function createRivalDriver(index, seed, spec = null) {
  const profile = PROFILES[index % PROFILES.length];
  const rng = createRandom(seed * 7919 + index * 101);
  const carFactor = spec === null ? 1 : Math.sqrt(spec.grip / 11.6) * (0.92 + 0.08 * spec.handling);
  return {
    profile,
    carFactor,
    skill: (profile.skill + rng.spread(0.012)) * carFactor,
    aggression: profile.aggression,
    lineBias: profile.lineBias + rng.spread(0.5),
    patience: profile.patience,
    phase: rng.range(0, Math.PI * 2),
    wobble: rng.range(0.45, 0.9),
    avoid: 0,
    paceScale: 1,
    liftTimer: 0,
    mistakeTimer: 0,
    nextMistake: rng.range(9, 26),
    rng,
  };
}

/**
 * The fastest speed this driver can be doing now and still make every corner in the next
 * 240 m: the pace profile walked forward, each point converted back through the brakes.
 */
function speedTarget(driver, car, track, time) {
  const brakeCap = car.spec.brake * 0.86 * driver.skill;
  let target = car.spec.topSpeed;
  for (let ahead = 0; ahead <= 240; ahead += track.spacing * 2) {
    const pace = track.paceAt(car.lapDistance + ahead) * driver.skill * driver.paceScale;
    const reachable = Math.sqrt(pace * pace + 2 * brakeCap * ahead);
    if (reachable < target) target = reachable;
  }
  const breathe = 1 + Math.sin(time * 0.7 + driver.phase) * 0.012 * driver.wobble;
  return Math.min(car.spec.topSpeed, target * breathe) * (driver.mistakeTimer > 0 ? 0.82 : 1);
}

/** The car to worry about: the nearest one ahead on the road, within reach. */
function trafficAhead(car, field, track) {
  let closest = null;
  let closestGap = 34;
  for (const other of field) {
    if (other === car) continue;
    let gap = other.lapDistance - car.lapDistance;
    if (gap < -track.length / 2) gap += track.length;
    if (gap > track.length / 2) gap -= track.length;
    if (gap <= 0 || gap > closestGap) continue;
    closestGap = gap;
    closest = other;
  }
  return closest === null ? null : { car: closest, gap: closestGap };
}

/** One AI tick: a control set shaped like the player's own. */
export function driveRival(driver, car, track, field, time, dt) {
  driver.mistakeTimer = Math.max(0, driver.mistakeTimer - dt);
  driver.nextMistake -= dt;
  if (driver.nextMistake <= 0) {
    driver.nextMistake = driver.rng.range(11, 30);
    driver.mistakeTimer = driver.rng.range(0.35, 0.9);
  }

  const lookahead = clamp(7 + car.speed * 0.5, 9, 42);
  const traffic = trafficAhead(car, field, track);
  let avoidTarget = driver.lineBias;
  if (traffic !== null) {
    const theirLateral = traffic.car.lateral;
    const room = track.sampleAt(traffic.car.lapDistance).hw - 3.2;
    const side = theirLateral > 0 ? -1 : 1;
    const urgency = clamp((34 - traffic.gap) / 24, 0, 1) * (0.55 + driver.aggression * 0.75);
    avoidTarget = clamp(theirLateral + side * (3.6 + urgency * 2.4), -room, room);
    if (traffic.gap < 9 && traffic.car.speed < car.speed) driver.liftTimer = 0.25;
  }
  driver.avoid = damp(driver.avoid, avoidTarget, 2.2, dt);
  driver.liftTimer = Math.max(0, driver.liftTimer - dt);

  const aimS = car.lapDistance + lookahead;
  const lineLateral = track.lineOffsetAt(aimS);
  const room = track.sampleAt(aimS).hw - 2.4;
  const aim = track.pointAt(aimS, clamp(lineLateral + driver.avoid, -room, room));
  const want = Math.atan2(aim.y - car.y, aim.x - car.x);
  const steer = clamp(angleDelta(car.heading, want) * 2.7 - car.yawRate * 0.12, -1, 1);

  const target = speedTarget(driver, car, track, time);
  const err = target - car.forwardSpeed;
  let throttle = 0;
  let brake = 0;
  if (err > 0.4) throttle = clamp(err / 3.5, 0, 1);
  else if (err < -0.6) brake = clamp(-err / 5.5, 0, 1);
  else throttle = 0.5;
  if (driver.liftTimer > 0) throttle *= 0.35;
  if (car.offTrack) throttle = Math.min(throttle, 0.6);

  const straightAhead = track.paceAt(car.lapDistance + 70) > car.spec.topSpeed * 0.86;
  const boost = car.surge >= 1 && straightAhead && hypot2(car.vx, car.vy) > 22;
  return { throttle, brake, steer, boost };
}
