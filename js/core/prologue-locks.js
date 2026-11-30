// v0.24.0 which buildings a NEW crew's prologue keeps locked until its tour shows them (no imports: js/core/base.js uses it).
const LOCK_OF = { scrapyard: 'mats', stitch: 'mats', chemshed: 'mats', factory: 'factory', sniper: 'defences', cannon: 'defences', wall: 'defences' };
export const TAUGHT_BY = { mats: 3, recruit: 3, factory: 4, defences: 4 };

// A new crew's building that the prologue hasn't shown yet: { ok:false, reason } (null when open).
export function buildLock(s, type) {
  const p = s && s.prologue, f = LOCK_OF[type];
  if (!p || !p.gate || !f || p.n >= 5 || p.taught && p.taught[f]) return null;
  return { ok: false, reason: `Unlocks after prologue mission ${TAUGHT_BY[f]}` };
}

