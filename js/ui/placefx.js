// v0.28.3 building placement: tinted preview, drop and squash, dust and grass shockwave,
// and living connections (walkways, fences, curbs, roof smoke). Derived from the layout; no save changes.
import { MAP_N, BUILDINGS, OBSTACLES } from '../core/buildings.js';
import { roadsFor } from '../core/base.js';
import * as HQ from './hqfx.js';

export const DROP = 260, SETTLE = 860, GROW = 760, END = SETTLE + GROW;
const N = MAP_N;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };
const W = (i, j) => ({ x: (i - j) * 32, y: (i + j) * 16 });

// Animations survive a remount of the hideout view.
export const active = new Map();
let revision = 0;
export function begin(b) {
  active.set(b.id, { id: b.id, x: b.x, y: b.y, s: BUILDINGS[b.t].size, t: b.t, start: performance.now(), impacted: false, settled: false });
  revision++;
}
export function cancel(id) { if (active.delete(id)) revision++; }
export function update(now, st, sound) {
  for (const [id, a] of active) {
    const b = st.base.buildings.find((q) => q.id === id);
    if (!b || b.x !== a.x || b.y !== a.y) { cancel(id); continue; }
    const t = now - a.start;
    if (!a.impacted && t >= DROP) { a.impacted = true; if (t < SETTLE + 300) sound?.('placeThunk'); }
    if (!a.settled && t >= SETTLE - 100) { a.settled = true; if (t < END + 300) sound?.('placeCreak'); }
    if (t >= END) cancel(id);
  }
}
export function frameKey() { return 'p' + revision; }
export function affected(x, y) {
  for (const a of active.values()) {
    if (Math.hypot(x - (a.x + a.s / 2), y - (a.y + a.s / 2)) <= a.s * 0.72 + 2.6) return true;
  }
  return false;
}
export const elapsed = (a) => Math.max(0, performance.now() - a.start);

export function pose(t, h) {
  if (t < DROP) {
    const u = clamp(t / DROP);
    const stretch = 0.07 * Math.sin(u * Math.PI);
    return { lift: h * 0.5 * (1 - u * u), sx: 1 - stretch * 0.5, sy: 1 + stretch };
  }
  if (t >= SETTLE) return { lift: 0, sx: 1, sy: 1 };
  const u = (t - DROP) / (SETTLE - DROP);
  let v;
  if (u < 0.15) v = -0.21 * Math.sin((u / 0.15) * Math.PI / 2);
  else {
    const a = (u - 0.15) / 0.85;
    v = -0.21 * Math.cos(a * Math.PI * 1.5) * Math.pow(1 - a, 1.1);
  }
  return { lift: 0, sx: 1 - v * 0.72, sy: 1 + v };
}
export function growth(id) {
  const a = active.get(id);
  return a ? smooth((elapsed(a) - SETTLE) / GROW) : 1;
}

const tints = new Map();
export function tinted(name, im, ok) {
  if (!im || !im.complete || !im.naturalWidth) return null;
  const key = name + (ok ? '|ok' : '|no');
  const hit = tints.get(key);
  if (hit) return hit;
  const dr = HQ.dressed(name, im);
  const src = dr ? dr.cv : im;
  const cv = document.createElement('canvas');
  cv.width = dr ? dr.cv.width : im.naturalWidth;
  cv.height = dr ? dr.cv.height : im.naturalHeight;
  const g = cv.getContext('2d');
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = ok ? 'rgba(65,235,105,0.55)' : 'rgba(255,55,45,0.62)';
  g.fillRect(0, 0, cv.width, cv.height);
  const res = { cv, pad: dr ? dr.pad : 0 };
  tints.set(key, res);
  while (tints.size > 4) {
    const k = tints.keys().next().value, old = tints.get(k);
    old.cv.width = old.cv.height = 0;
    tints.delete(k);
  }
  return res;
}

