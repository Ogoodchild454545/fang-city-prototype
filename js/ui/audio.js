import { uiIco } from './fmt.js';
// Original procedural audio. Music and SFX are synthesized with the Web Audio API;
// nothing is sampled from copyrighted tracks. Starts on the first user gesture.
const MUTE_KEY = 'fangcity.mute';

let actx = null;
let master = null;
let musicGain = null;
let sfxGain = null;
let started = false;
let muted = (typeof localStorage !== 'undefined' && localStorage.getItem(MUTE_KEY) === '1');
let musicTimer = 0;
let musicOn = false;

function ctx() {
  if (!actx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    actx = new AC();
    master = actx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(actx.destination);
    musicGain = actx.createGain(); musicGain.gain.value = 0.22; musicGain.connect(master);
    sfxGain = actx.createGain(); sfxGain.gain.value = 0.7; sfxGain.connect(master);
  }
  return actx;
}

export function isMuted() { return muted; }
export function setMuted(m) {
  muted = !!m;
  try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch {}
  if (master) {
    const c = ctx();
    master.gain.cancelScheduledValues(c.currentTime);
    master.gain.setTargetAtTime(muted ? 0 : 1, c.currentTime, 0.05);
  }
  if (!muted && started) startMusic();
}

export function toggleMute() { setMuted(!muted); return muted; }

export async function unlock() {
  const c = ctx();
  if (!c) return false;
  if (c.state === 'suspended') {
    try { await c.resume(); } catch { return false; }
  }
  if (!started) {
    started = true;
    if (!muted) startMusic();
  }
  return true;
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
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  env(g, t, atk, dur, peak);
  o.connect(g); g.connect(dest || sfxGain);
  o.start(t); o.stop(t + dur + 0.05);
}

