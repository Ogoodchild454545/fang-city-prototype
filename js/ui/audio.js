import { uiIco } from './fmt.js';
// Original procedural audio. Music and SFX are synthesized with the Web Audio API;
// nothing is sampled from copyrighted tracks. Starts on the first user gesture.
// v0.28.2: layered weapon audio (sub thump + crack + mechanical action + shell clink + alley tail),
// a master compressor/limiter and a cached procedural brick-alley impulse response.
const MUTE_KEY = 'fangcity.mute';

let actx = null;
let master = null;
let musicGain = null;
let sfxGain = null;
let comp = null;       // master glue compressor
let limiter = null;    // brick-wall limiter so big guns never clip on iPhone speakers
let reverb = null;     // alley convolver
let reverbWet = null;
let irCache = null;    // cached impulse response AudioBuffer
let noiseCache = null; // cached 2 s white-noise buffer (reused by every burst: light on CPU)
let started = false;
let muted = (typeof localStorage !== 'undefined' && localStorage.getItem(MUTE_KEY) === '1');
let musicTimer = 0;
let musicOn = false;

// Procedural brick-alley impulse: a few early wall reflections, then a short decaying tail
// with the highs dying faster than the lows (wet brick). ~0.95 s, stereo, built once.
function alleyIR(c) {
  if (irCache) return irCache;
  const sr = c.sampleRate;
  const dur = 0.95;
  const len = Math.floor(sr * dur);
  const buf = c.createBuffer(2, len, sr);
  const taps = [[0.011, 0.62], [0.019, -0.48], [0.031, 0.4], [0.043, -0.32], [0.058, 0.26], [0.077, -0.2], [0.101, 0.15]];
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const k = i / len;
      const w = Math.random() * 2 - 1;
      const cut = 0.55 - 0.45 * k; // highs fade first
      lp += cut * (w - lp);
      d[i] = lp * Math.pow(1 - k, 2.6) * 0.55 * (i < sr * 0.006 ? i / (sr * 0.006) : 1);
    }
    taps.forEach(([t, a], j) => {
      const at = Math.floor((t + (ch ? 0.0023 : 0) * (j % 2 ? 1 : -1) + (ch ? 0.0015 : 0)) * sr);
      if (at >= 0 && at < len) d[at] += a * (ch ? 0.9 : 1);
    });
  }
  irCache = buf;
  return buf;
}

function buildGraph(c) {
  master = c.createGain();
  master.gain.value = muted ? 0 : 1;
  let out = master;
  try {
    comp = c.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 3.2;
    comp.attack.value = 0.004; comp.release.value = 0.18;
    limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -2.5; limiter.knee.value = 0; limiter.ratio.value = 20;
    limiter.attack.value = 0.001; limiter.release.value = 0.08;
    comp.connect(limiter); limiter.connect(master);
    out = comp;
  } catch { comp = null; limiter = null; out = master; }
  master.connect(c.destination);
  musicGain = c.createGain(); musicGain.gain.value = 0.22; musicGain.connect(out);
  sfxGain = c.createGain(); sfxGain.gain.value = 0.78; sfxGain.connect(out);
  try {
    reverb = c.createConvolver();
    reverb.normalize = true;
    reverb.buffer = alleyIR(c);
    reverbWet = c.createGain(); reverbWet.gain.value = 0.34;
    const tone = c.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 4200;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 140;
    reverb.connect(tone); tone.connect(hp); hp.connect(reverbWet); reverbWet.connect(out);
  } catch { reverb = null; }
}

function ctx() {
  if (actx) return actx;
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try { actx = new AC(); } catch { actx = null; return null; }
  try { buildGraph(actx); } catch { return actx; }
  return actx;
}

// Route a voice to the dry SFX bus plus a send into the alley reverb.
function out(node, send = 0.25) {
  try { node.connect(sfxGain); } catch {}
  if (reverb && send > 0) {
    try {
      const s = actx.createGain(); s.gain.value = send;
      node.connect(s); s.connect(reverb);
    } catch {}
  }
}

export function isMuted() { return muted; }
export function setMuted(m) {
  muted = !!m;
  try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch {}
  if (master) {
    const c = ctx();
    try {
      master.gain.cancelScheduledValues(c.currentTime);
      master.gain.setTargetAtTime(muted ? 0 : 1, c.currentTime, 0.05);
    } catch {}
  }
  if (!muted && started) startMusic();
}

export function toggleMute() { setMuted(!muted); return muted; }

export async function unlock() {
  const c = ctx();
  if (!c) return false;
  try {
    if (c.state !== 'running' && c.state !== 'closed') {
      try { await c.resume(); } catch { /* still locked: try again on the next gesture */ }
    }
    // iOS Safari: a one-sample silent buffer inside the gesture fully unlocks output.
    try {
      const b = c.createBuffer(1, 1, 22050);
      const s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(0);
    } catch {}
  } catch { return false; }
  if (!started) {
    started = true;
    if (!muted) { try { startMusic(); } catch {} }
  }
  return c.state === 'running';
}

// iPhone Safari can re-suspend audio after calls, tab switches or the lock screen, and the very
// first gesture is not always honoured. Keep listening (passively) and resume whenever needed.
if (typeof document !== 'undefined' && document.addEventListener) {
  const kick = () => {
    try {
      const c = actx;
      if (!started || !c || c.state !== 'running') unlock();
    } catch {}
  };
  for (const ev of ['pointerdown', 'touchend', 'mousedown', 'keydown']) {
    try { document.addEventListener(ev, kick, { capture: true, passive: true }); } catch {}
  }
  try {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && actx && started && actx.state !== 'running') { try { actx.resume().catch(() => {}); } catch {} }
    });
  } catch {}
}

