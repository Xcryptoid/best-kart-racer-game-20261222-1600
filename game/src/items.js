// Item system: glowing boxes on the road, a short roulette, comeback-weighted
// grants (leaders get defence, tail-enders get speed), and the four weapons.
// A hit spins a kart exactly once; a shield eats one hit and pops.
import { burst } from './karts.js';

const TABLES = [
  // place 1..2, 3..5, 6..8 — weights per item
  { slick: 34, shield: 34, turbo: 22, spark: 10, triple: 0 },
  { turbo: 30, shield: 24, spark: 26, slick: 20, triple: 0 },
  { triple: 30, turbo: 28, spark: 28, shield: 14, slick: 0 },
];
export function rollItem(state, kart) {
  const table = TABLES[kart.place <= 2 ? 0 : kart.place <= 5 ? 1 : 2];
  let total = 0; for (const v of Object.values(table)) total += v;
  let r = state.rng() * total;
  for (const [name, w] of Object.entries(table)) { r -= w; if (r <= 0) return name; }
  return 'turbo';
}

export function useItem(state, k) {
  if (!k.item || k.roulette > 0 || k.spinT > 0) return;
  const item = k.item; k.item = null;
  const fx = Math.cos(k.angle), fy = Math.sin(k.angle);
  if (item === 'turbo' || item === 'triple') {
    k.boostT = Math.max(k.boostT, item === 'triple' ? 2.3 : 1.25);
    if (k.i === 0) state.events.push({ type: 'boost', tier: 2 });
    state.particles.push(...burst(k.x - fx * 26, k.y - fy * 26, '#ff9f1a', 18, state.rng));
  } else if (item === 'shield') {
    k.shieldT = 9;
    if (k.i === 0) state.events.push({ type: 'shield' });
  } else if (item === 'slick') {
    state.traps.push({ x: k.x - fx * 44, y: k.y - fy * 44, owner: k.i, life: 26, arm: 0.7 });
    if (k.i === 0) state.banner = { text: 'SLICK DROPPED', t: 1.1 };
  } else if (item === 'spark') {
    // Homing spark: locks the nearest kart ahead in the standings, chases it down.
    const ahead = state.karts.filter((o) => o !== k && !o.finished && o.progress > k.progress)
      .sort((a, b) => a.progress - b.progress)[0]
      || state.karts.filter((o) => o !== k).sort((a, b) => b.progress - a.progress)[0];
    state.projectiles.push({
      x: k.x + fx * 36, y: k.y + fy * 36, vx: fx * 560 + k.vx * 0.4, vy: fy * 560 + k.vy * 0.4,
      target: ahead, owner: k.i, life: 7,
    });
    if (k.i === 0) { state.events.push({ type: 'spark' }); state.banner = { text: 'SPARK AWAY!', t: 1.1 }; }
  }
}

export function hitKart(state, k, source) {
  if (k.finished || k.invulnT > 0 || k.spinT > 0) return false;
  if (k.shieldT > 0) {
    k.shieldT = 0; k.invulnT = 1.2;
    state.particles.push(...burst(k.x, k.y, '#54a0ff', 20, state.rng));
    if (k.i === 0) { state.banner = { text: 'SHIELD BLOCKED IT!', t: 1.4 }; state.events.push({ type: 'shieldBlock' }); }
    return true;
  }
  k.spinT = 1.15; k.spinDir = state.rng() < 0.5 ? -1 : 1; k.invulnT = 2.4;
  k.boostT = 0; k.drifting = false; k.driftCharge = 0; k.driftTier = 0;
  state.particles.push(...burst(k.x, k.y, '#f9ca24', 22, state.rng));
  if (k.i === 0) { state.banner = { text: source === 'slick' ? 'SLICK! YOU SPUN OUT' : 'SPARK HIT! YOU SPUN OUT', t: 1.6 }; state.events.push({ type: 'hit' }); }
  else if (source === 'spark') state.banner = { text: `${k.name} GOT SPARKED!`, t: 1.2 };
  return true;
}

export function updateItems(state, dt) {
  // Boxes: pickup starts the roulette; boxes respawn after 6 s.
  for (const box of state.track.boxRows) {
    if (box.taken > 0) { box.taken -= dt; continue; }
    for (const k of state.karts) {
      if (k.item || k.roulette > 0 || k.finished) continue;
      const dx = k.x - box.x, dy = k.y - box.y;
      if (dx * dx + dy * dy < 42 * 42) {
        box.taken = 6; k.roulette = 0.85; k.pendingItem = rollItem(state, k);
        state.particles.push(...burst(box.x, box.y, '#ffe66d', 12, state.rng));
        if (k.i === 0) state.events.push({ type: 'pickup' });
        break;
      }
    }
  }
  for (const k of state.karts) {
    if (k.roulette > 0) {
      k.roulette -= dt;
      if (k.roulette <= 0) { k.item = k.pendingItem; k.pendingItem = null; }
    }
  }
  // Slick traps.
  for (const trap of state.traps) {
    trap.life -= dt; if (trap.arm > 0) trap.arm -= dt;
    if (trap.arm > 0) continue;
    for (const k of state.karts) {
      if (k.i === trap.owner && trap.life > 24.5) continue; // grace for the dropper
      const dx = k.x - trap.x, dy = k.y - trap.y;
      if (dx * dx + dy * dy < 34 * 34 && hitKart(state, k, 'slick')) { trap.life = 0; break; }
    }
  }
  state.traps = state.traps.filter((t) => t.life > 0);
  // Homing sparks.
  for (const p of state.projectiles) {
    p.life -= dt;
    const t = p.target;
    if (t && p.life > 0) {
      const want = Math.atan2(t.y - p.y, t.x - p.x);
      const cur = Math.atan2(p.vy, p.vx);
      let diff = want - cur;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const na = cur + Math.max(-3.4 * dt, Math.min(3.4 * dt, diff));
      const sp = 640;
      p.vx = Math.cos(na) * sp; p.vy = Math.sin(na) * sp;
      const dx = t.x - p.x, dy = t.y - p.y;
      if (dx * dx + dy * dy < 40 * 40) { hitKart(state, t, 'spark'); p.life = 0; }
    }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (state.rng() < 0.85) state.particles.push({
      x: p.x, y: p.y, vx: (state.rng() - 0.5) * 60, vy: (state.rng() - 0.5) * 60,
      life: 0.32, maxLife: 0.32, size: 4 + state.rng() * 5, color: '#f9ca24',
    });
  }
  state.projectiles = state.projectiles.filter((p) => p.life > 0);
}
