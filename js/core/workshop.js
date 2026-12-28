// v0.23.0 Workshop: the hideout's crafting place. Salvage (picked off fallen rivals in ops and missions) is
// broken down into materials; recipes spend different mixes of them. Helix circuits only come out of
// Helix cases, which only drop in fights, so the best recipes need mission loot.
import { ITEMS, QUALITY, SLOTS, stashList, addItem, wsId } from './items.js';

// Materials live on the save as plain numbers (s.metal, s.cloth, s.parts, s.chem, s.circuit).
export const MATS = {
  metal: { name: 'Scrap metal' },
  cloth: { name: 'Cloth' },
  parts: { name: 'Parts' },
  chem: { name: 'Chemicals' },
  circuit: { name: 'Helix circuit', mission: 1 },
};
export const MAT_IDS = Object.keys(MATS);

// What each salvage item breaks down into, and how often it drops (weights).
export const SALVAGE = {
  scrap: { gives: { metal: 3, parts: 1 }, w: 30 },
  rags: { gives: { cloth: 3 }, w: 25 },
  battery: { gives: { chem: 2, metal: 1 }, w: 20 },
  radio: { gives: { parts: 2, metal: 1 }, w: 15 },
  hcase: { gives: { circuit: 1, parts: 1 }, w: 10 },
};
const W_TOTAL = Object.values(SALVAGE).reduce((a, s) => a + s.w, 0);
export function rollSalvage(r = Math.random()) {
  let x = r * W_TOTAL;
  for (const [id, s] of Object.entries(SALVAGE)) { x -= s.w; if (x < 0) return id; }
  return 'scrap';
}

// Recipes: gear goes to the stash; ammo and medkits go straight onto the shelves.
export const RECIPES = [
  { id: 'leather', need: { cloth: 4, metal: 1 } },
  { id: 'workboots', need: { cloth: 2, metal: 2, parts: 1 } },
  { id: 'bat', need: { metal: 3, parts: 1 } },
  { id: 'ammo', res: 'ammo', n: 6, name: 'Ammo ×6', need: { metal: 2, chem: 1 } },
  { id: 'medkit', res: 'medkits', n: 1, name: 'Medkit', need: { cloth: 2, chem: 2 } },
  { id: 'dressings', need: { cloth: 2, chem: 1 } },
  { id: 'molotov', need: { cloth: 1, chem: 3 } },
  { id: 'stabvest', need: { cloth: 3, metal: 4, parts: 2 } },
  { id: 'nvgoggles', need: { parts: 3, metal: 2, circuit: 2 } },
  { id: 'silenced', need: { metal: 4, parts: 4, circuit: 1 } },
];
export const RECIPE_BY_ID = Object.fromEntries(RECIPES.map((r) => [r.id, r]));
export const recipeName = (r) => r.name || (ITEMS[r.id] || {}).name || r.id;
export const needsMission = (r) => Object.keys(r.need).some((k) => MATS[k].mission);

export const have = (s, k) => Math.floor(s[k] || 0);
export const workshopBuilt = (s) => ((s.base && s.base.buildings) || []).some((b) => b.t === 'workshop' && b.lv >= 1);
export const salvageIn = (s) => Object.keys(SALVAGE).filter((id) => (s.stash || {})[id] > 0).map((id) => ({ id, n: s.stash[id], gives: SALVAGE[id].gives }));

export function breakDown(s, id, n = 1) {
  const sv = SALVAGE[id];
  const own = (s.stash || {})[id] || 0;
  if (!sv || own < 1) return { ok: false, reason: 'Nothing to break down' };
  n = Math.min(n, own);
  s.stash[id] = own - n;
  if (!s.stash[id]) delete s.stash[id];
  const got = {};
  for (const [k, v] of Object.entries(sv.gives)) { s[k] = (s[k] || 0) + v * n; got[k] = v * n; }
  s.stats && (s.stats.salvaged = (s.stats.salvaged || 0) + n);
  return { ok: true, id, n, got };
}
export function breakAll(s) {
  const got = {};
  let n = 0;
  for (const { id, n: k } of salvageIn(s)) {
    const r = breakDown(s, id, k);
    n += r.n;
    for (const [m, v] of Object.entries(r.got)) got[m] = (got[m] || 0) + v;
  }
  return n ? { ok: true, n, got } : { ok: false, reason: 'No salvage in the stash' };
}
// v0.28.4: spare gear in the stash breaks down by slot and quality. Equipped copies live on the
// operators, never in the stash, so only spare copies can be broken down.
const GEAR_BASE = {
  primary: { metal: 2, parts: 1 },
  melee: { metal: 2, cloth: 1 },
  head: { cloth: 2, metal: 1 },
  jacket: { cloth: 2, metal: 1 },
  body: { metal: 2, cloth: 1 },
  gloves: { cloth: 2, metal: 1 },
  boots: { cloth: 2, metal: 1 },
  acc: { parts: 1, chem: 1 },
  utility: { parts: 1, chem: 1 },
  trinket: { parts: 1, chem: 1 },
};
const GEAR_SPECIAL = {
  nvgoggles: { parts: 1, chem: 1 },
  medkitpro: { cloth: 1, chem: 2 },
  dressings: { cloth: 1, chem: 1 },
};
const TIER_RANK = { worn: 0, common: 0, street: 1, uncommon: 1, tuned: 2, pro: 2, rare: 2, custom: 3, elite: 3, epic: 3, legend: 4, legendary: 4 };
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

