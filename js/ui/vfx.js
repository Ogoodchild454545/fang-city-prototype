// Battle-feel particles: tracers, casings, impact sparks, explosions, HIT/MISS
// callouts and a camera nudge toward the action. Pure canvas, no assets.
const V019_BITS = new Set(['hammerarc', 'sweep', 'slash', 'shieldp', 'static', 'reticle', 'flarebeam', 'flareglow', 'lob', 'fbang', 'dazed', 'stimfx', 'envelope']);
const MAX_DECALS = 120;
export function create() {
  return { bits: [], decals: [], nudge: null };
}

export function addDecal(fx, d) {
  if (!fx) return;
  if (!fx.decals) fx.decals = [];
  fx.decals.push(d);
  if (fx.decals.length > MAX_DECALS) fx.decals.shift();
}

// v0.26.4 heavy dark-red kill blood splatter persisted on the arena floor.
export function addKillSplatter(fx, x, y, dirX, dirY, z = 1, scale = 1) {
  if (!fx) return;
  const inv = 1 / (z || 1);
  const wx = x * inv, wy = y * inv;
  const ang = Math.atan2(dirY || 0, dirX || 1);
  // Main central pool + directional arterial spray blobs
  addDecal(fx, { typ: 'blood', wx, wy, ang, rx: (7.5 + Math.random() * 3.5) * scale, ry: (3.8 + Math.random() * 1.8) * scale, a: 0.86, heavy: 1 });
  const drops = Math.round(5 + 3 * scale);
  for (let i = 0; i < drops; i++) {
    const da = ang + (Math.random() - 0.5) * 1.15;
    const dist = (5 + Math.random() * 18) * scale;
    addDecal(fx, {
      typ: 'blood',
      wx: wx + Math.cos(da) * dist,
      wy: wy + Math.sin(da) * dist * 0.65,
      ang: da,
      rx: (2.2 + Math.random() * 3.2) * scale,
      ry: (1.2 + Math.random() * 1.6) * scale,
      a: 0.72 + Math.random() * 0.16,
    });
  }
}

// Draw persistent floor decals (spent brass/red shells + gritty blood splatters) under actors.
export function drawDecals(g, fx, z, psc = 1) {
  if (!fx || !fx.decals || !fx.decals.length) return;
  const ds = z * Math.max(1, psc);
  g.save();
  for (const d of fx.decals) {
    const x = d.wx * z, y = d.wy * z;
    if (d.typ === 'blood') {
      g.save();
      g.translate(x, y);
      g.rotate(d.ang || 0);
      // Dark gritty dried/wet crimson pool
      g.fillStyle = `rgba(116, 10, 14, ${(d.a || 0.84).toFixed(2)})`;
      g.beginPath();
      g.ellipse(0, 0, d.rx * ds, d.ry * ds, 0, 0, Math.PI * 2);
      g.fill();
      if (d.heavy) {
        g.fillStyle = `rgba(165, 16, 22, ${((d.a || 0.84) * 0.72).toFixed(2)})`;
        g.beginPath();
        g.ellipse(-d.rx * 0.18 * ds, -d.ry * 0.15 * ds, d.rx * 0.58 * ds, d.ry * 0.52 * ds, 0, 0, Math.PI * 2);
        g.fill();
        // Subtle wet tarmac specular highlight
        g.fillStyle = 'rgba(235, 110, 115, 0.24)';
        g.beginPath();
        g.ellipse(-d.rx * 0.25 * ds, -d.ry * 0.28 * ds, d.rx * 0.28 * ds, d.ry * 0.18 * ds, 0, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    } else if (d.typ === 'shell') {
      g.save();
      g.translate(x, y);
      g.rotate(d.rot || 0);
      const red = d.col === 'red';
      const w = (red ? 5.6 : 4.2) * ds, h = (red ? 2.3 : 1.7) * ds;
      // Soft contact shadow on wet asphalt
      g.fillStyle = 'rgba(0,0,0,0.42)';
      g.fillRect(-w * 0.5 + 0.5 * z, -h * 0.5 + 0.6 * z, w, h);
      // Shell body (red shotgun hull or brass casing)
      g.fillStyle = red ? '#c62828' : '#c9a24a';
      g.fillRect(-w * 0.5, -h * 0.5, w, h);
      // Brass rim / metallic glint
      g.fillStyle = red ? '#e6c368' : '#f2df9a';
      g.fillRect(-w * 0.5, -h * 0.5, w * 0.30, h);
      g.restore();
    }
  }
  g.restore();
}

export function ensure(u) {
  if (!u.fx) u.fx = create();
  return u.fx;
}


export function spawnCasings(fx, x, y, facing, n = 1, opts = {}) {
  const now = performance.now();
  const z = opts.z || 1;
  const col = opts.shellCol || 'brass';
  const gap = opts.gapMs || 52;
  const baseFloor = opts.floorY != null ? opts.floorY : (y + 14 * z);
  for (let i = 0; i < n; i++) {
    const dir = facing >= 0 ? -1 : 1; // eject out the side opposite the barrel
    const sp = (0.9 + Math.random() * 1.3) * z;
    fx.bits.push({
      typ: 'casing',
      x, y,
      vx: dir * (1.5 + Math.random() * 1.7) * sp,
      vy: (-2.5 - Math.random() * 2.2) * z,
      rot: Math.random() * Math.PI,
      rv: (Math.random() - 0.5) * 0.65,
      t0: now + i * gap,
      life: 680 + Math.random() * 220,
      floor: baseFloor + (Math.random() - 0.3) * 8 * z,
      col,
      zs: z,
      psc: opts.psc || 1,
      persist: true,
    });
  }
}

// v0.26.4 directional blood spray along bullet vector that leaves gritty splatters on the floor.
export function spawnBloodSpray(fx, x, y, floorY, dirX, dirY, z = 1, n = 9, opts = {}) {
  const now = performance.now();
  const baseAng = Math.atan2(dirY || 0, dirX || 1);
  const spread = opts.spread || 0.95;
  const boost = opts.boost || 1;
  for (let i = 0; i < n; i++) {
    const a = baseAng + (Math.random() - 0.5) * spread;
    const sp = (1.1 + Math.random() * 2.9) * boost * z;
    fx.bits.push({
      typ: 'blood',
      x: x + (Math.random() - 0.5) * 5 * z,
      y: y + (Math.random() - 0.5) * 5 * z,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp * 0.55 - (0.9 + Math.random() * 1.4) * z,
      t0: now + Math.random() * 35,
      life: 520 + Math.random() * 260,
      r: (0.95 + Math.random() * 1.25) * z * (opts.kill ? 1.25 : 1),
      floor: floorY + (Math.random() - 0.5) * 10 * z,
      ang: a,
      zs: z,
      persist: i < Math.min(n, opts.kill ? 7 : 4),
    });
  }
}

// v0.24.0 bleeding: dark red drops fall off the figure and splat at its feet
export function spawnBlood(fx, x, y, floorY, z = 1, n = 9) {
  const now = performance.now();
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
    const sp = 0.4 + Math.random() * 1.4;
    fx.bits.push({ typ: 'blood', x: x + (Math.random() - 0.5) * 6 * z, y, vx: Math.cos(a) * sp * 0.6, vy: Math.sin(a) * sp, t0: now + i * 25, life: 650 + Math.random() * 300, r: (0.7 + Math.random() * 0.9) * z, floor: floorY });
  }
}
export function spawnSparks(fx, x, y, n = 10) {
  const now = performance.now();
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 1.2 + Math.random() * 3.2;
    fx.bits.push({
      typ: 'spark',
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 0.8,
      t0: now,
      life: 180 + Math.random() * 180,
      len: 3 + Math.random() * 5,
    });
  }
}

export function spawnExplosion(fx, x, y, scale = 1) {
  const now = performance.now();
  // v0.27.6 Full 6-step @motionbykrit explosion juice:
  // 1) Anticipation: rapid 140ms swell + bright red ground flash right before detonation
  fx.bits.push({ typ: 'antic', x, y, t0: now, age: 0, useSim: 1, life: 140, scale });
  // 2) Impact Frame: crisp 1-frame (~42ms) pure high-contrast B&W starburst silhouette
  fx.bits.push({ typ: 'impactbw', x, y, t0: now, age: -135, useSim: 1, life: 44, scale });
  // 3) Fast-grow (80ms) / slow-fade (520ms) fireball + hot core
  fx.bits.push({ typ: 'fireball', x, y, t0: now, age: -170, useSim: 1, life: 600, scale });
  fx.bits.push({ typ: 'fireball', x, y, t0: now, age: -170, useSim: 1, life: 360, scale: scale * 0.62, core: 1 });
  // 4) Expanding isometric ground shockwave ring
  fx.bits.push({ typ: 'shockring', x, y, t0: now, age: -170, useSim: 1, life: 440, scale });
  // 5) Peak slow-mo: 0.45x half-speed for ~160ms right at fireball/debris peak
  fx.slowStart = now + 185;
  fx.slowUntil = now + 345;
  // 6a) Voluminous rolling dark-grey smoke clouds that hang & linger (~1.6s) after fireball clears
  for (let i = 0; i < 14; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.1;
    const sp = 0.22 + Math.random() * 0.65;
    fx.bits.push({
      typ: 'smoke',
      x: x + (Math.random() - 0.5) * 14 * scale,
      y: y + (Math.random() - 0.5) * 8 * scale,
      vx: Math.cos(a) * sp * scale,
      vy: -0.32 * scale - Math.random() * 0.55,
      r: (7 + Math.random() * 9) * scale,
      grow: 26 * scale,
      t0: now,
      age: -(240 + i * 22),
      useSim: 1,
      life: 1450 + Math.random() * 480,
      heavy: 1,
    });
  }
  // 6b) Curved red/charred barrel chunks ejected in parabolic 3D arcs (z height + ground bounces)
  for (let i = 0; i < 18; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = (1.6 + Math.random() * 3.4) * scale;
    fx.bits.push({
      typ: 'bchunk',
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp * 0.52,
      z: (4 + Math.random() * 10) * scale,
      vz: (2.8 + Math.random() * 3.8) * scale,
      rot: Math.random() * Math.PI * 2,
      rv: (Math.random() - 0.5) * 0.45,
      t0: now,
      age: -175,
      useSim: 1,
      life: 1050 + Math.random() * 450,
      w: (4 + Math.random() * 5.5) * scale,
      h: (2.5 + Math.random() * 3.5) * scale,
      red: Math.random() < 0.55,
    });
  }
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * Math.PI * 2;
    fx.bits.push({
      typ: 'ember',
      x, y,
      vx: Math.cos(a) * (0.8 + Math.random() * 1.8) * scale,
      vy: -1.4 - Math.random() * 2.4,
      t0: now,
      age: -175,
      useSim: 1,
      life: 620 + Math.random() * 380,
    });
  }
}

