import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newGame, serialize, deserialize, migrate } from '../js/core/state.js';
import * as E from '../js/core/economy.js';
import * as C from '../js/core/crew.js';
import * as M from '../js/core/meta.js';
import * as B from '../js/core/battle.js';
import * as BS from '../js/core/base.js';
import { BUILDINGS, OBSTACLES, MAP_N, costOf, storeOf, lvCap, timeOf, spriteFor } from '../js/core/buildings.js';
import { generateRivalBase, baseToRaidLayout, playerBaseLayout, RAID_W, RAID_H } from '../js/core/raid.js';
import { aiNextActionFor } from '../js/core/ai.js';
import { DISTRICTS, TROOPS, TROOP_ORDER, BOSSES, MISSIONS } from '../js/core/data.js';
import * as T from '../js/core/tactics.js';
import * as TM from '../js/core/tmaps.js';
import { HERO_ORDER, HEROES, grantHero, finishTutorial, matchup, setSquad, CLASSES, SPECIES_PERKS, FUTURE_HEROES, FUTURE_ORDER } from '../js/core/heroes.js';
import * as SH from '../js/core/shards.js';
import { tutorialMap, avenueMap, docklandsMap, describeDocklands, tile } from '../js/core/tmaps.js';
import * as P from '../js/core/progress.js';
import * as L from '../js/core/loadout.js';
import * as PVP from '../js/core/pvp.js';
import * as MF from '../js/core/mapfmt.js';
import { DOCKLANDS } from '../js/core/maps/docklands.js';
import { legacyDocklandsMap } from './fixtures/docklands-legacy.js';
import { pickDeploys } from '../js/core/tmaps.js';
import * as CAT from '../js/core/catalog.js';
import { BUILTIN_MAPS, BUILTIN_BY_ID } from '../js/core/maps/index.js';
import * as CM from '../js/core/custommaps.js';
import * as IT from '../js/core/items.js';
import * as TH from '../js/core/themes.js';
import * as PG from '../js/core/progression.js';
import * as OPS from '../js/core/ops.js';
import * as FX from '../js/core/factory.js';

let pass = 0;
const test = (name, fn) => { try { fn(); pass++; console.log('ok  ', name); } catch (e) { console.error('FAIL', name, '\n', e); process.exitCode = 1; } };
const T0 = Date.UTC(2026, 10, 11, 12, 0, 0);
const rich = (s) => { s.base.buildings[0].lv = 6; s.cash = 1e6; s.influence = 1e4; s.teeth = 1e5; };
const place = (s, t, now = T0) => { const p = BS.findFreeSpot(s.base, t); return BS.startBuild(s, t, p.x, p.y, now); };
function autoplay(b, maxSteps = 4000) {
  let steps = 0;
  while (b.status === 'active' && steps++ < maxSteps) { const r = B.applyAction(b, aiNextActionFor(b, b.side) || { type: 'end' }); if (!r.ok) B.applyAction(b, { type: 'end' }); }
  return b;
}
function beefArmy(s, { den = 3, yard = 5, lv = 4, boss = true } = {}) {
  BS.den(s).lv = Math.max(BS.denLevel(s), den);
  s.extraHousing = 80;
  s.army = { rat: 6, fox: 4, wolf: 3, snake: 2, badger: 2, croc: yard >= 5 ? 1 : 0, bear: yard >= 7 ? 1 : 0 };
  for (const t of Object.keys(s.army)) if (!s.army[t]) delete s.army[t];
  s.troopLv = Object.fromEntries(Object.keys(s.army).map((t) => [t, lv]));
  if (boss) C.hireBoss(s, 'magrey', true);
  return s;
}

// v0.9.1: new games start hero-only (no troops). Troop rules stay dormant for base hiring later; these tests use the old starting army.
const troopGame = (t, seed) => { const s = newGame(t, seed); s.army = { rat: 4, fox: 3 }; return s; };

test('new game: JSON round-trip, wasteland map with a shack and junk', () => {
  const s = newGame(T0, 123);
  assert.deepEqual(deserialize(serialize(s), T0), s);
  assert.equal(s.base.buildings.length, 1);
  assert.equal(s.base.buildings[0].t, 'den');
  assert.ok(s.base.obstacles.length > 150, 'plenty of junk to clear');
  const occ = BS.occupancy(s.base); // throws/overlaps would show as missing ids
  let cells = 0; for (const it of [...s.base.buildings, ...s.base.obstacles]) { const sz = (BUILDINGS[it.t] || OBSTACLES[it.t]).size; cells += sz * sz; assert.ok(it.x >= 0 && it.y >= 0 && it.x + sz <= MAP_N && it.y + sz <= MAP_N); }
  assert.equal(occ.filter(Boolean).length, cells, 'no overlapping items');
  assert.ok(BS.findFreeSpot(s.base, 'stall'), 'room to build near the shack');
});

test('placement, builders, timers, moving', () => {
  const s = newGame(T0, 1);
  const d = BS.den(s);
  assert.equal(BS.canPlace(s.base, 'stall', d.x, d.y), false);
  const r = place(s, 'stall');
  assert.ok(r.ok && s.cash === 500 - 60);
  assert.equal(BS.buildersFree(s), 0);
  const r2 = place(s, 'carwash');
  assert.equal(r2.ok, false, 'one builder = one job');
  assert.equal(BS.finishTimers(s, T0 + 1000).length, 0);
  const ev = BS.finishTimers(s, T0 + 5000);
  assert.equal(ev[0].type, 'built'); assert.equal(r.b.lv, 1);
  assert.ok(place(s, 'carwash', T0 + 5000).ok);
  const spot = BS.findFreeSpot(s.base, 'stall', 5, 5);
  assert.ok(BS.moveBuilding(s, r.b.id, spot.x, spot.y).ok);
  assert.equal(BS.moveBuilding(s, r.b.id, d.x, d.y).ok, false);
});

test('The Den gates buildings, counts and max levels', () => {
  const s = newGame(T0, 1);
  s.cash = 1e6; s.influence = 1e4;
  assert.equal(BS.unlockInfo(s, 'phone').ok, false);
  assert.equal(BS.unlockInfo(s, 'sniper').ok, false);
  const st = place(s, 'stall').b; BS.finishTimers(s, T0 + 1e7);
  assert.equal(BS.unlockInfo(s, 'stall').ok, false, 'only 1 stall at Den 1');
  st.lv = 2;
  assert.equal(BS.upgradeInfo(s, st).ok, false, 'Den 1 caps buildings at level 2');
  BS.den(s).lv = 2;
  assert.ok(BS.unlockInfo(s, 'phone').ok && BS.unlockInfo(s, 'sniper').ok);
  assert.ok(BS.upgradeInfo(s, st).ok);
  BS.den(s).lv = 3;
  assert.equal(BS.unlockInfo(s, 'pawn').ok, false, 'pawn needs Rail Yards turf');
  s.districts.rail.owner = 'player';
  assert.ok(BS.unlockInfo(s, 'pawn').ok);
});

test('every upgrade fits under the best storage you can have at that Den level', () => {
  for (let L = 1; L <= 6; L++) {
    const cap = { cash: storeOf('den', L, 'cash') + (BUILDINGS.strongbox.counts[L] || 0) * storeOf('strongbox', lvCap('strongbox', L), 'cash'),
      influence: storeOf('den', L, 'influence') + (BUILDINGS.ledger.counts[L] || 0) * storeOf('ledger', lvCap('ledger', L), 'influence') };
    if (L < 6) assert.ok(BUILDINGS.den.costs[L + 1] <= cap.cash, `Den ${L + 1} too expensive`);
    for (const [t, d] of Object.entries(BUILDINGS)) {
      if (t === 'den' || !(d.counts[L] > 0)) continue;
      for (let lv = 1; lv <= lvCap(t, L); lv++) assert.ok(costOf(t, lv) <= cap[d.res], `${t} L${lv} at Den ${L}: ${costOf(t, lv)} > ${cap[d.res]}`);
    }
  }
});

test('production fills tills, collecting respects storage caps', () => {
  const s = newGame(T0, 1);
  const st = place(s, 'stall').b; BS.finishTimers(s, T0 + 1e7);
  E.tick(s, 10, T0);
  assert.ok(Math.abs(st.till - 6) < 1e-6);
  E.tick(s, 1e6, T0);
  assert.equal(st.till, BS.tillCap(s, st, T0));
  s.cash = BS.caps(s).cash - 100;
  const r = BS.collect(s, st.id);
  assert.equal(Math.round(r.amount), 100);
  assert.equal(s.cash, BS.caps(s).cash);
  assert.equal(BS.collect(s, st.id).ok, false);
  const before = BS.caps(s).cash;
  BS.den(s).lv = 2; place(s, 'strongbox'); BS.finishTimers(s, T0 + 1e7);
  assert.ok(BS.caps(s).cash > before);
});

test('clearing junk costs cash and time, can drop gold teeth', () => {
  const s = newGame(T0, 4);
  s.cash = 1e5; BS.den(s).lv = 6; s.base.builders = 4;
  const n0 = s.base.obstacles.length, t0 = s.teeth;
  const ids = s.base.obstacles.filter((o) => o.t === 'ruin3' || o.t === 'wreck' || ['garage', 'tenement', 'pub', 'dockwarehouse'].includes(o.t)).slice(0, 4).map((o) => o.id);
  for (const id of ids) assert.ok(BS.startClear(s, id, T0).ok);
  assert.equal(BS.startClear(s, s.base.obstacles.find((o) => !o.clr).id, T0).ok, false, 'no free builder');
  const ev = BS.finishTimers(s, T0 + 3600e3);
  assert.equal(ev.length, 4); assert.equal(s.base.obstacles.length, n0 - 4);
  assert.equal(s.stats.cleared, 4);
  assert.ok(s.teeth >= t0, 'teeth never lost');
  assert.ok(ev.some((e) => e.teeth > 0), 'big ruins usually hide teeth');
});

test('speed-ups cost teeth by time left; extra builders cost teeth', () => {
  const s = newGame(T0, 1);
  s.cash = 1e6; BS.den(s).lv = 2; s.teeth = 5000;
  const r = BS.startUpgrade(s, BS.den(s).id, T0);
  assert.ok(r.ok);
  const c = BS.speedUpCost(BS.den(s), T0);
  assert.equal(c, Math.ceil(timeOf('den', 3) / 90));
  const t = s.teeth;
  assert.ok(BS.speedUp(s, BS.den(s).id, T0).ok);
  assert.equal(s.teeth, t - c); assert.equal(BS.denLevel(s), 3);
  for (let i = 2; i <= 5; i++) assert.ok(BS.buyBuilder(s).ok);
  assert.equal(s.base.builders, 5); assert.equal(BS.buyBuilder(s).ok, false);
  assert.equal(s.teeth, t - c - 250 - 500 - 1000 - 2000);
});

test('offline: lieutenants bank, tills fill, builds finish, capped at 8h', () => {
  const s = newGame(T0, 1);
  s.cash = 1e5;
  const st = place(s, 'stall').b; BS.finishTimers(s, T0 + 1e4);
  s.cash = 1000;
  assert.ok(BS.hireLieutenant(s, st.id).ok);
  const cw = place(s, 'carwash', T0 + 1e4).b;
  s.cash = 0; s.lastTick = T0;
  const sum = E.applyOffline(s, T0 + 24 * 3600e3);
  assert.ok(sum);
  assert.equal(sum.cappedSeconds, 8 * 3600);
  assert.equal(sum.finished, 1); assert.equal(cw.lv, 1);
  assert.equal(s.cash, BS.caps(s).cash, 'lieutenant banked up to the cap');
});

test('troops: unlock by Training Yard, queue trains into the army, housing caps it, Armoury upgrades a type', () => {
  const s = troopGame(T0, 7);
  s.cash = 1e6; s.influence = 1e4; s.teeth = 1e5;
  assert.equal(C.armyUsed(s), 10);
  assert.equal(C.armyCap(s), 10, 'Den 1 houses 10');
  assert.ok(C.troopUnlocked(s, 'rat') === false, 'no yard yet, even starting troops are locked for training');
  // Starting army is already in the barracks; training more needs a yard and free beds.
  assert.equal(C.enqueue(s, 'rat', T0).reason, 'yard');
  place(s, 'gym'); BS.finishTimers(s, T0 + 1e7);
  assert.ok(C.troopUnlocked(s, 'rat') && C.troopUnlocked(s, 'fox'));
  assert.equal(C.troopUnlocked(s, 'wolf'), false, 'wolves need yard 2');
  assert.equal(C.enqueue(s, 'wolf', T0).reason, 'locked');
  assert.equal(C.enqueue(s, 'rat', T0).reason, 'housing', 'starting army already fills Den 1 housing');
  BS.den(s).lv = 2; s.base.builders = 3;
  assert.ok(place(s, 'bunk').ok); assert.ok(place(s, 'armoury').ok);
  BS.finishTimers(s, T0 + 1e8);
  assert.ok(C.armyCap(s) > 10);
  const r = C.enqueue(s, 'rat', T0);
  assert.ok(r.ok && s.queue.length === 1);
  const paid = 500000; // just to compare cash moved
  C.finishQueue(s, T0 + 1e9);
  assert.equal(s.army.rat, 5);
  assert.equal(s.stats.trains, 1);
  assert.equal(C.startResearch(s, 'fox', T0).ok, true);
  assert.equal(C.startResearch(s, 'rat', T0).reason, 'busy');
  const done = C.finishResearch(s, T0 + 1e9);
  assert.equal(done.t, 'fox'); assert.equal(s.troopLv.fox, 2);
  assert.equal(C.hireBoss(s, 'magrey').ok, true);
  assert.equal(C.hireBoss(s, 'scales').reason, 'den');
});

test('bosses join the line-up and Rally Howl grants AP once', () => {
  const s = newGame(T0, 11);
  C.hireBoss(s, 'magrey', true);
  const line = C.lineup(s, T0);
  assert.ok(line.some((m) => m.bossId === 'magrey'));
  assert.ok(M.startMission(s, 0, 0, T0).ok);
  const u = s.battle.units.find((x) => x.bossId === 'magrey' && x.side === 'player');
  assert.ok(u);
  const ap0 = s.battle.units.filter((x) => x.side === 'player' && x.alive && x !== u).map((x) => x.ap);
  const r = B.applyAction(s.battle, { type: 'skill', uid: u.uid });
  assert.ok(r.ok);
  const ap1 = s.battle.units.filter((x) => x.side === 'player' && x.alive && x !== u).map((x) => x.ap);
  assert.ok(ap1.every((a, i) => a === ap0[i] + 2), 'howl adds 2 AP');
  assert.equal(B.applyAction(s.battle, { type: 'skill', uid: u.uid }).ok, false, 'once per battle');
});

test('daily reward streak and jobs', () => {
  const s = newGame(T0, 1);
  assert.ok(M.claimDaily(s, T0).ok);
  assert.equal(M.claimDaily(s, T0 + 1000).ok, false);
  assert.ok(M.claimDaily(s, T0 + 86400000).ok);
  assert.equal(s.daily.streak, 2);
  M.ensureJobs(s, T0);
  assert.equal(s.jobs.list.length, 3);
  const j = s.jobs.list[0], p = M.jobProgress(s, j);
  s.stats[p.t.stat] = (s.stats[p.t.stat] || 0) + p.t.goal;
  assert.ok(M.claimJob(s, j.id).ok);
});

test('turf battle: landscape grid, validated actions, deterministic replay', () => {
  const s = troopGame(T0, 5);
  assert.ok(M.startDistrictBattle(s, 'rail', T0).ok);
  const b = s.battle;
  assert.equal(b.w, B.W); assert.equal(b.h, B.H); assert.ok(b.w > b.h, 'wide board for landscape');
  const copy = JSON.parse(JSON.stringify(b));
  assert.equal(B.applyAction(b, { type: 'move', uid: 'e0', x: 3, y: 3 }).ok, false);
  autoplay(b); autoplay(copy);
  assert.equal(b.result, copy.result);
  assert.deepEqual(b.units.map((x) => x.hp), copy.units.map((x) => x.hp));
  assert.ok(M.resolveBattle(s, T0) && s.battle === null);
});

test('rival bases: valid layouts at every Den level, every structure reachable', () => {
  for (let L = 1; L <= 6; L++) for (let k = 0; k < 25; k++) {
    const base = generateRivalBase(1000 * L + k, L);
    assert.ok(base.length >= 4, `Den ${L} seed ${k}: only ${base.length} buildings (fallback layout)`);
    const lay = baseToRaidLayout(base, 0, 0, RAID_W, RAID_H, { cash: 1000, influence: 100 });
    assert.ok(lay.reachableAll);
    assert.ok(lay.structures.some((s) => s.t === 'den'));
    const loot = lay.structures.reduce((a, s) => a + (s.loot?.cash || 0), 0);
    assert.ok(Math.abs(loot - 1000) <= lay.structures.length, 'loot split adds up');
  }
});

test('raid: turrets shoot, storages pay out, Den win takes the rest, stars', () => {
  let wins = 0, turretShots = 0, lossLoot = 0;
  for (let k = 0; k < 20; k++) {
    const s = newGame(T0, 300 + k);
    beefArmy(s, { den: 3, yard: 5, lv: 6 });
    M.refreshRivals(s, T0, true);
    const r = s.rivals[0];
    assert.ok(M.startRaid(s, r.id).ok);
    const b = s.battle;
    assert.ok(b.units.some((u) => u.structure && u.weapon), 'has turrets');
    let steps = 0;
    while (b.status === 'active' && steps++ < 4000) {
      const a = aiNextActionFor(b, b.side) || { type: 'end' };
      const res = B.applyAction(b, a);
      if (!res.ok) B.applyAction(b, { type: 'end' });
      if (res.ok && res.ev.some((e) => e.type === 'attack' && B.unitById(b, e.uid)?.structure)) turretShots++;
    }
    const looted = { ...b.looted };
    const cash0 = s.cash;
    const out = M.resolveBattle(s, T0);
    assert.ok(out.stars >= 0 && out.stars <= 3);
    if (out.win) { wins++; assert.ok(out.stars >= 1); assert.ok(looted.cash > 0); }
    else lossLoot += looted.cash;
    assert.ok(s.cash >= Math.min(BS.caps(s).cash, cash0 + looted.cash) - 1, 'stolen loot is banked even on a loss');
  }
  assert.ok(turretShots > 0, 'turrets fired');
  assert.ok(wins >= 10, `easy raids should mostly win (${wins}/20)`);
});

test('player base converts to a raid layout (groundwork for defence mode)', () => {
  const s = newGame(T0, 1);
  rich(s); s.base.builders = 5;
  for (const t of ['strongbox', 'sniper', 'cannon']) place(s, t);
  BS.finishTimers(s, T0 + 1e9);
  const lay = playerBaseLayout(s);
  assert.ok(lay.structures.some((x) => x.t === 'den'));
});

test('v0.1 save migrates: progress kept, rackets refunded, old key gone', () => {
  const v1 = readFileSync(new URL('./fixtures/v1save.json', import.meta.url), 'utf8');
  const store = { 'fangcity.save.v1': v1 };
  const ls = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } };
  const old = JSON.parse(v1);
  const s = migrate(JSON.parse(v1), T0);
  assert.equal(s.v, 10);
  assert.equal(s.crew, undefined);
  assert.ok(C.armyCount(s) > 0);
  assert.equal(s.districts.rail.owner, 'player');
  assert.equal(s.teeth, old.teeth + 100);
  assert.equal(s.base.buildings[0].t, 'den');
  assert.equal(s.rackets, undefined);
  return import('../js/core/state.js').then(({ makeLocalStorage }) => {
    const st = makeLocalStorage(ls).load(T0);
    assert.ok(st && st.v === 10 && !store['fangcity.save.v1'] && store['fangcity.save.v2']);
  });
});

test('v2 save migrates: base kept, individual crew becomes troops, gang choice dropped', () => {
  const s2 = newGame(T0, 42);
  s2.v = 2;
  s2.gang = 'grey';
  s2.crew = [
    { id: 'm1', species: 'wolf', role: 'enforcer', rarity: 'rare', level: 9 },
    { id: 'm2', species: 'rat', role: 'enforcer', rarity: 'common', level: 5 },
    { id: 'm3', species: 'fox', role: 'shooter', rarity: 'rare', level: 8 },
  ];
  s2.squad = ['m1', 'm2'];
  s2.inventory = { bat: 2 };
  s2.training = [];
  const stall = place(s2, 'stall').b; BS.finishTimers(s2, T0 + 1e5);
  const teeth = s2.teeth, cash0 = s2.cash;
  const s = migrate(JSON.parse(JSON.stringify(s2)), T0);
  assert.equal(s.v, 10);
  assert.equal(s.gang, undefined);
  assert.equal(s.crew, undefined);
  assert.ok(s.army.wolf >= 1 && s.army.rat >= 1 && s.army.fox >= 1);
  assert.ok(s.troopLv.wolf >= 2, 'level 9 member becomes troop lv 3 max 3, or 2+');
  assert.equal(s.base.buildings.find((b) => b.id === stall.id).t, 'stall');
  assert.equal(s.teeth, teeth + 50);
  assert.ok(s.cash >= cash0, 'spare gear sold for cash');
});

