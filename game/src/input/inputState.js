// Keyboard and mouse, read once and handed to the game as one control set. The wheel is
// either the arrow keys (or WASD) or the mouse: slide the pointer left and right of centre to
// steer, hold the left button for throttle, the right button for the brakes. Shift spends a
// full bar of Surge either way.

import { clamp } from '../util/mathUtil.js';

const STEER_KEYS_LEFT = ['ArrowLeft', 'KeyA'];
const STEER_KEYS_RIGHT = ['ArrowRight', 'KeyD'];
const THROTTLE_KEYS = ['ArrowUp', 'KeyW'];
const BRAKE_KEYS = ['ArrowDown', 'KeyS'];
const BOOST_KEYS = ['ShiftLeft', 'ShiftRight', 'Space'];
const SWALLOW = new Set([...STEER_KEYS_LEFT, ...STEER_KEYS_RIGHT, ...THROTTLE_KEYS, ...BRAKE_KEYS, 'Space', 'Enter']);

/** Watches a canvas and keeps the live state of every control the game reads. */
export function createInput(canvas, logicalWidth, logicalHeight) {
  const held = new Set();
  const fresh = new Set();
  const input = {
    held,
    mouse: { x: logicalWidth / 2, y: logicalHeight / 2, left: false, right: false, inside: false, moved: false },
    clicks: [],
    steerByMouse: false,
    /** True on the first frame a key went down. */
    pressed(code) {
      return fresh.has(code);
    },
    /** True while a key is down. */
    down(code) {
      return held.has(code);
    },
    /** Pops the clicks seen since the last frame, in logical canvas pixels. */
    takeClicks() {
      const list = input.clicks;
      input.clicks = [];
      return list;
    },
    /** Clears the one-frame state; the loop calls this after every update. */
    endFrame() {
      fresh.clear();
      input.mouse.moved = false;
    },
    /** What the player's car is being asked to do this tick. */
    playerControl() {
      let steer = 0;
      if (STEER_KEYS_LEFT.some((k) => held.has(k))) steer -= 1;
      if (STEER_KEYS_RIGHT.some((k) => held.has(k))) steer += 1;
      let throttle = THROTTLE_KEYS.some((k) => held.has(k)) ? 1 : 0;
      let brake = BRAKE_KEYS.some((k) => held.has(k)) ? 1 : 0;
      if (input.steerByMouse) {
        if (steer === 0) steer = clamp((input.mouse.x - logicalWidth / 2) / 360, -1, 1);
        if (input.mouse.left) throttle = 1;
        if (input.mouse.right) brake = 1;
      }
      const boost = BOOST_KEYS.some((k) => fresh.has(k));
      return { throttle, brake, steer, boost };
    },
  };

  const toLogical = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * logicalWidth,
      y: ((event.clientY - rect.top) / rect.height) * logicalHeight,
    };
  };

  window.addEventListener('keydown', (event) => {
    if (event.repeat) {
      held.add(event.code);
      return;
    }
    held.add(event.code);
    fresh.add(event.code);
    if (SWALLOW.has(event.code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('mousemove', (event) => {
    const point = toLogical(event);
    input.mouse.x = point.x;
    input.mouse.y = point.y;
    input.mouse.inside = true;
    input.mouse.moved = true;
    input.steerByMouse = true;
  });
  canvas.addEventListener('mouseleave', () => {
    input.mouse.inside = false;
    input.mouse.left = false;
    input.mouse.right = false;
  });
  canvas.addEventListener('mousedown', (event) => {
    const point = toLogical(event);
    if (event.button === 0) {
      input.mouse.left = true;
      input.clicks.push(point);
    }
    if (event.button === 2) input.mouse.right = true;
    event.preventDefault();
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) input.mouse.left = false;
    if (event.button === 2) input.mouse.right = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return input;
}
