// Sunset Cove Kart Clash — game state machine and main loop.
// Modes: title -> countdown (starting grid) -> race (3 laps, 8 karts) -> finish,
// with pause. ?seed= makes a race reproducible; ?shot=cover|grid|item|finish
// stages a frozen deterministic scene for screenshots.
import { W, H, LAPS } from './config.js';
import { makeRng, seedFromUrl, shotFromUrl, clamp, angleWrap } from './random.js';
import { buildTrack, N } from './track.js';
import { makeKarts, aiControl, stepKart, updateProgress, collideKarts, rankKarts, burst } from './karts.js';
import { updateItems, useItem } from './items.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { draw, BUTTONS } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
function fit() {
  const s = Math.min(window.innerWidth / W, window.innerHeight / H);
  canvas.style.width = `${Math.floor(W * s)}px`;
  canvas.style.height = `${Math.floor(H * s)}px`;
}
window.addEventListener('resize', fit); fit();

const seed = seedFromUrl();
const shot = shotFromUrl();
const input = new Input(canvas);
const sound = new Sound();

const state = {
  mode: 'title', time: 0, raceTime: 0, countT: 0, lastBeep: 99,
  track: buildTrack(seed), karts: [], particles: [], traps: [], projectiles: [],
  events: [], banner: null, standings: [], racing: false, frozen: false,
  cam: { x: 0, y: 0, zoom: 0.74 }, rng: makeRng(seed), muted: false,
  mouseIn: (b) => input.mouse.x >= b.x && input.mouse.x <= b.x + b.w && input.mouse.y >= b.y && input.mouse.y <= b.y + b.h,
};

function resetRace() {
  state.rng = makeRng(seed);
  state.track = buildTrack(seed);
  state.karts = makeKarts(state.track, state.rng);
  state.particles = []; state.traps = []; state.projectiles = []; state.events = [];
  state.raceTime = 0; state.banner = null; state.standings = [];
  for (const k of state.karts) updateProgress(state.track, k);
  rankKarts(state);
  const p = state.karts[0];
  state.cam = { x: p.x, y: p.y - 60, zoom: 0.74 };
}
resetRace();

function startCountdown() {
  resetRace();
  state.mode = 'countdown'; state.countT = 3.2; state.lastBeep = 99; state.racing = false;
  sound.ensure(); sound.click();
}
function finishRace() {
  state.mode = 'finish'; state.racing = false;
  // Project remaining finish times from progress so the table is complete.
  for (const k of state.karts) {
    if (!k.finished) {
      k.finishTime = state.raceTime + Math.max(0.4, (LAPS * N - k.progress) / 26);
      k.finished = true;
    }
  }
  state.standings = rankKarts(state);
  const p = state.karts[0];
  for (let i = 0; i < 130; i++) {
    state.particles.push({
      x: p.x + (state.rng() - 0.5) * 700, y: p.y - 260 + state.rng() * 240,
      vx: (state.rng() - 0.5) * 90, vy: 60 + state.rng() * 130,
      life: 2.6, maxLife: 2.6, size: 4 + state.rng() * 6,
      color: ['#ffe66d', '#ff6b9d', '#54c8ff', '#2ed573', '#ff9f1a'][(state.rng() * 5) | 0],
    });
  }
  sound.finish();
}

