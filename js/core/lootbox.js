// v0.23.2 Loot boxes: every won mission drops one box with one random reward.
// Rarity first (harder missions tilt the odds a little), then the kind of reward.
import { ITEMS, ITEM_IDS, QUALITY, addItem } from './items.js';
import { rngNext } from './rng.js';

export const TIERS = ['worn', 'street', 'tuned', 'custom', 'legend']; // Common .. Legendary
export const BASE_W = [50, 28, 14, 6, 2];
const TILT = [-0.3, 0, 0.6, 1.0, 1.5]; // per tier, at full difficulty
export function tierWeights(diff = 0) {
  const t = Math.max(0, Math.min(1, diff));
  return BASE_W.map((w, i) => w * (1 + TILT[i] * t));
}
// percent chance of each tier at a difficulty (for the info line and the report)
export const tierOdds = (diff = 0) => { const w = tierWeights(diff), sum = w.reduce((a, b) => a + b, 0); return w.map((x) => Math.round((x / sum) * 1000) / 10); };
// mission difficulty 0..1 from the enemy level (Lv 1 = 0, Lv 7+ = 1)
export const diffOf = (elv = 1) => Math.max(0, Math.min(1, (elv - 1) / 6));

export const KINDS = [['gear', 40], ['mats', 30], ['cash', 20], ['ice', 10]];
const MAT_N = [4, 7, 10, 15, 22], CIRC_N = [0, 0, 1, 2, 4], CASH_N = [150, 300, 600, 1200, 2500], ICE_N = [2, 4, 8, 15, 30];
const MATS = ['metal', 'cloth', 'chem', 'parts'];

const pick = (h, pairs) => { let r = rngNext(h) * pairs.reduce((a, p) => a + p[1], 0); for (const p of pairs) { r -= p[1]; if (r < 0) return p[0]; } return pairs[pairs.length - 1][0]; };
const gearPool = (q) => ITEM_IDS.filter((id) => ITEMS[id].q === q && ITEMS[id].slot && !['level', 'drop', 'craft'].includes(ITEMS[id].src) && ITEMS[id].kind !== 'salvage');

export function rollLootBox(h, diff = 0) {
  const w = tierWeights(diff);
  const ti = TIERS.indexOf(pick(h, TIERS.map((q, i) => [q, w[i]])));
  const q = TIERS[ti];
  let kind = pick(h, KINDS);
  const box = { q, rarity: QUALITY[q].name, kind };
  if (kind === 'gear') {
    const pool = gearPool(q);
    if (pool.length) box.item = pool[Math.floor(rngNext(h) * pool.length)];
    else kind = box.kind = 'cash';
  }
  if (kind === 'mats') { box.mat = MATS[Math.floor(rngNext(h) * MATS.length)]; box.n = MAT_N[ti]; if (CIRC_N[ti]) box.circuit = CIRC_N[ti]; }
  if (kind === 'cash') box.cash = CASH_N[ti];
  if (kind === 'ice') box.ice = ICE_N[ti];
  return box;
}
export function grantLootBox(s, box) {
  if (box.item) addItem(s, box.item, 1);
  if (box.mat) s[box.mat] = (s[box.mat] || 0) + box.n;
  if (box.circuit) s.circuit = (s.circuit || 0) + box.circuit;
  if (box.cash) { s.cash += box.cash; s.lifetime = (s.lifetime || 0) + box.cash; }
  if (box.ice) s.teeth = (s.teeth || 0) + box.ice;
  s.stats && (s.stats.boxes = (s.stats.boxes || 0) + 1);
  return box;
}