export function gearSalvageYield(itemId) {
  if (typeof itemId !== 'string' || !Object.hasOwn(ITEMS, itemId)) return null;
  const it = ITEMS[itemId];
  if (!it || !it.slot || !SLOTS.some((sl) => sl.kind === it.slot)) return null;
  const baseId = itemId.startsWith('ws_') && it.src === 'craft' ? itemId.slice(3) : itemId;
  const base = GEAR_SPECIAL[baseId] || GEAR_BASE[it.slot];
  if (!base) return null;
  const rank = QUALITY[it.q]?.rank ?? TIER_RANK[it.q] ?? 0;
  const out = {};
  Object.entries(base).forEach(([k, v], i) => {
    out[k] = v + (i === 0 ? rank : Math.floor(rank / 2));
  });
  // Crafting and then breaking down the same item must never create free materials.
  const crafted = {
    ws_bat: { metal: 2, parts: 1 },
    ws_molotov: { cloth: 1, chem: 1 },
    ws_nvgoggles: { parts: 1, metal: 1 },
  };
  if (Object.hasOwn(crafted, itemId)) return { ...crafted[itemId] };
  const recipe = RECIPES.find((r) => !r.res && wsId(r.id) === itemId);
  if (recipe) {
    for (const k of Object.keys(out)) {
      out[k] = Math.min(out[k], recipe.need[k] || 0);
      if (!out[k]) delete out[k];
    }
    const limit = Math.max(1, sum(recipe.need) - 1);
    while (sum(out) > limit) {
      const k = Object.keys(out).sort((a, b) => out[b] - out[a])[0];
      if (--out[k] === 0) delete out[k];
    }
    if (!Object.keys(out).length) {
      const k = Object.keys(recipe.need).find((m) => !MATS[m]?.mission);
      if (k) out[k] = 1;
    }
  }
  return out;
}
export const gearSalvageIn = (s) => stashList(s || {})
  .filter(({ id }) => gearSalvageYield(id))
  .map(({ id, n }) => ({ id, n, gives: gearSalvageYield(id) }));

export function breakDownGear(s, itemId, n = 1) {
  const gives = gearSalvageYield(itemId);
  if (!gives) return { ok: false, reason: 'That item cannot be broken down as gear' };
  if (!Number.isInteger(n) || n < 1) return { ok: false, reason: 'Choose how many to break down' };
  const own = s && s.stash && Object.hasOwn(s.stash, itemId) ? Math.floor(Number(s.stash[itemId]) || 0) : 0;
  if (own < 1) {
    const equipped = Object.values((s && s.heroes && s.heroes.owned) || {}).some((rec) => rec && Object.values(rec.equip || {}).includes(itemId));
    return { ok: false, reason: equipped ? 'That item is equipped. Unequip it first.' : 'No spare gear to break down' };
  }
  if (n > own) return { ok: false, reason: 'Not enough spare copies in the stash. Equipped gear cannot be broken down.' };
  s.stash[itemId] = own - n;
  if (!s.stash[itemId]) delete s.stash[itemId];
  const got = {};
  for (const [k, v] of Object.entries(gives)) { s[k] = (s[k] || 0) + v * n; got[k] = v * n; }
  s.stats && (s.stats.salvaged = (s.stats.salvaged || 0) + n);
  return { ok: true, id: itemId, n, got };
}

export function canMake(s, rid, { bench } = {}) {
  const r = RECIPE_BY_ID[rid];
  if (!r) return { ok: false, reason: 'Unknown recipe' };
  if (!bench && !workshopBuilt(s)) return { ok: false, reason: 'Build a Workshop first' };
  for (const [k, v] of Object.entries(r.need)) if (have(s, k) < v) return { ok: false, reason: `Need ${v} ${MATS[k].name.toLowerCase()}` };
  return { ok: true, recipe: r };
}
export function make(s, rid, opts) {
  const c = canMake(s, rid, opts);
  if (!c.ok) return c;
  const r = c.recipe;
  for (const [k, v] of Object.entries(r.need)) s[k] -= v;
  if (r.res) s[r.res] = (s[r.res] || 0) + r.n;
  else addItem(s, wsId(r.id), 1);
  s.stats && (s.stats.crafted = (s.stats.crafted || 0) + 1);
  return { ok: true, id: r.id, out: r.res ? null : wsId(r.id), name: r.res ? recipeName(r) : ITEMS[wsId(r.id)].name };
}