function update(dt) {
  state.time += dt;
  if (state.banner) state.banner.t -= dt;
  for (const p of state.particles) {
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.smoke) { p.vx *= 0.96; p.vy *= 0.96; }
  }
  state.particles = state.particles.filter((p) => p.life > 0);

  if (input.hit('m')) { state.muted = !state.muted; sound.muted = state.muted; }
  const clicked = input.mouse.clicked;
  const inBtn = (b) => clicked && clicked.x >= b.x && clicked.x <= b.x + b.w && clicked.y >= b.y && clicked.y <= b.y + b.h;

  if (state.mode === 'title') {
    const s = state.track.samples[state.track.startIdx];
    state.cam.x = s.x + Math.sin(state.time * 0.16) * 130;
    state.cam.y = s.y - 130 + Math.cos(state.time * 0.11) * 60;
    state.cam.zoom = 0.74;
    if (input.hit('enter', ' ') || inBtn(BUTTONS.start)) startCountdown();
    sound.setEngine(0, false);
    return;
  }
  if (state.mode === 'finish') {
    if (input.hit('enter', 'r') || inBtn(BUTTONS.again)) startCountdown();
    sound.setEngine(0, false);
    return;
  }
  if (state.mode === 'paused') {
    if (input.hit('p', 'escape') || inBtn(BUTTONS.resume)) state.mode = 'race';
    else if (input.hit('r')) startCountdown();
    sound.setEngine(0, false);
    return;
  }
  if (state.mode === 'race' && input.hit('p', 'escape')) { state.mode = 'paused'; return; }

  const player = state.karts[0];
  if (state.mode === 'countdown') {
    state.countT -= dt;
    const n = Math.ceil(state.countT);
    if (n !== state.lastBeep && n >= 1) { state.lastBeep = n; sound.ensure(); sound.beep(false); }
    if (state.countT <= 0) {
      state.mode = 'race'; state.racing = true;
      state.banner = { text: 'GO!', t: 1.0 };
      sound.beep(true);
      for (const k of state.karts) k.lapStart = 0;
    }
    state.cam.x += (player.x - state.cam.x) * Math.min(1, dt * 3);
    state.cam.y += (player.y - 70 - state.cam.y) * Math.min(1, dt * 3);
    state.cam.zoom += (0.82 - state.cam.zoom) * dt * 2;
    sound.setEngine(input.down('arrowup', 'w') ? 0.35 : 0.08, true);
    return;
  }

  // ---- race ----
  state.raceTime += dt;
  const ctl = input.drive();
  if (input.mouse.down && !input.down('arrowup', 'w', 'arrowdown', 's')) {
    // Mouse driving: hold to accelerate, steer toward the pointer.
    const wx = state.cam.x + (input.mouse.x - W / 2) / state.cam.zoom;
    const wy = state.cam.y + (input.mouse.y - H / 2) / state.cam.zoom;
    ctl.steer = clamp(angleWrap(Math.atan2(wy - player.y, wx - player.x) - player.angle) * 2.2, -1, 1);
    ctl.throttle = 1;
  }
  if (ctl.item) useItem(state, player);

  for (const k of state.karts) {
    let c;
    if (k.i === 0) c = ctl;
    else {
      c = aiControl(state, k, dt);
      if (k.item && k.roulette <= 0) {
        k.aiItemT -= dt;
        if (k.aiItemT <= 0) { useItem(state, k); k.aiItemT = 2.5 + state.rng() * 5; }
      }
    }
    if (k.finished) c = { throttle: 0.55, steer: c.steer, drift: false, item: false };
    stepKart(state, k, c, dt);
    updateProgress(state.track, k);
    // Lap bookkeeping from accumulated progress (shortcut included, reverse laps impossible).
    const lapNow = Math.floor(k.progress / N) + 1;
    if (lapNow > k.lap && lapNow <= LAPS) {
      const lapTime = state.raceTime - k.lapStart;
      if (k.lap >= 1 && lapTime > 8) {
        k.lastLap = lapTime;
        if (!k.bestLap || lapTime < k.bestLap) k.bestLap = lapTime;
      }
      k.lap = lapNow; k.lapStart = state.raceTime;
      if (k.i === 0) {
        state.banner = { text: lapNow === LAPS ? 'FINAL LAP!' : `LAP ${lapNow}`, t: 1.6 };
        sound.lap();
      }
    }
    if (!k.finished && k.progress >= LAPS * N) {
      k.finished = true; k.finishTime = state.raceTime;
      const lapTime = state.raceTime - k.lapStart;
      if (lapTime > 8 && (!k.bestLap || lapTime < k.bestLap)) k.bestLap = lapTime;
      if (k.i === 0) { state.banner = { text: 'FINISH!', t: 2 }; finishRace(); }
      else state.banner = { text: `${k.name} FINISHED`, t: 1.4 };
    }
  }
  collideKarts(state);
  updateItems(state, dt);
  rankKarts(state);
  // Wrong-way guard: sustained driving against the track direction warns the player.
  const ps = state.track.samples[player.idx];
  const along = player.vx * ps.tx + player.vy * ps.ty;
  state.wrongWayT = along < -130 ? (state.wrongWayT || 0) + dt : 0;
  state.wrongWay = state.wrongWayT > 0.45;

  // Camera: follow with velocity look-ahead.
  const tx = player.x + player.vx * 0.34, ty = player.y + player.vy * 0.34;
  state.cam.x += (tx - state.cam.x) * Math.min(1, dt * 4.2);
  state.cam.y += (ty - state.cam.y) * Math.min(1, dt * 4.2);
  state.cam.zoom += ((player.boostT > 0 ? 0.76 : 0.83) - state.cam.zoom) * dt * 1.6;

  for (const e of state.events) {
    if (e.type === 'boost') sound.boost();
    else if (e.type === 'pickup') sound.pickup();
    else if (e.type === 'hit' || e.type === 'shieldBlock') sound.hit();
    else if (e.type === 'shield') sound.shieldUp();
    else if (e.type === 'spark') sound.sparkFire();
    else if (e.type === 'driftTier') sound.driftTier(e.tier);
  }
  state.events = [];
  sound.setEngine(clamp(Math.abs(player.speed) / 640, 0, 1), true);
}

