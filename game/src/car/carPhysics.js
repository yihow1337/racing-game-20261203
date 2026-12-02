// How a car moves: an arcade grip model with a separate forward and lateral velocity, a
// friction limit that lets the tail go when it is asked for too much, tyre heat that punishes
// a long slide, four surfaces under the wheels and barriers that bounce. One step is one
// fixed 1/60 s tick, so the same inputs always give the same lap.

import { angleDelta, clamp, damp, hypot2, smoothstep } from '../util/mathUtil.js';

/** Grip multiplier per surface, and how hard it drags. */
const SURFACES = {
  track: { grip: 1.0, drag: 0.42, rumble: 0 },
  kerb: { grip: 0.9, drag: 0.62, rumble: 1 },
  runoff: { grip: 0.56, drag: 2.5, rumble: 0.45 },
  gravel: { grip: 0.44, drag: 4.2, rumble: 0.8 },
};

/** Where the barrier stands, in metres outside the asphalt edge. */
const BARRIER_MARGIN = 9.5;
const GEAR_SPLIT = [0.16, 0.30, 0.45, 0.61, 0.79, 1.0];
export const BOOST_SECONDS = 2.4;

/** A car on the circuit, parked at a grid slot. */
export function createCar(entry, { x, y, heading }) {
  return {
    entry,
    spec: entry.spec,
    x,
    y,
    heading,
    vx: 0,
    vy: 0,
    speed: 0,
    forwardSpeed: 0,
    lateralSpeed: 0,
    yawRate: 0,
    slip: 0,
    steer: 0,
    throttle: 0,
    brake: 0,
    tyreHeat: 0.22,
    surge: 0,
    boostTimer: 0,
    wheelSpin: 0,
    surface: 'track',
    offTrack: false,
    rumble: 0,
    wallHit: 0,
    contact: 0,
    gear: 1,
    rpm: 0.12,
    trackIndex: 0,
    lateral: 0,
    lapDistance: 0,
  };
}

/** Which surface a lateral offset of `lateral` sits on, given the asphalt half-width. */
export function surfaceAt(lateral, halfWidth) {
  const out = Math.abs(lateral);
  if (out <= halfWidth - 0.2) return 'track';
  if (out <= halfWidth + 1.4) return 'kerb';
  if (out <= halfWidth + 6.5) return 'runoff';
  return 'gravel';
}

/** Lateral hold available right now, in m/s^2: tyres cold or cooked both cost. */
function gripNow(car, surfaceGrip) {
  const heat = car.tyreHeat;
  const cold = 0.93 + 0.07 * smoothstep(0.0, 0.3, heat);
  const cooked = 1 - 0.2 * smoothstep(0.78, 1.15, heat);
  return car.spec.grip * surfaceGrip * cold * cooked;
}

/** Spends a full bar of Surge: a boost that lifts drive and top speed for a few seconds. */
export function fireBoost(car) {
  if (car.surge < 0.999 || car.boostTimer > 0) return false;
  car.surge = 0;
  car.boostTimer = BOOST_SECONDS;
  return true;
}