function env(node, t, a = 0.01, d = 0.15, peak = 0.3, end = 0.0001) {
  const g = node.gain || node;
  g.cancelScheduledValues(t);
  g.setValueAtTime(0.0001, t);
  g.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
  g.exponentialRampToValueAtTime(end, t + a + d);
}

function osc(type, freq, t, dur, peak, dest, atk = 0.008, slide) {
  const c = ctx(); if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(10, slide), t + dur);
  env(g, t, atk, dur, peak);
  o.connect(g);
  if (!dest || dest === sfxGain) out(g, 0.12); else g.connect(dest);
  o.start(t); o.stop(t + dur + 0.05);
}

function noiseBuf(dur) {
  const c = ctx();
  if (!noiseCache || noiseCache.sampleRate !== c.sampleRate) {
    const len = Math.ceil(c.sampleRate * 2);
    noiseCache = c.createBuffer(1, len, c.sampleRate);
    const data = noiseCache.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }
  return noiseCache;
}

// Filtered noise burst. filt: {hp, lp, bp, q, sweep} — sweep glides the filter to that frequency.
function nz(t, dur, peak, o = {}) {
  const c = ctx(); if (!c) return;
  const n = c.createBufferSource();
  n.buffer = noiseBuf(dur);
  const maxOff = Math.max(0, 2 - dur - 0.05);
  let node = n;
  const chain = (f) => { node.connect(f); node = f; };
  if (o.hp) { const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = o.hp; chain(f); }
  if (o.bp) {
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(o.bp, t); f.Q.value = o.q || 1;
    if (o.sweep) f.frequency.exponentialRampToValueAtTime(o.sweep, t + dur);
    chain(f);
  }
  if (o.lp) {
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(o.lp, t);
    if (o.sweep && !o.bp) f.frequency.exponentialRampToValueAtTime(o.sweep, t + dur);
    chain(f);
  }
  const g = c.createGain();
  env(g, t, o.atk ?? 0.002, dur, peak);
  node.connect(g);
  out(g, o.send ?? 0.2);
  try { n.start(t, Math.random() * maxOff, dur + 0.05); } catch { n.start(t); }
  n.stop(t + dur + 0.05);
}

function noiseBurst(t, dur, peak, hp, lp, dest) {
  if (dest && dest !== sfxGain) {
    // music path: keep dry
    const c = ctx(); if (!c) return;
    const n = c.createBufferSource(); n.buffer = noiseBuf(dur);
    const g = c.createGain(); env(g, t, 0.004, dur, peak);
    let node = n;
    if (hp) { const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp; node.connect(f); node = f; }
    if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; node.connect(f); node = f; }
    node.connect(g); g.connect(dest);
    try { n.start(t, Math.random() * 1.5, dur + 0.05); } catch { n.start(t); }
    n.stop(t + dur + 0.05);
    return;
  }
  nz(t, dur, peak, { hp, lp });
}

// Pitched resonant body / sub thump: sine (or triangle) dropping in pitch.
function tone(type, f0, f1, t, dur, peak, send = 0.15, atk = 0.002) {
  const c = ctx(); if (!c) return;
  const o = c.createOscillator(); const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(12, f1), t + dur);
  env(g, t, atk, dur, peak);
  o.connect(g); out(g, send);
  o.start(t); o.stop(t + dur + 0.05);
}

// Metallic ring: a couple of inharmonic partials (shell casings, ricochets, slides).
function metal(t, f, dur, peak, send = 0.4) {
  const c = ctx(); if (!c) return;
  [1, 1.47, 2.09].forEach((m, i) => {
    const o = c.createOscillator(); const g = c.createGain();
    o.type = i === 0 ? 'sine' : 'triangle';
    o.frequency.setValueAtTime(f * m, t);
    o.frequency.exponentialRampToValueAtTime(f * m * 0.985, t + dur);
    env(g, t, 0.001, dur / (1 + i * 0.6), peak / (1 + i * 1.3));
    o.connect(g); out(g, send);
    o.start(t); o.stop(t + dur + 0.05);
  });
}

// Mechanical click (slide, bolt, cylinder, pump): tiny bright tick + a small body knock.
function mech(t, pitch = 1, peak = 0.16) {
  nz(t, 0.014, peak, { hp: 2600 * pitch, send: 0.25 });
  nz(t + 0.004, 0.03, peak * 0.55, { bp: 1300 * pitch, q: 3, send: 0.25 });
  tone('triangle', 420 * pitch, 180 * pitch, t, 0.03, peak * 0.35, 0.1);
}

// Brass casing bouncing on wet tarmac: two or three tiny bright pings.
function casing(t, peak = 0.05, n = 3) {
  const f = 3200 * pv(0.12);
  metal(t, f, 0.07, peak, 0.45);
  if (n > 1) metal(t + 0.075 + Math.random() * 0.03, f * 1.08, 0.05, peak * 0.6, 0.45);
  if (n > 2) metal(t + 0.15 + Math.random() * 0.04, f * 0.94, 0.04, peak * 0.35, 0.45);
}

function pv(pct = 0.09) { return 1 + (Math.random() * 2 - 1) * pct; }

// Can a sound play right now? Never throws, even if audio is blocked or suspended.
function live() {
  if (muted) return null;
  try {
    const c = ctx();
    if (!c) return null;
    if (c.state !== 'running') { if (started) { try { c.resume().catch(() => {}); } catch {} } return null; }
    return c;
  } catch { return null; }
}

// ---------- weapon profiles ----------
export const GUN_PROFILES = ['pistol', 'revolver', 'shotgun', 'smg', 'rifle', 'sniper', 'suppressed'];

