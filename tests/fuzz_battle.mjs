// v0.24.21 battle fuzz: plays real op / prologue setups with a mix of the AI's moves and random junk actions (wrong
// targets, unknown abilities, off-map tiles, dead units). apply() must never throw, stats must stay sane, and every
// fight must finish. Usage: node tests/fuzz_battle.mjs [rounds]
import assert from 'node:assert/strict';
import * as T from '../js/core/tactics.js';
import * as SN from '../js/core/season.js';
import * as O from '../js/core/ops.js';
import { HEROES } from '../js/core/heroes.js';
import { newGame } from '../js/core/state.js';
const ROUNDS = +process.argv[2] || 30;
let rs = +process.argv[3] || 99991; const rnd = () => ((rs = (rs * 1664525 + 1013904223) >>> 0) / 4294967296);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const T0 = Date.UTC(2026, 0, 1);
function junk(b) {
  const u = pick(b.units);
  const tgt = pick(b.units).uid;
  const abl = T.abilitiesOf(u).map((a) => a.id);
  const types = ['move', 'shot', 'strike', 'overwatch', 'hunker', 'bandage', 'shootProp', 'endTurn', 'nonsense', ...abl];
  const t = pick(types);
  const a = { type: t, uid: rnd() < 0.1 ? 'ghost' : u.uid, target: rnd() < 0.1 ? 'nobody' : tgt, mode: rnd() < 0.5 ? pick(abl.concat(['shot', 'x'])) : undefined,
    x: Math.floor(rnd() * (b.map.w + 4)) - 2, y: Math.floor(rnd() * (b.map.h + 4)) - 2 };
  return a;
}
function sane(b, ctx) {
  for (const u of b.units) {
    assert.ok(Number.isFinite(u.hp) && u.hp >= 0 && u.hp <= (u.maxHp || 999) + 0.001, `${ctx}: hp ${u.hero} ${u.hp}/${u.maxHp}`);
    assert.ok(Number.isFinite(u.ap) && u.ap >= 0, `${ctx}: ap ${u.hero} ${u.ap}`);
    assert.ok(Number.isFinite(u.x) && Number.isFinite(u.y), `${ctx}: pos`);
    if (u.ammo !== undefined) assert.ok(u.ammo >= 0, `${ctx}: ammo ${u.ammo}`);
  }
  assert.ok(['active', 'win', 'loss'].includes(b.status), `${ctx}: status ${b.status}`);
}
function play(b, ctx, junkRate) {
  let n = 0;
  while (b.status === 'active' && n++ < 1500) {
    let act = b.side === 'enemy' ? T.think(b) : T.thinkAsPlayer(b);
    if (rnd() < junkRate) act = junk(b);
    let r;
    try { r = T.apply(b, act); } catch (e) { throw new Error(`${ctx}: apply threw ${e.message} on ${JSON.stringify(act)}\n${e.stack.split('\n').slice(0, 4).join('\n')}`); }
    assert.ok(r && typeof r.ok === 'boolean', `${ctx}: apply returned ${JSON.stringify(r)}`);
    if (!r.ok) T.apply(b, { type: 'endTurn' });
    if (n % 25 === 0) sane(b, ctx);
  }
  sane(b, ctx);
  assert.notEqual(b.status, 'active', `${ctx}: fight never finished in 1500 steps (turn ${b.turn})`);
}
const ids = Object.keys(HEROES);
let fights = 0;
for (let i = 0; i < ROUNDS; i++) {
  const s = newGame(T0, 7000 + i); s.energy = { n: 10, at: T0 };
  for (const id of ids) s.heroes.owned[id] ||= { xp: 0, lv: 1 + Math.floor(rnd() * 8), stars: 1, shards: 0, perks: [], equip: {} };
  s.heroes.squad = ids.slice().sort(() => rnd() - 0.5).slice(0, 2 + Math.floor(rnd() * 3));
  s.player = s.player || {}; s.player.lv = 40; s.ops = s.ops || {}; s.ops.cleared = Object.fromEntries(O.OPS.filter((o) => o.tut).map((o) => [o.id, 1]));
  const junkRate = pick([0, 0.15, 0.4]);
  for (const op of O.OPS) {
    const r = O.startOp(s, op.id, T0, 1000 + i * 31); if (!r.ok) continue;
    play(r.battle, `op ${op.id} #${i} junk ${junkRate}`, junkRate); fights++;
  }
  for (let n = 3; n <= 5; n++) { const b = SN.startMission(s, n, 500 + i); play(b, `prologue ${n} #${i}`, junkRate); fights++; }
  const t = T.startTutorial(s, 300 + i); play(t, `tutorial #${i}`, junkRate); fights++;
}
console.log(`fuzz ok: ${fights} fights`);
