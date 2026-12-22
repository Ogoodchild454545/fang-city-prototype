// v0.22–v0.25: painted prop art across all battle maps. Replaces code-drawn props with painted WebP
// sprites (same footprints and cover heights; only the look changes). Sprites lazy-load per map the
// first time that map is drawn; until then (or if a file fails) the code-drawn prop stays.
// Original art, cut by tools/cut_props.py.
const DIR = 'assets/props/';

// Master prop catalog. fp = footprint in tile-local units [x0, y0, x1, y1]; kw = sprite width as a
// share of the footprint's screen width; dy = nudge down in world px (wheels / feet onto the ground).
export const ART = {
  // ---- Docklands v0.22 core set (assets/props/docklands/) ----
  'truck-grey':    { p: 'docklands/', fp: [-0.42, -0.32, 1.42, 0.32], kw: 1.02, dy: 3, lights: [[0.777, 0.865], [0.964, 0.744]], col: '255,236,200' },
  'van-dark':      { p: 'docklands/', fp: [-0.42, -0.32, 1.42, 0.32], kw: 1.0,  dy: 3, lights: [[0.755, 0.814], [0.969, 0.669]], col: '225,238,255' },
  'van-white':     { p: 'docklands/', fp: [-0.42, -0.32, 1.42, 0.32], kw: 1.0,  dy: 3, lights: [[0.801, 0.862], [0.973, 0.754]], col: '255,236,200' },
  'truck-wreck':   { p: 'docklands/', fp: [-0.42, -0.32, 1.42, 0.32], kw: 1.02, dy: 3, embers: [[0.42, 0.42], [0.36, 0.55]] },
  'crate-wood':    { p: 'docklands/', fp: [-0.38, -0.34, 0.38, 0.34], kw: 1.0,  dy: 1 },
  'crate-wrap':    { p: 'docklands/', fp: [-0.38, -0.34, 0.38, 0.34], kw: 1.0,  dy: 1 },
  'crate-steel':   { p: 'docklands/', fp: [-0.38, -0.34, 0.38, 0.34], kw: 1.0,  dy: 1 },
  'tyres':         { p: 'docklands/', fp: [-0.34, -0.3,  0.34, 0.3],  kw: 0.95, dy: 1 },
  'barrier-yellow':{ p: 'docklands/', fp: [-0.44, -0.2,  0.44, 0.2],  kw: 0.98, dy: 1 },
  'barrier-red':   { p: 'docklands/', fp: [-0.44, -0.2,  0.44, 0.2],  kw: 0.98, dy: 1 },
  'barrel-red':    { p: 'docklands/', fp: [-0.1,  -0.1,  0.1,  0.1],  kw: 1.08, dy: 1.5 },
  'barrel-burn':   { p: 'docklands/', fp: [-0.1,  -0.1,  0.1,  0.1],  kw: 1.08, dy: 1.5 },
  'barrel-wreck':  { p: 'docklands/', fp: [-0.1,  -0.1,  0.1,  0.1],  kw: 1.3,  dy: 1.5 },
  'lamp':          { p: 'docklands/', h: 58, base: 0.25, head: [0.813, 0.041] },
  'tug':           { p: 'docklands/', fp: [-0.34, -1.2,  0.34, 0.85], kw: 1.0,  dy: 2 },
  'desk':          { p: 'docklands/', fp: [-0.4,  -0.24, 0.4,  0.24], kw: 1.12, dy: 2 },
  'shelf':         { p: 'docklands/', fp: [-0.4,  -0.16, 0.4,  0.16], kw: 0.9,  dy: 1 },
  'bollard':       { p: 'docklands/', w: 10, dy: 1 },
  'container-tex': { p: 'docklands/' },

  // ---- v0.25 All-Maps shared set (assets/props/shared/) ----
  'sedan-blue':    { p: 'shared/', fp: [-0.42, -0.3, 1.42, 0.3],  kw: 1.02, dy: 3, lights: [[0.76, 0.87], [0.95, 0.75]], col: '235,242,255' },
  'sedan-black':   { p: 'shared/', fp: [-0.42, -0.3, 1.42, 0.3],  kw: 1.02, dy: 3, lights: [[0.76, 0.87], [0.95, 0.75]], col: '235,242,255' },
  'sedan-red':     { p: 'shared/', fp: [-0.42, -0.3, 1.42, 0.3],  kw: 1.02, dy: 3, lights: [[0.76, 0.87], [0.95, 0.75]], col: '255,236,200' },
  'sedan-taxi':    { p: 'shared/', fp: [-0.42, -0.3, 1.42, 0.3],  kw: 1.02, dy: 3, lights: [[0.76, 0.87], [0.95, 0.75]], col: '255,230,175' },
  'forklift':      { p: 'shared/', fp: [-0.36, -0.26, 0.44, 0.26], kw: 1.08, dy: 2 },
  'rusty-boat':    { p: 'shared/', fp: [-0.42, -0.32, 1.38, 0.32], kw: 1.02, dy: 3 },
  'wagon':         { p: 'shared/', fp: [-0.48, -0.38, 1.48, 0.38], kw: 1.02, dy: 3 },

  'planter':       { p: 'shared/', fp: [-0.4,  -0.34, 0.4,  0.34], kw: 1.02, dy: 2 },
  'dumpster':      { p: 'shared/', fp: [-0.42, -0.3,  0.42, 0.3],  kw: 1.02, dy: 2 },
  'bin':           { p: 'shared/', fp: [-0.2,  -0.2,  0.2,  0.2],  kw: 1.05, dy: 1.5 },
  'phone-box':     { p: 'shared/', fp: [-0.26, -0.26, 0.26, 0.26], kw: 0.92, dy: 1.5 },
  'bus-shelter':   { p: 'shared/', fp: [-0.44, -0.28, 0.44, 0.28], kw: 1.06, dy: 2 },
  'bench':         { p: 'shared/', fp: [-0.42, -0.2,  0.42, 0.2],  kw: 1.0,  dy: 2 },
  'postbox':       { p: 'shared/', fp: [-0.18, -0.18, 0.18, 0.18], kw: 0.95, dy: 1.5 },
  'skip':          { p: 'shared/', fp: [-0.44, -0.3,  0.44, 0.3],  kw: 1.04, dy: 2 },

  'tree':          { p: 'shared/', fp: [-0.46, -0.46, 0.46, 0.46], kw: 1.38, dy: 2 },
  'hedge':         { p: 'shared/', fp: [-0.44, -0.24, 0.44, 0.24], kw: 1.08, dy: 2 },
  'reeds':         { p: 'shared/', fp: [-0.32, -0.32, 0.32, 0.32], kw: 1.05, dy: 2 },
  'stump':         { p: 'shared/', fp: [-0.32, -0.32, 0.32, 0.32], kw: 1.08, dy: 2 },
  'traps':         { p: 'shared/', fp: [-0.36, -0.32, 0.36, 0.32], kw: 1.0,  dy: 1.5 },
  'still':         { p: 'shared/', fp: [-0.34, -0.3,  0.34, 0.3],  kw: 1.05, dy: 2 },
  'lantern':       { p: 'shared/', fp: [-0.18, -0.18, 0.18, 0.18], kw: 1.35, dy: 2 },
  'stilt-shack':   { p: 'shared/', fp: [-0.46, -0.4,  1.46, 0.4],  kw: 1.02, dy: 4 },

  'gas-tank':      { p: 'shared/', fp: [-0.42, -0.3,  0.42, 0.3],  kw: 1.08, dy: 2 },
  'crane-base':    { p: 'shared/', fp: [-0.42, -0.42, 0.42, 0.42], kw: 0.92, dy: 2 },
  'fish-stall':    { p: 'shared/', fp: [-0.42, -0.32, 0.42, 0.32], kw: 1.06, dy: 2 },
  'ice-box':       { p: 'shared/', fp: [-0.34, -0.28, 0.34, 0.28], kw: 1.0,  dy: 1.5 },
  'warehouse':     { p: 'shared/', fp: [-0.48, -0.42, 1.48, 0.42], kw: 1.0,  dy: 3 },
  'press':         { p: 'shared/', fp: [-0.44, -0.36, 1.44, 0.36], kw: 0.88, dy: 3 },
  'pipes':         { p: 'shared/', fp: [-0.44, -0.3,  0.44, 0.3],  kw: 1.04, dy: 2 },
  'beams':         { p: 'shared/', fp: [-0.44, -0.28, 0.44, 0.28], kw: 1.04, dy: 2 },
  'scrap':         { p: 'shared/', fp: [-0.42, -0.38, 0.42, 0.38], kw: 1.06, dy: 2 },
  'workbench':     { p: 'shared/', fp: [-0.42, -0.26, 0.42, 0.26], kw: 1.06, dy: 2 },
  'conveyor':      { p: 'shared/', fp: [-0.44, -0.28, 1.44, 0.28], kw: 1.02, dy: 3 },

  'neon-shop':     { p: 'shared/', fp: [-0.48, -0.4,  1.48, 0.4],  kw: 0.96, dy: 3 },
  'neon-sign':     { p: 'shared/', fp: [-0.2,  -0.2,  0.2,  0.2],  kw: 1.1,  dy: 1.5 },
  'speakers':      { p: 'shared/', fp: [-0.28, -0.28, 0.28, 0.28], kw: 0.92, dy: 1.5 },
  'booth':         { p: 'shared/', fp: [-0.42, -0.36, 0.42, 0.36], kw: 1.04, dy: 2 },
  'rope':          { p: 'shared/', fp: [-0.42, -0.18, 0.42, 0.18], kw: 1.0,  dy: 1.5 },
  'garage':        { p: 'shared/', fp: [-0.48, -0.4,  1.48, 0.4],  kw: 0.98, dy: 3 },
};