// Pick a sound profile from the gun a unit is holding (name + type) and the attack mode.
export function gunProfileFor(gun, mode) {
  const nm = ((gun && gun.name) || '').toLowerCase();
  const tp = ((gun && gun.typ) || '').toLowerCase();
  if (/suppress|silenc/.test(nm)) return 'suppressed';
  if (tp === 'shotgun' || /shotgun|sawn|pump|drum gun/.test(nm)) return 'shotgun';
  if (tp === 'smg' || mode === 'suppress' || /smg|machine|lmg|sweeper|burst|auto/.test(nm)) return 'smg';
  if (/sniper|hunting|long rifle|bolt|marksman/.test(nm) || mode === 'aimed') return 'sniper';
  if (/revolver|snub|magnum/.test(nm)) return 'revolver';
  if (tp === 'rifle' || /rifle|carbine/.test(nm)) return 'rifle';
  return 'pistol';
}

export const MELEE_PROFILES = ['blunt', 'blade', 'bite'];
export function meleeProfileFor(mel, mode, hero) {
  const nm = ((mel && mel.name) || '').toLowerCase();
  if (/maul|roll|pounce/.test(mode || '') || /jaw|fang|claw|bite|teeth/.test(nm)) return 'bite';
  if (/backstab|hamstring|knife/.test(mode || '') || /machete|knife|karambit|blade|shiv|cleaver|hook/.test(nm)) return 'blade';
  return 'blunt';
}

const TIER_ALIAS = { light: 'pistol', auto: 'smg', heavy: 'rifle' };

// One trigger pull, layered: transient crack, sub-bass chest thump, body, action, casing.
function gunLayer(t, prof, crit, scale = 1) {
  const p = pv(0.06);
  const boost = (crit ? 1.2 : 1) * scale;
  switch (prof) {
    case 'suppressed':
      nz(t, 0.05, 0.2 * boost, { bp: 1500 * p, q: 0.8, send: 0.18 });
      tone('sine', 150 * p, 80 * p, t, 0.07, 0.16 * boost, 0.08);
      mech(t + 0.05, 1.2, 0.12);
      casing(t + 0.2, 0.03, 2);
      break;
    case 'revolver':
      // Deeper boom (60-110 Hz), sharp crack, metallic cylinder click, lingering echo.
      nz(t, 0.035, 0.42 * boost, { hp: 1500, send: 0.55 });
      nz(t + 0.004, 0.16, 0.34 * boost, { lp: 1800, sweep: 300, send: 0.5 });
      tone('sine', 108 * p, 58 * p, t, 0.2, 0.5 * boost, 0.3);
      tone('triangle', 210 * p, 90 * p, t, 0.08, 0.18 * boost, 0.3);
      mech(t + 0.11, 0.8, 0.13); // cylinder rotates and locks
      casing(t + 0.42, 0.025, 1);
      break;
    case 'shotgun':
      // Massive low-end blast + wide band-passed scatter roar, then the pump chk-chk.
      nz(t, 0.05, 0.5 * boost, { hp: 900, send: 0.5 });
      nz(t + 0.006, 0.26, 0.46 * boost, { bp: 1100 * p, q: 0.55, sweep: 260, send: 0.5 });
      tone('sine', 92 * p, 44 * p, t, 0.3, 0.66 * boost, 0.3);
      tone('triangle', 160 * p, 60 * p, t, 0.14, 0.22 * boost, 0.25);
      mech(t + 0.27, 0.7, 0.2);  // pump back: chk
      mech(t + 0.39, 0.85, 0.22); // pump forward: chk
      casing(t + 0.33, 0.05, 2);
      break;
    case 'smg':
      nz(t, 0.028, 0.34 * boost, { hp: 1700, send: 0.35 });
      nz(t + 0.003, 0.07, 0.22 * boost, { lp: 2400, sweep: 500, send: 0.3 });
      tone('sine', 170 * p, 95 * p, t, 0.08, 0.34 * boost, 0.18);
      mech(t + 0.03, 1.35, 0.07);
      break;
    case 'sniper':
      // Supersonic CRACK, deep chesty boom, long alley tail, bolt cycle.
      nz(t, 0.018, 0.6 * boost, { hp: 3200, send: 0.7 });
      nz(t + 0.004, 0.2, 0.36 * boost, { lp: 2600, sweep: 260, send: 0.65 });
      tone('sine', 100 * p, 46 * p, t, 0.34, 0.62 * boost, 0.4);
      tone('triangle', 240 * p, 80 * p, t, 0.1, 0.2 * boost, 0.4);
      mech(t + 0.3, 0.75, 0.16);  // bolt up
      mech(t + 0.4, 0.7, 0.12);   // bolt back
      mech(t + 0.52, 0.8, 0.15);  // bolt home
      casing(t + 0.46, 0.045, 2);
      break;
    case 'rifle':
      nz(t, 0.026, 0.46 * boost, { hp: 1900, send: 0.5 });
      nz(t + 0.004, 0.13, 0.3 * boost, { lp: 2200, sweep: 380, send: 0.45 });
      tone('sine', 125 * p, 62 * p, t, 0.18, 0.5 * boost, 0.28);
      tone('triangle', 260 * p, 110 * p, t, 0.07, 0.16 * boost, 0.25);
      mech(t + 0.07, 1.0, 0.1);
      casing(t + 0.2, 0.04, 2);
      break;
    case 'pistol':
    default:
      // Sharp 9mm snap, warm 90-140 Hz body punch, crisp slide clack, brass ping.
      nz(t, 0.024, 0.42 * boost, { hp: 2100, send: 0.45 });
      nz(t + 0.003, 0.08, 0.24 * boost, { lp: 2600, sweep: 600, send: 0.4 });
      tone('sine', 138 * p, 88 * p, t, 0.11, 0.42 * boost, 0.22);
      tone('triangle', 300 * p, 140 * p, t, 0.05, 0.14 * boost, 0.2);
      mech(t + 0.055, 1.15, 0.11); // slide clack
      casing(t + 0.17, 0.04, 3);
      break;
  }
  if (crit) {
    // extra metallic / bass punch on a crit
    tone('sine', 70 * p, 38 * p, t, 0.22, 0.3, 0.25);
    metal(t + 0.01, 1800 * p, 0.12, 0.06, 0.5);
  }
}

