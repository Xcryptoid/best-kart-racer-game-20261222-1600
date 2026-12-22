// Kart physics and AI drivers. Velocity is split into forward/lateral parts each
// step: grip kills lateral slide, drifting loosens it and charges a boost.
// AI steers at a look-ahead point on the racing line, drifts the hairpins,
// uses items, and gets only mild rubber-banding so races stay honest.
import { RACERS, TRACK_WIDTH } from './config.js';
import { N, nearestSample, onRoad, onShortcut } from './track.js';
import { clamp, angleWrap } from './random.js';

export function makeKarts(track, rng) {
  const s = track.samples[track.startIdx];
  const angle = Math.atan2(s.ty, s.tx);
  return RACERS.map((r, i) => {
    const row = (i / 2) | 0, col = i % 2;
    const back = 46 + row * 74, side = (col === 0 ? -1 : 1) * TRACK_WIDTH * 0.24;
    const x = s.x - s.tx * back + s.nx * side;
    const y = s.y - s.ty * back + s.ny * side;
    return {
      i, ...r, x, y, angle, vx: 0, vy: 0, speed: 0,
      idx: track.startIdx, prevIdx: track.startIdx, progress: -back * 0.55,
      lap: 1, finished: false, finishTime: 0, place: i + 1,
      item: null, roulette: 0, shieldT: 0, boostT: 0, spinT: 0, invulnT: 0,
      drifting: false, driftDir: 0, driftCharge: 0, driftTier: 0,
      skill: i === 0 ? 1 : 0.90 + rng() * 0.085,
      lineOffset: (rng() - 0.5) * 90, wander: rng() * Math.PI * 2,
      aiItemT: 2 + rng() * 5, lapStart: 0, lastLap: 0, bestLap: 0, offroad: false, dirt: false,
      steerVis: 0, wheelSpin: 0,
    };
  });
}

export function updateProgress(track, k) {
  const near = nearestSample(track, k.x, k.y, k.idx);
  let delta = near.idx - k.prevIdx;
  if (delta > N / 2) delta -= N;
  if (delta < -N / 2) delta += N;
  if (Math.abs(delta) < 220) k.progress += delta; // shortcut jump is ~95; bigger = not real driving
  k.prevIdx = near.idx; k.idx = near.idx;
  k.nearDist = near.dist;
  k.dirt = onShortcut(track, k.x, k.y, near.dist);
  k.offroad = !onRoad(track, k.x, k.y, near.dist);
}

export function aiControl(state, k, dt) {
  const { track, time } = state;
  const look = 30 + Math.abs(k.speed) * 0.055;
  const ti = ((k.idx + Math.round(look)) % N + N) % N;
  const t = track.samples[ti];
  // Racing line: drift toward the inside of the coming bend, plus personal wander.
  const ahead = track.samples[((k.idx + 70) % N + N) % N];
  const cross = t.tx * ahead.ty - t.ty * ahead.tx;
  let offset = k.lineOffset * 0.55 + Math.sin(time * 0.35 + k.wander) * 26;
  offset += clamp(cross * 900, -52, 52);
  // Nudge around a kart directly ahead instead of rear-ending it forever.
  for (const o of state.karts) {
    if (o === k) continue;
    const dx = o.x - k.x, dy = o.y - k.y;
    const fwd = dx * Math.cos(k.angle) + dy * Math.sin(k.angle);
    const side = -dx * Math.sin(k.angle) + dy * Math.cos(k.angle);
    if (fwd > 0 && fwd < 95 && Math.abs(side) < 44) offset += side > 0 ? -58 : 58;
  }
  offset = clamp(offset, -TRACK_WIDTH * 0.36, TRACK_WIDTH * 0.36);
  const tx = t.x + t.nx * offset, ty = t.y + t.ny * offset;
  const diff = angleWrap(Math.atan2(ty - k.y, tx - k.x) - k.angle);
  const curveAhead = Math.max(t.curve, ahead.curve);
  const wantDrift = curveAhead > 0.55 && Math.abs(k.speed) > 300 && Math.abs(diff) > 0.22;
  return {
    throttle: Math.abs(diff) > 1.05 && k.speed > 260 ? -0.4 : 1,
    steer: clamp(diff * 2.4, -1, 1),
    drift: wantDrift,
    item: false,
  };
}

