// v0.24.0 Season 1 prologue, missions 3-5 (rules in js/core/season.js): story beats around each fight, a short
// hideout tour after missions 3 and 4, and Anvil joining the crew after 5.
import * as SN from '../core/season.js';
import { storyboard } from './intro.js';
import { esc, uiIco } from './fmt.js';

const K = { in: [[1.04, 0, 0], [1.22, -4, 2]], out: [[1.22, 6, 2], [1.04, 0, 0]] };
export const BEATS = {
  b3: [{ img: 'assets/intro/6-hire.webp', tag: 'Hale’s offer', cap: 'br', kb: K.in, btn: 'Hit the lab',
    lines: ['Hale pays Ice for a Helix lab hit. Too big for one wolf.', 'He sends one of his along to guard his share. I don’t do partners.'] }],
  a3: [{ img: 'assets/intro/7-rook.webp', tag: 'Two of us', cap: 'bl', kb: K.out, btn: 'Back to the hideout',
    lines: ['I took my cut in Ice. The rebel covered my back twice. Noted.', 'Word on the street: Helix put a rhino on my trail.'] }],
  b4: [{ img: 'assets/intro/5-helix.webp', tag: 'The rail yard', cap: 'br', kb: K.in, btn: 'Hit the rail yard',
    lines: ['Helix moves Ice by rail now. Guns on every car.', 'Fuel drums, cranes, long sightlines. They’ll be waiting. So will I.'] }],
  a4: [{ img: 'assets/intro/7b-ration.webp', tag: 'Anvil', cap: 'bl', kb: K.out, btn: 'Back to the hideout',
    lines: ['Every guard there wore the same patch. Anvil’s unit.', 'Hale says the rhino’s family lives on Helix Ice. He never misses a shift.'] }],
  b5: [{ img: 'assets/intro/5-helix.webp', tag: 'The depot', cap: 'br', kb: K.in,
    lines: ['Vale’s main Ice depot. Anvil holds the gate himself.', 'One way in. Through the rhino.'] },
  { img: 'assets/intro/4-slip.webp', tag: 'Anvil', cap: 'bl', kb: K.out, btn: 'Take the depot',
    lines: ['“Nothing personal, wolf. Helix pays my family’s Ice.”', '“You’re just the bill.”'] }],
  a5: [{ img: 'assets/intro/3-pact.webp', tag: 'Anvil', cap: 'bl', kb: K.in,
    lines: ['Anvil: “You had me down, wolf. Why stop?”', 'Rook, claws twitching: “Because I know what it’s like when they own you.”'] },
  { img: 'assets/intro/3-pact.webp', tag: 'Anvil joins your crew', cap: 'br', kb: K.out,
    lines: ['Anvil: “You’re slipping. Fine.”', '“Somebody’s got to keep you on two legs.”'] },
  { img: 'assets/intro/7-rook.webp', tag: 'Fang City', cap: 'bl', kb: K.out, btn: 'Back to the hideout',
    lines: ['Hale got his Ice. Vale lost a commander.', 'Now there are two of us. Helix will send more.', 'Word’s out we cracked Vale’s depot. Rival crews are already sniffing round our yard.'] }],
};