/** Advances one car by `dt` under a control set of throttle, brake, steer and boost. */
export function stepCar(car, control, track, dt) {
  const spec = car.spec;
  car.throttle = clamp(control.throttle ?? 0, 0, 1);
  car.brake = clamp(control.brake ?? 0, 0, 1);
  car.steer = clamp(control.steer ?? 0, -1, 1);
  if (control.boost) fireBoost(car);
  car.boostTimer = Math.max(0, car.boostTimer - dt);
  const boosting = car.boostTimer > 0;

  const where = track.locate(car.x, car.y, car.trackIndex);
  car.trackIndex = where.index;
  car.lateral = where.lateral;
  car.lapDistance = where.s;
  car.surface = surfaceAt(where.lateral, where.halfWidth);
  car.offTrack = car.surface === 'runoff' || car.surface === 'gravel';
  const ground = SURFACES[car.surface];
  car.rumble = ground.rumble;

  // Split the world velocity into the body's own axes.
  let fx = Math.cos(car.heading);
  let fy = Math.sin(car.heading);
  let vf = car.vx * fx + car.vy * fy;
  let vl = car.vx * -fy + car.vy * fx;

  // Drive, brake, drag.
  const topSpeed = spec.topSpeed * (boosting ? 1.1 : 1) * (car.offTrack ? 0.72 : 1);
  const drive = car.throttle * spec.power * (boosting ? 1.35 : 1) * clamp(1 - vf / topSpeed, 0, 1);
  const braking = car.brake * spec.brake * (vf > 0.4 ? 1 : 0);
  const reversing = car.brake > 0.3 && vf < 0.4 ? -4.2 : 0;
  vf += (drive - braking + reversing) * dt;
  vf -= (0.0014 * vf * Math.abs(vf) + ground.drag * Math.sign(vf) + 0.26 * Math.abs(vl)) * dt;

  // Steering: full lock at walking pace, trimmed back as speed builds.
  const speedIn = clamp(vf / 12, 0, 1);
  const highSpeedTrim = 27 / (27 + Math.max(0, vf - 27) * 0.9);
  const targetYaw = car.steer * 0.84 * spec.handling * speedIn * highSpeedTrim * (car.offTrack ? 0.8 : 1);
  car.yawRate = damp(car.yawRate, targetYaw, 10, dt);

  // Rebuild the world velocity, swing the body, then read the axes again: the mismatch
  // between where the car points and where it is going is the slip the tyres must hold.
  car.vx = vf * fx + vl * -fy;
  car.vy = vf * fy + vl * fx;
  car.heading += car.yawRate * dt;
  fx = Math.cos(car.heading);
  fy = Math.sin(car.heading);
  vf = car.vx * fx + car.vy * fy;
  vl = car.vx * -fy + car.vy * fx;

  const hold = gripNow(car, ground.grip) * dt;
  const correction = clamp(-vl, -hold, hold);
  vl += correction;
  car.slip = Math.abs(vl);

  car.vx = vf * fx + vl * -fy;
  car.vy = vf * fy + vl * fx;

  // Self-aligning torque: above walking pace the body settles toward its own direction of travel.
  if (vf > 2.2) {
    const travel = Math.atan2(car.vy, car.vx);
    const err = angleDelta(car.heading, travel);
    car.yawRate += err * 3.1 * clamp(vf / 16, 0, 1) * (1 - 0.45 * Math.abs(car.steer)) * dt;
  }

  car.x += car.vx * dt;
  car.y += car.vy * dt;
  bounceOffBarrier(car, track, dt);

  car.speed = hypot2(car.vx, car.vy);
  car.forwardSpeed = vf;
  car.lateralSpeed = vl;
  car.wheelSpin = car.throttle * clamp(1 - vf / 15, 0, 1) * (1.25 - ground.grip * 0.6);
  car.tyreHeat = clamp(car.tyreHeat + (car.slip * 0.052 + car.wheelSpin * 0.09 - 0.13) * dt, 0, 1.3);
  car.wallHit = Math.max(0, car.wallHit - dt * 3);
  car.contact = Math.max(0, car.contact - dt * 3);
  readGear(car, topSpeed);
  return car;
}

/** Keeps a car inside the barriers: clamp to the wall, scrub speed, remember the thump. */
function bounceOffBarrier(car, track, dt) {
  const where = track.locate(car.x, car.y, car.trackIndex);
  const limit = where.halfWidth + BARRIER_MARGIN;
  const out = Math.abs(where.lateral);
  if (out <= limit) return;
  const side = Math.sign(where.lateral) || 1;
  const wall = track.pointAt(where.s, side * limit);
  car.x = wall.x;
  car.y = wall.y;
  const nx = -Math.sin(wall.heading) * side;
  const ny = Math.cos(wall.heading) * side;
  const into = car.vx * nx + car.vy * ny;
  if (into > 0) {
    car.vx -= nx * into * 1.35;
    car.vy -= ny * into * 1.35;
    car.wallHit = Math.max(car.wallHit, clamp(into / 12, 0.12, 1));
  }
  car.vx *= 0.9;
  car.vy *= 0.9;
  car.yawRate *= 0.5;
  car.tyreHeat = clamp(car.tyreHeat + 0.04, 0, 1.3);
  void dt;
}

/** Six ratios, for the gear readout and the engine note. */
function readGear(car, topSpeed) {
  const share = clamp(car.speed / topSpeed, 0, 1.08);
  let gear = 1;
  while (gear < GEAR_SPLIT.length && share > GEAR_SPLIT[gear - 1]) gear++;
  const low = gear > 1 ? GEAR_SPLIT[gear - 2] : 0;
  const high = GEAR_SPLIT[gear - 1];
  car.gear = gear;
  car.rpm = clamp(0.24 + 0.76 * ((share - low) / Math.max(0.01, high - low)) + car.wheelSpin * 0.3, 0.1, 1.08);
}

/** Pushes two touching cars apart and trades a little speed: paint, not a crash. */
export function resolveContacts(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = hypot2(dx, dy);
      const minDist = 3.5;
      if (dist > minDist || dist < 1e-4) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      const push = (minDist - dist) * 0.5;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      const closing = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (closing < 0) {
        const share = closing * 0.55;
        a.vx += nx * share;
        a.vy += ny * share;
        b.vx -= nx * share;
        b.vy -= ny * share;
      }
      const bump = clamp(Math.abs(closing) / 9, 0.1, 1);
      a.contact = Math.max(a.contact, bump);
      b.contact = Math.max(b.contact, bump);
    }
  }
}