// Faint bullet whiz as rounds streak across.
function whiz(wt, prof) {
  const c = ctx(); if (!c) return;
  const wf = pv(0.12);
  const n = c.createBufferSource();
  n.buffer = noiseBuf(0.11);
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass'; bp.Q.value = 3.2;
  bp.frequency.setValueAtTime((prof === 'sniper' || prof === 'rifle' ? 3400 : 2500) * wf, wt);
  bp.frequency.exponentialRampToValueAtTime(950 * wf, wt + 0.095);
  const g = c.createGain();
  env(g, wt, 0.012, 0.085, prof === 'shotgun' ? 0.1 : 0.07);
  n.connect(bp); bp.connect(g); out(g, 0.3);
  try { n.start(wt, Math.random()); } catch { n.start(wt); }
  n.stop(wt + 0.12);
}

export function playGunShot(tier = 'pistol', opts = {}) {
  const c = live(); if (!c) return;
  try {
    let prof = TIER_ALIAS[tier] || tier;
    if (opts.profile) prof = opts.profile;
    if (!GUN_PROFILES.includes(prof)) prof = 'pistol';
    const now = c.currentTime;
    let burst = Math.max(1, opts.burst || 1);
    if (prof === 'smg') burst = Math.max(burst, 3);
    const gap = (opts.gapMs || (prof === 'smg' ? 62 : 55)) / 1000;
    for (let i = 0; i < burst; i++) {
      // staggered timing so a burst feels mechanical, not metronomic
      const jitter = i ? (Math.random() - 0.5) * gap * 0.25 : 0;
      gunLayer(now + i * gap + jitter, prof, !!opts.crit && i === 0, i ? 0.9 : 1);
    }
    if (prof === 'smg') {
      // fluttering shell cascade after the burst
      for (let i = 0; i < burst; i++) casing(now + burst * gap + 0.08 + i * 0.055 + Math.random() * 0.02, 0.035, 2);
    }
    if (prof !== 'suppressed') whiz(now + 0.025, prof);
  } catch {}
}

export function playHitThud(tier = 'light', crit = false, ko = false) {
  const c = live(); if (!c) return;
  try {
    const t = c.currentTime;
    const p = pv(0.10);
    const f = pv(0.11);
    const heavy = tier === 'shotgun' || tier === 'heavy' || tier === 'sniper' || tier === 'rifle' || crit || ko;
    // Meaty fleshy thud + muffled wet slap + low chest thump
    tone('triangle', (heavy ? 125 : 155) * p, (heavy ? 42 : 60) * p, t, heavy ? 0.14 : 0.1, heavy ? 0.32 : 0.24, 0.15);
    tone('sine', 80 * p, 40 * p, t, heavy ? 0.18 : 0.11, heavy ? 0.3 : 0.18, 0.1);
    nz(t, heavy ? 0.11 : 0.075, heavy ? 0.28 : 0.2, { hp: 120 * f, lp: (heavy ? 880 : 1050) * f, send: 0.2 });
    nz(t + 0.004, 0.05, 0.1, { bp: 520, q: 1.2, send: 0.15 }); // wet slap
    if (crit) { tone('sine', 64 * p, 30 * p, t, 0.2, 0.3, 0.2); metal(t + 0.012, 2100 * p, 0.1, 0.05, 0.5); }
    if (ko) playKoBody(t + 0.12);
  } catch {}
}

// Heavy body hitting wet tarmac + a low noir chord dropping away.
function playKoBody(t) {
  const p = pv(0.06);
  tone('sine', 95 * p, 34 * p, t, 0.32, 0.46, 0.3);
  nz(t, 0.16, 0.26, { lp: 700, sweep: 160, send: 0.35 });
  nz(t + 0.02, 0.08, 0.1, { bp: 380, q: 1, send: 0.3 });
  // low minor chord (D2, F2, A2) sagging down a semitone
  [73.4, 87.3, 110].forEach((f, i) => tone(i === 2 ? 'triangle' : 'sawtooth', f, f * 0.94, t + 0.05, 0.9, 0.055, 0.5, 0.06));
}

export function playKo() {
  const c = live(); if (!c) return;
  try { playKoBody(c.currentTime); } catch {}
}

export function playCrit() {
  const c = live(); if (!c) return;
  try {
    const t = c.currentTime;
    tone('sine', 72, 34, t, 0.2, 0.32, 0.2);
    metal(t + 0.008, 2300 * pv(0.08), 0.16, 0.07, 0.55);
  } catch {}
}

export function playRicochet(kind) {
  const c = live(); if (!c) return;
  try {
    const t = c.currentTime;
    const p = pv(0.14);
    const metalHit = kind ? kind === 'metal' : Math.random() < 0.5;
    if (metalHit) {
      // Metallic zwing ricochet ping with a falling whine + spark hiss
      metal(t, 1900 * p, 0.22, 0.11, 0.6);
      const o = c.createOscillator(); const g = c.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(2900 * p, t); o.frequency.exponentialRampToValueAtTime(900 * p, t + 0.26);
      env(g, t, 0.003, 0.26, 0.06); o.connect(g); out(g, 0.6);
      o.start(t); o.stop(t + 0.3);
      nz(t, 0.045, 0.14, { hp: 2400 * p, send: 0.4 });
    } else {
      // Concrete chip: dull thud, grit scatter, small fragments
      nz(t, 0.03, 0.26, { hp: 900, send: 0.45 });
      tone('triangle', 190 * p, 80 * p, t, 0.08, 0.2, 0.25);
      nz(t + 0.02, 0.14, 0.12, { bp: 2600, q: 0.8, sweep: 1200, send: 0.45 });
      for (let i = 0; i < 3; i++) nz(t + 0.06 + i * 0.035 + Math.random() * 0.02, 0.012, 0.06, { hp: 3000, send: 0.4 });
    }
  } catch {}
}

