// v0.24.0 Seasons. Season 1 is a 5-mission prologue: missions 1-2 are the intro fights (js/ui/intro.js),
// 3-5 are built here, each teaching one new thing and harder each time. Later seasons hold 10 missions each.
import { startBattle, packFromState, gunOf, defaultOverwatchAngle } from './tactics.js';
import { opMap } from './ops.js';
import { grantHero } from './heroes.js';
import { TAUGHT_BY, buildLock } from './prologue-locks.js';
export { buildLock };

export const SEASONS = [
  { id: 's1', name: 'Season 1', sub: 'Prologue', length: 5, missions: [
    { n: 1, name: 'The docks job', teach: 'Move, cover, shoot, Pounce', intro: 1 },
    { n: 2, name: 'Helix strikes back', teach: 'Helix grunts and Overwatch', intro: 2 },
    { n: 3, name: 'The Helix lab', teach: 'A crew of two', map: 'neon_strip', crew: ['rook', 'sledge'],
      foes: ['knack', 'grat', 'ghound'], elv: 2, cash: 350, boxDiff: 0.3 },
    { n: 4, name: 'The rail yard', teach: 'Overwatch traps and the yard itself', map: 'rail_sidings', crew: ['rook', 'sledge'],
      foes: ['hook', 'ghound', 'ghound', 'gboar'], elv: 3, cash: 450, ow: 2, boxDiff: 0.55 },
    { n: 5, name: 'The depot', teach: 'A Helix commander: Anvil', map: 'foundry', crew: ['rook', 'sledge'],
      foes: ['anvilhx', 'ghound', 'gboar'], elv: 4, cash: 700, ow: 1, boss: 'anvilhx', boxDiff: 0.85 },
  ] },
  { id: 's2', name: 'Season 2', sub: 'Coming soon', length: 10, missions: [] },
];
export const PROLOGUE = SEASONS[0].missions;
export const missionOf = (n) => PROLOGUE.find((m) => m.n === n) || null;

// What the hideout teaches after each prologue mission (a short guided tour, 1-2 stops). Until then those
// buildings stay locked on NEW crews; after mission 5 everything is open and the guidance stops.
export const TOURS = {
  3: [
    { f: 'mats', building: ['scrapyard', 'stitch', 'chemshed'], title: 'Scrap Yard, Stitch Shop, Chem Shed',
      text: 'They make metal, cloth and chemicals on their own, so the Workshop never runs dry. Build one now.' },
    { f: 'recruit', title: 'Recruiting', text: 'Crew joins from crates (shards), by level, from some ops, and from the Market. Tap Crew to see who’s next.' },
  ],
  4: [
    { f: 'factory', building: ['factory'], title: 'Factory', text: 'Crafts proper gear from blueprints, parts and Cash. The crates drop the blueprints.' },
    { f: 'defences', building: ['sniper', 'cannon', 'wall'], title: 'Defences', text: 'Sniper Nests, Scrap Cannons and Barricades hold the hideout while you’re out on a job.' },
  ],
};
// s.prologue: { n: missions done, gate: 1 on crews that started with this prologue, taught: {f: 1} }
export function prologue(s) {
  if (!s.prologue) s.prologue = { n: 0, taught: {} };
  const p = s.prologue;
  p.taught ||= {};
  // the intro fights are missions 1-2: a crew past the intro (or an old save without one) has them done
  // (v0.24.3: a save with no intro at all counts only once Rook's first lesson is won, so an old save that never
  // played it isn't sent to mission 3 while Boss's orders still say "win the street lesson")
  const m1 = !!(s.heroes && s.heroes.tutorialDone);
  const introDone = s.intro ? (s.intro.step === 'done' || s.intro.step === 'tour') : m1;
  if (introDone && p.n < 2) p.n = 2; else if (m1 && p.n < 1) p.n = 1;
  return p;
}
export const done = (s) => prologue(s).n;
export const complete = (s) => done(s) >= 5;
export function missionState(s, n) {
  const d = done(s);
  return n <= d ? 'complete' : n === d + 1 ? 'unlocked' : 'locked';
}
// the next prologue mission this hideout can start (3-5), or null
export function nextMission(s) {
  const d = done(s);
  return d >= 2 && d < 5 ? missionOf(d + 1) : null;
}
export function startMission(s, n, seed) {
  const m = missionOf(n);
  if (!m || m.intro) return null;
  const map = opMap({ map: m.map }, m.crew.length, m.foes.length);
  const recs = {}, ammo = {}, medkits = {};
  for (const id of m.crew) {
    recs[id] = s.heroes.owned[id] ? packFromState(s, id)
      : { stars: 1, lv: Math.max(2, m.elv), alv: (s.player && s.player.lv) || 1, perks: [], gear: null, equip: null, bandages: 1 };
    ammo[id] = 6; medkits[id] = 1;
  }
  const b = startBattle({
    map, player: m.crew, enemy: m.foes, seed: (seed >>> 0) || (s.rng >>> 0) || 1,
    label: `Prologue ${n}/5 · ${m.name}`, kind: 'op', pvp: false, reward: { cash: m.cash, influence: 0 },
    loadout: { recs, ammo, medkits },
    enemyRecs: m.foes.map((id) => ({ lv: id === m.boss ? m.elv + 1 : m.elv })),
  });
  b.prologue = n; b.freeAmmo = 1; b.boxDiff = m.boxDiff;
  // lent crew: Hale's rebel only fights alongside Rook; he isn't yours
  for (const u of b.units) if (u.side === 'player' && !s.heroes.owned[u.hero]) u.lent = 1;
  // Helix sets traps: guns that start the fight on Overwatch
  let ow = m.ow || 0;
  for (const u of b.units) if (ow > 0 && u.side === 'enemy' && u.hero !== m.boss && gunOf(u)) { u.overwatch = true; u.overwatchDir = defaultOverwatchAngle(b, u); ow--; }
  return b;
}

// A prologue mission was won. Returns { joined: hero id } when Anvil joins the crew (mission 5).
export function finishMission(s, n) {
  const p = prologue(s);
  if (n !== p.n + 1) return {};
  p.n = n;
  const out = {};
  if (TOURS[n] && p.gate) p.tour = n;
  if (n >= 5) {
    for (const f of Object.keys(TAUGHT_BY)) p.taught[f] = 1;
    delete p.tour;
    if (!s.heroes.owned.anvil) { grantHero(s, 'anvil'); out.joined = 'anvil'; }
    s.player.gotTank = 1;
  }
  return out;
}
export function teach(s, f) { prologue(s).taught[f] = 1; }
