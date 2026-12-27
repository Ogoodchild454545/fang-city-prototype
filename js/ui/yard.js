// Docklands yard art: a baked, textured night-time ground (wet concrete, slab joints, cracks,
// puddles, oil, paint, drains, tyre marks), soft cast shadows, light pools, a backdrop
// (crane, far bank, stacked boxes) and detailed props: corrugated containers drawn as
// whole runs, container-panel rooms with cut-away near walls, chain-link fences, burn
// barrels, shelving. All drawn in canvas — original art, no third-party tiles.
import { drawPackProp, packFootprint, neonCol, hasPackArt } from './props.js';
import { propDef, THEMES, ROOM_STYLES } from '../core/catalog.js';
import * as FX from './mapfx.js';
import * as PA from './propart.js';
export const TW = 58, TH = 29;
const HX = TW / 2, HY = TH / 2;
// v0.26 painted-backdrop maps: the world is the backdrop image (pixels), and tiles map onto it
// through a per-map affine projection { origin, u, v }. Other maps keep the 2:1 isometric grid.
// The active projection follows whichever map was drawn/prepared last (setProjection).
let PROJ = null;
export function setProjection(m) {
  const b = m && m.backdrop;
  PROJ = b && b.u && b.v ? b : null;
  return PROJ;
}
export function projection() { return PROJ; }
export function projScale() { return PROJ ? (PROJ.spriteScale || 1) : 1; }
export function toWorld(x, y) {
  if (PROJ) {
    const [ox, oy] = PROJ.origin, [ux, uy] = PROJ.u, [vx, vy] = PROJ.v;
    return { x: ox + (x + 0.5) * ux + (y + 0.5) * vx, y: oy + (x + 0.5) * uy + (y + 0.5) * vy };
  }
  return { x: (x - y) * HX, y: (x + y) * HY };
}
// Inverse of toWorld: continuous tile coordinates (integer = tile centre) for a world point.
export function fromWorld(mx, my) {
  if (PROJ) {
    const [ox, oy] = PROJ.origin, [ux, uy] = PROJ.u, [vx, vy] = PROJ.v;
    const det = ux * vy - vx * uy, dx = mx - ox, dy = my - oy;
    return { x: (dx * vy - dy * vx) / det - 0.5, y: (ux * dy - uy * dx) / det - 0.5 };
  }
  const gx = (mx / HX + my / HY) / 2, gy = (my / HY - mx / HX) / 2;
  return { x: gx, y: gy };
}
// Corners of tile (x, y) in world units, clockwise from the top (back) corner.
export function tileCorners(x, y) {
  if (PROJ) {
    const [ox, oy] = PROJ.origin, [ux, uy] = PROJ.u, [vx, vy] = PROJ.v;
    const c = (a, b) => ({ x: ox + a * ux + b * vx, y: oy + a * uy + b * vy });
    return [c(x, y), c(x + 1, y), c(x + 1, y + 1), c(x, y + 1)];
  }
  const p = toWorld(x, y);
  return [{ x: p.x, y: p.y - HY }, { x: p.x + HX, y: p.y }, { x: p.x, y: p.y + HY }, { x: p.x - HX, y: p.y }];
}

// ---------- small helpers ----------
function hash(x, y, k = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(k | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hex2(c) { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgb(c, k = 1, a) {
  const r = Math.max(0, Math.min(255, Math.round(c[0] * k)));
  const g = Math.max(0, Math.min(255, Math.round(c[1] * k)));
  const b = Math.max(0, Math.min(255, Math.round(c[2] * k)));
  return a == null ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${a})`;
}
function palOf(hexc, kt = 0.95, kr = 0.62, kl = 0.44) {
  const c = hex2(hexc);
  return { c, t: rgb(c, kt), r: rgb(c, kr), l: rgb(c, kl) };
}
// tile-relative point (dx,dy) at height h → screen, around tile centre (sx,sy), zoom z
function P(sx, sy, z, dx, dy, h = 0) { return [sx + (dx - dy) * HX * z, sy + ((dx + dy) * HY - h) * z]; }
function path(g, pts) {
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
}
function fillPts(g, pts, f) { path(g, pts); g.fillStyle = f; g.fill(); }
function line(g, a, b, col, w) { g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.strokeStyle = col; g.lineWidth = w; g.stroke(); }
// Axis-aligned (tile-space) box from h0 to h1. Returns the two visible faces for texturing.
function box(g, sx, sy, z, x0, y0, x1, y1, h0, h1, pal, opt = {}) {
  const L = [P(sx, sy, z, x0, y1, h0), P(sx, sy, z, x1, y1, h0), P(sx, sy, z, x1, y1, h1), P(sx, sy, z, x0, y1, h1)];
  const R = [P(sx, sy, z, x1, y1, h0), P(sx, sy, z, x1, y0, h0), P(sx, sy, z, x1, y0, h1), P(sx, sy, z, x1, y1, h1)];
  const T = [P(sx, sy, z, x0, y0, h1), P(sx, sy, z, x1, y0, h1), P(sx, sy, z, x1, y1, h1), P(sx, sy, z, x0, y1, h1)];
  if (!opt.noL) fillPts(g, L, pal.l);
  if (!opt.noR) fillPts(g, R, pal.r);
  if (!opt.noT) fillPts(g, T, pal.t);
  const H = (h1 - h0) * z;
  return { L: { A: L[0], B: L[1], H }, R: { A: R[0], B: R[1], H }, T };
}
// Map local (u along the face 0..1, v top→bottom 0..1) onto a vertical face.
function onFace(g, F, fn) {
  g.save();
  g.transform(F.B[0] - F.A[0], F.B[1] - F.A[1], 0, F.H, F.A[0], F.A[1] - F.H);
  fn();
  g.restore();
}
function facePt(F, u, v) { return [F.A[0] + (F.B[0] - F.A[0]) * u, F.A[1] + (F.B[1] - F.A[1]) * u - F.H * (1 - v)]; }
function hull(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  up.pop(); lo.pop();
  return lo.concat(up);
}

// ---------- per-map prep: tile positions, neighbour links, rooms, lights ----------
const INFO = new WeakMap();
const PREP = new WeakMap();
const isWallish = (t) => t && (t.decor === 'wall' || t.decor === 'door');
// Rooms are connected groups of same-style walls/doors, so a map can hold several rooms of one style.
const COMP = new WeakMap();
function roomKey(m, x, y, t) {
  let c = COMP.get(m);
  if (!c) {
    c = new Map(); let id = 0;
    const at = (xx, yy) => (xx >= 0 && yy >= 0 && xx < m.w && yy < m.h ? m.tiles[yy][xx] : null);
    for (let yy = 0; yy < m.h; yy++) for (let xx = 0; xx < m.w; xx++) {
      const tt = at(xx, yy);
      if (!isWallish(tt) || c.has(tt)) continue;
      const key = `${tt.hue || 'room'}#${id++}`;
      const st = [[xx, yy]]; c.set(tt, key);
      while (st.length) {
        const [cx, cy] = st.pop();
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
          const n = at(cx + dx, cy + dy);
          if (isWallish(n) && !c.has(n) && (n.hue || '') === (tt.hue || '')) { c.set(n, key); st.push([cx + dx, cy + dy]); }
        }
      }
    }
    COMP.set(m, c);
  }
  return c.get(t) || (t.hue || 'room');
}
export function prepMap(m) {
  setProjection(m);
  let p = PREP.get(m);
  if (p) return p;
  p = { rooms: {}, lights: [] };
  const at = (x, y) => (x >= 0 && y >= 0 && x < m.w && y < m.h ? m.tiles[y][x] : null);
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const t = m.tiles[y][x];
    const info = { x, y };
    if (isWallish(t)) {
      const ok = (n) => isWallish(n) && (n.hue || '') === (t.hue || '');
      info.conn = { N: ok(at(x, y - 1)), S: ok(at(x, y + 1)), W: ok(at(x - 1, y)), E: ok(at(x + 1, y)) };
      if (t.decor === 'wall') {
        const r = p.rooms[roomKey(m, x, y, t)] ||= { x0: x, y0: y, x1: x, y1: y, hue: t.hue };
        r.x0 = Math.min(r.x0, x); r.y0 = Math.min(r.y0, y); r.x1 = Math.max(r.x1, x); r.y1 = Math.max(r.y1, y);
      }
    }
    const def = t.decor ? propDef(t.decor) : null;
    if (t.decor === 'fence' || (def && def.link)) {
      const f = (n) => n && n.decor === t.decor;
      info.conn = { N: f(at(x, y - 1)), S: f(at(x, y + 1)), W: f(at(x - 1, y)), E: f(at(x + 1, y)) };
    }
    if (t.decor === 'lamp') p.lights.push({ kind: 'lamp', x, y });
    else if (t.decor === 'burn') p.lights.push({ kind: 'fire', x, y });
    else if (def && def.light && !t.sub) {
      const two = def.size === 2 ? (t.dir === 'S' ? [0, 0.5] : [0.5, 0]) : [0, 0];
      p.lights.push({ kind: def.light.kind, x: x + two[0], y: y + two[1], col: def.light.kind === 'neon' ? neonCol(t) : null });
    }
    INFO.set(t, info);
  }
  for (const r of Object.values(p.rooms)) {
    p.lights.push({ kind: r.hue === 'cafe' || r.hue === 'club' ? 'neon' : r.hue === 'house' || r.hue === 'shack' ? 'warm' : 'tube', x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2, col: r.hue === 'club' ? '170,80,255' : null });
    // a couple of bulkhead wall lights on the back walls
    for (const [wx, wy, dx, dy] of [[Math.round((r.x0 + r.x1) / 2), r.y0, 0, 0.7], [r.x0, r.y0 + 1, 0.7, 0]]) {
      const wt = at(wx, wy);
      if (!wt || wt.decor !== 'wall' || wt.cut) continue;
      const inf = INFO.get(wt);
      if (inf) inf.wallLight = 1;
      p.lights.push({ kind: 'wall', x: wx + dx, y: wy + dy, hue: r.hue });
    }
  }
  p.scenery = m && m.backdrop ? [] : buildScenery(m, p);
  PREP.set(m, p);
  return p;
}
export function tileInfo(t) { return INFO.get(t) || { x: 0, y: 0 }; }
// v0.22: the map whose painted prop art applies to this tile (null: draw the code prop)
function artMap(t) {
  const m = FX.current();
  if (!m || !PA.has(m) || !t) return null;
  const inf = INFO.get(t);
  return inf && m.tiles[inf.y] && m.tiles[inf.y][inf.x] === t ? m : null;
}

// ---------- palettes ----------
const HUES = {
  rust: '#8e3c24', red: '#8a2c22', teal: '#2c6a62', blue: '#30557a', mustard: '#a27c2c',
  green: '#40683f', grey: '#6a6e70', white: '#9c9a92',
};
const ALT = ['grey', 'blue', 'rust', 'teal', 'white', 'green', 'mustard'];
const BRANDS = ['KESTREL', 'NORDHAVN', 'AMBERLINE', 'ORCA LINES', 'TALLOW & CO', 'HALCYON', 'GREYWATER', 'MARROW BAY'];
const WALLHUE = Object.fromEntries(Object.entries(ROOM_STYLES).map(([k, r]) => [k, r.wall]));

// ---------- props ----------
// Container box height: ~1.4x a 27 px wolf (2.6 m vs 1.8 m).
export const CONT_H = 38;
// Cutaway: a cut container drops to a knee-high stub so the street behind it stays readable.
export const CUT = { STUB: 0.3, STUBMAX: 12, ANIM: 150, HOLD: 700 };
export function propHeight(t) {
  if (!t || !t.decor) return 0;
  const d = t.decor;
  if (d === 'wall') return t.cut ? 10 : 40;
  if (d === 'container') return t.stack >= 2 ? CONT_H * 2 + 0.8 : CONT_H;
  if (d === 'van' || d === 'van2' || d === 'wreck' || d === 'wreck2' || d === 'car' || d === 'car2') return 18;
  if (d === 'barrier') return 12;
  if (d === 'crate') return 16;
  if (d === 'desk') return 10;
  if (d === 'shelf') return 22;
  if (d === 'barrel' || d === 'barrelWreck' || d === 'barrel-shelf' || d === 'burn') return 12;
  if (d === 'lamp') return 54;
  if (d === 'fence') return 30;
  if (d === 'boat') return 14;
  if (d === 'door') return t.cut ? 0 : 40;
  const def = propDef(d);
  return def ? def.h : 0;
}
// Tall things that should fade when a unit stands just behind them.
export function isTall(t) {
  if (!t || !t.decor) return false;
  if (t.decor === 'container') return true;
  if (t.decor === 'wall' || t.decor === 'door') return !t.cut;
  if (t.decor === 'shelf' || t.decor === 'lamp') return true;
  const def = hasPackArt(t.decor) ? propDef(t.decor) : null;
  return !!(def && def.block && (def.cut || def.h >= 30));
}
// Location-pack props that drop to a stub when a unit is behind them (containers have their own path).
export function canCut(t) {
  if (!t || !t.decor) return false;
  if (t.decor === 'container') return true;
  const def = propDef(t.decor);
  return !!(def && def.cut && !def.hidden);
}

function grime(g, top = 0.06, bot = 0.32) {
  const gr = g.createLinearGradient(0, 0, 0, 1);
  gr.addColorStop(0, `rgba(255,240,220,${top})`);
  gr.addColorStop(0.5, 'rgba(0,0,0,0)');
  gr.addColorStop(1, `rgba(0,0,0,${bot})`);
  g.fillStyle = gr; g.fillRect(0, 0, 1, 1);
}
function corrugate(g, n, lo = 0, hi = 1, a = 1) {
  for (let k = 0; k < n; k++) {
    const u = k / n;
    g.fillStyle = `rgba(255,236,210,${0.09 * a})`; g.fillRect(u + 0.1 / n, lo, 0.28 / n, hi - lo);
    g.fillStyle = `rgba(0,0,0,${0.3 * a})`; g.fillRect(u + 0.55 / n, lo, 0.32 / n, hi - lo);
  }
}
function rust(g, r, n = 2) {
  for (let i = 0; i < n; i++) {
    const u = r() * 0.9, w = 0.02 + r() * 0.07, v1 = 0.3 + r() * 0.65;
    const gr = g.createLinearGradient(0, 0, 0, v1);
    gr.addColorStop(0, 'rgba(120,52,22,0.6)'); gr.addColorStop(1, 'rgba(120,52,22,0)');
    g.fillStyle = gr; g.fillRect(u, 0.04, w, v1);
  }
  const gb = g.createLinearGradient(0, 0.72, 0, 1);
  gb.addColorStop(0, 'rgba(78,34,16,0)'); gb.addColorStop(1, 'rgba(78,34,16,0.55)');
  g.fillStyle = gb; g.fillRect(0, 0.72, 1, 0.28);
  if (r() < 0.6) {
    g.fillStyle = 'rgba(0,0,0,0.2)';
    g.beginPath(); g.ellipse(0.2 + r() * 0.6, 0.35 + r() * 0.4, 0.08 + r() * 0.08, 0.1 + r() * 0.1, 0, 0, Math.PI * 2); g.fill();
  }
}

function cTex(t) { const m = artMap(t); return m ? PA.img(m, 'container-tex') : null; }
function drawContainer(g, t, sx, sy, z) {
  const run = t.run || { id: (tileInfo(t).x * 7 + tileInfo(t).y) % 9, i: 0, n: 1 };
  const last = run.i === run.n - 1;
  const stack = t.stack >= 2 ? 2 : 1;
  const H1 = CONT_H;
  const full = stack * H1 + (stack - 1) * 0.8;
  const ck = Math.max(0, Math.min(1, t.__cut || 0)), ce = ck * ck * (3 - 2 * ck);
  const Hc = ck > 0 ? full + (Math.min(CUT.STUBMAX, full * CUT.STUB) - full) * ce : full;
  const x0 = run.i === 0 ? -0.47 : -0.5, x1 = last ? 0.47 : 0.5, y0 = -0.44, y1 = 0.44;
  const info = tileInfo(t);
  for (let s = 0; s < stack; s++) {
    const hue = s === 0 ? (t.hue === 'red' ? 'rust' : t.hue) : ALT[(run.id * 3 + 1) % ALT.length];
    const pal = palOf(HUES[hue] || HUES.rust);
    const h0 = s * (H1 + 0.8);
    if (h0 >= Hc - 0.5) break;
    const h1 = Math.min(h0 + H1, Hc), cutTop = h1 < h0 + H1 - 0.1;
    const f = box(g, sx, sy, z, x0, y0, x1, y1, h0, h1, pal, { noR: !last });
    if (cutTop) {
      // sliced open: dark interior with a lit rim, like a cutaway wall
      fillPts(g, f.T, 'rgba(10,12,14,0.55)');
      const T = f.T; g.strokeStyle = 'rgba(255,214,170,0.45)'; g.lineWidth = 0.9 * z;
      g.beginPath(); g.moveTo(T[0][0], T[0][1]); for (const q of [T[1], T[2], T[3], T[0]]) g.lineTo(q[0], q[1]); g.stroke();
    }
    const r = rng(hash(info.x, info.y, s + 5) * 1e9);
    const tex = cTex(t);
    onFace(g, f.L, () => {
      // v0.22: painted corrugated steel (rust runs, dents, grime) multiplied over the container colour
      if (tex) { g.globalCompositeOperation = 'multiply'; g.drawImage(tex, (r() * 0.5) * tex.width, 0, tex.width * 0.5, tex.height, 0, 0, 1, 1); g.globalCompositeOperation = 'source-over'; }
      else corrugate(g, 8, 0.07, 0.93);
      g.fillStyle = 'rgba(255,240,220,0.10)'; g.fillRect(0, 0, 1, 0.06);
      g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(0, 0.93, 1, 0.07);
      if (run.i === 0) { g.fillStyle = 'rgba(0,0,0,0.38)'; g.fillRect(0, 0, 0.05, 1); }
      if (last) { g.fillStyle = 'rgba(255,230,200,0.12)'; g.fillRect(0.95, 0, 0.05, 1); }
      rust(g, r, 2);
      grime(g);
    });
    if (last) {
      onFace(g, f.R, () => {
        g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0.05, 0.06, 0.9, 0.88);
        g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0.495, 0.06, 0.012, 0.88);
        for (const u of [0.13, 0.36, 0.64, 0.87]) {
          g.fillStyle = 'rgba(210,205,195,0.45)'; g.fillRect(u, 0.08, 0.022, 0.84);
          g.fillStyle = 'rgba(30,30,30,0.7)'; g.fillRect(u - 0.03, 0.56, 0.08, 0.05);
        }
        g.fillStyle = 'rgba(0,0,0,0.55)';
        for (const [u, v] of [[0, 0], [0.92, 0], [0, 0.92], [0.92, 0.92]]) g.fillRect(u, v, 0.08, 0.08);
        rust(g, r, 1);
        grime(g, 0.04, 0.3);
      });
    }
    if (cutTop) continue;
    // roof ribs + wet sheen
    for (let k = 1; k < 4; k++) {
      const u = x0 + (x1 - x0) * (k / 4);
      line(g, P(sx, sy, z, u, y0, h1), P(sx, sy, z, u, y1, h1), 'rgba(0,0,0,0.22)', 0.8 * z);
    }
    // rim light on the near top edges
    line(g, P(sx, sy, z, x0, y1, h1), P(sx, sy, z, x1, y1, h1), 'rgba(255,214,170,0.28)', 0.9 * z);
    if (last) line(g, P(sx, sy, z, x1, y1, h1), P(sx, sy, z, x1, y0, h1), 'rgba(255,214,170,0.22)', 0.9 * z);
    if (s === 0 && run.i === 0 && run.n >= 2 && !t.__mir) FX.graffiti(g, onFace, f.L, run.id * 13 + info.x + info.y * 5, z);
    if (s === 0 && last) {
      // brand + number painted along the run's long side, centred on the whole run
      const uc = 0.5 - (run.n - 1) / 2 + (run.n === 1 ? 0 : 0);
      const pt = facePt(f.L, uc, 0.42);
      const dx = f.L.B[0] - f.L.A[0], dy = f.L.B[1] - f.L.A[1], len = Math.hypot(dx, dy);
      g.save();
      g.translate(pt[0], pt[1]);
      g.transform(dx / len, dy / len, 0, 1, 0, 0);
      if (t.__mir) g.scale(-1, 1); // keep the lettering readable on a mirrored (N-S) run
      g.textAlign = 'center';
      g.fillStyle = 'rgba(232,226,210,0.5)';
      g.font = `700 ${(run.n >= 2 ? 6.4 : 4.2) * z}px Oswald, sans-serif`;
      g.fillText(BRANDS[run.id % BRANDS.length], 0, 0);
      g.font = `600 ${2.6 * z}px Inter, sans-serif`;
      g.fillStyle = 'rgba(232,226,210,0.38)';
      g.fillText(`FCX${String(100000 + Math.floor(hash(run.id, 3) * 899999)).slice(0, 6)}`, 0, 4.2 * z);
      g.restore();
    }
  }
  // contact darkening at the base
  line(g, P(sx, sy, z, x0, y1, 0), P(sx, sy, z, x1, y1, 0), 'rgba(0,0,0,0.55)', 1.2 * z);
  if (ck > 0.3) {
    // faint dashed ghost of the full box, so you still read where the container is
    g.save();
    g.globalAlpha *= 0.32 * ce;
    g.setLineDash([3 * z, 3 * z]); g.strokeStyle = '#f0e2c0'; g.lineWidth = 0.7 * z;
    const A = P(sx, sy, z, x0, y1, full), B = P(sx, sy, z, x1, y1, full), C = P(sx, sy, z, x1, y0, full), D = P(sx, sy, z, x0, y0, full);
    const seg = (p, q) => { g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); };
    g.beginPath();
    seg(A, B); seg(D, C);
    if (run.i === 0) { seg(D, A); seg(P(sx, sy, z, x0, y1, Hc), A); }
    if (last) { seg(B, C); seg(P(sx, sy, z, x1, y1, Hc), B); seg(P(sx, sy, z, x1, y0, Hc), C); }
    g.stroke();
    g.restore();
  }
}