export function playMelee(kind = 'blunt', hit = true) {
  const c = live(); if (!c) return;
  try {
    const t = c.currentTime;
    const p = pv(0.08);
    if (!hit) {
      // swing through air
      nz(t, 0.13, 0.12, { bp: 900 * p, q: 1.1, sweep: 2400 * p, send: 0.2 });
      return;
    }
    if (kind === 'blade') {
      // metallic shing + wet slash
      const o = c.createOscillator(); const g = c.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(3800 * p, t); o.frequency.exponentialRampToValueAtTime(1500 * p, t + 0.16);
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3200; bp.Q.value = 4;
      env(g, t, 0.004, 0.16, 0.07); o.connect(bp); bp.connect(g); out(g, 0.5);
      o.start(t); o.stop(t + 0.2);
      metal(t, 4200 * p, 0.12, 0.04, 0.5);
      nz(t + 0.03, 0.11, 0.24, { bp: 1100, q: 0.9, sweep: 380, send: 0.25 }); // wet slash
      tone('sine', 140 * p, 70 * p, t + 0.03, 0.09, 0.2, 0.12);
    } else if (kind === 'bite') {
      // snappy feral rip: fast growl-tear and a crunch
      nz(t, 0.05, 0.26, { bp: 1800 * p, q: 1.2, sweep: 700, send: 0.25 });
      nz(t + 0.04, 0.12, 0.2, { bp: 900, q: 1.4, sweep: 300, send: 0.25 });
      tone('sawtooth', 150 * p, 70 * p, t, 0.16, 0.12, 0.15);
      nz(t + 0.1, 0.04, 0.22, { hp: 700, lp: 3200, send: 0.25 });
      tone('sine', 110 * p, 50 * p, t + 0.1, 0.1, 0.26, 0.12);
    } else {
      // heavy blunt: dull bone-thud + low impact
      tone('sine', 120 * p, 42 * p, t, 0.2, 0.46, 0.18);
      tone('triangle', 230 * p, 90 * p, t, 0.07, 0.2, 0.15);
      nz(t, 0.07, 0.26, { lp: 900, sweep: 220, send: 0.22 });
      nz(t + 0.003, 0.025, 0.14, { bp: 1600, q: 1.5, send: 0.2 });
    }
  } catch {}
}

export function playShoot(hero, melee) {
  if (melee) { playMelee('blunt', false); return; }
  play(WEAPON_SFX[hero] || 'rifle');
}

// ---------- status / tactical one-shots ----------
function sfxExplosion(t) {
  // Deep sub-bass pressure drop (35-80 Hz), gritty debris crackle, ear-ringing tail.
  nz(t, 0.04, 0.55, { hp: 1600, send: 0.6 });
  tone('sine', 80, 34, t, 0.75, 0.7, 0.35, 0.004);
  tone('triangle', 120, 40, t + 0.01, 0.3, 0.26, 0.3);
  nz(t + 0.02, 0.6, 0.46, { lp: 900, sweep: 90, send: 0.6 });
  nz(t + 0.06, 0.32, 0.22, { bp: 1400, q: 0.6, sweep: 400, send: 0.55 });
  for (let i = 0; i < 9; i++) nz(t + 0.18 + Math.random() * 0.55, 0.014, 0.05 + Math.random() * 0.06, { hp: 1800 + Math.random() * 2500, send: 0.5 });
  // ringing tail
  const c = ctx();
  const o = c.createOscillator(); const g = c.createGain();
  o.type = 'sine'; o.frequency.value = 4300;
  g.gain.setValueAtTime(0.0001, t + 0.05);
  g.gain.exponentialRampToValueAtTime(0.035, t + 0.12);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
  o.connect(g); out(g, 0.2);
  o.start(t + 0.05); o.stop(t + 1.55);
}

