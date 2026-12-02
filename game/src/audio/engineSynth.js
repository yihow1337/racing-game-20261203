// Every sound in the game is synthesised here with WebAudio: no audio files at all. The
// player's engine is two detuned saws and an intake hiss through a low-pass whose cutoff rides
// the revs; the pack is one quieter voice mixed by how close the nearest rival is; the tyres
// squeal through a band-passed noise bed; kerbs rumble; barriers bang; the lights beep and the
// Surge sweeps up. The context is only created once a key or the mouse has been touched.

const MASTER_LEVEL = 0.5;

/** A silent engine until `resume()` is called from a user gesture. */
export function createAudioEngine() {
  const engine = {
    ctx: null,
    muted: false,
    ready: false,
    nodes: null,
    /** Builds the graph on the first gesture, and resumes a suspended context. */
    resume() {
      if (engine.ctx === null) {
        const Ctor = window.AudioContext ?? window.webkitAudioContext;
        if (Ctor === undefined) return;
        engine.ctx = new Ctor();
        engine.nodes = buildGraph(engine.ctx);
        engine.ready = true;
      }
      if (engine.ctx.state === 'suspended') engine.ctx.resume();
    },
    /** Mutes or unmutes everything; returns the new state. */
    toggleMute() {
      engine.muted = !engine.muted;
      if (engine.nodes !== null) engine.nodes.master.gain.value = engine.muted ? 0 : MASTER_LEVEL;
      return engine.muted;
    },
    update(race, dt) {
      if (!engine.ready || engine.muted) return;
      updateVoices(engine.ctx, engine.nodes, race, dt);
    },
    handle(events) {
      if (!engine.ready || engine.muted) return;
      for (const event of events) fireEvent(engine.ctx, engine.nodes, event);
    },
  };
  return engine;
}

/** Two seconds of white noise, the source of every hiss, squeal and bang. */
function noiseBuffer(ctx) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 22222;
  for (let i = 0; i < data.length; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    data[i] = (seed / 0x3fffffff) - 1;
  }
  return buffer;
}

/** One engine voice: two saws, a square harmonic and an intake hiss. */
function buildEngineVoice(ctx, destination, noise) {
  const gain = ctx.createGain();
  gain.gain.value = 0;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  filter.Q.value = 1.1;
  filter.connect(gain);
  gain.connect(destination);

  const low = ctx.createOscillator();
  low.type = 'sawtooth';
  const high = ctx.createOscillator();
  high.type = 'sawtooth';
  high.detune.value = 14;
  const harmonic = ctx.createOscillator();
  harmonic.type = 'square';
  const harmonicGain = ctx.createGain();
  harmonicGain.gain.value = 0.22;
  harmonic.connect(harmonicGain).connect(filter);
  low.connect(filter);
  high.connect(filter);

  const hiss = ctx.createBufferSource();
  hiss.buffer = noise;
  hiss.loop = true;
  const hissBand = ctx.createBiquadFilter();
  hissBand.type = 'bandpass';
  hissBand.frequency.value = 1700;
  hissBand.Q.value = 0.8;
  const hissGain = ctx.createGain();
  hissGain.gain.value = 0.1;
  hiss.connect(hissBand).connect(hissGain).connect(filter);

  low.start();
  high.start();
  harmonic.start();
  hiss.start();
  return { gain, filter, low, high, harmonic, hissGain };
}

/** The whole mix: player engine, pack engine, tyres, rumble and a bus for one-shots. */
function buildGraph(ctx) {
  const master = ctx.createGain();
  master.gain.value = MASTER_LEVEL;
  const squash = ctx.createDynamicsCompressor();
  squash.threshold.value = -16;
  squash.ratio.value = 7;
  squash.connect(master);
  master.connect(ctx.destination);
  const noise = noiseBuffer(ctx);

  const player = buildEngineVoice(ctx, squash, noise);
  const pack = buildEngineVoice(ctx, squash, noise);

  const squeal = ctx.createBufferSource();
  squeal.buffer = noise;
  squeal.loop = true;
  const squealBand = ctx.createBiquadFilter();
  squealBand.type = 'bandpass';
  squealBand.frequency.value = 2400;
  squealBand.Q.value = 7;
  const squealGain = ctx.createGain();
  squealGain.gain.value = 0;
  squeal.connect(squealBand).connect(squealGain).connect(squash);
  squeal.start();

  const rumble = ctx.createBufferSource();
  rumble.buffer = noise;
  rumble.loop = true;
  const rumbleFilter = ctx.createBiquadFilter();
  rumbleFilter.type = 'lowpass';
  rumbleFilter.frequency.value = 220;
  const rumbleGain = ctx.createGain();
  rumbleGain.gain.value = 0;
  rumble.connect(rumbleFilter).connect(rumbleGain).connect(squash);
  rumble.start();

  return { master, squash, noise, player, pack, squealGain, squealBand, rumbleGain };
}