// ---- deterministic screenshot staging ----
function placeAt(k, idx, lateral, progress, speed = 380) {
  const s = state.track.samples[((idx % N) + N) % N];
  k.x = s.x + s.nx * lateral; k.y = s.y + s.ny * lateral;
  k.angle = Math.atan2(s.ty, s.tx);
  k.vx = s.tx * speed; k.vy = s.ty * speed; k.speed = speed;
  k.idx = ((idx % N) + N) % N; k.prevIdx = k.idx; k.progress = progress;
  k.lap = clamp(Math.floor(progress / N) + 1, 1, LAPS);
  updateProgress(state.track, k);
}
function stageShot(name) {
  state.frozen = true; state.time = 12.4;
  const p = state.karts[0];
  if (name === 'grid') {
    state.mode = 'countdown'; state.countT = 2.35;
    const s = state.track.samples[state.track.startIdx];
    state.cam = { x: s.x - 40, y: s.y - 120, zoom: 0.8 };
  } else if (name === 'cover' || name === 'item') {
    state.mode = 'race'; state.racing = true;
    state.raceTime = name === 'cover' ? 41.3 : 52.6;
    const base = name === 'cover' ? 84 : 296; // just before an item-box row
    const lapBase = N; // lap 2
    placeAt(state.karts[1], base + 34, -44, lapBase + 34);
    placeAt(state.karts[2], base + 26, 40, lapBase + 26);
    placeAt(p, base + 12, -8, lapBase + 12, 430);
    placeAt(state.karts[3], base + 2, 52, lapBase + 2);
    placeAt(state.karts[4], base - 16, -52, lapBase - 16);
    placeAt(state.karts[5], base - 34, 30, lapBase - 34);
    placeAt(state.karts[6], base - 52, -30, lapBase - 52);
    placeAt(state.karts[7], base - 70, 48, lapBase - 70);
    p.bestLap = 19.4; p.item = name === 'cover' ? 'spark' : 'turbo';
    p.drifting = true; p.driftDir = 1; p.driftCharge = 1.7; p.driftTier = 2; p.steerVis = 0.8;
    p.angle += 0.38; // visible slip angle mid-drift
    state.karts[2].shieldT = 6;
    state.karts[1].item = 'slick';
    state.banner = name === 'cover' ? { text: 'LAP 2', t: 1.4 } : { text: 'SPARK AWAY!', t: 1.2 };
    if (name === 'item') {
      const t = state.karts[1];
      state.projectiles.push({ x: p.x + 130, y: p.y - 60, vx: 500, vy: -120, target: t, owner: 0, life: 5 });
      state.traps.push({ x: p.x - 150, y: p.y + 70, owner: 3, life: 20, arm: 0 });
      p.boostT = 0.8;
    }
    for (let i = 0; i < 26; i++) {
      state.particles.push({
        x: p.x - 30 - state.rng() * 90, y: p.y + (state.rng() - 0.5) * 60,
        vx: -120, vy: (state.rng() - 0.5) * 60, life: 0.5, maxLife: 0.5,
        size: 3 + state.rng() * 4.5, color: i % 3 ? '#ff9f1a' : '#54c8ff',
      });
    }
    rankKarts(state);
    state.cam = { x: p.x + 60, y: p.y - 30, zoom: 0.86 };
  } else if (name === 'finish') {
    state.mode = 'race'; state.racing = true; state.raceTime = 59.8;
    const order = [0, 1, 3, 2, 5, 4, 7, 6];
    order.forEach((ki, pos) => {
      const k = state.karts[ki];
      placeAt(k, state.track.startIdx + 26 - pos * 9, (pos % 2 ? 44 : -44), LAPS * N - pos * 9, 420);
      k.finished = true; k.finishTime = 59.8 + pos * 0.9 + (pos ? 0.2 : 0);
      k.bestLap = 18.9 + pos * 0.3;
    });
    p.bestLap = 18.9;
    state.standings = rankKarts(state);
    state.mode = 'finish';
    for (let i = 0; i < 110; i++) {
      state.particles.push({
        x: p.x + (state.rng() - 0.5) * 760, y: p.y - 300 + state.rng() * 320,
        vx: (state.rng() - 0.5) * 80, vy: 70 + state.rng() * 120,
        life: 2.6, maxLife: 2.6, size: 4 + state.rng() * 6,
        color: ['#ffe66d', '#ff6b9d', '#54c8ff', '#2ed573', '#ff9f1a'][(state.rng() * 5) | 0],
      });
    }
    state.cam = { x: p.x, y: p.y - 40, zoom: 0.82 };
  }
}
if (shot) stageShot(shot);

window.addEventListener('pointerdown', () => sound.ensure(), { once: false });
window.addEventListener('keydown', () => sound.ensure());

let last = performance.now(), acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (!state.frozen) {
    acc += dt;
    const step = 1 / 60;
    let guard = 0;
    while (acc >= step && guard++ < 6) { update(step); acc -= step; input.endFrame(); }
    if (guard >= 6) acc = 0;
  }
  draw(ctx, state);
}
requestAnimationFrame(frame);
void burst;
