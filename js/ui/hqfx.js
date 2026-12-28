// v0.28 HQ visual overhaul: the Hideout / turf map gets the look-dev pass used on the tactical maps.
// Cached multi-octave fBm relief on the ground, weathered dressed building sprites with emissive window
// bloom, a per-building neon sign (vector, no emoji), instanced urban clutter and foliage along the
// streets, wet-tarmac puddles that mirror nearby neon, volumetric streetlamp cones, steam / mist / rain
// particles and a noir grade. Everything heavy is baked once into offscreen canvases; the live layer only
// blits sprites. Purely visual: nothing here reads or writes game rules, and clutter is never tappable.

const reliefCache = new Map();
function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

// Seamless multi-octave value noise turned into directional relief (lit from the top-left streetlamps).
export function reliefTile(n = 256, seed = 71, wet = true) {
  const key = n + '|' + seed + '|' + (wet ? 1 : 0);
  if (reliefCache.has(key)) return reliefCache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d');
  const im = g.createImageData(n, n);
  const h = new Float32Array(n * n);
  const grid = (sz, k) => { const a = new Float32Array(sz * sz); const r = rng(seed + k * 7919); for (let i = 0; i < a.length; i++) a[i] = r(); return a; };
  const smp = (gr, sz, x, y) => {
    const gx = (x / n) * sz, gy = (y / n) * sz;
    const x0 = Math.floor(gx) % sz, y0 = Math.floor(gy) % sz, x1 = (x0 + 1) % sz, y1 = (y0 + 1) % sz;
    const fx = gx - Math.floor(gx), fy = gy - Math.floor(gy), ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = gr[y0 * sz + x0], b = gr[y0 * sz + x1], c0 = gr[y1 * sz + x0], d = gr[y1 * sz + x1];
    return (a + (b - a) * ux) * (1 - uy) + (c0 + (d - c0) * ux) * uy;
  };
  const G = [grid(4, 1), grid(8, 2), grid(16, 3), grid(32, 4), grid(64, 5), grid(128, 6)];
  const W = [0.26, 0.22, 0.18, 0.14, 0.11, 0.09];
  const rr = rng(seed + 99);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let v = 0; for (let o = 0; o < G.length; o++) v += smp(G[o], [4, 8, 16, 32, 64, 128][o], x, y) * W[o];
    const fine = smp(G[5], 128, x, y);
    if (fine < 0.18) v -= 0.3 * (0.18 - fine) / 0.18; // micro pits
    h[y * n + x] = v + rr() * 0.05;
  }
  const lx = -0.62, ly = -0.78, d = im.data;
  for (let y = 0; y < n; y++) {
    const ym = (y - 1 + n) % n, yp = (y + 1) % n;
    for (let x = 0; x < n; x++) {
      const xm = (x - 1 + n) % n, xp = (x + 1) % n;
      const slope = (h[y * n + xp] - h[y * n + xm]) * lx + (h[yp * n + x] - h[ym * n + x]) * ly;
      const relief = slope * 5.2 + (h[y * n + x] - 0.5) * 0.3;
      const i = (y * n + x) * 4;
      if (relief >= 0) {
        d[i] = wet ? 206 : 232; d[i + 1] = wet ? 220 : 226; d[i + 2] = wet ? 240 : 210;
        d[i + 3] = Math.min(120, Math.floor(Math.pow(Math.min(1, relief), 1.1) * (wet ? 100 : 80)));
      } else {
        d[i] = 6; d[i + 1] = 8; d[i + 2] = 12;
        d[i + 3] = Math.min(150, Math.floor(Math.pow(Math.min(1, -relief), 1.05) * 130));
      }
    }
  }
  g.putImageData(im, 0, 0);
  reliefCache.set(key, c);
  return c;
}

