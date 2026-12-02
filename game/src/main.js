// APEX SURGE — entry point. Builds the canvas, the input, the audio and the app's three
// screens (paddock, race, result), runs a fixed 1/60 s loop with a variable-rate render, and
// paints one frame in the order the world is layered. With ?shot=… in the URL it hands over
// to the screenshot director instead, which freezes a single scripted frame.

import { createRace, stepRace, takeEvents } from './race/raceDirector.js';
import { loadTrack } from './track/trackLibrary.js';
import { applyCamera, createCamera, snapCamera, updateCamera, viewBounds } from './render/raceCamera.js';
import { createTrackSkin, paintApron, paintAsphalt, paintBarriers, paintCornerFurniture, paintKerbs, paintSandTraps, paintStartLine, paintSurgeLine } from './render/trackPainter.js';
import { createSceneDressing, paintGround, paintProps } from './render/scenePainter.js';
import { paintCar } from './render/carPainter.js';
import { paintAirParticles, paintGroundParticles, paintOffTrackHaze, paintSkidMarks, paintSpeedLines, paintVignette } from './render/effectsPainter.js';
import { paintHud, VIEW_HEIGHT, VIEW_WIDTH } from './hud/hudPainter.js';
import { createMenuState, paintTitleScreen, stepMenu } from './hud/titleScreen.js';
import { paintResultBoard } from './hud/resultBoard.js';
import { createAudioEngine } from './audio/engineSynth.js';
import { prepareShot, readShotRequest } from './shots/shotDirector.js';
import { createInput } from './input/inputState.js';
import { seedFromQuery } from './util/seededRandom.js';
import { clamp } from './util/mathUtil.js';

const STEP = 1 / 60;

const canvas = document.getElementById('track-view');
const ctx = canvas.getContext('2d', { alpha: false });
const input = createInput(canvas, VIEW_WIDTH, VIEW_HEIGHT);
const audio = createAudioEngine();
const seed = seedFromQuery(window.location.search, 7);

/** Everything the frame needs: which screen, the race, the camera and the circuit's dressing. */
const app = {
  screen: 'paddock',
  menu: createMenuState(seed),
  race: null,
  camera: createCamera(VIEW_WIDTH, VIEW_HEIGHT),
  skin: null,
  dressing: null,
  overlay: null,
  carId: 'kestrel',
  trackId: 'vantor-bay',
  pixelRatio: 1,
  accumulator: 0,
  lastFrame: 0,
};

/** Keeps the backing store sharp on a high-density display; layout stays 1280x720. */
function fitCanvas() {
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  app.pixelRatio = ratio;
  canvas.width = Math.round(VIEW_WIDTH * ratio);
  canvas.height = Math.round(VIEW_HEIGHT * ratio);
}

/** Drops the lights on a new race with the chosen car and circuit. */
function beginRace(carId, trackId) {
  const track = loadTrack(trackId);
  app.carId = carId;
  app.trackId = trackId;
  app.race = createRace({ track, playerCarId: carId, seed });
  app.camera = createCamera(VIEW_WIDTH, VIEW_HEIGHT);
  snapCamera(app.camera, app.race.player.car);
  app.skin = createTrackSkin(track, seed);
  app.dressing = createSceneDressing(track, seed);
  app.overlay = null;
  app.screen = 'race';
}

/** One fixed tick of whichever screen is live. */
function update(dt) {
  if (app.screen === 'paddock') {
    const choice = stepMenu(app.menu, input, dt);
    if (choice.start) beginRace(choice.car.id, choice.track.id);
    return;
  }
  const race = app.race;
  if (input.pressed('KeyM')) audio.toggleMute();
  if (input.pressed('KeyR')) {
    beginRace(app.carId, app.trackId);
    return;
  }
  if (input.pressed('Escape') || (app.screen === 'result' && input.pressed('Enter'))) {
    app.screen = 'paddock';
    return;
  }
  stepRace(race, input.playerControl(), dt);
  updateCamera(app.camera, race.player.car, dt);
  audio.handle(takeEvents(race));
  audio.update(race, dt);
  if (race.phase === 'classified') app.screen = 'result';
}