// ---------------------------------------------------------------- layout
let roadCache = { seed: null, set: null };
function roadSet(seed) {
  if (roadCache.seed !== seed || !roadCache.set) {
    const set = new Uint8Array(N * N);
    for (const r of roadsFor(seed)) for (const [x, y] of r.cells) set[y * N + x] = 1;
    roadCache = { seed, set };
  }
  return roadCache.set;
}
const inside = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
const DIRS = [[0, 1], [1, 0], [-1, 0], [0, -1]];

class Heap {
  constructor() { this.a = []; }
  push(v) {
    const a = this.a; a.push(v); let i = a.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (a[p].c <= v.c) break; a[i] = a[p]; i = p; }
    a[i] = v;
  }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      let i = 0;
      for (;;) {
        let l = i * 2 + 1, r = l + 1, m = i, mc = last.c;
        if (l < a.length && a[l].c < mc) { m = l; mc = a[l].c; }
        if (r < a.length && a[r].c < mc) m = r;
        if (m === i) break;
        a[i] = a[m]; i = m;
      }
      a[i] = last;
    }
    return top;
  }
}

function simplify(points) {
  const out = [];
  for (const p of points) {
    const prev = out[out.length - 1];
    if (prev && Math.abs(prev.x - p.x) < 1e-6 && Math.abs(prev.y - p.y) < 1e-6) continue;
    if (out.length >= 2) {
      const a = out[out.length - 2], b = prev;
      if (Math.abs((b.x - a.x) * (p.y - b.y) - (b.y - a.y) * (p.x - b.x)) < 1e-6 &&
          (b.x - a.x) * (p.x - b.x) + (b.y - a.y) * (p.y - b.y) >= 0) { out[out.length - 1] = p; continue; }
    }
    out.push(p);
  }
  return out;
}

function route(b, s, occ, roads) {
  // Leave through the front-left door where possible; otherwise use another visible side.
  const dist = new Float64Array(N * N).fill(Infinity);
  const prev = new Int32Array(N * N).fill(-1);
  const origin = new Map();
  const heap = new Heap();
  DIRS.forEach(([dx, dy], side) => {
    const mid = Math.floor((s - 1) / 2);
    for (let k = 0; k < s; k++) {
      const bx = dx === 1 ? b.x + s : dx === -1 ? b.x - 1 : b.x + k;
      const by = dy === 1 ? b.y + s : dy === -1 ? b.y - 1 : b.y + k;
      if (!inside(bx, by)) continue;
      const idx = by * N + bx;
      if (occ[idx]) continue;
      // prefer the middle of a front face
      const centre = s / 2;
      const off = Math.abs(k + 0.5 - centre);
      const c = [0, 5, 9, 9][side] + off * 1.5 + (k === mid ? 0 : 0.01);
      if (c < dist[idx]) {
        dist[idx] = c;
        const door = dx ? { x: dx > 0 ? b.x + s : b.x, y: by + 0.5 } : { x: bx + 0.5, y: dy > 0 ? b.y + s : b.y };
        origin.set(idx, { door, side });
        heap.push({ i: idx, c });
      }
    }
  });
  let end = -1;
  while (heap.a.length) {
    const { i, c } = heap.pop();
    if (c !== dist[i]) continue;
    if (roads[i]) { end = i; break; }
    const x = i % N, y = (i / N) | 0;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (!inside(nx, ny)) continue;
      const j = ny * N + nx;
      if (occ[j]) continue;
      let turn = 0;
      const p = prev[i];
      if (p >= 0 && (i - p) !== (j - i)) turn = 0.35;
      const nc = c + 1 + turn;
      if (nc < dist[j]) { dist[j] = nc; prev[j] = i; heap.push({ i: j, c: nc }); }
    }
  }
  if (end < 0) return null;
  const cells = [];
  for (let i = end; i >= 0; i = prev[i]) cells.push(i);
  cells.reverse();
  const start = origin.get(cells[0]);
  const points = [start.door];
  for (let k = 0; k < cells.length - 1; k++) points.push({ x: cells[k] % N + 0.5, y: ((cells[k] / N) | 0) + 0.5 });
  const road = { x: end % N + 0.5, y: ((end / N) | 0) + 0.5 };
  const last = points[points.length - 1];
  const dx = Math.sign(road.x - last.x), dy = Math.sign(road.y - last.y);
  // stop at the road's curb
  points.push({ x: road.x - dx * 0.45, y: road.y - dy * 0.45 });
  const pts = simplify(points).map((p) => ({ ...p }));
  // Centre the first run on the front door of even-sized buildings when there is room.
  if (s % 2 === 0 && start.side <= 1 && pts.length >= 2) {
    const axis = start.side === 0 ? 'x' : 'y';
    const other = axis === 'x' ? 'y' : 'x';
    const centre = (axis === 'x' ? b.x : b.y) + s / 2;
    const delta = centre - pts[0][axis];
    let j = 1;
    while (j < pts.length && Math.abs(pts[j][axis] - pts[0][axis]) < 1e-6) j++;
    let clear = true;
    const a = pts[0], c = pts[j - 1];
    const len = Math.abs(c[other] - a[other]);
    for (let d = 0.05; d <= len; d += 0.2) {
      for (const side of [-0.32, 0.32]) {
        const q = { ...a };
        q[axis] = centre + side;
        q[other] = a[other] + Math.sign(c[other] - a[other]) * d;
        const ix = Math.floor(q.x), iy = Math.floor(q.y);
        if (!inside(ix, iy) || occ[iy * N + ix]) clear = false;
      }
    }
    if (clear) for (let k = 0; k < j; k++) pts[k][axis] += delta;
  }
  let length = 0;
  for (let k = 1; k < pts.length; k++) length += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y);
  return { points: pts, length, cells: cells.slice(0, -1), side: start.side };
}