function wallDecor(g, F, kind, z) {
  onFace(g, F, () => {
    if (kind === 'lockers') {
      for (let i = 0; i < 3; i++) {
        const u = 0.16 + i * 0.23;
        g.fillStyle = '#4e5a52'; g.fillRect(u, 0.28, 0.21, 0.72);
        g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(u, 0.28, 0.02, 0.72);
        g.fillStyle = 'rgba(0,0,0,0.45)';
        for (let k = 0; k < 3; k++) g.fillRect(u + 0.05, 0.34 + k * 0.035, 0.11, 0.015);
        g.fillStyle = '#c8c0a0'; g.fillRect(u + 0.16, 0.6, 0.02, 0.06);
      }
    } else if (kind === 'fridge') {
      g.fillStyle = '#a9a69a'; g.fillRect(0.3, 0.22, 0.32, 0.78);
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0.3, 0.5, 0.32, 0.012); g.fillRect(0.58, 0.3, 0.02, 0.14);
      g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(0.3, 0.22, 0.03, 0.78);
      g.fillStyle = '#b8402e'; g.fillRect(0.38, 0.6, 0.06, 0.08);
    } else if (kind === 'window') {
      g.fillStyle = '#20262c'; g.fillRect(0.18, 0.18, 0.64, 0.36);
      const gl = g.createLinearGradient(0, 0.2, 0, 0.54);
      gl.addColorStop(0, 'rgba(150,190,220,0.45)'); gl.addColorStop(1, 'rgba(60,90,120,0.15)');
      g.fillStyle = gl; g.fillRect(0.2, 0.2, 0.6, 0.32);
      g.fillStyle = 'rgba(20,20,20,0.9)'; g.fillRect(0.495, 0.2, 0.012, 0.32);
      for (let k = 0; k < 4; k++) { g.fillStyle = 'rgba(30,30,30,0.6)'; g.fillRect(0.2, 0.24 + k * 0.08, 0.6, 0.012); }
    } else if (kind === 'poster') {
      g.fillStyle = '#a8492e'; g.fillRect(0.38, 0.24, 0.24, 0.3);
      g.fillStyle = 'rgba(20,10,8,0.7)';
      g.beginPath(); g.ellipse(0.5, 0.36, 0.06, 0.07, 0, 0, Math.PI * 2); g.fill();
      g.fillRect(0.42, 0.46, 0.16, 0.04);
      g.fillStyle = 'rgba(240,220,190,0.25)'; g.fillRect(0.38, 0.24, 0.24, 0.02);
    } else if (kind === 'rack') {
      for (let k = 0; k < 3; k++) {
        g.fillStyle = '#3a3430'; g.fillRect(0.12, 0.34 + k * 0.22, 0.76, 0.03);
        for (let i = 0; i < 4; i++) {
          g.fillStyle = ['#8a6a40', '#6a5a48', '#9a7a50', '#5a4a3a'][(i + k) % 4];
          g.fillRect(0.16 + i * 0.18, 0.22 + k * 0.22, 0.13, 0.12);
        }
      }
    } else if (kind === 'neon') {
      g.fillStyle = 'rgba(255,80,150,0.9)'; g.fillRect(0.25, 0.26, 0.5, 0.025);
      g.fillStyle = 'rgba(255,80,150,0.35)'; g.fillRect(0.22, 0.22, 0.56, 0.11);
      g.fillStyle = 'rgba(120,230,255,0.85)'; g.fillRect(0.3, 0.38, 0.4, 0.02);
    }
  });
}

const BRICK = new Set(['house', 'shop', 'club']);
const WALL_DECOR = {
  office: ['lockers', 'window', 'poster', 'fridge', 'lockers'], cafe: ['rack', 'neon', 'fridge', 'poster', 'rack'],
  club: ['neon', 'poster', 'neon', 'rack'], shop: ['rack', 'rack', 'poster', 'fridge'], house: ['window', 'poster', 'window', 'rack'],
  shack: ['window', 'rack', 'poster'], works: ['lockers', 'rack', 'window', 'lockers'],
};
function brick(g, len, a) {
  const rows = 9, cols = Math.max(2, Math.round(len * 5));
  for (let r = 0; r < rows; r++) {
    g.fillStyle = `rgba(0,0,0,${a})`; g.fillRect(0, (r + 1) / rows - 0.01, 1, 0.012);
    for (let c = 0; c <= cols; c++) g.fillRect((c + (r % 2) * 0.5) / cols, r / rows, 0.008, 1 / rows);
  }
}
function drawWall(g, t, sx, sy, z) {
  const info = tileInfo(t);
  const c = info.conn || { E: true, W: true };
  const cut = !!t.cut;
  const H = cut ? 10 : 40;
  const base = palOf(WALLHUE[t.hue] || WALLHUE.office, 0.95, 0.66, 0.5);
  const pal = cut ? { ...base, t: '#9a9084' } : base;
  const th = 0.09;
  const arms = [];
  const vert = c.N || c.S, horiz = c.E || c.W || !vert;
  if (c.N) arms.push([-th, -0.5, th, -th]);
  if (c.W || (horiz && !c.E)) arms.push([-0.5, -th, -th, th]);
  arms.push([-th, -th, th, th]);
  if (c.E || (horiz && !c.W)) arms.push([th, -th, 0.5, th]);
  if (c.S) arms.push([-th, th, th, 0.5]);
  const r = rng(hash(info.x, info.y, 9) * 1e9);
  for (const [x0, y0, x1, y1] of arms) {
    const f = box(g, sx, sy, z, x0, y0, x1, y1, 0, H, pal);
    const long = (x1 - x0) > (y1 - y0) ? f.L : f.R;
    const len = Math.max(x1 - x0, y1 - y0);
    if (len > 0.3) {
      onFace(g, long, () => {
        if (BRICK.has(t.hue)) brick(g, len, t.hue === 'club' ? 0.12 : 0.22);
        else if (t.hue === 'shack') { g.fillStyle = 'rgba(0,0,0,0.3)'; for (let k = 0; k < Math.round(len * 7); k++) g.fillRect(k / Math.round(len * 7), 0.04, 0.012, 0.92); }
        else corrugate(g, Math.max(2, Math.round(len * 9)), 0.06, 0.95, 0.9);
        g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(0, 0.94, 1, 0.06);
        if (!cut) rust(g, r, 1);
        grime(g, 0.05, 0.35);
      });
    }
    if (cut) {
      // section line on the cut top so you read it as a sliced wall
      const T = f.T;
      path(g, T); g.strokeStyle = 'rgba(30,24,20,0.85)'; g.lineWidth = 0.8 * z; g.stroke();
    }
  }
  if (!cut) {
    // interior dressing on the face that looks into the room
    const kinds = WALL_DECOR[t.hue] || WALL_DECOR.office;
    const kind = kinds[Math.floor(hash(info.x, info.y, 4) * kinds.length)];
    const straightX = (c.E && c.W) && !c.N && !c.S;
    const straightY = (c.N && c.S) && !c.E && !c.W;
    // v0.21: a face that looks out of the building gets street graffiti instead of indoor dressing
    const m = FX.current();
    const inside = (xx, yy) => { const n = m && m.tiles[yy] && m.tiles[yy][xx]; return !m || !n || n.t === 'interior' || isWallish(n) || (n.decor && n.decor !== 'lamp'); };
    const outX = straightX && !inside(info.x, info.y + 1), outY = straightY && !inside(info.x + 1, info.y);
    const FXF = straightX ? { A: P(sx, sy, z, -0.5, th, 0), B: P(sx, sy, z, 0.5, th, 0), H: H * z } : straightY ? { A: P(sx, sy, z, th, 0.5, 0), B: P(sx, sy, z, th, -0.5, 0), H: H * z } : null;
    if (FXF && (outX || outY)) FX.graffiti(g, onFace, FXF, info.x * 31 + info.y * 7, z);
    else if (FXF) wallDecor(g, FXF, kind, z);
    if (info.wallLight && (straightX || straightY)) {
      const lp = straightX ? P(sx, sy, z, 0.18, th, H * 0.82) : P(sx, sy, z, th, -0.18, H * 0.82);
      const warm = t.hue !== 'office' && t.hue !== 'works' && t.hue !== 'shop';
      const gl = g.createRadialGradient(lp[0], lp[1], 0, lp[0], lp[1], 16 * z);
      gl.addColorStop(0, warm ? 'rgba(255,190,120,0.6)' : 'rgba(220,235,255,0.6)');
      gl.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gl; g.beginPath(); g.arc(lp[0], lp[1], 16 * z, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#2a2c2e'; g.fillRect(lp[0] - 3.4 * z, lp[1] - 2.2 * z, 6.8 * z, 4.4 * z);
      g.fillStyle = warm ? '#ffd9a0' : '#eef6ff'; g.fillRect(lp[0] - 2.6 * z, lp[1] - 1.4 * z, 5.2 * z, 2.8 * z);
      g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(lp[0] - 2.6 * z, lp[1] - 0.2 * z, 5.2 * z, 0.5 * z);
    }
  }
}

function drawDoor(g, t, sx, sy, z) {
  const c = tileInfo(t).conn || { E: true, W: true };
  const alongY = (c.N || c.S) && !(c.E || c.W);
  const base = palOf(WALLHUE[t.hue] || WALLHUE.office, 0.9, 0.62, 0.46);
  if (t.cut) {
    // threshold plate only
    const pts = alongY
      ? [P(sx, sy, z, -0.12, -0.5), P(sx, sy, z, 0.12, -0.5), P(sx, sy, z, 0.12, 0.5), P(sx, sy, z, -0.12, 0.5)]
      : [P(sx, sy, z, -0.5, -0.12), P(sx, sy, z, 0.5, -0.12), P(sx, sy, z, 0.5, 0.12), P(sx, sy, z, -0.5, 0.12)];
    fillPts(g, pts, 'rgba(150,140,120,0.35)');
    return;
  }
  const th = 0.09;
  if (alongY) {
    box(g, sx, sy, z, -th, -0.5, th, -0.4, 0, 40, base);
    box(g, sx, sy, z, -th, -0.4, th, 0.4, 31, 40, base);
    box(g, sx, sy, z, -th, 0.4, th, 0.5, 0, 40, base);
  } else {
    box(g, sx, sy, z, -0.5, -th, -0.4, th, 0, 40, base);
    box(g, sx, sy, z, -0.4, -th, 0.4, th, 31, 40, base);
    box(g, sx, sy, z, 0.4, -th, 0.5, th, 0, 40, base);
  }
  // warm spill through the doorway
  const p = P(sx, sy, z, 0, 0, 0);
  const gl = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], 20 * z);
  gl.addColorStop(0, t.hue === 'cafe' || t.hue === 'club' ? 'rgba(255,120,160,0.18)' : t.hue === 'house' || t.hue === 'shack' ? 'rgba(255,190,120,0.16)' : 'rgba(170,210,255,0.14)');
  gl.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gl; g.beginPath(); g.ellipse(p[0], p[1], 20 * z, 9 * z, 0, 0, Math.PI * 2); g.fill();
}

function drawFence(g, t, sx, sy, z, alongY) {
  const c = (t && tileInfo(t).conn) || {};
  const ay = alongY != null ? alongY : ((c.N || c.S) && !(c.E || c.W));
  const H = 30;
  const A = ay ? P(sx, sy, z, 0, 0.5) : P(sx, sy, z, -0.5, 0);
  const B = ay ? P(sx, sy, z, 0, -0.5) : P(sx, sy, z, 0.5, 0);
  const F = { A, B, H: H * z };
  // mesh
  g.save();
  g.lineWidth = 0.55 * z;
  g.strokeStyle = 'rgba(176,182,186,0.32)';
  const n = 9;
  g.beginPath();
  for (let k = -n; k <= n; k++) {
    const u0 = k / n;
    const a = facePt(F, u0, 0.05), b = facePt(F, u0 + 0.5, 1);
    const a2 = facePt(F, u0 + 0.5, 0.05), b2 = facePt(F, u0, 1);
    // clip to 0..1 by drawing then masking with the face polygon
    g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]);
    g.moveTo(a2[0], a2[1]); g.lineTo(b2[0], b2[1]);
  }
  const poly = [facePt(F, 0, 0.05), facePt(F, 1, 0.05), facePt(F, 1, 1), facePt(F, 0, 1)];
  g.save(); path(g, poly); g.clip(); g.stroke(); g.restore();
  g.restore();
  // rails + posts
  line(g, facePt(F, 0, 0.05), facePt(F, 1, 0.05), 'rgba(150,156,160,0.85)', 1.1 * z);
  line(g, facePt(F, 0, 0.98), facePt(F, 1, 0.98), 'rgba(90,94,98,0.7)', 0.8 * z);
  for (const u of [0, 1]) {
    line(g, facePt(F, u, 0), facePt(F, u, 1), '#6f767a', 1.6 * z);
    line(g, facePt(F, u, 0), facePt(F, u, 0.5), 'rgba(255,220,180,0.25)', 0.6 * z);
  }
  // barbed wire on top
  g.strokeStyle = 'rgba(130,130,130,0.55)'; g.lineWidth = 0.5 * z;
  g.beginPath();
  for (let k = 0; k <= 12; k++) {
    const p = facePt(F, k / 12, 0.05);
    const y = p[1] - (k % 2 ? 2.2 : 0.6) * z;
    if (k === 0) g.moveTo(p[0], y); else g.lineTo(p[0], y);
  }
  g.stroke();
}