export function go(ctx, n) {
  const s = ctx.state, m = SN.nextMission(s);
  if (!m || (n && m.n !== +n)) return;
  const beat = BEATS['b' + m.n];
  storyboard(ctx, beat, { btn: beat[beat.length - 1].btn, onDone: () => launch(ctx, m.n) });
}
function launch(ctx, n) {
  const s = ctx.state, b = SN.startMission(s, n);
  if (!b) return;
  s.tactics = b; ctx.sub.tactics = null; ctx.sub.afterBattle = 'base';
  ctx.closeModal && ctx.closeModal(true);
  ctx.save(); ctx.go('tactics');
}
// a prologue fight was won (js/ui/tactics.js finish())
export function onFightEnd(ctx, b, res) {
  if (b && b.prologue && res && res.win && res.prologue) ctx.state.prologue.beat = 'a' + b.prologue;
}
// after the hideout renders: the waiting after-beat, then the tour
export function afterRender(ctx) {
  const s = ctx.state, p = s && s.prologue;
  if (!p || ctx.tab !== 'base' || s.tactics || document.querySelector('.overlay, .introsb, .ttour')) return;
  if (p.beat && BEATS[p.beat]) {
    const id = p.beat, beat = BEATS[id];
    storyboard(ctx, beat, { btn: beat[beat.length - 1].btn, onDone: () => { delete p.beat; ctx.save(); ctx.render(); } });
    return;
  }
  if (p.tour && SN.TOURS[p.tour]) tour(ctx, p.tour);
}
function tour(ctx, n) {
  const s = ctx.state, p = s.prologue, stops = SN.TOURS[n];
  let i = 0;
  const el = document.createElement('div');
  el.className = 'ttour ptour';
  const draw = () => {
    const st = stops[i], last = i === stops.length - 1;
    SN.teach(s, st.f); ctx.save();
    el.innerHTML = `<div class="ttourcap pcap" data-f="${st.f}"><div class="tiny dim">Hideout tour · ${i + 1}/${stops.length} · <span class="gold">Unlocked</span></div>
      <div class="h">${esc(st.title)}</div><div class="small">${st.text}</div>
      <div class="ttourbtns"><button class="linkbtn tiny" data-tour="skip">Skip</button><button class="btn sm red" data-tour="next">${last ? 'Got it' : 'Next ›'}</button></div></div>`;
  };
  const finish = () => { for (const st of stops) SN.teach(s, st.f); delete p.tour; el.remove(); ctx.save(); ctx.render(); };
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    const t = e.target.closest('[data-tour]');
    if (!t) return;
    if (t.dataset.tour === 'skip' || i >= stops.length - 1) return finish();
    i++; draw();
  });
  document.getElementById('app').appendChild(el);
  draw();
}

// Season progress: locked / unlocked / complete, for the Ops screen.
export function seasonCard(ctx) {
  const s = ctx.state;
  if (s.intro && s.intro.step !== 'done' && s.intro.step !== 'tour') return '';
  const d = SN.done(s);
  const rows = SN.SEASONS.map((se, si) => {
    const head = `<div class="snhead"><b class="h">${esc(se.name)}</b> <span class="tiny dim">· ${esc(se.sub)} · ${se.length} missions</span>${si === 0 ? `<span class="tiny ${d >= 5 ? 'green' : 'gold'} snprog">${Math.min(d, se.length)}/${se.length}${d >= 5 ? ' · Complete' : ''}</span>` : `<span class="tiny faint snprog">${uiIco('lock')} Locked</span>`}</div>`;
    if (si > 0) return `<div class="season locked">${head}<div class="tiny dim">${d >= 5 ? 'Coming next season.' : 'Opens after the prologue.'} ${se.length} missions.</div></div>`;
    return `<div class="season">${head}<div class="snlist">${se.missions.map((m) => {
      const st = SN.missionState(s, m.n);
      return `<div class="snrow ${st}"><span class="mn">${m.n}</span><span class="grow"><b class="tiny h">${esc(m.name)}</b><span class="tiny dim">${esc(m.teach)}</span></span>${
        st === 'complete' ? '<span class="tiny green">✓ Complete</span>' : st === 'unlocked' && m.intro ? (m.n === 1 && !s.intro ? '<button class="btn sm red" data-act="startOp" data-id="t1">Play · free</button>' : '<span class="tiny gold">Next op</span>') : st === 'unlocked' ? `<button class="btn sm red" data-act="prologueGo" data-n="${m.n}">Play · free</button>` : `<span class="tiny faint">${uiIco('lock')} Locked</span>`}</div>`;
    }).join('')}</div></div>`;
  }).join('');
  return `<div class="sect">Story</div><div class="seasons">${rows}</div>`;
}

export const actions = {
  prologueGo: (ctx, el) => go(ctx, el && el.dataset.n),
};