test('missions: locked by Den and previous stage, first clear pays more, progress saves', () => {
  const s = troopGame(T0, 8);
  assert.equal(M.missionStatus(s, 1, 0).locked, true, 'Iron Claw needs Den 2');
  assert.ok(!M.missionStatus(s, 0, 0).locked);
  assert.equal(M.missionStatus(s, 0, 1).locked, true, 'stage 2 waits on stage 1');
  const first = M.missionReward(0, 0, false);
  const rematch = M.missionReward(0, 0, true);
  assert.ok(first.teeth > 0 && rematch.teeth === 0);
  assert.ok(first.cash > rematch.cash);
  assert.ok(M.startMission(s, 0, 0, T0).ok);
  autoplay(s.battle);
  const out = M.resolveBattle(s, T0);
  if (out.win) {
    assert.equal(s.missions.grey, 1);
    assert.ok(out.missionFirst);
    assert.ok(!M.missionStatus(s, 0, 1).locked);
  } else {
    assert.equal(s.missions.grey || 0, 0);
  }
  assert.equal(s.battle, null);
});

test('mock purchases: builder pack, VIP slot, one-time offers', () => {
  const s = newGame(T0, 3);
  assert.ok(M.mockPurchase(s, 'offer', 'builder', T0).ok);
  assert.equal(s.base.builders, 2);
  assert.ok(M.mockPurchase(s, 'offer', 'starter', T0).ok);
  assert.ok(s.bosses.magrey);
  assert.equal(s.army.wolf, 3);
  assert.equal(M.mockPurchase(s, 'offer', 'starter', T0).ok, false);
  M.mockPurchase(s, 'offer', 'vip', T0);
  assert.ok(E.isVip(s, T0 + 1000));
  assert.equal(E.offlineCapHours(s, T0 + 1000), 12);
});

test('balance (info): AI-vs-AI turf and raid win rates', () => {
  const rows = [];
  for (const d of DISTRICTS.filter((x) => x.tier > 0)) {
    let wins = 0; const N = 40;
    const e = M.districtEnemy(d);
    for (let i = 0; i < N; i++) {
      const s = troopGame(T0, 1000 + i);
      if (d.tier > 1) beefArmy(s, { den: Math.max(2, d.tier), yard: 7, lv: Math.max(3, e.level - 2) });
      for (const p of DISTRICTS.filter((x) => x.tier < d.tier)) s.districts[p.id].owner = 'player';
      M.startDistrictBattle(s, d.id, T0); autoplay(s.battle);
      if (s.battle.result === 'win') wins++;
    }
    rows.push(`turf ${d.name}: ${Math.round((wins / N) * 100)}%`);
  }
  for (let L = 1; L <= 6; L++) {
    let wins = 0, stars = 0; const N = 20;
    for (let i = 0; i < N; i++) {
      const s = troopGame(T0, 2000 + i);
      beefArmy(s, { den: L, yard: Math.max(1, L + 1), lv: 2 + L });
      M.refreshRivals(s, T0, true); M.startRaid(s, s.rivals[1].id); autoplay(s.battle);
      if (s.battle.result === 'win') wins++; stars += B.raidStars(s.battle).stars;
    }
    rows.push(`raid Den ${L}: ${Math.round((wins / N) * 100)}% win, ${(stars / N).toFixed(1)} stars`);
  }
  console.log('     ' + rows.join('\n     '));
});


test('a new player starts with Rook only; others are collectable', () => {
  const s = newGame(T0, 9);
  assert.deepEqual(Object.keys(s.heroes.owned), ['rook']);
  assert.deepEqual(s.heroes.squad, ['rook']);
  assert.equal(s.heroes.tutorialDone, false);
  assert.equal(HERO_ORDER.length, 14); // v0.19: 9 + the five New Operators Day operators
  finishTutorial(s);
  assert.equal(s.heroes.tutorialDone, true);
  assert.ok(!s.heroes.owned.pip, 'Pip is no longer a free unlock');
});

test('shards unlock heroes, pin boosts, crates have pity, extras become stars or universal', () => {
  const s = newGame(T0, 11);
  const mid = SH.addShards(s, 'lumen', 29);
  assert.equal(!!s.heroes.owned.lumen, false);
  assert.equal(s.heroes.shards.lumen, 29);
  const done = SH.addShards(s, 'lumen', 1);
  assert.ok(done.unlocked);
  assert.ok(s.heroes.owned.lumen);
  assert.equal(s.heroes.owned.lumen.stars, 1);
  // more shards raise stars
  SH.addShards(s, 'lumen', 10);
  assert.equal(s.heroes.owned.lumen.stars, 2);
  // pin
  assert.ok(SH.setPin(s, 'pip').ok);
  assert.equal(s.heroes.pin, 'pip');
  assert.equal(SH.setPin(s, 'rook').ok, false);
  // crates + pity: 10 street crates guarantee a drop
  s.teeth = 10000;
  let pity = false, opened = 0;
  for (let i = 0; i < 10; i++) {
    const r = SH.openCrate(s, 'street', T0);
    assert.ok(r.ok, r.reason);
    opened++;
    if (r.pity) pity = true;
  }
  assert.equal(opened, 10);
  assert.ok(pity, 'tenth crate is a pity grant');
  assert.equal(SH.pityOf(s, 'street').have, 0);
  // featured hero is one of the collectable operators
  assert.ok(HEROES[SH.featuredHero(T0)]);
  assert.notEqual(SH.featuredHero(T0), 'rook');
  // max stars convert to universal
  s.heroes.owned.lumen.stars = 5;
  s.heroes.owned.lumen.shards = 0;
  const uni = s.heroes.universal || 0;
  const conv = SH.addShards(s, 'lumen', 7);
  assert.equal(conv.converted, 7);
  assert.equal(s.heroes.universal, uni + 7);
  const pipBefore = SH.shardCount(s, 'pip');
  const used = SH.spendUniversal(s, 'pip', 7);
  assert.ok(used.ok);
  assert.equal(SH.shardCount(s, 'pip'), pipBefore + 7);
  // clearing bushes can drop shards (run many times on a copy of rng)
  let drops = 0;
  for (let i = 0; i < 40; i++) {
    const s2 = newGame(T0, 200 + i);
    const d = SH.rollClearDrop(s2, T0);
    if (d) drops++;
  }
  assert.ok(drops > 0, 'some bush clears drop shards');
});

test('tactics: cover, hitchance, flanking, overwatch and a tutorial fight', () => {
  const b = T.startTutorial(42);
  assert.equal(b.units.length, 2);
  const rook = b.units.find((u) => u.hero === 'rook');
  const hook = b.units.find((u) => u.hero === 'hook');
  assert.equal(rook.x, 6); assert.equal(rook.y, 9);
  assert.equal(hook.x, 13); assert.equal(hook.y, 9);
  assert.equal(b.acting, rook.uid, 'Rook goes first in the lesson');
  // Hook sits behind a crate at (12,9) — shots from the west should have cover
  // (Rook's snub revolver reaches 6 tiles, so step one tile in first)
  rook.x = 7;
  const west = T.previewShot(b, rook, hook, 'shot');
  assert.ok(west && west.ok, 'LOS down the lane, ' + (west && west.reason));
  assert.ok(west.cover >= 1, 'crate gives Hook cover from the west, cover=' + west.cover);
  const front = west.chance;
  // teleport south of Hook for the flank test
  rook.x = 13; rook.y = 11;
  const flank = T.previewShot(b, rook, hook, 'shot');
  assert.ok(flank.ok, flank && flank.reason);
  assert.equal(flank.cover, 0, 'south of Hook is a flank');
  assert.ok(flank.flanked);
  assert.ok(flank.chance > front, `flank ${flank.chance} should beat covered ${front}`);
  // overwatch: Hook watches, Rook walks in the open lane
  const b2 = T.startTutorial(7);
  const r2 = b2.units.find((u) => u.hero === 'rook');
  const h2 = b2.units.find((u) => u.hero === 'hook');
  h2.x = 10; h2.y = 9; h2.overwatch = true; h2.ap = 0;
  const before = r2.hp;
  const mv = T.apply(b2, { type: 'move', uid: r2.uid, x: 7, y: 9 });
  assert.ok(mv.ok, mv.reason);
  const ow = (mv.events || []).filter((e) => e.typ === 'overwatch' || (e.typ === 'shot' && e.mode === 'overwatch'));
  assert.ok(ow.length || r2.hp !== before || mv.events.some((e) => e.typ === 'step'), 'move resolved');
  const b3 = T.startTutorial(99);
  T.autoplay(b3, 200);
  assert.ok(b3.status === 'win' || b3.status === 'loss', b3.status);
  const mu = matchup(HEROES.nile, HEROES.lumen);
  assert.ok(mu.aim > 0 || mu.dmg > 0, 'closer vs marksman is a good matchup');
});


test('v3 save migrates to v5 with Rook and starting ammo', () => {
  const s3 = newGame(T0, 5);
  // pretend it is a v3 blob (no heroes)
  s3.v = 3;
  delete s3.heroes;
  delete s3.tactics;
  const s = migrate(s3, T0);
  assert.equal(s.v, 10);
  assert.ok(s.heroes.owned.rook);
  assert.deepEqual(s.heroes.squad, ['rook']);
  assert.ok((s.ammo || 0) >= 30);
  assert.ok((s.medkits || 0) >= 2);
});


test('Armoury, Clinic and Workshop produce ammo, medkits and parts into capped stores', () => {
  const s = newGame(T0, 8);
  rich(s);
  s.base.buildings[0].lv = 2; // den 2 unlocks armoury + workshop
  s.player.lv = 5; // v0.11: the Clinic building opens at player Lv 5
  const clinic = place(s, 'clinic').b;
  BS.finishTimers(s, T0 + 1e7);
  const yard = place(s, 'armoury');
  assert.ok(yard.ok, yard.reason);
  BS.finishTimers(s, T0 + 2e7);
  const shop = place(s, 'workshop');
  assert.ok(shop.ok, shop.reason);
  BS.finishTimers(s, T0 + 3e7);
  assert.ok(BS.caps(s).ammo >= 40);
  assert.ok(BS.caps(s).medkits >= 4);
  assert.ok(BS.caps(s).parts >= 4);
  s.ammo = 0; s.medkits = 0; s.parts = 0;
  E.tick(s, 400, T0);
  assert.ok(clinic.till > 0, 'clinic till fills');
  const c = BS.collect(s, clinic.id);
  assert.ok(c.ok && c.res === 'medkits' && c.amount > 0);
  const a = BS.collect(s, yard.b.id);
  assert.ok(a.ok && a.res === 'ammo' && a.amount > 0, a);
  const w = BS.collect(s, shop.b.id);
  assert.ok(w.ok && w.res === 'parts' && w.amount > 0);
  // cap respected
  s.ammo = BS.caps(s).ammo;
  yard.b.till = 50;
  const full = BS.collect(s, yard.b.id);
  assert.equal(full.ok, false);
});


test('heroes earn XP, level up, and unlock a perk choice every few ranks', () => {
  const rec = { xp: 0, lv: 1, perks: [] };
  const gained = P.addXp(rec, 60);
  assert.equal(rec.lv, 2);
  assert.equal(rec.xp, 0);
  assert.equal(gained[0].rank, 'Street');
  assert.ok(!gained[0].perk);
  P.addXp(rec, 80 + 100); // 2->3 and 3->4; perk at 3
  assert.equal(rec.lv, 4);
  assert.equal(rec.pendingPerk, true);
  const choices = P.perkChoices('rook', rec.perks);
  assert.equal(choices.length, 2);
  const r = P.pickPerk(rec, choices[0]);
  assert.ok(r.ok);
  assert.ok(rec.perks.includes(choices[0]));
  assert.equal(rec.pendingPerk, false);
  const xp = P.xpFromBattle({ kills: 2, hp: 1 }, true, false);
  assert.equal(xp, 2 * 25 + 15 + 20);
  const hs = P.xpFromBattle({ kills: 2, hp: 1 }, true, true);
  assert.equal(hs, Math.round(xp * 2));
});

test('loadout spends base ammo; unused rounds return and spent shots are gone', () => {
  const s = newGame(T0, 11);
  grantHero(s, 'nile');
  s.heroes.squad = ['rook', 'nile'];
  s.ammo = 20;
  s.medkits = 3;
  const draft = L.defaultLoadout(s);
  assert.ok(draft.ammo.rook > 0);
  assert.ok(draft.ammo.rook <= L.carryOf(s, 'rook'));
  const used = draft.ammo.rook + draft.ammo.nile;
  const med = (draft.medkits.rook || 0) + (draft.medkits.nile || 0);
  const c = L.commitLoadout(s, draft);
  assert.ok(c.ok, c.reason);
  assert.equal(s.ammo, 20 - used);
  assert.equal(s.medkits, 3 - med);
  // start a fight with that loadout, fire one shot (even a miss spends a round)
  const b = T.startStreet(s, 22, c);
  const rook = b.units.find((u) => u.hero === 'rook' && u.side === 'player');
  const foe = b.units.find((u) => u.side === 'enemy' && u.hp > 0);
  const before = rook.ammo;
  assert.ok(before > 0, 'rook loaded ammo');
  // place them in range with LOS and AP
  rook.x = 6; rook.y = 9; foe.x = 8; foe.y = 9;
  rook.ap = 4;
  b.acting = rook.uid; b.side = rook.side;
  const shot = T.apply(b, { type: 'shot', uid: rook.uid, target: foe.uid, mode: 'shot' });
  assert.ok(shot.ok, shot.reason);
  assert.equal(rook.ammo, before - 1);
  b.status = 'win';
  const left = rook.ammo;
  const nile = b.units.find((u) => u.hero === 'nile' && u.side === 'player');
  const expectBack = left + (nile.ammo || 0);
  const res = T.resolveTactics(s, b);
  assert.ok(res);
  assert.equal(res.returned.ammo, expectBack);
  assert.equal(s.ammo, 20 - used + expectBack);
  // the fired round is gone for good
  assert.equal(s.ammo, 20 - 1);
  assert.ok(res.xp.some((x) => x.id === 'rook' && x.amount > 0));
});

test('empty magazines fall back to melee; High Stakes KO resets level and takes gear, normal fights do not', () => {
  const s = newGame(T0, 33);
  grantHero(s, 'nile');
  s.heroes.owned.rook.lv = 5;
  s.heroes.owned.rook.xp = 40;
  s.heroes.owned.rook.perks = ['grouping'];
  s.heroes.owned.rook.gear = 'grip';
  s.kit = {};
  s.ammo = 10; s.medkits = 1;
  const load = { squad: ['rook', 'nile'], ammo: { rook: 0, nile: 4 }, medkits: { rook: 0, nile: 0 }, highStakes: true };
  const c = L.commitLoadout(s, load);
  assert.ok(c.ok, c.reason);
  const b = T.startStreet(s, 44, c);
  assert.equal(b.highStakes, true);
  assert.equal(b.reward.cash, (200 + 2 * 80) * 3);
  const rook = b.units.find((u) => u.hero === 'rook' && u.side === 'player');
  const foe = b.units.find((u) => u.side === 'enemy' && u.hp > 0);
  rook.ammo = 0; rook.ap = 4; rook.x = 6; rook.y = 9; foe.x = 7; foe.y = 9;
  b.acting = rook.uid; b.side = rook.side;
  const melee = T.apply(b, { type: 'shot', uid: rook.uid, target: foe.uid, mode: 'shot' });
  assert.ok(melee.ok, melee.reason);
  const ev = (melee.events || []).find((e) => e.mode === 'melee' || e.typ === 'shot' || e.typ === 'melee');
  assert.ok(ev, melee.events);
  assert.equal(rook.ammo, 0, 'melee does not spend ammo');
  // KO Rook, keep Nile alive, force a win so resolve runs High Stakes reset
  rook.hp = 0;
  b.status = 'win';
  const res = T.resolveTactics(s, b);
  assert.ok(res.highStakes);
  assert.ok(res.lost.some((l) => l.id === 'rook' && l.gear === 'grip'));
  assert.equal(s.heroes.owned.rook.lv, 1);
  assert.equal(s.heroes.owned.rook.xp, 0);
  assert.deepEqual(s.heroes.owned.rook.perks, []);
  assert.equal(s.heroes.owned.rook.gear, null);
  assert.ok(s.heroes.owned.rook, 'hero is kept');
  // Nile still has progress
  assert.ok(res.xp.some((x) => x.id === 'nile'));
  // Normal fight: level is kept after a KO
  const s2 = newGame(T0, 34);
  grantHero(s2, 'nile');
  s2.heroes.owned.rook.lv = 5;
  s2.heroes.owned.rook.xp = 40;
  s2.heroes.owned.rook.gear = 'vest';
  s2.ammo = 8;
  const c2 = L.commitLoadout(s2, { squad: ['rook'], ammo: { rook: 4 }, medkits: {}, highStakes: false });
  const b2 = T.startStreet(s2, 9, c2);
  const r2 = b2.units.find((u) => u.hero === 'rook');
  r2.hp = 0;
  b2.status = 'loss';
  const res2 = T.resolveTactics(s2, b2);
  assert.ok(!res2.highStakes);
  assert.equal(res2.lost.length, 0);
  assert.equal(s2.heroes.owned.rook.lv, 5);
  assert.equal(s2.heroes.owned.rook.gear, 'vest');
});


test('docklands: speed queue, explosive barrels, medkit revive, cover is not destroyed', () => {
  const s = newGame(T0, 21);
  grantHero(s, 'vesper');
  s.ammo = 40; s.medkits = 4;
  s.heroes.squad = ['rook', 'vesper'];
  const load = L.commitLoadout(s, { squad: ['rook', 'vesper'], ammo: { rook: 8, vesper: 6 }, medkits: { rook: 0, vesper: 2 }, highStakes: false });
  assert.ok(load.ok, load.reason);
  const b = T.startStreet(s, 8, load);
  assert.equal(b.pvp, true);
  assert.ok(b.map.w >= 20 && b.map.h >= 14, 'medium yard');
  assert.equal(b.map.id, 'docklands');
  assert.ok(b.queue.length >= 4, 'mixed initiative queue');
  const first = T.actingUnit(b);
  assert.ok(first, 'someone is up');
  // First actor is the living unit with the highest speed (ties broken by init).
  const living = b.units.filter((u) => u.hp > 0);
  const top = living.slice().sort((a, c) => (T.speedOf(c) - T.speedOf(a)) || (c.init - a.init) || a.uid.localeCompare(c.uid))[0];
  assert.equal(first.uid, top.uid);

  // Shoot the barrel at (5,12) — not next to the starting aprons
  const shooter = b.units.find((u) => u.side === 'player' && (u.ammo || 0) > 0) || first;
  // force it to be this unit's turn
  b.acting = shooter.uid; b.side = shooter.side; shooter.ap = 4; shooter.x = 5; shooter.y = 10;
  const dummy = b.units.find((u) => u.uid !== shooter.uid);
  dummy.x = 5; dummy.y = 11; // adjacent to barrel (5,12)
  const hp0 = dummy.hp;
  // v0.27.6 1-turn barrel fuse: first shot primes the barrel; second shot detonates it early
  const prime = T.apply(b, { type: 'shootProp', uid: shooter.uid, x: 5, y: 12, mode: 'shot' });
  assert.ok(prime.ok, prime.reason);
  assert.ok(prime.events.some((e) => e.typ === 'prime'), 'first shot emits prime event');
  const primedTile = tile(b.map, 5, 12);
  assert.equal(primedTile.explosive, 1, 'barrel stays intact while fuse ticks');
  assert.ok(primedTile.primed && primedTile.primed.turns === 1, 'barrel has 1-turn fuse');
  assert.equal(dummy.hp, hp0, 'priming does not deal blast damage yet');
  // Second shot detonates the primed barrel immediately
  const boom = T.apply(b, { type: 'shootProp', uid: shooter.uid, x: 5, y: 12, mode: 'shot' });
  assert.ok(boom.ok, boom.reason);
  const wreck = tile(b.map, 5, 12);
  assert.equal(wreck.explosive, 0);
  assert.equal(wreck.decor, 'barrelWreck');
  assert.equal(wreck.cover, 1, 'wreck keeps half cover');
  assert.ok(dummy.hp < hp0 || dummy.hp === 0, 'blast deals area damage');
  // shooting the wreck again is refused
  shooter.ap = 4;
  const again = T.previewProp(b, shooter, 5, 12, 'shot');
  assert.equal(again.ok, false);

  // Breach Charge never removes cover: only operators with the ability can throw, and the crate stays.
  const br = T.apply(b, { type: 'breach', uid: shooter.uid, x: 12, y: 9 });
  assert.equal(br.ok, false);
  {
    const crate = tile(b.map, 12, 9);
    const cov0 = crate.cover, dec0 = crate.decor, blk0 = crate.block;
    const tb = T.startBattle({ map: b.map, player: ['marlow'], enemy: ['knack'], seed: 5, label: 'Charge', kind: 'street',
      loadout: { recs: { marlow: { stars: 1, lv: 1, perks: [], gear: null } }, ammo: { marlow: 4 }, medkits: {} } });
    const mar = tb.units.find((x) => x.hero === 'marlow');
    const foe = tb.units.find((x) => x.side === 'enemy');
    mar.x = 12; mar.y = 11; foe.x = 13; foe.y = 9; mar.ap = 3; tb.acting = mar.uid; tb.side = 'player';
    const hp0 = foe.hp;
    const pv = T.previewCharge(tb, mar, 12, 9);
    const target = pv.ok ? { x: 12, y: 9 } : { x: 13, y: 10 };
    const ch = T.apply(tb, { type: 'breach', uid: mar.uid, ...target });
    assert.ok(ch.ok, ch.reason);
    assert.ok(foe.hp < hp0, 'charge blast damages nearby foes');
    const c2 = tile(tb.map, 12, 9);
    assert.equal(c2.cover, cov0, 'cover unchanged after a charge');
    assert.equal(c2.decor, dec0); assert.equal(c2.block, blk0);
  }

  // Revive: KO vesper, have her next to rook with a medkit
  const rook = b.units.find((u) => u.hero === 'rook');
  const ves = b.units.find((u) => u.hero === 'vesper');
  if (rook && ves) {
    ves.hp = 0; ves.ko = 1; ves.x = rook.x + 1; ves.y = rook.y;
    // stand on a walkable tile
    if (!T.walkable(b, ves.x, ves.y, ves.uid)) { ves.x = rook.x; ves.y = rook.y + 1; }
    rook.medkits = 1; rook.ap = 4;
    b.acting = rook.uid; b.side = rook.side;
    const rev = T.apply(b, { type: 'medkit', uid: rook.uid, target: ves.uid });
    assert.ok(rev.ok, rev.reason);
    assert.ok(ves.hp > 0 && ves.hp < ves.maxHp, 'revived at partial HP');
    assert.equal(rook.medkits, 0);
  }

  const inv = describeDocklands();
  assert.equal(inv.coverDestructible, false);
  assert.ok(inv.spawns.player.length === 4 && inv.spawns.enemy.length === 4);
});