export function stepKart(state, k, ctl, dt) {
  const player = state.karts[0];
  // Mild rubber-banding: at most +/-5.5% top speed, only for AI, fades near the finish.
  let band = 1;
  if (k.i !== 0 && !k.finished) {
    const gap = (player.progress - k.progress) / N; // laps behind player
    band = 1 + clamp(gap * 0.16, -0.045, 0.055);
  }
  const surfaceMax = k.offroad ? 205 : k.dirt ? 330 : 452;
  let maxSpeed = surfaceMax * k.skill * band;
  if (k.boostT > 0) maxSpeed = Math.max(maxSpeed, 640);
  const fx = Math.cos(k.angle), fy = Math.sin(k.angle);
  let fSpeed = k.vx * fx + k.vy * fy;
  let lSpeed = -k.vx * fy + k.vy * fx;

  if (k.spinT > 0) {
    k.spinT -= dt;
    k.angle += dt * 11 * (k.spinDir || 1);
    fSpeed *= Math.pow(0.12, dt); lSpeed *= Math.pow(0.12, dt);
    k.drifting = false; k.driftCharge = 0; k.driftTier = 0;
  } else {
    // Steering bites harder at speed; drifting turns sharper and holds a slip angle.
    const speedFrac = clamp(Math.abs(fSpeed) / 300, 0, 1);
    const wantDrift = ctl.drift && Math.abs(ctl.steer) > 0.25 && fSpeed > 235;
    if (wantDrift && !k.drifting) { k.drifting = true; k.driftDir = Math.sign(ctl.steer); k.driftCharge = 0; }
    if (k.drifting && (!ctl.drift || fSpeed < 150)) {
      // Release: charged drift pays out as boost (tier 1 small, tier 2 big).
      if (k.driftTier >= 1 && state.racing) {
        k.boostT = Math.max(k.boostT, k.driftTier === 2 ? 1.15 : 0.55);
        if (k.i === 0) state.events.push({ type: 'boost', tier: k.driftTier });
        state.particles.push(...burst(k.x, k.y, '#ffb703', 16, state.rng));
      }
      k.drifting = false; k.driftCharge = 0; k.driftTier = 0;
    }
    if (k.drifting) {
      k.driftCharge += dt * (k.offroad ? 0.4 : 1);
      const tier = k.driftCharge > 1.5 ? 2 : k.driftCharge > 0.65 ? 1 : 0;
      if (tier > k.driftTier) {
        k.driftTier = tier;
        if (k.i === 0) state.events.push({ type: 'driftTier', tier });
      }
      k.angle += k.driftDir * 2.05 * dt * (0.55 + speedFrac * 0.6);
      if (state.rng() < 0.75) {
        state.particles.push({
          x: k.x - fx * 22, y: k.y - fy * 22, vx: -k.vx * 0.15 + (state.rng() - 0.5) * 60,
          vy: -k.vy * 0.15 + (state.rng() - 0.5) * 60, life: 0.55, maxLife: 0.55,
          size: 5 + state.rng() * 7, color: k.driftTier === 2 ? '#ff9f1a' : k.driftTier === 1 ? '#54c8ff' : '#e8e8f0',
          smoke: k.driftTier === 0,
        });
      }
    } else {
      k.angle += ctl.steer * 2.35 * dt * (0.25 + speedFrac * 0.85) * (fSpeed < 0 ? -1 : 1);
    }
    k.steerVis = ctl.steer;
    // Engine / brake / reverse.
    if (ctl.throttle > 0) fSpeed += (k.boostT > 0 ? 620 : 395) * dt;
    else if (ctl.throttle < 0) fSpeed -= (fSpeed > 12 ? 560 : 240) * dt;
    fSpeed -= fSpeed * (k.offroad ? 0.85 : 0.22) * dt; // rolling drag
    if (fSpeed > maxSpeed) fSpeed = Math.max(maxSpeed, fSpeed - 520 * dt);
    fSpeed = clamp(fSpeed, -150, 700);
    // Grip: lateral velocity bleeds off fast on tarmac, slowly while drifting.
    const grip = k.drifting ? 2.1 : k.offroad ? 4.5 : 8.5;
    lSpeed *= Math.exp(-grip * dt);
    if (k.drifting) lSpeed += -k.driftDir * 130 * dt; // hold the slide
  }
  if (k.boostT > 0) {
    k.boostT -= dt;
    if (state.rng() < 0.9) state.particles.push({
      x: k.x - fx * 30, y: k.y - fy * 30, vx: -fx * 190 + (state.rng() - 0.5) * 70,
      vy: -fy * 190 + (state.rng() - 0.5) * 70, life: 0.34, maxLife: 0.34,
      size: 9 + state.rng() * 9, color: state.rng() < 0.5 ? '#ff9f1a' : '#ffd60a', flame: true,
    });
  }
  if (k.shieldT > 0) k.shieldT -= dt;
  if (k.invulnT > 0) k.invulnT -= dt;
  const nfx = Math.cos(k.angle), nfy = Math.sin(k.angle);
  k.vx = nfx * fSpeed - nfy * lSpeed;
  k.vy = nfy * fSpeed + nfx * lSpeed;
  k.x += k.vx * dt; k.y += k.vy * dt;
  k.speed = fSpeed;
  k.wheelSpin += fSpeed * dt * 0.09;
}

export function burst(x, y, color, count, rng) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2, sp = 60 + rng() * 220;
    out.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.5, maxLife: 0.5, size: 3 + rng() * 5, color });
  }
  return out;
}

// Soft kart-vs-kart contact: separate overlaps, share a little momentum, no spin-outs from rubbing.
export function collideKarts(state) {
  const ks = state.karts;
  for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) {
    const a = ks[i], b = ks[j];
    const dx = b.x - a.x, dy = b.y - a.y;
    const d2 = dx * dx + dy * dy;
    if (d2 > 46 * 46 || d2 === 0) continue;
    const d = Math.sqrt(d2), push = (46 - d) / 2, ux = dx / d, uy = dy / d;
    a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push;
    const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
    if (rel < 0) {
      a.vx += ux * rel * 0.35; a.vy += uy * rel * 0.35;
      b.vx -= ux * rel * 0.35; b.vy -= uy * rel * 0.35;
    }
  }
}

export function rankKarts(state) {
  const order = [...state.karts].sort((a, b) =>
    (b.finished - a.finished) || (a.finished ? a.finishTime - b.finishTime : b.progress - a.progress));
  order.forEach((k, i) => { k.place = i + 1; });
  return order;
}