// ---------------------------------------------------------------- ground dressing (baked into the ground cache)
// Called in canvas-pixel space of the ground bake (W x H diamond), before the edge fade.
export function dressGround(g, W, H, seed, isoScale, roads, lots, decals, N, tileToCanvas) {
  // 1. relief: fBm micro-surface over everything, a touch stronger on the paved streets
  g.save();
  const pat = g.createPattern(reliefTile(256, 71 + (seed % 7), true), 'repeat');
  g.globalAlpha = 0.85; g.fillStyle = pat; g.fillRect(0, 0, W, H + 40);
  g.restore();
  // 2. noir tone: cool the dirt toward blue-grey night, keep it readable
  g.save(); g.globalCompositeOperation = 'multiply';
  const tone = g.createLinearGradient(0, 0, W, H);
  tone.addColorStop(0, 'rgba(150,156,172,1)'); tone.addColorStop(1, 'rgba(118,126,150,1)');
  g.fillStyle = tone; g.fillRect(0, 0, W, H + 40); g.restore();
  // 3. wet sheen streaks and kerb lines along the roads (tile space)
  g.save();
  g.setTransform(isoScale, isoScale / 2, -isoScale, isoScale / 2, W / 2, 0);
  for (const r of roads) {
    for (const [x, y] of r.cells) {
      const k = ((x * 7 + y * 13) % 5) / 5;
      g.fillStyle = 'rgba(170,190,220,' + (0.035 + k * 0.04).toFixed(3) + ')';
      g.fillRect(x + 0.1, y + 0.35 + k * 0.2, 0.8, 0.08);
    }
  }
  // kerbs: pale edge where asphalt meets dirt (drawn as thin light lines on road cell borders)
  const roadSet = new Set(roads.flatMap((r) => r.cells.map(([x, y]) => x + ',' + y)));
  g.strokeStyle = 'rgba(190,185,170,0.22)'; g.lineWidth = 0.05;
  g.beginPath();
  for (const key of roadSet) {
    const [x, y] = key.split(',').map(Number);
    if (!roadSet.has(x + ',' + (y - 1))) { g.moveTo(x, y); g.lineTo(x + 1, y); }
    if (!roadSet.has(x + ',' + (y + 1))) { g.moveTo(x, y + 1); g.lineTo(x + 1, y + 1); }
    if (!roadSet.has((x - 1) + ',' + y)) { g.moveTo(x, y); g.lineTo(x, y + 1); }
    if (!roadSet.has((x + 1) + ',' + y)) { g.moveTo(x + 1, y); g.lineTo(x + 1, y + 1); }
  }
  g.stroke();
  // slab joints on the concrete lots
  g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 0.03;
  g.beginPath();
  for (const lot of lots) {
    for (let x = lot.x; x <= lot.x + lot.w; x += 2) { g.moveTo(x, lot.y); g.lineTo(x, lot.y + lot.h); }
    for (let y = lot.y; y <= lot.y + lot.h; y += 2) { g.moveTo(lot.x, y); g.lineTo(lot.x + lot.w, y); }
  }
  g.stroke();
  // 4. puddles: dark wet mirror with a sky reflection streak and a bright rim on the lamp side
  for (const d of decals) {
    if (d.k !== 'puddle') continue;
    g.save(); g.translate(d.x, d.y); g.scale(d.r * 1.15, d.r * 0.62);
    const gr = g.createRadialGradient(-0.1, -0.1, 0.05, 0, 0, 1);
    gr.addColorStop(0, 'rgba(70,84,120,0.55)'); gr.addColorStop(0.6, 'rgba(26,30,44,0.6)'); gr.addColorStop(0.92, 'rgba(12,12,18,0.35)'); gr.addColorStop(1, 'rgba(10,10,14,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(200,210,235,0.28)'; g.lineWidth = 0.05; g.beginPath(); g.arc(0, 0, 0.9, Math.PI * 1.05, Math.PI * 1.75); g.stroke();
    g.fillStyle = 'rgba(190,205,235,0.16)'; g.beginPath(); g.ellipse(-0.2, -0.15, 0.45, 0.12, -0.3, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  // drains on the roads
  let k = 0;
  for (const r of roads) for (const [x, y] of r.cells) {
    if (((x * 3 + y * 5) % 9) !== 0) continue;
    k++;
    g.fillStyle = 'rgba(8,8,10,0.75)'; g.fillRect(x + 0.38, y + 0.4, 0.24, 0.2);
    g.strokeStyle = 'rgba(150,150,150,0.35)'; g.lineWidth = 0.015;
    for (let s = 0; s < 3; s++) { g.beginPath(); g.moveTo(x + 0.4, y + 0.44 + s * 0.05); g.lineTo(x + 0.6, y + 0.44 + s * 0.05); g.stroke(); }
  }
  g.restore();
  g.setTransform(1, 0, 0, 1, 0, 0);
}

// ---------------------------------------------------------------- dressed building sprites
// Each sprite is baked once: subtle relief weathering, cooler noir shadows, and an emissive layer of its
// warm windows / existing neon, bloomed. Returns { cv, glow, pad } in sprite pixels.
const dressCache = new Map();
export function dressed(name, im) {
  if (!im || !im.complete || !im.naturalWidth) return null;
  const hit = dressCache.get(name);
  if (hit) return hit;
  const w = im.naturalWidth, h = im.naturalHeight, pad = 22;
  const cv = document.createElement('canvas'); cv.width = w + pad * 2; cv.height = h + pad * 2;
  const g = cv.getContext('2d');
  g.drawImage(im, pad, pad);
  // weathering relief, only where the sprite is
  g.save(); g.globalCompositeOperation = 'source-atop';
  g.globalAlpha = 0.38; g.fillStyle = g.createPattern(reliefTile(256, 131, false), 'repeat'); g.fillRect(0, 0, cv.width, cv.height);
  // cool shadow wash in the lower part (ambient occlusion toward the ground)
  const ao = g.createLinearGradient(0, pad + h * 0.55, 0, pad + h);
  ao.addColorStop(0, 'rgba(20,26,48,0)'); ao.addColorStop(1, 'rgba(14,18,40,0.38)');
  g.fillStyle = ao; g.fillRect(0, 0, cv.width, cv.height);
  g.restore();
  // emissive extraction: warm bright pixels (lit windows, lamps) and saturated neon pixels
  const src = g.getImageData(0, 0, cv.width, cv.height).data;
  const em = document.createElement('canvas'); em.width = cv.width; em.height = cv.height;
  const eg = em.getContext('2d'); const out = eg.createImageData(cv.width, cv.height); const o = out.data;
  let count = 0;
  for (let i = 0; i < src.length; i += 4) {
    const r = src[i], gg = src[i + 1], b = src[i + 2], a = src[i + 3];
    if (a < 40) continue;
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), sat = mx ? (mx - mn) / mx : 0;
    const warm = r > 170 && gg > 110 && r > b + 50 && gg > b + 20;
    const neon = sat > 0.55 && mx > 150 && (b > 120 || r > 170);
    if (warm || neon) { o[i] = r; o[i + 1] = gg; o[i + 2] = b; o[i + 3] = Math.min(255, a); count++; }
  }
  eg.putImageData(out, 0, 0);
  const glow = document.createElement('canvas'); glow.width = cv.width; glow.height = cv.height;
  const bg = glow.getContext('2d');
  bg.filter = 'blur(7px)'; bg.drawImage(em, 0, 0); bg.drawImage(em, 0, 0);
  bg.filter = 'blur(2px)'; bg.drawImage(em, 0, 0);
  bg.filter = 'none';
  // bake the bloom into the dressed sprite once, so drawing it costs a single blit (no per-frame 'lighter')
  g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.85; g.drawImage(glow, 0, 0); g.restore();
  const res = { cv, glow, pad, emissive: count };
  dressCache.set(name, res);
  return res;
}

// ---------------------------------------------------------------- neon signs (vector)
// col = tube colour, kind = icon. Signs are small plates mounted on the front face, lower-right of the sprite.
export const NEON = {
  hq1: { col: '#ffb347', kind: 'fang', text: 'DEN' }, hq2: { col: '#ffb347', kind: 'fang', text: 'DEN' }, hq3: { col: '#ffc35c', kind: 'fang', text: 'DEN' },
  stall: { col: '#ffd166', kind: 'tag', text: 'DEALS' },
  carwash: { col: '#4fd8ff', kind: 'drop', text: 'WASH' },
  phone: { col: '#7dff9a', kind: 'phone', text: 'PHONE' },
  pawn: { col: '#ffd24a', kind: 'balls', text: 'PAWN' },
  chop: { col: '#ff7a3c', kind: 'wrench', text: 'CHOP' },
  club: { col: '#ff3ad2', kind: 'note', text: 'CLUB' },
  casino: { col: '#ff4f6d', kind: 'dice', text: 'CASINO' },
  crypto: { col: '#3cf0c8', kind: 'coin', text: 'COIN' },
  docks: { col: '#ffb347', kind: 'box', text: 'DOCKS' },
  radio: { col: '#ff5a4e', kind: 'wave', text: 'RADIO' },
  pit: { col: '#ff6a3c', kind: 'fist', text: 'PIT' },
  strongbox: { col: '#ffd24a', kind: 'lock', text: '' },
  ledger: { col: '#9fe07a', kind: 'book', text: 'LEDGER' },
  gym: { col: '#ff9a3c', kind: 'bell', text: 'GYM' },
  bunk: { col: '#ffc98a', kind: 'moon', text: '' },
  armoury: { col: '#ff5a4e', kind: 'bullet', text: 'ARMS' },
  clinic: { col: '#ff2f45', kind: 'cross', text: 'CLINIC' },
  hospital: { col: '#ff2f45', kind: 'cross', text: 'HOSPITAL' },
  factory: { col: '#ffb347', kind: 'gear', text: 'WORKS' },
  workshop: { col: '#ffb347', kind: 'gear', text: '' },
  scrapyard: { col: '#ff9a3c', kind: 'magnet', text: 'SCRAP' },
  stitch: { col: '#d98cff', kind: 'needle', text: 'STITCH' },
  chemshed: { col: '#9dff3c', kind: 'flask', text: 'CHEM' },
  family: { col: '#ffd24a', kind: 'fang', text: 'FAMILY' },
  sniper: { col: '#ff5a4e', kind: 'scope', text: '' },
  turret: { col: '#ff5a4e', kind: 'scope', text: '' },
};
export function neonFor(type, sprite) { return NEON[sprite] || NEON[type] || null; }

const signCache = new Map();
// Baked sign sprite: dark plate, glowing tube border, icon. Size in world px at zoom 1.
export function signSprite(spec) {
  const key = spec.kind + '|' + spec.col + '|' + spec.text;
  if (signCache.has(key)) return signCache.get(key);
  const S = 3; // bake at 3x for crispness on retina
  const text = ''; // icon-only: text plates collided with neighbouring buildings
  const w = 22, h = 22, pad = 12;
  const cv = document.createElement('canvas'); cv.width = (w + pad * 2) * S; cv.height = (h + pad * 2) * S;
  const g = cv.getContext('2d'); g.scale(S, S); g.translate(pad, pad);
  // plate
  g.fillStyle = 'rgba(12,10,12,0.88)'; g.strokeStyle = 'rgba(70,64,60,0.9)'; g.lineWidth = 1;
  rr(g, 0, 0, w, h, 3); g.fill(); g.stroke();
  // tube border with bloom
  g.save(); g.shadowColor = spec.col; g.shadowBlur = 9; g.strokeStyle = spec.col; g.lineWidth = 1.6;
  rr(g, 2, 2, w - 4, h - 4, 2.5); g.stroke(); g.stroke(); g.restore();
  g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 0.6; rr(g, 2, 2, w - 4, h - 4, 2.5); g.stroke();
  // icon
  const ix = text ? 12 : w / 2, iy = h / 2;
  g.save(); g.translate(ix, iy); g.shadowColor = spec.col; g.shadowBlur = 7; g.strokeStyle = spec.col; g.fillStyle = spec.col; g.lineWidth = 1.8; g.lineCap = 'round'; g.lineJoin = 'round';
  icon(g, spec.kind, spec.col); g.restore();
  if (text) {
    g.save(); g.font = '700 10px Oswald, "Arial Narrow", sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left';
    g.shadowColor = spec.col; g.shadowBlur = 6; g.fillStyle = '#fff4e0'; g.fillText(text, 21, iy + 0.5); g.restore();
  }
  const res = { cv, w: w + pad * 2, h: h + pad * 2, pad };
  signCache.set(key, res);
  return res;
}
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function icon(g, kind, col) {
  const L = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
  switch (kind) {
    case 'cross': {
      // medical cross: crimson tube with an emerald core
      g.fillRect(-2.2, -6.5, 4.4, 13); g.fillRect(-6.5, -2.2, 13, 4.4);
      g.shadowColor = '#3dffb0'; g.fillStyle = '#3dffb0'; g.fillRect(-1, -5.2, 2, 10.4); g.fillRect(-5.2, -1, 10.4, 2);
      break; }
    case 'fang': g.beginPath(); g.moveTo(-5, -5); g.lineTo(5, -5); g.lineTo(2.5, 6); g.lineTo(0.5, -1); g.lineTo(-1.5, 6); g.closePath(); g.stroke(); break;
    case 'drop': g.beginPath(); g.moveTo(0, -6); g.quadraticCurveTo(5, 1, 0, 6); g.quadraticCurveTo(-5, 1, 0, -6); g.stroke(); break;
    case 'phone': rr(g, -3.5, -6.5, 7, 13, 1.5); g.stroke(); break;
    case 'balls:': break;
    case 'balls': for (const [x, y] of [[-3, 2], [3, 2], [0, -3]]) { g.beginPath(); g.arc(x, y, 2.6, 0, Math.PI * 2); g.stroke(); } break;
    case 'wrench': L([[-5, 5], [3, -3]]); g.beginPath(); g.arc(4, -4, 2.6, 0.6, 5.2); g.stroke(); break;
    case 'note': g.beginPath(); g.arc(-3, 4, 2.2, 0, Math.PI * 2); g.stroke(); L([[-1, 4], [-1, -5], [5, -6.5], [5, 2]]); g.beginPath(); g.arc(3, 2.5, 2.2, 0, Math.PI * 2); g.stroke(); break;
    case 'dice': rr(g, -5.5, -5.5, 11, 11, 2); g.stroke(); for (const [x, y] of [[-2.5, -2.5], [2.5, 2.5], [0, 0]]) { g.beginPath(); g.arc(x, y, 1, 0, Math.PI * 2); g.fill(); } break;
    case 'coin': g.beginPath(); g.arc(0, 0, 6, 0, Math.PI * 2); g.stroke(); L([[0, -3.5], [0, 3.5]]); break;
    case 'box': L([[-5, -2], [0, -5], [5, -2], [5, 4], [0, 6.5], [-5, 4], [-5, -2]]); L([[-5, -2], [0, 0.8], [5, -2]]); L([[0, 0.8], [0, 6.5]]); break;
    case 'tag': L([[-6, -3], [1, -6], [6, -1], [-1, 6], [-6, 1], [-6, -3]]); break;
    case 'wave': for (let k = 1; k <= 3; k++) { g.beginPath(); g.arc(0, 4, k * 2.4, Math.PI * 1.2, Math.PI * 1.8); g.stroke(); } g.beginPath(); g.arc(0, 4, 1.2, 0, Math.PI * 2); g.fill(); break;
    case 'fist': rr(g, -5, -3, 10, 7, 2); g.stroke(); L([[-5, -3], [-5, -5.5], [4, -5.5], [4, -3]]); break;
    case 'lock': rr(g, -5, -1, 10, 7.5, 1.5); g.stroke(); g.beginPath(); g.arc(0, -1, 3.2, Math.PI, 0); g.stroke(); break;
    case 'book': L([[-6, -4], [0, -2.5], [6, -4], [6, 4.5], [0, 6], [-6, 4.5], [-6, -4]]); L([[0, -2.5], [0, 6]]); break;
    case 'bell': g.beginPath(); g.arc(0, -1, 5, Math.PI, 0); g.lineTo(6, 3.5); g.lineTo(-6, 3.5); g.closePath(); g.stroke(); L([[-2, -1], [-6.5, -1]]); L([[2, -1], [6.5, -1]]); break;
    case 'moon': g.beginPath(); g.arc(0, 0, 6, 0.6, Math.PI * 1.7); g.arc(2.5, -1.5, 4.8, Math.PI * 1.55, 0.9, true); g.closePath(); g.fill(); break;
    case 'bullet': rr(g, -2, -1, 4, 7.5, 0.8); g.stroke(); g.beginPath(); g.moveTo(-2, -1); g.quadraticCurveTo(0, -7.5, 2, -1); g.stroke(); break;
    case 'gear': g.beginPath(); g.arc(0, 0, 3, 0, Math.PI * 2); g.stroke(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; L([[Math.cos(a) * 4, Math.sin(a) * 4], [Math.cos(a) * 6.5, Math.sin(a) * 6.5]]); } break;
    case 'magnet': g.beginPath(); g.arc(0, 0, 5, Math.PI, 0); g.stroke(); L([[-5, 0], [-5, 5]]); L([[5, 0], [5, 5]]); break;
    case 'needle': L([[-5, 5], [4, -4]]); g.beginPath(); g.arc(5, -5, 1.6, 0, Math.PI * 2); g.stroke(); break;
    case 'flask': L([[-2, -6], [-2, -2], [-6, 5], [6, 5], [2, -2], [2, -6]]); L([[-3, -6], [3, -6]]); break;
    case 'scope': g.beginPath(); g.arc(0, 0, 6, 0, Math.PI * 2); g.stroke(); L([[-8, 0], [-3, 0]]); L([[3, 0], [8, 0]]); L([[0, -8], [0, -3]]); L([[0, 3], [0, 8]]); break;
    default: g.beginPath(); g.arc(0, 0, 4, 0, Math.PI * 2); g.stroke();
  }
}

// ---------------------------------------------------------------- clutter sprites (baked once)
const propCache = new Map();
function prop(kind) {
  if (propCache.has(kind)) return propCache.get(kind);
  const cv = document.createElement('canvas'); const S = 2;
  const W = 80, H = 110; cv.width = W * S; cv.height = H * S;
  const g = cv.getContext('2d'); g.scale(S, S);
  const ax = W / 2, ay = H - 8; // anchor = ground point
  g.translate(ax, ay);
  // contact shadow
  g.fillStyle = 'rgba(0,0,0,0.38)'; g.beginPath(); g.ellipse(2, 0, 14, 5, 0, 0, Math.PI * 2); g.fill();
  switch (kind) {
    case 'lamp': {
      g.fillStyle = '#1b1c20'; g.fillRect(-1.6, -70, 3.2, 70);
      g.fillStyle = '#2a2c32'; g.fillRect(-3, -3, 6, 3);
      g.strokeStyle = '#1b1c20'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(0, -70); g.quadraticCurveTo(0, -78, 10, -78); g.stroke();
      g.fillStyle = '#2c2e34'; g.beginPath(); g.moveTo(5, -78); g.lineTo(16, -78); g.lineTo(14, -73); g.lineTo(7, -73); g.closePath(); g.fill();
      g.fillStyle = '#ffd79a'; g.fillRect(7.5, -73.5, 6, 1.8);
      break; }
    case 'bollard': {
      g.fillStyle = '#23252a'; rr(g, -3, -14, 6, 14, 2); g.fill();
      g.fillStyle = '#d8c27a'; g.fillRect(-3, -11, 6, 2);
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(-2.4, -14, 1.4, 13);
      break; }
    case 'crate': {
      isoBox(g, 0, 0, 16, 9, 13, '#5a4128', '#6e5030', '#46321e');
      g.strokeStyle = 'rgba(20,12,6,0.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-8, -13 - 4); g.lineTo(8, -13 + 4); g.stroke();
      break; }
    case 'dumpster': {
      // steel skip: ribbed sides, rust streaks, lid propped open with bags
      isoBox(g, 0, 0, 28, 14, 13, '#2d4739', '#3a5a48', '#22382c');
      g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 0.8;
      for (let k = -9; k <= 9; k += 4.5) { g.beginPath(); g.moveTo(k, -13 + Math.abs(k) * 0.5 - 6.2); g.lineTo(k, Math.abs(k) * 0.5 - 0.5 + 0); g.stroke(); }
      g.fillStyle = '#1b2a22'; g.beginPath(); g.moveTo(-14, -13 - 7); g.lineTo(-1, -13 - 1); g.lineTo(12, -13 - 8); g.lineTo(-1, -13 - 14); g.closePath(); g.fill();
      g.fillStyle = '#3d3a36'; g.beginPath(); g.ellipse(-3, -20, 4, 2.5, 0.3, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(150,80,40,0.55)'; g.fillRect(-11, -9, 1.6, 6); g.fillRect(6, -7, 1.4, 5);
      g.fillStyle = 'rgba(220,220,200,0.35)'; g.fillRect(-4, -10, 7, 2.2);
      break; }
    case 'bin': {
      g.fillStyle = '#34383a'; g.beginPath(); g.ellipse(0, -16, 7, 3, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#3f4446'; g.fillRect(-7, -16, 14, 15); g.beginPath(); g.ellipse(0, -1, 7, 3, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.4)'; for (let k = -4; k <= 4; k += 4) { g.beginPath(); g.moveTo(k, -15); g.lineTo(k, -1); g.stroke(); }
      g.fillStyle = '#ff8a3c'; g.beginPath(); g.ellipse(0, -16, 5, 2, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffd27a'; g.beginPath(); g.ellipse(0, -17.5, 2.5, 3.5, 0, 0, Math.PI * 2); g.fill();
      break; }
    case 'planter': {
      isoBox(g, 0, 0, 18, 9, 7, '#4a3a30', '#5a463a', '#3a2c24');
      for (let k = 0; k < 9; k++) { const x = -7 + k * 1.8, hgt = 6 + ((k * 7) % 5); g.strokeStyle = k % 2 ? '#4f6a38' : '#3d5a30'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x, -9); g.quadraticCurveTo(x + (k % 2 ? 3 : -3), -9 - hgt * 0.6, x + (k % 2 ? 1 : -2), -9 - hgt); g.stroke(); }
      break; }
    case 'weeds': {
      for (let k = 0; k < 7; k++) { const x = -6 + k * 2, hgt = 4 + ((k * 5) % 6); g.strokeStyle = k % 2 ? '#5a6a3a' : '#46562e'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + 2, -hgt * 0.5, x + (k % 2 ? 3 : -2), -hgt); g.stroke(); }
      break; }
    case 'fence': {
      // chain-link panel running along the iso x axis
      g.strokeStyle = '#3a3d42'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-18, 9); g.lineTo(-18, -16); g.moveTo(18, -9); g.lineTo(18, -34); g.stroke();
      g.strokeStyle = 'rgba(150,155,160,0.45)'; g.lineWidth = 0.6;
      g.save(); g.beginPath(); g.moveTo(-18, -16); g.lineTo(18, -34); g.lineTo(18, -9); g.lineTo(-18, 9); g.closePath(); g.clip();
      for (let k = -40; k < 40; k += 4) { g.beginPath(); g.moveTo(k, -40); g.lineTo(k + 30, 20); g.stroke(); g.beginPath(); g.moveTo(k, 20); g.lineTo(k + 30, -40); g.stroke(); }
      g.restore();
      g.strokeStyle = '#4a4d52'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-18, -16); g.lineTo(18, -34); g.stroke();
      break; }
    case 'hydrant': {
      g.fillStyle = '#8e2a24'; rr(g, -3.5, -12, 7, 12, 2); g.fill(); g.fillStyle = '#a8352c'; g.fillRect(-4.5, -13, 9, 2.5);
      g.fillStyle = '#6e201c'; g.fillRect(-6, -8, 12, 2.5);
      break; }
    case 'pallet': {
      g.fillStyle = '#5a4630'; g.beginPath(); g.moveTo(-12, 0); g.lineTo(0, -6); g.lineTo(12, 0); g.lineTo(0, 6); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(20,12,6,0.5)'; for (let k = -6; k <= 6; k += 4) { g.beginPath(); g.moveTo(k - 5, -k * 0.5 + 2.5); g.lineTo(k + 5, -k * 0.5 - 2.5); g.stroke(); }
      break; }
  }
  const res = { cv, ax, ay, W, H };
  propCache.set(kind, res);
  return res;
}
function isoBox(g, x, y, w, d, h, left, top, right) {
  const hw = w / 2, hd = d / 2;
  g.fillStyle = top; g.beginPath(); g.moveTo(x, y - h - hd); g.lineTo(x + hw, y - h); g.lineTo(x, y - h + hd); g.lineTo(x - hw, y - h); g.closePath(); g.fill();
  g.fillStyle = left; g.beginPath(); g.moveTo(x - hw, y - h); g.lineTo(x, y - h + hd); g.lineTo(x, y + hd); g.lineTo(x - hw, y); g.closePath(); g.fill();
  g.fillStyle = right; g.beginPath(); g.moveTo(x + hw, y - h); g.lineTo(x, y - h + hd); g.lineTo(x, y + hd); g.lineTo(x + hw, y); g.closePath(); g.fill();
}
export function drawProp(g, kind, wx, wy, scale = 1, flip = false) {
  const p = prop(kind);
  if (flip) {
    g.save(); g.translate(wx, wy); g.scale(-scale, scale);
    g.drawImage(p.cv, -p.ax, -p.ay, p.W, p.H);
    g.restore();
  } else {
    // no transform change: plain blits are much cheaper than save/translate/scale/restore per prop
    g.drawImage(p.cv, wx - p.ax * scale, wy - p.ay * scale, p.W * scale, p.H * scale);
  }
}

// soft light sprites
const softCache = new Map();
export function softSprite(col) {
  if (softCache.has(col)) return softCache.get(col);
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  gr.addColorStop(0, col.replace('A)', '0.85)')); gr.addColorStop(0.4, col.replace('A)', '0.32)')); gr.addColorStop(1, col.replace('A)', '0)'));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  softCache.set(col, cv);
  return cv;
}
let coneCv = null;
export function coneSprite() {
  if (coneCv) return coneCv;
  const cv = document.createElement('canvas'); cv.width = 96; cv.height = 128;
  const g = cv.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, 'rgba(255,214,150,0.42)'); gr.addColorStop(1, 'rgba(255,200,130,0)');
  g.fillStyle = gr; g.beginPath(); g.moveTo(44, 0); g.lineTo(52, 0); g.lineTo(92, 128); g.lineTo(4, 128); g.closePath(); g.fill();
  coneCv = cv;
  return cv;
}