function hash(n) { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }

let layoutCache = { key: '', value: null };
export function layout(st, clutter, hidden = null) {
  let key = st.base.seed + '|' + (hidden || '');
  for (const b of st.base.buildings) key += '|' + b.id + ':' + b.t + ':' + b.x + ',' + b.y;
  key += '#';
  for (const o of st.base.obstacles) key += '|' + o.x + ',' + o.y;
  if (layoutCache.key === key && layoutCache.value) return layoutCache.value;

  const roads = roadSet(st.base.seed);
  const occ = new Uint8Array(N * N);
  const buildings = st.base.buildings.filter((b) => b.id !== hidden);
  for (const b of buildings) {
    const s = BUILDINGS[b.t].size;
    for (let y = b.y; y < b.y + s; y++) for (let x = b.x; x < b.x + s; x++) if (inside(x, y)) occ[y * N + x] = 1;
  }
  for (const o of st.base.obstacles) {
    const s = OBSTACLES[o.t].size;
    for (let y = o.y; y < o.y + s; y++) for (let x = o.x; x < o.x + s; x++) if (inside(x, y)) occ[y * N + x] = 1;
  }
  const free = (x, y) => inside(Math.floor(x), Math.floor(y)) && !occ[Math.floor(y) * N + Math.floor(x)];
  const entries = new Map();
  const pathCells = new Set();
  for (const b of buildings) {
    const s = BUILDINGS[b.t].size;
    const path = b.t === 'wall' ? null : route(b, s, occ, roads);
    if (path) {
      for (const c of path.cells) pathCells.add(c);
      // include tiles covered by a walkway that was centred on the door
      for (let k = 1; k < path.points.length; k++) {
        const a = path.points[k - 1], c = path.points[k];
        const len = Math.hypot(c.x - a.x, c.y - a.y);
        for (let d = 0; d < len; d += 0.2) {
          const x = a.x + (c.x - a.x) * d / len, y = a.y + (c.y - a.y) * d / len;
          if (inside(Math.floor(x), Math.floor(y))) pathCells.add(Math.floor(y) * N + Math.floor(x));
        }
      }
    }
    entries.set(b.id, { b, s, path, links: [], tufts: [] });
  }

  const onPath = (x, y) => pathCells.has(Math.floor(y) * N + Math.floor(x));
  const clearLine = (a, c, own) => {
    const len = Math.hypot(c.x - a.x, c.y - a.y), n = Math.max(1, Math.ceil(len / 0.2));
    for (let k = 0; k <= n; k++) {
      const x = a.x + (c.x - a.x) * k / n, y = a.y + (c.y - a.y) * k / n;
      if (!inside(Math.floor(x), Math.floor(y))) return false;
      const idx = Math.floor(y) * N + Math.floor(x);
      if (pathCells.has(idx)) return false;
      if (occ[idx]) {
        // endpoints may touch the buildings or fences being connected
        if (k === 0 || k === n) continue;
        return false;
      }
    }
    return true;
  };

  for (const e of entries.values()) {
    const { b, s } = e;
    const cx = b.x + s / 2, cy = b.y + s / 2;
    const nearest = (p) => ({ x: clamp(p.x, b.x - 0.12, b.x + s + 0.12), y: clamp(p.y, b.y - 0.12, b.y + s + 0.12) });
    const outside = (p) => {
      // project an interior point onto the nearest outer edge
      const q = nearest(p);
      if (p.x >= b.x - 0.12 && p.x <= b.x + s + 0.12 && p.y >= b.y - 0.12 && p.y <= b.y + s + 0.12) {
        const opts = [
          { d: Math.abs(p.x - b.x), x: b.x - 0.12, y: p.y },
          { d: Math.abs(p.x - b.x - s), x: b.x + s + 0.12, y: p.y },
          { d: Math.abs(p.y - b.y), x: p.x, y: b.y - 0.12 },
          { d: Math.abs(p.y - b.y - s), x: p.x, y: b.y + s + 0.12 },
        ].sort((a, c) => a.d - c.d);
        return { x: opts[0].x, y: opts[0].y };
      }
      return q;
    };
    const candidates = [];
    for (const c of clutter) {
      if (c.kind !== 'fence') continue;
      const d = Math.hypot(c.x - cx, c.y - cy);
      if (d > s / 2 + 3.2) continue;
      // existing fence sprite runs along the y axis
      const ends = [{ x: c.x, y: c.y - 0.56 * c.sc * 1.2 }, { x: c.x, y: c.y + 0.56 * c.sc * 1.2 }];
      ends.sort((p, q) => Math.hypot(p.x - cx, p.y - cy) - Math.hypot(q.x - cx, q.y - cy));
      candidates.push({ p: ends[0], d, kind: 'fence', priority: 0 });
    }
    for (const o of buildings) {
      if (o.id === b.id) continue;
      const os = BUILDINGS[o.t].size;
      const p = { x: clamp(cx, o.x, o.x + os), y: clamp(cy, o.y, o.y + os) };
      const gapX = Math.max(0, o.x - (b.x + s), b.x - (o.x + os));
      const gapY = Math.max(0, o.y - (b.y + s), b.y - (o.y + os));
      const gap = Math.hypot(gapX, gapY);
      if (gap > 2) continue;
      if (b.t === 'wall' && o.t === 'wall') {
        candidates.push({ p: { x: o.x + os / 2, y: o.y + os / 2 }, d: gap, kind: 'fence', priority: 0, wall: true });
      } else if (o.t === 'wall' || gap >= 0.35) {
        candidates.push({ p, d: gap, kind: o.t === 'wall' || b.t === 'wall' ? 'fence' : 'curb', priority: o.t === 'wall' ? 0 : 1 });
      }
    }
    // nearby road curb: extend a low curb from the side of the building
    let bestRoad = null;
    for (let y = Math.floor(b.y - 2); y <= b.y + s + 1; y++) for (let x = Math.floor(b.x - 2); x <= b.x + s + 1; x++) {
      if (!inside(x, y) || !roads[y * N + x]) continue;
      const p = { x: clamp(cx, x, x + 1), y: clamp(cy, y, y + 1) };
      const q = outside(p), d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d <= 2.2 && (!bestRoad || d < bestRoad.d)) bestRoad = { p, d, kind: 'curb', priority: 2 };
    }
    if (bestRoad) candidates.push(bestRoad);
    candidates.sort((a, c) => a.priority - c.priority || a.d - c.d);
    for (const c of candidates) {
      if (e.links.length >= 3) break;
      let a;
      if (c.wall) a = { x: cx, y: cy };
      else if (c.kind === 'curb' && bestRoad === c) {
        // run parallel to the building's side, offset from the front door
        a = outside(c.p);
      } else a = outside(c.p);
      const len = Math.hypot(c.p.x - a.x, c.p.y - a.y);
      if (len < 0.18 || len > 3.5) continue;
      if (!c.wall && !clearLine(a, c.p, b)) continue;
      e.links.push({ a, b: c.p, kind: c.kind });
    }
    if (b.t !== 'wall') {
      // short yard fences along the back edges, leaving the front entrance open
      const back = [
        [{ x: b.x - 0.16, y: b.y + 0.1 }, { x: b.x - 0.16, y: b.y + s * 0.72 }],
        [{ x: b.x + 0.1, y: b.y - 0.16 }, { x: b.x + s * 0.72, y: b.y - 0.16 }],
      ];
      for (const [a, c] of back) {
        if (e.links.length >= 4) break;
        if (clearLine(a, c, b) && !roads[Math.floor(a.y) * N + Math.floor(a.x)] && !roads[Math.floor(c.y) * N + Math.floor(c.x)]) {
          e.links.push({ a, b: c, kind: 'fence' });
        }
      }
      // a visible side fence on the front-right, clear of the entrance
      {
        const a = { x: b.x + s + 0.16, y: b.y + 0.12 }, c = { x: b.x + s + 0.16, y: b.y + s - 0.12 };
        if (clearLine(a, c, b) && free(a.x, a.y) && free(c.x, c.y) &&
            !roads[Math.floor(a.y) * N + Math.floor(a.x)] && !roads[Math.floor(c.y) * N + Math.floor(c.x)]) {
          e.links.push({ a, b: c, kind: 'fence' });
        }
      }
      // grass and weeds around the plot react to the landing
      const count = 8 + s * 2;
      for (let k = 0; k < count; k++) {
        const ang = (k / count) * Math.PI * 2 + hash(b.x * 31 + b.y * 7 + k) * 0.35;
        const dx = Math.cos(ang), dy = Math.sin(ang);
        const edge = (s / 2) / Math.max(Math.abs(dx), Math.abs(dy));
        const r = edge + 0.28 + hash(k * 13 + b.x * 3 + b.y * 17) * 0.85;
        const x = cx + dx * r, y = cy + dy * r;
        if (!free(x, y) || onPath(x, y) || roads[Math.floor(y) * N + Math.floor(x)]) continue;
        e.tufts.push({ x, y, sc: 0.85 + hash(k + b.x * 11 + b.y) * 0.55, flip: k % 2 === 0 });
      }
    }
  }
  const value = { entries };
  layoutCache = { key, value };
  return value;
}