function crateBox(g, sx, sy, z, x0, y0, x1, y1, h0, h1, col) {
  const pal = palOf(col, 0.95, 0.7, 0.52);
  const f = box(g, sx, sy, z, x0, y0, x1, y1, h0, h1, pal);
  for (const F of [f.L, f.R]) onFace(g, F, () => {
    g.fillStyle = 'rgba(0,0,0,0.3)';
    for (let k = 1; k < 4; k++) g.fillRect(0, k / 4 - 0.015, 1, 0.03);
    g.fillStyle = 'rgba(40,24,10,0.55)'; g.fillRect(0, 0, 0.08, 1); g.fillRect(0.92, 0, 0.08, 1);
    grime(g, 0.08, 0.3);
  });
  line(g, P(sx, sy, z, x0, y1, h1), P(sx, sy, z, x1, y1, h1), 'rgba(255,220,170,0.3)', 0.7 * z);
  return f;
}
function tyre(g, x, y, z, rx) {
  g.fillStyle = '#16171a';
  g.beginPath(); g.ellipse(x, y + 1.5 * z, rx, rx * 0.5, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#26282c';
  g.beginPath(); g.ellipse(x, y, rx, rx * 0.5, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#0a0b0c';
  g.beginPath(); g.ellipse(x, y, rx * 0.45, rx * 0.22, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 0.6 * z;
  g.beginPath(); g.ellipse(x, y, rx * 0.75, rx * 0.37, 0, Math.PI, Math.PI * 2); g.stroke();
}
function drawCrate(g, t, sx, sy, z) {
  const info = tileInfo(t);
  const v = Math.floor(hash(info.x, info.y, 2) * 3);
  // pallet base
  const pal = palOf('#6a5236', 0.9, 0.65, 0.5);
  if (v === 1) {
    // tyre stacks
    for (const [dx, dy, n] of [[-0.18, -0.12, 4], [0.2, 0.08, 3], [-0.14, 0.24, 2]]) {
      const p = P(sx, sy, z, dx, dy);
      for (let k = 0; k < n; k++) tyre(g, p[0], p[1] - k * 3.4 * z, z, 7.5 * z);
    }
    return;
  }
  box(g, sx, sy, z, -0.38, -0.34, 0.38, 0.34, 0, 2.4, pal);
  if (v === 0) {
    crateBox(g, sx, sy, z, -0.34, -0.3, 0.06, 0.3, 2.4, 15.5, '#8a6a3e');
    crateBox(g, sx, sy, z, 0.08, -0.3, 0.34, 0.02, 2.4, 12, '#7a5c36');
    crateBox(g, sx, sy, z, 0.08, 0.06, 0.34, 0.3, 2.4, 10.5, '#93734a');
  } else {
    // shrink-wrapped sacks
    const w = palOf('#7c7a70', 0.95, 0.7, 0.52);
    const f = box(g, sx, sy, z, -0.34, -0.3, 0.34, 0.3, 2.4, 16, w);
    for (const F of [f.L, f.R]) onFace(g, F, () => {
      g.fillStyle = 'rgba(255,255,255,0.12)';
      for (let k = 0; k < 3; k++) g.fillRect(0, 0.1 + k * 0.3, 1, 0.08);
      g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(0.48, 0, 0.04, 1);
    });
    line(g, P(sx, sy, z, -0.34, 0.3, 16), P(sx, sy, z, 0.34, 0.3, 16), 'rgba(255,255,255,0.25)', 0.7 * z);
  }
}

function drawBarrier(g, sx, sy, z) {
  const pal = palOf('#8a8780', 0.95, 0.7, 0.52);
  box(g, sx, sy, z, -0.44, -0.2, 0.44, 0.2, 0, 4, pal);
  const f = box(g, sx, sy, z, -0.44, -0.11, 0.44, 0.11, 4, 12, pal);
  onFace(g, f.L, () => {
    for (let k = 0; k < 6; k++) { g.fillStyle = k % 2 ? 'rgba(20,20,20,0.6)' : 'rgba(210,170,40,0.65)'; g.fillRect(k / 6, 0.15, 1 / 6, 0.25); }
    grime(g, 0.04, 0.4);
  });
  onFace(g, f.R, () => grime(g, 0.04, 0.4));
}

function drawBarrel(g, sx, sy, z, kind, now) {
  const p = P(sx, sy, z, 0, 0);
  const rx = 6.2 * z, ry = 3.1 * z, H = 12.5 * z;
  if (kind === 'flames') { burnFlames(g, p, 15 * z, z, now); return; }
  const wreck = kind === 'wreck';
  const col = kind === 'burn' ? '#5a3a26' : kind === 'drum' ? '#44525a' : wreck ? '#2a2420' : '#a2281e';
  const c = hex2(col);
  const gr = g.createLinearGradient(p[0] - rx, 0, p[0] + rx, 0);
  gr.addColorStop(0, rgb(c, 0.45)); gr.addColorStop(0.45, rgb(c, 1.05)); gr.addColorStop(1, rgb(c, 0.55));
  g.fillStyle = gr;
  const top = wreck ? H * 0.55 : H;
  g.beginPath();
  g.moveTo(p[0] - rx, p[1]); g.lineTo(p[0] - rx, p[1] - top);
  g.ellipse(p[0], p[1] - top, rx, ry, 0, Math.PI, 0);
  g.lineTo(p[0] + rx, p[1]);
  g.ellipse(p[0], p[1], rx, ry, 0, 0, Math.PI);
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 0.9 * z;
  for (const k of [0.3, 0.68]) {
    if (k * H > top) continue;
    g.beginPath(); g.ellipse(p[0], p[1] - k * H, rx, ry, 0, 0, Math.PI); g.stroke();
  }
  if (kind === 'barrel') {
    // hazard diamond
    g.fillStyle = '#e8c23a';
    g.beginPath(); g.moveTo(p[0], p[1] - 8.6 * z); g.lineTo(p[0] + 2.6 * z, p[1] - 6 * z); g.lineTo(p[0], p[1] - 3.4 * z); g.lineTo(p[0] - 2.6 * z, p[1] - 6 * z); g.closePath(); g.fill();
    g.fillStyle = '#1a1a1a'; g.fillRect(p[0] - 0.45 * z, p[1] - 7.3 * z, 0.9 * z, 2 * z);
  }
  // lid
  g.fillStyle = wreck ? '#0e0c0a' : kind === 'burn' ? '#1a1210' : rgb(c, 0.75);
  g.beginPath(); g.ellipse(p[0], p[1] - top, rx, ry, 0, 0, Math.PI * 2); g.fill();
  if (wreck) {
    g.fillStyle = 'rgba(255,120,40,0.35)';
    g.beginPath(); g.ellipse(p[0], p[1] - top, rx * 0.5, ry * 0.5, 0, 0, Math.PI * 2); g.fill();
    return;
  }
  if (kind === 'burn') burnFlames(g, p, top, z, now);
}
function burnFlames(g, p, top, z, now) {
  {
    const t = (now || 0) / 1000;
    const glow = g.createRadialGradient(p[0], p[1] - top - 4 * z, 0, p[0], p[1] - top - 4 * z, 22 * z);
    glow.addColorStop(0, 'rgba(255,170,60,0.55)'); glow.addColorStop(1, 'rgba(255,90,20,0)');
    g.fillStyle = glow; g.beginPath(); g.arc(p[0], p[1] - top - 4 * z, 22 * z, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 5; i++) {
      const ph = t * (3.2 + i * 0.7) + i * 1.7;
      const fx = p[0] + (i - 2) * 2.2 * z + Math.sin(ph) * 1.2 * z;
      const fh = (9 + 5 * Math.sin(ph * 1.3) + (i === 2 ? 5 : 0)) * z;
      const fw = (3.2 - Math.abs(i - 2) * 0.5) * z;
      const fg = g.createLinearGradient(0, p[1] - top, 0, p[1] - top - fh);
      fg.addColorStop(0, 'rgba(255,230,140,0.95)'); fg.addColorStop(0.5, 'rgba(255,140,40,0.85)'); fg.addColorStop(1, 'rgba(200,40,10,0)');
      g.fillStyle = fg;
      g.beginPath();
      g.moveTo(fx - fw, p[1] - top);
      g.quadraticCurveTo(fx - fw * 0.6, p[1] - top - fh * 0.6, fx + Math.sin(ph * 2) * 1.5 * z, p[1] - top - fh);
      g.quadraticCurveTo(fx + fw * 0.6, p[1] - top - fh * 0.6, fx + fw, p[1] - top);
      g.closePath(); g.fill();
    }
    // embers
    for (let i = 0; i < 4; i++) {
      const k = ((t * 0.6 + i * 0.27) % 1);
      g.fillStyle = `rgba(255,${150 + i * 20},60,${1 - k})`;
      g.fillRect(p[0] + Math.sin(t * 2 + i * 2) * 5 * z, p[1] - top - 8 * z - k * 26 * z, 1.1 * z, 1.1 * z);
    }
  }
}

function drawDesk(g, t, sx, sy, z) {
  if (t.hue === 'cafe' || t.hue === 'club' || t.hue === 'shop') {
    // bar counter with bottles
    const pal = palOf('#5a2e22', 0.95, 0.7, 0.5);
    const f = box(g, sx, sy, z, -0.44, -0.2, 0.44, 0.2, 0, 11, pal);
    onFace(g, f.L, () => { g.fillStyle = 'rgba(255,200,150,0.08)'; for (let k = 0; k < 6; k++) g.fillRect(k / 6 + 0.02, 0.15, 0.06, 0.85); grime(g); });
    fillPts(g, f.T, '#2a1a14');
    const cols = ['#3a6a3a', '#7a4a1a', '#c8c0a0', '#2a4a6a'];
    for (let i = 0; i < 4; i++) {
      const p = P(sx, sy, z, -0.3 + i * 0.18, 0, 11);
      g.fillStyle = cols[i]; g.fillRect(p[0] - 0.9 * z, p[1] - 5 * z, 1.8 * z, 5 * z);
      g.fillRect(p[0] - 0.4 * z, p[1] - 7 * z, 0.8 * z, 2 * z);
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(p[0] - 0.7 * z, p[1] - 4.5 * z, 0.4 * z, 3 * z);
    }
    return;
  }
  // office desk: worktop on legs + monitor glow + papers
  const top = palOf('#6a5a44', 0.95, 0.7, 0.5);
  const leg = palOf('#2c2a28');
  for (const [x, y] of [[-0.38, -0.22], [0.34, -0.22], [-0.38, 0.18], [0.34, 0.18]]) box(g, sx, sy, z, x, y, x + 0.04, y + 0.04, 0, 9, leg);
  box(g, sx, sy, z, -0.4, -0.24, 0.4, 0.24, 9, 11, top);
  const m = P(sx, sy, z, -0.05, -0.1, 11);
  g.fillStyle = '#16181a'; g.fillRect(m[0] - 5 * z, m[1] - 8 * z, 10 * z, 7 * z);
  g.fillStyle = 'rgba(120,200,255,0.55)'; g.fillRect(m[0] - 4.2 * z, m[1] - 7.3 * z, 8.4 * z, 5.6 * z);
  const pp = P(sx, sy, z, 0.18, 0.1, 11);
  g.fillStyle = 'rgba(230,225,210,0.7)'; g.fillRect(pp[0] - 3 * z, pp[1] - 1 * z, 5 * z, 2 * z);
}

function drawShelf(g, t, sx, sy, z) {
  const frame = palOf('#4a4c4e', 0.95, 0.7, 0.5);
  const H = 22;
  for (const [x, y] of [[-0.4, -0.16], [0.36, -0.16], [-0.4, 0.12], [0.36, 0.12]]) box(g, sx, sy, z, x, y, x + 0.04, y + 0.04, 0, H, frame);
  const cols = ['#8a6a40', '#6a5a48', '#9a7a50', '#4a5a6a', '#7a3a2a'];
  for (let k = 0; k < 3; k++) {
    const h = 1 + k * 7.5;
    box(g, sx, sy, z, -0.4, -0.16, 0.4, 0.16, h, h + 1, frame);
    for (let i = 0; i < 3; i++) {
      if (hash(i, k, tileInfo(t).x) < 0.25) continue;
      const x0 = -0.36 + i * 0.26;
      box(g, sx, sy, z, x0, -0.12, x0 + 0.2, 0.12, h + 1, h + 1 + 4 + hash(i, k) * 2, palOf(cols[(i + k + tileInfo(t).y) % cols.length], 0.9, 0.68, 0.5));
    }
  }
}

function drawLampArt(g, m, sx, sy, z, now) {
  const d = PA.def(m, 'lamp'), im = PA.img(m, 'lamp');
  if (!d || !im) return false;
  const h = d.h * z, w = h * im.width / im.height, x = sx - d.base * w, y = sy + 1.5 * z - h;
  g.fillStyle = 'rgba(0,0,0,0.4)'; g.beginPath(); g.ellipse(sx, sy + 0.5 * z, 5 * z, 2.5 * z, 0, 0, Math.PI * 2); g.fill();
  g.drawImage(im, x, y, w, h);
  const hx = x + d.head[0] * w, hy = y + d.head[1] * h + 1.5 * z;
  const flick = 0.92 + 0.08 * Math.sin((now || 0) / 140 + sx);
  const glow = g.createRadialGradient(hx, hy, 0, hx, hy, 16 * z);
  glow.addColorStop(0, `rgba(255,220,150,${0.8 * flick})`); glow.addColorStop(0.25, 'rgba(255,170,80,0.22)'); glow.addColorStop(1, 'rgba(255,150,60,0)');
  g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = glow; g.beginPath(); g.arc(hx, hy, 16 * z, 0, Math.PI * 2); g.fill(); g.restore();
  return true;
}
function drawBoatArt(g, m, t, sx, sy, z, now) {
  const d = PA.def(m, 'tug'), im = PA.img(m, 'tug');
  if (!d || !im) return false;
  const kind = t.hue || 'tug', k = kind === 'small' ? 0.62 : kind === 'work' ? 0.9 : 1;
  const bob = Math.sin((now || 0) / 900 + sy) * 0.8 * z;
  const by = sy + 5 * z + bob, rl = Math.sin((now || 0) / 1300 + sx) * 0.012;
  // dark water shadow under the hull, then the boat, then a wake ring
  g.fillStyle = 'rgba(0,6,10,0.35)'; g.beginPath(); g.ellipse(sx + 4 * z * k, by + 2 * z, 30 * z * k, 11 * z * k, -0.46, 0, Math.PI * 2); g.fill();
  const r = PA.rect(d, im, 0, 0, z * k);
  g.save(); g.translate(sx, by); g.rotate(rl); g.drawImage(im, r.x, r.y, r.w, r.h); g.restore();
  g.strokeStyle = 'rgba(160,200,210,0.16)'; g.lineWidth = 0.8 * z;
  g.beginPath(); g.ellipse(sx - 6 * z * k, by + 8 * z * k, 18 * z * k, 6 * z * k, -0.46, 0, Math.PI * 2); g.stroke();
  return true;
}
function drawLamp(g, sx, sy, z, now) {
  const H = 54;
  const pole = palOf('#3a3c3e', 1.1, 0.8, 0.6);
  box(g, sx, sy, z, -0.07, -0.07, 0.07, 0.07, 0, 3, pole);
  box(g, sx, sy, z, -0.03, -0.03, 0.03, 0.03, 3, H, pole);
  const a = P(sx, sy, z, 0, 0, H), b = P(sx, sy, z, 0.3, 0.05, H + 1);
  line(g, a, b, '#3a3c3e', 1.6 * z);
  g.fillStyle = '#222'; g.fillRect(b[0] - 3.5 * z, b[1] - 1.5 * z, 7 * z, 2.6 * z);
  const flick = 0.92 + 0.08 * Math.sin((now || 0) / 140 + sx);
  const glow = g.createRadialGradient(b[0], b[1] + 2 * z, 0, b[0], b[1] + 2 * z, 18 * z);
  glow.addColorStop(0, `rgba(255,214,140,${0.85 * flick})`); glow.addColorStop(0.3, 'rgba(255,170,80,0.25)'); glow.addColorStop(1, 'rgba(255,150,60,0)');
  g.fillStyle = glow; g.beginPath(); g.arc(b[0], b[1] + 2 * z, 18 * z, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffe2a0'; g.fillRect(b[0] - 2.6 * z, b[1] + 0.6 * z, 5.2 * z, 1.2 * z);
  // cone of light down to the ground
  const gnd = P(sx, sy, z, 0.3, 0.05, 0);
  const cg = g.createLinearGradient(0, b[1], 0, gnd[1]);
  cg.addColorStop(0, 'rgba(255,200,120,0.14)'); cg.addColorStop(1, 'rgba(255,200,120,0)');
  g.fillStyle = cg;
  g.beginPath(); g.moveTo(b[0] - 2.5 * z, b[1] + 1 * z); g.lineTo(b[0] + 2.5 * z, b[1] + 1 * z); g.lineTo(gnd[0] + 22 * z, gnd[1]); g.lineTo(gnd[0] - 22 * z, gnd[1]); g.closePath(); g.fill();
}

function drawRackShed(g, sx, sy, z) {
  // grey oil drums against the workshop back wall (scenery, not explosive)
  for (const [dx, dy] of [[-0.2, -0.2], [0.15, -0.25], [0.2, 0.12]]) {
    const p = P(sx, sy, z, dx, dy);
    drawBarrel(g, p[0], p[1], z * 0.85, 'drum');
  }
}

function drawVan(g, t, sx, sy, z, wreck) {
  const base = wreck ? '#2b2522' : t.hue === 'grey' ? '#5c6067' : '#c4beb2';
  const pal = palOf(base, 0.95, 0.68, 0.5);
  const y0 = -0.32, y1 = 0.32;
  // wheels first (under the body)
  for (const x of [-0.12, 1.12]) {
    const w = P(sx, sy, z, x, y1, 3);
    g.fillStyle = '#0c0c0e'; g.beginPath(); g.ellipse(w[0], w[1], 4.2 * z, 4.2 * z, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = wreck ? '#2a1a12' : '#4a4c50'; g.beginPath(); g.ellipse(w[0], w[1], 1.8 * z, 1.8 * z, 0, 0, Math.PI * 2); g.fill();
  }
  // cargo box
  const f = box(g, sx, sy, z, -0.42, y0, 0.98, y1, 3, wreck ? 17 : 21, pal);
  onFace(g, f.L, () => {
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 0.85, 1, 0.15);
    if (!wreck) {
      g.fillStyle = t.hue === 'grey' ? 'rgba(220,180,60,0.6)' : 'rgba(170,40,30,0.75)'; g.fillRect(0.08, 0.38, 0.84, 0.08);
      g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(0.55, 0.08, 0.008, 0.8);
    } else {
      g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0.2, 0.1, 0.3, 0.5); g.fillStyle = 'rgba(255,110,40,0.25)'; g.fillRect(0.25, 0.4, 0.2, 0.2);
    }
    grime(g, 0.08, 0.4);
  });
  onFace(g, f.R, () => grime(g, 0.05, 0.4));
  // cab
  const c = box(g, sx, sy, z, 0.98, y0 + 0.02, 1.42, y1 - 0.02, 3, wreck ? 12 : 15, pal);
  const glass = wreck ? 'rgba(10,8,6,0.9)' : 'rgba(40,60,80,0.9)';
  onFace(g, c.R, () => {
    g.fillStyle = glass; g.fillRect(0.1, 0.08, 0.8, 0.4);
    if (!wreck) {
      g.fillStyle = 'rgba(200,220,240,0.25)'; g.fillRect(0.15, 0.1, 0.2, 0.36);
      g.fillStyle = 'rgba(255,240,200,0.9)'; g.fillRect(0.05, 0.62, 0.14, 0.1); g.fillRect(0.81, 0.62, 0.14, 0.1);
    }
    g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, 0.82, 1, 0.18);
  });
  onFace(g, c.L, () => { g.fillStyle = glass; g.fillRect(0.12, 0.08, 0.7, 0.36); grime(g, 0.05, 0.4); });
  fillPts(g, c.T, wreck ? '#1a1614' : rgb(pal.c, 0.8));
  if (!wreck) {
    line(g, P(sx, sy, z, -0.42, y1, 21), P(sx, sy, z, 0.98, y1, 21), 'rgba(255,220,180,0.3)', 0.8 * z);
    // headlight beams onto the ground
    const h = P(sx, sy, z, 1.45, 0, 4);
    g.save(); g.globalCompositeOperation = 'lighter';
    const gr = g.createRadialGradient(h[0] + 14 * z, h[1] - 4 * z, 0, h[0] + 14 * z, h[1] - 4 * z, 22 * z);
    gr.addColorStop(0, 'rgba(255,240,200,0.12)'); gr.addColorStop(1, 'rgba(255,240,200,0)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(h[0] + 14 * z, h[1] - 4 * z, 22 * z, 10 * z, -0.45, 0, Math.PI * 2); g.fill();
    g.restore();
  }
}

function drawBoat(g, t, sx, sy, z, now) {
  const kind = t.hue || 'tug';
  const bob = Math.sin((now || 0) / 900 + sy) * 0.8 * z;
  sy += 5 * z + bob; // the canal sits below the quay
  const hull = palOf(kind === 'tug' ? '#3a2a26' : kind === 'work' ? '#2a3a3c' : '#4a3a2c', 0.95, 0.7, 0.5);
  const L = kind === 'small' ? 0.45 : 0.85, W = kind === 'small' ? 0.22 : 0.34;
  // bow point toward -y
  const bow = [P(sx, sy, z, -W, -L, 0), P(sx, sy, z, 0, -L - 0.35, 5), P(sx, sy, z, W, -L, 0), P(sx, sy, z, W, -L, 6), P(sx, sy, z, -W, -L, 6)];
  fillPts(g, [bow[0], bow[1], bow[2], bow[3], bow[1], bow[4]], hull.r);
  const f = box(g, sx, sy, z, -W, -L, W, L, 0, 6, hull);
  onFace(g, f.R, () => { g.fillStyle = kind === 'tug' ? 'rgba(170,40,30,0.8)' : 'rgba(210,190,90,0.6)'; g.fillRect(0, 0.1, 1, 0.18); });
  onFace(g, f.L, () => { g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, 0.6, 1, 0.4); });
  fillPts(g, f.T, '#2a2622');
  if (kind !== 'small') {
    const cab = palOf('#a8a296', 0.95, 0.7, 0.5);
    const c = box(g, sx, sy, z, -W + 0.08, 0.0, W - 0.08, 0.5, 6, 17, cab);
    onFace(g, c.R, () => { g.fillStyle = 'rgba(255,210,130,0.75)'; g.fillRect(0.12, 0.2, 0.25, 0.25); g.fillRect(0.6, 0.2, 0.25, 0.25); });
    onFace(g, c.L, () => { g.fillStyle = 'rgba(30,40,50,0.9)'; g.fillRect(0.1, 0.2, 0.8, 0.25); });
    box(g, sx, sy, z, -0.06, 0.25, 0.06, 0.37, 17, 27, palOf(kind === 'tug' ? '#9a3020' : '#3a3a3a'));
    const lt = P(sx, sy, z, 0, -0.2, 22);
    line(g, P(sx, sy, z, 0, -0.2, 6), lt, '#555', 0.8 * z);
    g.fillStyle = 'rgba(255,255,230,0.95)'; g.beginPath(); g.arc(lt[0], lt[1], 1.3 * z, 0, Math.PI * 2); g.fill();
  }
  // wake ripples
  g.strokeStyle = 'rgba(160,200,210,0.18)'; g.lineWidth = 0.8 * z;
  const w0 = P(sx, sy - bob, z, 0, L + 0.2, -2);
  g.beginPath(); g.ellipse(w0[0], w0[1], 14 * z, 5 * z, -0.46, 0, Math.PI * 2); g.stroke();
}

// ---------- sprite cache: static props are painted once at a fixed scale and blitted ----------
const SPR = new WeakMap();
let SPRV = 1;
if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) document.fonts.ready.then(() => { SPRV++; });
// v0.16: the cache scale follows the zoom in steps (2.2 / 4.4 / 7) so close zoom stays crisp, and
// pieces off screen are skipped entirely.
const csFor = (z) => (z <= 2.6 ? 2.2 : z <= 5 ? 4.4 : 7);
function cached(g, obj, key, sx, sy, z, ox, oy, w0, h0, paint) {
  const tr = g.getTransform(), X = tr.a * (sx - ox * z) + tr.e, Y = tr.d * (sy - oy * z) + tr.f;
  if (tr.a > 0 && tr.d > 0 && !tr.b && !tr.c && (X > g.canvas.width + 8 || Y > g.canvas.height + 8 || X + w0 * z * tr.a < -8 || Y + h0 * z * tr.d < -8)) return;
  const CS = csFor(z);
  key += '|' + CS + FX.litKey();
  let c = SPR.get(obj);
  if (!c || c.key !== key || c.v !== SPRV) {
    const cv = document.createElement('canvas');
    cv.width = Math.ceil(w0 * CS); cv.height = Math.ceil(h0 * CS);
    paint(cv.getContext('2d'), ox * CS, oy * CS, CS);
    litSprite(cv, obj, ox * CS, oy * CS, CS);
    c = { key, cv, v: SPRV };
    SPR.set(obj, c);
  }
  g.drawImage(c.cv, sx - ox * z, sy - oy * z, w0 * z, h0 * z);
}
// v0.21: cached sprites are lit by the lights around them (see mapfx.js lightSprite)
function litSprite(cv, obj, ox, oy, k) {
  const m = FX.current();
  if (!m || !obj) return;
  let x, y;
  if (obj.kind && obj.x != null) { if (!prepMap(m).scenery.includes(obj)) return; x = obj.x; y = obj.y; } else {
    const inf = INFO.get(obj);
    if (!inf || !m.tiles[inf.y] || m.tiles[inf.y][inf.x] !== obj) return;
    x = inf.x; y = inf.y;
  }
  FX.lightSprite(cv, m, prepMap(m), x, y, ox, oy, k);
}
const DYNAMIC = new Set(['burn', 'lamp', 'boat']);
export function drawYardProp(g, t, sx, sy, z, now) {
  if (!DYNAMIC.has(t.decor) && !t.__nocache) {
    const d = t.decor;
    const H = propHeight(t);
    let ox = HX + 8, w0 = TW + 16;
    const mir = t.dir === 'S';
    if (d === 'van' || d === 'wreck' || d === 'car' || (t.partner && !t.sub && propDef(d) && propDef(d).size === 2)) { ox = mir ? 96 : 34; w0 = 130; }
    if (d === 'tree') { ox += 10; w0 += 20; }
    if (d === 'container' && t.run) { const ex = 24 + (t.run.n - 1) * HX * 0.5; if (!mir) ox += ex; w0 += ex; }
    let oy = HY + H + 14, h0 = oy + HY + 12;
    const ck = t.__cut || 0;
    if (ck > 0 && ck < 1) return paintProp(g, t, sx, sy, z, now);
    const am = artMap(t);
    // Ensure sprite cache canvas never clips tall or wide painted sprites
    if (am) {
      const pn = artName(am, t, d), pd = pn && PA.def(am, pn), pi = pn && PA.img(am, pn);
      if (pd && pi && pd.fp) {
        const rr = PA.rect(pd, pi, 0, 0, 1);
        const l0 = mir ? -rr.x - rr.w : rr.x, r0 = mir ? -rr.x : rr.x + rr.w;
        ox = Math.max(ox, Math.ceil(-l0) + 10);
        w0 = Math.max(w0, ox + Math.ceil(r0) + 10);
        oy = Math.max(oy, Math.ceil(-rr.y) + 10);
        h0 = Math.max(h0, oy + Math.ceil(rr.y + rr.h) + 14);
      }
    }
    const key = `${d}|${t.hue}|${t.cut}|${t.stack}|${ck >= 1 ? 'cut' : ''}|${t.dir || ''}${am ? '|A' + PA.ver() : ''}`;
    cached(g, t, key, sx, sy, z, ox, oy, w0, h0, (cg, x, y, k) => paintProp(cg, t, x, y, k, now));
    // v0.22–v0.25: lit headlights / glowing embers on the painted vehicles, live over the lit sprite
    if (am && (d === 'van' || d === 'car' || d === 'sedan')) PA.headlights(g, am, artName(am, t, d), sx, sy, z, t.dir === 'S', now);
    else if (am && d === 'wreck') PA.embers(g, am, 'truck-wreck', sx, sy, z, t.dir === 'S', now);
    return true;
  }
  return paintProp(g, t, sx, sy, z, now);
}
function paintProp(g, t, sx, sy, z, now) {
  if (t.dir === 'S' && !t.__mir && (t.decor === 'container' || t.decor === 'van' || t.decor === 'wreck' || t.decor === 'car' || (propDef(t.decor) && propDef(t.decor).rot))) {
    // A run or van along +y is the same drawing mirrored about the tile's vertical axis
    // (iso swaps dx and dy under a horizontal flip).
    g.save(); g.translate(sx, 0); g.scale(-1, 1); g.translate(-sx, 0);
    t.__mir = 1;
    try { return paintProp(g, t, sx, sy, z, now); } finally { t.__mir = 0; g.restore(); }
  }
  const d = t.decor;
  const am = artMap(t);
  if (am && paintArt(g, am, t, d, sx, sy, z, now)) return true;
  if (d === 'van' || d === 'car') { drawVan(g, t, sx, sy, z, false); return true; }
  if (d === 'wreck') { drawVan(g, t, sx, sy, z, true); return true; }
  if (d === 'boat') { drawBoat(g, t, sx, sy, z, now); return true; }
  if (d === 'container') { drawContainer(g, t, sx, sy, z); return true; }
  if (d === 'wall') { drawWall(g, t, sx, sy, z); return true; }
  if (d === 'door') { drawDoor(g, t, sx, sy, z); return true; }
  if (d === 'fence') { drawFence(g, t, sx, sy, z); return true; }
  if (d === 'crate') { drawCrate(g, t, sx, sy, z); return true; }
  if (d === 'barrier') { drawBarrier(g, sx, sy, z); return true; }
  if (d === 'barrel') { drawBarrel(g, sx, sy, z, 'barrel', now); return true; }
  if (d === 'barrelWreck') { drawBarrel(g, sx, sy, z, 'wreck', now); return true; }
  if (d === 'burn') { drawBarrel(g, sx, sy, z, 'burn', now); return true; }
  if (d === 'desk') { drawDesk(g, t, sx, sy, z); return true; }
  if (d === 'shelf') { drawShelf(g, t, sx, sy, z); return true; }
  if (d === 'lamp') { drawLamp(g, sx, sy, z, now); return true; }
  if (d === 'barrel-shelf') { drawRackShed(g, sx, sy, z); return true; }
  return drawPackProp(g, t, sx, sy, z);
}

// v0.22: painted prop art (see propart.js). Returns false to fall back to the code-drawn prop.
const DIRECT_ART = {
  planter: 'planter', dumpster: 'dumpster', bin: 'bin', phone_box: 'phone-box',
  bus_shelter: 'bus-shelter', bench: 'bench', postbox: 'postbox', skip: 'skip',
  tree: 'tree', hedge: 'hedge', reeds: 'reeds', stump: 'stump',
  traps: 'traps', still: 'still', lantern: 'lantern', stilt_shack: 'stilt-shack',
  rusty_boat: 'rusty-boat', forklift: 'forklift', gas_tank: 'gas-tank',
  crane_base: 'crane-base', fish_stall: 'fish-stall', ice_box: 'ice-box',
  warehouse: 'warehouse', press: 'press', pipes: 'pipes', beams: 'beams',
  scrap: 'scrap', workbench: 'workbench', conveyor: 'conveyor', wagon: 'wagon',
  neon_shop: 'neon-shop', neon_sign: 'neon-sign', speakers: 'speakers',
  booth: 'booth', rope: 'rope', garage: 'garage', tyres: 'tyres',
};
const CUT_FALLBACK = new Set(['warehouse', 'neon_shop', 'stilt_shack', 'garage', 'press', 'crane_base', 'wagon', 'phone_box', 'neon_sign', 'shelf']);
const BIG_SHADOW = new Set(['van', 'car', 'wreck', 'sedan', 'warehouse', 'neon_shop', 'stilt_shack', 'garage', 'press', 'wagon', 'conveyor', 'rusty_boat']);
function artName(m, t, d) {
  if ((t.__cut > 0) && CUT_FALLBACK.has(d)) return null;
  const inf = tileInfo(t), h = hash(inf.x, inf.y, 7);
  if (d === 'van' || d === 'car') return PA.vehicleArt(t, h);
  if (d === 'sedan') return PA.sedanArt(t, h);
  if (d === 'wreck') return 'truck-wreck';
  if (d === 'crate') return PA.crateArt(Math.floor(hash(inf.x, inf.y, 2) * 3), h);
  if (d === 'barrier') return (m && m.backdrop) ? 'barrier-yellow' : (h < 0.5 ? 'barrier-yellow' : 'barrier-red');
  if (d === 'barrel') return 'barrel-red';
  if (d === 'barrelWreck') return 'barrel-wreck';
  if (d === 'desk' && !(t.hue === 'cafe' || t.hue === 'club' || t.hue === 'shop')) return 'desk';
  if (d === 'shelf') return 'shelf';
  return DIRECT_ART[d] || null;
}
function paintArt(g, m, t, d, sx, sy, z, now) {
  if (d === 'burn') {
    // drawn every frame (live flames): a cheap ellipse shadow, no blur
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.ellipse(sx, sy + 1.5 * z, 8 * z, 4 * z, 0, 0, Math.PI * 2); g.fill();
    if (!PA.blit(g, m, 'barrel-burn', sx, sy, z, 0)) return false;
    drawBarrel(g, sx, sy, z, 'flames', now); return true;
  }
  if (d === 'lamp') return !(t.__cut > 0) && drawLampArt(g, m, sx, sy, z, now);
  if (d === 'boat') return drawBoatArt(g, m, t, sx, sy, z, now);
  if (d === 'bollard') {
    const im = PA.img(m, 'bollard'); if (!im) return false;
    const w = 10 * z, h = w * im.height / im.width;
    g.fillStyle = 'rgba(0,0,0,0.42)'; g.beginPath(); g.ellipse(sx, sy + 1.2 * z, 5 * z, 2.5 * z, 0, 0, Math.PI * 2); g.fill();
    g.drawImage(im, sx - w / 2, sy + 1.5 * z - h, w, h); return true;
  }
  const n = artName(m, t, d);
  if (!n) return false;
  return PA.blit(g, m, n, sx, sy, z, BIG_SHADOW.has(d) ? 0.7 : 0.5);
}

// ---------- scenery (not gameplay): border fences, bollards, backdrop ----------
function buildScenery(m, p) {
  const s = [];
  const rooms = Object.values(p.rooms);
  const Q0 = Math.round(canalQX(m) + 0.5);
  const hasCol0Land = Q0 <= 0;
  const TH = themeOf(m);
  if (TH.perimeter === 'none') {
    if (hasCanal(m)) for (let y = 1; y < m.h; y += 3) s.push({ kind: 'bollard', x: canalQX(m) + 0.28, y: y + 0.2, depth: canalQX(m) + 0.28 + y });
    return s;
  }
  const gate = m.flavour === 'docklands' || m.flavour === 'tutorial';
  for (let x = Math.max(0, Q0 + 1); x < m.w; x++) {
    if (rooms.some((r) => r.y0 <= 0 && x >= r.x0 && x <= r.x1)) continue;
    s.push({ kind: 'fence', x, y: -0.6, alongY: false, depth: -10 });
  }
  for (let y = 0; y < m.h; y++) {
    if (rooms.some((r) => y >= r.y0 && y <= r.y1 && r.x1 >= m.w - 1)) continue;
    s.push({ kind: 'fence', x: m.w - 0.4, y, alongY: true, depth: m.w + y + 0.06 });
  }
  for (let x = Math.max(0, Q0 + 1); x < m.w; x++) {
    if (rooms.some((r) => x >= r.x0 && x <= r.x1 && r.y1 >= m.h - 1)) continue;
    if (gate && (x === 6 || x === 7)) continue; // open gate
    s.push({ kind: 'fence', x, y: m.h - 0.4, alongY: false, depth: x + m.h + 0.06 });
  }
  if (hasCanal(m)) for (let y = 1; y < m.h; y += 3) s.push({ kind: 'bollard', x: canalQX(m) + 0.28, y: y + 0.2, depth: canalQX(m) + 0.28 + y });
  void hasCol0Land;
  return s;
}

export function drawScenery(g, sp, z, now) {
  const p = toWorld(sp.x, sp.y);
  const sx = p.x * z, sy = p.y * z;
  if (sp.kind === 'fence') cached(g, sp, 'f', sx, sy, z, HX + 6, 30 + HY + 8, TW + 12, 30 + 2 * HY + 14, (cg, x, y, k) => drawFence(cg, null, x, y, k, sp.alongY));
  else if (sp.kind === 'bollard' && bollardArt(g, sp, sx, sy, z)) { /* painted */ }
  else if (sp.kind === 'bollard') {
    const pal = palOf('#3a3a3c', 1, 0.75, 0.55);
    box(g, sx, sy, z, -0.08, -0.08, 0.08, 0.08, 0, 5, pal);
    const c = P(sx, sy, z, 0, 0, 5);
    g.fillStyle = '#2a2a2c'; g.beginPath(); g.ellipse(c[0], c[1], 5 * z, 2.5 * z, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#c8a030'; g.fillRect(c[0] - 4 * z, c[1] + 2 * z, 8 * z, 1.1 * z);
  }
}
export function sceneryOf(m) { return prepMap(m).scenery; }
function bollardArt(g, sp, sx, sy, z) {
  const m = FX.current();
  if (!m || !PA.has(m) || !prepMap(m).scenery.includes(sp)) return false;
  const d = PA.def(m, 'bollard'), im = PA.img(m, 'bollard');
  if (!d || !im) return false;
  const w = d.w * z, h = w * im.height / im.width;
  g.fillStyle = 'rgba(0,0,0,0.4)'; g.beginPath(); g.ellipse(sx, sy + 0.5 * z, 6 * z, 3 * z, 0, 0, Math.PI * 2); g.fill();
  g.drawImage(im, sx - w / 2, sy + d.dy * z - h, w, h);
  return true;
}

// Distant crane, stacked boxes and the far canal bank. Drawn behind everything.
const BACK = new WeakMap();
// v0.24.5 split in two: the big static picture is blitted once into the battle's cached ground layer
// (opts.lights === false), and only the blinking crane lights are drawn live every frame (opts.blit === false).
export function drawBackdrop(g, m, z, now, opts = {}) {
  if (m && m.backdrop) return; // the painted image is the whole background
  let bc = BACK.get(m);
  if (!bc) {
    const bk = bakeYard(m);
    const K = 1.0, minX = bk.minX, minY = bk.minY - 240, w = bk.w, h = bk.h * 0.75 + 240;
    const cv = document.createElement('canvas'); cv.width = Math.ceil(w * K); cv.height = Math.ceil(h * K);
    const cg = cv.getContext('2d');
    paintBackdrop(cg, m, K, -minX * K, -minY * K);
    bc = { cv, minX, minY, w, h };
    BACK.set(m, bc);
  }
  if (opts.blit !== false) g.drawImage(bc.cv, bc.minX * z, bc.minY * z, bc.w * z, bc.h * z);
  if (opts.lights === false || themeOf(m).backdrop !== 'docks') return;
  // crane warning lights blink
  const blink = (Math.floor((now || 0) / 700) % 2) ? 0.95 : 0.2;
  const p = toWorld(4, -3.55);
  g.fillStyle = `rgba(255,50,40,${blink})`;
  for (const dx of [6.5, -4.8]) {
    const lp = P(p.x * z, p.y * z, z, dx, 0, 172);
    g.beginPath(); g.arc(lp[0], lp[1], 2.2 * z, 0, Math.PI * 2); g.fill();
  }
}
function paintBackdrop(g, m, z, offX, offY) {
  g.translate(offX, offY);
  const bd = themeOf(m).backdrop;
  if (bd !== 'docks') { paintThemeBackdrop(g, m, z, bd); return; }
  const now = 0;
  const dark = (k) => palOf('#2c3036', 0.9 * k, 0.65 * k, 0.5 * k);
  // far stacks beyond the north fence
  const r = rng(4242);
  for (let x = 3; x < m.w + 2; x++) {
    const n = 1 + Math.floor(r() * 3);
    const hueKeys = Object.keys(HUES);
    for (const dy of [-4.4, -3.3]) {
      if (r() < 0.4) continue;
      const p = toWorld(x, dy);
      for (let k = 0; k < n; k++) {
        const c = hex2(HUES[hueKeys[Math.floor(r() * hueKeys.length)]]);
        const pal = { t: rgb(c, 0.3), r: rgb(c, 0.2), l: rgb(c, 0.14) };
        box(g, p.x * z, p.y * z, z, -0.5, -0.45, 0.5, 0.45, k * 22, k * 22 + 21.4, pal);
      }
    }
  }
  // gantry crane
  const legs = [[5, -4.5], [5, -2.6], [9, -4.5], [9, -2.6]];
  const steel = { t: '#3a3230', r: '#2a2422', l: '#1e1a18' };
  for (const [x, y] of legs) {
    const p = toWorld(x, y);
    box(g, p.x * z, p.y * z, z, -0.12, -0.12, 0.12, 0.12, 0, 150, steel);
  }
  for (const y of [-4.5, -2.6]) {
    const p = toWorld(7, y);
    box(g, p.x * z, p.y * z, z, -2.2, -0.15, 2.2, 0.15, 150, 160, steel);
  }
  {
    const p = toWorld(4, -3.55);
    box(g, p.x * z, p.y * z, z, -5, -1.05, 6.6, 1.05, 160, 170, { t: '#4a3630', r: '#3a2a24', l: '#2a1e1a' });
    const blink = (Math.floor((now || 0) / 700) % 2) ? 0.95 : 0.25;
    const lp = P(p.x * z, p.y * z, z, 6.5, 0, 172);
    g.fillStyle = `rgba(255,50,40,${blink})`; g.beginPath(); g.arc(lp[0], lp[1], 2.2 * z, 0, Math.PI * 2); g.fill();
    const lp2 = P(p.x * z, p.y * z, z, -4.8, 0, 172);
    g.beginPath(); g.arc(lp2[0], lp2[1], 2.2 * z, 0, Math.PI * 2); g.fill();
  }
  // far canal bank warehouses with a few lit windows
  if (hasCanal(m)) for (let y = -3; y < m.h + 3; y += 4) {
    const p = toWorld(-5.3, y + 1.5);
    const f = box(g, p.x * z, p.y * z, z, -0.6, -2, 0.6, 2, 0, 46 + hash(y, 1) * 22, dark(1));
    onFace(g, f.R, () => {
      for (let i = 0; i < 6; i++) for (let k = 0; k < 2; k++) {
        if (hash(i, k, y) < 0.7) continue;
        g.fillStyle = 'rgba(255,200,110,0.55)'; g.fillRect(0.08 + i * 0.15, 0.25 + k * 0.3, 0.07, 0.1);
      }
      corrugate(g, 16, 0, 1, 0.5);
    });
  }
}

// Location backdrops beyond the playable edge: city skyline, bayou trees, factory chimneys, estate rooftops.
function paintThemeBackdrop(g, m, z, bd) {
  const r = rng(777 + m.w * 13 + m.h);
  const spots = [];
  for (let x = -2; x < m.w + 3; x += 1.6) spots.push([x, -4.2 - r() * 1.6]);
  for (let y = -1; y < m.h + 3; y += 1.6) spots.push([-4.2 - r() * 1.6, y]);
  spots.sort((a, b) => (a[0] + a[1]) - (b[0] + b[1]));
  const lit = (F, cols, rows, warm, p) => onFace(g, F, () => {
    for (let i = 0; i < cols; i++) for (let k = 0; k < rows; k++) {
      if (r() > p) continue;
      g.fillStyle = warm ? `rgba(255,${180 + Math.floor(r() * 40)},110,${0.35 + r() * 0.3})` : `rgba(150,200,255,${0.25 + r() * 0.25})`;
      g.fillRect((i + 0.25) / cols, (k + 0.25) / rows, 0.45 / cols, 0.4 / rows);
    }
  });
  for (const [x, y] of spots) {
    const p = toWorld(x, y), sx = p.x * z, sy = p.y * z;
    if (bd === 'skyline') {
      const H = 70 + r() * 150, w = 0.6 + r() * 0.4;
      const k = 0.55 + r() * 0.25;
      const f = box(g, sx, sy, z, -w, -w, w, w, 0, H, { t: rgb([40, 34, 52], k), r: rgb([30, 26, 40], k), l: rgb([22, 20, 30], k) });
      lit(f.L, 5, Math.round(H / 14), r() < 0.7, 0.35); lit(f.R, 5, Math.round(H / 14), true, 0.3);
      if (r() < 0.35) {
        const c = ['255,70,160', '70,220,255', '255,170,60'][Math.floor(r() * 3)];
        onFace(g, f.L, () => { g.fillStyle = `rgba(${c},0.85)`; g.fillRect(0.2, 0.08, 0.6, 0.03); g.fillStyle = `rgba(${c},0.25)`; g.fillRect(0.15, 0.04, 0.7, 0.11); });
      }
      if (r() < 0.3) box(g, sx, sy, z, -0.15, -0.15, 0.15, 0.15, H, H + 12, { t: '#2a2420', r: '#1e1a18', l: '#161210' });
    } else if (bd === 'trees') {
      const H = 50 + r() * 70;
      line(g, P(sx, sy, z, 0, 0, 0), P(sx, sy, z, 0, 0, H * 0.7), '#141410', 3 * z);
      for (let i = 0; i < 5; i++) {
        const c = P(sx, sy, z, (r() - 0.5) * 0.6, (r() - 0.5) * 0.4, H * (0.55 + i * 0.1));
        g.fillStyle = i % 2 ? '#141c14' : '#1a241a'; g.beginPath(); g.ellipse(c[0], c[1], (16 + r() * 10) * z, (8 + r() * 5) * z, 0, 0, Math.PI * 2); g.fill();
        // hanging moss
        g.strokeStyle = 'rgba(70,80,60,0.35)'; g.lineWidth = 0.8 * z;
        for (let k = 0; k < 4; k++) { const mx = c[0] + (r() - 0.5) * 24 * z; g.beginPath(); g.moveTo(mx, c[1]); g.lineTo(mx + (r() - 0.5) * 2 * z, c[1] + (8 + r() * 12) * z); g.stroke(); }
      }
      if (r() < 0.2) {
        const f = box(g, sx, sy, z, -0.5, -0.4, 0.5, 0.4, 6, 30, { t: '#2a2218', r: '#201a12', l: '#18140e' });
        lit(f.L, 2, 1, true, 0.6);
        for (const [dx, dy] of [[-0.45, 0.35], [0.45, 0.35]]) line(g, P(sx, sy, z, dx, dy, 0), P(sx, sy, z, dx, dy, 6), '#1a140e', 1.4 * z);
      }
    } else if (bd === 'chimneys') {
      const H = 40 + r() * 60;
      const f = box(g, sx, sy, z, -0.75, -0.7, 0.75, 0.7, 0, H, { t: '#2c2a28', r: '#22201e', l: '#1a1816' });
      onFace(g, f.L, () => corrugate(g, 14, 0, 1, 0.5));
      lit(f.R, 6, 2, true, 0.25);
      // sawtooth roof
      for (let k = 0; k < 3; k++) fillPts(g, [P(sx, sy, z, -0.75 + k * 0.5, -0.7, H), P(sx, sy, z, -0.75 + k * 0.5, 0.7, H), P(sx, sy, z, -0.25 + k * 0.5, 0.7, H + 12), P(sx, sy, z, -0.25 + k * 0.5, -0.7, H + 12)], k % 2 ? '#26221e' : '#302a24');
      if (r() < 0.45) {
        const CH = H + 70 + r() * 70;
        box(g, sx, sy, z, -0.12, -0.12, 0.12, 0.12, H, CH, { t: '#3a2c26', r: '#2c221e', l: '#201916' });
        const tp = P(sx, sy, z, 0, 0, CH);
        for (let k = 0; k < 5; k++) { g.fillStyle = `rgba(70,64,60,${0.25 - k * 0.04})`; g.beginPath(); g.arc(tp[0] + k * 9 * z, tp[1] - k * 7 * z, (6 + k * 3) * z, 0, Math.PI * 2); g.fill(); }
        g.fillStyle = 'rgba(255,50,40,0.85)'; g.beginPath(); g.arc(tp[0], tp[1] + 3 * z, 1.6 * z, 0, Math.PI * 2); g.fill();
        const gl = g.createRadialGradient(tp[0], tp[1] + 30 * z, 0, tp[0], tp[1] + 30 * z, 50 * z);
        gl.addColorStop(0, 'rgba(255,120,40,0.08)'); gl.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = gl; g.fillRect(tp[0] - 50 * z, tp[1] - 20 * z, 100 * z, 100 * z);
      }
    } else if (bd === 'rooftops') {
      if (r() < 0.12) {
        const H = 160 + r() * 60;
        const f = box(g, sx, sy, z, -0.7, -0.7, 0.7, 0.7, 0, H, { t: '#2a2c32', r: '#202228', l: '#181a20' });
        lit(f.L, 6, Math.round(H / 12), true, 0.3); lit(f.R, 6, Math.round(H / 12), true, 0.25);
        continue;
      }
      const H = 34 + r() * 14;
      const f = box(g, sx, sy, z, -0.8, -0.55, 0.8, 0.55, 0, H, { t: '#3a2a24', r: '#2e221e', l: '#241a16' });
      lit(f.L, 4, 2, true, 0.4);
      fillPts(g, [P(sx, sy, z, -0.8, -0.55, H), P(sx, sy, z, 0.8, -0.55, H), P(sx, sy, z, 0.8, 0, H + 16), P(sx, sy, z, -0.8, 0, H + 16)], '#22242a');
      fillPts(g, [P(sx, sy, z, -0.8, 0, H + 16), P(sx, sy, z, 0.8, 0, H + 16), P(sx, sy, z, 0.8, 0.55, H), P(sx, sy, z, -0.8, 0.55, H)], '#2c2e34');
      box(g, sx, sy, z, 0.3, -0.1, 0.45, 0.05, H + 8, H + 24, { t: '#4a3026', r: '#3a241e', l: '#2a1a16' });
    }
  }
}

const FOG = { cv: null, step: -1, key: '' };
// v0.27.0: shared deterministic storm/wind state (used by weather overlay, wet tarmac, and unit rim light)
export function stormState(m, now) {
  const env = (m && m.env) || {};
  const indoor = isIndoor(m);
  const rain = !indoor && env.weather === 'rain';
  const storm = !indoor && (env.weather === 'rain' || (env.time === 'night' && env.weather !== 'fog'));
  const t = (now || 0) / 1000;
  // Smooth periodic wind gusts every ~11s
  const gust = storm ? Math.pow(Math.max(0, Math.sin(t * 0.56) * Math.sin(t * 0.23 + 0.9)), 2) : 0;
  const wind = (rain ? 0.30 : 0.22) + (rain ? 0.36 : 0.18) * gust;
  // Periodic double-pulse lightning flash on rainy/stormy night maps (every ~18s, never spammy)
  let flash = 0, thunderEpoch = -1, thunderDue = false;
  if (storm && (rain || env.time === 'night')) {
    const period = rain ? 17.5 : 24.0;
    const ep = Math.floor(t / period);
    const local = t - ep * period;
    const strikeAt = 2.5 + hash(ep, 91) * 4.5;
    const dt = local - strikeAt;
    if (dt >= 0 && dt < 0.42) {
      // Crisp double-pulse sky flash
      const p1 = dt < 0.11 ? Math.sin((dt / 0.11) * Math.PI) : 0;
      const p2 = dt > 0.16 && dt < 0.38 ? Math.sin(((dt - 0.16) / 0.22) * Math.PI) * 0.72 : 0;
      flash = Math.max(p1, p2) * (rain ? 1.0 : 0.65);
    }
    if (dt >= 0.55 && dt < 1.15) { thunderEpoch = ep; thunderDue = true; }
  }
  return { rain, storm, wind, gust, flash, thunderEpoch, thunderDue };
}

// Weather and time-of-day overlay in screen space (purely visual).
export function drawWeather(g, w, h, m, now, cssTint = false) {
  const env = (m && m.env) || {};
  if (LIVE.m === m && LIVE.T) FX.drawOver(g, m, prepMap(m), LIVE.T, LIVE.z, now, w, h);
  const tint = env.time === 'night' ? NIGHT_TINT : 0;
  if (tint && !cssTint) { g.fillStyle = 'rgba(4,6,14,0.16)'; g.fillRect(0, 0, w, h); }
  const rainCol = cssTint && tint ? [185, 208, 238].map((v, i) => Math.min(255, Math.round((v - [4, 6, 14][i] * tint) / (1 - tint)))).join(',') : '185,208,238';
  const st = stormState(m, now);
  const t = (now || 0) / 1000, k = Math.max(1, w / 900);

  // Rolling layered mist/fog (cached at 1/8 res, <0.2ms/frame) — thick on fog maps, subtle ground mist on rain/night maps
  if (!isIndoor(m) && (env.weather === 'fog' || st.storm)) {
    const isFog = env.weather === 'fog';
    const F = FOG.cv || (FOG.cv = document.createElement('canvas'));
    const fw = Math.max(8, Math.ceil(w / 8)), fh = Math.max(8, Math.ceil(h / 8)), step = Math.floor(t * 8);
    const fkey = `${isFog ? 'f' : 'm'}|${fw}x${fh}`;
    if (F.width !== fw || F.height !== fh || FOG.step !== step || FOG.key !== fkey) {
      F.width = fw; F.height = fh; FOG.step = step; FOG.key = fkey;
      const fg = F.getContext('2d');
      fg.clearRect(0, 0, fw, fh);
      if (isFog) { fg.fillStyle = 'rgba(60,76,70,0.06)'; fg.fillRect(0, 0, fw, fh); }
      const spBack = radialSprite(isFog ? 'fog' : 'mistB', [[0, isFog ? 'rgba(115,136,128,0.085)' : 'rgba(120,145,175,0.042)'], [1, 'rgba(115,136,128,0)']]);
      const spFore = radialSprite(isFog ? 'fogF' : 'mistF', [[0, isFog ? 'rgba(140,162,154,0.065)' : 'rgba(155,180,210,0.032)'], [1, 'rgba(140,162,154,0)']]);
      const drift = 1 + st.gust * 2.2;
      for (let i = 0; i < (isFog ? 5 : 3); i++) {
        const x = ((hash(i, 7) * fw + t * (1.6 + i * 0.7) * drift) % (fw * 1.7)) - fw * 0.35;
        const y = fh * (isFog ? (0.20 + 0.16 * i) : (0.58 + 0.14 * i));
        const R = fw * (isFog ? 0.46 : 0.42);
        fg.drawImage(i % 2 ? spFore : spBack, x - R, y - R * 0.75, R * 2, R * 1.5);
      }
    }
    g.save();
    g.imageSmoothingEnabled = true;
    g.drawImage(F, 0, 0, w, h);
    g.restore();
  }

  if (st.storm) {
    const heavy = st.rain;
    const wind = st.wind;
    const surge = 1 + st.gust * 0.35;
    g.save(); g.lineCap = 'round';
    // v0.27.0: 3-depth wind-angled rain (far mist-streaks, mid streaks, near crisp fast drops)
    const layers = heavy
      ? [[130, 0.11, 10, 620, 0.75], [85, 0.19, 20, 960, 1.05], [34, 0.27, 30, 1340, 1.35]]
      : [[64, 0.08, 10, 580, 0.75], [30, 0.14, 19, 920, 1.05], [12, 0.19, 26, 1220, 1.25]];
    for (const [n, al, len, sp, lw] of layers) {
      g.strokeStyle = `rgba(${rainCol},${Math.min(0.45, al * (1 + st.flash * 0.65))})`;
      g.lineWidth = lw * k;
      g.beginPath();
      const dx = -len * wind * k, dy = len * k;
      for (let i = 0; i < n; i++) {
        const sx = ((hash(i, len, 1) * w - t * (sp * wind * 0.45 * surge) * k) % w + w) % w;
        const sy = (hash(i, len, 2) * h + t * (sp * surge + hash(i, 3) * 240) * k) % h;
        g.moveTo(sx, sy); g.lineTo(sx + dx, sy + dy);
      }
      g.stroke();
    }
    // Crisp white ground-impact splashes & micro-ripples on painted-backdrop maps (and extra sparkle on iso maps)
    const nSplashes = heavy ? 28 : 14;
    g.lineWidth = 0.85 * k;
    for (let i = 0; i < nSplashes; i++) {
      const cyc = t * (heavy ? 3.4 : 2.3) + i * 0.41, n = Math.floor(cyc), f = cyc - n;
      const sx = hash(i, n, 81) * w;
      const sy = h * (0.28 + hash(i, n, 82) * 0.66);
      const a = (1 - f) * (heavy ? 0.34 : 0.22) * (1 + st.flash * 0.5);
      // Expanding splash ring
      g.strokeStyle = `rgba(215,232,250,${a * 0.7})`;
      g.beginPath(); g.ellipse(sx, sy, (1.2 + f * 6.5) * k, (0.5 + f * 2.4) * k, 0, 0, Math.PI * 2); g.stroke();
      // Tiny V-shaped droplet crown in first 35% of impact
      if (f < 0.35) {
        const fk = f / 0.35, up = (1 - fk) * 4.5 * k, spx = (1.5 + fk * 3.0) * k;
        g.strokeStyle = `rgba(235,245,255,${a})`;
        g.beginPath();
        g.moveTo(sx - spx, sy - up); g.lineTo(sx, sy); g.lineTo(sx + spx, sy - up * 0.85);
        g.stroke();
      }
    }
    // Wind-blown street debris (tumbling dark scrap paper / leaves) during gusts
    if (st.gust > 0.12 || heavy) {
      const nd = heavy ? 12 : 6;
      const dAlpha = Math.min(0.55, 0.18 + st.gust * 0.45);
      for (let i = 0; i < nd; i++) {
        const spx = (160 + hash(i, 71) * 190) * (0.55 + st.gust * 1.15);
        const px = ((hash(i, 72) * w - t * spx * k) % (w + 40) + w + 40) % (w + 40) - 20;
        const py = ((hash(i, 73) * h + Math.sin(t * 2.6 + i * 1.9) * 18 * k + t * 28 * k) % h);
        const ang = t * (4 + hash(i, 74) * 5) + i;
        const sz = (1.8 + hash(i, 75) * 2.4) * k;
        g.save();
        g.translate(px, py); g.rotate(ang);
        g.fillStyle = i % 3 === 0 ? `rgba(175,182,190,${dAlpha * 0.7})` : `rgba(22,26,32,${dAlpha})`;
        g.fillRect(-sz, -sz * 0.45, sz * 2, sz * 0.9);
        g.restore();
      }
    }
    // Double-pulse lightning sky flash + distant cloud glow
    if (st.flash > 0.01) {
      g.globalCompositeOperation = 'lighter';
      const glow = radialSprite('lflash', [[0, 'rgba(205,228,255,0.42)'], [0.55, 'rgba(150,185,235,0.16)'], [1, 'rgba(120,160,220,0)']]);
      g.globalAlpha = st.flash;
      g.drawImage(glow, w * 0.12, -h * 0.35, w * 0.76, h * 0.95);
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = `rgba(205,225,255,${st.flash * 0.20})`;
      g.fillRect(0, 0, w, h);
    }
    g.restore();
  }
}

// ---------- baked ground ----------
const BAKE = new WeakMap();
const S = 1.6, MARGIN = 5;

function footprints(t) {
  const out = footprints0(t);
  return t.dir === 'S' ? out.map(([a, b, c, d, h]) => [b, a, d, c, h]) : out;
}
function footprints0(t) {
  const d = t.decor;
  const out = [];
  if (d === 'container') out.push([-0.5, -0.44, 0.5, 0.44, t.stack >= 2 ? CONT_H * 2 + 0.8 : CONT_H]);
  else if (d === 'wall') {
    const c = tileInfo(t).conn || {}; const H = t.cut ? 10 : 40, th = 0.09;
    out.push([-th, -th, th, th, H]);
    if (c.N) out.push([-th, -0.5, th, 0, H]); if (c.S) out.push([-th, 0, th, 0.5, H]);
    if (c.W) out.push([-0.5, -th, 0, th, H]); if (c.E) out.push([0, -th, 0.5, th, H]);
  } else if (d === 'van' || d === 'wreck' || d === 'car') out.push([-0.42, -0.34, 1.42, 0.34, 18]);
  else if (d === 'barrier') out.push([-0.44, -0.18, 0.44, 0.18, 12]);
  else if (d === 'crate') out.push([-0.36, -0.32, 0.36, 0.32, 15]);
  else if (d === 'barrel' || d === 'burn' || d === 'barrelWreck') out.push([-0.13, -0.13, 0.13, 0.13, 12]);
  else if (d === 'desk') out.push([-0.4, -0.24, 0.4, 0.24, 8]);
  else if (d === 'shelf') out.push([-0.4, -0.16, 0.4, 0.16, 22]);
  else if (d === 'lamp') out.push([-0.04, -0.04, 0.04, 0.04, 54]);
  else if (d === 'fence') out.push([-0.04, -0.04, 0.04, 0.04, 30]);
  else if (d && !t.sub && hasPackArt(d)) out.push(...packFootprint(t));
  return out;
}

// v0.27.6 cached multi-octave procedural height/noise + directional normal-map relief texture (0ms/frame at runtime).
const RELIEF_CACHE = new Map();
function reliefNoiseTile(n = 256, seed = 99, wet = true) {
  const key = `${n}|${seed}|${wet ? 1 : 0}`;
  const hit = RELIEF_CACHE.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d');
  const im = g.createImageData(n, n);
  const h = new Float32Array(n * n);
  // Seamless periodic grid value-noise helper (power-of-two friendly)
  const valGrid = (sz, k) => {
    const a = new Float32Array(sz * sz);
    const rr = rng(seed + k * 7919);
    for (let i = 0; i < a.length; i++) a[i] = rr();
    return a;
  };
  const sample = (grid, sz, x, y) => {
    const gx = (x / n) * sz, gy = (y / n) * sz;
    const x0 = Math.floor(gx) % sz, y0 = Math.floor(gy) % sz;
    const x1 = (x0 + 1) % sz, y1 = (y0 + 1) % sz;
    const fx = gx - Math.floor(gx), fy = gy - Math.floor(gy);
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = grid[y0 * sz + x0], b = grid[y0 * sz + x1];
    const c0 = grid[y1 * sz + x0], d = grid[y1 * sz + x1];
    return (a + (b - a) * ux) * (1 - uy) + (c0 + (d - c0) * ux) * uy;
  };
  const gCoarse = valGrid(8, 1);   // coarse asphalt undulation
  const gMed = valGrid(32, 2);     // medium gravel / aggregate clumps
  const gFine = valGrid(128, 3);   // fine micro-pitting
  const rr = rng(seed + 31337);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const coarse = sample(gCoarse, 8, x, y);
      const med = sample(gMed, 32, x, y);
      const fine = sample(gFine, 128, x, y);
      const pit = rr();
      // Sharp micro-pits on the lowest 8% of fine noise
      const crackDip = fine < 0.16 ? -0.35 * (0.16 - fine) / 0.16 : 0;
      h[y * n + x] = coarse * 0.42 + med * 0.32 + fine * 0.18 + pit * 0.08 + crackDip;
    }
  }
  // Directional relief / Sobel bevel shading lit from street-lamp direction (-0.65, -0.76)
  const lx = -0.65, ly = -0.76;
  const d = im.data;
  for (let y = 0; y < n; y++) {
    const ym = (y - 1 + n) % n, yp = (y + 1) % n;
    for (let x = 0; x < n; x++) {
      const xm = (x - 1 + n) % n, xp = (x + 1) % n;
      const hx = h[y * n + xp] - h[y * n + xm];
      const hy = h[yp * n + x] - h[ym * n + x];
      const slope = hx * lx + hy * ly;
      const undul = (h[y * n + x] - 0.5) * 0.35;
      const relief = slope * 4.6 + undul;
      const idx = (y * n + x) * 4;
      if (relief >= 0) {
        // Cool wet specular catch on upward-facing aggregate ridges
        d[idx] = wet ? 214 : 235;
        d[idx + 1] = wet ? 228 : 232;
        d[idx + 2] = wet ? 245 : 224;
        d[idx + 3] = Math.min(115, Math.floor(Math.pow(Math.min(1, relief), 1.15) * (wet ? 96 : 74)));
      } else {
        // Recessed micro-shadow inside pits, cracks, and aggregate troughs
        d[idx] = 8;
        d[idx + 1] = 10;
        d[idx + 2] = 14;
        d[idx + 3] = Math.min(140, Math.floor(Math.pow(Math.min(1, -relief), 1.1) * 124));
      }
    }
  }
  g.putImageData(im, 0, 0);
  RELIEF_CACHE.set(key, c);
  return c;
}
function noiseTile(n = 256) { return reliefNoiseTile(n, 99, true); }