// Map each decor name to the art keys it may draw (so each map lazy-loads ONLY the sprites it uses).
const DECOR_KEYS = {
  van: ['truck-grey', 'van-dark', 'van-white', 'truck-wreck'],
  car: ['truck-grey', 'van-dark', 'van-white', 'truck-wreck'],
  wreck: ['truck-wreck'],
  sedan: ['sedan-blue', 'sedan-black', 'sedan-red', 'sedan-taxi', 'truck-wreck'],
  crate: ['crate-wood', 'crate-wrap', 'crate-steel', 'tyres'],
  tyres: ['tyres'],
  barrier: ['barrier-yellow', 'barrier-red'],
  barrel: ['barrel-red', 'barrel-wreck'],
  barrelWreck: ['barrel-wreck'],
  burn: ['barrel-burn'],
  lamp: ['lamp'],
  boat: ['tug'],
  desk: ['desk'],
  shelf: ['shelf'],
  bollard: ['bollard'],
  container: ['container-tex'],
  forklift: ['forklift'],
  rusty_boat: ['rusty-boat'],
  wagon: ['wagon'],
  planter: ['planter'],
  dumpster: ['dumpster'],
  bin: ['bin'],
  phone_box: ['phone-box'],
  bus_shelter: ['bus-shelter'],
  bench: ['bench'],
  postbox: ['postbox'],
  skip: ['skip'],
  tree: ['tree'],
  hedge: ['hedge'],
  reeds: ['reeds'],
  stump: ['stump'],
  traps: ['traps'],
  still: ['still'],
  lantern: ['lantern'],
  stilt_shack: ['stilt-shack'],
  gas_tank: ['gas-tank'],
  crane_base: ['crane-base'],
  fish_stall: ['fish-stall'],
  ice_box: ['ice-box'],
  warehouse: ['warehouse'],
  press: ['press'],
  pipes: ['pipes'],
  beams: ['beams'],
  scrap: ['scrap'],
  workbench: ['workbench'],
  conveyor: ['conveyor'],
  neon_shop: ['neon-shop'],
  neon_sign: ['neon-sign'],
  speakers: ['speakers'],
  booth: ['booth'],
  rope: ['rope'],
  garage: ['garage'],
};