// ---------------------------------------------------------------- ground paths
export function drawPath(g, path, progress = 1) {
  if (!path || progress <= 0 || path.length <= 0) return;
  let remain = path.length * progress;
  g.save();
  g.transform(32, 16, -32, 16, 0, 0);
  const width = 0.62;
  let serial = 0;
  for (let k = 1; k < path.points.length && remain > 0; k++) {
    const a = path.points[k - 1], b = path.points[k];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len <= 0) continue;
    const draw = Math.min(len, remain);
    const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
    g.save();
    g.transform(ux, uy, -uy, ux, a.x, a.y);
    const cap = k < path.points.length - 1 && draw >= len ? width / 2 : 0;
    g.fillStyle = 'rgba(35,29,24,0.72)';
    g.fillRect(-0.04, -width / 2 - 0.07, draw + cap + 0.04, width + 0.14);
    g.fillStyle = '#8d8473';
    g.fillRect(0, -width / 2 - 0.07, draw + cap, 0.07);
    g.fillRect(0, width / 2, draw + cap, 0.07);
    const step = 0.34;
    for (let d = 0; d < draw; d += step) {
      const full = Math.min(step, len - d);
      const visible = Math.min(full, draw - d);
      const grow = clamp(visible / Math.max(0.001, full));
      for (let row = 0; row < 2; row++) {
        const v = hash(serial * 2.3 + row * 7.1);
        const tone = Math.round(128 + v * 35 - row * 9);
        g.fillStyle = 'rgb(' + (tone + 8) + ',' + tone + ',' + (tone - 14) + ')';
        const hh = (width / 2 - 0.035) * (0.55 + 0.45 * grow);
        g.fillRect(d + 0.018, -width / 2 + row * width / 2 + 0.018, Math.max(0.01, visible - 0.036), hh);
      }
      serial++;
    }
    g.restore();
    remain -= draw;
  }
  g.restore();
}