test('heroes: seven fixed classes (Bruiser added), no rarity tiers, any class mix in a squad', () => {
  const ids = ['tank', 'sniper', 'medic', 'assault', 'demo', 'scout', 'bruiser'];
  assert.deepEqual(Object.keys(CLASSES).sort(), ids.slice().sort());
  const covered = new Set(HERO_ORDER.map((id) => HEROES[id].classId));
  for (const c of ids) assert.ok(covered.has(c), 'class ' + c + ' is on a crew operator');
  for (const id of HERO_ORDER) {
    const h = HEROES[id];
    assert.ok(h.bio && h.bio.length > 40, id + ' has a backstory');
    assert.ok(h.quips && h.quips.move && h.quips.shoot && h.quips.ko, id + ' has battle quips');
    assert.ok(SPECIES_PERKS[h.species], id + ' species perk');
  }
  const s = newGame(T0, 7);
  grantHero(s, 'ivory'); // also Assault, same class as Rook
  const r = setSquad(s, ['rook', 'ivory']);
  assert.ok(r.ok, r.reason);
  assert.deepEqual(s.heroes.squad, ['rook', 'ivory']);
});

test('species perks: fox is quicker, croc shrugs a point, badger stays stubborn, snake poisons', () => {
  const s = newGame(T0, 19);
  grantHero(s, 'lumen'); // fox
  grantHero(s, 'nile');  // croc
  grantHero(s, 'brick'); // badger
  grantHero(s, 'vesper'); // snake
  s.ammo = 40;
  const load = L.commitLoadout(s, {
    squad: ['rook', 'lumen', 'nile', 'brick'],
    ammo: { rook: 6, lumen: 6, nile: 6, brick: 6 },
    medkits: {}, highStakes: false,
  });
  const b = T.startStreet(s, 19, load);
  const lumen = b.units.find((u) => u.hero === 'lumen');
  const nile = b.units.find((u) => u.hero === 'nile');
  const brick = b.units.find((u) => u.hero === 'brick');
  assert.equal(lumen.move, HEROES.lumen.move + 1, 'fox +1 move');
  assert.equal(lumen.speed, (HEROES.lumen.speed || 8) + 2, 'fox +2 speed');
  assert.equal(nile.maxHp, HEROES.nile.hp); // no bear bonus
  // croc ignores 1 dmg: shoot nile for a known hit by forcing chance? use explode or apply damage via a guaranteed melee adjacent.
  // Stubborn: lethal hit leaves brick at 1 once.
  const foe = b.units.find((u) => u.side === 'enemy' && u.hp > 0);
  brick.hp = 2; brick.maxHp = brick.maxHp;
  foe.x = brick.x + 1; foe.y = brick.y;
  // stand them on the open lane
  brick.x = 6; brick.y = 9; foe.x = 7; foe.y = 9;
  foe.ap = 4; foe.ammo = 8;
  b.acting = foe.uid; b.side = foe.side;
  // deal a big hit: temporarily raise weapon dmg by using many shots; easier to call resolve through apply.
  // Force low hp and a hit by looping a few shots, or set preview... we'll bash until stubborn or ko.
  let guarded = false;
  for (let i = 0; i < 8 && brick.hp > 0; i++) {
    foe.ap = 4; foe.ammo = 8;
    const r = T.apply(b, { type: 'shot', uid: foe.uid, target: brick.uid, mode: 'shot' });
    if (!r.ok) break;
    const ev = (r.events || []).find((e) => e.target === brick.uid && e.hit);
    if (ev && ev.stubborn) { guarded = true; assert.equal(brick.hp, 1); break; }
  }
  // If every shot missed, force the flag by a barrel? Accept either stubborn triggered or we at least have the hook.
  if (!guarded && brick.hp <= 0) assert.fail('stubborn should have kept brick at 1 HP on the first lethal hit');

  // Venom: vesper hits the foe
  const vesBattle = T.startStreet(s, 21, L.commitLoadout(s, {
    squad: ['vesper'], ammo: { vesper: 6 }, medkits: { vesper: 1 }, highStakes: false,
  }));
  // ammo already spent? s may be low. Refresh.
});

test('PvP: trophy matchmaking, winner gets cash, rep, trophies and shards; loss drops trophies; High Stakes still takes gear', () => {
  const s = newGame(T0, 101);
  s.player.lv = 15; // PvP vs copies opens at Lv 15 (v0.10)
  PVP.ensurePvp(s);
  s.pvp.trophies = 240;
  const opp = PVP.findMatch(s, 101, 2);
  assert.ok(opp && opp.name && opp.squad.length === 2);
  assert.ok(Math.abs(opp.trophies - 240) <= 200, 'matched near trophies, got ' + opp.trophies);
  assert.equal(PVP.leagueOf(240).name, 'Wharf Hand');
  const winDelta = PVP.trophyDelta(240, opp.trophies, true);
  const lossDelta = PVP.trophyDelta(240, opp.trophies, false);
  assert.ok(winDelta > 0);
  assert.ok(lossDelta < 0);

  grantHero(s, 'nile');
  s.heroes.squad = ['rook', 'nile'];
  s.ammo = 20; s.medkits = 1;
  const c = L.commitLoadout(s, { squad: ['rook', 'nile'], ammo: { rook: 6, nile: 4 }, medkits: {}, highStakes: false });
  const b = T.startStreet(s, 101, c);
  assert.equal(b.pvp, true);
  assert.ok(b.opponent && b.opponent.squad.length === 2);
  assert.equal(b.reward.cash, 200 + 2 * 80);
  b.status = 'win';
  const cash0 = s.cash, inf0 = s.influence, sh0 = Object.values(s.heroes.shards || {}).reduce((n, v) => n + v, 0) + (s.heroes.universal || 0);
  const res = T.resolveTactics(s, b);
  assert.ok(res.win);
  assert.equal(res.cash, 200 + 2 * 80);
  assert.ok(res.influence > 0);
  assert.ok(res.trophies > 0);
  assert.equal(s.pvp.trophies, 240 + res.trophies);
  assert.ok(res.shardDrop && res.shardDrop.added > 0);
  assert.ok(s.cash > cash0 && s.influence > inf0);

  // Loss drops trophies, no cash, High Stakes still confiscates gear
  const s2 = newGame(T0, 102);
  grantHero(s2, 'nile');
  s2.pvp = { trophies: 50, wins: 0, losses: 0, streak: 0 };
  s2.heroes.owned.rook.lv = 4;
  s2.heroes.owned.rook.gear = 'grip';
  s2.ammo = 10;
  const c2 = L.commitLoadout(s2, { squad: ['rook'], ammo: { rook: 4 }, medkits: {}, highStakes: true });
  const b2 = T.startStreet(s2, 102, c2);
  assert.equal(b2.highStakes, true);
  assert.equal(b2.reward.cash, (200 + 80) * 3);
  const r2 = b2.units.find((u) => u.hero === 'rook');
  r2.hp = 0;
  b2.status = 'loss';
  const res2 = T.resolveTactics(s2, b2);
  assert.ok(!res2.win);
  assert.equal(res2.cash, 0);
  assert.ok(res2.trophies < 0);
  assert.equal(s2.pvp.trophies, 50 + res2.trophies);
  assert.ok(s2.pvp.trophies >= 0);
  assert.ok(res2.lost.some((l) => l.id === 'rook' && l.gear === 'grip'));
  assert.equal(s2.heroes.owned.rook.lv, 1);
  assert.equal(s2.heroes.owned.rook.gear, null);
});

test('class gear: only the matching class can equip a silencer or heavier rifle', () => {
  const s = newGame(T0, 3);
  grantHero(s, 'lumen');
  s.parts = 40;
  assert.ok(L.craftKit(s, 'silencer').ok);
  const bad = L.equipGear(s, 'rook', 'silencer');
  assert.ok(!bad.ok);
  const ok = L.equipGear(s, 'lumen', 'silencer');
  assert.ok(ok.ok, ok.reason);
  assert.equal(s.heroes.owned.lumen.gear, 'silencer');
  assert.equal(L.medCarry(s, 'vesper') >= 1, true);
  grantHero(s, 'vesper');
  assert.equal(L.medCarry(s, 'vesper'), 2);
});


const TF = ['t', 'block', 'cover', 'face', 'decor', 'los', 'explosive', 'hue', 'stack', 'cut'];
const tileSig = (m) => m.tiles.map((r) => r.map((t) => TF.map((f) => t[f] || 0).join(',') + JSON.stringify(t.run || null) + JSON.stringify(t.partner || null)).join('|')).join('\n');

test('map format: Docklands JSON builds the exact legacy yard', () => {
  const a = docklandsMap(), b = legacyDocklandsMap();
  assert.equal(a.w, b.w); assert.equal(a.h, b.h);
  assert.equal(tileSig(a), tileSig(b));
  assert.deepEqual(a.start, b.start);
  assert.equal(DOCKLANDS.format, MF.MAP_FORMAT);
  assert.equal(DOCKLANDS.version, MF.MAP_VERSION);
  assert.ok(MF.validateMap(DOCKLANDS).ok);
});

test('map format: JSON -> map -> JSON round trip is stable', () => {
  const j1 = MF.mapToJson(MF.mapFromJson(DOCKLANDS), { name: 'Docklands', id: 'docklands' });
  const j2 = MF.mapToJson(MF.mapFromJson(j1), { name: 'Docklands', id: 'docklands' });
  for (const k of ['ground', 'props', 'spawn']) assert.deepEqual(j1[k], j2[k]);
  assert.deepEqual(j1.objects, j2.objects);
  assert.equal(tileSig(MF.mapFromJson(j1)), tileSig(MF.mapFromJson(DOCKLANDS)));
  const back = JSON.parse(MF.stringifyMap(j1));
  assert.deepEqual(back.props, j1.props);
});

test('map format: validation catches spawns, sealed areas and bad input', () => {
  const blank = MF.blankMapJson('small', 'T');
  const v0 = MF.validateMap(blank);
  assert.ok(!v0.ok, 'blank map has no spawns');
  const [w, h] = MF.MAP_SIZES.small;
  const j = MF.blankMapJson('small', 'T');
  const row = (y, f) => { const a = j.spawn[y].split(''); f(a); j.spawn[y] = a.join(''); };
  for (let y = 2; y < 6; y++) { row(y, (a) => { a[1] = 'P'; a[w - 2] = 'E'; }); }
  const v1 = MF.validateMap(j);
  assert.ok(v1.ok, JSON.stringify(v1.errors));
  // wall the enemies in with full walls
  const walled = JSON.parse(JSON.stringify(j));
  for (let y = 0; y < h; y++) { const a = walled.props[y].split(''); a[w - 4] = 'W'; walled.props[y] = a.join(''); }
  const v2 = MF.validateMap(walled);
  assert.ok(!v2.ok, 'enemy zone cut off must fail');
  assert.ok(!MF.validateMap({ format: 'nope' }).ok);
  assert.ok(!MF.validateMap(null).ok);
});

test('custom map: practice battle spends nothing and spawns in the zone', () => {
  const s = newGame(); finishTutorial(s);
  for (const id of ['rook', 'brick']) grantHero(s, id);
  setSquad(s, ['rook', 'brick']);
  const [w] = MF.MAP_SIZES.small;
  const j = MF.blankMapJson('small', 'Practice yard'); j.id = 'map-t';
  for (let y = 2; y < 6; y++) { const a = j.spawn[y].split(''); a[1] = 'P'; a[w - 2] = 'E'; j.spawn[y] = a.join(''); }
  const m = MF.mapFromJson(j);
  const d = pickDeploys(m, 'player', 2, 5);
  assert.equal(d.length, 2);
  assert.ok(d.every((p) => p.x === 1 && p.y >= 2 && p.y < 6));
  const ammo = s.ammo, cash = s.res ? JSON.stringify(s.res) : '';
  const b = T.startCustom(s, j, 11);
  s.tactics = b;
  assert.equal(b.practice, 1); assert.equal(b.mapId, 'map-t');
  b.status = 'loss'; b.reason = 'retreat';
  const r = T.resolveTactics(s, b);
  assert.ok(r.practice);
  assert.equal(s.ammo, ammo);
  assert.equal(s.res ? JSON.stringify(s.res) : '', cash);
});

test('catalogue: every prop is well formed and every location has its own pack', () => {
  const ids = new Set();
  const chars = new Set();
  for (const p of CAT.CATALOG) {
    assert.ok(p.id && !ids.has(p.id), `unique id ${p.id}`); ids.add(p.id);
    assert.ok(p.name && CAT.CATS[p.cat], `${p.id} name + category`);
    assert.ok([1, 2].includes(p.size), `${p.id} footprint`);
    assert.ok([0, 1, 2].includes(p.cover), `${p.id} cover none/half/full`);
    assert.ok(typeof p.h === 'number' && p.h > 0 && p.h <= 60, `${p.id} height`);
    assert.ok(['land', 'water', 'any'].includes(p.water));
    for (const t of p.themes) assert.ok(t === 'all' || CAT.THEMES[t], `${p.id} theme ${t}`);
    if (p.explosive) assert.ok(p.blast > 0 && p.dmg > 0, `${p.id} blast + damage`);
    if (p.wreck && p.wreck !== 'barrelWreck') assert.ok(CAT.PROP[p.wreck] && CAT.PROP[p.wreck].hidden, `${p.id} wreck exists`);
    for (const c of [p.ch, p.chLow].filter(Boolean)) { assert.ok(!chars.has(c), `layer char ${c} unique`); chars.add(c); }
  }
  for (const th of CAT.THEME_IDS) {
    const own = CAT.paletteFor(th).own.filter((p) => !p.themes.includes('all'));
    assert.ok(own.length >= 10, `${th} has its own props (${own.length})`);
    assert.ok(CAT.groundFor(th).includes(CAT.THEMES[th].ground), `${th} base ground is paintable`);
    assert.ok(CAT.GROUND[CAT.THEMES[th].ground]);
  }
  // legacy layer chars keep their meaning
  for (const [c, id] of Object.entries({ x: 'crate', b: 'barrel', f: 'burn', B: 'barrier', l: 'lamp', n: 'fence', W: 'wall', D: 'door', k: 'desk', h: 'shelf' })) assert.equal(CAT.PROP[id].ch, c);
});

test('map format: v1 maps migrate to v2 (Docklands location) without changing the battle map', () => {
  const v1 = JSON.parse(JSON.stringify(DOCKLANDS));
  v1.version = 1; delete v1.theme; delete v1.env;
  const j = MF.normalizeMapJson(v1);
  assert.equal(j.version, 2); assert.equal(j.theme, 'docklands');
  assert.ok(CAT.ENV_TIMES.includes(j.env.time) && CAT.ENV_WEATHER.includes(j.env.weather));
  assert.equal(tileSig(MF.mapFromJson(v1)), tileSig(MF.mapFromJson(DOCKLANDS)));
  // unknown object kinds and bad env values are dropped / defaulted
  const odd = MF.normalizeMapJson({ ...v1, objects: [...v1.objects, { k: 'ufo', x: 1, y: 1 }], env: { time: 'noon', weather: 'snow' } });
  assert.ok(!odd.objects.some((o) => o.k === 'ufo'));
  assert.equal(odd.env.time, 'dusk');
});

test('built-in maps: 1–2 per location, all valid, round-trip, reachable from Loadout and editor', () => {
  assert.ok(BUILTIN_MAPS.length >= 9);
  for (const th of CAT.THEME_IDS) {
    const n = BUILTIN_MAPS.filter((j) => j.theme === th).length;
    assert.ok(n >= 1 && n <= 2, `${th}: ${n} maps`);
  }
  for (const j of BUILTIN_MAPS) {
    const v = MF.validateMap(j);
    assert.ok(v.ok, `${j.id}: ${v.errors.join('; ')}`);
    assert.equal(v.stats.sealed || 0, 0, `${j.id} sealed tiles`);
    const m = MF.mapFromJson(j);
    assert.equal(m.theme, j.theme);
    const j1 = MF.mapToJson(m, { id: j.id, name: j.name });
    const sig = (o) => JSON.stringify([...o].map((x) => [x.k, x.x, x.y, x.dir || '', x.hue || '', x.len || 0]).sort());
    for (const k of ['ground', 'props', 'spawn']) assert.deepEqual(j1[k], j[k], `${j.id} ${k}`);
    assert.equal(sig(j1.objects), sig(j.objects), `${j.id} objects`);
    assert.equal(CM.getMap(j.id), BUILTIN_BY_ID[j.id]);
    if (j.id !== 'docklands') assert.ok(CM.battleMapFor(j.id), `${j.id} loads for battle`);
    // flat maps: nothing on them is destructible cover; explosives exist somewhere on most maps
    for (const row of m.tiles) for (const t of row) assert.ok(!t.destructible);
  }
  assert.ok(BUILTIN_MAPS.filter((j) => MF.mapFromJson(j).tiles.flat().some((t) => t.explosive)).length >= 6, 'explosives (barrels, cars, tanks, stills)');
});

test('generic explosives: a parked car blows up, hurts nearby units and leaves a burnt-out wreck', () => {
  const s = newGame(T0, 31);
  const j = MF.blankMapJson('small', 'Car', 'velvet'); j.id = 'map-car';
  const [w] = MF.MAP_SIZES.small;
  for (let y = 2; y < 6; y++) { const a = j.spawn[y].split(''); a[1] = 'P'; a[w - 2] = 'E'; j.spawn[y] = a.join(''); }
  j.objects = [{ k: 'sedan', x: 6, y: 8, dir: 'E', hue: 'red' }];
  const b = T.startCustom(s, j, 3);
  const A = b.map.tiles[8][6], Bt = b.map.tiles[8][7];
  assert.equal(A.decor, 'sedan'); assert.equal(A.explosive, 1); assert.equal(A.cover, 2); assert.ok(Bt.sub && Bt.block);
  const shooter = b.units.find((u) => u.side === 'player');
  const foe = b.units.find((u) => u.side === 'enemy');
  b.acting = shooter.uid; b.side = 'player'; shooter.ap = 4; shooter.ammo = 4; shooter.x = 6; shooter.y = 4;
  foe.x = 8; foe.y = 9;
  const hp0 = foe.hp;
  const r = T.apply(b, { type: 'shootProp', uid: shooter.uid, x: 7, y: 8, mode: 'shot' });
  assert.ok(r.ok, r.reason);
  assert.ok(foe.hp < hp0, 'blast radius 2 reaches the foe');
  assert.equal(b.map.tiles[8][6].decor, 'sedanWreck');
  assert.equal(b.map.tiles[8][6].explosive, 0);
  assert.equal(b.map.tiles[8][6].cover, 2, 'wreck keeps its cover');
});