const SFX = {
  tap() {
    const t = ctx().currentTime;
    nz(t, 0.012, 0.08, { hp: 1800, send: 0.05 });
    tone('triangle', 760, 520, t, 0.04, 0.07, 0.05);
    tone('sine', 180, 120, t, 0.05, 0.05, 0.03);
  },
  click() {
    const t = ctx().currentTime;
    mech(t, 1.1, 0.12);
    tone('sine', 220, 140, t, 0.05, 0.06, 0.05);
  },
  collect() {
    const t = ctx().currentTime;
    tone('sine', 660, 655, t, 0.09, 0.15, 0.15);
    tone('sine', 880, 875, t + 0.06, 0.1, 0.13, 0.15);
    tone('sine', 1320, 1310, t + 0.12, 0.14, 0.11, 0.2);
    tone('triangle', 220, 180, t, 0.16, 0.06, 0.05);
  },
  build() {
    const t = ctx().currentTime;
    nz(t, 0.06, 0.2, { hp: 400, lp: 1800, send: 0.2 });
    tone('triangle', 140, 80, t, 0.12, 0.18, 0.12);
    tone('sine', 80, 50, t, 0.14, 0.14, 0.08);
    nz(t + 0.11, 0.05, 0.14, { hp: 600, lp: 2000, send: 0.2 });
  },
  placeThunk() {
    const t = ctx().currentTime;
    // heavy timber and concrete landing: sub drop, wooden body and gritty contact
    tone('sine', 105, 36, t, 0.38, 0.62, 0.12, 0.003);
    tone('triangle', 185, 72, t, 0.19, 0.30, 0.16, 0.002);
    tone('sine', 290, 145, t + 0.008, 0.12, 0.13, 0.1);
    nz(t, 0.24, 0.38, { lp: 950, sweep: 180, send: 0.22 });
    nz(t + 0.015, 0.07, 0.16, { bp: 1250, q: 1.1, send: 0.12 });
  },
  placeCreak() {
    const c = ctx(), t = c.currentTime;
    // softer stick-slip timber creak as the structure settles
    const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(118, t);
    o.frequency.linearRampToValueAtTime(164, t + 0.11);
    o.frequency.linearRampToValueAtTime(132, t + 0.22);
    o.frequency.linearRampToValueAtTime(178, t + 0.34);
    f.type = 'bandpass'; f.frequency.setValueAtTime(620, t);
    f.frequency.linearRampToValueAtTime(880, t + 0.34); f.Q.value = 3.2;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.075, t + 0.045);
    g.gain.linearRampToValueAtTime(0.045, t + 0.16);
    g.gain.linearRampToValueAtTime(0.065, t + 0.23);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    o.connect(f); f.connect(g); out(g, 0.18);
    o.start(t); o.stop(t + 0.4);
    nz(t + 0.02, 0.25, 0.035, { bp: 780, q: 2, atk: 0.04, send: 0.12 });
  },
  clear() {
    const t = ctx().currentTime;
    nz(t, 0.1, 0.2, { lp: 1200, sweep: 300, send: 0.25 });
    tone('sine', 95, 42, t, 0.2, 0.22, 0.15);
  },
  shoot() { gunLayer(ctx().currentTime, 'rifle', false); },
  rifle() { gunLayer(ctx().currentTime, 'rifle', false); },
  pistol() { gunLayer(ctx().currentTime, 'pistol', false); },
  revolver() { gunLayer(ctx().currentTime, 'revolver', false); },
  shotgun() { gunLayer(ctx().currentTime, 'shotgun', false); },
  smg() { playGunShot('smg'); },
  sniper() { gunLayer(ctx().currentTime, 'sniper', false); },
  melee() { playMelee('blunt', true); },
  explosion() { sfxExplosion(ctx().currentTime); },
  prime() {
    const t = ctx().currentTime;
    metal(t, 980, 0.08, 0.12, 0.35);
    nz(t + 0.02, 0.36, 0.16, { hp: 2200, send: 0.25 });
    // fuse sputter
    for (let i = 0; i < 5; i++) nz(t + 0.05 + i * 0.06, 0.012, 0.06, { hp: 3500, send: 0.2 });
  },
  footstep() {
    // wet tarmac heel tap: short low knock + a damp splash tick
    const t = ctx().currentTime;
    const p = pv(0.12);
    tone('sine', 110 * p, 58 * p, t, 0.06, 0.09, 0.12);
    nz(t, 0.045, 0.09, { bp: 700 * p, q: 0.9, lp: 1800, send: 0.18 });
    nz(t + 0.012, 0.03, 0.035, { hp: 2500, send: 0.2 });
  },
  hit() { playMelee('blunt', true); },
  move() {
    const t = ctx().currentTime;
    nz(t, 0.08, 0.08, { bp: 800, q: 0.8, send: 0.15 });
    tone('sine', 240, 180, t, 0.1, 0.05, 0.08, 0.01);
  },
  overwatch() {
    // weapon ready: click-clack
    const t = ctx().currentTime;
    mech(t, 0.9, 0.2);
    mech(t + 0.085, 1.05, 0.22);
    tone('sine', 160, 90, t + 0.085, 0.08, 0.1, 0.15);
  },
  overwatchAlert() {
    // tense low sting
    const t = ctx().currentTime;
    tone('sawtooth', 110, 104, t, 0.5, 0.07, 0.4, 0.02);
    tone('sawtooth', 116.5, 110, t, 0.5, 0.06, 0.4, 0.02);
    tone('sine', 55, 50, t, 0.55, 0.16, 0.2, 0.02);
    nz(t, 0.3, 0.05, { bp: 600, q: 2, send: 0.4 });
  },
  crit() {
    const t = ctx().currentTime;
    tone('sine', 72, 34, t, 0.2, 0.32, 0.2);
    metal(t + 0.008, 2300 * pv(0.08), 0.16, 0.07, 0.55);
  },
  ko() { playKoBody(ctx().currentTime); },
  heal() {
    // crisp zip / bandage wrap + warm low-mid relief tone
    const t = ctx().currentTime;
    nz(t, 0.16, 0.12, { bp: 3200, q: 1.4, sweep: 1400, send: 0.2 });
    for (let i = 0; i < 4; i++) nz(t + 0.03 + i * 0.035, 0.012, 0.05, { hp: 2800, send: 0.15 });
    tone('sine', 294, 330, t + 0.12, 0.34, 0.1, 0.3, 0.05);
    tone('sine', 440, 494, t + 0.2, 0.34, 0.07, 0.3, 0.05);
    tone('triangle', 147, 165, t + 0.12, 0.36, 0.07, 0.15, 0.05);
  },
  reload() {
    const t = ctx().currentTime;
    mech(t, 1.0, 0.16);
    mech(t + 0.12, 0.8, 0.14);
    mech(t + 0.26, 1.1, 0.18);
  },
  burn() {
    // sizzle
    const t = ctx().currentTime;
    nz(t, 0.42, 0.12, { hp: 2600, send: 0.25 });
    for (let i = 0; i < 10; i++) nz(t + Math.random() * 0.4, 0.012, 0.05 + Math.random() * 0.05, { hp: 3500, send: 0.2 });
    tone('sine', 90, 60, t, 0.3, 0.06, 0.1);
  },
  bleed() {
    // wet drip / slash
    const t = ctx().currentTime;
    nz(t, 0.07, 0.1, { bp: 1400, q: 1.2, sweep: 500, send: 0.25 });
    [0.0, 0.16].forEach((d, i) => {
      const f = (i ? 620 : 780) * pv(0.08);
      tone('sine', f, f * 2.1, t + 0.08 + d, 0.07, 0.07, 0.45, 0.004);
    });
  },
  poison() {
    // bubbling hiss
    const t = ctx().currentTime;
    nz(t, 0.45, 0.07, { hp: 3000, send: 0.25 });
    for (let i = 0; i < 6; i++) {
      const bt = t + 0.03 + i * 0.065 + Math.random() * 0.02;
      const f = 300 + Math.random() * 380;
      tone('sine', f, f * 1.9, bt, 0.05, 0.06, 0.35, 0.004);
    }
  },
  stagger() {
    // ringing dull thump
    const t = ctx().currentTime;
    tone('sine', 120, 55, t, 0.22, 0.3, 0.25);
    nz(t, 0.08, 0.14, { lp: 600, send: 0.25 });
    metal(t + 0.02, 1250, 0.6, 0.035, 0.6);
    metal(t + 0.02, 1870, 0.45, 0.02, 0.6);
  },
  blind() {
    const t = ctx().currentTime;
    nz(t, 0.05, 0.4, { hp: 1800, send: 0.5 });
    metal(t + 0.02, 3100, 0.9, 0.04, 0.6);
    tone('sine', 5200, 5000, t + 0.03, 1.1, 0.03, 0.3, 0.02);
  },
  pounce() {
    const t = ctx().currentTime;
    nz(t, 0.16, 0.16, { bp: 1400, q: 0.8, sweep: 500, send: 0.25 });
    tone('sawtooth', 180, 420, t, 0.14, 0.08, 0.15, 0.01);
    tone('sine', 110, 45, t + 0.14, 0.12, 0.28, 0.15);
  },
  maul() {
    const t = ctx().currentTime;
    tone('sawtooth', 120, 70, t, 0.22, 0.13, 0.2, 0.01);
    nz(t, 0.20, 0.10, { bp: 800, q: 1, send: 0.2 });
    playMelee('bite', true);
  },
  howl() {
    const t = ctx().currentTime;
    const c = ctx(); if (!c) return;
    const o = c.createOscillator(), g = c.createGain(), v = c.createOscillator(), vg = c.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(520, t + 0.35);
    o.frequency.exponentialRampToValueAtTime(470, t + 0.9); o.frequency.exponentialRampToValueAtTime(300, t + 1.25);
    v.frequency.value = 6; vg.gain.value = 12; v.connect(vg); vg.connect(o.frequency);
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 1.4;
    env(g, t, 0.18, 1.1, 0.22);
    o.connect(f); f.connect(g); out(g, 0.55);
    o.start(t); v.start(t); o.stop(t + 1.4); v.stop(t + 1.4);
  },
  secondwind() {
    const t = ctx().currentTime;
    nz(t, 0.35, 0.08, { bp: 500, q: 0.8, send: 0.2 });
    tone('sine', 220, 330, t + 0.2, 0.25, 0.12, 0.25, 0.05);
    tone('sine', 330, 440, t + 0.35, 0.3, 0.10, 0.25, 0.05);
  },
  win() {
    const t = ctx().currentTime;
    [523, 659, 784, 1046].forEach((f, i) => tone('triangle', f, f * 0.995, t + i * 0.11, 0.28, 0.14, 0.3, 0.01));
    tone('sine', 131, 130, t, 0.6, 0.1, 0.2, 0.02);
  },
  lose() {
    const t = ctx().currentTime;
    tone('triangle', 320, 140, t, 0.35, 0.14, 0.35, 0.01);
    tone('sine', 160, 70, t + 0.08, 0.5, 0.14, 0.3, 0.02);
    [73.4, 87.3].forEach((f) => tone('sawtooth', f, f * 0.94, t + 0.1, 0.9, 0.04, 0.5, 0.08));
  },
};