export function spawnCallout(fx, x, y, text, kind = 'hit') {
  fx.bits.push({
    typ: 'callout',
    x, y,
    text,
    kind, // hit | miss | crit
    t0: performance.now(),
    life: kind === 'crit' || kind === 'overwatch' ? 980 : 750,
  });
}

// Store a camera nudge toward a world-buffer point (already * z).
export function nudgeToward(fx, x, y, strength = 1) {
  const now = performance.now();
  fx.nudge = { x, y, t0: now, dur: 520, strength: Math.max(0.4, Math.min(1.4, strength)) };
}

// Pan and gently zoom toward a WORLD point (toWorld, not pre-multiplied by z),
// hold on the action, then ease back to the original camera.
export function panCam(fx, cam, worldX, worldY, cv, opts = {}) {
  if (!cam || !cv) return;
  const zoom = opts.zoom == null ? 1.15 : opts.zoom;
  const durIn = opts.durIn || 260;
  const hold = opts.hold || 480;
  const durOut = opts.durOut || 420;
  // If a pan is already running, keep its resting framing as the base; otherwise chained
  // shot/explosion pans would restore to a half-zoomed camera and creep ever closer.
  const base = fx.pan ? { x: fx.pan.fromX, y: fx.pan.fromY, z: fx.pan.fromZ } : { x: cam.x, y: cam.y, z: cam.z };
  fx.pan = {
    t0: performance.now(),
    durIn, hold, durOut,
    fromX: base.x, fromY: base.y, fromZ: base.z,
    startX: cam.x, startY: cam.y, startZ: cam.z,
    worldX, worldY,
    toZ: base.z * zoom,
    cvW: (cv.clientWidth ? Math.floor(cv.clientWidth * Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1)) : 0) || cv.width || 0,
    cvH: (cv.clientHeight ? Math.floor(cv.clientHeight * Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1)) : 0) || cv.height || 0,
    cy: opts.cy != null ? opts.cy : 0.45,
  };
}

export function applyPan(fx, cam, cv) {
  const p = fx && fx.pan;
  if (!p || !cam) return;
  const elapsed = performance.now() - p.t0;
  const tIn = p.durIn, tHold = tIn + p.hold, tOut = tHold + p.durOut;
  const ease = (u) => u * u * (3 - 2 * u);
  let k;
  if (elapsed < tIn) k = ease(elapsed / tIn);
  else if (elapsed < tHold) k = 1;
  else if (elapsed < tOut) k = 1 - ease((elapsed - tHold) / p.durOut);
  else {
    cam.x = p.fromX; cam.y = p.fromY; cam.z = p.fromZ;
    fx.pan = null;
    return;
  }
  // Ease in from wherever the camera was (may be mid-pan), ease out to the resting framing.
  const inPhase = elapsed < tHold;
  const sx = inPhase && p.startX != null ? p.startX : p.fromX;
  const sy = inPhase && p.startY != null ? p.startY : p.fromY;
  const sz = inPhase && p.startZ != null ? p.startZ : p.fromZ;
  const z = sz + (p.toZ - sz) * k;
  const cw = (cv && cv.width) || p.cvW;
  const ch = (cv && cv.height) || p.cvH;
  const tx = cw * 0.50 - p.worldX * z;
  const ty = ch * p.cy - p.worldY * z;
  cam.z = z;
  cam.x = sx + (tx - sx) * k;
  cam.y = sy + (ty - sy) * k;
}

// Offset to add to cam translation. Does not mutate cam.x/y (so user pans stay put).
export function nudgeOffset(fx, cam, cv) {
  const n = fx && fx.nudge;
  if (!n) return { x: 0, y: 0 };
  const t = (performance.now() - n.t0) / n.dur;
  if (t >= 1) { fx.nudge = null; return { x: 0, y: 0 }; }
  // ease in, hold, ease out
  let k;
  if (t < 0.22) k = t / 0.22;
  else if (t < 0.55) k = 1;
  else k = 1 - (t - 0.55) / 0.45;
  k = k * k * (3 - 2 * k);
  const pull = 0.22 * n.strength;
  const cx = (cv.width || 0) / 2, cy = (cv.height || 0) / 2;
  return { x: (cx - (cam.x + n.x)) * pull * k, y: (cy - (cam.y + n.y)) * pull * k };
}

export function tick(fx, dt) {
  if (!fx) return;
  const now = performance.now();
  // v0.27.6 Peak slow-mo (0.45x for ~160ms right at explosion fireball/debris peak)
  const slow = fx.slowStart && fx.slowUntil && now >= fx.slowStart && now < fx.slowUntil;
  const effDt = slow ? dt * 0.45 : dt;
  const left = [];
  const order = { antic: 0, shockring: 0, flareglow: 0, sweep: 1, fbang: 2, hammerarc: 7, slash: 7, reticle: 8, ring: 0, crack: 0, dust: 0, smoke: 1, debris: 2, bchunk: 2, flash: 3, fireball: 3, impactbw: 4, ember: 4, spark: 4, casing: 5, tracer: 6, bolt: 6, mflash: 6, claw: 7, callout: 8 };
  const bits = fx.bits.slice().sort((a, c) => (order[a.typ] ?? 5) - (order[c.typ] ?? 5));
  for (const b of bits) {
    let age;
    if (b.useSim) {
      b.age = (b.age ?? 0) + effDt * 1000;
      age = b.age;
    } else {
      age = now - b.t0;
    }
    if (age < 0) { left.push(b); continue; } // not started (staggered smoke/fireball)
    if (age > b.life) {
      if (b.typ === 'casing' && b.persist && !b._persisted) {
        const inv = 1 / (b.z0 || b.zs || 1);
        addDecal(fx, { typ: 'shell', wx: b.x * inv, wy: (b.floor != null ? b.floor : b.y) * inv, rot: b.rot, col: b.col || 'brass' });
      }
      continue;
    }
    if (b.typ === 'blood') {
      b.x += b.vx * dt * 60; b.y += b.vy * dt * 60; b.vy += 0.18 * (b.zs || 1) * dt * 60;
      if (b.y >= b.floor) {
        b.y = b.floor; b.vx = 0; b.vy = 0; b.splat = 1;
        if (b.persist && !b._persisted) {
          b._persisted = true;
          const inv = 1 / (b.z0 || b.zs || 1);
          addDecal(fx, { typ: 'blood', wx: b.x * inv, wy: b.y * inv, ang: b.ang || 0, rx: (b.r * inv) * 2.1, ry: (b.r * inv) * 0.95, a: 0.72 + Math.random() * 0.14 });
        }
      }
    }
    if (b.typ === 'bchunk') {
      const k = (b.useSim ? effDt : dt) * 60;
      b.x += b.vx * k;
      b.y += b.vy * k;
      b.z += b.vz * k;
      b.vz -= 0.28 * k;
      b.rot += b.rv * k;
      if (b.z <= 0) {
        b.z = 0;
        if (Math.abs(b.vz) > 0.65) {
          b.vz = -b.vz * 0.46;
          b.vx *= 0.68;
          b.vy *= 0.68;
          b.rv *= 0.55;
        } else {
          b.vz = 0;
          b.vx *= 0.84;
          b.vy *= 0.84;
          b.rv *= 0.6;
        }
      }
    }
    if (b.typ === 'statusflame') {
      b.x += (b.vx + Math.sin(age * 0.025 + b.ph) * 0.25 * (b.zs || 1)) * dt * 60;
      b.y += b.vy * dt * 60;
      b.vy *= 0.97;
    }
    if (b.typ === 'toxicbubble') {
      b.x += (b.vx + Math.sin(age * 0.016 + b.ph) * 0.32 * (b.zs || 1)) * dt * 60;
      b.y += b.vy * dt * 60;
    }
    if (b.typ === 'casing' || b.typ === 'debris' || b.typ === 'spark' || b.typ === 'ember' || b.typ === 'smoke' || b.typ === 'dust') {
      const pdt = b.useSim ? effDt : dt;
      b.x += b.vx * pdt * 60;
      b.y += b.vy * pdt * 60;
      if (b.typ === 'casing' || b.typ === 'debris') {
        b.vy += 0.22 * dt * 60;
        b.rot += b.rv * dt * 60;
        if (b.typ === 'casing' && b.floor != null && b.y > b.floor && b.vy > 0) {
          b.y = b.floor;
          b.vy *= -0.32;
          b.vx *= 0.58;
          b.rv *= 0.5;
          if (Math.abs(b.vy) < 0.45 * (b.zs || 1)) {
            b.vy = 0; b.vx *= 0.3;
            if (b.persist && !b._persisted) {
              b._persisted = true;
              const inv = 1 / (b.z0 || b.zs || 1);
              addDecal(fx, { typ: 'shell', wx: b.x * inv, wy: b.y * inv, rot: b.rot, col: b.col || 'brass' });
            }
          }
        }
      } else if (b.typ === 'spark') {
        b.vy += 0.12 * dt * 60;
      } else if (b.typ === 'ember') {
        b.vy += 0.04 * dt * 60;
      } else if (b.typ === 'smoke' || b.typ === 'dust') {
        b.vy *= 0.94;
        b.vx *= 0.94;
      }
    }
    left.push(b);
  }
  fx.bits = left;
}