// West canal: the number of leading columns that are water in every row (Docklands: 3).
// Maps without one get the canal just beyond their west edge, so the yard always sits on a quay.
const WCELLS = new WeakMap();
function waterCells(m) {
  let c = WCELLS.get(m);
  if (c) return c;
  c = [];
  const QX = canalQX(m);
  if (QX > 0) for (let ty = -4; ty < m.h + 4; ty++) for (let tx = -3; tx <= Math.floor(QX); tx++) c.push([tx, ty]);
  for (let ty = 0; ty < m.h; ty++) for (let tx = Math.max(0, Math.round(QX + 0.5)); tx < m.w; tx++) if (m.tiles[ty][tx].t === 'water') c.push([tx, ty]);
  WCELLS.set(m, c);
  return c;
}
export function canalQX(m) {
  let n = 0;
  for (let x = 0; x < m.w; x++) {
    let all = true;
    for (let y = 0; y < m.h; y++) if (m.tiles[y][x].t !== 'water') { all = false; break; }
    if (!all) break;
    n++;
  }
  return n ? n - 0.5 : -MARGIN - 0.5; // no canal: land runs right out to the edge of the scene
}
export function hasCanal(m) { return canalQX(m) > 0; }
export function themeOf(m) { return THEMES[(m && m.theme) || 'docklands'] || THEMES.docklands; }

