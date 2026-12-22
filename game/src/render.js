// All drawing: sunset cove world (sand, sea, market stalls, palms), the road with
// red-white kerbs, the dirt shortcut, item boxes, karts with long shadows, particles,
// HUD (lap / place / timer / minimap / item slot) and title / pause / results overlays.
import { W, H, LAPS, TRACK_WIDTH, ITEMS, CONTROLS_LINE } from './config.js';
import { clamp } from './random.js';

export const BUTTONS = {
  start: { x: W / 2 - 170, y: 512, w: 340, h: 64, label: 'START RACE' },
  again: { x: W / 2 - 170, y: 586, w: 340, h: 58, label: 'RACE AGAIN' },
  resume: { x: W / 2 - 150, y: 400, w: 300, h: 56, label: 'RESUME' },
};
export function fmtTime(t) {
  if (!t && t !== 0) return '--:--.-';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function text(ctx, str, x, y, size, color, align = 'center', weight = 800) {
  ctx.font = `${weight} ${size}px "Trebuchet MS", Verdana, system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}
function shadowText(ctx, str, x, y, size, color, align = 'center') {
  text(ctx, str, x + 3, y + 4, size, 'rgba(20,8,40,0.55)', align);
  text(ctx, str, x, y, size, color, align);
}

export function draw(ctx, state) {
  const { cam } = state;
  // Sunset sky-wash behind everything (visible past the island edge).
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#2b1055'); sky.addColorStop(0.55, '#7597de'); sky.addColorStop(1, '#ff9a76');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2, H / 2); ctx.scale(cam.zoom, cam.zoom); ctx.translate(-cam.x, -cam.y);
  drawGround(ctx, state);
  drawShortcut(ctx, state);
  drawRoad(ctx, state);
  drawDeco(ctx, state, false);
  drawTraps(ctx, state);
  drawBoxes(ctx, state);
  drawParticles(ctx, state, true);
  const sorted = [...state.karts].sort((a, b) => a.y - b.y);
  for (const k of sorted) drawKart(ctx, state, k);
  drawProjectiles(ctx, state);
  drawParticles(ctx, state, false);
  drawDeco(ctx, state, true); // palm canopies overhang the road edge
  ctx.restore();
  // Warm sunset vignette.
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, 'rgba(255,140,60,0)'); vg.addColorStop(1, 'rgba(43,16,85,0.38)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  if (state.mode !== 'title') drawHud(ctx, state);
  if (state.mode === 'title') drawTitle(ctx, state);
  if (state.mode === 'countdown') drawCountdown(ctx, state);
  if (state.mode === 'paused') drawPause(ctx, state);
  if (state.mode === 'finish') drawFinish(ctx, state);
  if (state.banner && state.banner.t > 0 && state.mode === 'race') {
    ctx.globalAlpha = clamp(state.banner.t, 0, 1);
    shadowText(ctx, state.banner.text, W / 2, 118, 40, '#ffe66d');
    ctx.globalAlpha = 1;
  }
}

function drawGround(ctx, state) {
  const b = state.track.bounds;
  // Sea to the east and south of the island.
  const sea = ctx.createLinearGradient(b.maxX - 500, 0, b.maxX + 900, 0);
  sea.addColorStop(0, '#1b7f9e'); sea.addColorStop(1, '#0d3b66');
  ctx.fillStyle = sea;
  ctx.fillRect(b.minX - 1400, b.minY - 1400, (b.maxX - b.minX) + 2800, (b.maxY - b.minY) + 2800);
  ctx.strokeStyle = 'rgba(255,255,255,0.20)'; ctx.lineWidth = 5;
  for (let i = 0; i < 26; i++) {
    const y = b.minY - 200 + i * 110, x = b.maxX + 260 + Math.sin(i * 2.3 + state.time * 0.7) * 40;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 90, y - 18, x + 190, y); ctx.stroke();
  }
  // Island: sand rim, grass heart.
  ctx.fillStyle = '#f2c078';
  rr(ctx, b.minX - 430, b.minY - 430, (b.maxX - b.minX) + 860, (b.maxY - b.minY) + 860, 420); ctx.fill();
  const grass = ctx.createRadialGradient(0, -100, 200, 0, -100, 1750);
  grass.addColorStop(0, '#7ec850'); grass.addColorStop(0.7, '#4da33c'); grass.addColorStop(1, '#35702e');
  ctx.fillStyle = grass;
  rr(ctx, b.minX - 330, b.minY - 330, (b.maxX - b.minX) + 660, (b.maxY - b.minY) + 660, 360); ctx.fill();
  // Mown stripes + sunset light pools.
  ctx.save();
  rr(ctx, b.minX - 330, b.minY - 330, (b.maxX - b.minX) + 660, (b.maxY - b.minY) + 660, 360); ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let x = b.minX - 400; x < b.maxX + 400; x += 260) ctx.fillRect(x, b.minY - 500, 130, (b.maxY - b.minY) + 1000);
  ctx.fillStyle = 'rgba(255,170,80,0.10)';
  ctx.beginPath(); ctx.ellipse(500, -500, 900, 520, 0.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function roadPath(ctx, samples) {
  ctx.beginPath();
  samples.forEach((s, i) => { if (i % 2) return; if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y); });
  ctx.closePath();
}
function drawRoad(ctx, state) {
  const { samples, startIdx } = state.track;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  roadPath(ctx, samples); ctx.strokeStyle = 'rgba(60,35,10,0.35)'; ctx.lineWidth = TRACK_WIDTH + 46; ctx.stroke();
  // Red / white kerbs.
  roadPath(ctx, samples); ctx.strokeStyle = '#f5f6fa'; ctx.lineWidth = TRACK_WIDTH + 30; ctx.stroke();
  roadPath(ctx, samples); ctx.strokeStyle = '#e84118'; ctx.lineWidth = TRACK_WIDTH + 30;
  ctx.setLineDash([54, 54]); ctx.stroke();
  ctx.setLineDash([]); ctx.lineDashOffset = 0;
  // Asphalt with a lighter racing surface.
  roadPath(ctx, samples); ctx.strokeStyle = '#3a3f58'; ctx.lineWidth = TRACK_WIDTH; ctx.stroke();
  roadPath(ctx, samples); ctx.strokeStyle = '#474d6b'; ctx.lineWidth = TRACK_WIDTH - 34; ctx.stroke();
  roadPath(ctx, samples); ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 5;
  ctx.setLineDash([34, 44]); ctx.stroke(); ctx.setLineDash([]);
  // Start / finish checker + gantry posts.
  const s = samples[startIdx];
  ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(Math.atan2(s.ty, s.tx));
  const cell = TRACK_WIDTH / 8;
  for (let r = 0; r < 2; r++) for (let c = 0; c < 8; c++) {
    ctx.fillStyle = (r + c) % 2 ? '#14141f' : '#ffffff';
    ctx.fillRect(-cell / 1.4 + r * cell / 1.4, -TRACK_WIDTH / 2 + c * cell, cell / 1.4, cell);
  }
  ctx.fillStyle = '#ff4757';
  ctx.fillRect(-8, -TRACK_WIDTH / 2 - 58, 16, 58); ctx.fillRect(-8, TRACK_WIDTH / 2, 16, 58);
  ctx.fillStyle = '#2f3542'; ctx.fillRect(-10, -TRACK_WIDTH / 2 - 66, 20, 14); ctx.fillRect(-10, TRACK_WIDTH / 2 + 52, 20, 14);
  ctx.restore();
  // Direction chevrons on the two fastest bends.
  for (const idx of [300, 560, 950]) {
    const p = samples[idx];
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.atan2(p.ty, p.tx));
    ctx.strokeStyle = 'rgba(255,230,109,0.85)'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    for (const off of [-26, 14]) {
      ctx.beginPath(); ctx.moveTo(off - 14, -30); ctx.lineTo(off + 16, 0); ctx.lineTo(off - 14, 30); ctx.stroke();
    }
    ctx.restore();
  }
}
function drawShortcut(ctx, state) {
  const line = state.track.shortcut;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const path = () => { ctx.beginPath(); line.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); };
  path(); ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 138; ctx.stroke();
  path(); ctx.strokeStyle = '#b07a3f'; ctx.lineWidth = 118; ctx.stroke();
  path(); ctx.strokeStyle = 'rgba(90,55,20,0.55)'; ctx.lineWidth = 5; ctx.setLineDash([16, 26]); ctx.stroke(); ctx.setLineDash([]);
  // Wooden sign at the entrance so the shortcut is discoverable, not hidden.
  const a = line[1], b = line[5];
  ctx.save(); ctx.translate(a.x + 66, a.y - 40); ctx.rotate(-0.12);
  ctx.fillStyle = '#6d4420'; ctx.fillRect(-5, 0, 10, 44);
  ctx.fillStyle = '#a9743a'; rr(ctx, -72, -42, 144, 44, 8); ctx.fill();
  ctx.strokeStyle = '#6d4420'; ctx.lineWidth = 3; rr(ctx, -72, -42, 144, 44, 8); ctx.stroke();
  text(ctx, 'SHORTCUT →', 0, -20, 21, '#fff3d6');
  ctx.restore();
  void b;
}

function drawDeco(ctx, state, canopyOnly) {
  for (const d of state.track.deco) {
    if (canopyOnly !== (d.kind === 'palm')) continue;
    ctx.save(); ctx.translate(d.x, d.y); ctx.scale(d.s, d.s); ctx.rotate(d.rot);
    ctx.fillStyle = 'rgba(40,20,60,0.28)';
    ctx.beginPath(); ctx.ellipse(16, 12, 30, 13, 0.4, 0, Math.PI * 2); ctx.fill();
    if (d.kind === 'palm') {
      ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(8, -18, 20, -30); ctx.stroke();
      ctx.translate(20, -30);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + d.hue;
        ctx.strokeStyle = i % 2 ? '#2f9e44' : '#40c057'; ctx.lineWidth = 7;
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(Math.cos(a) * 30, Math.sin(a) * 30 - 8, Math.cos(a) * 52, Math.sin(a) * 52 + 10);
        ctx.stroke();
      }
      ctx.fillStyle = '#e8b06a'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill();
    } else if (d.kind === 'stall') {
      const cols = ['#ff6b6b', '#ffa502', '#2ed573', '#54a0ff'];
      ctx.fillStyle = '#7a4a21'; ctx.fillRect(-34, -6, 68, 34);
      for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? '#ffffff' : cols[(d.hue * 4) | 0]; ctx.fillRect(-42 + i * 14, -34, 14, 30); }
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(-42, -8, 84, 5);
      for (let i = 0; i < 5; i++) { ctx.fillStyle = cols[(i + ((d.hue * 4) | 0)) % 4]; ctx.beginPath(); ctx.arc(-24 + i * 12, 12, 6, 0, Math.PI * 2); ctx.fill(); }
    } else if (d.kind === 'umbrella') {
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 ? '#ffffff' : ['#ff4757', '#ffa502', '#00d2d3'][(d.hue * 3) | 0];
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.arc(0, 0, 38, (i / 8) * Math.PI * 2, ((i + 1) / 8) * Math.PI * 2); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#57606f'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
    } else if (d.kind === 'rock') {
      ctx.fillStyle = '#8d99ae';
      ctx.beginPath(); ctx.moveTo(-30, 16); ctx.lineTo(-16, -20); ctx.lineTo(12, -28); ctx.lineTo(32, 4); ctx.lineTo(20, 18); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.moveTo(-16, -20); ctx.lineTo(12, -28); ctx.lineTo(6, -4); ctx.lineTo(-12, -2); ctx.closePath(); ctx.fill();
    } else if (d.kind === 'lantern') {
      ctx.fillStyle = '#3d2b1f'; ctx.fillRect(-3, -6, 6, 40);
      const glow = ctx.createRadialGradient(0, -18, 2, 0, -18, 42);
      glow.addColorStop(0, 'rgba(255,205,90,0.95)'); glow.addColorStop(1, 'rgba(255,150,50,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, -18, 42, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd60a'; rr(ctx, -11, -30, 22, 26, 7); ctx.fill();
      ctx.strokeStyle = '#b8860b'; ctx.lineWidth = 2; rr(ctx, -11, -30, 22, 26, 7); ctx.stroke();
    } else { // crate
      ctx.fillStyle = '#b07a3f'; ctx.fillRect(-22, -22, 44, 44);
      ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = 4; ctx.strokeRect(-22, -22, 44, 44);
      ctx.beginPath(); ctx.moveTo(-22, -22); ctx.lineTo(22, 22); ctx.moveTo(22, -22); ctx.lineTo(-22, 22); ctx.stroke();
    }
    ctx.restore();
  }
}

function drawBoxes(ctx, state) {
  for (const box of state.track.boxRows) {
    if (box.taken > 0) continue;
    const bob = Math.sin(state.time * 3.2 + box.x * 0.02) * 4;
    ctx.save(); ctx.translate(box.x, box.y + bob);
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 46);
    glow.addColorStop(0, 'rgba(255,230,109,0.75)'); glow.addColorStop(1, 'rgba(255,159,26,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, 46, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(Math.sin(state.time * 2.4 + box.y * 0.01) * 0.35);
    const g = ctx.createLinearGradient(-20, -20, 20, 20);
    g.addColorStop(0, '#ffe66d'); g.addColorStop(0.55, '#ff9f1a'); g.addColorStop(1, '#ff6b81');
    ctx.fillStyle = g; rr(ctx, -21, -21, 42, 42, 10); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; rr(ctx, -21, -21, 42, 42, 10); ctx.stroke();
    text(ctx, '?', 0, 2, 32, '#ffffff');
    ctx.restore();
  }
}
function drawTraps(ctx, state) {
  for (const t of state.traps) {
    ctx.save(); ctx.translate(t.x, t.y);
    ctx.fillStyle = 'rgba(18,18,28,0.88)';
    ctx.beginPath(); ctx.ellipse(0, 0, 30, 21, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(120,200,255,0.5)';
    ctx.beginPath(); ctx.ellipse(-9, -7, 13, 6, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}
function drawProjectiles(ctx, state) {
  for (const p of state.projectiles) {
    const glow = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 40);
    glow.addColorStop(0, 'rgba(255,240,160,0.95)'); glow.addColorStop(1, 'rgba(255,159,26,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(p.x, p.y, 40, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(state.time * 14);
    ctx.fillStyle = '#f9ca24';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 ? 7 : 17, a = (i / 8) * Math.PI * 2;
      i ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}
function drawParticles(ctx, state, smokeOnly) {
  for (const p of state.particles) {
    if (!!p.smoke !== smokeOnly) continue;
    const a = clamp(p.life / p.maxLife, 0, 1);
    ctx.globalAlpha = p.smoke ? a * 0.4 : a;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (p.smoke ? 1.7 - a * 0.7 : a), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawKart(ctx, state, k) {
  ctx.save(); ctx.translate(k.x, k.y);
  // Long sunset shadow.
  ctx.fillStyle = 'rgba(35,15,55,0.35)';
  ctx.beginPath(); ctx.ellipse(17, 15, 34, 17, k.angle, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(k.angle);
  // Wheels (front pair steers).
  ctx.fillStyle = '#1c1c26';
  const wheel = (x, y, steer) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(steer);
    rr(ctx, -10, -6, 20, 12, 5); ctx.fill();
    ctx.fillStyle = '#dfe4ea'; ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1c1c26'; ctx.restore();
  };
  wheel(19, -21, k.steerVis * 0.45); wheel(19, 21, k.steerVis * 0.45);
  wheel(-19, -22, 0); wheel(-19, 22, 0);
  // Body: tapered nose, side pods, cockpit, spoiler.
  const body = ctx.createLinearGradient(-30, 0, 34, 0);
  body.addColorStop(0, k.dark); body.addColorStop(0.55, k.color); body.addColorStop(1, k.color);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(36, 0); ctx.quadraticCurveTo(30, -17, 8, -19); ctx.lineTo(-24, -19);
  ctx.quadraticCurveTo(-34, -19, -34, -8); ctx.lineTo(-34, 8);
  ctx.quadraticCurveTo(-34, 19, -24, 19); ctx.lineTo(8, 19);
  ctx.quadraticCurveTo(30, 17, 36, 0); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(20,10,40,0.45)'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath(); ctx.moveTo(34, 0); ctx.quadraticCurveTo(20, -7, 2, -7); ctx.lineTo(2, 7); ctx.quadraticCurveTo(20, 7, 34, 0); ctx.fill();
  ctx.fillStyle = k.dark; rr(ctx, -40, -24, 11, 48, 4); ctx.fill(); // spoiler
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(-40, -24, 11, 7); ctx.fillRect(-40, 17, 11, 7);
  ctx.fillStyle = '#23232f'; rr(ctx, -16, -13, 26, 26, 9); ctx.fill(); // cockpit
  // Driver: suit shoulders + helmet with visor stripe.
  ctx.fillStyle = k.dark; ctx.beginPath(); ctx.ellipse(-6, 0, 11, 13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = k.helmet; ctx.beginPath(); ctx.arc(-2, 0, 11.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(20,10,40,0.4)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#1e272e'; rr(ctx, 2, -8, 8, 16, 4); ctx.fill();
  ctx.fillStyle = k.color; ctx.fillRect(-13, -3, 10, 6);
  text(ctx, String(k.i + 1), 17, 0, 15, '#23232f');
  ctx.restore();
  // Shield bubble + held-item pip + name tag.
  if (k.shieldT > 0) {
    ctx.strokeStyle = 'rgba(84,160,255,0.9)'; ctx.lineWidth = 4;
    ctx.fillStyle = 'rgba(84,160,255,0.16)';
    ctx.beginPath(); ctx.arc(k.x, k.y, 44 + Math.sin(state.time * 6) * 2.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  if (k.i !== 0 || state.mode === 'countdown' || state.mode === 'title') {
    ctx.font = '800 17px "Trebuchet MS", Verdana, sans-serif';
    const w = ctx.measureText(k.name).width + 18;
    ctx.fillStyle = k.i === 0 ? 'rgba(255,71,87,0.92)' : 'rgba(24,16,48,0.72)';
    rr(ctx, k.x - w / 2, k.y - 66, w, 24, 12); ctx.fill();
    text(ctx, k.name, k.x, k.y - 53, 16, '#ffffff');
  }
  if (k.item && k.i !== 0) {
    ctx.fillStyle = ITEMS[k.item].color;
    ctx.beginPath(); ctx.arc(k.x + 30, k.y - 34, 11, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke();
    text(ctx, ITEMS[k.item].icon, k.x + 30, k.y - 33, 13, '#ffffff');
  }
  if (k.i === 0 && state.mode === 'race') {
    const bob = Math.sin(state.time * 5) * 4;
    ctx.fillStyle = '#ffe66d';
    ctx.beginPath(); ctx.moveTo(k.x - 11, k.y - 88 + bob); ctx.lineTo(k.x + 11, k.y - 88 + bob); ctx.lineTo(k.x, k.y - 72 + bob); ctx.closePath(); ctx.fill();
  }
}

function panel(ctx, x, y, w, h, alpha = 0.72) {
  ctx.fillStyle = `rgba(22,14,46,${alpha})`; rr(ctx, x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 2; rr(ctx, x, y, w, h, 16); ctx.stroke();
}
function drawHud(ctx, state) {
  const p = state.karts[0];
  // Lap + place, big and glanceable.
  panel(ctx, 18, 16, 218, 96);
  text(ctx, 'LAP', 44, 42, 21, '#ffd6a5', 'left');
  shadowText(ctx, `${Math.min(p.lap, LAPS)} / ${LAPS}`, 44, 82, 46, '#ffffff', 'left');
  panel(ctx, W - 236, 16, 218, 96);
  text(ctx, 'PLACE', W - 44, 42, 21, '#ffd6a5', 'right');
  shadowText(ctx, `${ORD[p.place - 1]}`, W - 118, 82, 46, p.place === 1 ? '#ffe66d' : '#ffffff', 'right');
  text(ctx, '/ 8', W - 44, 86, 26, '#cfd8ff', 'right');
  // Timer block top-centre.
  panel(ctx, W / 2 - 150, 16, 300, 72);
  text(ctx, fmtTime(state.raceTime), W / 2, 44, 34, '#ffffff');
  text(ctx, `BEST LAP  ${p.bestLap ? fmtTime(p.bestLap) : '--:--.-'}`, W / 2, 72, 17, '#ffd6a5');
  // Item slot bottom-left.
  panel(ctx, 18, H - 128, 196, 110);
  text(ctx, 'ITEM  [E]', 116, H - 108, 16, '#ffd6a5');
  if (p.roulette > 0) {
    const keys = Object.keys(ITEMS);
    const it = ITEMS[keys[Math.floor(state.time * 14) % keys.length]];
    text(ctx, it.icon, 116, H - 66, 44, it.color);
    text(ctx, '···', 116, H - 34, 20, '#ffffff');
  } else if (p.item) {
    const it = ITEMS[p.item];
    const pulse = 1 + Math.sin(state.time * 6) * 0.07;
    ctx.save(); ctx.translate(116, H - 68); ctx.scale(pulse, pulse);
    ctx.fillStyle = it.color; rr(ctx, -34, -26, 68, 52, 13); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; rr(ctx, -34, -26, 68, 52, 13); ctx.stroke();
    text(ctx, it.icon, 0, 2, 34, '#ffffff');
    ctx.restore();
    text(ctx, it.label, 116, H - 32, 18, '#ffffff');
  } else {
    text(ctx, '—', 116, H - 66, 36, 'rgba(255,255,255,0.4)');
    text(ctx, 'grab a ? box', 116, H - 32, 16, 'rgba(255,255,255,0.65)');
  }
  // Speed + drift charge bottom-centre.
  const kmh = Math.round(Math.abs(p.speed) * 0.32);
  panel(ctx, W / 2 - 170, H - 92, 340, 74);
  text(ctx, `${kmh}`, W / 2 - 96, H - 55, 42, '#ffffff', 'right');
  text(ctx, 'km/h', W / 2 - 84, H - 44, 17, '#ffd6a5', 'left');
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; rr(ctx, W / 2 - 8, H - 68, 158, 16, 8); ctx.fill();
  const charge = p.drifting ? clamp(p.driftCharge / 1.5, 0, 1) : p.boostT > 0 ? 1 : 0;
  ctx.fillStyle = p.boostT > 0 ? '#ff9f1a' : p.driftTier === 2 ? '#ff9f1a' : p.driftTier === 1 ? '#54c8ff' : '#ffe66d';
  if (charge > 0) { rr(ctx, W / 2 - 8, H - 68, 158 * charge, 16, 8); ctx.fill(); }
  text(ctx, p.boostT > 0 ? 'BOOST!' : p.drifting ? (p.driftTier ? 'RELEASE FOR BOOST!' : 'DRIFTING…') : 'DRIFT [SHIFT]', W / 2 + 71, H - 34, 15, '#ffffff');
  if (state.wrongWay) {
    const blink = Math.floor(state.time * 3) % 2 === 0;
    panel(ctx, W / 2 - 190, 150, 380, 62, 0.85);
    shadowText(ctx, blink ? '⚠ WRONG WAY!' : 'TURN AROUND!', W / 2, 182, 36, '#ff6b6b');
  }
  drawMinimap(ctx, state);
  if (state.muted) text(ctx, 'MUTED [M]', W - 44, 132, 16, '#ffd6a5', 'right');
}
function drawMinimap(ctx, state) {
  const { samples, bounds, shortcut } = state.track;
  const mw = 218, mh = 196, mx = W - mw - 18, my = H - mh - 18;
  panel(ctx, mx, my, mw, mh, 0.62);
  const sx = (mw - 36) / (bounds.maxX - bounds.minX), sy = (mh - 36) / (bounds.maxY - bounds.minY);
  const s = Math.min(sx, sy);
  const ox = mx + mw / 2 - ((bounds.minX + bounds.maxX) / 2) * s;
  const oy = my + mh / 2 - ((bounds.minY + bounds.maxY) / 2) * s;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  shortcut.forEach((p, i) => i ? ctx.lineTo(ox + p.x * s, oy + p.y * s) : ctx.moveTo(ox + p.x * s, oy + p.y * s));
  ctx.strokeStyle = '#b07a3f'; ctx.lineWidth = 5; ctx.stroke();
  ctx.beginPath();
  samples.forEach((p, i) => { if (i % 4) return; i ? ctx.lineTo(ox + p.x * s, oy + p.y * s) : ctx.moveTo(ox + p.x * s, oy + p.y * s); });
  ctx.closePath(); ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 7; ctx.stroke();
  ctx.strokeStyle = '#3a3f58'; ctx.lineWidth = 4; ctx.stroke();
  for (const k of [...state.karts].reverse()) {
    ctx.fillStyle = k.color;
    ctx.beginPath(); ctx.arc(ox + k.x * s, oy + k.y * s, k.i === 0 ? 7 : 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
  }
}
function drawButton(ctx, b, hot) {
  const g = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
  g.addColorStop(0, hot ? '#ff8fa3' : '#ff4757'); g.addColorStop(1, '#c9184a');
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; rr(ctx, b.x, b.y + 6, b.w, b.h, 18); ctx.fill();
  ctx.fillStyle = g; rr(ctx, b.x, b.y, b.w, b.h, 18); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; rr(ctx, b.x, b.y, b.w, b.h, 18); ctx.stroke();
  shadowText(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, 30, '#ffffff');
}
function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(24,10,52,0.42)'; ctx.fillRect(0, 0, W, H);
  shadowText(ctx, 'SUNSET COVE', W / 2, 108, 84, '#ffe66d');
  shadowText(ctx, 'KART CLASH', W / 2, 186, 84, '#ffffff');
  text(ctx, '3 laps · 8 karts · drift boosts · comeback items · one sneaky shortcut', W / 2, 246, 23, '#ffe9d6');
  panel(ctx, W / 2 - 430, 282, 860, 196, 0.78);
  text(ctx, 'HOW TO RACE', W / 2, 312, 22, '#ffd6a5');
  const lines = [
    'Drive: Arrow keys / WASD      Drift: hold SHIFT + steer, release for boost',
    'Item: E  (turbo · shield · slick trap · homing spark — trailing racers roll better)',
    'Cut the lighthouse hairpin on the dirt SHORTCUT. Grass and sand slow you down.',
    'Pause: P      Mute: M      Mouse: click buttons, hold to steer toward pointer',
  ];
  lines.forEach((l, i) => text(ctx, l, W / 2, 350 + i * 34, 20, '#ffffff'));
  drawButton(ctx, BUTTONS.start, state.mouseIn?.(BUTTONS.start));
  text(ctx, 'Press ENTER or click START RACE', W / 2, 606, 18, '#ffe9d6');
}
function drawCountdown(ctx, state) {
  const n = Math.ceil(state.countT);
  const frac = state.countT - Math.floor(state.countT);
  const scale = 1 + (1 - frac) * 0.25;
  ctx.save(); ctx.translate(W / 2, 250); ctx.scale(scale, scale);
  shadowText(ctx, state.countT > 0.05 ? String(Math.max(1, n)) : 'GO!', 0, 0, 130, state.countT > 0.05 ? '#ffe66d' : '#2ed573');
  ctx.restore();
  text(ctx, 'SUNSET COVE — 3 LAPS', W / 2, 140, 30, '#ffffff');
  text(ctx, CONTROLS_LINE, W / 2, H - 156, 19, '#ffe9d6');
}
function drawPause(ctx, state) {
  ctx.fillStyle = 'rgba(20,10,46,0.62)'; ctx.fillRect(0, 0, W, H);
  shadowText(ctx, 'PAUSED', W / 2, 300, 64, '#ffffff');
  drawButton(ctx, BUTTONS.resume, state.mouseIn?.(BUTTONS.resume));
  text(ctx, 'P or ESC to resume · R to restart', W / 2, 500, 19, '#ffe9d6');
}
function drawFinish(ctx, state) {
  const p = state.karts[0];
  ctx.fillStyle = 'rgba(24,10,52,0.45)'; ctx.fillRect(0, 0, W, H);
  shadowText(ctx, p.place === 1 ? '🏆 YOU WIN!' : `FINISH — ${ORD[p.place - 1]} PLACE`, W / 2, 84, 62, p.place === 1 ? '#ffe66d' : '#ffffff');
  text(ctx, `Your time ${fmtTime(p.finishTime)}   ·   Best lap ${p.bestLap ? fmtTime(p.bestLap) : '--:--.-'}`, W / 2, 138, 24, '#ffe9d6');
  panel(ctx, W / 2 - 300, 166, 600, 8 * 46 + 26, 0.82);
  state.standings.forEach((k, i) => {
    const y = 200 + i * 46;
    if (k.i === 0) { ctx.fillStyle = 'rgba(255,230,109,0.18)'; rr(ctx, W / 2 - 284, y - 20, 568, 40, 10); ctx.fill(); }
    text(ctx, ORD[i], W / 2 - 248, y, 24, i === 0 ? '#ffe66d' : '#cfd8ff', 'left');
    ctx.fillStyle = k.color; ctx.beginPath(); ctx.arc(W / 2 - 168, y, 13, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke();
    text(ctx, k.name, W / 2 - 140, y, 24, '#ffffff', 'left');
    text(ctx, k.finished ? fmtTime(k.finishTime) : 'racing…', W / 2 + 248, y, 22, '#ffd6a5', 'right');
  });
  drawButton(ctx, BUTTONS.again, state.mouseIn?.(BUTTONS.again));
}