export function drawLink(g, link, progress = 1) {
  if (progress <= 0) return;
  const bx = link.a.x + (link.b.x - link.a.x) * progress;
  const by = link.a.y + (link.b.y - link.a.y) * progress;
  const a = W(link.a.x, link.a.y), b = W(bx, by);
  g.save();
  g.lineCap = 'round';
  if (link.kind === 'curb') {
    g.strokeStyle = 'rgba(25,20,17,0.65)'; g.lineWidth = 9;
    g.beginPath(); g.moveTo(a.x, a.y + 2); g.lineTo(b.x, b.y + 2); g.stroke();
    g.strokeStyle = '#777064'; g.lineWidth = 6;
    g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
    g.strokeStyle = '#aaa08b'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(a.x, a.y - 2); g.lineTo(b.x, b.y - 2); g.stroke();
  } else {
    const h = 19 * Math.min(1, progress * 1.8);
    const len = Math.hypot(bx - link.a.x, by - link.a.y);
    const n = Math.max(1, Math.ceil(len / 0.65));
    g.strokeStyle = 'rgba(155,158,160,0.48)'; g.lineWidth = 0.7;
    g.beginPath();
    for (let k = 0; k <= n * 3; k++) {
      const u = k / (n * 3), x = a.x + (b.x - a.x) * u, y = a.y + (b.y - a.y) * u;
      g.moveTo(x, y); g.lineTo(x, y - h);
    }
    g.stroke();
    g.strokeStyle = '#55565a'; g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(a.x, a.y - h); g.lineTo(b.x, b.y - h);
    g.moveTo(a.x, a.y - h * 0.35); g.lineTo(b.x, b.y - h * 0.35);
    for (let k = 0; k <= n; k++) {
      const u = k / n, x = a.x + (b.x - a.x) * u, y = a.y + (b.y - a.y) * u;
      g.moveTo(x, y + 1); g.lineTo(x, y - h - 2 * Math.min(1, progress * 2));
    }
    g.stroke();
  }
  g.restore();
}