function makeSet(keys) {
  const art = {};
  for (const k of keys) if (ART[k]) art[k] = ART[k];
  return { art };
}

// Per-map art sets (kept exported for tests and diagnostics; unknown/custom maps build on demand from tiles).
export const SETS = {
  docklands: makeSet([
    'truck-grey', 'van-dark', 'van-white', 'truck-wreck',
    'crate-wood', 'crate-wrap', 'crate-steel', 'tyres',
    'barrier-yellow', 'barrier-red', 'barrel-red', 'barrel-burn', 'barrel-wreck',
    'lamp', 'tug', 'desk', 'shelf', 'bollard', 'container-tex',
  ]),
  neon_strip: makeSet([
    'neon-shop', 'dumpster', 'neon-sign', 'bin', 'phone-box', 'bus-shelter', 'lamp',
    'sedan-blue', 'sedan-black', 'sedan-red', 'sedan-taxi', 'truck-wreck',
    'bollard', 'barrel-red', 'barrel-wreck', 'planter', 'barrier-yellow', 'barrier-red',
    'crate-wood', 'crate-wrap', 'crate-steel', 'tyres',
  ]),
  fish_wharf: makeSet([
    'warehouse', 'container-tex', 'bollard', 'crane-base', 'tug', 'fish-stall', 'lamp',
    'crate-wood', 'crate-wrap', 'crate-steel', 'tyres', 'ice-box', 'forklift', 'gas-tank',
    'barrel-red', 'barrel-wreck', 'barrier-yellow', 'barrier-red', 'traps',
  ]),
  club_velvet: makeSet([
    'sedan-blue', 'sedan-black', 'sedan-red', 'sedan-taxi', 'truck-wreck',
    'lamp', 'rope', 'neon-sign', 'barrel-red', 'barrel-wreck', 'bin',
    'dumpster', 'speakers', 'desk', 'booth', 'crate-wood', 'crate-wrap', 'crate-steel', 'tyres',
  ]),
  gator_farm: makeSet([
    'stilt-shack', 'rusty-boat', 'lantern', 'tree', 'reeds', 'still', 'stump',
    'traps', 'tyres', 'barrel-red', 'barrel-wreck', 'crate-wood', 'crate-wrap', 'crate-steel',
  ]),
  foundry: makeSet([
    'desk', 'shelf', 'lamp', 'press', 'gas-tank', 'barrel-red', 'barrel-wreck',
    'skip', 'workbench', 'conveyor', 'pipes', 'beams', 'scrap',
    'crate-wood', 'crate-wrap', 'crate-steel', 'tyres', 'forklift',
  ]),
  rail_sidings: makeSet([
    'beams', 'tyres', 'lamp', 'container-tex', 'wagon', 'scrap', 'crane-base',
    'gas-tank', 'crate-wood', 'crate-wrap', 'crate-steel', 'barrel-red', 'barrel-wreck', 'desk',
  ]),
  back_streets: makeSet([
    'skip', 'desk', 'shelf', 'garage', 'hedge', 'tree', 'bin',
    'crate-wood', 'crate-wrap', 'crate-steel', 'tyres', 'bench', 'lamp',
    'sedan-blue', 'sedan-black', 'sedan-red', 'sedan-taxi', 'truck-wreck', 'barrel-red', 'barrel-wreck',
  ]),
  corner_shop: makeSet([
    'shelf', 'garage', 'bin', 'desk', 'barrel-red', 'barrel-wreck', 'skip', 'lamp',
    'postbox', 'crate-wood', 'crate-wrap', 'crate-steel', 'tyres', 'phone-box',
    'sedan-blue', 'sedan-black', 'sedan-red', 'sedan-taxi', 'van-white', 'truck-grey', 'van-dark', 'truck-wreck',
    'barrier-yellow', 'barrier-red', 'bus-shelter', 'hedge', 'tree', 'bench', 'planter',
  ]),
};