export function rgbaOf(hex) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},A)`;
}

// ---------------------------------------------------------------- clutter placement (deterministic per seed + layout)
let clutterCache = { key: '', list: [] };
export function clutterFor(st, items) {
  const seed = st.base.seed >>> 0;
  let key = String(seed);
  for (const b of st.base.buildings) key += `|${b.x},${b.y},${b.t}`;
  for (const o of st.base.obstacles) key += `|${o.x},${o.y}`;
  if (clutterCache.key === key) return clutterCache.list;
  const N = 40;
  const occ = new Set();
  // only the tiles an item stands on are blocked, so street furniture can sit right beside junk and buildings
  for (const it of items) for (let y = it.y; y < it.y + it.s; y++) for (let x = it.x; x < it.x + it.s; x++) occ.add(x + ',' + y);
  // roadsFor imported lazily to avoid a cycle: base.js does not import ui
  const roads = ROADSFN ? ROADSFN(seed) : [];
  const roadSet = new Set(roads.flatMap((r) => r.cells.map(([x, y]) => x + ',' + y)));
  const beside = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => roadSet.has((x + a) + ',' + (y + b)));
  const r = rng(seed ^ 0x51f3a9);
  const out = [];
  const kindsRoad = ['lamp', 'bollard', 'bollard', 'hydrant', 'bin'];
  const kindsEdge = ['crate', 'dumpster', 'planter', 'pallet', 'weeds', 'weeds', 'fence', 'crate'];
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
    const k = x + ',' + y;
    if (occ.has(k) || roadSet.has(k)) continue;
    if (!beside(x, y)) continue;
    const v = r();
    if (v > 0.62) continue;
    // v0.29: only streetlamps remain. The blocky dumpsters, crates, hydrants, bins, pallets and fences are gone.
    const lampSlot = ((x + y) % 6) === 0;
    if (!(lampSlot && v < 0.2)) continue;
    const kind = 'lamp';
    out.push({ id: 'c' + x + '_' + y, kind, x: x + 0.5, y: y + 0.5, sc: kind === 'lamp' ? 1 : 0.85 + r() * 0.3, flip: r() < 0.5 });
  }
  clutterCache = { key, list: out };
  return out;
}
let ROADSFN = null;
export function setRoadsFn(fn) { ROADSFN = fn; }

// Pre-flipped, vertically squashed, faded mirror of a building sprite for wet ground.
const reflCache = new Map();
export function reflection(name, im) {
  if (!im || !im.complete || !im.naturalWidth) return null;
  const hit = reflCache.get(name);
  if (hit) return hit;
  const w = im.naturalWidth, h = im.naturalHeight;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = Math.ceil(h * 0.55);
  const g = cv.getContext('2d');
  g.translate(0, cv.height); g.scale(1, -1);
  g.drawImage(im, 0, 0);
  // fade toward the far end of the reflection
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'destination-in';
  const gr = g.createLinearGradient(0, 0, 0, cv.height);
  gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, cv.height);
  reflCache.set(name, cv);
  return cv;
}

let shadowCv = null;
export function shadowSprite() {
  if (shadowCv) return shadowCv;
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64;
  const g = cv.getContext('2d');
  const a = g.createRadialGradient(64, 32, 4, 64, 32, 62);
  a.addColorStop(0, 'rgba(0,0,0,0.75)'); a.addColorStop(0.62, 'rgba(0,0,0,0.55)'); a.addColorStop(0.86, 'rgba(0,0,0,0.22)'); a.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = a; g.save(); g.translate(64, 32); g.scale(1, 0.5); g.translate(-64, -32); g.beginPath(); g.arc(64, 32, 62, 0, Math.PI * 2); g.fill(); g.restore();
  shadowCv = cv;
  return cv;
}

// ---------------------------------------------------------------- v0.29 rainy dockside quay (south-west edge, j = N)
// The canal runs outside the lower-left edge of the diamond. Geometry is in world px (tileToWorld space).
export function quayGeom(N = 40, TW = 64, TH = 32) {
  const L = { x: -N * TW / 2, y: N * TH / 2 }; // left corner
  const B = { x: 0, y: N * TH };               // bottom corner
  const ex = B.x - L.x, ey = B.y - L.y, el = Math.hypot(ex, ey);
  const t = { x: ex / el, y: ey / el };
  const n = { x: -t.y, y: t.x }; // outward (down-left)
  return { L, B, t, n, len: el };
}
const QP = (q, s, d) => ({ x: q.L.x + q.t.x * s + q.n.x * d, y: q.L.y + q.t.y * s + q.n.y * d });
function quad(g, pts) { g.beginPath(); g.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y); g.closePath(); }

// Static quay: stone wall face, coping, timber fenders. Drawn in world space after the ground.
export function drawQuay(g, N = 40) {
  const q = quayGeom(N);
  const wallH = 26; // vertical drop of the wall face on screen
  g.save();
  // wall face (vertical)
  const a0 = QP(q, -10, 2), a1 = QP(q, q.len + 10, 2);
  g.beginPath(); g.moveTo(a0.x, a0.y); g.lineTo(a1.x, a1.y); g.lineTo(a1.x, a1.y + wallH); g.lineTo(a0.x, a0.y + wallH); g.closePath();
  const wg = g.createLinearGradient(0, a0.y - 20, 0, a1.y + wallH);
  wg.addColorStop(0, '#3a3a3c'); wg.addColorStop(0.5, '#2a2a2d'); wg.addColorStop(1, '#121316');
  g.fillStyle = wg; g.fill();
  // stone courses and block joints
  g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 1;
  for (let r = 1; r < 3; r++) { g.beginPath(); g.moveTo(a0.x, a0.y + r * 8); g.lineTo(a1.x, a1.y + r * 8); g.stroke(); }
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  for (let s = 0, k = 0; s < q.len; s += 22, k++) {
    for (let r = 0; r < 3; r++) {
      const p = QP(q, s + (r % 2) * 11, 2);
      g.beginPath(); g.moveTo(p.x, p.y + r * 8); g.lineTo(p.x, p.y + r * 8 + 8); g.stroke();
    }
  }
  // wet sheen on the wall
  g.strokeStyle = 'rgba(170,190,220,0.10)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(a0.x, a0.y + wallH - 3); g.lineTo(a1.x, a1.y + wallH - 3); g.stroke();
  // coping stones along the top
  const c0 = QP(q, -10, -7), c1 = QP(q, q.len + 10, -7);
  quad(g, [c0, c1, a1, a0]);
  const cg = g.createLinearGradient(c0.x, c0.y, a0.x, a0.y + 6);
  cg.addColorStop(0, '#5a5854'); cg.addColorStop(1, '#3c3b39');
  g.fillStyle = cg; g.fill();
  g.strokeStyle = 'rgba(210,205,190,0.28)'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(c0.x, c0.y); g.lineTo(c1.x, c1.y); g.stroke();
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  for (let s = 0; s < q.len; s += 26) { const p = QP(q, s, -7), p2 = QP(q, s, 2); g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p2.x, p2.y); g.stroke(); }
  // timber fenders hanging on the wall face + iron mooring bollards on the coping
  for (let s = 40, k = 0; s < q.len - 20; s += 118, k++) {
    const p = QP(q, s, 3);
    g.fillStyle = '#2b2118'; g.fillRect(p.x - 3, p.y + 1, 6, wallH - 2);
    g.fillStyle = 'rgba(150,110,70,0.35)'; g.fillRect(p.x - 3, p.y + 1, 1.6, wallH - 2);
    g.fillStyle = '#1a120c'; g.fillRect(p.x - 3, p.y + 8, 6, 1.5);
  }
  for (let s = 90; s < q.len - 20; s += 150) {
    const p = QP(q, s, -2.5);
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.ellipse(p.x + 2, p.y + 2, 8, 3.5, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#15171a'; g.beginPath(); g.moveTo(p.x - 4, p.y); g.lineTo(p.x - 3, p.y - 11); g.lineTo(p.x + 3, p.y - 11); g.lineTo(p.x + 4, p.y); g.closePath(); g.fill();
    g.fillStyle = '#2a2d31'; g.beginPath(); g.ellipse(p.x, p.y - 12, 6, 3, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(220,220,210,0.25)'; g.beginPath(); g.ellipse(p.x - 1.5, p.y - 12.6, 2.5, 1.1, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#0e0f11'; g.fillRect(p.x - 6, p.y - 2, 12, 2.5);
  }
  g.restore();
}

// Animated canal water outside the quay. Lightweight: gradient fill, scrolling ripple strokes,
// shoreline foam, raindrop rings and warm lamp reflections. t in seconds.
export function drawCanal(g, t, N = 40) {
  const q = quayGeom(N);
  const top = 26; // water starts at the foot of the wall
  const depth = 520;
  const P = (s, d) => { const p = QP(q, s, d); return { x: p.x, y: p.y + top }; };
  const s0 = -900, s1 = q.len + 900;
  g.save();
  quad(g, [P(s0, 0), P(s1, 0), P(s1, depth), P(s0, depth)]);
  const w0 = P(0, 0), w1 = P(0, depth);
  const grd = g.createLinearGradient(w0.x, w0.y, w1.x, w1.y);
  grd.addColorStop(0, '#122433'); grd.addColorStop(0.35, '#0a1622'); grd.addColorStop(1, '#04090e');
  g.fillStyle = grd; g.fill();
  g.clip();
  // ripple strokes drifting along the canal
  g.lineWidth = 1.2;
  for (let k = 0; k < 46; k++) {
    const d = 8 + ((k * 37) % depth) * 0.9;
    if (d > depth - 10) continue;
    const drift = (t * (10 + (k % 4) * 4) + k * 131) % (q.len + 300);
    const s = -150 + drift;
    const len = 26 + (k % 5) * 14;
    const bob = Math.sin(t * 1.3 + k) * 1.5;
    const p = P(s, d + bob), p2 = P(s + len, d + bob);
    g.strokeStyle = `rgba(130,160,195,${(0.09 + 0.10 * (1 - d / depth)).toFixed(3)})`;
    g.beginPath(); g.moveTo(p.x, p.y); g.quadraticCurveTo((p.x + p2.x) / 2, (p.y + p2.y) / 2 - 2, p2.x, p2.y); g.stroke();
  }
  // warm amber lamp reflections: vertical shimmering streaks near the quay
  g.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 7; k++) {
    const s = 60 + k * (q.len / 7);
    const flick = 0.6 + 0.4 * Math.sin(t * 2.1 + k * 1.7);
    for (let j = 0; j < 7; j++) {
      const d = 10 + j * 13 + Math.sin(t * 1.8 + j + k) * 3;
      const p = P(s + Math.sin(t * 1.2 + j * 0.8 + k) * 5, d);
      const wdt = 16 - j * 1.4;
      g.fillStyle = `rgba(255,176,84,${(0.34 * flick * (1 - j / 8)).toFixed(3)})`;
      g.beginPath(); g.ellipse(p.x, p.y, wdt, 2.2, 0, 0, Math.PI * 2); g.fill();
    }
  }
  // a red neon reflection further along
  for (let j = 0; j < 6; j++) {
    const d = 14 + j * 14 + Math.sin(t * 1.5 + j) * 3;
    const p = P(q.len * 0.62 + Math.sin(t + j) * 4, d);
    g.fillStyle = `rgba(255,60,60,${(0.13 * (1 - j / 7)).toFixed(3)})`;
    g.beginPath(); g.ellipse(p.x, p.y, 12 - j, 2, 0, 0, Math.PI * 2); g.fill();
  }
  g.globalCompositeOperation = 'source-over';
  // raindrop rings
  for (let k = 0; k < 16; k++) {
    const ph = (t * 0.7 + k * 0.37) % 1;
    const s = ((k * 173) % Math.floor(q.len + 200)) - 100;
    const d = 20 + ((k * 71) % 300);
    const p = P(s, d);
    g.strokeStyle = `rgba(190,205,230,${(0.28 * (1 - ph)).toFixed(3)})`;
    g.lineWidth = 1;
    g.beginPath(); g.ellipse(p.x, p.y, 2 + ph * 9, 1 + ph * 4.5, 0, 0, Math.PI * 2); g.stroke();
  }
  // shoreline foam at the foot of the wall
  g.strokeStyle = 'rgba(170,190,210,0.22)'; g.lineWidth = 2;
  g.beginPath();
  for (let s = s0; s <= s1; s += 12) {
    const p = P(s, 2 + Math.sin(s * 0.05 + t * 1.6) * 1.6);
    if (s === s0) g.moveTo(p.x, p.y); else g.lineTo(p.x, p.y);
  }
  g.stroke();
  g.restore();
}
