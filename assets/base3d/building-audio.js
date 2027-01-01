// Original synthesized sound effects. Audio starts only after a user gesture.
const NAMES = ['wood-thunk', 'wood-creak', 'fire-ignite', 'fire-select', 'camp-settle'];
const MUTE_KEY = 'fang-city-starting-map-muted-v1';

export function createBuildingAudio(button) {
  let ctx = null;
  let master = null;
  let selectedSource = null;
  let selectedGain = null;
  let selectedUntil = 0;
  let muted = false;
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

  function stopSelectedFire(fade = 0.25) {
    if (!ctx || !selectedSource) return;
    const src = selectedSource, gain = selectedGain;
    selectedSource = null;
    selectedGain = null;
    selectedUntil = 0;
    const now = ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(0, now + fade);
    try { src.stop(now + fade + 0.01); } catch (_) {}
  }

  function playSelectedFire() {
    if (!ctx || muted || !buffers['fire-select']) return;
    stopSelectedFire(0.08);
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    src.buffer = buffers['fire-select'];
    src.loop = false;
    const now = ctx.currentTime;
    const duration = Math.min(3.0, src.buffer.duration);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.19, now + 0.12);
    gain.gain.setValueAtTime(0.19, now + Math.max(0.12, duration - 1.2));
    gain.gain.linearRampToValueAtTime(0, now + duration);
    src.connect(gain);
    gain.connect(master);
    selectedSource = src;
    selectedGain = gain;
    selectedUntil = now + duration;
    src.onended = () => {
      src.disconnect();
      gain.disconnect();
      if (selectedSource === src) {
        selectedSource = null;
        selectedGain = null;
        selectedUntil = 0;
      }
    };
    src.start(now);
    src.stop(now + duration + 0.01);
    played++;
    lastSound = 'fire-select';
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
          fetch(new URL('./sfx/' + name + '.m4a?v=3', import.meta.url))
            .then((r) => {
              if (!r.ok) throw new Error('Sound unavailable: ' + name);
              return r.arrayBuffer();
            })
            .then((data) => new Promise((resolve, reject) => ctx.decodeAudioData(data, resolve, reject)))
            .then((buffer) => {
              buffers[name] = buffer;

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

  return {
    play, playSelectedFire, stopSelectedFire, unlock,
    info() {
      return {
        state: ctx ? ctx.state : 'locked',
        muted,
        loaded: Object.keys(buffers),
        loop: false,
        selectedFire: !!(ctx && selectedSource && ctx.currentTime < selectedUntil),
        played, lastSound,
      };
    },
  };
}