// ---------- location ground ----------
const GROUND_RGB = {
  edge: [74, 72, 67], shed: [48, 50, 49], water: [12, 30, 38], asphalt: [40, 40, 44], pavement: [74, 74, 76],
  grass: [42, 58, 36], mud: [58, 48, 34], boardwalk: [14, 24, 26], rail: [54, 50, 46], grate: [30, 34, 38],
  factory: [62, 68, 62], dirt: [70, 62, 50],
};
const INTERIOR_RGB = { club: [30, 24, 36], shop: [112, 112, 104], house: [88, 66, 48], shack: [74, 56, 40], works: [70, 74, 78] };
function groundRGB(kind, t, th) {
  if (kind === 'out') return th.out;
  if (kind === 'interior' && t && INTERIOR_RGB[t.ghue || t.hue]) return INTERIOR_RGB[t.ghue || t.hue];
  if (kind === 'door' || kind === 'interior') return [64, 62, 58];
  if (kind === 'yard') return th.yard;
  return GROUND_RGB[kind] || th.yard;
}
function groundDetail(g, m, r0, Q0, M) {
  const r = rng(5150 + m.w * 31 + m.h);
  const at = (x, y) => (x >= 0 && y >= 0 && x < m.w && y < m.h ? m.tiles[y][x] : null);
  const same = (x, y, t) => { const n = at(x, y); return n && n.t === t.t && (n.hue || '') === (t.hue || ''); };
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const t = m.tiles[y][x], k = t.t, x0 = x - 0.5, y0 = y - 0.5;
    if (k === 'grass') {
      for (let i = 0; i < 14; i++) { g.strokeStyle = r() < 0.5 ? 'rgba(90,120,60,0.35)' : 'rgba(10,20,8,0.35)'; g.lineWidth = 0.025; const px = x0 + r(), py = y0 + r(); g.beginPath(); g.moveTo(px, py); g.lineTo(px + 0.03, py - 0.08); g.stroke(); }
      if (r() < 0.15) { g.fillStyle = 'rgba(200,190,120,0.25)'; g.beginPath(); g.arc(x0 + r(), y0 + r(), 0.03, 0, 7); g.fill(); }
    } else if (k === 'mud') {
      for (let i = 0; i < 4; i++) {
        const px = x0 + r(), py = y0 + r(), rad = 0.1 + r() * 0.25;
        const gr = g.createRadialGradient(px, py, 0, px, py, rad);
        gr.addColorStop(0, r() < 0.5 ? 'rgba(20,16,10,0.45)' : 'rgba(120,110,80,0.18)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(px, py, rad, 0, 7); g.fill();
      }
      if (r() < 0.3) { g.fillStyle = 'rgba(130,140,150,0.12)'; g.beginPath(); g.ellipse(x0 + r(), y0 + r(), 0.25, 0.12, r() * 3, 0, 7); g.fill(); }
    } else if (k === 'boardwalk') {
      const alongY = (same(x, y - 1, t) || same(x, y + 1, t)) && !(same(x - 1, y, t) || same(x + 1, y, t));
      for (let i = 0; i < 6; i++) {
        g.fillStyle = `rgb(${92 + ((i * 37 + x * 13 + y * 7) % 20)},${70 + ((i * 11 + x) % 14)},${46})`;
        if (alongY) g.fillRect(x0 + 0.02, y0 + i / 6 + 0.015, 0.96, 1 / 6 - 0.03); else g.fillRect(x0 + i / 6 + 0.015, y0 + 0.02, 1 / 6 - 0.03, 0.96);
      }
      g.fillStyle = 'rgba(0,0,0,0.25)'; if (alongY) g.fillRect(x0 + 0.02, y0, 0.06, 1); else g.fillRect(x0, y0 + 0.02, 1, 0.06);
      g.fillStyle = '#2a2016'; for (const [px, py] of [[x0 + 0.04, y0 + 0.04], [x0 + 0.88, y0 + 0.88]]) g.fillRect(px, py, 0.08, 0.08);
    } else if (k === 'rail') {
      const alongY = (same(x, y - 1, t) || same(x, y + 1, t)) && !(same(x - 1, y, t) || same(x + 1, y, t));
      for (let i = 0; i < 30; i++) { g.fillStyle = r() < 0.5 ? 'rgba(120,112,100,0.35)' : 'rgba(10,10,10,0.35)'; g.fillRect(x0 + r(), y0 + r(), 0.035, 0.035); }
      g.fillStyle = '#3a2a1e';
      for (let i = 0; i < 4; i++) { const u = (i + 0.5) / 4 - 0.06; if (alongY) g.fillRect(x0 + 0.08, y0 + u, 0.84, 0.12); else g.fillRect(x0 + u, y0 + 0.08, 0.12, 0.84); }
      for (const v of [0.3, 0.7]) { g.fillStyle = '#7a7c80'; if (alongY) g.fillRect(x0 + v - 0.03, y0, 0.06, 1); else g.fillRect(x0, y0 + v - 0.03, 1, 0.06); g.fillStyle = 'rgba(255,240,220,0.35)'; if (alongY) g.fillRect(x0 + v - 0.01, y0, 0.015, 1); else g.fillRect(x0, y0 + v - 0.01, 1, 0.015); }
    } else if (k === 'grate') {
      g.strokeStyle = 'rgba(120,130,140,0.35)'; g.lineWidth = 0.02;
      for (let i = 1; i < 8; i++) { g.beginPath(); g.moveTo(x0 + i / 8, y0); g.lineTo(x0 + i / 8, y0 + 1); g.moveTo(x0, y0 + i / 8); g.lineTo(x0 + 1, y0 + i / 8); g.stroke(); }
      g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(x0 + 0.1, y0 + 0.1, 0.8, 0.8);
      g.strokeStyle = 'rgba(120,130,140,0.25)'; for (let i = 1; i < 8; i++) { g.beginPath(); g.moveTo(x0 + 0.1 + i * 0.1, y0 + 0.1); g.lineTo(x0 + 0.1 + i * 0.1, y0 + 0.9); g.stroke(); }
      const edge = (nx, ny) => !same(nx, ny, t);
      g.fillStyle = 'rgba(210,170,40,0.7)';
      if (edge(x, y - 1)) g.fillRect(x0, y0, 1, 0.06); if (edge(x, y + 1)) g.fillRect(x0, y0 + 0.94, 1, 0.06);
      if (edge(x - 1, y)) g.fillRect(x0, y0, 0.06, 1); if (edge(x + 1, y)) g.fillRect(x0 + 0.94, y0, 0.06, 1);
    } else if (k === 'factory') {
      const edge = (nx, ny) => { const n = at(nx, ny); return n && n.t !== 'factory'; };
      g.fillStyle = 'rgba(210,170,40,0.55)';
      if (edge(x, y - 1)) g.fillRect(x0 + 0.05, y0 + 0.05, 0.9, 0.05); if (edge(x, y + 1)) g.fillRect(x0 + 0.05, y0 + 0.9, 0.9, 0.05);
      if (edge(x - 1, y)) g.fillRect(x0 + 0.05, y0 + 0.05, 0.05, 0.9); if (edge(x + 1, y)) g.fillRect(x0 + 0.9, y0 + 0.05, 0.05, 0.9);
      if (r() < 0.2) { g.fillStyle = 'rgba(10,10,10,0.35)'; g.beginPath(); g.arc(x0 + r(), y0 + r(), 0.12 + r() * 0.15, 0, 7); g.fill(); }
    } else if (k === 'dirt') {
      for (let i = 0; i < 24; i++) { g.fillStyle = r() < 0.5 ? 'rgba(140,128,110,0.3)' : 'rgba(20,16,12,0.3)'; g.fillRect(x0 + r(), y0 + r(), 0.03, 0.03); }
    } else if (k === 'pavement') {
      g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 0.02;
      g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y0 + 1); g.moveTo(x0, y); g.lineTo(x0 + 1, y); g.stroke();
      const kerb = (nx, ny) => { const n = at(nx, ny); return n && n.t === 'asphalt'; };
      g.fillStyle = 'rgba(170,168,160,0.6)';
      if (kerb(x, y - 1)) g.fillRect(x0, y0, 1, 0.08); if (kerb(x, y + 1)) g.fillRect(x0, y0 + 0.92, 1, 0.08);
      if (kerb(x - 1, y)) g.fillRect(x0, y0, 0.08, 1); if (kerb(x + 1, y)) g.fillRect(x0 + 0.92, y0, 0.08, 1);
    } else if (k === 'asphalt') {
      // dashed centre line where a road runs two tiles wide or more
      const ns = same(x, y - 1, t) && same(x, y + 1, t), ew = same(x - 1, y, t) && same(x + 1, y, t);
      if (ew && !ns && (y % 4 === 1)) { g.fillStyle = 'rgba(220,214,190,0.35)'; g.fillRect(x0 + 0.2, y + 0.46, 0.6, 0.08); }
      if (ns && !ew && (x % 4 === 1)) { g.fillStyle = 'rgba(220,214,190,0.35)'; g.fillRect(x + 0.46, y0 + 0.2, 0.08, 0.6); }
      if (r() < 0.3) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x0 + r() * 0.6, y0 + r() * 0.6, 0.3, 0.2); }
    } else if (k === 'interior' && INTERIOR_RGB[t.ghue || t.hue]) {
      const h = t.ghue || t.hue;
      if (h === 'club') { for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j + x + y) % 2 ? 'rgba(0,0,0,0.35)' : 'rgba(120,60,160,0.18)'; g.fillRect(x0 + i * 0.5, y0 + j * 0.5, 0.5, 0.5); } if (r() < 0.3) { g.fillStyle = 'rgba(255,80,170,0.12)'; g.beginPath(); g.arc(x0 + r(), y0 + r(), 0.3, 0, 7); g.fill(); } }
      else if (h === 'shop') { for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2) { g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x0 + i / 3, y0 + j / 3, 1 / 3, 1 / 3); } }
      else if (h === 'house' || h === 'shack') { g.fillStyle = 'rgba(0,0,0,0.28)'; for (let i = 1; i < (h === 'house' ? 6 : 4); i++) g.fillRect(x0, y0 + i / (h === 'house' ? 6 : 4), 1, 0.02); if (h === 'house' && (x + y) % 3 === 0) { g.fillStyle = 'rgba(120,40,30,0.25)'; g.fillRect(x0 + 0.15, y0 + 0.15, 0.7, 0.7); } }
      else if (h === 'works') { g.strokeStyle = 'rgba(200,210,220,0.12)'; g.lineWidth = 0.02; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { const cx = x0 + (i + 0.5) / 6, cy = y0 + (j + 0.5) / 6, d = (i + j) % 2 ? 0.05 : -0.05; g.beginPath(); g.moveTo(cx - 0.04, cy - d); g.lineTo(cx + 0.04, cy + d); g.stroke(); } }
      // walls darken the room edges
      g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x0, y0, 1, 1);
    }
  }
  void r0; void Q0; void M;
}