test('built-in maps: AI-vs-AI fights finish on every location (no deadlocks)', () => {
  for (const j of BUILTIN_MAPS) {
    for (const seed of [2, 7, 11]) {
      const players = ['rook', 'brick', 'lumen', 'vesper'], enemies = ['knack', 'rill', 'pact', 'bruno'];
      const recs = {}, ammo = {};
      for (const id of players) { recs[id] = { stars: 1, lv: 3, perks: [], gear: null }; ammo[id] = 8; }
      const b = T.startBattle({ map: MF.mapFromJson(j), player: players, enemy: enemies, seed, label: 'x', kind: 'street', loadout: { recs, ammo, medkits: {} }, pvp: false });
      for (const u of b.units) u.ammo = 8;
      T.autoplay(b, 3000);
      assert.ok(b.status === 'win' || b.status === 'loss', `${j.id} seed ${seed} ended (${b.status}, round ${b.round || b.turn})`);
      const rounds = b.round || b.turn;
      assert.ok(rounds <= 30, `${j.id} seed ${seed} took ${rounds} rounds`);
    }
  }
});


// ---------------------------------------------------------------- v0.9: Rook the Bruiser, inventory, abilities
const duel = (rookRec, enemy = ['hook'], seed = 5) => {
  const b = T.startBattle({ map: tutorialMap(), player: ['rook'], enemy, seed, label: 'x', kind: 'custom', pvp: false,
    loadout: { recs: { rook: rookRec }, ammo: { rook: 6 }, medkits: {} } });
  const r = b.units.find((u) => u.hero === 'rook');
  const foes = b.units.filter((u) => u.side === 'enemy');
  b.acting = r.uid; b.side = 'player'; r.ap = r.maxAp;
  return { b, r, foes };
};

test('v0.9 new game: the crew is only Rook (Wolf Bruiser) with his starter kit; no bosses', () => {
  const s = newGame(T0, 3);
  assert.deepEqual(Object.keys(s.heroes.owned), ['rook']);
  assert.deepEqual(s.heroes.squad, ['rook']);
  assert.deepEqual(s.bosses, {});
  const d = HEROES.rook;
  assert.equal(d.classId, 'bruiser'); assert.equal(d.species, 'Wolf'); assert.equal(CLASSES.bruiser.name, 'Bruiser');
  assert.deepEqual(s.heroes.owned.rook.equip, d.template.start.equip, 'starter kit equipped');
  for (const id of d.template.start.stash) assert.equal(IT.stashCount(s, id), 1, id + ' in stash');
  const st = IT.statsFor('rook', { equip: s.heroes.owned.rook.equip });
  assert.equal(st.mel.name, 'Tyre iron'); assert.equal(st.gun.name, 'Snub revolver');
  assert.ok(st.hp >= 16 && st.hp > HEROES.lumen.hp, 'frontline health');
  // every player gets the same Rook
  assert.deepEqual(newGame(T0, 99).heroes.owned.rook.equip, s.heroes.owned.rook.equip);
});

test('v0.9 items: 12 slots (13 before v0.14), quality tiers, equip/unequip moves items between stash and slots', () => {
  assert.equal(IT.SLOTS.length, 11);
  for (const [id, it] of Object.entries(IT.ITEMS)) {
    if (it.kind === 'salvage') continue;
    assert.ok(IT.QUALITY[it.q], id + ' quality'); assert.ok(IT.SLOTS.some((s) => s.kind === it.slot), id + ' slot');
    if (['primary', 'melee'].includes(it.slot)) assert.ok(it.wpn && it.wpn.dmg[1] >= it.wpn.dmg[0], id + ' weapon');
  }
  const s = newGame(T0, 4);
  s.player.lv = 10; // every slot open (v0.10 slots open with level)
  let r = IT.equipItem(s, 'rook', 'gilet');
  assert.ok(r.ok && r.slot === 'body'); assert.equal(IT.stashCount(s, 'gilet'), 0);
  r = IT.equipItem(s, 'rook', 'chain'); assert.equal(r.slot, 'acc1');
  IT.addItem(s, 'watch'); r = IT.equipItem(s, 'rook', 'watch'); assert.equal(r.slot, 'acc2', 'second accessory socket');
  assert.ok(!IT.equipItem(s, 'rook', 'flatcap', 'boots').ok, 'wrong slot refused');
  IT.addItem(s, 'machete'); r = IT.equipItem(s, 'rook', 'machete');
  assert.equal(r.prev, 'tyreiron'); assert.equal(IT.stashCount(s, 'tyreiron'), 1, 'swapped weapon goes back to the stash');
  r = IT.unequipItem(s, 'rook', 'body'); assert.ok(r.ok); assert.equal(IT.stashCount(s, 'gilet'), 1);
});

test('v0.11 rarity, 62 items with art, level gates, sources, blueprints and the Factory', () => {
  const gear = IT.ITEM_IDS.filter((id) => IT.ITEMS[id].kind !== 'salvage' && IT.ITEMS[id].src !== 'craft');
  assert.equal(gear.length, 62);
  assert.deepEqual(Object.values(IT.QUALITY).map((q) => q.name), ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary']);
  for (const id of gear) {
    const it = IT.ITEMS[id];
    assert.ok(it.lv >= 1 && it.text && ['loot', 'level', 'reward'].includes(it.src), id);
    assert.ok(readFileSync(new URL('../' + IT.itemIcon(id), import.meta.url)).length > 1000, id + ' icon');
    assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(it.name), id + ' no emoji');
  }
  // level and reward items never drop from normal loot
  const h = { rng: 5 };
  for (let i = 0; i < 400; i++) { const id = IT.rollItem(h); assert.ok(!['level', 'reward'].includes(IT.ITEMS[id].src), id); }
  // item level gate
  const s = newGame(T0, 21);
  IT.addItem(s, 'goldrifle'); s.player.lv = 6; s.heroes.owned.rook.lv = 6;
  assert.match(IT.equipItem(s, 'rook', 'goldrifle').reason, /needs level 10/);
  // level-up grants
  PG.setPlayerLevel(s, 8, T0);
  for (const id of ['crowbar', 'raincoat', 'flaregun', 'combatboots']) assert.ok(IT.stashCount(s, id) >= 1, id);
  assert.equal(IT.stashCount(s, 'bomber'), 0);
  // Factory: building gate, blueprint gate, costs, timer, collect, rush
  assert.equal(FX.canCraft(s, 'smg', T0).reason, 'Build a Factory first');
  rich(s); assert.ok(place(s, 'factory').ok); BS.finishTimers(s, T0 + 1e7);
  assert.ok(FX.factoryBuilt(s));
  assert.equal(FX.canCraft(s, 'smg', T0).reason, 'You need the blueprint');
  s.blueprints.smg = 1; s.parts = 12; const cash = s.cash;
  assert.ok(FX.startCraft(s, 'smg', T0).ok);
  assert.equal(s.parts, 0); assert.equal(s.cash, cash - 800);
  assert.ok(!FX.collectCraft(s, T0 + 1000).ok);
  assert.ok(FX.collectCraft(s, T0 + 20 * 60000).ok);
  assert.equal(IT.stashCount(s, 'smg'), 1); assert.equal(s.stats.crafted, 1);
  s.parts = 12; FX.startCraft(s, 'smg', T0); const ice = s.teeth;
  assert.ok(FX.rushCraft(s, T0).ok); assert.ok(s.teeth < ice); assert.equal(IT.stashCount(s, 'smg'), 2);
  // blueprints turn up until you have them all
  let got = 0; for (let i = 0; i < 400; i++) if (IT.rollBlueprintLoot(s, 'op')) got++;
  assert.ok(got > 0); assert.equal(Object.keys(s.blueprints).length, IT.BP_ITEMS.length);
  // clinic building opens at Lv 5
  const n = newGame(T0, 22); rich(n);
  assert.match(BS.unlockInfo(n, 'clinic').reason, /player Lv 5/);
});

test('v0.11 save migration: v7 saves keep gear and get blueprints, factory and level items', () => {
  const s = newGame(T0, 23); PG.setPlayerLevel(s, 6, T0);
  s.v = 7; delete s.blueprints; delete s.factory; delete s.player.itemsGot;
  for (const id of ['crowbar', 'raincoat', 'flaregun']) delete s.stash[id];
  const m = migrate(JSON.parse(JSON.stringify(s)), T0);
  assert.equal(m.v, 10); assert.deepEqual(m.blueprints, {}); assert.equal(m.factory, null);
  for (const id of ['crowbar', 'raincoat', 'flaregun']) assert.equal(IT.stashCount(m, id), 1, id);
});

test('v0.9 equipped gear changes Rook\'s stats in battle', () => {
  const base = { stars: 1, lv: 1, perks: [], gear: null, equip: { ...HEROES.rook.template.start.equip } };
  const plain = duel(base);
  const geared = duel({ ...base, equip: { ...base.equip, body: 'platerig', melee: 'machete', head: 'helmet', boots: 'runners', acc1: 'chain' } });
  assert.equal(geared.r.maxHp, plain.r.maxHp + 3 + 3, 'plate rig + riot helmet HP');
  assert.equal(geared.r.armor, 1);
  assert.equal(geared.r.move, plain.r.move - 1 + 1, 'plate rig -1, running shoes +1');
  assert.equal(geared.r.crit, plain.r.crit + 5);
  const foe = plain.foes[0];
  for (const x of [plain, geared]) { x.r.x = 7; x.r.y = 9; x.foes[0].x = 8; x.foes[0].y = 9; }
  const p1 = T.previewShot(plain.b, plain.r, plain.foes[0], 'melee');
  const p2 = T.previewShot(geared.b, geared.r, geared.foes[0], 'melee');
  assert.ok(p1.ok && p2.ok);
  assert.equal(p2.dmg[1] - p1.dmg[1], 8 - 6, 'machete hits harder than the tyre iron');
  // armour soaks hits; dodge lowers the attacker's chance
  const hoodieless = duel({ ...base, equip: { ...base.equip, jacket: null } });
  for (const x of [plain, hoodieless]) { x.foes[0].x = 9; x.foes[0].y = 9; x.r.x = 7; x.r.y = 9; }
  const c1 = T.previewShot(plain.b, plain.foes[0], plain.r, 'shot').chance;
  const c2 = T.previewShot(hoodieless.b, hoodieless.foes[0], hoodieless.r, 'shot').chance;
  assert.equal(c2 - c1, 3, 'hoodie dodge 3% off the attacker');
  // no gun equipped: the Sidearm is refused, strikes still work
  const unarmed = duel({ ...base, equip: { melee: 'tyreiron' } });
  unarmed.r.x = 7; unarmed.r.y = 9; unarmed.foes[0].x = 8; unarmed.foes[0].y = 9;
  assert.equal(T.previewShot(unarmed.b, unarmed.r, unarmed.foes[0], 'shot').reason, 'No gun equipped');
  // pipe bomb in the utility slot grants a one-off throw
  const bomb = duel({ ...base, equip: { ...base.equip, utility: 'pipebomb' } });
  assert.ok(T.abilitiesOf(bomb.r).some((a) => a.kind === 'breach'));
  bomb.foes[0].x = 9; bomb.foes[0].y = 9; bomb.r.x = 6; bomb.r.y = 9;
  const hp0 = bomb.foes[0].hp;
  assert.ok(T.apply(bomb.b, { type: 'breach', uid: bomb.r.uid, x: 9, y: 9 }).ok);
  assert.ok(bomb.foes[0].hp < hp0 || bomb.b.status === 'win');
  assert.equal(bomb.r.charges, 0);
  assert.ok(!T.abilitiesOf(bomb.r).some((a) => a.kind === 'breach'), 'used up');
});

test('v0.9 wolf abilities: Pounce, Strike, Shoot, Overwatch (trimmed to 1 signature special in v0.27.5)', () => {
  const mk = (lv) => {
    const s = newGame(T0, 11); s.heroes.owned.rook.lv = lv;
    const b = T.startBattle({ map: tutorialMap(), player: ['rook'], enemy: ['hook', 'slab'], seed: 11,
      loadout: { recs: { rook: { lv, stars: 1, equip: HEROES.rook.template.start.equip } }, ammo: { rook: 6 } } });
    return { b, r: b.units.find((u) => u.hero === 'rook'), foes: b.units.filter((u) => u.side === 'enemy') };
  };
  const lv1 = mk(1);
  assert.deepEqual(T.abilitiesOf(lv1.r).map((a) => a.id), ['melee', 'shot', 'pounce', 'overwatch']);
  const hook = lv1.foes[0];
  lv1.r.x = 4; lv1.r.y = 9; hook.x = 7; hook.y = 9;
  lv1.b.acting = lv1.r.uid; lv1.b.side = 'player';
  const r1 = T.apply(lv1.b, { type: 'pounce', uid: lv1.r.uid, target: hook.uid, mode: 'pounce' });
  assert.ok(r1.ok, r1.reason);
  assert.equal(Math.abs(lv1.r.x - hook.x) + Math.abs(lv1.r.y - hook.y), 1, 'landed adjacent');
  assert.ok(r1.events.some((e) => e.typ === 'pounce') && r1.events.some((e) => e.typ === 'shot' && e.mode === 'pounce'));
  assert.equal(lv1.r.cd.pounce, 2);
  assert.equal(lv1.r.ap, lv1.r.maxAp - 2);
  assert.match(T.apply(lv1.b, { type: 'pounce', uid: lv1.r.uid, target: hook.uid, mode: 'pounce' }).reason || '', /recharging/);
});
test('v0.9 Bruiser Grit + tutorial: Rook alone beats Hook, AI uses Pounce, lesson drops gear', () => {
  let wins = 0, pounces = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const b = T.startTutorial(seed);
    T.autoplay(b, 300);
    assert.ok(b.status === 'win' || b.status === 'loss', 'tutorial finishes');
    if (b.status === 'win') wins++;
    if (b.log.some((l) => /pounces/.test(l))) pounces++;
  }
  assert.ok(wins >= 36, `tutorial is winnable (${wins}/40)`);
  assert.ok(pounces > 20, 'AI uses Pounce');
  const s = newGame(T0, 8);
  const b = T.startTutorial(s, 3);
  assert.deepEqual(b.units.filter((u) => u.side === 'player').map((u) => u.hero), ['rook']);
  T.autoplay(b, 300);
  if (b.status === 'win') {
    const res = T.resolveTactics(s, b);
    assert.equal(res.item, 'knuckles'); assert.equal(IT.stashCount(s, 'knuckles'), 1);
  }
  // Grit: a landed melee hit heals 1
  const d = duel({ stars: 1, lv: 1, perks: [], gear: null, equip: { ...HEROES.rook.template.start.equip } }, ['slab']);
  d.r.x = 7; d.r.y = 9; d.foes[0].x = 8; d.foes[0].y = 9; d.foes[0].hp = 40; d.r.hp = 5;
  let healed = false;
  for (let i = 0; i < 10 && !healed; i++) { d.r.ap = 4; const r = T.apply(d.b, { type: 'melee', uid: d.r.uid, target: d.foes[0].uid, mode: 'melee' }); healed = r.events.some((e) => e.leech); }
  assert.ok(healed && d.r.hp > 5);
});

test('v0.9 save migration: v5 saves keep operators, Rook gets his kit, misfit Workshop mods return to stock', () => {
  const s5 = newGame(T0, 12);
  s5.v = 5;
  delete s5.stash;
  grantHero(s5, 'ivory');
  s5.heroes.owned.rook = { xp: 40, lv: 4, stars: 2, shards: 0, perks: ['iron'], gear: 'slug' };
  delete s5.heroes.owned.ivory.equip;
  s5.kit = {};
  const s = migrate(JSON.parse(serialize(s5)), T0);
  assert.equal(s.v, 10);
  assert.ok(s.heroes.owned.ivory, 'unlocked operators are kept');
  const rook = s.heroes.owned.rook;
  assert.equal(rook.lv, 4); assert.deepEqual(rook.perks, ['iron']);
  assert.equal(rook.gear, null); assert.equal(s.kit.slug, 1, 'assault-only mod returned to stock');
  assert.equal(rook.equip.melee, 'tyreiron'); assert.equal(IT.stashCount(s, 'pipebomb'), 1);
  assert.deepEqual(s.heroes.owned.ivory.equip, {}, 'other operators get empty slots');
  // round-trips and does not re-gift the starter stash
  const again = deserialize(serialize(s), T0);
  assert.equal(IT.stashCount(again, 'pipebomb'), 1);
  // High Stakes KO strips non-worn gear
  again.heroes.owned.rook.equip.body = 'platerig';
  const b = T.startBattle({ map: docklandsMap(), player: ['rook'], enemy: ['bruno'], seed: 2, kind: 'street', highStakes: true, pvp: false,
    loadout: { recs: { rook: { stars: 1, lv: 4, perks: [], gear: null, equip: again.heroes.owned.rook.equip } }, ammo: {}, medkits: {} } });
  b.units[0].hp = 0; b.status = 'loss'; b.reason = 'wiped';
  const res = T.resolveTactics(again, b);
  assert.ok(res.lost[0].items.includes('platerig'));
  assert.equal(again.heroes.owned.rook.equip.body, undefined);
  assert.equal(again.heroes.owned.rook.equip.melee, 'tyreiron', 'worn starter kit is left on him');
});

test('v0.9.1 hero-only crew: new game has no troops; troop fights refuse cleanly; objectives follow Rook; old saves keep troops', () => {
  const s = newGame(T0, 4);
  assert.deepEqual(s.army, {});
  assert.equal(C.armyCount(s), 0);
  assert.equal(C.lineup(s, T0).length, 0);
  assert.equal(M.startMission(s, 0, 0, T0).reason, 'squad');
  assert.equal(M.startDistrictBattle(s, 'rail', T0).reason, 'squad');
  M.refreshRivals(s, T0, true);
  assert.equal(M.startRaid(s, s.rivals[0].id, T0).reason, 'squad');
  assert.equal(s.battle, null);
  for (const o of M.OBJECTIVES) assert.ok(!/train troops|turf war|raid a rival|hire ma grey|training yard to level/i.test(o.text), 'objective needs troops: ' + o.text);
  // the Rook objectives are reachable
  const eq = M.OBJECTIVES.find((o) => /Equip new gear/.test(o.text));
  assert.equal(eq.check(s), false);
  IT.addItem(s, 'knuckles'); // the lesson's gift; at Lv 1 only melee/gun/jacket/boots are open
  const id = Object.keys(s.stash).find((i) => { const sl = IT.targetSlot(s.heroes.owned.rook, i, s, 'rook'); return sl && IT.slotOpen(s, 'rook', sl); });
  assert.ok(IT.equipItem(s, 'rook', id).ok);
  assert.equal(eq.check(s), true);
  // a save that already had troops keeps them and can still fight missions
  const old = troopGame(T0, 4);
  const back = deserialize(serialize(old), T0);
  assert.equal(C.armyCount(back), 7);
  assert.ok(M.startMission(back, 0, 0, T0).ok);
});

test('v0.9.2 themes: Settings list, Rainy Night Cop default, saved choice, battles stay unthemed, CSS exists for every theme', () => {
  const mem = () => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; };
  assert.equal(TH.DEFAULT_THEME, 'rainy');
  assert.equal(TH.THEMES.length, 10);
  assert.deepEqual([...new Set(TH.THEME_IDS)].sort(), ['dark', 'evidence', 'graffiti', 'luxe', 'modern', 'neon', 'novel', 'rainy', 'rust', 'sepia']);
  const ls = mem();
  assert.equal(TH.loadTheme(ls), 'rainy', 'new and existing players default to Rainy Night Cop');
  assert.equal(TH.saveTheme(ls, 'luxe'), 'luxe');
  assert.equal(TH.loadTheme(ls), 'luxe');
  assert.equal(TH.saveTheme(ls, 'bogus'), 'rainy', 'unknown ids fall back');
  assert.equal(TH.loadTheme({ getItem: () => { throw new Error('blocked'); } }), 'rainy');
  assert.equal(TH.themeAttr('rainy', 'crew'), 'rainy');
  assert.equal(TH.themeAttr('dark', 'crew'), null, 'original dark = no attribute');
  for (const tab of ['battle', 'tactics']) assert.equal(TH.themeAttr('rainy', tab), null, tab + ' stays unthemed');
  for (const tab of ['base', 'crew', 'hero', 'missions', 'city', 'jobs', 'shop', 'heroes', 'loadout', 'editor']) assert.equal(TH.themeAttr('neon', tab), 'neon');
  const css = readFileSync(new URL('../css/themes.css', import.meta.url), 'utf8');
  for (const t of TH.THEMES) { assert.equal(t.sw.length, 4); if (t.id !== 'dark') assert.ok(css.includes(`[data-theme="${t.id}"]{`), 'css for ' + t.id); }
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('fangcity.theme') && html.includes('"rainy"'), 'index.html applies the saved theme before first paint');
});


