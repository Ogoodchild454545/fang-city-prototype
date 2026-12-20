// Grounded physical figurine paint schemes (cosmetic only — zero gameplay stats).
// Lore-aligned names from Fang City Story: Standard, Streetworn, Dockside Rust,
// Scratched Helix White, Velvet Noir, War Surplus, Pewter/Brass Collector.

export const PAINTS = {
  standard: {
    id: 'standard', name: 'Standard', cost: 0,
    blurb: 'Factory tabletop coat straight out of the box.',
    css: 'none', tint: null, tintAlpha: 0, plinth: '#2f2a27', rim: '#7b7268',
  },
  streetworn: {
    id: 'streetworn', name: 'Streetworn', cost: 80,
    blurb: 'Rain-soaked wool, scuffed leather, and canal grit.',
    css: 'saturate(0.74) contrast(1.12) brightness(0.93)', tint: '#6e6357', tintAlpha: 0.22, plinth: '#3a342e', rim: '#a59582',
  },
  dockside: {
    id: 'dockside', name: 'Dockside Rust', cost: 120,
    blurb: 'Salt-pitted iron wash and wet timber dock patina.',
    css: 'sepia(0.34) saturate(1.18) hue-rotate(-14deg) contrast(1.08)', tint: '#b5562c', tintAlpha: 0.24, plinth: '#4a2f24', rim: '#d97a4a',
  },
  helix: {
    id: 'helix', name: 'Scratched Helix White', cost: 150,
    blurb: 'Defaced corporate composite with the Helix crest scraped off.',
    css: 'saturate(0.45) brightness(1.14) contrast(1.12)', tint: '#c8dced', tintAlpha: 0.26, plinth: '#cfd7e0', rim: '#7bc8ff',
  },
  velvet: {
    id: 'velvet', name: 'Velvet Noir', cost: 160,
    blurb: 'Midnight club lacquer with deep crimson shadow wash.',
    css: 'contrast(1.22) saturate(0.88) hue-rotate(-18deg) brightness(0.90)', tint: '#992647', tintAlpha: 0.24, plinth: '#2d1624', rim: '#e05270',
  },
  surplus: {
    id: 'surplus', name: 'War Surplus', cost: 120,
    blurb: 'Second War olive drab, field stencil, and chipped enamel.',
    css: 'sepia(0.28) hue-rotate(36deg) saturate(0.95) contrast(1.06)', tint: '#687a49', tintAlpha: 0.24, plinth: '#313a29', rim: '#95b06e',
  },
  pewter: {
    id: 'pewter', name: 'Pewter / Brass Collector', cost: 240,
    blurb: 'Hand-cast collector metal with warm antique brass dry-brushing.',
    css: 'grayscale(0.76) sepia(0.40) contrast(1.22) brightness(1.04)', tint: '#cfa048', tintAlpha: 0.30, plinth: '#463925', rim: '#e8b954',
  },
};

const HERO_PAINTS = {
  rook:  ['standard', 'streetworn', 'dockside', 'pewter'],
  anvil: ['standard', 'helix', 'surplus', 'pewter'],
  jinx:  ['standard', 'velvet', 'dockside', 'pewter'],
  sledge:['standard', 'surplus', 'dockside', 'pewter'],
  vigil: ['standard', 'velvet', 'streetworn', 'pewter'],
  sable: ['standard', 'velvet', 'helix', 'pewter'],
  reed:  ['standard', 'dockside', 'helix', 'pewter'],
};
const DEFAULT_SET = ['standard', 'streetworn', 'surplus', 'pewter'];

export function ensureCosmetics(state) {
  if (!state.cosmetics || typeof state.cosmetics !== 'object') state.cosmetics = { owned: {}, equipped: {} };
  if (!state.cosmetics.owned || typeof state.cosmetics.owned !== 'object') state.cosmetics.owned = {};
  if (!state.cosmetics.equipped || typeof state.cosmetics.equipped !== 'object') state.cosmetics.equipped = {};
  return state.cosmetics;
}

export function paintsFor(heroId) {
  return (HERO_PAINTS[heroId] || DEFAULT_SET).map((id) => PAINTS[id]).filter(Boolean);
}

export function ownsPaint(state, heroId, paintId) {
  if (paintId === 'standard') return true;
  const c = ensureCosmetics(state);
  return !!c.owned[`${heroId}:${paintId}`];
}

export function equippedPaintId(state, heroId) {
  const c = ensureCosmetics(state);
  const pid = c.equipped[heroId];
  return (pid && PAINTS[pid] && ownsPaint(state, heroId, pid)) ? pid : 'standard';
}

export function equippedPaint(state, heroId) {
  return PAINTS[equippedPaintId(state, heroId)] || PAINTS.standard;
}

export function buyPaint(state, heroId, paintId) {
  const p = PAINTS[paintId];
  if (!p) return { ok: false, reason: 'Unknown finish' };
  const c = ensureCosmetics(state);
  const key = `${heroId}:${paintId}`;
  if (paintId === 'standard' || c.owned[key]) {
    c.equipped[heroId] = paintId;
    return { ok: true, already: true, paint: p };
  }
  if ((state.teeth || 0) < p.cost) return { ok: false, reason: `Needs ${p.cost} Ice` };
  state.teeth -= p.cost;
  c.owned[key] = 1;
  c.equipped[heroId] = paintId;
  return { ok: true, bought: true, paint: p };
}

export function equipPaint(state, heroId, paintId) {
  if (!PAINTS[paintId]) return { ok: false, reason: 'Unknown finish' };
  if (!ownsPaint(state, heroId, paintId)) return { ok: false, reason: 'Not owned yet' };
  ensureCosmetics(state).equipped[heroId] = paintId;
  return { ok: true, paint: PAINTS[paintId] };
}
