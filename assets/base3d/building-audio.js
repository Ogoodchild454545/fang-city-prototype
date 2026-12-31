// Original synthesized sound effects. Audio starts only after a user gesture.
const NAMES = ['wood-thunk', 'wood-creak', 'fire-ignite', 'fire-loop'];
const MUTE_KEY = 'fang-city-starting-map-muted-v1';

export function createBuildingAudio(button) {
  let ctx = null;
  let master = null;
  let loop = null;
  let loopGain = null;
  let muted = false;
  let fireTarget = 0;
  let lastGain = -1;
  try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch (_) {}

  const buffers = {};
  const voices = new Array(10).fill(null);
  let voiceIndex = 0;
  let played = 0;
  let lastSound = '';

  function label() {
    button.textContent = muted ? 'Sound: off' : 'Sound: on';
    button.setAttribute('aria-label', muted ? 'Turn sound on' : 'Mute sound');
    button.setAttribute('aria-pressed', muted ? 'true' : 'false');
  }
  label();

  function startLoop() {
    if (!ctx || loop || !buffers['fire-loop']) return;
    loop = ctx.createBufferSource();
    loop.buffer = buffers['fire-loop'];
    loop.loop = true;
    loopGain = ctx.createGain();
    loopGain.gain.value = 0;
    loop.connect(loopGain);
    loopGain.connect(master);
    loop.start();
  }

  function unlock() {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = muted ? 0 : 0.65;
        master.connect(ctx.destination);
        for (const name of NAMES) {
          fetch(new URL('./sfx/' + name + '.m4a?v=1', import.meta.url))
            .then((r) => {
              if (!r.ok) throw new Error('Sound unavailable: ' + name);
              return r.arrayBuffer();
            })
            .then((data) => new Promise((resolve, reject) => ctx.decodeAudioData(data, resolve, reject)))
            .then((buffer) => {
              buffers[name] = buffer;
              if (name === 'fire-loop') startLoop();
            })
            .catch((e) => console.warn(e));
        }
      }
      if (ctx.state !== 'running') {
        const p = ctx.resume();
        if (p && p.catch) p.catch(() => {});
        const silent = ctx.createBufferSource();
        silent.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
        silent.connect(ctx.destination);
        silent.onended = () => silent.disconnect();
        silent.start(0);
      }
    } catch (e) {
      console.warn('Audio could not start', e);
    }
  }

  function gesture() {
    if (ctx && ctx.state === 'running') return;
    unlock();
  }
  for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) {
    window.addEventListener(ev, gesture, { capture: true, passive: true });
  }

  button.addEventListener('click', () => {
    unlock();
    muted = !muted;
    try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (_) {}
    if (master) master.gain.setTargetAtTime(muted ? 0 : 0.65, ctx.currentTime, 0.02);
    label();
  });

  function play(name, volume = 1, rate = 1) {
    if (!ctx || muted || ctx.state !== 'running' || !buffers[name]) return;
    const old = voices[voiceIndex];
    if (old) {
      try { old.stop(); } catch (_) {}
      old.disconnect();
    }
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    src.buffer = buffers[name];
    src.playbackRate.value = rate;
    gain.gain.value = volume;
    src.connect(gain);
    gain.connect(master);
    const index = voiceIndex;
    voiceIndex = (voiceIndex + 1) % voices.length;
    voices[index] = src;
    src.onended = () => {
      src.disconnect();
      gain.disconnect();
      if (voices[index] === src) voices[index] = null;
    };
    src.start();
    played++;
    lastSound = name;
  }

  let updateClock = 0;
  function setFire(volume, dt) {
    fireTarget = volume;
    if (!loopGain || !ctx) return;
    updateClock += dt;
    if (updateClock < 0.1) return;
    updateClock = 0;
    if (Math.abs(fireTarget - lastGain) > 0.002) {
      loopGain.gain.setTargetAtTime(fireTarget, ctx.currentTime, 0.15);
      lastGain = fireTarget;
    }
  }

  return {
    play, setFire, unlock,
    info() {
      return {
        state: ctx ? ctx.state : 'locked',
        muted,
        loaded: Object.keys(buffers),
        loop: !!loop,
        fireVolume: fireTarget,
        played, lastSound,
      };
    },
  };
}