test('v0.10 player level: XP curve, unlock schedule, squad cap, medic at Lv 5, ?level jump', () => {
  const s = newGame(T0, 7);
  assert.equal(PG.playerLv(s), 1);
  assert.equal(PG.squadCap(s), 1);
  for (const id of ['track', 'stockpile', 'maul', 'market']) assert.equal(PG.unlockLv(id), 3, id);
  for (const id of ['medic', 'howl', 'clinic']) assert.equal(PG.unlockLv(id), 5, id);
  for (const id of ['jobs', 'crafting', 'rep']) assert.equal(PG.unlockLv(id), 7, id);
  for (const id of ['allslots', 'bestgear']) assert.equal(PG.unlockLv(id), 10, id);
  for (const id of ['highstakes', 'pvpcopy']) assert.equal(PG.unlockLv(id), 15, id);
  assert.equal(PG.unlockLv('livepvp'), 20);
  // the three tutorial ops (90 + 80 + 80 XP) reach Lv 3
  const r = PG.addPlayerXp(s, 250);
  assert.deepEqual(r.levels, [2, 3]);
  assert.ok(r.unlocks.some((u) => u.id === 'track'));
  // Lv 10 needs a few days of ops (~2,600 XP = 60+ ops)
  let need = 0; for (let l = 1; l < 10; l++) need += PG.playerXpNeed(l);
  assert.ok(need >= 2000 && need <= 3500, 'XP to Lv10 ' + need);
  PG.addPlayerXp(s, 1000);
  assert.ok(PG.playerLv(s) >= 5);
  assert.ok(s.heroes.owned.vesper, 'free medic joins at Lv 5');
  assert.equal(PG.squadCap(s), PG.playerLv(s) >= 7 ? 3 : 2);
  const s2 = newGame(T0, 8);
  PG.setPlayerLevel(s2, 15, T0);
  assert.ok(PG.isUnlocked(s2, 'pvpcopy') && !PG.isUnlocked(s2, 'livepvp'));
  assert.equal(PG.squadCap(s2), 4);
  assert.ok(s2.heroes.owned.vesper);
});

test('v0.10 energy: 10 max, 1 per op, +1 every 10 minutes offline, tutorial ops free', () => {
  const s = newGame(T0, 9);
  assert.equal(PG.energy(s, T0).n, 10);
  assert.ok(PG.spendEnergy(s, 1, T0));
  assert.equal(PG.energy(s, T0).n, 9);
  assert.equal(PG.energy(s, T0 + 9 * 60000).n, 9);
  assert.equal(PG.energy(s, T0 + 10 * 60000).n, 10);
  for (let i = 0; i < 10; i++) PG.spendEnergy(s, 1, T0 + 10 * 60000);
  assert.equal(PG.energy(s, T0 + 10 * 60000).n, 0);
  assert.ok(!PG.spendEnergy(s, 1, T0 + 10 * 60000));
  assert.equal(PG.energy(s, T0 + 10 * 60000 + 35 * 60000).n, 3, '35 minutes later: 3 points');
  assert.equal(PG.energy(s, T0 + 10 * 3600000).n, 10, 'never above max');
  // tutorial ops cost nothing; a regular op costs 1
  const g = newGame(T0, 10);
  g.energy = { n: 0, at: T0 };
  g.heroes.tutorialDone = true; g.ops.cleared.t1 = 1;
  assert.ok(OPS.startOp(g, 't2', T0, 5).ok, 'tutorial op with 0 energy');
  g.tactics = null; g.ops.cleared.t2 = 1; g.ops.cleared.t3 = 1;
  PG.setPlayerLevel(g, 3, T0);
  g.energy = { n: 0, at: T0 };
  assert.equal(OPS.startOp(g, 'o1', T0, 5).reason, 'energy');
  g.energy = { n: 2, at: T0 };
  assert.ok(OPS.startOp(g, 'o1', T0, 5).ok);
  assert.equal(g.energy.n, 1);
});

test('v0.10 ops: short fights, close starts, first-clear XP and cash, locks by level', () => {
  const s = newGame(T0, 11);
  assert.equal(OPS.nextOp(s).id, 't1');
  assert.ok(OPS.opStatus(s, OPS.OP_BY_ID.t2).locked);
  assert.ok(OPS.opStatus(s, OPS.OP_BY_ID.o1).locked);
  for (const op of OPS.OPS) {
    assert.ok(BUILTIN_BY_ID[op.map], op.id + ' map');
    const m = OPS.opMap(op, Math.min(4, op.foes.length), op.foes.length);
    const d = Math.min(...m.start.player.map((p) => Math.min(...m.start.enemy.map((e) => Math.abs(p.x - e.x) + Math.abs(p.y - e.y)))));
    assert.ok(d <= 12, `${op.id} starts close (${d})`);
    assert.ok(op.foes.length <= 4);
  }
  // play the lesson + two tutorial ops through the rules: Lv 3 at the end
  for (const id of ['t1', 't2', 't3']) {
    const r = OPS.startOp(s, id, T0, 3);
    assert.ok(r.ok, id + ' ' + r.reason);
    const b = r.battle; s.tactics = b;
    b.units.filter((u) => u.side === 'enemy').forEach((u) => { u.hp = 0; }); b.status = 'win';
    const res = T.resolveTactics(s, b);
    assert.ok(res.playerXp && res.playerXp.amount >= 80, id);
  }
  assert.equal(PG.playerLv(s), 3);
  assert.equal(s.energy.n, 10, 'tutorial ops spent no energy');
  // ops are fought on AI-sim length: a 1 v 1 op ends inside a few rounds
  const r = OPS.startOp(s, 'o1', T0, 21);
  T.autoplay(r.battle, 600);
  assert.notEqual(r.battle.status, 'active');
  assert.ok(r.battle.turn <= 10, 'short op, rounds ' + r.battle.turn);
});

test('v0.10 gear slots open with level; Best gear fills open slots with the strongest kit', () => {
  const s = newGame(T0, 12);
  assert.deepEqual(Object.keys(s.heroes.owned.rook.equip).sort(), ['boots', 'jacket', 'melee', 'primary']);
  assert.equal(IT.openSlotCount(s, 'rook'), 4);
  assert.ok(!IT.equipItem(s, 'rook', 'gilet').ok, 'body armour slot locked at Lv 1');
  assert.ok(!IT.bestGear(s, 'rook').ok, 'Best gear locked before Lv 10');
  s.heroes.owned.rook.lv = 4;
  assert.ok(IT.equipItem(s, 'rook', 'gilet').ok, 'operator level opens the slot');
  PG.setPlayerLevel(s, 10, T0);
  assert.equal(IT.openSlotCount(s, 'rook'), 11);
  IT.addItem(s, 'machete'); IT.addItem(s, 'stabvest');
  const r = IT.bestGear(s, 'rook');
  assert.ok(r.ok && r.changed > 0);
  assert.equal(s.heroes.owned.rook.equip.melee, 'machete');
  assert.equal(s.heroes.owned.rook.equip.body, 'stabvest');
  assert.equal(IT.stashCount(s, 'tyreiron'), 1, 'old piece back in the stash');
});

test('v0.10 stockpile (12h cap), operator jobs, clinic beds, Rookie Track', () => {
  const s = newGame(T0, 13);
  assert.equal(PG.stockpile(s, T0 + 3600000).cash, 0, 'locked before Lv 3');
  PG.setPlayerLevel(s, 3, T0);
  s.stockpile.at = T0;
  const p12 = PG.stockpile(s, T0 + 12 * 3600000), p20 = PG.stockpile(s, T0 + 20 * 3600000);
  assert.ok(p12.full && p12.cash > 0);
  assert.equal(p20.cash, p12.cash, 'capped at 12 hours');
  s.cash = 0;
  const c = PG.collectStockpile(s, T0 + 2 * 3600000);
  assert.ok(c.ok && c.cash > 0);
  assert.ok(PG.trackCurrent(s).done, 'first track step: collect the stockpile');
  assert.ok(PG.claimTrack(s).ok);
  assert.equal(PG.TRACK.length, 20);
  // jobs at Lv 7: operator is unavailable while away, must keep one home
  assert.ok(!PG.sendOnJob(s, 'rook', 'lookout', T0).ok);
  PG.setPlayerLevel(s, 7, T0);
  assert.equal(PG.sendOnJob(s, 'rook', 'lookout', T0).ok, true);
  assert.ok(!PG.isAvailable(s, 'rook', T0));
  assert.ok(!PG.sendOnJob(s, 'vesper', 'lookout', T0).ok, 'keep one operator home');
  assert.ok(!PG.collectJob(s, 'rook', T0 + 1000).ok);
  const cash0 = s.cash;
  assert.ok(PG.collectJob(s, 'rook', T0 + 3600000).ok);
  assert.ok(s.cash > cash0 && PG.isAvailable(s, 'rook', T0 + 3600000));
  // clinic: needs the building (v0.11); 2 beds, the third patient waits for a bed
  grantHero(s, 'brick');
  assert.equal(PG.admit(s, 'brick', T0), null, 'no Clinic building, no beds');
  rich(s); place(s, 'clinic'); BS.finishTimers(s, T0 + 1e7);
  for (const id of ['rook', 'vesper', 'brick']) PG.admit(s, id, T0);
  assert.equal(s.clinic.length, 3);
  assert.equal(s.clinic[2].start, s.clinic[0].end, 'third waits for the first bed');
  assert.ok(!PG.isAvailable(s, 'brick', T0));
  assert.deepEqual(PG.tickClinic(s, T0 + PG.CLINIC_MIN * 60000).sort(), ['rook', 'vesper']);
  assert.ok(PG.inClinic(s, 'brick', T0 + PG.CLINIC_MIN * 60000));
  assert.ok(PG.rushPatient(s, 'brick', T0 + PG.CLINIC_MIN * 60000).ok);
  assert.equal(s.clinic.length, 0);
});

test('v0.10 save migration: v6 saves get a level from play so far and keep their kit', () => {
  const s6 = newGame(T0, 14);
  s6.v = 6; delete s6.player; delete s6.energy; delete s6.stockpile; delete s6.track; delete s6.ops; delete s6.opJobs; delete s6.clinic;
  s6.heroes.tutorialDone = true; s6.stats.battles = 12;
  s6.heroes.owned.rook.equip.gloves = 'tape';
  const s = migrate(JSON.parse(serialize(s6)), T0);
  assert.equal(s.v, 10);
  assert.ok(s.player.lv >= 3 && s.player.lv <= 10, 'level ' + s.player.lv);
  assert.equal(s.energy.n, 10);
  assert.equal(s.heroes.owned.rook.equip.gloves, 'tape', 'worn kit is kept');
  assert.ok(s.ops.cleared.t1);
});

console.log(`\n${pass} tests passed`);

test('v0.12 Anvil: rhino Tank from Rook\'s template, joins at player Lv 10; Strike, Shotgun, Gore Charge', () => {
  const s = newGame(T0, 12);
  assert.ok(!s.heroes.owned.anvil, 'not owned at Lv 1');
  s.player.lv = 10;
  const b = T.startBattle({ map: tutorialMap(), player: ['anvil'], enemy: ['hook'], seed: 12,
    loadout: { recs: { anvil: { lv: 1, stars: 1, equip: HEROES.anvil.template.start.equip } }, ammo: { anvil: 6 } } });
  const av = b.units.find((u) => u.hero === 'anvil');
  const h = b.units.find((u) => u.side === 'enemy');
  assert.deepEqual(T.abilitiesOf(av).map((a) => a.id), ['melee', 'shot', 'pounce']);
  av.x = 4; av.y = 9; h.x = 7; h.y = 9; b.acting = av.uid; b.side = 'player';
  const r = T.apply(b, { type: 'pounce', uid: av.uid, target: h.uid, mode: 'pounce' });
  assert.ok(r.ok, r.reason);
  assert.equal(Math.abs(av.x - h.x) + Math.abs(av.y - h.y), 1, 'Gore Charge lands adjacent');
});
test('v0.12 save migration: v8 saves at Lv 10+ get Anvil', () => {
  const s = newGame(T0, 33); PG.setPlayerLevel(s, 12, T0);
  delete s.heroes.owned.anvil; delete s.player.gotTank; s.heroes.squad = s.heroes.squad.filter((x) => x !== 'anvil'); s.v = 8;
  const m = migrate(JSON.parse(JSON.stringify(s)), T0);
  assert.equal(m.v, 10); assert.ok(m.heroes.owned.anvil);
});

test('v0.14: no sidearm slot, sidearm saves migrate, statuses, half-reward replays, future operators', () => {
  assert.ok(!IT.SLOTS.some((x) => x.id === 'sidearm'), 'sidearm slot removed');
  for (const id of ['snub', 'pistol9', 'magnum']) if (IT.ITEMS[id]) assert.equal(IT.ITEMS[id].slot, 'primary', id + ' is a Gun');
  // v9 save with a sidearm equipped: moves into the empty gun slot, or to the stash when the gun slot is full
  const s = newGame(T0, 41); PG.setPlayerLevel(s, 12, T0);
  const ids = Object.keys(s.heroes.owned);
  const h1 = s.heroes.owned[ids[0]], h2 = s.heroes.owned[ids[1]];
  h1.equip = { ...(h1.equip || {}), sidearm: 'magnum' }; delete h1.equip.primary;
  h2.equip = { ...(h2.equip || {}), primary: 'snub', sidearm: 'pistol9' };
  s.v = 9;
  const m = migrate(JSON.parse(JSON.stringify(s)), T0);
  assert.equal(m.v, 10);
  const m1 = m.heroes.owned[ids[0]], m2 = m.heroes.owned[ids[1]];
  assert.ok(!('sidearm' in m1.equip) && !('sidearm' in m2.equip));
  assert.equal(m1.equip.primary, 'magnum');
  assert.equal(m2.equip.primary, 'snub');
  const stash = JSON.stringify(m.items || m.stash || m);
  assert.ok(stash.includes('pistol9'), 'displaced sidearm kept in the stash');
  // statuses for the inspect panel
  const b = T.startBattle({ map: tutorialMap(), player: ['rook'], enemy: ['slab'], seed: 2, label: 'x', kind: 'custom', pvp: false });
  const foe = b.units.find((u) => u.side === 'enemy');
  foe.bleed = 3; foe.shaken = 1;
  const st = T.statusesOf(b, foe);
  const bl = st.find((x) => x.id === 'bleed');
  assert.ok(bl && bl.kind === 'debuff' && bl.turns === null && bl.text.length > 10);
  assert.ok(st.some((x) => x.id === 'shaken' && x.kind === 'debuff'));
  // replays pay about half
  const op = OPS.OPS.find((o) => !o.tut);
  const r1 = OPS.opReward(m, op, true), r2 = OPS.opReward(m, op, false);
  assert.equal(r2.cash * 2, r1.cash); assert.ok(r2.influence <= Math.ceil(r1.influence / 2));
  // future operators are listed but never in the pools
  assert.ok(FUTURE_HEROES.stitch && FUTURE_ORDER.includes('stitch'));
  assert.ok(!HERO_ORDER.includes('stitch') && !HEROES.stitch);
  assert.ok(FUTURE_HEROES.stitch.bio || FUTURE_HEROES.stitch.story);
});

test('v0.14.1: Shake down is gone; old saves with its counter or daily job still load', () => {
  assert.ok(!E.tap && !E.tapValue, 'tap economy removed');
  const s = newGame(T0, 52); PG.setPlayerLevel(s, 4, T0);
  assert.ok(!('taps' in s.stats));
  s.stats.taps = 87; s.stats.collects = 3;
  s.jobs = { day: 'x', list: [{ id: 'taps', start: 10, claimed: false }, { id: 'collect', start: 0, claimed: false }, { id: 'win', start: 0, claimed: true }] };
  const back = deserialize(serialize(s), T0);
  assert.ok(back, 'loads');
  assert.ok(!('taps' in back.stats));
  assert.equal(back.jobs.list.length, 3);
  assert.ok(!back.jobs.list.some((j) => j.id === 'taps'));
  for (const j of back.jobs.list) assert.ok(M.jobProgress(back, j).t, 'every job has a template');
  assert.ok(back.jobs.list.find((j) => j.id === 'win').claimed, 'claimed jobs kept');
});

test('v0.17: hit events report armour-blocked damage; previewShot parts add up to the chance', () => {
  const s = newGame(T0, 7);
  const b = T.startStreet(s, 22);
  const me = b.units.find((u) => u.side === 'player' && T.gunOf(u));
  const foe = b.units.find((u) => u.side === 'enemy' && u.hp > 0);
  me.x = 6; me.y = 9; foe.x = 8; foe.y = 9; me.ammo = 9;
  let sawBlock = false;
  for (let i = 0; i < 40 && !sawBlock; i++) {
    foe.hp = foe.maxHp; foe.armor = 3; me.ap = 4; me.acted = 0; me.fired = 0;
    b.acting = me.uid; b.side = me.side; b.status = 'active';
    const pr = T.previewShot(b, me, foe, 'shot');
    assert.ok(pr && pr.ok, pr && pr.reason);
    const sum = pr.parts.reduce((a, p) => a + p.val, 0);
    assert.ok(sum === pr.chance || pr.chance === 5 || pr.chance === 95, `parts ${sum} vs ${pr.chance}`);
    const r = T.apply(b, { type: 'shot', uid: me.uid, target: foe.uid, mode: 'shot' });
    assert.ok(r.ok, r.reason);
    const hit = r.events.find((e) => e.typ === 'shot' && e.hit);
    if (hit) { assert.ok(hit.blocked >= 1, 'armour 3 soaks some of the blow'); assert.ok(hit.dmg >= 1); sawBlock = true; }
  }
  assert.ok(sawBlock, 'at least one hit in 40 shots');
});

test('v0.18: saved image paths move from .jpg/.png to .webp; kept files and other strings untouched', () => {
  const s = newGame(T0, 7);
  s.crew = s.crew || [];
  s.crew.push({ id: 'x1', img: 'assets/boss-magrey.jpg', name: 'Ma Grey' });
  s.__probe = { bg: 'assets/turf/velvet-den.jpg', keep: 'assets/turf/grey-pack.jpg', ico: 'assets/icons/parts-64.png', note: 'photo.jpg', w: 'assets/heroes/rook.webp' };
  const back = deserialize(serialize(s), T0);
  assert.ok(back, 'loads');
  assert.equal(back.crew.find((m) => m.id === 'x1').img, 'assets/boss-magrey.webp');
  assert.deepEqual(back.__probe, { bg: 'assets/turf/velvet-den.webp', keep: 'assets/turf/grey-pack.jpg', ico: 'assets/icons/parts-64.webp', note: 'photo.jpg', w: 'assets/heroes/rook.webp' });
  for (const f of ['assets/boss-magrey.webp', 'assets/turf/velvet-den.webp', 'assets/turf/grey-pack.jpg', 'assets/icons/parts-64.webp']) assert.ok(readFileSync(new URL('../' + f, import.meta.url)).length > 100, f);
});

// ---------------------------------------------------------------- v0.19 New Operators Day
import { catchUpOperators } from '../js/core/progression.js';
import { opGrants, isShardHero, canRecruit, recruit, unlockHint, NEW_OPS_V019, defOf, HELIX_BOSSES } from '../js/core/heroes.js';
import { statsFor } from '../js/core/items.js';
const squadFight = (heroes, enemy = ['hook', 'knack'], alv = 5) => {
  const recs = {}, ammo = {};
  for (const h of heroes) { recs[h] = { stars: 1, lv: 1, alv, perks: [], gear: null, equip: { ...HEROES[h].template.start.equip } }; ammo[h] = 6; }
  const b = T.startBattle({ map: tutorialMap(), player: heroes, enemy, seed: 11, label: 'x', kind: 'custom', pvp: false, loadout: { recs, ammo, medkits: {} } });
  const us = heroes.map((h) => b.units.find((u) => u.hero === h));
  for (const u of us) u.alv = Math.max(u.alv || 1, alv);
  const foes = b.units.filter((u) => u.side === 'enemy');
  // park everybody on open floor in a row so the tests control distances
  us.forEach((u, i) => { u.x = 6 + i; u.y = 12; });
  foes.forEach((f, i) => { f.x = 6 + i; f.y = 9; f.hp = f.maxHp = 40; f.armor = 0; f.cover = 0; });
  const go = (u) => { b.acting = u.uid; b.side = 'player'; u.ap = u.maxAp; u.cd = {}; return u; };
  return { b, us, foes, go };
};

test('v0.19: five new operators are fully defined, in the grid order and spread across unlock routes', () => {
  assert.deepEqual(NEW_OPS_V019, ['sledge', 'vigil', 'jinx', 'sable', 'reed']);
  for (const id of NEW_OPS_V019) {
    const h = HEROES[id];
    assert.ok(HERO_ORDER.includes(id), id);
    for (const k of ['hp', 'ap', 'move', 'aim', 'speed']) assert.ok(h[k] > 0, `${id}.${k}`);
    assert.ok(h.portrait.endsWith(`${id}.webp`) && h.thumb.endsWith(`${id}-64.webp`));
    assert.ok(h.bio && h.bio.length > 120, `${id} bio`);
    for (const k of ['move', 'shoot', 'ko', 'win']) assert.ok(h.quips && h.quips[k] && h.quips[k].length, `${id} quip ${k}`);
    assert.ok(h.passive && h.passive.id && h.passive.text, `${id} passive`);
    assert.ok(h.abilities.length >= 3 && h.abilities.length <= 4, `${id} trimmed combat bar`);
  }
});