function noiseBuf(dur) {
  const c = ctx();
  const len = Math.max(1, Math.ceil(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function noiseBurst(t, dur, peak, hp, lp, dest) {
  const c = ctx(); if (!c) return;
  const n = c.createBufferSource();
  const len = Math.max(1, Math.ceil(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  n.buffer = buf;
  const g = c.createGain();
  env(g, t, 0.004, dur, peak, 0.0001);
  let node = n;
  if (hp) { const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp; node.connect(f); node = f; }
  if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; node.connect(f); node = f; }
  node.connect(g); g.connect(dest || sfxGain);
  n.start(t); n.stop(t + dur + 0.05);
}

const SFX = {
  tap() {
    const t = ctx().currentTime;
    osc('square', 920, t, 0.035, 0.07, sfxGain, 0.002);
    osc('square', 1380, t + 0.012, 0.025, 0.04, sfxGain, 0.002);
  },
  collect() {
    const t = ctx().currentTime;
    osc('sine', 660, t, 0.09, 0.16, sfxGain, 0.004);
    osc('sine', 880, t + 0.06, 0.1, 0.14, sfxGain, 0.004);
    osc('sine', 1320, t + 0.12, 0.14, 0.12, sfxGain, 0.004);
  },
  build() {
    const t = ctx().currentTime;
    noiseBurst(t, 0.06, 0.2, 400, 1800);
    osc('triangle', 140, t, 0.12, 0.16, sfxGain, 0.002, 80);
    noiseBurst(t + 0.11, 0.05, 0.14, 600, 2000);
  },
  clear() {
    const t = ctx().currentTime;
    noiseBurst(t, 0.08, 0.18, 200, 1200);
    osc('sawtooth', 90, t, 0.16, 0.12, sfxGain, 0.002, 50);
  },
  shoot() { SFX.rifle(); },
  rifle() {
    const t = ctx().currentTime;
    noiseBurst(t, 0.07, 0.34, 1400, 7000);
    osc('square', 260, t, 0.05, 0.12, sfxGain, 0.001, 90);
    noiseBurst(t + 0.015, 0.10, 0.14, 400, 2200);
  },
  pistol() {
    const t = ctx().currentTime;
    noiseBurst(t, 0.045, 0.30, 1800, 8000);
    osc('square', 420, t, 0.032, 0.10, sfxGain, 0.001, 150);
  },
  shotgun() {
    const t = ctx().currentTime;
    noiseBurst(t, 0.14, 0.42, 350, 4500);
    osc('sawtooth', 110, t, 0.08, 0.16, sfxGain, 0.001, 48);
    noiseBurst(t + 0.03, 0.10, 0.22, 600, 2800);
  },
  melee() {
    const t = ctx().currentTime;
    noiseBurst(t, 0.06, 0.18, 200, 1800);
    osc('triangle', 280, t, 0.08, 0.12, sfxGain, 0.001, 90);
  },
  explosion() {
    const t = ctx().currentTime;
    // Layer 1: sharp high-frequency transient crack right at detonation
    noiseBurst(t, 0.048, 0.54, 1800, 6400);
    osc('square', 420, t, 0.036, 0.16, sfxGain, 0.001, 95);
    // Layer 2: deep resonant sub-bass boom (~35ms later) + rolling debris tail
    osc('sine', 82, t + 0.035, 0.46, 0.48, sfxGain, 0.004, 22);
    noiseBurst(t + 0.035, 0.48, 0.46, 35, 580);
    noiseBurst(t + 0.08, 0.28, 0.22, 160, 1600);
  },
  prime() {
    const t = ctx().currentTime;
    // Metallic puncture ping + pressurized fuel hiss
    osc('triangle', 980, t, 0.06, 0.14, sfxGain, 0.001, 340);
    noiseBurst(t + 0.02, 0.34, 0.18, 2200, 6800);
  },
  footstep() {
    const t = ctx().currentTime;
    noiseBurst(t, 0.05, 0.08, 70, 650);
    osc('sine', 85, t, 0.055, 0.035, sfxGain, 0.006, 55);
  },
  hit() {
    const t = ctx().currentTime;
    osc('triangle', 150, t, 0.1, 0.22, sfxGain, 0.001, 65);
    noiseBurst(t, 0.08, 0.20, 180, 1100);
  },
  move() {
    const t = ctx().currentTime;
    noiseBurst(t, 0.08, 0.08, 300, 1400);
    osc('sine', 240, t, 0.1, 0.05, sfxGain, 0.01, 180);
  },
  overwatch() {
    const t = ctx().currentTime;
    osc('sine', 740, t, 0.12, 0.1, sfxGain, 0.005);
    osc('sine', 1110, t + 0.08, 0.14, 0.08, sfxGain, 0.005);
  },
  // Wolf abilities
  pounce() {
    const t = ctx().currentTime;
    noiseBurst(t, 0.16, 0.16, 500, 3000);            // rush of air
    osc('sawtooth', 180, t, 0.14, 0.10, sfxGain, 0.01, 420);
    osc('triangle', 95, t + 0.14, 0.10, 0.20, sfxGain, 0.001, 50); // landing thud
  },
  maul() {
    const t = ctx().currentTime;
    osc('sawtooth', 120, t, 0.22, 0.14, sfxGain, 0.01, 70); // snarl
    noiseBurst(t, 0.20, 0.10, 300, 1400);
    noiseBurst(t + 0.16, 0.07, 0.26, 200, 2200);     // crunch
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
    o.connect(f); f.connect(g); g.connect(sfxGain);
    o.start(t); v.start(t); o.stop(t + 1.4); v.stop(t + 1.4);
  },
  secondwind() {
    const t = ctx().currentTime;
    noiseBurst(t, 0.35, 0.08, 200, 900);              // deep breath
    osc('sine', 220, t + 0.2, 0.25, 0.12, sfxGain, 0.05, 330);
    osc('sine', 330, t + 0.35, 0.3, 0.10, sfxGain, 0.05, 440);
  },
  bleed() {
    const t = ctx().currentTime;
    osc('sine', 300, t, 0.08, 0.06, sfxGain, 0.004, 180);
  },
  win() {
    const t = ctx().currentTime;
    [523, 659, 784, 1046].forEach((f, i) => osc('triangle', f, t + i * 0.11, 0.28, 0.14, sfxGain, 0.01));
  },
  lose() {
    const t = ctx().currentTime;
    osc('triangle', 320, t, 0.35, 0.14, sfxGain, 0.01, 140);
    osc('sine', 160, t + 0.08, 0.4, 0.1, sfxGain, 0.02, 80);
  },
};

export function play(name) {
  if (muted || !started) return;
  const c = ctx();
  if (!c || c.state !== 'running') return;
  const fn = SFX[name];
  if (fn) fn();
}

const WEAPON_SFX = {
  rook: 'pistol', ash: 'rifle', lumen: 'rifle', mica: 'rifle',
  brick: 'rifle', slab: 'rifle',
  vesper: 'pistol', pact: 'pistol', pip: 'pistol', knack: 'pistol', hook: 'pistol',
  ivory: 'shotgun', marlow: 'shotgun', bruno: 'shotgun',
  sledge: 'shotgun', vigil: 'rifle', jinx: 'pistol', sable: 'pistol', reed: 'pistol',
  nile: 'melee', rill: 'melee',
};

// v0.26.4 layered, pitch-varied gunfire audio: crack + whiz + fleshy thud + metallic ricochet.
function pv(pct = 0.09) { return 1 + (Math.random() * 2 - 1) * pct; }

function playCrackAt(t, tier = 'light', crit = false) {
  const c = ctx(); if (!c || muted) return;
  const p = pv(tier === 'auto' ? 0.11 : 0.09);
  const f = pv(0.10);
  const boost = crit ? 1.18 : 1;
  if (tier === 'shotgun') {
    // Thunderous booming double-stage blast
    noiseBurst(t, 0.17, 0.46 * boost, 260 * f, 4400 * f);
    osc('sawtooth', 112 * p, t, 0.11, 0.22 * boost, sfxGain, 0.001, 36 * p);
    osc('sine', 68 * p, t, 0.16, 0.24 * boost, sfxGain, 0.001, 28 * p);
    noiseBurst(t + 0.035, 0.13, 0.24 * boost, 480 * f, 2600 * f);
  } else if (tier === 'heavy') {
    // Deep booming rifle/sniper crack + supersonic whip + tail
    noiseBurst(t, 0.11, 0.42 * boost, 900 * f, 7200 * f);
    osc('sawtooth', 175 * p, t, 0.085, 0.20 * boost, sfxGain, 0.001, 46 * p);
    osc('sine', 82 * p, t, 0.14, 0.20 * boost, sfxGain, 0.001, 32 * p);
    noiseBurst(t + 0.028, 0.14, 0.18 * boost, 320 * f, 1900 * f);
  } else if (tier === 'auto') {
    // Tight punchy rhythmic pop with wider per-round pitch variance
    noiseBurst(t, 0.055, 0.31 * boost, 1500 * f, 7600 * f);
    osc('square', 330 * p, t, 0.036, 0.11 * boost, sfxGain, 0.001, 115 * p);
  } else {
    // Crisp pistol/revolver snap
    noiseBurst(t, 0.052, 0.33 * boost, 1700 * f, 8200 * f);
    osc('square', 410 * p, t, 0.038, 0.12 * boost, sfxGain, 0.001, 135 * p);
    noiseBurst(t + 0.012, 0.06, 0.11 * boost, 520 * f, 2400 * f);
  }
}

export function playGunShot(tier = 'light', opts = {}) {
  if (muted) return;
  const c = ctx(); if (!c) return;
  const now = c.currentTime;
  const burst = Math.max(1, opts.burst || 1);
  const gap = (opts.gapMs || 55) / 1000;
  for (let i = 0; i < burst; i++) {
    playCrackAt(now + i * gap, tier, !!opts.crit && i === 0);
  }
  // Faint bullet whiz as rounds streak across
  const wt = now + 0.025;
  const wf = pv(0.12);
  const n = c.createBufferSource();
  n.buffer = noiseBuf(0.11);
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 3.2;
  bp.frequency.setValueAtTime((tier === 'heavy' ? 3200 : 2500) * wf, wt);
  bp.frequency.exponentialRampToValueAtTime(950 * wf, wt + 0.095);
  const g = c.createGain();
  env(g, wt, 0.012, 0.085, tier === 'shotgun' ? 0.11 : 0.075);
  n.connect(bp); bp.connect(g); g.connect(sfxGain);
  n.start(wt); n.stop(wt + 0.12);
}

export function playHitThud(tier = 'light', crit = false, ko = false) {
  if (muted) return;
  const c = ctx(); if (!c) return;
  const t = c.currentTime;
  const p = pv(0.10);
  const f = pv(0.11);
  const heavy = tier === 'shotgun' || tier === 'heavy' || crit || ko;
  // Meaty fleshy thud + muffled wet slap
  osc('triangle', (heavy ? 125 : 155) * p, t, heavy ? 0.13 : 0.095, heavy ? 0.28 : 0.21, sfxGain, 0.001, (heavy ? 42 : 60) * p);
  noiseBurst(t, heavy ? 0.10 : 0.07, heavy ? 0.26 : 0.18, 120 * f, (heavy ? 880 : 1050) * f);
  if (crit || ko) {
    osc('sine', 74 * p, t, 0.15, 0.24, sfxGain, 0.001, 30 * p);
  }
}

export function playRicochet() {
  if (muted) return;
  const c = ctx(); if (!c) return;
  const t = c.currentTime;
  const p = pv(0.14);
  // Crisp metallic ping + spark hiss
  osc('sine', 1920 * p, t, 0.14, 0.12, sfxGain, 0.002, 1080 * p);
  osc('triangle', 2640 * p, t + 0.006, 0.09, 0.06, sfxGain, 0.002, 1540 * p);
  noiseBurst(t, 0.045, 0.14, 2400 * p, 7800 * p);
}

export function playShoot(hero, melee) {
  play(melee ? 'melee' : (WEAPON_SFX[hero] || 'rifle'));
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