/** Ties the engine note to the revs and the squeal to the slip, every frame. */
function updateVoices(ctx, nodes, race, dt) {
  const now = ctx.currentTime;
  const glide = Math.min(0.08, Math.max(0.016, dt * 2));
  const car = race.player.car;
  const idle = race.phase === 'lights' ? 0.35 : 0;
  const revs = Math.max(car.rpm, idle);
  const base = 54 + revs * 128 + car.gear * 5;
  nodes.player.low.frequency.setTargetAtTime(base, now, glide);
  nodes.player.high.frequency.setTargetAtTime(base * 1.01, now, glide);
  nodes.player.harmonic.frequency.setTargetAtTime(base * 2, now, glide);
  nodes.player.filter.frequency.setTargetAtTime(520 + revs * 2600 + (car.boostTimer > 0 ? 900 : 0), now, glide);
  nodes.player.gain.gain.setTargetAtTime(0.16 + car.throttle * 0.1 + (car.boostTimer > 0 ? 0.05 : 0), now, glide);
  nodes.player.hissGain.gain.setTargetAtTime(0.05 + car.throttle * 0.12, now, glide);

  // The pack: the nearest rival, mixed by distance.
  let nearest = null;
  let nearestDist = 90;
  for (const entrant of race.entrants) {
    if (entrant.isPlayer) continue;
    const dx = entrant.car.x - car.x;
    const dy = entrant.car.y - car.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < nearestDist) {
      nearestDist = dist;
      nearest = entrant.car;
    }
  }
  if (nearest !== null) {
    const packBase = 54 + nearest.rpm * 128;
    nodes.pack.low.frequency.setTargetAtTime(packBase, now, glide);
    nodes.pack.high.frequency.setTargetAtTime(packBase * 1.013, now, glide);
    nodes.pack.harmonic.frequency.setTargetAtTime(packBase * 2, now, glide);
    nodes.pack.filter.frequency.setTargetAtTime(400 + nearest.rpm * 1600, now, glide);
    nodes.pack.gain.gain.setTargetAtTime(Math.max(0, 0.1 * (1 - nearestDist / 90)), now, glide);
  } else {
    nodes.pack.gain.gain.setTargetAtTime(0, now, glide);
  }

  const slip = Math.min(1, Math.max(0, (car.slip - 1.6) / 5));
  nodes.squealGain.gain.setTargetAtTime(slip * 0.1 + car.wheelSpin * 0.05, now, 0.05);
  nodes.squealBand.frequency.setTargetAtTime(1900 + slip * 1400, now, 0.08);
  nodes.rumbleGain.gain.setTargetAtTime(car.rumble * Math.min(1, car.speed / 30) * 0.22, now, 0.05);
}

/** A short tone, used for the lights and the flag. */
function blip(ctx, nodes, frequency, length, level, type = 'square') {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = frequency;
  const gain = ctx.createGain();
  const now = ctx.currentTime;
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(level, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + length);
  osc.connect(gain).connect(nodes.squash);
  osc.start(now);
  osc.stop(now + length + 0.05);
}

/** A filtered noise burst: a barrier, or paint traded with a rival. */
function thud(ctx, nodes, strength, cutoff) {
  const source = ctx.createBufferSource();
  source.buffer = nodes.noise;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  const gain = ctx.createGain();
  const now = ctx.currentTime;
  gain.gain.setValueAtTime(Math.min(0.5, strength * 0.5), now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
  source.connect(filter).connect(gain).connect(nodes.squash);
  source.start(now);
  source.stop(now + 0.35);
}

/** The rising sweep of a spent Surge bar. */
function surgeSweep(ctx, nodes) {
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  const gain = ctx.createGain();
  const now = ctx.currentTime;
  osc.frequency.setValueAtTime(260, now);
  osc.frequency.exponentialRampToValueAtTime(1500, now + 0.45);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.22, now + 0.06);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
  osc.connect(gain).connect(nodes.squash);
  osc.start(now);
  osc.stop(now + 0.65);
}

/** Turns a race event into a sound. */
function fireEvent(ctx, nodes, event) {
  if (event.type === 'light') blip(ctx, nodes, 620, 0.16, 0.2);
  else if (event.type === 'green') {
    blip(ctx, nodes, 1240, 0.5, 0.26);
    blip(ctx, nodes, 820, 0.5, 0.14, 'triangle');
  } else if (event.type === 'wall') thud(ctx, nodes, event.strength, 420);
  else if (event.type === 'contact') thud(ctx, nodes, event.strength * 0.7, 900);
  else if (event.type === 'apex') blip(ctx, nodes, event.drifting ? 1180 : 940, 0.14, 0.14, 'triangle');
  else if (event.type === 'boost') surgeSweep(ctx, nodes);
  else if (event.type === 'finish' && event.entrant.isPlayer) {
    blip(ctx, nodes, 740, 0.3, 0.2, 'triangle');
    blip(ctx, nodes, 1108, 0.5, 0.18, 'triangle');
  }
}