// `region` (v0.16): repaint only a window of the yard at a high scale for crisp close zoom. Same
// painting as the full bake, composed onto a root transform that maps full-bake px to the window.
export function bakeYard(m, region) {
  let bk = region ? null : BAKE.get(m);
  if (bk) return bk;
  const p = prepMap(m);
  const M = MARGIN;
  const minX = toWorld(-M, m.h - 1 + M).x - HX, maxX = toWorld(m.w - 1 + M, -M).x + HX;
  const minY = toWorld(-M, -M).y - HY, maxY = toWorld(m.w - 1 + M, m.h - 1 + M).y + HY;
  const W = Math.ceil((maxX - minX) * S), H = Math.ceil((maxY - minY) * S);
  const cv = document.createElement('canvas');
  if (region) { cv.width = region.W; cv.height = region.H; } else { cv.width = W; cv.height = H; }
  const g0 = cv.getContext('2d');
  const RT = region ? [region.Z / S, 0, 0, region.Z / S, (minX - region.x0) * region.Z, (minY - region.y0) * region.Z] : null;
  // proxy: every setTransform on the bake is composed with the root transform when painting a window
  const g = RT ? new Proxy(g0, {
    get(o, k) {
      if (k === 'setTransform') return (a, b, c, d, e, f) => { o.setTransform(...RT); if (typeof a === 'object') o.transform(a.a, a.b, a.c, a.d, a.e, a.f); else o.transform(a, b, c, d, e, f); };
      if (k === 'resetTransform') return () => o.setTransform(...RT);
      const v = o[k]; return typeof v === 'function' ? v.bind(o) : v;
    },
    set(o, k, v) { o[k] = v; return true; },
  }) : g0;
  if (RT) g.setTransform(1, 0, 0, 1, 0, 0);
  const GT = () => g.setTransform(HX * S, HY * S, -HX * S, HY * S, -minX * S, -minY * S);
  const SC = () => g.setTransform(S, 0, 0, S, -minX * S, -minY * S); // world coords
  const inMap = (x, y) => x >= 0 && y >= 0 && x < m.w && y < m.h;
  const r = rng(7331);
  const QX = canalQX(m); // canal / quay boundary (2.5 on the Docklands yard; off-scene when there is no canal)
  const Q0 = Math.round(QX + 0.5); // first land column
  const CANAL = QX > 0;
  const DOCK = m.flavour === 'docklands' || m.flavour === 'tutorial';
  const TH = themeOf(m), THID = m.theme || 'docklands';
  const HARD = new Set(['yard', 'edge', 'shed', 'asphalt', 'pavement', 'factory', 'door']);
  const tileT = (x, y) => (inMap(x, y) ? m.tiles[y][x].t : 'out');
  const hardAt = (x, y) => { const tt = tileT(Math.round(x), Math.round(y)); return tt === 'out' || HARD.has(tt); };
  const hardClip = () => {
    g.beginPath();
    for (let ty = -M; ty < m.h + M; ty++) for (let tx = Q0; tx < m.w + M; tx++) if (hardAt(tx, ty)) g.rect(tx - 0.5, ty - 0.5, 1.01, 1.01);
    g.clip();
  };

  g.fillStyle = '#101113'; g.fillRect(0, 0, W, H);
  GT();
  // --- water ---
  if (CANAL) {
    const wg = g.createLinearGradient(-M, 0, QX, 0);
    wg.addColorStop(0, '#0a171c'); wg.addColorStop(0.6, '#0d2129'); wg.addColorStop(1, '#0a1a20');
    g.fillStyle = wg; g.fillRect(-M - 1, -M - 1, QX + M + 1, m.h + 2 * M + 2);
    g.lineCap = 'round';
    for (let i = 0; i < 260; i++) {
      const x = -M + 1 + r() * (QX + M - 1), y = -M + r() * (m.h + 2 * M);
      g.strokeStyle = r() < 0.7 ? `rgba(110,160,175,${0.04 + r() * 0.07})` : `rgba(220,130,80,${0.03 + r() * 0.05})`;
      g.lineWidth = 0.02 + r() * 0.03;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 0.1, y + 0.3 + r() * 0.8); g.stroke();
    }
    // quay shadow on the water
    const sh = g.createLinearGradient(QX - 0.6, 0, QX, 0);
    sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.6)');
    g.fillStyle = sh; g.fillRect(QX - 0.6, -M - 1, 0.6, m.h + 2 * M + 2);
  }
  // --- land tiles ---
  for (let ty = -M; ty < m.h + M; ty++) for (let tx = Q0; tx < m.w + M; tx++) {
    const t = inMap(tx, ty) ? m.tiles[ty][tx] : null;
    const kind = t ? t.t : (tx === Q0 && CANAL ? 'edge' : 'out');
    const c = groundRGB(kind, t, TH);
    const k = 0.9 + 0.14 * hash(Math.floor(tx / 2), Math.floor(ty / 2), 1) + 0.04 * hash(tx, ty, 2);
    g.fillStyle = rgb(c, k);
    g.fillRect(tx - 0.5, ty - 0.5, 1.02, 1.02);
  }
  // inland water (editor maps): concrete coping where water meets land
  for (let ty = 0; ty < m.h; ty++) for (let tx = Math.max(0, Q0); tx < m.w; tx++) {
    if (m.tiles[ty][tx].t !== 'water') continue;
    const land = (x, y) => inMap(x, y) && m.tiles[y][x].t !== 'water' && m.tiles[y][x].t !== 'boardwalk';
    g.fillStyle = THID === 'bayou' ? '#3a3020' : '#7a766c';
    if (land(tx, ty - 1)) g.fillRect(tx - 0.5, ty - 0.5, 1, 0.14);
    if (land(tx, ty + 1)) g.fillRect(tx - 0.5, ty + 0.36, 1, 0.14);
    if (land(tx - 1, ty)) g.fillRect(tx - 0.5, ty - 0.5, 0.14, 1);
    if (land(tx + 1, ty)) g.fillRect(tx + 0.36, ty - 0.5, 0.14, 1);
  }
  // --- far bank strip ---
  if (CANAL) { g.fillStyle = THID === 'bayou' ? '#1a1c14' : '#26262a'; g.fillRect(-M - 1, -M - 1, 1.7, m.h + 2 * M + 2); }
  // --- texture noise (world space so it is not sheared) ---
  {
    g.save();
    GT(); g.beginPath(); g.rect(QX, -M - 1, m.w + M - QX, m.h + 2 * M + 2); if (CANAL) g.rect(-M - 1, -M - 1, 1.7, m.h + 2 * M + 2);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clip();
    const pat = g.createPattern(reliefNoiseTile(256, 99 + (THID.charCodeAt(0) || 0), true), 'repeat');
    g.globalAlpha = 0.72; g.fillStyle = pat; g.fillRect(0, 0, W, H);
    g.restore();
  }
  GT();
  // blotches: damp patches and dirt
  for (let i = 0; i < 220; i++) {
    const x = QX + 0.3 + r() * (m.w + M - QX), y = -M + r() * (m.h + 2 * M), rad = 0.3 + r() * 1.6;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, r() < 0.65 ? `rgba(0,0,0,${0.08 + r() * 0.12})` : `rgba(96,80,58,${0.06 + r() * 0.08})`);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  }
  // --- location ground textures (grass, mud, boardwalks, rails, grating, interiors) ---
  groundDetail(g, m, r, Q0, M);
  // --- room floors ---
  for (const room of Object.values(p.rooms)) {
    if (room.hue !== 'office' && room.hue !== 'cafe') continue;
    const x0 = room.x0, y0 = room.y0, w = room.x1 - room.x0, h = room.y1 - room.y0;
    if (room.hue === 'cafe') {
      for (let yy = 0; yy < h * 2; yy++) for (let xx = 0; xx < w * 2; xx++) {
        g.fillStyle = (xx + yy) % 2 ? '#3a2d27' : '#7a6c5c';
        g.fillRect(x0 + xx * 0.5, y0 + yy * 0.5, 0.5, 0.5);
      }
      g.fillStyle = 'rgba(20,12,10,0.45)'; g.fillRect(x0, y0, w, h);
    } else {
      g.fillStyle = '#5a636a'; g.fillRect(x0, y0, w, h);
      g.lineWidth = 0.025;
      for (let yy = 0; yy < h * 6; yy++) for (let xx = 0; xx < w * 6; xx++) {
        const cx = x0 + (xx + 0.5) / 6, cy = y0 + (yy + 0.5) / 6, d = (xx + yy) % 2 ? 0.05 : -0.05;
        g.strokeStyle = 'rgba(200,210,220,0.13)';
        g.beginPath(); g.moveTo(cx - 0.04, cy - d); g.lineTo(cx + 0.04, cy + d); g.stroke();
      }
      g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.03;
      for (let xx = 1; xx < w; xx++) { g.beginPath(); g.moveTo(x0 + xx, y0); g.lineTo(x0 + xx, y0 + h); g.stroke(); }
      for (let yy = 1; yy < h; yy++) { g.beginPath(); g.moveTo(x0, y0 + yy); g.lineTo(x0 + w, y0 + yy); g.stroke(); }
    }
    // worn grime around the room edges
    const gr = g.createRadialGradient(x0 + w / 2, y0 + h / 2, 0.2, x0 + w / 2, y0 + h / 2, Math.max(w, h) * 0.75);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.4)');
    g.fillStyle = gr; g.fillRect(x0, y0, w, h);
  }
  // workshop canopy floor: oily concrete with a hazard edge
  {
    let sx0 = 99, sx1 = -1, sy0 = 99, sy1 = -1;
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.tiles[y][x].t === 'shed') { sx0 = Math.min(sx0, x); sx1 = Math.max(sx1, x); sy0 = Math.min(sy0, y); sy1 = Math.max(sy1, y); }
    if (sx1 >= 0) {
      for (let i = 0; i < 6; i++) {
        const x = sx0 - 0.3 + r() * (sx1 - sx0 + 0.6), y = sy0 - 0.3 + r() * (sy1 - sy0 + 0.6), rad = 0.2 + r() * 0.4;
        const gr = g.createRadialGradient(x, y, 0, x, y, rad);
        gr.addColorStop(0, 'rgba(6,6,8,0.7)'); gr.addColorStop(0.7, 'rgba(40,30,60,0.15)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
      }
      for (let k = 0; k < (sx1 - sx0 + 1) * 4; k++) {
        g.fillStyle = k % 2 ? 'rgba(20,20,20,0.7)' : 'rgba(200,160,40,0.7)';
        g.fillRect(sx0 - 0.5 + k * 0.25, sy1 + 0.38, 0.25, 0.12);
      }
    }
  }
  // --- slab joints + faint grid ---
  g.save(); hardClip();
  g.lineWidth = 0.028;
  for (let x = Q0 + 0.5; x < m.w + M; x += 2) {
    g.strokeStyle = 'rgba(0,0,0,0.38)'; g.beginPath(); g.moveTo(x, -M); g.lineTo(x, m.h + M); g.stroke();
  }
  for (let y = -M + 0.5; y < m.h + M; y += 2) {
    g.strokeStyle = 'rgba(0,0,0,0.38)'; g.beginPath(); g.moveTo(QX, y); g.lineTo(m.w + M, y); g.stroke();
  }
  g.restore();
  g.lineWidth = 0.012; g.strokeStyle = 'rgba(255,240,220,0.055)';
  for (let x = Q0; x <= m.w; x++) { g.beginPath(); g.moveTo(x - 0.5, -0.5); g.lineTo(x - 0.5, m.h - 0.5); g.stroke(); }
  for (let y = 0; y <= m.h; y++) { g.beginPath(); g.moveTo(QX, y - 0.5); g.lineTo(m.w - 0.5, y - 0.5); g.stroke(); }
  // --- quay coping with hazard paint (muddy bank in the bayou) ---
  if (CANAL && THID === 'bayou') { g.fillStyle = '#3a3020'; g.fillRect(QX, -M - 1, 0.3, m.h + 2 * M + 2); }
  else if (CANAL) {
    g.fillStyle = '#7a766c'; g.fillRect(QX, -M - 1, 0.3, m.h + 2 * M + 2);
    for (let y = -M; y < m.h + M; y += 0.5) {
      g.fillStyle = 'rgba(200,160,44,0.75)'; g.fillRect(QX + 0.02, y, 0.14, 0.25);
      g.fillStyle = 'rgba(20,20,20,0.75)'; g.fillRect(QX + 0.02, y + 0.25, 0.14, 0.25);
    }
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(QX + 0.28, -M - 1, 0.04, m.h + 2 * M + 2);
  }
  // --- painted yard markings ---
  const paint = (x0, y0, x1, y1, col, w = 0.07, dash) => {
    g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash || []);
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.setLineDash([]);
  };
  if (DOCK) {
    paint(4, 9.5, 12.4, 9.5, 'rgba(206,168,58,0.55)', 0.08, [0.7, 0.35]);
    paint(4, 3.6, 9.4, 3.6, 'rgba(206,168,58,0.5)', 0.08);
    paint(9.5, 10.5, 9.5, 15.5, 'rgba(206,168,58,0.45)', 0.08);
    paint(15.5, 3.5, 15.5, 9.4, 'rgba(206,168,58,0.4)', 0.07, [0.5, 0.3]);
  }
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const t = m.tiles[y][x];
    if (t.decor === 'van') {
      g.strokeStyle = 'rgba(230,226,214,0.35)'; g.lineWidth = 0.06;
      if (t.dir === 'S') g.strokeRect(x - 0.55, y - 0.6, 1.1, 2.2); else g.strokeRect(x - 0.6, y - 0.55, 2.2, 1.1);
    }
  }
  // stencils
  const stencil = (txt, x, y, size, col, rot = 0) => {
    g.save(); g.translate(x, y); g.rotate(rot);
    g.font = `700 ${size}px Oswald, sans-serif`; g.textAlign = 'center'; g.fillStyle = col;
    g.fillText(txt, 0, 0); g.restore();
  };
  if (DOCK) {
    stencil('BAY 07', 5.5, 13.4, 0.55, 'rgba(220,214,200,0.28)');
    stencil('NO STACKING', 12.5, 10.5, 0.42, 'rgba(206,168,58,0.4)');
    stencil('KEEP CLEAR', 7.2, 1.5, 0.45, 'rgba(206,168,58,0.38)', Math.PI / 2);
  }
  // cracks, tyre marks and oil only on hard ground
  g.save(); hardClip();
  g.lineCap = 'round';
  for (let i = 0; i < 90; i++) {
    let x = QX + 0.5 + r() * (m.w + 2 - QX), y = -2 + r() * (m.h + 4);
    let a = r() * Math.PI * 2;
    g.strokeStyle = `rgba(8,8,8,${0.35 + r() * 0.35})`; g.lineWidth = 0.015 + r() * 0.02;
    g.beginPath(); g.moveTo(x, y);
    const n = 4 + Math.floor(r() * 9);
    for (let k = 0; k < n; k++) {
      a += (r() - 0.5) * 1.3; x += Math.cos(a) * (0.08 + r() * 0.18); y += Math.sin(a) * (0.08 + r() * 0.18);
      g.lineTo(x, y);
      if (r() < 0.15) { g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 0.3, y + (r() - 0.5) * 0.3); g.moveTo(x, y); }
    }
    g.stroke();
  }
  // tyre marks
  for (let i = 0; i < 9; i++) {
    const x = 4 + r() * (m.w - 6), y = r() * m.h, a = r() * Math.PI * 2, L = 1.5 + r() * 3, bend = (r() - 0.5) * 2;
    const dx = Math.cos(a), dy = Math.sin(a), nx = -dy * 0.22, ny = dx * 0.22;
    for (const s of [-1, 1]) {
      g.strokeStyle = 'rgba(10,10,10,0.22)'; g.lineWidth = 0.09;
      g.beginPath(); g.moveTo(x + nx * s, y + ny * s);
      g.quadraticCurveTo(x + dx * L / 2 + nx * s - dy * bend, y + dy * L / 2 + ny * s + dx * bend, x + dx * L + nx * s, y + dy * L + ny * s);
      g.stroke();
    }
  }
  // oil stains
  for (let i = 0; i < 16; i++) {
    const x = 4 + r() * (m.w - 5), y = r() * m.h, rad = 0.2 + r() * 0.45;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(6,6,8,0.55)'); gr.addColorStop(0.6, 'rgba(10,10,14,0.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  }
  g.restore();
  // puddles reflecting the dusk sky
  const puddle = (x, y, s) => {
    const parts = [];
    for (let k = 0; k < 4; k++) parts.push([x + (r() - 0.5) * s, y + (r() - 0.5) * s * 0.8, s * (0.35 + r() * 0.35)]);
    g.save();
    g.beginPath(); for (const [px, py, pr] of parts) { g.moveTo(px + pr, py); g.arc(px, py, pr, 0, Math.PI * 2); }
    g.fillStyle = 'rgba(30,36,44,0.75)'; g.fill('nonzero');
    g.clip('nonzero');
    const sky = g.createLinearGradient(x - s, y - s, x + s, y + s);
    sky.addColorStop(0, 'rgba(200,120,90,0.32)'); sky.addColorStop(0.45, 'rgba(90,80,100,0.18)'); sky.addColorStop(1, 'rgba(40,48,60,0.12)');
    g.fillStyle = sky; g.fillRect(x - 2 * s, y - 2 * s, 4 * s, 4 * s);
    g.restore();
  };
  for (const [x, y, s] of [[5.2, 2.2, 0.9], [7.6, 10.8, 1.1], [12.3, 13.6, 0.8], [18.8, 9.8, 1.0], [14.2, 2.0, 0.6], [4.6, 14.3, 0.7], [11.6, 7.4, 0.5], [20.5, 2.6, 0.7]]) {
    if (x < m.w && y < m.h && hardAt(x, y)) puddle(x, y, s);
  }
  // steel road plates laid over trench work
  for (const [x, y, w, h] of [[6.2, 6.6, 1.2, 0.8], [12.6, 11.2, 0.9, 1.3], [19.6, 4.8, 1.0, 0.9]]) {
    if (x >= m.w || y >= m.h || !hardAt(x, y) || !DOCK) continue;
    g.fillStyle = 'rgba(70,74,78,0.9)'; g.fillRect(x - w / 2, y - h / 2, w, h);
    g.strokeStyle = 'rgba(10,10,10,0.6)'; g.lineWidth = 0.03; g.strokeRect(x - w / 2, y - h / 2, w, h);
    g.lineWidth = 0.02;
    for (let i = 0; i < w * 7; i++) for (let k = 0; k < h * 7; k++) {
      const cx = x - w / 2 + (i + 0.5) / 7, cy = y - h / 2 + (k + 0.5) / 7, d = (i + k) % 2 ? 0.04 : -0.04;
      g.strokeStyle = 'rgba(210,215,220,0.12)'; g.beginPath(); g.moveTo(cx - 0.035, cy - d); g.lineTo(cx + 0.035, cy + d); g.stroke();
    }
    const sheen = g.createLinearGradient(x - w / 2, y - h / 2, x + w / 2, y + h / 2);
    sheen.addColorStop(0, 'rgba(255,200,150,0.1)'); sheen.addColorStop(1, 'rgba(0,0,0,0.15)');
    g.fillStyle = sheen; g.fillRect(x - w / 2, y - h / 2, w, h);
  }
  // drains
  for (const [x, y] of [[6, 11], [12, 10], [18, 3], [9, 2], [14, 14]]) {
    if (x >= m.w || y >= m.h || !hardAt(x, y) || THID === 'bayou') continue;
    g.fillStyle = '#121212'; g.fillRect(x - 0.22, y - 0.14, 0.44, 0.28);
    g.strokeStyle = 'rgba(120,120,120,0.45)'; g.lineWidth = 0.025;
    for (let k = 1; k < 6; k++) { g.beginPath(); g.moveTo(x - 0.22 + k * 0.073, y - 0.14); g.lineTo(x - 0.22 + k * 0.073, y + 0.14); g.stroke(); }
    g.strokeRect(x - 0.22, y - 0.14, 0.44, 0.28);
    const gr = g.createRadialGradient(x, y, 0, x, y, 0.6);
    gr.addColorStop(0, 'rgba(0,0,0,0.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, 0.6, 0, Math.PI * 2); g.fill();
  }
  // blood
  for (const [x, y] of [[11.8, 2.4], [7.2, 12.6], [15.4, 13.1], [19.2, 1.4]]) {
    if (x >= m.w || y >= m.h) continue;
    g.fillStyle = 'rgba(80,8,8,0.6)';
    g.beginPath(); g.arc(x, y, 0.16, 0, Math.PI * 2); g.fill();
    for (let k = 0; k < 9; k++) {
      const a = r() * Math.PI * 2, d = 0.12 + r() * 0.35;
      g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.02 + r() * 0.06, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = 'rgba(60,4,4,0.35)';
    g.beginPath(); g.ellipse(x + 0.25, y + 0.1, 0.35, 0.12, 0.4, 0, Math.PI * 2); g.fill();
  }
  // litter: paper and cans
  for (let i = 0; i < 40; i++) {
    const x = Math.max(0, Q0) + 0.5 + r() * (m.w - Math.max(0, Q0) - 0.5), y = r() * m.h;
    g.fillStyle = r() < 0.6 ? 'rgba(200,190,170,0.35)' : 'rgba(150,60,40,0.5)';
    g.save(); g.translate(x, y); g.rotate(r() * 3); g.fillRect(-0.05, -0.03, 0.1, 0.06); g.restore();
  }
  // v0.21 decals: manholes, road paint, leaves, rust, filings, duckweed, spilled drinks
  FX.paintDecals(g, m, p);
  GT();
  // outside the playable yard: darker and dirtier
  g.fillStyle = 'rgba(0,0,0,0.38)';
  g.beginPath();
  const IX = CANAL ? QX + 0.32 : -0.5;
  if (CANAL) g.rect(IX, -M - 1, m.w + M + 2, m.h + 2 * M + 2); else g.rect(-M - 1, -M - 1, m.w + 2 * M + 4, m.h + 2 * M + 2);
  g.rect(m.w - 0.5, -0.5, -(m.w - 0.5 - IX), m.h);
  g.fill('evenodd');

  // --- soft cast shadows + contact occlusion ---
  {
    const sc = document.createElement('canvas');
    const k = 0.25;
    sc.width = Math.ceil(W * k); sc.height = Math.ceil(H * k);
    const sg = sc.getContext('2d');
    sg.setTransform(S * k, 0, 0, S * k, -minX * S * k, -minY * S * k);
    sg.fillStyle = '#000';
    const ao = document.createElement('canvas'); ao.width = Math.ceil(W * 0.5); ao.height = Math.ceil(H * 0.5);
    const ag = ao.getContext('2d');
    ag.setTransform(S * 0.5, 0, 0, S * 0.5, -minX * S * 0.5, -minY * S * 0.5);
    ag.fillStyle = '#000';
    const SV = [0.32, 1].map((v) => v * 0.03);
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      const t = m.tiles[y][x];
      if (!t.decor) continue;
      for (const [x0, y0, x1, y1, h] of footprints(t)) {
        const corners = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
        const pts = [];
        for (const [cx, cy] of corners) {
          const a = toWorld(x + cx, y + cy); pts.push([a.x, a.y]);
          const b = toWorld(x + cx + SV[0] * h, y + cy + SV[1] * h); pts.push([b.x, b.y]);
        }
        path(sg, hull(pts)); sg.fill();
        const e = 0.07;
        const ap = [[x0 - e, y0 - e], [x1 + e, y0 - e], [x1 + e, y1 + e], [x0 - e, y1 + e]].map(([cx, cy]) => { const a = toWorld(x + cx, y + cy); return [a.x, a.y]; });
        path(ag, ap); ag.fill();
      }
    }
    for (const sp of p.scenery) {
      if (sp.kind !== 'fence') continue;
      for (const u of [-0.5, 0.5]) {
        const cx = sp.x + (sp.alongY ? 0 : u), cy = sp.y + (sp.alongY ? u : 0);
        const a = toWorld(cx, cy), b = toWorld(cx + SV[0] * 30, cy + SV[1] * 30);
        sg.lineWidth = 2; sg.strokeStyle = '#000'; sg.beginPath(); sg.moveTo(a.x, a.y); sg.lineTo(b.x, b.y); sg.stroke();
      }
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.globalAlpha = 0.55; g.drawImage(sc, 0, 0, W, H);
    g.globalAlpha = 0.4; g.drawImage(ao, 0, 0, W, H);
    g.globalAlpha = 1;
  }
  // --- v0.21 baked lighting: dark ambient, pools of light, shadows thrown away from each light ---
  FX.applyLight(g, m, p, { W, H, minX, minY, S }, footprints);
  // --- edge fade into the night ---
  g.setTransform(1, 0, 0, 1, 0, 0);
  const fade = (x0, y0, x1, y1) => {
    const gr = g.createLinearGradient(x0, y0, x1, y1);
    gr.addColorStop(0, 'rgba(14,15,18,1)'); gr.addColorStop(1, 'rgba(14,15,18,0)');
    g.fillStyle = gr; g.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0) || W, Math.abs(y1 - y0) || H);
  };
  const fw = W * 0.12, fh = H * 0.14;
  { const gr = g.createLinearGradient(0, 0, fw, 0); gr.addColorStop(0, 'rgba(14,15,18,1)'); gr.addColorStop(1, 'rgba(14,15,18,0)'); g.fillStyle = gr; g.fillRect(0, 0, fw, H); }
  { const gr = g.createLinearGradient(W, 0, W - fw, 0); gr.addColorStop(0, 'rgba(14,15,18,1)'); gr.addColorStop(1, 'rgba(14,15,18,0)'); g.fillStyle = gr; g.fillRect(W - fw, 0, fw, H); }
  { const gr = g.createLinearGradient(0, H, 0, H - fh); gr.addColorStop(0, 'rgba(14,15,18,1)'); gr.addColorStop(1, 'rgba(14,15,18,0)'); g.fillStyle = gr; g.fillRect(0, H - fh, W, fh); }
  void fade;
  if (region) return { cv, minX: region.x0, minY: region.y0, w: region.W / region.Z, h: region.H / region.Z, Z: region.Z };
  bk = { cv, minX, minY, w: W / S, h: H / S };
  BAKE.set(m, bk);
  return bk;
}