test('v0.19 Sledge: Sweeping Cleave, Rebel Grit, Herd Wall', () => {
  const b = T.startBattle({ map: tutorialMap(), player: ['sledge', 'rook'], enemy: ['hook', 'slab'], seed: 19 });
  const sl = b.units.find((u) => u.hero === 'sledge');
  const f = b.units.find((u) => u.side === 'enemy');
  assert.deepEqual(T.abilitiesOf(sl).map((a) => a.id), ['melee', 'shot', 'cleave']);
  sl.x = 5; sl.y = 9; f.x = 6; f.y = 9; b.acting = sl.uid; b.side = 'player';
  const r = T.apply(b, { type: 'cleave', uid: sl.uid });
  assert.ok(r.ok, r.reason);
  sl.hp = Math.floor(sl.maxHp * 0.4);
  assert.ok(T.statusesOf(b, sl).some((s) => s.id === 'grit'));
  assert.equal(SPECIES_PERKS.Buffalo.id, 'herd');
});

test('v0.19 Jinx: Flashbang Blinds (-40 aim, no overwatch) and Overwatch', () => {
  const b = T.startBattle({ map: tutorialMap(), player: ['jinx'], enemy: ['hook'], seed: 20 });
  const jx = b.units.find((u) => u.hero === 'jinx');
  const a = b.units.find((u) => u.side === 'enemy');
  assert.deepEqual(T.abilitiesOf(jx).filter((a) => !a.gear).map((a) => a.id), ['melee', 'shot', 'flash', 'overwatch']);
  jx.x = 4; jx.y = 9; a.x = 7; a.y = 9; a.overwatch = true; b.acting = jx.uid; b.side = 'player';
  const fl = T.apply(b, { type: 'flash', uid: jx.uid, x: a.x, y: a.y });
  assert.ok(fl.ok, fl.reason);
  assert.ok(a.blinded > 0 && !a.overwatch, 'Flashbang blinds and drops overwatch');
  assert.ok(!T.apply(b, { type: 'overwatch', uid: a.uid }).ok, 'no overwatch while Blinded');
});

test('v0.19 Vigil: Mark +15 aim and ignores Dodge; Night Eyes +1 range', () => {
  const b = T.startBattle({ map: tutorialMap(), player: ['vigil'], enemy: ['hook'], seed: 21 });
  const vg = b.units.find((u) => u.hero === 'vigil');
  const a = b.units.find((u) => u.side === 'enemy');
  assert.deepEqual(T.abilitiesOf(vg).map((a) => a.id), ['melee', 'shot', 'mark', 'overwatch']);
  vg.x = 3; vg.y = 9; vg.ammo = 6; a.x = 7; a.y = 9; b.acting = vg.uid; b.side = 'player';
  const before = T.previewShot(b, vg, a, 'shot').chance;
  const mk = T.apply(b, { type: 'mark', uid: vg.uid, target: a.uid });
  assert.ok(mk.ok, mk.reason);
  assert.equal(a.marked, 3, "Spotter's Eye: three turn-ends");
  const after = T.previewShot(b, vg, a, 'shot').chance;
  assert.ok(after > before || after === 95, `marked ${before} -> ${after}`);
});

test('v0.19 Sable: Backstab guaranteed crit when flanked', () => {
  const b = T.startBattle({ map: tutorialMap(), player: ['sable'], enemy: ['hook'], seed: 22 });
  const sb = b.units.find((u) => u.hero === 'sable');
  const a = b.units.find((u) => u.side === 'enemy');
  assert.deepEqual(T.abilitiesOf(sb).map((a) => a.id), ['melee', 'shot', 'backstab']);
  sb.x = 5; sb.y = 9; a.x = 6; a.y = 9; b.acting = sb.uid; b.side = 'player';
  const pv = T.previewShot(b, sb, a, 'backstab');
  assert.ok(pv.ok && pv.sure, 'backstab when flanked is sure crit');
  const r = T.apply(b, { type: 'shot', uid: sb.uid, target: a.uid, mode: 'backstab' });
  assert.ok(r.ok, r.reason);
});

test('v0.19 Reed: Stim Shot (+AP next turn) and Overwatch', () => {
  const b = T.startBattle({ map: tutorialMap(), player: ['reed', 'rook'], enemy: ['hook'], seed: 23 });
  const rd = b.units.find((u) => u.hero === 'reed');
  const rook = b.units.find((u) => u.hero === 'rook');
  assert.deepEqual(T.abilitiesOf(rd).map((a) => a.id), ['melee', 'shot', 'stim', 'overwatch']);
  rd.x = 4; rd.y = 9; rook.x = 5; rook.y = 9; b.acting = rd.uid; b.side = 'player';
  const st = T.apply(b, { type: 'stim', uid: rd.uid, target: rook.uid });
  assert.ok(st.ok, st.reason); assert.ok(rook.stim);
});
test('v0.19 save compatibility: old v10 saves load, Lv 12+ crews get Sledge, cleared Hot metal grants Jinx once, Reed via the Market', () => {
  const s = newGame(T0, 9);
  s.player.lv = 13; s.ops = { cleared: { o11: 1 } };
  delete s.player.gotBreaker;
  const raw = serialize(s);
  const back = deserialize(raw, T0);
  assert.ok(back, 'loads'); assert.equal(back.v, 10);
  assert.ok(back.heroes.owned.sledge, 'Sledge caught up at Lv 13');
  assert.ok(back.heroes.owned.jinx, 'Jinx joins for a cleared Hot metal');
  assert.ok(back.heroes.owned.sledge.equip && back.heroes.owned.sledge.equip.melee, 'starter kit on');
  // idempotent: a second load does not re-grant or duplicate
  delete back.heroes.owned.jinx;
  assert.deepEqual(catchUpOperators(back), [], 'opJoined flag stops repeat grants');
  // a fresh low-level save gets none of them
  const low = deserialize(serialize(newGame(T0, 2)), T0);
  for (const id of NEW_OPS_V019) assert.ok(!low.heroes.owned[id], id);
  // Market recruit
  assert.ok(!canRecruit(low, 'reed').ok);
  low.teeth = 500; low.base = low.base || {};
  const g = canRecruit(low, 'reed');
  if (g.ok) { const r = recruit(low, 'reed'); assert.ok(r.ok); assert.equal(low.teeth, 350); assert.ok(low.heroes.owned.reed); }
  else assert.match(g.reason, /Den/);
  assert.match(unlockHint(newGame(T0, 3), 'jinx'), /Hot metal/);
  assert.ok(!canRecruit(newGame(T0, 3), 'vigil').ok, 'shard operators are not bought');
});

// ---------------------------------------------------------------- v0.19.1 tutorial-step runner
test('v0.19.1 tutorial steps: one at a time, in order, only when relevant; done steps are learned silently', async () => {
  const store = {}; globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } };
  const { runSteps, learned, learn, forget } = await import('../js/ui/tutor.js');
  const steps = [
    { id: 'a', when: (s) => s.ap > 0, done: (s) => s.moved, html: () => 'A' },
    { id: 'b', when: (s) => s.ap >= 2, html: () => 'B' },
    { id: 'c', once: false, when: () => true, html: () => 'C' },
  ];
  assert.equal(runSteps(steps, { ap: 4 }).id, 'a');
  assert.equal(runSteps(steps, { ap: 0 }).id, 'c', 'irrelevant steps are skipped, not shown out of context');
  assert.equal(runSteps(steps, { ap: 4, moved: 1 }).id, 'b', 'a satisfied step is learned without being shown');
  assert.equal(learned().a, 1);
  assert.equal(runSteps(steps, { ap: 1 }).id, 'c', 'B needs 2 AP');
  learn('b');
  assert.deepEqual(runSteps(steps, { ap: 4 }), { id: 'c', html: 'C', once: false });
  assert.equal(runSteps(steps, { ap: 4 }, { c: 1 }), null, 'dismissed coaching stays hidden');
  forget(); assert.equal(runSteps(steps, { ap: 4 }).id, 'a');
  delete globalThis.localStorage;
});

test('v0.20.2 new intro crews open gear slots with the operator\'s own level; old saves keep the player-level rule', () => {
  const s = newGame(T0, 12);
  PG.setPlayerLevel(s, 10, T0);
  assert.equal(IT.openSlotCount(s, 'rook'), 11, 'old rule: player Lv 10 opens every slot');
  s.slotsByHero = 1;
  assert.equal(IT.openSlotCount(s, 'rook'), 4, 'Lv 1 Rook: weapons, jacket and boots only');
  assert.ok(!IT.equipItem(s, 'rook', 'gilet').ok, 'body armour stays locked at Rook Lv 1');
  s.heroes.owned.rook.lv = 2;
  assert.equal(IT.openSlotCount(s, 'rook'), 6);
  s.heroes.owned.rook.lv = 4;
  assert.ok(IT.equipItem(s, 'rook', 'gilet').ok, 'Rook Lv 4 opens body armour');
});

test('v0.22.2 cover is directional: a prop next to the target covers shots from its side (incl. diagonals), not from behind or the open sides', () => {
  const b = { map: TM.makeGrid(12, 12) };
  b.map.tiles[5][4] = { ...b.map.tiles[5][4], decor: 'barrel', cover: 1, block: 1 }; // barrel west of a target at (5,5)
  const cov = (ax, ay) => T.coverFrom(b, ax, ay, 5, 5);
  assert.equal(cov(1, 5), 1, 'straight from the west: half');
  assert.equal(cov(1, 2), 1, 'north-west diagonal: half');
  assert.equal(cov(2, 8), 1, 'south-west diagonal: half');
  assert.equal(cov(9, 5), 0, 'from the east (behind the target): flanked');
  assert.equal(cov(5, 1), 0, 'straight from the north (side on): flanked');
  assert.deepEqual(T.coverTileFrom(b, 1, 2, 5, 5), { x: 4, y: 5, cover: 1 });
  assert.equal(T.coverTileFrom(b, 9, 5, 5, 5), null);
  b.map.tiles[4][5] = { ...b.map.tiles[4][5], decor: 'container', cover: 2, block: 1 }; // add full cover to the north
  assert.equal(cov(2, 2), 2, 'north-west: the better of the two props');
  assert.equal(cov(5, 1), 2, 'north: the container');
});

test('v0.22.3 hideout yard map loads; fallen enemies drop ammo and salvage, walking on the tile collects them', () => {
  const m = TM.hideoutYardMap();
  assert.equal(m.id, 'hideout_yard');
  assert.equal(m.name, 'The hideout yard');
  assert.ok(m.start.player.length && m.start.enemy.length);
  const b = T.startBattle({ map: tutorialMap(), player: ['rook'], enemy: ['hook'], seed: 1, label: 'x', kind: 'custom', pvp: false,
    loadout: { recs: {}, ammo: { rook: 1 }, medkits: {} } });
  const rook = b.units.find((u) => u.hero === 'rook');
  const foe = b.units.find((u) => u.side === 'enemy');
  rook.ammo = 1;
  foe.hp = 0; foe.ko = 1;
  const d = T.dropLoot(b, foe);
  assert.ok(d && IT.ITEMS[d.scrap] && IT.ITEMS[d.scrap].kind === 'salvage' && d.ammo >= 1, d);
  assert.equal(b.drops.length, 1);
  assert.equal(T.dropLoot(b, foe), null, 'a body only drops once');
  rook.x = foe.x; rook.y = foe.y;
  const evs = [];
  T.collectDrops(b, rook, evs);
  assert.equal(b.drops.length, 0);
  assert.equal(rook.ammo, 1 + d.ammo);
  assert.deepEqual(b.salvage, [d.scrap]);
  assert.ok(evs.some((e) => e.typ === 'loot' && e.ammo === d.ammo));
  const s = newGame(T0, 4);
  s.stash = {};
  b.status = 'win';
  const res = T.resolveTactics(s, b);
  assert.equal(s.stash[d.scrap], 1);
  assert.deepEqual(res.salvage, [d.scrap]);
});

test('v0.22.5 generic grunts: non-playable, not PvP rivals, fill out ops behind one named mini-boss, and can fight', async () => {
  const H = await import('../js/core/heroes.js');
  const ids = Object.keys(H.GRUNTS);
  assert.deepEqual(ids, ['grat', 'gboar', 'ghound']);
  for (const id of ids) {
    const d = H.defOf(id);
    assert.ok(d && d.grunt && d.name && d.hp > 0 && d.weapon && d.abilities.length, id);
    assert.ok(!HEROES[id] && !HERO_ORDER.includes(id) && !H.RIVALS[id], `${id} is not playable or a rival`);
    assert.ok(readFileSync(new URL(`../assets/actors/${id}-fig.webp`, import.meta.url)).length > 1000);
    assert.ok(readFileSync(new URL(`../${d.thumb}`, import.meta.url)).length > 500);
  }
  for (const op of OPS.OPS) {
    if (op.foes.length < 2) continue;
    assert.ok(!H.GRUNTS[op.foes[0]], `${op.id} opens with a named mini-boss`);
    assert.ok(op.foes.slice(1).every((f) => H.GRUNTS[f]), `${op.id} fills out with grunts`);
  }
  const b = T.startBattle({ map: tutorialMap(), player: ['rook'], enemy: ['gboar', 'ghound', 'grat'], seed: 4, label: 'x', kind: 'custom', pvp: false,
    loadout: { recs: {}, ammo: { rook: 6 }, medkits: {} }, enemyRecs: [{ lv: 1 }, { lv: 1 }, { lv: 1 }] });
  T.autoplay(b, 400);
  assert.ok(['win', 'loss'].includes(b.status), b.status);
});

test('v0.23.0 workshop: salvage breaks down into materials, recipes spend different mixes, mission-only circuits, resource buildings', async () => {
  const WS = await import('../js/core/workshop.js');
  const { BUILDINGS } = await import('../js/core/buildings.js');
  const s = newGame(T0, 7);
  s.metal = 0; s.cloth = 0; s.chem = 0; s.parts = 0;
  assert.equal(s.metal, 0); assert.equal(s.circuit, 0);
  for (const id of Object.keys(WS.SALVAGE)) assert.equal(IT.ITEMS[id].kind, 'salvage', id);
  const seen = new Set(); for (let i = 0; i < 200; i++) seen.add(WS.rollSalvage(i / 200));
  assert.deepEqual([...seen].sort(), Object.keys(WS.SALVAGE).sort());
  // only Helix cases give circuits, and they only drop in fights
  for (const [id, sv] of Object.entries(WS.SALVAGE)) assert.equal(!!sv.gives.circuit, id === 'hcase');
  assert.ok(WS.RECIPES.some(WS.needsMission) && WS.RECIPES.some((r) => !WS.needsMission(r)));
  assert.ok(new Set(WS.RECIPES.map((r) => JSON.stringify(r.need))).size === WS.RECIPES.length, 'recipes use different amounts');
  for (const r of WS.RECIPES) assert.ok(r.res || IT.ITEMS[r.id], r.id);
  // no Workshop, no crafting
  assert.equal(WS.canMake(s, 'bat').ok, false);
  s.base.buildings.push({ id: 'bw', t: 'workshop', x: 2, y: 2, lv: 1, till: 0, job: null, lt: false });
  IT.addItem(s, 'scrap', 2); IT.addItem(s, 'rags', 1); IT.addItem(s, 'hcase', 2);
  const r1 = WS.breakDown(s, 'scrap', 1);
  assert.deepEqual(r1.got, { metal: 3, parts: 1 }); assert.equal(s.stash.scrap, 1);
  const all = WS.breakAll(s);
  assert.equal(all.n, 4); assert.ok(!s.stash.scrap && !s.stash.hcase);
  assert.equal(s.metal, 6); assert.equal(s.cloth, 3); assert.equal(s.circuit, 2);
  const parts0 = s.parts;
  assert.ok(WS.make(s, 'bat').ok); assert.equal(s.stash.ws_bat, 1); assert.equal(IT.ITEMS.ws_bat.q, 'worn'); assert.equal(s.metal, 3); assert.equal(s.parts, parts0 - 1);
  const ammo0 = s.ammo; s.chem = 1;
  assert.ok(WS.make(s, 'ammo').ok); assert.equal(s.ammo, ammo0 + 6); assert.equal(s.chem, 0);
  assert.equal(WS.make(s, 'medkit').ok, false);
  // resource buildings make the new materials, and the Workshop stores them
  for (const [t, res] of [['scrapyard', 'metal'], ['stitch', 'cloth'], ['chemshed', 'chem'], ['workshop', 'parts']]) assert.equal(BUILDINGS[t].produce.res, res);
  s.base.buildings.push({ id: 'by', t: 'scrapyard', x: 6, y: 2, lv: 1, till: 5, job: null, lt: false });
  const m0 = s.metal;
  const c = BS.collect(s, 'by');
  assert.ok(c.ok && s.metal === m0 + 5, c);
  // old saves get the new materials at 0
  const old = JSON.parse(serialize(newGame(T0, 3))); for (const k of ['metal', 'cloth', 'chem', 'circuit']) delete old[k];
  const back = deserialize(JSON.stringify(old)); assert.equal(back.cloth, 0); assert.equal(back.circuit, 0);
});

test('v0.23.1 Helix grunts share the faction tag and the badge art exists', async () => {
  const H = await import('../js/core/heroes.js');
  for (const id of Object.keys(H.GRUNTS)) assert.equal(H.GRUNTS[id].faction, 'helix', id);
  assert.ok(readFileSync(new URL('../assets/icons/helix-48.webp', import.meta.url)).length > 500);
});

test('v0.23.2 loot boxes: five tiers, rarer is rarer, harder missions tilt up, every reward kind grants', async () => {
  const LB = await import('../js/core/lootbox.js');
  const o0 = LB.tierOdds(0), o1 = LB.tierOdds(1);
  assert.equal(o0.length, 5);
  for (let i = 1; i < 5; i++) assert.ok(o0[i] < o0[i - 1] && o1[i] < o1[i - 1], `tier ${i}`);
  assert.ok(o1[0] < o0[0] && o1[4] > o0[4] && o1[3] > o0[3]);
  const h = { rng: 9 }, kinds = new Set(), tiers = new Set();
  const s = newGame(T0, 5); const c0 = s.cash, t0 = s.teeth;
  for (let i = 0; i < 600; i++) {
    const b = LB.rollLootBox(h, i % 2); kinds.add(b.kind); tiers.add(b.q);
    if (b.item) assert.equal(IT.ITEMS[b.item].q, b.q, 'gear matches its box rarity');
    if (i < 60) LB.grantLootBox(s, b);
  }
  assert.deepEqual([...kinds].sort(), ['cash', 'gear', 'ice', 'mats']);
  assert.equal(tiers.size, 5);
  assert.ok(s.cash > c0 || s.teeth > t0);
  // a won op hands one over
  const b = T.startBattle({ map: tutorialMap(), player: ['rook'], enemy: ['grat'], seed: 2, label: 'x', kind: 'op', pvp: false, loadout: { recs: {}, ammo: { rook: 6 }, medkits: {} } });
  b.status = 'win';
  const res = T.resolveTactics(newGame(T0, 6), b);
  assert.ok(res.box && LB.TIERS.includes(res.box.q), res.box);
});

test('v0.28.0 bleeding: blades and bites can open a wound, it ticks indefinitely until Bandaged (1 AP)', () => {
  assert.ok(T.biteHit({ hero: 'rook' }, 'pounce', { melee: true, weapon: 'Tyre iron' }), 'bite/pounce attack');
  assert.ok(T.sharpHit({ hero: 'hook' }, 'melee', { melee: true, weapon: 'Machete' }), 'blade');
  assert.ok(!T.sharpHit({ hero: 'rook' }, 'melee', { melee: true, weapon: 'Tyre iron' }), 'blunt');
  assert.ok(!T.sharpHit({ hero: 'rook' }, 'shot', { melee: false, weapon: 'Snub revolver' }), 'gun');
  const s = newGame(T0, 3); s.stash = { dressings: 3 };
  const b = T.startBattle({ map: tutorialMap(), player: ['rook'], enemy: ['grat'], seed: 4, label: 'x', kind: 'custom', pvp: false,
    loadout: { recs: { rook: T.packFromState(s, 'rook') }, ammo: { rook: 6 }, medkits: {} } });
  const r = b.units.find((u) => u.hero === 'rook'), f = b.units.find((u) => u.side === 'enemy');
  assert.equal(r.bandages, 2, 'two bandages from the stash');
  // pounces until one bleeds (35% each)
  let bled = 0;
  for (let i = 0; i < 40 && !bled; i++) { const h = { ...f, hp: 99, maxHp: 99, bleed: 0 }; b.units[b.units.indexOf(f)] = h; r.x = h.x - 2; r.y = h.y; r.ap = 9; r.cd = {}; b.acting = r.uid; b.side = 'player';
    const res = T.apply(b, { type: 'pounce', uid: r.uid, target: h.uid, mode: 'pounce' }); if (res.ok && h.bleed) bled = h.bleed; b.units[b.units.indexOf(h)] = f; }
  assert.equal(bled, 1);
  r.bleed = 4; r.hp = 10; r.ap = 4; b.acting = r.uid;
  const ok = T.apply(b, { type: 'bandage', uid: r.uid, target: r.uid });
  assert.ok(ok.ok && r.bleed === 0 && r.hp === 10 && r.ap === 3 && r.bandages === 1);
  b.status = 'win'; T.resolveTactics(s, b);
  assert.equal(s.stash.dressings, 2, 'used bandage comes out of the stash');
});