export function sfxNames() { return Object.keys(SFX); }

export function play(name) {
  if (muted) return;
  const c = live();
  if (!c) return;
  const fn = SFX[name];
  if (!fn) return;
  try { fn(); } catch {}
}

const WEAPON_SFX = {
  rook: 'revolver', ash: 'rifle', lumen: 'sniper', mica: 'sniper',
  brick: 'rifle', slab: 'smg',
  vesper: 'pistol', pact: 'pistol', pip: 'pistol', knack: 'pistol', hook: 'pistol',
  ivory: 'shotgun', marlow: 'shotgun', bruno: 'shotgun',
  sledge: 'shotgun', vigil: 'rifle', jinx: 'pistol', sable: 'pistol', reed: 'pistol',
  nile: 'melee', rill: 'melee',
};

// Debug / verification hook: reports the master chain without exposing internals elsewhere.
export function audioGraphInfo() {
  return { created: !!actx, state: actx ? actx.state : 'none', compressor: !!comp, limiter: !!limiter, reverb: !!reverb, irCached: !!irCache, irSeconds: irCache ? irCache.duration : 0, started, muted };
}

// A looping dusk groove in A minor: soft kick, hat, bass, and a sparse piano figure.
function scheduleBar(t0, bar) {
  const c = ctx(); if (!c || !musicOn) return;
  const beat = 0.5; // 120ms? 0.5s = 120 BPM eighth... 0.5s per beat = 120 BPM quarter. Use 0.46s ~ 130 BPM.
  const q = 0.46;
  const dest = musicGain;

  // kick on 1 and 3
  for (const b of [0, 2]) {
    const t = t0 + b * q;
    osc('sine', 70, t, 0.18, 0.28, dest, 0.002, 38);
    noiseBurst(t, 0.04, 0.06, 40, 200, dest);
  }
  // hats
  for (let i = 0; i < 8; i++) {
    const t = t0 + i * (q / 2);
    const peak = i % 2 === 0 ? 0.03 : 0.055;
    noiseBurst(t, 0.03, peak, 6000, 14000, dest);
  }
  // bass riff, changes every 2 bars
  const roots = [55, 55, 49, 58, 55, 55, 52, 49]; // A2, A2, G2, A#2, ...
  const root = roots[bar % roots.length];
  const bassPat = [0, 0, 7, 0, 3, 0, 7, 10];
  bassPat.forEach((st, i) => {
    if (i % 2 && (bar + i) % 5 === 0) return;
    const t = t0 + i * (q / 2);
    const f = root * Math.pow(2, st / 12);
    osc('triangle', f, t, 0.2, 0.11, dest, 0.01, f * 0.92);
    osc('sine', f / 2, t, 0.22, 0.08, dest, 0.01);
  });
  // pad chord on bar start
  const chords = [
    [220, 261.6, 329.6], // A minor-ish (A3 C4 E4)
    [196, 246.9, 293.7], // G
    [174.6, 220, 261.6], // F
    [196, 246.9, 311.1], // G add
  ];
  const ch = chords[Math.floor(bar / 2) % chords.length];
  ch.forEach((f) => osc('sine', f, t0, q * 3.6, 0.028, dest, 0.08));
  // sparse lead on bars 0, 3, 4, 7 of an 8-bar loop
  const leadBar = bar % 8;
  if (leadBar === 0 || leadBar === 3 || leadBar === 4 || leadBar === 7) {
    const notes = leadBar === 3 ? [440, 523.25, 493.88] : leadBar === 7 ? [392, 349.23] : [440, 392, 523.25, 440];
    notes.forEach((f, i) => osc('triangle', f, t0 + 0.12 + i * q * 0.7, 0.35, 0.045, dest, 0.02, f * 0.99));
  }
}