// Bits are spawned in world px at the zoom of that moment; if the camera zooms after (cut-in pans,
// pinch), scale them so they stay glued to the board.
export function draw(g, fx, z) {
  if (!fx) return;
  const now = performance.now();
  for (const b of fx.bits) {
    if (b.useSim ? ((b.age ?? 0) < 0) : (now - b.t0 < 0)) continue;
    if (b.z0 == null) b.z0 = b.zs || z;
    const kz = z / b.z0;
    if (kz !== 1) { g.save(); g.scale(kz, kz); }
    drawBit(g, b, b.z0, now);
    if (kz !== 1) g.restore();
  }
}
function drawBit(g, b, z, now) {
  {
    const age = b.useSim ? (b.age ?? 0) : (now - b.t0);
    const u = Math.max(0, Math.min(1, age / b.life));
    if (b.typ === 'statusflame') {
      const a = Math.sin(Math.min(1, u) * Math.PI);
      const r = b.r * (1 - u * 0.45);
      g.save();
      g.translate(b.x, b.y);
      // Outer bright orange flame tongue
      g.fillStyle = `rgba(255,112,24,${(a * 0.92).toFixed(2)})`;
      g.beginPath();
      g.moveTo(0, -r * 1.9);
      g.quadraticCurveTo(r * 1.15, -r * 0.2, 0, r * 0.95);
      g.quadraticCurveTo(-r * 1.15, -r * 0.2, 0, -r * 1.9);
      g.fill();
      // Inner hot yellow-white core
      g.fillStyle = `rgba(255,232,120,${(a * 0.95).toFixed(2)})`;
      g.beginPath();
      g.moveTo(0, -r * 1.05);
      g.quadraticCurveTo(r * 0.58, -r * 0.05, 0, r * 0.55);
      g.quadraticCurveTo(-r * 0.58, -r * 0.05, 0, -r * 1.05);
      g.fill();
      g.restore();
      return;
    }
    if (b.typ === 'toxicbubble') {
      const pop = u > 0.85 ? (1 - (u - 0.85) / 0.15) : 1;
      const sc = u < 0.18 ? (0.4 + 0.6 * (u / 0.18)) : (1 + (u > 0.85 ? (u - 0.85) * 2.2 : 0));
      const r = b.r * sc;
      g.save();
      g.globalAlpha = Math.max(0, Math.min(1, pop * 0.92));
      g.fillStyle = 'rgba(46, 214, 78, 0.42)';
      g.strokeStyle = 'rgba(130, 255, 145, 0.95)';
      g.lineWidth = Math.max(1, 0.7 * (b.zs || z));
      g.beginPath();
      g.arc(b.x, b.y, r, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      // Specular toxic gleam
      g.fillStyle = 'rgba(230, 255, 225, 0.9)';
      g.beginPath();
      g.arc(b.x - r * 0.32, b.y - r * 0.32, r * 0.28, 0, Math.PI * 2);
      g.fill();
      g.restore();
      return;
    }
    if (b.typ === 'tracer') {
      const head = Math.min(1, age / b.dur);
      const tail = Math.max(0, head - 0.55);
      const xA = b.x0 + (b.x1 - b.x0) * tail;
      const yA = b.y0 + (b.y1 - b.y0) * tail;
      const xB = b.x0 + (b.x1 - b.x0) * head;
      const yB = b.y0 + (b.y1 - b.y0) * head;
      const fade = head < 1 ? 1 : 1 - u;
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = b.miss ? `rgba(200,210,230,${0.55 * fade})` : `rgba(255,220,140,${0.95 * fade})`;
      g.lineWidth = (b.miss ? 1.1 : 1.8) * z * b.width;
      g.lineCap = 'round';
      g.beginPath(); g.moveTo(xA, yA); g.lineTo(xB, yB); g.stroke();
      if (!b.miss) {
        g.fillStyle = `rgba(255,245,200,${0.9 * fade})`;
        g.beginPath(); g.arc(xB, yB, 2.2 * z, 0, Math.PI * 2); g.fill();
      }
      g.restore();
    } else if (b.typ === 'casing') {
      const red = b.col === 'red';
      const cs = z * (b.psc || 1); const w = (red ? 5.6 : 4.2) * cs, h = (red ? 2.3 : 1.7) * cs;
      g.save();
      g.translate(b.x, b.y);
      g.rotate(b.rot);
      g.globalAlpha = b._persisted ? Math.max(0, 1 - u * 1.4) : (1 - u * u * 0.5);
      g.fillStyle = red ? '#d32f2f' : '#d2aa4e';
      g.fillRect(-w * 0.5, -h * 0.5, w, h);
      g.fillStyle = red ? '#f0cf70' : '#fff0b2';
      g.fillRect(-w * 0.5, -h * 0.5, w * 0.30, h);
      g.restore();
    } else if (b.typ === 'blood') {
      const fade = 1 - u * u;
      g.save();
      g.fillStyle = `rgba(150,10,14,${0.9 * fade})`;
      g.beginPath();
      if (b.splat) g.ellipse(b.x, b.y, b.r * 2.4, b.r * 0.9, 0, 0, Math.PI * 2);
      else g.ellipse(b.x, b.y, b.r, b.r * 1.5, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    } else if (b.typ === 'spark') {
      const fade = 1 - u;
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = `rgba(255,210,120,${0.95 * fade})`;
      g.lineWidth = 1.1 * z;
      g.beginPath();
      g.moveTo(b.x, b.y);
      g.lineTo(b.x - b.vx * b.len * 0.5, b.y - b.vy * b.len * 0.5);
      g.stroke();
      g.restore();
    } else if (b.typ === 'antic') {
      // Anticipation: rapid 140ms crimson ground swell & pulsing halo before detonation
      const sc = b.scale || 1;
      const swell = 1 + 0.24 * Math.pow(u, 1.5);
      const rad = 34 * z * sc * swell;
      g.save();
      g.globalCompositeOperation = 'lighter';
      const grd = g.createRadialGradient(b.x, b.y, 1, b.x, b.y, rad);
      grd.addColorStop(0, `rgba(255,90,50,${0.65 * u})`);
      grd.addColorStop(0.55, `rgba(220,24,20,${0.48 * u})`);
      grd.addColorStop(1, 'rgba(180,0,0,0)');
      g.fillStyle = grd;
      g.beginPath(); g.ellipse(b.x, b.y, rad, rad * 0.52, 0, 0, Math.PI * 2); g.fill();
      g.restore();
    } else if (b.typ === 'impactbw') {
      // 1-frame high-contrast pure black-and-white starburst silhouette right at detonation
      const sc = b.scale || 1;
      const R = 56 * z * sc;
      g.save();
      g.translate(b.x, b.y);
      g.fillStyle = '#08080a';
      g.beginPath(); g.arc(0, 0, R * 0.92, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff';
      g.beginPath();
      const spikes = 12;
      for (let i = 0; i < spikes * 2; i++) {
        const ang = (i * Math.PI) / spikes;
        const rr = (i % 2 === 0 ? R : R * 0.44);
        const px = Math.cos(ang) * rr, py = Math.sin(ang) * rr * 0.85;
        if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.closePath(); g.fill();
      g.restore();
    } else if (b.typ === 'fireball') {
      // Fast-grow (80ms) -> slow-fade (520ms) fireball
      const sc = b.scale || 1;
      const growT = 80 / b.life;
      const env = u < growT ? Math.pow(u / growT, 0.45) : Math.pow(1 - (u - growT) / (1 - growT), 1.35);
      const rad = ((b.core ? 18 : 32) + env * (b.core ? 32 : 58)) * z * sc;
      g.save();
      g.globalCompositeOperation = 'lighter';
      const grd = g.createRadialGradient(b.x, b.y, 1, b.x, b.y, Math.max(2, rad));
      if (b.core) {
        grd.addColorStop(0, `rgba(255,255,240,${1.0 * env})`);
        grd.addColorStop(0.32, `rgba(255,235,95,${0.95 * env})`);
        grd.addColorStop(0.68, `rgba(255,140,22,${0.72 * env})`);
        grd.addColorStop(1, 'rgba(255,60,0,0)');
      } else {
        grd.addColorStop(0, `rgba(255,248,200,${0.95 * env})`);
        grd.addColorStop(0.30, `rgba(255,180,36,${0.86 * env})`);
        grd.addColorStop(0.62, `rgba(235,76,14,${0.56 * env})`);
        grd.addColorStop(1, 'rgba(80,10,0,0)');
      }
      g.fillStyle = grd;
      g.beginPath(); g.arc(b.x, b.y, Math.max(2, rad), 0, Math.PI * 2); g.fill();
      g.restore();
    } else if (b.typ === 'shockring') {
      // Translucent bright white/amber isometric ground shockwave ring
      const sc = b.scale || 1;
      const ease = 1 - Math.pow(1 - u, 2.6);
      const rx = (18 + ease * 115) * z * sc;
      const ry = rx * 0.5;
      const alpha = (1 - u) * (1 - u * 0.4);
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = `rgba(255,235,190,${0.85 * alpha})`;
      g.lineWidth = Math.max(1.2, (5.5 * (1 - u * 0.72)) * z * sc);
      g.beginPath(); g.ellipse(b.x, b.y, rx, ry, 0, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = `rgba(255,175,90,${0.45 * alpha})`;
      g.lineWidth = Math.max(1, (10 * (1 - u * 0.7)) * z * sc);
      g.beginPath(); g.ellipse(b.x, b.y, rx * 0.94, ry * 0.94, 0, 0, Math.PI * 2); g.stroke();
      g.restore();
    } else if (b.typ === 'bchunk') {
      // Curved red/charred barrel chunk bouncing on the floor plane with ground shadow
      const fade = u < 0.75 ? 1 : (1 - (u - 0.75) / 0.25);
      const sy = b.y - (b.z || 0) * z;
      g.save();
      g.globalAlpha = 0.35 * fade;
      g.fillStyle = '#070709';
      g.beginPath(); g.ellipse(b.x, b.y, b.w * z * 0.55, b.h * z * 0.3, 0, 0, Math.PI * 2); g.fill();
      g.globalAlpha = fade;
      g.translate(b.x, sy);
      g.rotate(b.rot);
      g.fillStyle = b.red ? '#c63628' : '#3a3430';
      g.beginPath();
      g.moveTo(-b.w * z * 0.5, -b.h * z * 0.35);
      g.quadraticCurveTo(0, -b.h * z * 0.9, b.w * z * 0.5, -b.h * z * 0.25);
      g.lineTo(b.w * z * 0.42, b.h * z * 0.45);
      g.quadraticCurveTo(0, b.h * z * 0.1, -b.w * z * 0.48, b.h * z * 0.38);
      g.closePath();
      g.fill();
      g.strokeStyle = b.red ? 'rgba(255,190,110,0.5)' : 'rgba(255,140,60,0.35)';
      g.lineWidth = Math.max(0.8, 0.9 * z);
      g.stroke();
      g.restore();
    } else if (b.typ === 'flash') {
      const k = 1 - u;
      const punch = b.core ? (1 - u) * (1 - u) : k;
      const rad = ((b.core ? 16 : 28) + (1 - k) * (b.core ? 22 : 52)) * z * (b.scale || 1);
      g.save();
      g.globalCompositeOperation = 'lighter';
      const grd = g.createRadialGradient(b.x, b.y, 1, b.x, b.y, rad);
      if (b.core) {
        grd.addColorStop(0, `rgba(255,255,230,${1.0 * punch})`);
        grd.addColorStop(0.25, `rgba(255,230,80,${0.95 * punch})`);
        grd.addColorStop(0.6, `rgba(255,140,20,${0.7 * punch})`);
        grd.addColorStop(1, 'rgba(255,60,0,0)');
      } else {
        grd.addColorStop(0, `rgba(255,250,200,${0.95 * k})`);
        grd.addColorStop(0.25, `rgba(255,190,40,${0.85 * k})`);
        grd.addColorStop(0.55, `rgba(255,90,16,${0.55 * k})`);
        grd.addColorStop(1, 'rgba(80,10,0,0)');
      }
      g.fillStyle = grd;
      g.beginPath(); g.arc(b.x, b.y, rad, 0, Math.PI * 2); g.fill();
      g.restore();
    } else if (b.typ === 'smoke') {
      const fade = u < 0.15 ? u / 0.15 : 1 - (u - 0.15) / 0.85;
      const r = (b.r + b.grow * u) * z;
      g.save();
      g.fillStyle = b.heavy ? `rgba(34,32,36,${0.44 * fade})` : `rgba(60,50,42,${0.28 * fade})`;
      g.beginPath(); g.arc(b.x, b.y, r, 0, Math.PI * 2); g.fill();
      g.fillStyle = b.heavy ? `rgba(68,66,72,${0.32 * fade})` : `rgba(90,80,70,${0.2 * fade})`;
      g.beginPath(); g.arc(b.x + r * 0.15, b.y - r * 0.1, r * 0.7, 0, Math.PI * 2); g.fill();
      g.restore();
    } else if (b.typ === 'debris') {
      g.save();
      g.translate(b.x, b.y);
      g.rotate(b.rot);
      g.globalAlpha = 1 - u * u;
      const t = b.tone;
      g.fillStyle = t < 0.25 ? '#c4a060' : t < 0.5 ? '#8a5a30' : t < 0.75 ? '#5a3a22' : '#d08040';
      g.fillRect(-b.w * z * 0.5, -b.h * z * 0.5, b.w * z, b.h * z);
      g.fillStyle = 'rgba(255,200,80,0.35)';
      g.fillRect(-b.w * z * 0.5, -b.h * z * 0.5, b.w * z * 0.35, b.h * z);
      g.restore();
    } else if (b.typ === 'ember') {
      const fade = 1 - u;
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = `rgba(255,160,40,${0.85 * fade})`;
      g.beginPath(); g.arc(b.x, b.y, 1.4 * z, 0, Math.PI * 2); g.fill();
      g.restore();
    } else if (b.typ === 'bolt') {
      // v0.14 gunshot: a hot bullet streak (white core, amber glow) that leaves a fading smoke line
      const head = Math.min(1, age / b.dur);
      const xB = b.x0 + (b.x1 - b.x0) * head, yB = b.y0 + (b.y1 - b.y0) * head;
      const tl = Math.max(0, head - 0.35);
      const xA = b.x0 + (b.x1 - b.x0) * tl, yA = b.y0 + (b.y1 - b.y0) * tl;
      const after = head < 1 ? 0 : (age - b.dur) / Math.max(1, b.life - b.dur);
      g.save();
      g.lineCap = 'round';
      // smoke trail along the whole path, fading out
      g.strokeStyle = `rgba(190,190,200,${0.22 * (1 - after) * Math.min(1, age / 60)})`;
      g.lineWidth = 2.2 * z * b.width;
      g.beginPath(); g.moveTo(b.x0, b.y0); g.lineTo(xB, yB); g.stroke();
      if (head < 1 || after < 0.25) {
        const f = head < 1 ? 1 : 1 - after / 0.25;
        g.globalCompositeOperation = 'lighter';
        g.strokeStyle = b.miss ? `rgba(255,170,90,${0.45 * f})` : `rgba(255,150,40,${0.55 * f})`;
        g.lineWidth = 4.2 * z * b.width;
        g.beginPath(); g.moveTo(xA, yA); g.lineTo(xB, yB); g.stroke();
        g.strokeStyle = `rgba(255,250,225,${0.95 * f})`;
        g.lineWidth = 1.3 * z * b.width;
        g.beginPath(); g.moveTo(xA, yA); g.lineTo(xB, yB); g.stroke();
        g.fillStyle = `rgba(255,255,240,${f})`;
        g.beginPath(); g.arc(xB, yB, 1.6 * z * b.width, 0, Math.PI * 2); g.fill();
      }
      g.restore();
    } else if (b.typ === 'mflash') {
      // v0.26.4 same-frame yellow/orange starburst muzzle flash scaled to weapon weight
      const k = 1 - u;
      const sc = b.scale || 1;
      g.save();
      g.globalCompositeOperation = 'lighter';
      const r = (12 + 9 * (1 - k)) * z * sc;
      const grd = g.createRadialGradient(b.x, b.y, 0, b.x, b.y, r);
      grd.addColorStop(0, `rgba(255,255,240,${Math.min(1, k * 1.25)})`);
      grd.addColorStop(0.28, `rgba(255,210,65,${0.9 * k})`);
      grd.addColorStop(0.62, `rgba(255,115,20,${0.48 * k})`);
      grd.addColorStop(1, 'rgba(255,60,0,0)');
      g.fillStyle = grd; g.beginPath(); g.arc(b.x, b.y, r, 0, Math.PI * 2); g.fill();
      if (u < 0.55) {
        const spk = (1 - u / 0.55);
        g.translate(b.x, b.y); g.rotate(b.ang);
        const L = (19 + 8 * sc) * z * sc * (0.75 + 0.35 * spk);
        // Outer orange-gold starburst spikes
        g.fillStyle = `rgba(255,175,40,${0.9 * spk})`;
        g.beginPath();
        g.moveTo(-2 * z, 0);
        g.lineTo(L * 0.22, -7.5 * z * sc); g.lineTo(L * 0.32, -2.5 * z * sc);
        g.lineTo(L * 1.05, 0);
        g.lineTo(L * 0.32, 2.5 * z * sc); g.lineTo(L * 0.22, 7.5 * z * sc);
        g.closePath(); g.fill();
        // Diagonal flare rays
        g.beginPath();
        g.moveTo(0, -1.6 * z * sc); g.lineTo(L * 0.62, -5.8 * z * sc); g.lineTo(L * 0.28, 0);
        g.lineTo(L * 0.62, 5.8 * z * sc); g.lineTo(0, 1.6 * z * sc);
        g.closePath(); g.fill();
        // Hot pure-white core spike
        g.fillStyle = `rgba(255,254,235,${0.98 * spk})`;
        g.beginPath();
        g.moveTo(0, -2.0 * z * sc); g.lineTo(L * 0.72, 0); g.lineTo(0, 2.0 * z * sc); g.closePath(); g.fill();
      }
      g.restore();
    } else if (b.typ === 'dust') {
      const fade = u < 0.2 ? u / 0.2 : 1 - (u - 0.2) / 0.8;
      const r = (b.r + b.grow * u) * z;
      g.save();
      g.fillStyle = `rgba(${b.col || '150,140,125'},${(b.a || 0.35) * fade})`;
      g.beginPath(); g.ellipse(b.x, b.y, r, r * 0.55, 0, 0, Math.PI * 2); g.fill();
      g.restore();
    } else if (b.typ === 'ring') {
      // ground shockwave (flat ellipse in iso)
      const e = 1 - Math.pow(1 - u, 2);
      const r = (b.r0 + (b.r1 - b.r0) * e) * z;
      g.save();
      g.strokeStyle = `rgba(${b.col || '255,220,170'},${0.8 * (1 - u)})`;
      g.lineWidth = (3 * (1 - u) + 0.6) * z;
      g.beginPath(); g.ellipse(b.x, b.y, r, r * 0.5, 0, 0, Math.PI * 2); g.stroke();
      g.restore();
    } else if (b.typ === 'star') {
      // v0.17 impact star: a hard four-point flash that lands with the hit-stop
      const e = 1 - u, r = (b.r * (0.7 + 0.5 * Math.min(1, age / 50))) * z;
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.translate(b.x, b.y); g.rotate(b.rot || 0);
      g.fillStyle = `rgba(255,248,225,${0.95 * e})`;
      g.beginPath();
      for (let i = 0; i < 8; i++) { const rr = i % 2 ? r * 0.22 : r; const a = i * Math.PI / 4; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr * 0.8); }
      g.closePath(); g.fill();
      g.restore();
    } else if (b.typ === 'crack') {
      const grow = Math.min(1, age / 90);
      const fade = u < 0.6 ? 1 : 1 - (u - 0.6) / 0.4;
      g.save();
      g.strokeStyle = `rgba(10,8,6,${0.85 * fade})`;
      g.lineWidth = 1.1 * z; g.lineCap = 'round';
      for (const ln of b.lines) {
        g.beginPath(); g.moveTo(b.x, b.y);
        let px = b.x, py = b.y;
        for (let i = 0; i < ln.length; i++) { const q = ln[i]; if (i / ln.length > grow) break; px = b.x + q[0] * z; py = b.y + q[1] * z; g.lineTo(px, py); }
        g.stroke();
      }
      g.restore();
    } else if (b.typ === 'claw') {
      // three claw rakes cut across the target, drawn on fast, glowing red, then bleeding out
      const draw = Math.min(1, age / b.cut);
      const fade = age < b.cut ? 1 : 1 - (age - b.cut) / (b.life - b.cut);
      g.save();
      g.translate(b.x, b.y); g.rotate(b.ang);
      g.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const off = (i - 1) * 5.2 * z, lag = i * 0.12;
        const d = Math.max(0, Math.min(1, (draw - lag) / (1 - lag * 0.9)));
        if (d <= 0) continue;
        const L = 26 * z * b.scale;
        const x0 = -L / 2, x1 = x0 + L * d;
        const bend = 4 * z;
        const path = () => { g.beginPath(); g.moveTo(x0, off - bend * 0.3); g.quadraticCurveTo((x0 + x1) / 2, off + bend, x1, off - bend * 0.3 + (x1 - x0) * 0.08); };
        g.globalCompositeOperation = 'lighter';
        g.strokeStyle = `rgba(255,30,30,${0.55 * fade})`; g.lineWidth = 5.5 * z * b.scale; path(); g.stroke();
        g.globalCompositeOperation = 'source-over';
        g.strokeStyle = `rgba(140,0,6,${0.95 * fade})`; g.lineWidth = 2.6 * z * b.scale; path(); g.stroke();
        g.strokeStyle = `rgba(255,190,180,${0.9 * fade})`; g.lineWidth = 0.8 * z * b.scale; path(); g.stroke();
      }
      g.restore();
    } else if (V019_BITS.has(b.typ)) {
      drawV019(g, b, z, now);
    } else if (b.typ === 'callout') {
      const enter = Math.min(1, age / 110);
      const pop = enter < 1 ? 0.6 + 0.7 * (1 - Math.pow(1 - enter, 3)) : 1 - 0.08 * u;
      const fade = u < 0.7 ? 1 : 1 - (u - 0.7) / 0.3;
      g.save();
      g.translate(b.x, b.y - 10 * z * u);
      g.scale(pop, pop);
      g.globalAlpha = fade;
      const fontPx = Math.round((b.kind === 'crit' || b.kind === 'overwatch' ? 11 : 9) * z);
      g.font = `bold ${fontPx}px Oswald, Impact, sans-serif`;
      g.textAlign = 'center';
      g.lineJoin = 'round';
      g.lineWidth = 2.2 * z;
      g.strokeStyle = 'rgba(8,6,6,0.85)';
      g.fillStyle = b.kind === 'miss' ? '#c8d0d8' : b.kind === 'crit' ? '#ffe27a' : b.kind === 'overwatch' ? '#e0c15a' : b.kind === 'armour' ? '#a9cdf0' : '#f4f0e4';
      g.strokeText(b.text, 0, 0);
      g.fillText(b.text, 0, 0);
      g.restore();
    }
  }
}

// ---------------------------------------------------------------- v0.14 hit effects
// A gunshot: muzzle bloom at the barrel, a bright tracer to the target, then impact sparks and a
// puff of grit on a hit, or a tracer that carries on past the target into a ricochet on a miss.
// Coordinates are world-buffer px (already * z). `pellets` > 1 for shotguns.
export function spawnShot(fx, gx, gy, tx, ty, z, opts = {}) {
  const n0 = fx.bits.length;
  const now = performance.now();
  const hit = !!opts.hit;
  const pellets = Math.max(1, opts.pellets || 1);
  const burst = Math.max(1, opts.burst || 1);
  const gapMs = opts.gapMs || 54;
  const flashScale = opts.flashScale || (pellets > 1 ? 1.55 : 1);
  const boltW = opts.width || (pellets > 1 ? 0.85 : 1.05);
  const ang = Math.atan2(ty - gy, tx - gx);
  const dist = Math.hypot(tx - gx, ty - gy) || 1;

  for (let bIdx = 0; bIdx < burst; bIdx++) {
    const bt0 = now + bIdx * gapMs;
    const fJit = flashScale * (0.9 + Math.random() * 0.22);
    fx.bits.push({ typ: 'mflash', x: gx, y: gy, ang: ang + (Math.random() - 0.5) * 0.06, t0: bt0, life: pellets > 1 || flashScale > 1.3 ? 165 : 130, scale: fJit });
    if (bIdx === 0 || opts.smoke) {
      const smokeN = opts.smoke ? 2 : 1;
      for (let sm = 0; sm < smokeN; sm++) {
        fx.bits.push({
          typ: 'dust',
          x: gx + Math.cos(ang) * (7 + sm * 5) * z,
          y: gy + Math.sin(ang) * (7 + sm * 5) * z,
          vx: Math.cos(ang + (Math.random() - 0.5) * 0.4) * (0.65 + sm * 0.35),
          vy: -0.25 - Math.random() * 0.25,
          r: (opts.smoke ? 4.2 : 2.6) * (1 + sm * 0.3),
          grow: opts.smoke ? 15 : 9,
          t0: bt0 + 22 + sm * 25,
          life: opts.smoke ? 820 : 620,
          col: '180,180,188',
          a: opts.smoke ? 0.42 : 0.28,
        });
      }
    }
    for (let i = 0; i < pellets; i++) {
      // Randomized angle spread + speed variance per bullet so tracers never look like stiff lasers
      const baseSpread = pellets > 1
        ? (i - (pellets - 1) / 2) * 0.075 + (Math.random() - 0.5) * 0.055
        : (Math.random() - 0.5) * (burst > 1 ? 0.045 : 0.022);
      let ex, ey;
      if (hit) {
        const perp = baseSpread * dist * (pellets > 1 ? 0.52 : 0.32);
        ex = tx + Math.cos(ang + Math.PI / 2) * perp;
        ey = ty + Math.sin(ang + Math.PI / 2) * perp;
      } else {
        const over = dist + (36 + Math.random() * 24) * z;
        const a2 = ang + (opts.missSide || 1) * (0.085 + Math.random() * 0.055) + baseSpread;
        ex = gx + Math.cos(a2) * over;
        ey = gy + Math.sin(a2) * over + 8 * z;
      }
      const d2 = Math.hypot(ex - gx, ey - gy);
      const spdVar = 0.86 + Math.random() * 0.28;
      const dur = Math.max(58, Math.min(165, (d2 / z) * 0.82 * spdVar));
      fx.bits.push({ typ: 'bolt', x0: gx, y0: gy, x1: ex, y1: ey, t0: bt0, dur, life: dur + 380, width: boltW * (0.9 + Math.random() * 0.22), miss: !hit });
      const land = bt0 + dur;
      if (hit) {
        const spN = pellets > 1 ? 4 : (burst > 1 ? 6 : 11);
        for (let k = 0; k < spN; k++) {
          const a = ang + Math.PI + (Math.random() - 0.5) * 2.3, sp = (1.5 + Math.random() * 3.4) * z;
          fx.bits.push({ typ: 'spark', x: ex, y: ey, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.8 * z, t0: land, life: 160 + Math.random() * 200, len: 3.2 + Math.random() * 5 });
        }
        fx.bits.push({ typ: 'flash', x: ex, y: ey, t0: land, life: 140, scale: 0.30 * Math.min(1.5, flashScale), core: 1 });
        fx.bits.push({ typ: 'dust', x: ex, y: ey, vx: Math.cos(ang) * 0.5, vy: -0.2, r: 1.6, grow: 6.5, t0: land, life: 420, col: '125,115,105', a: 0.38 });
      } else {
        // Crisp yellow ricochet spark burst on miss/cover impact
        for (let k = 0; k < 10; k++) {
          const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, sp = (1.4 + Math.random() * 3.2) * z;
          fx.bits.push({ typ: 'spark', x: ex, y: ey, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t0: land, life: 170 + Math.random() * 190, len: 3 + Math.random() * 5 });
        }
        fx.bits.push({ typ: 'flash', x: ex, y: ey, t0: land, life: 110, scale: 0.22, core: 1 });
        fx.bits.push({ typ: 'dust', x: ex, y: ey, vx: 0, vy: -0.35, r: 2.2, grow: 8.5, t0: land, life: 560, col: '150,140,125', a: 0.45 });
      }
    }
  }
  for (let i = n0; i < fx.bits.length; i++) fx.bits[i].zs = z;
}

// Wolf claw special: three red rakes cut across the target's body.
export function spawnClaws(fx, x, y, z, facing = 1, scale = 1) {
  const n0 = fx.bits.length;
  fx.bits.push({ typ: 'claw', x, y, ang: facing >= 0 ? 0.62 : Math.PI - 0.62, t0: performance.now(), cut: 120, life: 620, scale });
  for (let k = 0; k < 8; k++) {
    const a = (facing >= 0 ? 0.6 : Math.PI - 0.6) + (Math.random() - 0.5) * 1.4, sp = 1 + Math.random() * 2.4;
    fx.bits.push({ typ: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t0: performance.now() + 60, life: 220, len: 3 });
  }
  for (let i = n0; i < fx.bits.length; i++) fx.bits[i].zs = z;
}

// Heavy ground impact (rhino charge / horn slam): shockwave ring, cracks, grit and dust.
export function spawnImpact(fx, x, y, z, scale = 1) {
  const n0 = fx.bits.length;
  const now = performance.now();
  fx.bits.push({ typ: 'ring', x, y, r0: 4, r1: 30 * scale, t0: now, life: 420 });
  fx.bits.push({ typ: 'ring', x, y, r0: 2, r1: 18 * scale, t0: now + 70, life: 360, col: '255,170,90' });
  const lines = [];
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 + Math.random() * 0.5, L = (8 + Math.random() * 9) * scale, pts = [];
    let px = 0, py = 0;
    for (let k = 1; k <= 4; k++) { px = Math.cos(a) * L * k / 4 + (Math.random() - 0.5) * 2; py = (Math.sin(a) * L * k / 4) * 0.5 + (Math.random() - 0.5); pts.push([px, py]); }
    lines.push(pts);
  }
  fx.bits.push({ typ: 'crack', x, y, lines, t0: now, life: 1100 });
  for (let i = 0; i < 9; i++) {
    const a = Math.random() * Math.PI * 2;
    fx.bits.push({ typ: 'dust', x: x + Math.cos(a) * 4 * z, y: y + Math.sin(a) * 2 * z, vx: Math.cos(a) * 1.2, vy: Math.sin(a) * 0.5 - 0.3, r: 3, grow: 10 * scale, t0: now + i * 12, life: 700, a: 0.4 });
  }
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6, sp = 1.6 + Math.random() * 3;
    fx.bits.push({ typ: 'debris', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.5, rot: Math.random() * 3, rv: (Math.random() - 0.5) * 0.5, t0: now, life: 520, w: 1.5 + Math.random() * 2, h: 1 + Math.random() * 1.5, tone: 0.5 + Math.random() * 0.4 });
  }
  for (let i = n0; i < fx.bits.length; i++) fx.bits[i].zs = z;
}

// Landing puff under a board piece.
export function spawnDust(fx, x, y, z, n = 3) {
  const n0 = fx.bits.length;
  const now = performance.now();
  for (let i = 0; i < n; i++) {
    const s = i - (n - 1) / 2;
    fx.bits.push({ typ: 'dust', x: x + s * 5 * z, y: y + 1 * z, vx: s * 0.5, vy: -0.15, r: 1.6, grow: 5, t0: now, life: 380, a: 0.3 });
  }
  for (let i = n0; i < fx.bits.length; i++) fx.bits[i].zs = z;
}

// v0.17 sharper hit feedback: a quick star flash on the target plus a tight ring.
export function spawnHitPop(fx, x, y, z, crit = 0) {
  const now = performance.now();
  fx.bits.push({ typ: 'star', x, y, r: crit ? 15 : 10, rot: Math.random() * 0.6, t0: now, life: crit ? 150 : 110 });
  fx.bits.push({ typ: 'ring', x, y, r0: 2, r1: crit ? 16 : 11, t0: now, life: 260, col: crit ? '255,220,120' : '255,240,220' });
}

// ---------------------------------------------------------------- v0.19 new operator VFX
// Every signature effect lands ON the target (body height or feet), never floating above the head.
const stamp = (fx, n0, z) => { for (let i = n0; i < fx.bits.length; i++) fx.bits[i].zs = z; };

// Sledge · Cover Breaker / Cleave: an overhead hammer arc that slams into the target, a ground
// shockwave and cracks under them (reuses spawnImpact), plus splintered wood and grit.
export function spawnHammer(fx, footX, footY, bodyX, bodyY, z, facing = 1, scale = 1) {
  const n0 = fx.bits.length, now = performance.now();
  fx.bits.push({ typ: 'hammerarc', x: bodyX, y: bodyY, facing, t0: now, life: 300, scale });
  stamp(fx, n0, z);
  spawnImpact(fx, footX, footY, z, 1.2 * scale);
  const n1 = fx.bits.length;
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, sp = 2 + Math.random() * 3;
    fx.bits.push({ typ: 'debris', x: bodyX, y: bodyY + 6 * z, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.5, rot: Math.random() * 3, rv: (Math.random() - 0.5) * 0.6, t0: now + 60, life: 600, w: 3 + Math.random() * 3, h: 0.9, tone: 0.3 + Math.random() * 0.4 });
  }
  stamp(fx, n1, z);
}
// Sledge · Sweeping Cleave: a wide horizontal swing ring round him.
export function spawnSweep(fx, x, y, z) {
  const n0 = fx.bits.length;
  fx.bits.push({ typ: 'sweep', x, y, t0: performance.now(), life: 360 });
  stamp(fx, n0, z);
}
// Sable · Backstab / Hamstring: a cold silver cross-slash on the target's body.
export function spawnSlash(fx, x, y, z, facing = 1, scale = 1) {
  const n0 = fx.bits.length, now = performance.now();
  fx.bits.push({ typ: 'slash', x, y, ang: facing >= 0 ? -0.55 : Math.PI + 0.55, t0: now, cut: 90, life: 700, scale });
  fx.bits.push({ typ: 'slash', x, y, ang: facing >= 0 ? 0.5 : Math.PI - 0.5, t0: now + 80, cut: 90, life: 640, scale: scale * 0.85 });
  for (let k = 0; k < 6; k++) { const a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 2; fx.bits.push({ typ: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t0: now + 70, life: 200, len: 3 }); }
  stamp(fx, n0, z);
}
// Sledge · Shoulder Up: a blue shield pulse on the guarded crewmate.
export function spawnShieldPulse(fx, x, y, z) {
  const n0 = fx.bits.length;
  fx.bits.push({ typ: 'shieldp', x, y, t0: performance.now(), life: 650 });
  stamp(fx, n0, z);
}
// Jinx · Jammer: crackling static over each jammed foe.
export function spawnStatic(fx, x, y, z) {
  const n0 = fx.bits.length;
  fx.bits.push({ typ: 'static', x, y, t0: performance.now(), life: 700, seed: Math.random() * 100 });
  stamp(fx, n0, z);
}
// Sable · Shadow Step: a low curl of dark smoke at her feet.
export function spawnSmokePuff(fx, x, y, z) {
  const n0 = fx.bits.length, now = performance.now();
  for (let i = 0; i < 7; i++) {
    const a = Math.random() * Math.PI * 2;
    fx.bits.push({ typ: 'dust', x: x + Math.cos(a) * 5 * z, y: y + Math.sin(a) * 2 * z, vx: Math.cos(a) * 0.5, vy: -0.25 - Math.random() * 0.3, r: 3, grow: 9, t0: now + i * 25, life: 700, col: '20,18,28', a: 0.55 });
  }
  stamp(fx, n0, z);
}
// Vigil · Mark Target: a red reticle that snaps closed on the target's chest and holds.
export function spawnReticle(fx, x, y, z) {
  const n0 = fx.bits.length;
  fx.bits.push({ typ: 'reticle', x, y, t0: performance.now(), life: 900 });
  stamp(fx, n0, z);
}
// Vigil · Flare: a streak up from her, then a red glare that falls over the target area.
export function spawnFlare(fx, x0, y0, x1, y1, z, radius = 2) {
  const n0 = fx.bits.length, now = performance.now();
  fx.bits.push({ typ: 'flarebeam', x0, y0, x1, y1, t0: now, life: 380 });
  fx.bits.push({ typ: 'flareglow', x: x1, y: y1, r: radius, t0: now + 300, life: 1100 });
  for (let i = 0; i < 10; i++) fx.bits.push({ typ: 'ember', x: x1, y: y1 - 26 * z, vx: (Math.random() - 0.5) * 1.2, vy: 0.2 + Math.random() * 0.6, t0: now + 320 + i * 30, life: 700 });
  stamp(fx, n0, z);
}
// Jinx · Flashbang: the canister lobbed in an arc...
export function spawnLob(fx, x0, y0, x1, y1, z) {
  const n0 = fx.bits.length;
  fx.bits.push({ typ: 'lob', x0, y0, x1, y1, t0: performance.now(), life: 300 });
  stamp(fx, n0, z);
}
// ...then a white bang on the tile: hard white core, radial streaks and a wide ring across the blast.
export function spawnFlashbang(fx, x, y, z, radius = 1) {
  const n0 = fx.bits.length, now = performance.now();
  fx.bits.push({ typ: 'fbang', x, y, r: radius, t0: now, life: 700, rays: Array.from({ length: 12 }, (_, i) => i * Math.PI / 6 + Math.random() * 0.3) });
  fx.bits.push({ typ: 'ring', x, y: y + 6 * z, r0: 4, r1: 26 * (radius + 0.6), t0: now, life: 420, col: '235,240,255' });
  for (let i = 0; i < 12; i++) { const a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 3; fx.bits.push({ typ: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1, t0: now, life: 260, len: 4 }); }
  for (let i = 0; i < 5; i++) fx.bits.push({ typ: 'dust', x: x + (Math.random() - 0.5) * 16 * z, y: y + 4 * z, vx: (Math.random() - 0.5) * 0.6, vy: -0.3, r: 4, grow: 12, t0: now + 120 + i * 30, life: 900, col: '205,205,215', a: 0.4 });
  stamp(fx, n0, z);
}
// Blinded foes: little dazed stars circling at eye level.
export function spawnDazed(fx, x, y, z) {
  const n0 = fx.bits.length;
  fx.bits.push({ typ: 'dazed', x, y, t0: performance.now(), life: 1100 });
  stamp(fx, n0, z);
}
// Jinx · Tripwire snapping round a foe's legs.
export function spawnSnap(fx, x, y, z) {
  const n0 = fx.bits.length, now = performance.now();
  fx.bits.push({ typ: 'ring', x, y, r0: 2, r1: 14, t0: now, life: 260, col: '230,235,240' });
  for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, sp = 1.4 + Math.random() * 2.5; fx.bits.push({ typ: 'spark', x, y: y - 3 * z, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t0: now, life: 240, len: 3 }); }
  stamp(fx, n0, z);
}
// Reed · Stim Shot: an icy-blue jab ring and rising frost motes on the crewmate.
export function spawnStim(fx, x, y, z) {
  const n0 = fx.bits.length, now = performance.now();
  fx.bits.push({ typ: 'stimfx', x, y, t0: now, life: 800 });
  stamp(fx, n0, z);
}
// Reed · Pay Off: an envelope tossed from her to the rival.
export function spawnEnvelope(fx, x0, y0, x1, y1, z) {
  const n0 = fx.bits.length;
  fx.bits.push({ typ: 'envelope', x0, y0, x1, y1, t0: performance.now(), life: 420 });
  stamp(fx, n0, z);
}