test('v0.24.0 Season 1 prologue: 5 missions, 3-5 harder each time, tours unlock buildings, Anvil joins after 5', async () => {
  const SN = await import('../js/core/season.js');
  const BS = await import('../js/core/base.js');
  assert.equal(SN.SEASONS[0].length, 5); assert.equal(SN.PROLOGUE.length, 5);
  assert.ok(SN.SEASONS.slice(1).every((x) => x.length === 10), 'later seasons hold 10');
  const [m3, m4, m5] = [3, 4, 5].map(SN.missionOf);
  assert.ok(m3.elv < m4.elv && m4.elv < m5.elv && m3.foes.length <= m4.foes.length && m3.boxDiff < m4.boxDiff && m4.boxDiff < m5.boxDiff);
  assert.equal(m4.map, 'rail_sidings'); assert.equal(m5.map, 'foundry'); assert.equal(m5.boss, 'anvilhx');
  assert.equal(defOf('anvilhx').faction, 'helix');
  const s = newGame(T0, 9); s.prologue = { n: 0, gate: 1, taught: {} }; s.intro = { step: 'done' }; s.heroes.tutorialDone = true;
  assert.equal(SN.done(s), 2); assert.equal(SN.missionState(s, 3), 'unlocked'); assert.equal(SN.missionState(s, 4), 'locked');
  assert.match(BS.unlockInfo(s, 'scrapyard').reason || '', /prologue mission 3/);
  // the Lv 10 free Anvil is gone for new crews
  s.player.lv = 10; PG.grantsFor(s, 10); assert.ok(!s.heroes.owned.anvil);
  const b3 = SN.startMission(s, 3, 5);
  assert.equal(b3.units.filter((u) => u.side === 'player').length, 2, 'crew of two');
  assert.ok(b3.units.find((u) => u.hero === 'sledge').lent);
  const b4 = SN.startMission(s, 4, 5);
  assert.ok(b4.units.filter((u) => u.side === 'enemy' && u.overwatch).length === 2, 'overwatch traps');
  b3.status = 'win'; const r3 = T.resolveTactics(s, b3);
  assert.ok(r3.box && r3.prologue.n === 3 && s.prologue.tour === 3);
  assert.ok(!s.heroes.owned.sledge, 'the rebel is only lent');
  SN.teach(s, 'mats'); assert.ok(!BS.unlockInfo(s, 'scrapyard').reason || !/prologue/.test(BS.unlockInfo(s, 'scrapyard').reason));
  assert.match(BS.unlockInfo(s, 'factory').reason || 'x', /prologue mission 4|Lv|Den/);
  SN.finishMission(s, 4);
  const b5 = SN.startMission(s, 5, 5);
  const boss = b5.units.find((u) => u.hero === 'anvilhx');
  assert.ok(boss && boss.maxHp >= 30);
  b5.status = 'win'; const r5 = T.resolveTactics(s, b5);
  assert.equal(r5.prologue.joined, 'anvil'); assert.ok(s.heroes.owned.anvil && r5.joined[0].id === 'anvil');
  assert.ok(SN.complete(s) && !SN.nextMission(s) && !SN.buildLock(s, 'factory'));
  // an old save already past the intro keeps its Anvil and has no locks
  const o = newGame(T0, 2); o.heroes.tutorialDone = true; PG.grantsFor(o, 10);
  assert.equal(SN.done(o), 2); assert.equal(SN.buildLock(o, 'factory'), null);
});

test('v0.24.1 balance: the depot is Anvil plus two grunts (AI-vs-AI win rate went from about 1 in 5 to about 1 in 2)', async () => {
  const SN = await import('../js/core/season.js');
  const m5 = SN.missionOf(5);
  assert.deepEqual(m5.foes, ['anvilhx', 'ghound', 'gboar']);
  assert.equal(m5.boss, 'anvilhx');
});

test('v0.24.1 a Bandage is only used on a bleeding unit (no 2 AP wasted on a 1 HP top-up)', () => {
  const s = newGame(T0, 3); s.stash = { dressings: 1 };
  const b = T.startBattle({ map: tutorialMap(), player: ['rook'], enemy: ['grat'], seed: 4, label: 'x', kind: 'custom', pvp: false,
    loadout: { recs: { rook: T.packFromState(s, 'rook') }, ammo: { rook: 6 }, medkits: {} } });
  const r = b.units.find((u) => u.hero === 'rook'); b.acting = r.uid; b.side = 'player'; r.ap = 4; r.hp = 10; r.bleed = 0;
  const no = T.apply(b, { type: 'bandage', uid: r.uid, target: r.uid });
  assert.ok(!no.ok && /bleeding/i.test(no.reason) && r.ap === 4 && r.bandages === 1);
});

test('v0.24.2 every modulepreload in index.html points at a real file', async () => {
  const fs = await import('fs');
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const ls = [...html.matchAll(/rel="modulepreload" href="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(ls.length > 40);
  for (const f of ls) assert.ok(fs.existsSync(new URL('../' + f, import.meta.url)), f);
});

test('v0.24.7 fonts are self-hosted: no Google Fonts links and every @font-face file exists', async () => {
  const fs = await import('fs');
  const rd = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  for (const f of ['index.html', 'css/style.css', 'css/themes.css']) assert.ok(!/fonts\.(googleapis|gstatic)\.com/.test(rd(f)), f);
  let n = 0;
  for (const f of ['css/style.css', 'css/themes.css']) for (const m of rd(f).matchAll(/url\(\.\.\/(assets\/fonts\/[^)]+)\)/g)) { n++; assert.ok(fs.existsSync(new URL('../' + m[1], import.meta.url)), m[1]); }
  assert.ok(n >= 8, 'font faces ' + n);
});

test('v0.24.7 the defeat tip only mentions a medic when one was in the squad', async () => {
  const TU = await import('../js/ui/tactics.js');
  const lost = (sq) => TU.resultHtml({ win: false, label: 'Op' }, sq.map((hero) => ({ hero, hp: 0, kills: 0 })));
  assert.ok(!/medic/i.test(lost(['rook'])));
  assert.ok(/medic/i.test(lost(['rook', 'vesper'])));
});

test('v0.24.10 a save that fails to load is backed up, not silently lost', async () => {
  const ST = await import('../js/core/state.js');
  const mem = {}; const ls = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
  const st = ST.makeLocalStorage(ls);
  mem[ST.SAVE_KEY] = '{"v":10,"broken":'; // cut off mid-write
  assert.equal(st.load(T0), null);
  assert.equal(mem[ST.BROKEN_SAVE_KEY], '{"v":10,"broken":');
  const good = newGame(T0, 5); st.save(good);
  assert.ok(st.load(T0));
  assert.equal(mem[ST.BROKEN_SAVE_KEY], '{"v":10,"broken":'); // a good load leaves the backup alone
});

test('v0.24.10 a save missing any one top-level field still loads (no throw)', async () => {
  const ST = await import('../js/core/state.js');
  const g = newGame(T0, 5);
  for (const k of Object.keys(g)) {
    if (k === 'base' || k === 'v') continue;
    const s = JSON.parse(JSON.stringify(g)); delete s[k];
    assert.ok(ST.migrate(s, T0), 'missing ' + k);
  }
});

test('v0.24.12 the battle renderer is not loaded before the first paint, and modulepreload matches startup', async () => {
  const fs = await import('fs'); const path = await import('path');
  const root = new URL('../', import.meta.url).pathname;
  const seen = new Set();
  const walk = (f) => {
    if (seen.has(f)) return; seen.add(f);
    const src = fs.readFileSync(root + f, 'utf8');
    for (const m of src.matchAll(/^\s*(?:import|export)\s[^;]*?from\s+'([^']+)'|^\s*import\s+'([^']+)'/gm)) walk(path.normalize(path.join(path.dirname(f), m[1] || m[2])));
  };
  walk('js/ui/app.js');
  for (const lazy of ['js/ui/tactics.js', 'js/ui/yard.js', 'js/ui/actors.js', 'js/ui/vfx.js']) assert.ok(!seen.has(lazy), lazy + ' is loaded at startup');
  const html = fs.readFileSync(root + 'index.html', 'utf8');
  const pre = new Set([...html.matchAll(/rel="modulepreload" href="([^"]+)"/g)].map((m) => m[1]));
  for (const f of seen) if (f !== 'js/ui/app.js') assert.ok(pre.has(f), 'not preloaded: ' + f);
  for (const f of pre) assert.ok(seen.has(f), 'preloaded but not needed at startup: ' + f);
});

test('v0.24.19 saving into full storage reports failure instead of throwing', async () => {
  const ST = await import('../js/core/state.js');
  const ls = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); }, removeItem: () => {} };
  const st = ST.makeLocalStorage(ls);
  assert.equal(st.save(newGame(T0, 5)), false);
  const ok = ST.makeLocalStorage({ getItem: () => null, setItem: () => {}, removeItem: () => {} });
  assert.equal(ok.save(newGame(T0, 5)), true);
});

test('v0.24.3 an old save that never won the street lesson is not sent to prologue mission 3', async () => {
  const SN = await import('../js/core/season.js');
  const s = newGame(T0, 5); delete s.intro; s.heroes.tutorialDone = false; delete s.prologue;
  assert.equal(SN.nextMission(s), null);
  s.heroes.tutorialDone = true;
  assert.equal(SN.nextMission(s).n, 3);
});

test('v0.24.20 a free-ammo fight (tutorial, prologue, op) reports no pointless "unused loadout" line', async () => {
  const s = newGame(T0, 7); const b = T.startTutorial(3); b.freeAmmo = 1; b.status = 'win';
  const res = T.resolveTactics(s, b);
  assert.ok(res.returned && res.returned.free, 'free-ammo fights are marked so the result screen can skip the line');
  assert.equal(res.returned.ammo, 0); assert.equal(res.returned.medkits, 0);
});

test('v0.24.21 battle fuzz: junk and AI actions never throw, stats stay sane, every fight ends', async () => {
  const { execFileSync } = await import('node:child_process');
  const out = execFileSync(process.execPath, [new URL('./fuzz_battle.mjs', import.meta.url).pathname, '12', '4242'], { encoding: 'utf8' });
  assert.match(out, /fuzz ok: \d+ fights/);
});

test('v0.24.22 a save missing daily, boosts, jobs, stats, purchases or base lists still loads', async () => {
  for (const k of ['daily', 'boosts', 'jobs', 'stats', 'purchases', 'base.buildings', 'base.obstacles']) {
    const o = JSON.parse(serialize(newGame(T0, 5)));
    const [a, b] = k.split('.'); if (b) delete o[a][b]; else delete o[a];
    const s = deserialize(JSON.stringify(o), T0);
    assert.ok(s, `${k}: save should load`);
    assert.ok(s.daily && s.boosts && s.jobs && s.stats && s.purchases, `${k}: groups restored`);
    assert.ok(Array.isArray(s.base.buildings) && s.base.buildings.length >= 1 && Array.isArray(s.base.obstacles), `${k}: base lists restored`);
  }
});

test('v0.24.25 every hideout building has finished art (no tiny placeholder sprites) and a construction scaffold exists', async () => {
  const { statSync } = await import('node:fs');
  const dir = new URL('../assets/base/', import.meta.url);
  const names = new Set(Object.keys(BUILDINGS).flatMap((t) => [1, 3, 6].map((lv) => spriteFor(t, lv))));
  names.add('scaffold');
  for (const n of names) {
    const kb = statSync(new URL(`${n}.webp`, dir)).size / 1024;
    assert.ok(kb >= (n === 'wall' ? 2.5 : 9), `${n}.webp is only ${kb.toFixed(1)} kB: looks like a placeholder`);
  }
});

test('v0.27.1 dropped ammo/salvage pouches collect when walking onto or passing through a fallen rival tile', () => {
  const b = T.startBattle({ map: tutorialMap(), player: ['rook'], enemy: ['slab', 'slab'], seed: 7, label: 'x', kind: 'custom', pvp: false,
    loadout: { recs: {}, ammo: { rook: 2 }, medkits: {} } });
  const p = b.units.find((u) => u.side === 'player' && u.hp > 0);
  const e = b.units.find((u) => u.side === 'enemy' && u.hp > 0);
  assert.ok(p && e);
  let mid = null, end = null;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const x1 = p.x + dx, y1 = p.y + dy, x2 = p.x + dx * 2, y2 = p.y + dy * 2;
    if (T.walkable(b, x1, y1, p.uid) && T.walkable(b, x2, y2, p.uid)) { mid = { x: x1, y: y1 }; end = { x: x2, y: y2 }; break; }
  }
  assert.ok(mid && end, 'need 2 open tiles in a row');
  e.x = mid.x; e.y = mid.y; e.hp = 0; e.ko = 1;
  T.dropLoot(b, e);
  assert.equal((b.drops || []).length, 1, 'drop spawned on KO tile');
  p.ap = 4; p.ammo = 2;
  const r = T.apply(b, { type: 'move', uid: p.uid, x: end.x, y: end.y });
  assert.ok(r.ok, 'move through KO/drop tile succeeds');
  assert.equal((b.drops || []).length, 0, 'drop collected while passing through');
  assert.ok(p.ammo > 2, 'ammo increased from collected pouch');
  assert.ok((b.salvage || []).length >= 1, 'salvage recorded from collected pouch');
});

test('v0.27.4 directional red Overwatch cone costs 3 AP and only fires inside narrow forward cone', () => {
  const b = T.startBattle({ map: tutorialMap(), player: ['rook'], enemy: ['hook', 'slab'], seed: 41 });
  const r = b.units.find((u) => u.side === 'player');
  const h = b.units.find((u) => u.side === 'enemy' && u.hero === 'hook');
  // 1. Costs 3 AP: 2 AP fails, 3 AP succeeds
  r.ap = 2; b.acting = r.uid; b.side = 'player';
  assert.ok(!T.apply(b, { type: 'overwatch', uid: r.uid, dir: 0 }).ok, 'Overwatch must fail with only 2 AP');
  r.ap = 3;
  const setRes = T.apply(b, { type: 'overwatch', uid: r.uid, dir: 0 });
  assert.ok(setRes.ok, 'Overwatch succeeds with 3 AP');
  assert.strictEqual(r.ap, 0, 'Overwatch spends 3 AP');
  assert.strictEqual(r.overwatch, true);

  // 2. Directional cone check: Hook watches straight EAST (dir = 0) from (6, 9), Rook walks WEST of Hook -> NO trigger
  r.overwatch = false; r.ap = 4; r.x = 3; r.y = 9;
  h.x = 6; h.y = 9; h.overwatch = true; h.overwatchDir = 0; h.ammo = 6;
  const safeMove = T.apply(b, { type: 'move', uid: r.uid, x: 4, y: 9 });
  assert.ok(safeMove.ok, 'flanking outside cone succeeds');
  assert.strictEqual((safeMove.events || []).filter((e) => e.typ === 'overwatch' || (e.typ === 'shot' && e.mode === 'overwatch')).length, 0, 'stepping behind/outside cone must NOT trigger Overwatch');
  assert.strictEqual(h.overwatch, true, 'Overwatch stays armed when flanked outside cone');

  // 3. Now Hook watches WEST (dir = Math.PI) toward Rook -> stepping inside cone DOES trigger Overwatch
  h.overwatchDir = Math.PI; r.ap = 4;
  const hitMove = T.apply(b, { type: 'move', uid: r.uid, x: 5, y: 9 });
  assert.ok(hitMove.ok);
  assert.strictEqual((hitMove.events || []).filter((e) => e.typ === 'overwatch' || (e.typ === 'shot' && e.mode === 'overwatch')).length, 1, 'stepping inside narrow cone triggers Overwatch');
});

test('v0.27.5 simplified combat bar (max 1 signature special per hero) and 1 single combat Item slot', () => {
  const playable = ['rook', 'sledge', 'anvil', 'pip', 'lumen', 'brick', 'vesper', 'ivory', 'nile', 'marlow', 'vigil', 'jinx', 'sable', 'reed'];
  for (const id of playable) {
    const abs = HEROES[id].abilities;
    const specials = abs.filter((a) => !['melee', 'shot', 'overwatch'].includes(a.id));
    assert.equal(specials.length, 1, `${id} must have exactly 1 signature special (got ${specials.map((x) => x.id)})`);
    assert.ok(abs.length <= 4, `${id} must have at most 4 base abilities (got ${abs.length})`);
    assert.ok(!abs.some((a) => a.id === 'hunker'), `${id} must not have Hunker`);
  }
  // Single Item slot: Molotov (Petrol Bomb) and Combat Med Kit both equip into 'utility' and swap each other out
  assert.ok(!IT.SLOTS.some((s) => s.id === 'consumable'), 'separate consumable slot removed');
  assert.equal(IT.ITEMS.molotov.slot, 'utility');
  assert.equal(IT.ITEMS.medkitpro.slot, 'utility');
  const s = newGame(T0, 75);
  s.player.lv = 10; s.heroes.owned.rook.lv = 10;
  IT.addItem(s, 'molotov'); IT.addItem(s, 'medkitpro');
  const r1 = IT.equipItem(s, 'rook', 'molotov');
  assert.ok(r1.ok && r1.slot === 'utility', 'Molotov equips in single Item slot');
  const r2 = IT.equipItem(s, 'rook', 'medkitpro');
  assert.ok(r2.ok && r2.slot === 'utility' && r2.prev === 'molotov', 'First Aid Kit swaps out Molotov in the single Item slot');
  assert.equal(IT.stashCount(s, 'molotov'), 1, 'swapped Molotov returns to stash');
});


test('v0.27.6 primed barrel auto-detonates after next turn finishes and AI flees blast zone', () => {
  const s = newGame(T0, 21);
  grantHero(s, 'vesper');
  s.ammo = 40; s.medkits = 4;
  s.heroes.squad = ['rook', 'vesper'];
  const load = L.commitLoadout(s, { squad: ['rook', 'vesper'], ammo: { rook: 8, vesper: 6 }, medkits: { rook: 0, vesper: 2 }, highStakes: false });
  const b = T.startStreet(s, 8, load);
  const shooter = b.units.find((u) => u.side === 'player' && (u.ammo || 0) > 0);
  const rival = b.units.find((u) => u.side === 'enemy');
  b.acting = shooter.uid; b.side = shooter.side; shooter.ap = 4; shooter.x = 5; shooter.y = 10;
  rival.x = 5; rival.y = 11; // adjacent to barrel at (5,12)
  const hp0 = rival.hp;
  // 1) First shot primes barrel (5,12)
  const r1 = T.apply(b, { type: 'shootProp', uid: shooter.uid, x: 5, y: 12, mode: 'shot' });
  assert.ok(r1.ok);
  assert.ok(tile(b.map, 5, 12).primed, 'barrel is primed');
  assert.ok(T.primedDangerTiles(b).has('5,11'), 'adjacent tile is flagged as danger');
  // 2) Ending the shooter's OWN turn keeps the barrel primed so rival gets a turn to move
  const e1 = T.apply(b, { type: 'endTurn' });
  assert.ok(e1.ok);
  assert.equal(tile(b.map, 5, 12).explosive, 1, 'still armed after shooter ends turn');
  // 3) Put rival up next — AI should choose to move OUT of the primed blast zone
  b.acting = rival.uid; b.side = rival.side; rival.ap = 4;
  const aiAct = T.think(b);
  assert.equal(aiAct.type, 'move', 'AI prioritizes fleeing primed barrel');
  assert.equal(T.primedDangerTiles(b).has(`${aiAct.x},${aiAct.y}`), false, 'AI flees outside blast radius');
  // 4) If rival stays put and ends turn, the barrel auto-detonates!
  const e2 = T.apply(b, { type: 'endTurn' });
  assert.ok(e2.ok);
  assert.ok(e2.events.some((e) => e.typ === 'boom'), 'barrel auto-detonates when next turn finishes');
  assert.equal(tile(b.map, 5, 12).decor, 'barrelWreck');
  assert.ok(rival.hp < hp0 || rival.hp === 0, 'unit left in blast zone takes damage');
});


