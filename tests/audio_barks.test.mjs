// v0.28.2 tests: layered combat SFX (run against a mock Web Audio graph in Node) and mid-fight barks.
import assert from 'node:assert/strict';

function mkParam(v = 0) {
  return { value: v, setValueAtTime() { return this; }, exponentialRampToValueAtTime(x) { if (!(x > 0)) throw new Error('exponentialRamp to ' + x); return this; }, linearRampToValueAtTime() { return this; }, cancelScheduledValues() { return this; }, setTargetAtTime() { return this; } };
}
function mkNode(kind, log) {
  const n = { kind, connect(d) { if (!d) throw new Error('connect to nothing'); log.links++; return d; }, disconnect() {} };
  if (kind === 'gain') n.gain = mkParam(1);
  if (kind === 'osc') { n.type = 'sine'; n.frequency = mkParam(440); n.detune = mkParam(0); n.start = (t) => { log.starts++; log.voices.push({ kind, t }); }; n.stop = () => {}; }
  if (kind === 'src') { n.buffer = null; n.loop = false; n.start = (t) => { log.starts++; log.voices.push({ kind, t }); }; n.stop = () => {}; }
  if (kind === 'filter') { n.type = 'lowpass'; n.frequency = mkParam(350); n.Q = mkParam(1); }
  if (kind === 'comp') { n.threshold = mkParam(); n.knee = mkParam(); n.ratio = mkParam(); n.attack = mkParam(); n.release = mkParam(); }
  if (kind === 'conv') { n.buffer = null; n.normalize = true; }
  return n;
}
export function installMockAudio(state = 'running') {
  const log = { starts: 0, links: 0, voices: [], buffers: 0, contexts: 0 };
  class MockAC {
    constructor() { log.contexts++; this.state = state; this.sampleRate = 44100; this.currentTime = 0; this.destination = mkNode('dest', log); }
    createGain() { return mkNode('gain', log); }
    createOscillator() { return mkNode('osc', log); }
    createBufferSource() { return mkNode('src', log); }
    createBiquadFilter() { return mkNode('filter', log); }
    createDynamicsCompressor() { log.comps = (log.comps || 0) + 1; return mkNode('comp', log); }
    createConvolver() { log.convs = (log.convs || 0) + 1; return mkNode('conv', log); }
    createBuffer(ch, len, sr) { log.buffers++; const data = Array.from({ length: ch }, () => new Float32Array(len)); return { numberOfChannels: ch, length: len, sampleRate: sr, duration: len / sr, getChannelData: (i) => data[i] }; }
    resume() { this.state = 'running'; return Promise.resolve(); }
  }
  globalThis.window = globalThis.window || {};
  globalThis.window.AudioContext = MockAC;
  return log;
}

const log = installMockAudio('running');
const A = await import('../js/ui/audio.js');
const B = await import('../js/ui/barks.js');

let pass = 0;
const test = (name, fn) => { try { fn(); pass++; console.log('ok  ', name); } catch (e) { console.error('FAIL', name, '\n', e); process.exitCode = 1; } };

test('v0.28.2 audio: master compressor + limiter and cached alley impulse response', async () => {
  assert.equal(await A.unlock(), true, 'unlock resolves running');
  const info = A.audioGraphInfo();
  assert.ok(info.compressor && info.limiter, 'compressor and limiter in master chain');
  assert.ok(info.reverb && info.irCached, 'alley convolver with cached IR');
  assert.ok(info.irSeconds > 0.5 && info.irSeconds < 1.5, 'short alley tail');
});
await new Promise((r) => setTimeout(r, 20));

test('v0.28.2 audio: every SFX name plays without throwing, and unknown names are ignored', () => {
  const names = A.sfxNames();
  for (const need of ['tap', 'click', 'footstep', 'overwatch', 'overwatchAlert', 'crit', 'ko', 'heal', 'burn', 'bleed', 'poison', 'stagger', 'blind', 'explosion', 'pistol', 'revolver', 'shotgun', 'smg', 'sniper', 'rifle', 'melee', 'reload']) {
    assert.ok(names.includes(need), 'sfx ' + need + ' exists');
  }
  for (const n of names) { const before = log.starts; A.play(n); assert.ok(log.starts > before, n + ' schedules sound'); }
  A.play('does-not-exist');
});

test('v0.28.2 audio: distinct layered gun profiles (crack + sub + action + casing + tail)', () => {
  const counts = {};
  for (const p of A.GUN_PROFILES) { const before = log.starts; A.playGunShot(p, { crit: p === 'sniper' }); counts[p] = log.starts - before; assert.ok(counts[p] >= 5, p + ' is layered (' + counts[p] + ' voices)'); }
  assert.ok(counts.smg > counts.pistol, 'SMG fires a staggered burst with shell cascade');
  for (const legacy of ['light', 'auto', 'heavy', 'shotgun']) { const before = log.starts; A.playGunShot(legacy, { burst: 1 }); assert.ok(log.starts > before, 'legacy tier ' + legacy); }
  A.playGunShot('nonsense');
  console.log('     voices per gun profile:', JSON.stringify(counts));
});