function setFor(m) {
  if (!m) return null;
  if (SETS[m.id]) return SETS[m.id];
  // Custom / dynamically generated map: gather only the sprites needed by its tiles
  if (m.tiles) {
    const keys = new Set();
    for (const row of m.tiles) for (const t of row) {
      const ks = t && t.decor && DECOR_KEYS[t.decor];
      if (ks) for (const k of ks) keys.add(k);
    }
    if (m.canal) keys.add('bollard');
    if (keys.size) { SETS[m.id] = makeSet([...keys]); return SETS[m.id]; }
  }
  return null;
}

const IMG = new Map();
const LOADING = new Map();
let VER = 0;
export const ver = () => VER;

// Start loading a map's art (once); shares already-loaded sprites across maps without refetching.
export function ensure(m) {
  const set = setFor(m);
  if (!set || typeof Image === 'undefined') return false;
  if (set.ready) return true;
  if (set.loading) return false;
  set.loading = true;
  const names = Object.keys(set.art);
  let left = names.length;
  const done = () => { if (--left === 0) { set.ready = true; VER++; } };
  if (!left) { set.ready = true; return true; }
  for (const n of names) {
    if (IMG.has(n)) { done(); continue; }
    const pend = LOADING.get(n);
    if (pend) { pend.push(done); continue; }
    const cbs = [done];
    LOADING.set(n, cbs);
    const im = new Image();
    im.decoding = 'async';
    const fin = (ok) => {
      if (ok) IMG.set(n, im);
      LOADING.delete(n);
      for (const fn of cbs) fn();
    };
    im.onload = () => fin(true);
    im.onerror = () => fin(false);
    im.src = set.art[n].src || DIR + set.art[n].p + n + '.webp';
  }
  return false;
}
export function has(m) { const s = m && SETS[m.id]; return !!(s && s.ready); }
export function img(m, n) { const s = m && SETS[m.id]; return s && s.art[n] && IMG.get(n); }
export function def(m, n) { const s = m && SETS[m.id]; return s && s.art[n]; }