// Ground pass for the tactics view: baked yard, scorch under wrecks, living water, light pools.
// Close zoom (v0.16): when the camera is zoomed well past the base bake scale, a sharp window of the
// ground around the view is repainted at the current zoom (debounced, off the pinch) and drawn over it.
const DETAIL = new WeakMap();
function detailFor(m, g, z) {
  const d = DETAIL.get(m) || {};
  DETAIL.set(m, d);
  if (z < S * 1.35) return null;
  const tr = g.getTransform(), cw = g.canvas.width, ch = g.canvas.height;
  const vx0 = -tr.e / z, vy0 = -tr.f / z, vw = cw / z, vh = ch / z;
  const ok = d.bk && Math.abs(d.bk.Z / z - 1) < 0.2 && vx0 >= d.bk.minX && vy0 >= d.bk.minY && vx0 + vw <= d.bk.minX + d.bk.w && vy0 + vh <= d.bk.minY + d.bk.h;
  if (!ok && !d.pending) {
    d.pending = setTimeout(() => {
      d.pending = 0;
      const Z = Math.min(z, 9);
      const pad = 0.35;
      const x0 = vx0 - vw * pad, y0 = vy0 - vh * pad, w = vw * (1 + 2 * pad), h = vh * (1 + 2 * pad);
      const W = Math.ceil(w * Z), H = Math.ceil(h * Z);
      if (W * H > 9e6) return; // too big for a phone canvas; the base bake stays
      try { d.bk = bakeYard(m, { Z, x0, y0, W, H }); } catch (e) { d.bk = null; }
    }, 140);
  }
  return d.bk && Math.abs(d.bk.Z / z - 1) < 0.35 ? d.bk : null;
}
// ---------- v0.18 cached gradient sprites ----------
// Radial / linear gradients used to be rebuilt every frame (light pools, scorch marks, canal streaks,
// fog banks). Their stops are linear in alpha, so one sprite per colour drawn with globalAlpha (and
// stretched to the size needed) gives the same pixels without allocating a gradient per frame.
const GSPR = new Map();
function radialSprite(key, stops, n = 128) {
  let cv = GSPR.get(key);
  if (cv) return cv;
  cv = document.createElement('canvas'); cv.width = cv.height = n * 2;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(n, n, 0, n, n, n);
  for (const [o, c] of stops) gr.addColorStop(o, c);
  g.fillStyle = gr; g.beginPath(); g.arc(n, n, n, 0, Math.PI * 2); g.fill();
  GSPR.set(key, cv);
  return cv;
}
function streakSprite() {
  let cv = GSPR.get('streak');
  if (cv) return cv;
  cv = document.createElement('canvas'); cv.width = 8; cv.height = 160;
  const g = cv.getContext('2d');
  // the live gradient ran from 10 units above to 30 below over a 40-unit rect: peak at 0.4
  const gr = g.createLinearGradient(0, 0, 0, 160);
  gr.addColorStop(0, 'rgba(255,170,80,0)'); gr.addColorStop(0.4, 'rgba(255,170,80,1)'); gr.addColorStop(1, 'rgba(255,170,80,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 8, 160);
  GSPR.set('streak', cv);
  return cv;
}
export function drawYard(g, m, z, now) { drawYardStatic(g, m, z); drawYardLive(g, m, z, now); }
// v0.18 split: the static half (baked ground, close-zoom detail window, scorch marks) can be cached by
// the caller while the camera is still; the live half (canal shimmer, light pools, wet glints) animates.
const CVID = new WeakMap(); let cvSeq = 0;
const cvId = (c) => { if (!c) return 0; let i = CVID.get(c); if (!i) { i = ++cvSeq; CVID.set(c, i); } return i; };
export function groundSig(g, m, z) {
  if (m && m.backdrop) { backdropImage(m); return `bd|${BDV}`; }
  const bk = bakeYard(m), dk = detailFor(m, g, z);
  let sc = 0;
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) { const d = m.tiles[y][x].decor; if (d === 'barrelWreck' || d === 'wreck') sc = (sc * 31 + x * 97 + y + 1) | 0; }
  return `${cvId(bk.cv)}|${dk ? cvId(dk.cv) : 0}|${sc}`;
}
// v0.26 painted backdrop image, lazy-loaded once per src.
const BD_IMG = new Map();
function loadBdImg(src) {
  if (!src || typeof Image === 'undefined') return null;
  let e = BD_IMG.get(src);
  if (!e) {
    e = { im: new Image(), ok: false };
    e.im.decoding = 'async';
    e.im.onload = () => { e.ok = true; BDV++; };
    e.im.src = src;
    BD_IMG.set(src, e);
  }
  return e.ok ? e.im : null;
}
export function backdropImage(m) {
  const b = m && m.backdrop;
  if (!b) return null;
  if (Array.isArray(b.cutouts)) for (const c of b.cutouts) loadBdImg(c.src);
  return loadBdImg(b.src);
}
export function cutoutImage(src) { return loadBdImg(src); }
export function isBakedProp(m, t) {
  const bp = m && m.backdrop && m.backdrop.bakedProps;
  return !!(bp && t && t.decor && bp.includes(t.decor));
}
let BDV = 0;
function drawPaintedBackdrop(g, m, z) {
  const b = m.backdrop, im = backdropImage(m);
  if (im) {
    const cv = g.canvas, tr = g.getTransform();
    const vx0 = -tr.e / (tr.a || 1), vy0 = -tr.f / (tr.d || 1);
    const vx1 = vx0 + cv.width / (tr.a || 1), vy1 = vy0 + cv.height / (tr.d || 1);
    const W = b.w * z, H = b.h * z;
    const outside = vx0 < -0.5 || vy0 < -0.5 || vx1 > W + 0.5 || vy1 > H + 0.5;
    if (outside) {
      // Surround: a blurred, darkened cover of the same painting, so zooming out never shows a black void
      // and never mirrors shop signs back onto themselves.
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      const cw = cv.width, ch = cv.height;
      const sc = Math.max(cw / im.naturalWidth, ch / im.naturalHeight) * 1.08;
      const dw = im.naturalWidth * sc, dh = im.naturalHeight * sc;
      g.fillStyle = '#07080d';
      g.fillRect(0, 0, cw, ch);
      try { g.filter = 'blur(18px)'; } catch { /* older canvas */ }
      g.drawImage(im, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
      g.filter = 'none';
      g.fillStyle = 'rgba(4,5,10,0.62)';
      g.fillRect(0, 0, cw, ch);
      g.restore();
    }
    g.drawImage(im, 0, 0, W, H);
    // v0.27.6 subtle micro-noise & wet-bump relief pass on painted-backdrop streets
    g.save();
    const bdPat = g.createPattern(reliefNoiseTile(256, 137, true), 'repeat');
    g.globalAlpha = 0.16;
    g.fillStyle = bdPat;
    g.fillRect(0, 0, W, H);
    g.restore();
    if (outside) {
      // Soften the join between the sharp painting and the blurred surround.
      g.save();
      const feather = 28 * z;
      const edge = (x0, y0, x1, y1, rx, ry, rw, rh) => {
        const grd = g.createLinearGradient(x0, y0, x1, y1);
        grd.addColorStop(0, 'rgba(6,7,12,0)');
        grd.addColorStop(1, 'rgba(6,7,12,0.55)');
        g.fillStyle = grd;
        g.fillRect(rx, ry, rw, rh);
      };
      if (vx0 < 0) edge(feather, 0, 0, 0, 0, 0, feather, H);
      if (vx1 > W) edge(W - feather, 0, W, 0, W - feather, 0, feather, H);
      if (vy0 < 0) edge(0, feather, 0, 0, 0, 0, W, feather);
      if (vy1 > H) edge(0, H - feather, 0, H, 0, H - feather, W, feather);
      g.restore();
    }
  }
  else { g.fillStyle = '#0b0c12'; g.fillRect(0, 0, b.w * z, b.h * z); }
}

export function drawYardStatic(g, m, z) {
  if (m && m.backdrop) {
    setProjection(m);
    drawPaintedBackdrop(g, m, z);
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      const t = m.tiles[y][x];
      if (t.decor !== 'barrelWreck' && t.decor !== 'wreck') continue;
      const c = toWorld(x + (t.decor === 'wreck' ? 0.5 : 0), y);
      const rx = (t.decor === 'wreck' ? 2.2 : 1.3) * HX * z * projScale();
      const sc = radialSprite('scorch', [[0, 'rgba(0,0,0,0.75)'], [0.6, 'rgba(20,10,5,0.4)'], [1, 'rgba(0,0,0,0)']]);
      g.drawImage(sc, c.x * z - rx, c.y * z - rx * 0.5, rx * 2, rx);
    }
    return;
  }
  setProjection(m);
  const bk = bakeYard(m);
  g.drawImage(bk.cv, bk.minX * z, bk.minY * z, bk.w * z, bk.h * z);
  const dk = detailFor(m, g, z);
  if (dk) g.drawImage(dk.cv, dk.minX * z, dk.minY * z, dk.w * z, dk.h * z);
  // scorch marks under anything that has blown up
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const t = m.tiles[y][x];
    if (t.decor !== 'barrelWreck' && t.decor !== 'wreck') continue;
    const c = toWorld(x + (t.decor === 'wreck' ? 0.5 : 0), y);
    const rx = (t.decor === 'wreck' ? 2.2 : 1.3) * HX * z;
    const sc = radialSprite('scorch', [[0, 'rgba(0,0,0,0.75)'], [0.6, 'rgba(20,10,5,0.4)'], [1, 'rgba(0,0,0,0)']]);
    g.drawImage(sc, c.x * z - rx, c.y * z - rx * 0.5, rx * 2, rx);
  }
}
const LIVE = { m: null, T: null, z: 1 };
export function drawYardLive(g, m, z, now) {
  const p = prepMap(m);
  FX.setCurrent(m);
  if (m && m.backdrop) { PA.ensure(m); return; }
  PA.ensure(m);
  LIVE.m = m; LIVE.T = g.getTransform(); LIVE.z = z;
  // shimmering canal (batched into a few alpha buckets)
  const t = now / 1000;
  g.save();
  g.lineCap = 'round';
  g.lineWidth = 1.1 * z;
  const buckets = [[], [], []];
  for (const [tx, ty] of waterCells(m)) {
    const ph = hash(tx, ty, 3) * 6.28;
    const k = 0.5 + 0.5 * Math.sin(t * 1.3 + ph);
    const a = toWorld(tx + 0.2 * Math.sin(ph), ty - 0.3 + 0.25 * Math.sin(t * 0.5 + ph));
    const b = toWorld(tx + 0.2 * Math.sin(ph) + 0.02, ty + 0.15 + 0.25 * Math.sin(t * 0.5 + ph));
    buckets[Math.min(2, Math.floor(k * 3))].push(a.x * z, a.y * z, b.x * z, b.y * z);
  }
  buckets.forEach((bk2, i) => {
    g.strokeStyle = `rgba(150,190,200,${0.06 + 0.05 * i})`;
    g.beginPath();
    for (let j = 0; j < bk2.length; j += 4) { g.moveTo(bk2[j], bk2[j + 1]); g.lineTo(bk2[j + 2], bk2[j + 3]); }
    g.stroke();
  });
  g.restore();
  // v0.21: the light pools are baked into the ground (with shadows); live, only the flicker and fog
  FX.drawUnder(g, m, p, z, now);
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (const L of p.lights) {
    if (L.kind === 'lamp' && L.x <= 4 && hasCanal(m)) {
      // reflection streak on the canal
      const w0 = toWorld(1.6, L.y);
      g.globalAlpha = 0.12 + 0.05 * Math.sin(t * 3 + L.y);
      g.drawImage(streakSprite(), (w0.x - 4) * z, (w0.y - 10) * z, 8 * z, 40 * z);
    }
  }
  g.globalAlpha = 1;
  g.restore();
  drawWet(g, m, z, now, p);
}