// ---------------------------------------------------------------- impact
// Radial shockwave: each tuft bends away from the building when the wave reaches it, then springs back.
export function bend(x, y) {
  let bx = 0, by = 0;
  if (!active.size) return null;
  for (const a of active.values()) {
    const t = elapsed(a) - DROP;
    if (t < 0) continue;
    const dx = x - (a.x + a.s / 2), dy = y - (a.y + a.s / 2);
    const d = Math.hypot(dx, dy);
    const reach = a.s * 0.72 + 2.6;
    if (d > reach) continue;
    const delay = Math.max(0, d - a.s * 0.45) * 100;
    const u = (t - delay) / 850;
    if (u <= 0 || u >= 1) continue;
    let v;
    if (u < 0.16) v = Math.sin(u / 0.16 * Math.PI / 2);
    else { const q = (u - 0.16) / 0.84; v = Math.cos(q * Math.PI * 1.5) * (1 - q); }
    v *= 1 - 0.45 * clamp(d / reach);
    const wx = (dx - dy) * 32, wy = (dx + dy) * 16;
    const wl = Math.hypot(wx, wy) || 1;
    bx += wx / wl * v; by += wy / wl * v;
  }
  return bx || by ? { x: bx, y: by } : null;
}

let tuftCv = null;
function tuft() {
  if (tuftCv) return tuftCv;
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
  const g = cv.getContext('2d'); g.scale(2, 2); g.translate(16, 29);
  g.lineCap = 'round';
  const blades = [[-7, -9, '#4c6032'], [-4, -15, '#627a3c'], [-1, -19, '#718747'], [2, -14, '#536d34'], [5, -17, '#657b3d'], [8, -9, '#43572e'], [0, -10, '#829052']];
  for (const [x, y, col] of blades) {
    g.fillStyle = col; g.beginPath(); g.moveTo(x * 0.25 - 1.5, 0);
    g.quadraticCurveTo(x * 0.45, y * 0.55, x, y);
    g.quadraticCurveTo(x * 0.55 + 1, y * 0.45, x * 0.25 + 1.5, 0); g.fill();
  }
  tuftCv = cv;
  return cv;
}

