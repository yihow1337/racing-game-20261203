// The chase camera. It stays square to the world so the shape of the circuit always reads,
// leads the car by its own velocity, pulls back as speed builds, and shakes when the car is
// bouncing over a kerb, scraping a barrier or spending a bar of Surge. The shake is a sum of
// sines of the camera's own clock, so the same frame draws the same way every time.

import { clamp, damp } from '../util/mathUtil.js';

const BASE_ZOOM = 10.4;
const FAST_ZOOM = 8.2;

/** A camera for a viewport of `width` x `height` logical pixels. */
export function createCamera(width, height) {
  return { x: 0, y: 0, zoom: BASE_ZOOM, width, height, shake: 0, clock: 0 };
}

/** Snaps the camera onto a car without easing: used on the first frame of a race. */
export function snapCamera(camera, car) {
  camera.x = car.x;
  camera.y = car.y;
  camera.zoom = BASE_ZOOM;
}

/** Follows `car` for one tick. */
export function updateCamera(camera, car, dt) {
  camera.clock += dt;
  const lead = clamp(car.speed * 0.34, 0, 20);
  const heading = Math.atan2(car.vy, car.vx);
  const targetX = car.x + Math.cos(heading) * lead;
  const targetY = car.y + Math.sin(heading) * lead;
  camera.x = damp(camera.x, targetX, 4.4, dt);
  camera.y = damp(camera.y, targetY, 4.4, dt);
  const speedShare = clamp(car.speed / 62, 0, 1);
  const targetZoom = BASE_ZOOM + (FAST_ZOOM - BASE_ZOOM) * speedShare;
  camera.zoom = damp(camera.zoom, targetZoom, 2.6, dt);
  const jolt = Math.max(car.wallHit * 1.6, car.contact * 0.9, car.rumble * clamp(car.speed / 40, 0, 1) * 0.55, car.boostTimer > 0 ? 0.3 : 0);
  camera.shake = Math.max(camera.shake * Math.exp(-6 * dt), jolt);
}

/** Puts the world transform on the context: one unit is one metre after this call. */
export function applyCamera(ctx, camera) {
  const wobble = camera.shake;
  const offsetX = Math.sin(camera.clock * 47.3) * wobble * 2.4;
  const offsetY = Math.cos(camera.clock * 39.1) * wobble * 2.4;
  ctx.translate(camera.width / 2 + offsetX, camera.height / 2 + offsetY);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);
}

/** The world rectangle the camera can see, grown by `pad` metres. */
export function viewBounds(camera, pad = 12) {
  const halfW = camera.width / (2 * camera.zoom) + pad;
  const halfH = camera.height / (2 * camera.zoom) + pad;
  return { minX: camera.x - halfW, maxX: camera.x + halfW, minY: camera.y - halfH, maxY: camera.y + halfH };
}

/** True when a world point within `radius` metres could be on screen. */
export function inView(bounds, x, y, radius = 0) {
  return x + radius > bounds.minX && x - radius < bounds.maxX && y + radius > bounds.minY && y - radius < bounds.maxY;
}