// draw branches for the bits above (called from drawBit's fallthrough)
export function drawV019(g, b, z, now) {
  const age = now - b.t0, u = Math.max(0, Math.min(1, age / b.life));
  if (b.typ === 'hammerarc') {
    // the hammer head sweeps down a short arc and lands on the body, with a motion smear
    // pivot sits on the attacker's side of the target, so the head comes over and lands ON the target
    const k = Math.min(1, age / 140), s = b.scale || 1, F = b.facing >= 0 ? 1 : -1;
    const a0 = -2.1, a1 = -0.12, a = a0 + (a1 - a0) * (1 - Math.pow(1 - k, 3));
    const R = 30 * z * s, cx = b.x - F * R * 0.9, cy = b.y + 2 * z;
    g.save();
    g.globalAlpha = u < 0.55 ? 1 : 1 - (u - 0.55) / 0.45;
    g.strokeStyle = 'rgba(255,235,200,0.5)'; g.lineWidth = 9 * z * s; g.lineCap = 'round';
    g.beginPath();
    for (let i = 0; i <= 8; i++) { const aa = a0 + (a - a0) * i / 8; const px = cx + F * Math.cos(aa) * R, py = cy + Math.sin(aa) * R; i ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.stroke();
    const hx = cx + F * Math.cos(a) * R, hy = cy + Math.sin(a) * R;
    g.strokeStyle = '#5a3a22'; g.lineWidth = 2.4 * z * s;
    g.beginPath(); g.moveTo(cx + F * Math.cos(a) * R * 0.25, cy + Math.sin(a) * R * 0.25); g.lineTo(hx, hy); g.stroke();
    g.translate(hx, hy); g.rotate(F * a);
    g.fillStyle = '#3c3f44'; g.fillRect(-6 * z * s, -4 * z * s, 12 * z * s, 8 * z * s);
    g.fillStyle = '#8a9098'; g.fillRect(-6 * z * s, -4 * z * s, 12 * z * s, 1.8 * z * s);
    g.restore();
    if (k >= 1 && age < 260) { // contact flash on the body
      g.save(); g.globalCompositeOperation = 'lighter';
      const r = (12 + 16 * (age - 140) / 80) * z * s;
      const grd = g.createRadialGradient(b.x, b.y, 0, b.x, b.y, r);
      grd.addColorStop(0, 'rgba(255,240,210,0.9)'); grd.addColorStop(1, 'rgba(255,140,60,0)');
      g.fillStyle = grd; g.beginPath(); g.arc(b.x, b.y, r, 0, Math.PI * 2); g.fill(); g.restore();
    }
  } else if (b.typ === 'sweep') {
    const e = 1 - Math.pow(1 - u, 2), r = (8 + 18 * e) * z;
    g.save(); g.strokeStyle = `rgba(255,225,180,${0.75 * (1 - u)})`; g.lineWidth = (4 * (1 - u) + 1) * z; g.lineCap = 'round';
    g.beginPath(); g.ellipse(b.x, b.y, r, r * 0.5, 0, Math.PI * 0.95, Math.PI * 0.95 + Math.PI * 2 * Math.min(1, u * 1.6)); g.stroke(); g.restore();
  } else if (b.typ === 'slash') {
    const d = Math.min(1, age / b.cut), fade = age < b.cut ? 1 : 1 - (age - b.cut) / (b.life - b.cut);
    const L = 38 * z * b.scale;
    g.save(); g.translate(b.x, b.y); g.rotate(b.ang); g.lineCap = 'round';
    const x0 = -L / 2, x1 = x0 + L * d;
    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = `rgba(170,210,255,${0.5 * fade})`; g.lineWidth = 7 * z * b.scale; g.beginPath(); g.moveTo(x0, 0); g.lineTo(x1, 0); g.stroke();
    g.globalCompositeOperation = 'source-over';
    g.strokeStyle = `rgba(245,250,255,${0.95 * fade})`; g.lineWidth = 1.8 * z * b.scale; g.beginPath(); g.moveTo(x0, 0); g.lineTo(x1, 0); g.stroke();
    g.restore();
  } else if (b.typ === 'shieldp') {
    const e = 1 - Math.pow(1 - u, 2);
    g.save(); g.translate(b.x, b.y); const s = (0.7 + 0.5 * e) * z;
    g.strokeStyle = `rgba(140,205,255,${0.9 * (1 - u)})`; g.fillStyle = `rgba(90,160,255,${0.18 * (1 - u)})`; g.lineWidth = 1.4 * z;
    g.beginPath(); g.moveTo(0, -12 * s); g.lineTo(9 * s, -8 * s); g.lineTo(9 * s, 1 * s); g.quadraticCurveTo(8 * s, 9 * s, 0, 13 * s); g.quadraticCurveTo(-8 * s, 9 * s, -9 * s, 1 * s); g.lineTo(-9 * s, -8 * s); g.closePath(); g.fill(); g.stroke();
    g.restore();
  } else if (b.typ === 'static') {
    g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(120,180,255,${0.85 * (1 - u)})`; g.lineWidth = 0.8 * z;
    const t = Math.floor(age / 50);
    for (let i = 0; i < 4; i++) {
      let px = b.x - 8 * z, py = b.y + (i - 1.5) * 4 * z; g.beginPath(); g.moveTo(px, py);
      for (let k = 1; k <= 6; k++) { const r = Math.sin((b.seed + t * 7 + i * 13 + k * 3.1)) * 2.6 * z; px = b.x - 8 * z + k * 16 / 6 * z; g.lineTo(px, py + r); }
      g.stroke();
    }
    g.restore();
  } else if (b.typ === 'reticle') {
    const k = Math.min(1, age / 220), hold = u < 0.75 ? 1 : 1 - (u - 0.75) / 0.25;
    const r = (30 - 16 * (1 - Math.pow(1 - k, 3))) * z;
    g.save(); g.globalAlpha = hold; g.translate(b.x, b.y); g.rotate((1 - k) * 0.8);
    g.strokeStyle = '#ff4a3a'; g.lineWidth = 1.8 * z;
    g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; g.beginPath(); g.moveTo(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55); g.lineTo(Math.cos(a) * r * 1.35, Math.sin(a) * r * 1.35); g.stroke(); }
    g.fillStyle = '#ff4a3a'; g.beginPath(); g.arc(0, 0, 1.1 * z, 0, Math.PI * 2); g.fill();
    g.restore();
  } else if (b.typ === 'flarebeam') {
    const k = Math.min(1, age / 260), x = b.x0 + (b.x1 - b.x0) * k, y = b.y0 + (b.y1 - 26 * z - b.y0) * k - Math.sin(k * Math.PI) * 30 * z;
    g.save(); g.globalCompositeOperation = 'lighter';
    g.fillStyle = `rgba(255,120,80,${1 - u * 0.6})`; g.beginPath(); g.arc(x, y, 2.2 * z, 0, Math.PI * 2); g.fill();
    g.strokeStyle = `rgba(255,170,120,${0.5 * (1 - u)})`; g.lineWidth = 1.2 * z; g.beginPath(); g.moveTo(b.x0, b.y0); g.quadraticCurveTo((b.x0 + x) / 2, Math.min(b.y0, y) - 18 * z, x, y); g.stroke();
    g.restore();
  } else if (b.typ === 'flareglow') {
    const fade = u < 0.15 ? u / 0.15 : 1 - (u - 0.15) / 0.85, R = (b.r + 0.5) * 22 * z;
    g.save(); g.globalCompositeOperation = 'lighter';
    const grd = g.createRadialGradient(b.x, b.y - 26 * z, 0, b.x, b.y, R);
    grd.addColorStop(0, `rgba(255,150,110,${0.55 * fade})`); grd.addColorStop(0.5, `rgba(255,60,40,${0.22 * fade})`); grd.addColorStop(1, 'rgba(255,40,20,0)');
    g.fillStyle = grd; g.beginPath(); g.ellipse(b.x, b.y, R, R * 0.6, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = `rgba(255,220,200,${0.9 * fade})`; g.beginPath(); g.arc(b.x, b.y - 26 * z, 2.4 * z, 0, Math.PI * 2); g.fill();
    g.restore();
  } else if (b.typ === 'lob') {
    const k = u, x = b.x0 + (b.x1 - b.x0) * k, y = b.y0 + (b.y1 - b.y0) * k - Math.sin(k * Math.PI) * 26 * z;
    g.save(); g.translate(x, y); g.rotate(k * 8); g.fillStyle = '#3a3e44'; g.fillRect(-1.6 * z, -2.6 * z, 3.2 * z, 5.2 * z); g.fillStyle = '#c9a24a'; g.fillRect(-1.6 * z, -2.6 * z, 3.2 * z, 1 * z); g.restore();
  } else if (b.typ === 'fbang') {
    const k = 1 - u * u, R = (22 + 40 * (b.r || 1) * Math.min(1, age / 120)) * z;
    g.save(); g.globalCompositeOperation = 'lighter';
    const grd = g.createRadialGradient(b.x, b.y, 0, b.x, b.y, R);
    grd.addColorStop(0, `rgba(255,255,255,${k})`); grd.addColorStop(0.35, `rgba(235,240,255,${0.8 * k})`); grd.addColorStop(1, 'rgba(200,210,255,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(b.x, b.y, R, 0, Math.PI * 2); g.fill();
    g.strokeStyle = `rgba(255,255,255,${0.8 * k})`; g.lineWidth = 1.2 * z; g.lineCap = 'round';
    for (const a of b.rays) { g.beginPath(); g.moveTo(b.x + Math.cos(a) * R * 0.25, b.y + Math.sin(a) * R * 0.18); g.lineTo(b.x + Math.cos(a) * R * 1.1, b.y + Math.sin(a) * R * 0.75); g.stroke(); }
    g.restore();
  } else if (b.typ === 'dazed') {
    g.save(); g.fillStyle = `rgba(255,250,210,${u < 0.8 ? 1 : (1 - u) / 0.2})`;
    for (let i = 0; i < 3; i++) {
      const a = age / 220 + i * Math.PI * 2 / 3, px = b.x + Math.cos(a) * 7 * z, py = b.y + Math.sin(a) * 2.2 * z;
      g.beginPath(); for (let k = 0; k < 8; k++) { const rr = (k % 2 ? 0.7 : 1.8) * z, aa = k * Math.PI / 4; g.lineTo(px + Math.cos(aa) * rr, py + Math.sin(aa) * rr); } g.closePath(); g.fill();
    }
    g.restore();
  } else if (b.typ === 'stimfx') {
    g.save(); g.globalCompositeOperation = 'lighter';
    const e = Math.min(1, age / 160), r = (4 + 14 * e) * z;
    g.strokeStyle = `rgba(120,220,255,${0.9 * (1 - u)})`; g.lineWidth = 1.4 * z; g.beginPath(); g.ellipse(b.x, b.y, r, r * 0.6, 0, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 7; i++) { const px = b.x + Math.sin(i * 2.3) * 8 * z, py = b.y + 6 * z - (age / b.life) * (16 + i * 2) * z; g.fillStyle = `rgba(180,240,255,${0.85 * (1 - u)})`; g.fillRect(px - 0.7 * z, py - 0.7 * z, 1.4 * z, 1.4 * z); }
    g.restore();
  } else if (b.typ === 'envelope') {
    const k = Math.min(1, u * 1.15), x = b.x0 + (b.x1 - b.x0) * k, y = b.y0 + (b.y1 - b.y0) * k - Math.sin(k * Math.PI) * 18 * z;
    g.save(); g.translate(x, y); g.rotate(Math.sin(age / 60) * 0.3);
    g.scale(1.5, 1.5); g.fillStyle = '#e8dcc0'; g.fillRect(-4 * z, -2.6 * z, 8 * z, 5.2 * z);
    g.strokeStyle = '#8a7a5a'; g.lineWidth = 0.5 * z; g.beginPath(); g.moveTo(-4 * z, -2.6 * z); g.lineTo(0, 0.4 * z); g.lineTo(4 * z, -2.6 * z); g.stroke();
    g.restore();
  }
}

// v0.28.0 Status Damage-Tick & Trigger VFX: Bleeding leak, Burning flames, Poison toxic bubbles
export function spawnBleedLeak(fx, x, y, floorY, z = 1, n = 12) {
  if (!fx) return;
  const now = performance.now();
  for (let i = 0; i < n; i++) {
    const spread = (Math.random() - 0.5) * 14 * z;
    fx.bits.push({
      typ: 'blood',
      x: x + spread,
      y: y + (Math.random() - 0.5) * 6 * z,
      vx: (Math.random() - 0.5) * 0.55 * z,
      vy: (0.15 + Math.random() * 0.55) * z,
      r: (1.5 + Math.random() * 1.4) * z,
      floor: floorY + (Math.random() - 0.3) * 6 * z,
      t0: now + i * 28,
      life: 620 + Math.random() * 260,
      zs: z,
      z0: z,
      persist: i % 3 === 0,
    });
  }
}

export function spawnFlameBurst(fx, x, y, z = 1, n = 11) {
  if (!fx) return;
  const now = performance.now();
  for (let i = 0; i < n; i++) {
    fx.bits.push({
      typ: 'statusflame',
      x: x + (Math.random() - 0.5) * 16 * z,
      y: y + (Math.random() - 0.3) * 8 * z,
      vx: (Math.random() - 0.5) * 0.25 * z,
      vy: (-0.65 - Math.random() * 0.75) * z,
      r: (3.2 + Math.random() * 2.6) * z,
      ph: Math.random() * Math.PI * 2,
      t0: now + i * 32,
      life: 480 + Math.random() * 240,
      zs: z,
      z0: z,
    });
  }
}

export function spawnToxicBubbles(fx, x, y, z = 1, n = 10) {
  if (!fx) return;
  const now = performance.now();
  for (let i = 0; i < n; i++) {
    fx.bits.push({
      typ: 'toxicbubble',
      x: x + (Math.random() - 0.5) * 18 * z,
      y: y + (Math.random() - 0.3) * 10 * z,
      vx: (Math.random() - 0.5) * 0.18 * z,
      vy: (-0.42 - Math.random() * 0.48) * z,
      r: (2.3 + Math.random() * 2.1) * z,
      ph: Math.random() * Math.PI * 2,
      t0: now + i * 38,
      life: 620 + Math.random() * 260,
      zs: z,
      z0: z,
    });
  }
}