// ---------- v0.16 night-city atmosphere: wet ground ----------
// On night and rain maps the tarmac reads wet: each light throws a long, broken reflection down the
// ground, scattered puddle glints twinkle, and in the rain, splash rings pop up. All cheap world-space
// strokes, drawn under the pieces so nothing on the board gets harder to read.
// v0.17: indoor maps (Club Velvet) keep their warm lights and polished-floor reflections but get no rain.
export function isIndoor(m) { const e = (m && m.env) || {}; return !!e.indoor || (m && m.id) === 'club_velvet'; }
export function isWet(m) { const e = (m && m.env) || {}; return e.weather === 'rain' || (e.time === 'night' && e.weather !== 'fog'); }
const WET = new WeakMap();
function wetPrep(m, p) {
  let w = WET.get(m); if (w) return w;
  w = { glints: [], drops: [], puddles: [] };
  const HARD = new Set(['yard', 'edge', 'asphalt', 'pavement', 'factory', 'door', 'shed']);
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const t = m.tiles[y][x];
    if (!HARD.has(t.t) || (t.decor && t.decor !== 'lamp')) continue;
    if (hash(x, y, 41) < 0.42) w.glints.push({ x: x + hash(x, y, 42) - 0.5, y: y + hash(x, y, 43) - 0.5, ph: hash(x, y, 44) * 6.28, sp: 0.6 + hash(x, y, 45) * 1.4, len: 2 + hash(x, y, 46) * 5 });
    if (hash(x, y, 47) < 0.5) w.drops.push({ x, y });
    if (hash(x, y, 48) < 0.14) w.puddles.push({ x: x + (hash(x, y, 49) - 0.5) * 0.4, y: y + (hash(x, y, 50) - 0.5) * 0.4, rx: 10 + hash(x, y, 51) * 10, ry: 4.5 + hash(x, y, 52) * 4.5 });
  }
  WET.set(m, w);
  return w;
}
function drawWet(g, m, z, now, p) {
  if (!isWet(m)) return;
  const w = wetPrep(m, p), t = now / 1000, st = stormState(m, now);
  const rain = st.storm && !isIndoor(m);
  const glintCol = isIndoor(m) ? '255,215,170' : '190,215,245';
  g.save();
  // v0.27.0 PBR-style wet puddle mirror pools with sky/lightning sheen
  if (!isIndoor(m) && w.puddles.length) {
    const skyA = 0.16 + st.flash * 0.22;
    for (const pd of w.puddles) {
      const c = toWorld(pd.x, pd.y);
      const px = c.x * z, py = c.y * z, rx = pd.rx * z, ry = pd.ry * z;
      g.fillStyle = `rgba(${st.flash > 0.05 ? '175,205,245' : '62,88,120'},${skyA})`;
      g.beginPath(); g.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = `rgba(185,215,245,${0.12 + st.flash * 0.18})`;
      g.lineWidth = 0.6 * z;
      g.stroke();
    }
  }
  g.globalCompositeOperation = 'lighter';
  // Mirror-like rippled light reflections + volumetric lamp mist cones & emissive bloom
  const bloomWarm = radialSprite('blW', [[0, 'rgba(255,210,130,0.28)'], [0.45, 'rgba(255,160,70,0.10)'], [1, 'rgba(255,140,50,0)']]);
  const bloomNeon = radialSprite('blN', [[0, 'rgba(255,110,190,0.30)'], [0.45, 'rgba(130,220,255,0.12)'], [1, 'rgba(90,180,255,0)']]);
  for (const L of p.lights) {
    if (L.kind === 'wall') continue;
    const col = L.kind === 'lamp' ? '255,175,90' : L.kind === 'fire' ? '255,120,50' : L.kind === 'neon' ? (L.col || '255,80,150') : L.kind === 'tube' ? '170,205,255' : '255,190,120';
    const c = toWorld(L.x + (L.kind === 'lamp' ? 0.3 : 0), L.y + (L.kind === 'lamp' ? 0.05 : 0));
    const X = c.x * z, Y = c.y * z, len = (L.kind === 'lamp' ? 36 : 24) * z;
    const a = (L.kind === 'fire' ? 0.17 + 0.04 * Math.sin(t * 9 + L.x) : 0.15) * (rain ? 1.25 : 1);
    for (let i = 0; i < 6; i++) {
      const yy = Y + (i / 6) * len, wob = Math.sin(t * 2.6 + i * 1.7 + L.x) * 1.8 * z;
      const ww = (5.4 - i * 0.65) * z;
      g.fillStyle = `rgba(${col},${a * (1 - i / 7)})`;
      g.beginPath(); g.ellipse(X + wob, yy, ww, 1.3 * z, 0, 0, Math.PI * 2); g.fill();
    }
    // Volumetric lamp cone + emissive ground bloom
    if (L.kind === 'lamp' || L.kind === 'fire' || L.kind === 'neon') {
      const sp = L.kind === 'neon' ? bloomNeon : bloomWarm;
      const br = (L.kind === 'lamp' ? 34 : 24) * z;
      g.globalAlpha = L.kind === 'fire' ? (0.75 + 0.2 * Math.sin(t * 10 + L.x)) : 0.72;
      g.drawImage(sp, X - br, Y - br * 0.55, br * 2, br * 1.1);
      if (L.kind === 'lamp') {
        // Soft descending volumetric mist beam
        const topY = Y - 50 * z;
        const cg = g.createLinearGradient(X, topY, X, Y + 8 * z);
        cg.addColorStop(0, 'rgba(255,210,130,0.16)');
        cg.addColorStop(0.65, 'rgba(255,180,95,0.06)');
        cg.addColorStop(1, 'rgba(255,170,80,0)');
        g.fillStyle = cg;
        g.beginPath();
        g.moveTo(X - 3 * z, topY); g.lineTo(X + 3 * z, topY);
        g.lineTo(X + 24 * z, Y + 8 * z); g.lineTo(X - 24 * z, Y + 8 * z);
        g.closePath(); g.fill();
      }
      g.globalAlpha = 1;
    }
  }
  // puddle glints
  g.lineCap = 'round';
  g.lineWidth = 0.75 * z;
  for (const q of w.glints) {
    const k = Math.pow(0.5 + 0.5 * Math.sin(t * q.sp + q.ph), 6);
    if (k < 0.08) continue;
    const c = toWorld(q.x, q.y);
    g.strokeStyle = `rgba(${glintCol},${(0.26 + st.flash * 0.25) * k})`;
    g.beginPath(); g.moveTo((c.x - q.len / 2) * z, c.y * z); g.lineTo((c.x + q.len / 2) * z, c.y * z); g.stroke();
  }
  g.globalCompositeOperation = 'source-over';
  // v0.27.0: concentric expanding puddle ripples + crisp white rain impact splashes
  if (rain && w.drops.length) {
    const nDrops = st.rain ? 34 : 18;
    for (let i = 0; i < nDrops; i++) {
      const cyc = t * (st.rain ? 2.1 : 1.5) + i * 0.37, n = Math.floor(cyc), f = cyc - n;
      const d = w.drops[Math.floor(hash(i, n, 51) * w.drops.length)];
      const c = toWorld(d.x + hash(i, n, 52) - 0.5, d.y + hash(i, n, 53) - 0.5);
      const cx = c.x * z, cy = c.y * z;
      const a = (0.42 + st.flash * 0.25) * (1 - f);
      g.lineWidth = 0.55 * z;
      g.strokeStyle = `rgba(210,228,248,${a})`;
      g.beginPath(); g.ellipse(cx, cy, (0.7 + f * 3.8) * z, (0.35 + f * 1.8) * z, 0, 0, Math.PI * 2); g.stroke();
      // Second concentric inner ring
      if (f > 0.22) {
        const f2 = (f - 0.22) / 0.78;
        g.strokeStyle = `rgba(200,220,245,${0.26 * (1 - f2)})`;
        g.beginPath(); g.ellipse(cx, cy, (0.4 + f2 * 2.4) * z, (0.2 + f2 * 1.1) * z, 0, 0, Math.PI * 2); g.stroke();
      }
      // Crisp micro-splash crown on initial droplet hit
      if (f < 0.28) {
        const fk = f / 0.28, up = (1 - fk) * 2.6 * z, spx = (0.8 + fk * 1.6) * z;
        g.strokeStyle = `rgba(240,248,255,${a * 1.15})`;
        g.beginPath(); g.moveTo(cx - spx, cy - up); g.lineTo(cx, cy); g.lineTo(cx + spx, cy - up * 0.85); g.stroke();
      }
    }
  }
  g.restore();
}

export function drawNightSky(g, w, h, m) {
  const c = themeOf(m).sky;
  const night = m && m.env && m.env.time === 'night';
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, c[0]);
  sky.addColorStop(0.35, night ? c[0] : c[1]);
  sky.addColorStop(0.6, night ? c[1] : c[2]);
  sky.addColorStop(1, c[3]);
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
}

// v0.18: the sky gradient is baked once per canvas size + map and blitted (it used to be rebuilt and
// filled every frame); the night tint and vignette moved to a CSS layer over the canvas (see screenTint).
const SKY = { key: '', cv: null };
export function skyCanvas(w, h, m) {
  const c = themeOf(m).sky, night = !!(m && m.env && m.env.time === 'night');
  const key = `${w}x${h}|${c.join(',')}|${night}|${m && m.id}`;
  if (SKY.key === key) return SKY.cv;
  const cv = SKY.cv || document.createElement('canvas');
  cv.width = w; cv.height = h;
  drawNightSky(cv.getContext('2d'), w, h, m);
  FX.paintSky(cv.getContext('2d'), w, h, m);
  SKY.key = key; SKY.cv = cv;
  return cv;
}
// CSS for the screen-space grade that sits above the board canvas: the night tint under the vignette,
// with exactly the stops drawVignette used. w/h in CSS px.
export const NIGHT_TINT = 0.16;
export function screenTint(w, h, m) {
  const env = (m && m.env) || {};
  const r0 = Math.min(w, h) * 0.35, r1 = Math.max(w, h) * 0.72;
  const vig = `radial-gradient(circle ${r1.toFixed(1)}px at 50% 52%, rgba(0,0,0,0) ${(100 * r0 / r1).toFixed(2)}%, rgba(0,0,0,0.5) 100%)`;
  const grade = FX.gradeCss(m);
  const top = grade ? `${vig}, ${grade}` : vig;
  return env.time === 'night' ? `${top}, linear-gradient(rgba(4,6,14,${NIGHT_TINT}), rgba(4,6,14,${NIGHT_TINT}))` : top;
}

export function drawVignette(g, w, h) {
  const gr = g.createRadialGradient(w / 2, h * 0.52, Math.min(w, h) * 0.35, w / 2, h * 0.52, Math.max(w, h) * 0.72);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.5)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
}

// Shared drawing kit for the location packs (js/ui/props.js).
export const Kit = { hash, rng, rgb, hex2, palOf, P, path, fillPts, line, box, onFace, facePt, grime, corrugate, rust, crateBox, tyre, drawBarrel, drawLamp, tileInfo, HX, HY };