test('v0.28.2 audio: gun and melee profile pickers match the weapon catalogue', () => {
  assert.equal(A.gunProfileFor({ name: '9mm pistol', typ: 'pistol' }), 'pistol');
  assert.equal(A.gunProfileFor({ name: 'Snub revolver', typ: 'pistol' }), 'revolver');
  assert.equal(A.gunProfileFor({ name: 'Magnum', typ: 'pistol' }), 'revolver');
  assert.equal(A.gunProfileFor({ name: 'Pump shotgun', typ: 'shotgun' }), 'shotgun');
  assert.equal(A.gunProfileFor({ name: 'SMG', typ: 'rifle' }), 'smg');
  assert.equal(A.gunProfileFor({ name: 'Machine pistol', typ: 'pistol' }), 'smg');
  assert.equal(A.gunProfileFor({ name: 'LMG', typ: 'rifle' }), 'smg');
  assert.equal(A.gunProfileFor({ name: 'Long rifle', typ: 'rifle' }), 'sniper');
  assert.equal(A.gunProfileFor({ name: 'Carbine', typ: 'rifle' }), 'rifle');
  assert.equal(A.gunProfileFor({ name: 'Suppressed .22', typ: 'pistol' }), 'suppressed');
  assert.equal(A.gunProfileFor({ name: 'Carbine', typ: 'rifle' }, 'aimed'), 'sniper');
  assert.equal(A.meleeProfileFor({ name: 'Sledgehammer' }), 'blunt');
  assert.equal(A.meleeProfileFor({ name: 'Taped bat' }), 'blunt');
  assert.equal(A.meleeProfileFor({ name: 'Machete' }), 'blade');
  assert.equal(A.meleeProfileFor({ name: 'Tyre iron' }, 'backstab'), 'blade');
  assert.equal(A.meleeProfileFor({ name: 'Fists' }, 'maul'), 'bite');
  for (const k of A.MELEE_PROFILES) { const b4 = log.starts; A.playMelee(k, true); assert.ok(log.starts > b4, 'melee ' + k); A.playMelee(k, false); }
  A.playHitThud('shotgun', true, true); A.playRicochet('metal'); A.playRicochet('concrete'); A.playKo(); A.playCrit();
  A.playShoot('rook', false); A.playShoot('rook', true);
});

test('v0.28.2 audio: muted audio plays nothing and never throws', () => {
  A.setMuted(true);
  const b4 = log.starts;
  for (const n of A.sfxNames()) A.play(n);
  A.playGunShot('shotgun'); A.playMelee('blade'); A.playRicochet();
  assert.equal(log.starts, b4, 'muted plays nothing');
  A.setMuted(false);
});

test('v0.28.2 barks: 3-8 words, no emoji, no banned lore, distinct crew and enemy voices', () => {
  let n = 0;
  const all = { ...B.VOICES, ...B.GENERIC };
  for (const [id, v] of Object.entries(all)) for (const [k, list] of Object.entries(v)) for (const s of list) {
    n++;
    const w = B.wordCount(s);
    assert.ok(w >= 3 && w <= 8, id + '/' + k + ' "' + s + '" is ' + w + ' words');
    assert.ok(!/\p{Extended_Pictographic}/u.test(s), 'no emoji: ' + s);
    assert.ok(!/thaw|contraband|magic/i.test(s), 'no banned lore: ' + s);
  }
  assert.ok(n >= 350, 'bark pool expanded (' + n + ' lines)');
  for (const id of ['rook', 'sledge', 'hook', 'knack', 'grat', 'gboar', 'ghound']) assert.ok(B.VOICES[id], id + ' has a voice');
  for (const k of ['crit', 'kill', 'miss', 'hurt', 'low', 'overwatch', 'owfire', 'boom', 'heal', 'escalate', 'flank']) assert.ok(B.BARK_KINDS.includes(k), 'kind ' + k);
  assert.notDeepEqual(B.barkPool('rook', 'crit'), B.barkPool('sledge', 'crit'), 'Rook and Sledge sound different');
  assert.notDeepEqual(B.barkPool('grat', 'taunt', 'enemy'), B.barkPool('gboar', 'taunt', 'enemy'), 'Rats and Boars taunt differently');
  assert.ok(B.barkPool('lumen', 'kill').length, 'species fallback for crew without named voice');
  assert.ok(B.barkPool('whoever', 'taunt', 'enemy').length, 'generic enemy fallback');
  console.log('     bark lines:', n);
});

test('v0.28.2 barks: cooldowns stop spam, priority moments still get through, once-keys fire once', () => {
  const d = B.createBarkDirector({ rand: () => 0 });
  const pool = ['Hold the line, crew.', 'This is getting messy.'];
  assert.ok(d.pick(0, 'a', 'shoot', pool), 'first bark shows');
  assert.equal(d.pick(300, 'b', 'shoot', pool), null, 'global gap blocks quick follow-up');
  assert.equal(d.pick(2500, 'a', 'shoot', pool), null, 'same speaker waits longer');
  assert.ok(d.pick(2500, 'b', 'shoot', pool), 'another speaker can answer');
  assert.ok(d.pick(4000, 'c', 'kill', pool), 'priority kill bark cuts the gap');
  assert.ok(d.pick(9000, 'a', 'escalate', pool, 'esc2'), 'escalation once');
  assert.equal(d.pick(20000, 'b', 'escalate', pool, 'esc2'), null, 'escalation not repeated');
  const d2 = B.createBarkDirector({ rand: () => 0, globalGap: 0, speakerGap: 0 });
  const shown = [d2.pick(0, 'a', 'shoot', pool), d2.pick(10, 'b', 'shoot', pool), d2.pick(20, 'c', 'shoot', pool)].filter(Boolean).length;
  assert.equal(shown, 2, 'max two bubbles at once');
  const d3 = B.createBarkDirector({ rand: () => 0.99 });
  assert.equal(d3.pick(0, 'a', 'move', pool), null, 'routine move bark skipped by chance');
});

console.log(pass + ' audio/bark tests passed');