export function drawTuft(g, t) {
  const p = W(t.x, t.y), b = bend(t.x, t.y);
  const cv = tuft();
  if (!b) {
    g.drawImage(cv, p.x - 16 * t.sc, p.y - 29 * t.sc, 32 * t.sc, 32 * t.sc);
    return;
  }
  g.save();
  applyBend(g, p.x, p.y, b);
  g.drawImage(cv, -16 * t.sc, -29 * t.sc, 32 * t.sc, 32 * t.sc);
  g.restore();
}
export function applyBend(g, x, y, b) {
  g.translate(x, y);
  // local y is negative above the root, so a negative shear moves the tips outward to +x
  g.transform(1, 0, -b.x * 1.05, 1 - Math.abs(b.x) * 0.22 - b.y * 0.18, 0, 0);
}

let dustCv = null;
function dust() {
  if (dustCv) return dustCv;
  const cv = document.createElement('canvas'); cv.width = cv.height = 96;
  const g = cv.getContext('2d');
  const puffs = [[48, 52, 30], [30, 55, 21], [66, 54, 22], [40, 37, 22], [58, 36, 23], [48, 46, 25]];
  for (const [x, y, r] of puffs) {
    const gr = g.createRadialGradient(x - r * 0.2, y - r * 0.25, 1, x, y, r);
    gr.addColorStop(0, 'rgba(226,207,177,0.88)');
    gr.addColorStop(0.55, 'rgba(190,169,140,0.62)');
    gr.addColorStop(1, 'rgba(160,140,116,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  dustCv = cv;
  return cv;
}

export function drawDust(g, a, front) {
  const t = elapsed(a) - DROP;
  if (t < 0 || t > 1000) return;
  const u = t / 1000, ease = 1 - Math.pow(1 - u, 3);
  const cx = a.x + a.s / 2, cy = a.y + a.s / 2;
  const count = a.s === 1 ? 12 : 20;
  const cv = dust();
  g.save();
  if (u < 0.65) {
    // faint expanding shock ring on the ground
    const c = W(cx, cy), r = a.s * 0.55 + ease * (1.1 + a.s * 0.45);
    g.globalAlpha = (1 - u / 0.65) * 0.38;
    g.strokeStyle = '#d8c4a2'; g.lineWidth = 3 * (1 - u) + 1;
    g.beginPath();
    g.ellipse(c.x, c.y, r * 45, r * 22.5, 0, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2);
    g.stroke();
  }
  for (let k = 0; k < count; k++) {
    const ang = k / count * Math.PI * 2 + hash(k + 3) * 0.16;
    const dx = Math.cos(ang), dy = Math.sin(ang);
    const isFront = dx + dy >= 0;
    if (isFront !== front) continue;
    const edge = a.s * 0.5 / Math.max(Math.abs(dx), Math.abs(dy)) * 0.92;
    const r = edge + ease * (0.85 + a.s * 0.38) * (0.8 + hash(k * 3.1) * 0.4);
    const p = W(cx + dx * r, cy + dy * r);
    const size = (a.s === 1 ? 20 : 30) * (0.65 + ease * 1.25) * (0.8 + hash(k * 7.7) * 0.4);
    const alpha = Math.min(1, t / 45) * Math.pow(1 - u, 1.35) * 0.88;
    g.globalAlpha = alpha;
    g.drawImage(cv, p.x - size / 2, p.y - size * 0.55 - ease * 12, size, size * 0.8);
  }
  g.restore();
}

// ---------------------------------------------------------------- roof smoke
const roofs = new Map();
export function roof(name, im) {
  if (!im || !im.complete || !im.naturalWidth) return null;
  if (roofs.has(name)) return roofs.get(name);
  let res = { x: 0.58, y: 0.18 };
  try {
    const w = 60, h = 60;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d'); g.drawImage(im, 0, 0, w, h);
    const data = g.getImageData(0, 0, w, h).data;
    // choose a solid roof point in the upper central area
    let best = null;
    for (let x = 18; x <= 44; x++) {
      for (let y = 0; y < h; y++) {
        if (data[(y * w + x) * 4 + 3] > 180) {
          // ignore thin antennas: require neighbouring pixels below
          let solid = y + 5 < h;
          if (solid) for (let dx = -3; dx <= 3; dx++) if (data[((y + 5) * w + x + dx) * 4 + 3] < 180) solid = false;
          if (solid) {
            const score = y + Math.abs(x - 36) * 0.45;
            if (!best || score < best.score) best = { x, y, score };
          }
          break;
        }
      }
    }
    if (best) res = { x: (best.x + 0.5) / w, y: (best.y + 2) / h };
    cv.width = cv.height = 0;
  } catch {}
  roofs.set(name, res);
  return res;
}

export function drawSmoke(g, view, o) {
  const it = o.it, ref = it.ref;
  if (it.kind !== 'building' || ref.t === 'wall' || ref.t === 'turret' || ref.t === 'cannon' || ref.t === 'sniper') return;
  if (!o.roof) return;
  const a = active.get(it.id);
  let fade = 1;
  if (a) {
    const t = elapsed(a);
    if (t < SETTLE) return;
    fade = smooth((t - SETTLE) / GROW);
  }
  const p = view.toScreen(o.roof.x, o.roof.y);
  if (p.x < -60 || p.x > view.w + 60 || p.y < -20 || p.y > view.h + 120) return;
  const steam = ['clinic', 'hospital', 'carwash', 'crypto', 'workshop', 'chemshed'].includes(ref.t);
  const cv = HQ.softSprite(steam ? 'rgba(225,232,235,A)' : 'rgba(190,184,176,A)');
  const t = performance.now() / 1000;
  const seed = it.x * 0.37 + it.y * 0.61;
  const scale = 0.65 + it.s * 0.18;
  for (let k = 0; k < 4; k++) {
    const ph = ((t * 0.28 + k / 4 + seed) % 1 + 1) % 1;
    const x = o.roof.x + (ph * 15 + Math.sin(ph * 5 + seed + k) * 3 * ph) * scale;
    const y = o.roof.y - ph * 58 * scale;
    const r = (5 + ph * 15) * scale;
    g.globalAlpha = fade * Math.min(1, ph * 8) * (1 - ph) * (steam ? 0.85 : 0.78);
    g.drawImage(cv, x - r, y - r, r * 2, r * 2);
  }
  g.globalAlpha = 1;
}