function pumpMusic() {
  if (!musicOn || muted || !actx) return;
  const c = actx;
  const q = 0.46;
  const barLen = q * 4;
  let t = musicTimer;
  // schedule a couple of bars ahead
  while (t < c.currentTime + barLen * 3) {
    const bar = Math.round(t / barLen);
    scheduleBar(t, bar);
    t += barLen;
  }
  musicTimer = t;
}

export function startMusic() {
  const c = ctx();
  if (!c || muted) return;
  if (!musicOn) {
    musicOn = true;
    musicTimer = c.currentTime + 0.05;
  }
  pumpMusic();
  if (!startMusic._iv) startMusic._iv = setInterval(pumpMusic, 700);
}

export function stopMusic() {
  musicOn = false;
  if (startMusic._iv) { clearInterval(startMusic._iv); startMusic._iv = 0; }
}

export function muteButton() {
  return `<button class="muter ${muted ? 'off' : ''}" data-act="toggleMute" title="${muted ? 'Unmute' : 'Mute'}">${uiIco(muted ? 'mute' : 'sound')}</button>`;
}

// v0.27.0: procedural UK-noir rain ambience + delayed thunder rumble (zero asset files)
let rainNode = null, rainGain = null;
export function setRainAmbience(level = 0) {
  if (!started || muted || level <= 0) {
    if (rainGain && actx) {
      try { rainGain.gain.setTargetAtTime(0.0001, actx.currentTime, 0.25); } catch {}
    }
    return;
  }
  const c = ctx();
  if (!c || c.state !== 'running') return;
  if (!rainNode) {
    const len = Math.floor(c.sampleRate * 2);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      // soft pink-ish hiss with occasional droplet crackle
      last = 0.86 * last + 0.14 * w;
      d[i] = last * 0.65 + (Math.random() < 0.0018 ? (Math.random() - 0.5) * 0.45 : 0);
    }
    const src = c.createBufferSource();
    src.buffer = buf; src.loop = true;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 1850; bp.Q.value = 0.7;
    const g = c.createGain(); g.gain.value = 0.0001;
    src.connect(bp); bp.connect(g); g.connect(sfxGain);
    src.start();
    rainNode = src; rainGain = g;
  }
  try {
    rainGain.gain.setTargetAtTime(Math.min(0.11, level * 0.085), c.currentTime, 0.35);
  } catch {}
}

export function playThunder(strength = 0.85) {
  if (muted || !started) return;
  const c = ctx(); if (!c || c.state !== 'running') return;
  const t = c.currentTime + 0.02;
  const dur = 1.7 + Math.random() * 0.6;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0, b1 = 0;
  for (let i = 0; i < len; i++) {
    const k = i / len;
    const w = Math.random() * 2 - 1;
    b0 = 0.96 * b0 + 0.04 * w;
    b1 = 0.92 * b1 + 0.08 * b0;
    const crack = k < 0.12 ? Math.sin(k / 0.12 * Math.PI) * 1.4 : 1;
    d[i] = b1 * 3.8 * crack * Math.pow(1 - k, 1.35);
  }
  const src = c.createBufferSource(); src.buffer = buf;
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(220, t); lp.frequency.exponentialRampToValueAtTime(68, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.001, t);
  g.gain.linearRampToValueAtTime(0.28 * strength, t + 0.08);
  g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  src.connect(lp); lp.connect(g); g.connect(sfxGain);
  src.start(t); src.stop(t + dur + 0.05);
}
