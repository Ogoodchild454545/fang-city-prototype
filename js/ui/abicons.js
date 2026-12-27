// v0.24.12 ability button icons (stroke SVG paths, original art). Split out of tactics.js so the Crew and
// operator screens can draw them without loading the whole battle screen at startup.
export const ICONS = {
  shot: '<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
  aimed: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4"/>',
  overwatch: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3" fill="currentColor"/>',
  hunker: '<path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z"/><path d="M8 12l3 3 5-6"/>',
  fortify: '<path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z"/><path d="M12 7v10M7 12h10"/>',
  heal: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 7v10M7 12h10"/>',
  melee: '<path d="M5 19L17 4M9 20L20 8M3 14L13 3"/>',
  melee_blunt: '<rect x="4" y="4" width="9" height="6" rx="1.2" transform="rotate(-38 8.5 7)"/><path d="M10.5 9.5L20 19"/><path d="M4 17l3-1M7 20l1-3"/>',
  melee_blade: '<path d="M20 4c-4.5 1-8 4.2-10 8.5l1.5 1.5c4.3-2 7.5-5.5 8.5-10z"/><path d="M10 12.5L4 18.5M8.5 10.5l5 5"/>',
  lunge: '<path d="M4 18L18 4M18 4h-7M18 4v7"/><path d="M4 12l4 4"/>',
  dash: '<path d="M4 6l6 6-6 6M12 6l6 6-6 6"/>',
  sprint: '<path d="M3 6l6 6-6 6M10 6l6 6-6 6M17 6l4 6-4 6"/>',
  breach: '<path d="M12 2l2 6 6-3-3 6 6 2-6 2 3 6-6-3-2 6-2-6-6 3 3-6-6-2 6-2-3-6 6 3z"/>',
  suppress: '<path d="M3 7h12M3 12h15M3 17h12"/><path d="M17 5l4 2-4 2M19 10l3 2-3 2M17 15l4 2-4 2"/>',
  venom: '<path d="M12 2c3 5 7 9 7 13a7 7 0 01-14 0c0-4 4-8 7-13z"/><path d="M9 15a3 3 0 003 3"/>',
  pounce: '<path d="M3 19c3-9 9-13 18-14"/><path d="M15 4h6v6"/><path d="M5 21l3-3M9 21l2-2"/>',
  maul: '<path d="M4 4l5 7M9 3l4 8M14 3l3 8M19 4l1 7"/><path d="M4 15c3 4 13 4 16 0"/>',
  secondwind: '<path d="M12 21s-8-5-8-11a4.5 4.5 0 018-3 4.5 4.5 0 018 3c0 6-8 11-8 11z"/><path d="M9 12h6M12 9v6"/>',
  howl: '<path d="M4 14l5-1 3-6 2 4 6-1-4 5 2 6-5-3-5 3 1-5z"/><path d="M19 3c1 1 2 3 2 5M16 4c1 1 1.5 2 1.5 3"/>',
  brace: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M9 6h6v3H9z"/><path d="M9 13h6M9 16h6"/>',
  taunt: '<path d="M4 9v6h4l6 5V4L8 9z"/><path d="M17 8c1.5 1 1.5 7 0 8M20 5c3 3 3 11 0 14"/>',
  // v0.19 new kits
  smash: '<rect x="3" y="3" width="10" height="6" rx="1"/><path d="M8 9l9 12"/><path d="M15 14l3-1M17 17l4 0M14 18l1 3"/>',
  guard: '<path d="M9 3l7 3v5c0 4-3 7-7 9-4-2-7-5-7-9V6z"/><path d="M18 8l4 2v4c0 2-1 4-3 5"/>',
  cleave: '<path d="M3 15c4-8 14-8 18 0"/><path d="M17 11l4 4-5 1"/><rect x="2" y="17" width="6" height="4" rx="1"/>',
  yell: '<path d="M4 10v4h3l5 4V6L7 10z"/><path d="M15 9l3-2M15 12h4M15 15l3 2"/><path d="M20 4l1 2-1 2"/>',
  mark: '<circle cx="12" cy="12" r="6"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/><path d="M10 12h4M12 10v4"/>',
  flare: '<path d="M12 21V11"/><path d="M12 11c-3-2-3-6 0-8 3 2 3 6 0 8z"/><path d="M5 8l2 1M19 8l-2 1M6 14l2-1M18 14l-2-1"/>',
  flash: '<rect x="8" y="9" width="8" height="12" rx="2"/><path d="M10 9V6h4v3M14 6l3-3"/><path d="M3 4l3 2M2 10h3M21 10h-3M21 4l-3 2"/>',
  jam: '<path d="M5 13a7 7 0 0114 0M8 13a4 4 0 018 0"/><circle cx="12" cy="14" r="1.5" fill="currentColor"/><path d="M3 3l18 18"/>',
  trap: '<path d="M4 18V12M20 18V10"/><path d="M4 13l16-2"/><path d="M2 20h20"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/>',
  hide: '<path d="M3 15c3-5 6-7 9-7s6 2 9 7"/><path d="M8 18l-2 3M16 18l2 3M12 19v3"/><path d="M5 5c2 1 3 2 4 4M19 5c-2 1-3 2-4 4"/>',
  backstab: '<path d="M4 20l9-9"/><path d="M13 11c2-5 5-7 8-8-1 3-3 6-8 8z"/><path d="M6 14l4 4"/>',
  hamstring: '<path d="M8 3v8l-3 10M16 3v8l3 10"/><path d="M3 15l18-3"/>',
  stim: '<path d="M15 3l6 6M10 8l6 6M18 6l-9 9-4 1 1-4 9-9z"/><path d="M5 19l-2 2"/>',
  resupply: '<rect x="3" y="9" width="18" height="11" rx="1"/><path d="M3 13h18M9 9V6h6v3"/><path d="M8 16h2M14 16h2"/>',
  comms: '<rect x="8" y="9" width="8" height="12" rx="2"/><path d="M12 9V4"/><path d="M6 6a8 8 0 0112 0M8 8a5 5 0 018 0"/>',
  bribe: '<rect x="3" y="6" width="18" height="12" rx="1"/><path d="M3 6l9 7 9-7"/><path d="M12 15v3"/>',
  bandage: '<circle cx="9" cy="10" r="6"/><circle cx="9" cy="10" r="2"/><path d="M15 10v8a3 3 0 003 3h3"/><path d="M15 15h6M15 19h3"/>',
};

export function abilityIcon(kind) {
  const d = ICONS[kind] || ICONS.shot;
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
}