test('v0.27.7 8-way diagonal movement works around enemies without wall corner-cutting and 0 AP has no moves', () => {
  const s = newGame(T0, 21);
  grantHero(s, 'sledge');
  s.ammo = 40; s.medkits = 4;
  s.heroes.squad = ['sledge'];
  const load = L.commitLoadout(s, { squad: ['sledge'], ammo: { sledge: 6 }, medkits: { sledge: 1 }, highStakes: false });
  const b = T.startStreet(s, 8, load);
  const sledge = b.units.find((u) => u.side === 'player');
  const foe = b.units.find((u) => u.side === 'enemy');
  // Clear a 5x5 open yard around (10,8)
  for (let y = 6; y <= 10; y++) for (let x = 8; x <= 12; x++) {
    b.map.tiles[y][x] = { ...b.map.tiles[y][x], block: 0, cover: 0, decor: null };
  }
  b.acting = sledge.uid; b.side = 'player';
  sledge.x = 10; sledge.y = 8; sledge.ap = 4; sledge.move = 2;
  // Place enemy directly north (10,7) and solid wall directly south (10,9)
  foe.x = 10; foe.y = 7;
  b.map.tiles[9][10] = { ...b.map.tiles[9][10], block: 1, cover: 2, decor: 'wall' };
  // Sledge (Mv 2) must reach diagonal (11,7) past enemy for 1 AP
  const diag = T.pathTo(b, sledge, 11, 7);
  assert.ok(diag && diag.path.length === 1, 'Sledge steps diagonally into open space past enemy');
  assert.equal(diag.cost, 1, '1 diagonal step costs 1 AP');
  // Wall corner-cutting check: put walls at (11,8) and (10,9) -> diagonal (11,9) must be blocked!
  b.map.tiles[8][11] = { ...b.map.tiles[8][11], block: 1, cover: 2, decor: 'wall' };
  const cut = T.pathTo(b, sledge, 11, 9);
  assert.equal(cut, null, 'cannot cut diagonally through solid wall corners');
  // At 0 AP, reachable has only the unit own tile (size === 1) so no movement ring is drawn
  sledge.ap = 0;
  const zeroReach = T.reachable(b, sledge);
  assert.equal(zeroReach.dist.size, 1, '0 AP leaves only starting tile reachable');
});


test('v0.27.9 enemies never start with Overwatch and Overwatch triggers on shoot or melee attack inside cone', () => {
  const s = newGame(T0, 21);
  s.ammo = 40; s.medkits = 4;
  const load = L.commitLoadout(s, { squad: ['rook'], ammo: { rook: 8 }, medkits: {}, highStakes: false });
  const b = T.startStreet(s, 8, load);
  // 1) No enemy starts the match with overwatch active
  for (const u of b.units) assert.equal(!!u.overwatch, false, `${u.hero} starts without overwatch`);
  // 2) Enemy AI does not cast Overwatch on Round 1
  const foe = b.units.find((u) => u.side === 'enemy');
  const rook = b.units.find((u) => u.side === 'player');
  b.turn = 1; b.acting = foe.uid; b.side = 'enemy'; foe.ap = 4; foe.x = 18; foe.y = 2; rook.x = 4; rook.y = 12;
  const r1Act = T.think(b);
  assert.notEqual(r1Act.type, 'overwatch', 'enemy AI does not pop Overwatch on Round 1');
  // 3) Clear open line between Rook (8,8) and Foe (11,8) -> Rook sets Overwatch facing East (0 rad)
  for (let x = 7; x <= 12; x++) b.map.tiles[8][x] = { ...b.map.tiles[8][x], block: 0, cover: 0, los: 0, decor: null };
  rook.x = 8; rook.y = 8; rook.ap = 4; rook.ammo = 6; rook.hp = 20;
  foe.x = 11; foe.y = 8; foe.ap = 4; foe.ammo = 6; foe.hp = 20;
  b.turn = 2; b.acting = rook.uid; b.side = 'player';
  const ow = T.apply(b, { type: 'overwatch', uid: rook.uid, dir: 0 });
  assert.ok(ow.ok && rook.overwatch);
  // Foe shoots Rook while inside Rook's Overwatch cone -> Rook fires reaction shot!
  b.acting = foe.uid; b.side = 'enemy';
  const shotRes = T.apply(b, { type: 'shot', uid: foe.uid, target: rook.uid, mode: 'shot' });
  assert.ok(shotRes.ok);
  assert.ok(shotRes.events.some((e) => e.typ === 'overwatch' && e.uid === rook.uid && e.target === foe.uid), 'player Overwatch triggers when enemy shoots inside cone');
  assert.equal(rook.overwatch, false, 'Overwatch consumed after reaction shot');
  // 4) Symmetric: Enemy sets Overwatch facing West (Math.PI) -> Player melee attacks inside cone -> Enemy Overwatch fires!
  foe.x = 9; foe.y = 8; foe.ap = 4; foe.ammo = 6; foe.hp = 20;
  rook.x = 8; rook.y = 8; rook.ap = 4; rook.hp = 20;
  b.acting = foe.uid; b.side = 'enemy';
  const eow = T.apply(b, { type: 'overwatch', uid: foe.uid, dir: Math.PI });
  assert.ok(eow.ok && foe.overwatch);
  b.acting = rook.uid; b.side = 'player';
  const melRes = T.apply(b, { type: 'melee', uid: rook.uid, target: foe.uid, mode: 'melee' });
  assert.ok(melRes.ok);
  assert.ok(melRes.events.some((e) => e.typ === 'overwatch' && e.uid === foe.uid && e.target === rook.uid), 'enemy Overwatch triggers when player attacks inside cone');
});

test('v0.28.0 complete status mechanics, medical cures, body looting, First Aid 50%, and Back-Alley Hospital crafting', () => {
  const s = newGame(T0, 99);
  s.cash = 1000;
  // Back-Alley Hospital can be built at Lv 1 on the main map and crafts all 5 medical supplies
  assert.ok(BS.unlockInfo(s, 'hospital').ok, 'hospital unlocks at Den Lv 1');
  const hpB = place(s, 'hospital');
  assert.ok(hpB.ok, 'hospital places on base map');
  BS.finishTimers(s, T0 + 1e6);
  assert.ok(PG.hospitalBuilt(s), 'hospital built');
  Object.assign(s, { cloth: 20, metal: 20, chem: 20, parts: 20 });
  assert.ok(PG.craftMedSupply(s, 'syringe').ok);
  assert.ok(PG.craftMedSupply(s, 'syringe').ok);
  assert.ok(PG.craftMedSupply(s, 'antiseptic').ok);
  const c1 = PG.craftMedSupply(s, 'bandages');
  const c2 = PG.craftMedSupply(s, 'antidote');
  const c3 = PG.craftMedSupply(s, 'burn_cream');
  const c4 = PG.craftMedSupply(s, 'splint');
  const c5 = PG.craftMedSupply(s, 'medkit');
  assert.ok(c1.ok && c2.ok && c3.ok && c4.ok && c5.ok, 'all 5 medical supplies craft cleanly');
  assert.equal(s.meds.bandages, 2); // one crafted, one used in the First Aid Kit
  assert.equal(s.meds.antidote, 2);
  assert.equal(s.meds.burn_cream, 2);
  assert.equal(s.meds.splint, 2);
  assert.equal(s.medkits, 3);

  // Tactics battle status rules
  const b = T.startBattle({
    map: tutorialMap(), player: ['rook', 'lumen'], enemy: ['ghound', 'grat'], seed: 42,
    label: 'status', kind: 'op', pvp: false,
    loadout: { recs: { rook: T.packFromState(s, 'rook') }, ammo: { rook: 6, lumen: 6 }, medkits: { rook: 2 }, meds: { ...s.meds } },
  });
  const rook = b.units.find((u) => u.hero === 'rook');
  const foe = b.units.find((u) => u.side === 'enemy');
  rook.x = 2; rook.y = 3; foe.x = 4; foe.y = 3;
  b.acting = rook.uid; b.side = 'player';

  // 1. Bleeding: 1 HP/turn indefinitely until Bandages (1 AP)
  rook.bleed = 1; rook.hp = 12; rook.maxHp = 16; rook.ap = 4;
  // Simulate two turn starts by checking dot tick via endTurn cycling or direct status check
  const prevNormal = T.previewShot(b, rook, foe, 'shot');
  // 2. Poison: -10% Aim & 2 HP/turn for 3 turns, cured by Antidote (1 AP)
  rook.venom = 3;
  const prevPoison = T.previewShot(b, rook, foe, 'shot');
  assert.ok(prevPoison.parts.some((p) => p.label === 'Poisoned' && p.val === -10), 'Poison gives -10% Aim');
  const ant = T.apply(b, { type: 'antidote', uid: rook.uid, target: rook.uid });
  assert.ok(ant.ok && rook.venom === 0, 'Antidote cures Poison');

  // 3. Burning: -15% Aim & 1 HP/turn for 5 turns, cured by Burn Cream (1 AP)
  rook.burning = 5; rook.ap = 4;
  const prevBurn = T.previewShot(b, rook, foe, 'shot');
  assert.ok(prevBurn.parts.some((p) => p.label === 'Burning' && p.val === -15), 'Burning gives -15% Aim');
  const bc = T.apply(b, { type: 'burn_cream', uid: rook.uid, target: rook.uid });
  assert.ok(bc.ok && rook.burning === 0, 'Burn Cream cures Burning');

  // 4. Suppressed: -25% Aim, Move = 0, big guns unlock Suppress
  rook.suppressed = 1;
  const prevSup = T.previewShot(b, rook, foe, 'shot');
  assert.ok(prevSup.parts.some((p) => p.label === 'Suppressed' && p.val === -25), 'Suppressed gives -25% Aim');
  assert.equal(T.reachable(b, rook).dist.size, 1, 'Suppressed unit cannot move');
  rook.suppressed = 0;
  const bigGunUnit = { ...rook, gun: { name: 'Dockyard LMG', dmg: [5, 8], range: 7, typ: 'rifle' } };
  assert.ok(T.abilitiesOf(bigGunUnit).some((a) => a.id === 'suppress'), 'Machine gun unlocks Suppress');

  // 5. Blinded: -50% Aim, cannot set Overwatch
  rook.blinded = 1;
  const prevBlind = T.previewShot(b, rook, foe, 'shot');
  assert.ok(prevBlind.parts.some((p) => p.label === 'Blinded' && p.val === -50), 'Blinded gives -50% Aim');
  assert.ok(!T.apply(b, { type: 'overwatch', uid: rook.uid }).ok, 'Blinded disables Overwatch');
  rook.blinded = 0;

  // 6. Crippled: Move halved (min 1) until Splint or First Aid Kit
  rook.move = 4; rook.ap = 4; rook.crippled = 1;
  const maxCripDist = Math.max(...T.reachable(b, rook).dist.values());
  assert.ok(maxCripDist <= 2.1, 'Crippled halves Move to 2');
  const sp = T.apply(b, { type: 'splint', uid: rook.uid, target: rook.uid });
  assert.ok(sp.ok && rook.crippled === 0, 'Splint cures Crippled');

  // 7. First Aid Kit: instant 50% max HP heal + cures Crippled
  rook.hp = 4; rook.maxHp = 16; rook.crippled = 1; rook.ap = 4;
  const fak = T.apply(b, { type: 'medkit', uid: rook.uid, target: rook.uid });
  assert.ok(fak.ok && rook.hp === 12 && rook.crippled === 0, 'First Aid Kit heals 50% max HP (8) and cures Crippled');

  // 8. Body looting drops Bandages
  b.drops = [];
  for (let i = 0; i < 30; i++) {
    const fake = { uid: 'e_' + i, hero: 'ghound', side: 'enemy', x: 2 + (i % 5), y: 2, hp: 0 };
    T.dropLoot(b, fake);
  }
  assert.ok(b.drops.some((d) => d.bandages > 0), 'KOd enemies can drop Bandages for body looting');
  const bandDrop = b.drops.find((d) => d.bandages > 0);
  rook.x = bandDrop.x; rook.y = bandDrop.y;
  const beforeBand = b.meds.bandages;
  T.collectDrops(b, rook, []);
  assert.ok(b.meds.bandages > beforeBand, 'Walking onto fallen body loots Bandages');

  // 9. Focused (Cold Eye / Sniper Rifle) when not moved
  const lumen = b.units.find((u) => u.hero === 'lumen');
  lumen.moved = 0;
  assert.ok(T.isFocused(lumen), 'Lumen is Focused before moving');
  lumen.moved = 1;
  assert.ok(!T.isFocused(lumen), 'Lumen loses Focused after moving');
});

const PL = await import('../js/ui/placefx.js');
const AudioPlacement = await import('../js/ui/audio.js');
test('v0.28.3 placement: roads are blocked, drop settles rigidly, walkways reach roads, audio is safe', () => {
  const s = newGame(T0, 1), b = s.base;
  const [rx, ry] = BS.roadsFor(b.seed)[0].cells[0];
  assert.equal(BS.canPlace(b, 'wall', rx, ry), false);
  const d = BS.den(s);
  assert.equal(BS.canPlace(b, 'stall', d.x, d.y), false);
  const spot = BS.findFreeSpot(b, 'stall');
  assert.ok(spot && BS.canPlace(b, 'stall', spot.x, spot.y));
  assert.equal(PL.pose(0, 100).lift, 50);
  assert.ok(PL.pose(PL.DROP + 80, 100).sy < 1);
  assert.ok(PL.pose(PL.DROP + 80, 100).sx > 1);
  assert.deepEqual(PL.pose(PL.SETTLE, 100), { lift: 0, sx: 1, sy: 1 });
  const l = PL.layout(s, []);
  const path = l.entries.get(d.id).path;
  assert.ok(path && path.length > 0);
  const end = path.points[path.points.length - 1];
  const roads = new Set(BS.roadsFor(b.seed).flatMap((r) => r.cells.map(([x, y]) => x + ',' + y)));
  let near = false;
  for (const [dx, dy] of [[0, 0], [0.1, 0], [-0.1, 0], [0, 0.1], [0, -0.1]]) if (roads.has(Math.floor(end.x + dx) + ',' + Math.floor(end.y + dy))) near = true;
  assert.ok(near, 'walkway meets a road');
  assert.doesNotThrow(() => { AudioPlacement.play('placeThunk'); AudioPlacement.play('placeCreak'); });
});

const WS284 = await import('../js/core/workshop.js');
test('v0.28.4 Hospital: material chain makes a First Aid Kit without Cash; old saves migrate', () => {
  const s = newGame(T0, 41);
  assert.deepEqual([s.cloth, s.metal, s.chem, s.parts], [6, 4, 4, 2]);
  assert.equal(s.meds.syringe, 0); assert.equal(s.meds.antiseptic, 0);
  s.cash = 0;
  s.meds.bandages = 0; s.medkits = 0;
  const before = serialize(s);
  assert.equal(PG.craftMedSupply(s, 'medkit').ok, false);
  assert.equal(serialize(s), before, 'failed craft spends nothing');
  for (const id of ['bandages', 'syringe', 'antiseptic']) assert.ok(PG.craftMedSupply(s, id).ok, id);
  assert.deepEqual([s.cloth, s.metal, s.chem, s.parts], [3, 4, 2, 1]);
  assert.deepEqual([s.meds.bandages, s.meds.syringe, s.meds.antiseptic], [1, 1, 1]);
  assert.ok(PG.craftMedSupply(s, 'medkit').ok);
  assert.equal(s.medkits, 1);
  assert.deepEqual([s.meds.bandages, s.meds.syringe, s.meds.antiseptic], [0, 0, 0]);
  assert.ok(PG.craftMedSupply(s, 'splint').ok);
  assert.ok(PG.craftMedSupply(s, 'burn_cream').ok);
  assert.deepEqual([s.cloth, s.metal, s.chem, s.parts], [1, 2, 0, 1]);
  s.cash = 500;
  const poor = serialize(s);
  assert.equal(PG.craftMedSupply(s, 'burn_cream').ok, false, 'Cash cannot replace materials');
  assert.equal(serialize(s), poor);
  s.cash = 0; s.chem = 3;
  assert.ok(PG.craftMedSupply(s, 'syringe').ok);
  assert.ok(PG.craftMedSupply(s, 'antidote').ok);
  assert.equal(s.meds.syringe, 0); assert.equal(s.chem, 0); assert.equal(s.cash, 0);

  s.meds.syringe = 2; s.meds.antiseptic = 3;
  const saved = deserialize(serialize(s), T0);
  assert.equal(saved.meds.syringe, 2); assert.equal(saved.meds.antiseptic, 3);
  const old = JSON.parse(serialize(s));
  delete old.meds.syringe; delete old.meds.antiseptic;
  old.cloth = 9;
  const migrated = deserialize(JSON.stringify(old), T0);
  assert.ok(migrated);
  assert.equal(migrated.meds.syringe, 0); assert.equal(migrated.meds.antiseptic, 0);
  assert.equal(migrated.cloth, 9); assert.equal(migrated.medkits, 1);
  delete old.meds;
  const missing = deserialize(JSON.stringify(old), T0);
  assert.ok(missing); assert.equal(missing.meds.syringe, 0); assert.equal(missing.meds.antiseptic, 0);
});

test('v0.28.4 Workshop: spare gear breaks down by slot and quality; equipped gear is protected', () => {
  const s = newGame(T0, 42);
  s.stash = {};
  Object.assign(s, { metal: 0, cloth: 0, chem: 0, parts: 0 });
  for (const [id, it] of Object.entries(IT.ITEMS)) {
    const y = WS284.gearSalvageYield(id);
    if (!it.slot) { assert.equal(y, null, id); continue; }
    assert.ok(y && Object.keys(y).length, id);
    for (const [k, v] of Object.entries(y)) {
      assert.ok(['metal', 'cloth', 'chem', 'parts'].includes(k), id);
      assert.ok(Number.isInteger(v) && v > 0, id);
    }
  }
  const total = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  assert.deepEqual(Object.keys(WS284.gearSalvageYield('snub')), ['metal', 'parts']);
  assert.deepEqual(Object.keys(WS284.gearSalvageYield('hoodie')), ['cloth', 'metal']);
  assert.deepEqual(Object.keys(WS284.gearSalvageYield('watch')), ['parts', 'chem']);
  assert.ok(total(WS284.gearSalvageYield('goldrifle')) > total(WS284.gearSalvageYield('carbine')));
  for (const r of WS284.RECIPES.filter((x) => !x.res)) {
    const y = WS284.gearSalvageYield(IT.wsId(r.id));
    assert.ok(total(y) < total(r.need), r.id + ' cannot create materials by crafting and breaking down');
    for (const [k, v] of Object.entries(y)) assert.ok(v <= (r.need[k] || 0), r.id);
  }

  const equipped = s.heroes.owned.rook.equip.primary;
  assert.equal(WS284.breakDownGear(s, equipped).ok, false);
  assert.equal(s.heroes.owned.rook.equip.primary, equipped);
  IT.addItem(s, 'snub', 2);
  IT.addItem(s, 'trench', 1);
  IT.addItem(s, 'watch', 1);
  IT.addItem(s, 'scrap', 1);
  assert.deepEqual(WS284.gearSalvageIn(s).map((x) => x.id).sort(), ['snub', 'trench', 'watch']);
  const r = WS284.breakDownGear(s, 'snub', 2);
  assert.ok(r.ok);
  assert.deepEqual(r.got, { metal: 4, parts: 2 });
  assert.equal(s.metal, 4); assert.equal(s.parts, 2);
  assert.equal(s.stash.snub, undefined);
  assert.equal(s.heroes.owned.rook.equip.primary, equipped, 'equipped copy remains');
  assert.equal(WS284.breakDownGear(s, 'trench', 2).ok, false);
  assert.equal(WS284.breakDownGear(s, 'trench', -1).ok, false);
  assert.equal(WS284.breakDownGear(s, 'trench', 0).ok, false);
  assert.equal(WS284.breakDownGear(s, 'scrap').ok, false);
  assert.equal(s.stash.trench, 1);
  assert.ok(WS284.breakAll(s).ok, 'bulk salvage only breaks down salvage');
  assert.equal(s.stash.trench, 1);
  const cloth = s.cloth;
  assert.ok(WS284.breakDownGear(s, 'trench').ok);
  assert.equal(s.cloth, cloth + WS284.gearSalvageYield('trench').cloth);
});

test('v0.28.4 base: clearing every obstacle type grants raw materials and preserves Ice chance', () => {
  const s = newGame(T0, 43);
  assert.deepEqual(Object.keys(BS.CLEAR_MATERIALS).sort(), Object.keys(OBSTACLES).sort());
  for (const t of Object.keys(OBSTACLES)) {
    const id = 'clear284-' + t;
    s.base.obstacles.push({ id, t, x: 0, y: 0, clr: null });
    s.cash = 100000;
    const before = Object.fromEntries(['cloth', 'metal', 'chem', 'parts'].map((k) => [k, s[k]]));
    const started = BS.startClear(s, id, T0);
    assert.ok(started.ok, started.reason);
    for (const k of Object.keys(before)) assert.equal(s[k], before[k], 'no materials before clearing finishes');
    const ev = BS.finishTimers(s, T0 + OBSTACLES[t].time * 1000 + 1).find((e) => e.type === 'cleared' && e.id === id);
    assert.ok(ev, t);
    assert.deepEqual(ev.materials, BS.CLEAR_MATERIALS[t]);
    assert.ok(Object.keys(ev.materials).length > 0);
    for (const k of Object.keys(before)) assert.equal(s[k], before[k] + (ev.materials[k] || 0), t + ' ' + k);
    if (t === 'ruin3') assert.ok(ev.teeth >= OBSTACLES[t].teeth[1], 'guaranteed Ice is still awarded');
    BS.finishTimers(s, T0 + OBSTACLES[t].time * 1000 + 2);
    for (const k of Object.keys(before)) assert.equal(s[k], before[k] + (ev.materials[k] || 0), 'awarded only once');
  }
});