const HX = 29, HY = 14.5;
// Sprite rect for a footprint-fitted prop at tile anchor (sx, sy)
export function rect(d, im, sx, sy, z) {
  const [x0, y0, x1, y1] = d.fp;
  const L = sx + (x0 - y1) * HX * z, R = sx + (x1 - y0) * HX * z, B = sy + (x1 + y1) * HY * z;
  const w = (R - L) * d.kw, h = w * im.height / im.width;
  return { x: (L + R) / 2 - w / 2, y: B + (d.dy || 0) * z - h, w, h };
}
// Soft contact shadow: the footprint, slightly grown, blurred and dark (ambient occlusion under the prop)
export function contact(g, d, sx, sy, z, a = 0.55) {
  const [x0, y0, x1, y1] = d.fp, e = 0.05;
  const pt = (x, y) => [sx + (x - y) * HX * z, sy + (x + y) * HY * z];
  const q = [pt(x0 - e, y0 - e), pt(x1 + e, y0 - e), pt(x1 + e, y1 + e), pt(x0 - e, y1 + e)];
  g.save();
  g.filter = `blur(${Math.max(1, 2.2 * z).toFixed(1)}px)`;
  g.fillStyle = `rgba(4,4,6,${a})`;
  g.beginPath(); g.moveTo(q[0][0], q[0][1]); for (let i = 1; i < 4; i++) g.lineTo(q[i][0], q[i][1]); g.closePath(); g.fill();
  g.filter = 'none';
  const c = pt((x0 + x1) / 2, (y0 + y1) / 2);
  const rx = ((x1 - x0) + (y1 - y0)) * HX * 0.5 * z, ry = rx * 0.5;
  const gr = g.createRadialGradient(c[0], c[1], 0, c[0], c[1], rx);
  gr.addColorStop(0, `rgba(0,0,0,${a * 0.6})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.beginPath(); g.ellipse(c[0], c[1], rx, ry, 0, 0, Math.PI * 2); g.fill();
  g.restore();
}
export function blit(g, m, n, sx, sy, z, shadow = 0.55) {
  const d = def(m, n), im = img(m, n);
  if (!d || !im) return false;
  if (shadow) contact(g, d, sx, sy, z, shadow);
  const r = rect(d, im, sx, sy, z);
  g.drawImage(im, r.x, r.y, r.w, r.h);
  return true;
}

// Vehicle & variant pickers
export function vehicleArt(t, h) { return t.hue === 'grey' ? (h < 0.5 ? 'truck-grey' : 'van-dark') : 'van-white'; }
export function sedanArt(t, h) {
  if (t.hue === 'blue') return 'sedan-blue';
  if (t.hue === 'black') return 'sedan-black';
  if (t.hue === 'red') return 'sedan-red';
  if (t.hue === 'taxi') return 'sedan-taxi';
  return ['sedan-blue', 'sedan-black', 'sedan-red', 'sedan-taxi'][Math.floor(h * 4) % 4];
}
export function crateArt(v, h) { return v === 1 ? 'tyres' : ['crate-wood', 'crate-steel', 'crate-wrap'][Math.floor(h * 3) % 3]; }

// ---------- live emissive parts (drawn every frame over the lit, cached sprite) ----------
const GLOW = new Map();
function glowSprite(col) {
  let c = GLOW.get(col); if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, `rgba(${col},1)`); gr.addColorStop(0.18, `rgba(${col},0.7)`); gr.addColorStop(1, `rgba(${col},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); GLOW.set(col, c); return c;
}
export function headlights(g, m, n, sx, sy, z, mir, now) {
  const d = def(m, n), im = img(m, n);
  if (!d || !im || !d.lights) return;
  const r = rect(d, im, sx, sy, z);
  const X = (fx) => (mir ? 2 * sx - (r.x + fx * r.w) : r.x + fx * r.w);
  g.save();
  g.globalCompositeOperation = 'lighter';
  const gs = glowSprite(d.col);
  for (const [fx, fy] of d.lights) {
    const x = X(fx), y = r.y + fy * r.h;
    g.globalAlpha = 0.85; g.drawImage(gs, x - 3.2 * z, y - 3.2 * z, 6.4 * z, 6.4 * z);
    g.globalAlpha = 0.35; g.drawImage(gs, x - 10 * z, y - 7 * z, 20 * z, 14 * z);
  }
  const dir = mir ? [-1, 1] : [1, 1];
  const ax = sx + dir[0] * 2.2 * HX * z, ay = sy + 2.2 * HY * z;
  g.globalAlpha = 0.16;
  g.save(); g.translate(ax, ay); g.rotate(dir[0] * 0.4636);
  g.drawImage(gs, -26 * z, -9 * z, 52 * z, 18 * z);
  g.restore();
  g.restore();
}
export function embers(g, m, n, sx, sy, z, mir, now) {
  const d = def(m, n), im = img(m, n);
  if (!d || !im || !d.embers) return;
  const r = rect(d, im, sx, sy, z), t = (now || 0) / 1000;
  g.save(); g.globalCompositeOperation = 'lighter';
  const gs = glowSprite('255,120,40');
  d.embers.forEach(([fx, fy], i) => {
    const x = mir ? 2 * sx - (r.x + fx * r.w) : r.x + fx * r.w, y = r.y + fy * r.h;
    g.globalAlpha = 0.35 + 0.25 * Math.sin(t * 5 + i * 2.3) * Math.sin(t * 1.7 + i);
    g.drawImage(gs, x - 9 * z, y - 7 * z, 18 * z, 14 * z);
  });
  g.restore();
}