/** The world, bottom layer first, then the cars, then the screen-space passes and the HUD. */
function paintFrame() {
  const { race, camera, skin, dressing } = app;
  const track = race.track;
  const player = race.player;
  ctx.setTransform(app.pixelRatio, 0, 0, app.pixelRatio, 0, 0);
  ctx.fillStyle = '#05070c';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

  ctx.save();
  applyCamera(ctx, camera);
  const bounds = viewBounds(camera, 24);
  paintGround(ctx, track, dressing, bounds);
  paintApron(ctx, track);
  paintSandTraps(ctx, track, skin);
  paintAsphalt(ctx, track, skin);
  paintKerbs(ctx, track);
  paintSkidMarks(ctx, race.effects, bounds);
  paintSurgeLine(ctx, track, race.clock);
  paintStartLine(ctx, track, {
    lights: race.lights,
    green: race.phase !== 'lights' && race.raceTime < 1.9,
    fieldSize: race.entrants.length,
    showGrid: race.phase === 'lights' || race.raceTime < 8,
  });
  paintCornerFurniture(ctx, track, skin);
  paintBarriers(ctx, track);
  paintProps(ctx, track, dressing, bounds);
  paintGroundParticles(ctx, race.effects, bounds);
  for (const entrant of race.entrants) {
    if (entrant.isPlayer) continue;
    paintCar(ctx, entrant.car, { sun: track.theme.sun, clock: race.clock });
  }
  paintCar(ctx, player.car, { sun: track.theme.sun, clock: race.clock, highlight: true });
  paintAirParticles(ctx, race.effects, bounds);
  ctx.restore();

  const speedShare = clamp(player.car.speed / 70, 0, 1);
  const boosting = player.car.boostTimer > 0;
  paintSpeedLines(ctx, VIEW_WIDTH, VIEW_HEIGHT, speedShare, race.clock, boosting);
  paintOffTrackHaze(ctx, VIEW_WIDTH, VIEW_HEIGHT, track.theme.dust, player.car.offTrack ? clamp(player.car.speed / 30, 0, 1) : 0);
  paintVignette(ctx, VIEW_WIDTH, VIEW_HEIGHT, speedShare, boosting);
  paintHud(ctx, race, camera);
  if (app.overlay === 'result' || race.phase === 'classified') paintResultBoard(ctx, race);
}

/** Paints whichever screen is live. */
function render() {
  if (app.screen === 'paddock') {
    ctx.setTransform(app.pixelRatio, 0, 0, app.pixelRatio, 0, 0);
    paintTitleScreen(ctx, app.menu);
    return;
  }
  paintFrame();
}

/** The loop: fixed-step simulation, one render a frame. */
function frame(now) {
  const elapsed = app.lastFrame === 0 ? STEP : Math.min(0.1, (now - app.lastFrame) / 1000);
  app.lastFrame = now;
  app.accumulator += elapsed;
  let steps = 0;
  while (app.accumulator >= STEP && steps < 5) {
    update(STEP);
    input.endFrame();
    app.accumulator -= STEP;
    steps += 1;
  }
  render();
  window.requestAnimationFrame(frame);
}

/** Screenshot mode: build the scripted frame, paint it once, and stop. */
function runShotMode(request) {
  const prepared = prepareShot(request, VIEW_WIDTH, VIEW_HEIGHT);
  app.race = prepared.race;
  app.camera = prepared.camera;
  app.overlay = prepared.overlay;
  app.skin = createTrackSkin(prepared.race.track, seed);
  app.dressing = createSceneDressing(prepared.race.track, seed);
  app.screen = 'race';
  // The frame is frozen, but it is repainted every animation frame: a canvas that is never
  // redrawn is not guaranteed to reach the compositor before a headless screenshot is taken.
  const draw = () => {
    paintFrame();
    document.body.dataset.shotReady = request.shot;
    window.requestAnimationFrame(draw);
  };
  if (document.fonts !== undefined && typeof document.fonts.ready?.then === 'function') document.fonts.ready.then(draw);
  else draw();
}

fitCanvas();
window.addEventListener('resize', fitCanvas);
for (const event of ['keydown', 'mousedown']) {
  window.addEventListener(event, () => audio.resume(), { once: true });
}

const shotRequest = readShotRequest(window.location.search);
if (shotRequest === null) window.requestAnimationFrame(frame);
else runShotMode(shotRequest);
