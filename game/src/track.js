// Track geometry: a closed Catmull-Rom spline for Sunset Cove, sampled once.
// Provides nearest-sample lookup (progress + off-track test), the dirt shortcut
// that cuts the lighthouse hairpin, item-box rows and seeded scenery placement.
import { TRACK_WIDTH } from './config.js';
import { makeRng, clamp } from './random.js';

// Control points, clockwise from the start straight (bottom). World units = px at zoom 1.
const CTRL = [
  [-620, 780], [120, 840], [760, 760], [1180, 420], [1120, -60],
  [760, -260], [820, -720], [380, -980], [-140, -860], [-420, -1080],
  [-980, -880], [-1180, -380], [-900, 60], [-1180, 520], [-1020, 820],
];
export const N = 1080; // samples around the loop

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack(seed) {
  const pts = [];
  const per = Math.floor(N / CTRL.length);
  for (let i = 0; i < CTRL.length; i++) {
    const p0 = CTRL[(i - 1 + CTRL.length) % CTRL.length], p1 = CTRL[i];
    const p2 = CTRL[(i + 1) % CTRL.length], p3 = CTRL[(i + 2) % CTRL.length];
    for (let j = 0; j < per; j++) pts.push(catmull(p0, p1, p2, p3, j / per));
  }
  while (pts.length < N) pts.push(pts[pts.length - 1].slice());
  pts.length = N;
  const samples = pts.map(([x, y], i) => {
    const [nx, ny] = pts[(i + 1) % N], [px, py] = pts[(i - 1 + N) % N];
    const dx = nx - px, dy = ny - py, len = Math.hypot(dx, dy) || 1;
    return { x, y, tx: dx / len, ty: dy / len, nx: -dy / len, ny: dx / len, curve: 0 };
  });
  for (let i = 0; i < N; i++) {
    const a = samples[(i - 6 + N) % N], b = samples[(i + 6) % N];
    samples[i].curve = Math.abs(Math.atan2(b.ty, b.tx) - Math.atan2(a.ty, a.tx));
    if (samples[i].curve > Math.PI) samples[i].curve = Math.PI * 2 - samples[i].curve;
  }
  // Shortcut: dirt ribbon cutting the top-left hairpin (samples ~640 -> ~735).
  const sA = samples[648], sB = samples[742];
  const shortcut = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const mx = (sA.x + sB.x) / 2 + 130, my = (sA.y + sB.y) / 2 + 210; // bow toward infield
    const x = (1 - t) * (1 - t) * sA.x + 2 * (1 - t) * t * mx + t * t * sB.x;
    const y = (1 - t) * (1 - t) * sA.y + 2 * (1 - t) * t * my + t * t * sB.y;
    shortcut.push({ x, y });
  }
  // Item-box rows across the road at four places (never inside the shortcut span).
  const boxRows = [120, 330, 540, 880].map((idx) => {
    const s = samples[idx];
    return [-0.62, -0.21, 0.21, 0.62].map((f) => ({
      x: s.x + s.nx * f * TRACK_WIDTH * 0.5,
      y: s.y + s.ny * f * TRACK_WIDTH * 0.5,
      taken: 0, // respawn timer
    }));
  }).flat();
  // Seeded scenery, kept clear of the road and the shortcut.
  const rng = makeRng(seed * 31 + 5);
  const deco = [];
  const kinds = ['palm', 'palm', 'stall', 'umbrella', 'rock', 'lantern', 'crate', 'palm'];
  for (let tries = 0; tries < 900 && deco.length < 150; tries++) {
    const x = -1500 + rng() * 3000, y = -1350 + rng() * 2550;
    if (distToTrack(samples, x, y) < TRACK_WIDTH * 0.5 + 46) continue;
    if (distToPolyline(shortcut, x, y) < 78) continue;
    deco.push({ x, y, kind: kinds[(rng() * kinds.length) | 0], s: 0.8 + rng() * 0.55, hue: rng(), rot: rng() * Math.PI * 2 });
  }
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const s of samples) { minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x); minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y); }
  return { samples, shortcut, boxRows, deco, bounds: { minX, maxX, minY, maxY }, startIdx: 18 };
}

export function distToPolyline(line, x, y) {
  let best = 1e18;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1];
    const vx = b.x - a.x, vy = b.y - a.y;
    const t = clamp(((x - a.x) * vx + (y - a.y) * vy) / (vx * vx + vy * vy || 1), 0, 1);
    const dx = x - (a.x + vx * t), dy = y - (a.y + vy * t);
    best = Math.min(best, dx * dx + dy * dy);
  }
  return Math.sqrt(best);
}
function distToTrack(samples, x, y) {
  let best = 1e18;
  for (let i = 0; i < N; i += 4) {
    const dx = x - samples[i].x, dy = y - samples[i].y;
    best = Math.min(best, dx * dx + dy * dy);
  }
  return Math.sqrt(best);
}

// Nearest sample near a hint index (karts move continuously, so a window search is exact enough),
// with a coarse global fallback if the window result looks lost.
export function nearestSample(track, x, y, hint) {
  let best = -1, bestD = 1e18;
  for (let k = -70; k <= 110; k++) {
    const i = ((hint + k) % N + N) % N;
    const dx = x - track.samples[i].x, dy = y - track.samples[i].y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  if (bestD > 420 * 420) {
    for (let i = 0; i < N; i += 3) {
      const dx = x - track.samples[i].x, dy = y - track.samples[i].y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  return { idx: best, dist: Math.sqrt(bestD) };
}

export function onRoad(track, x, y, nearDist) {
  if (nearDist <= TRACK_WIDTH * 0.5) return true;
  return distToPolyline(track.shortcut, x, y) <= 62; // dirt shortcut is slower but legal
}
export function onShortcut(track, x, y, nearDist) {
  return nearDist > TRACK_WIDTH * 0.5 && distToPolyline(track.shortcut, x, y) <= 62;
}
