const UNITS = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc'];
export function fmt(n, dec = 1) {
  if (!isFinite(n)) return '∞';
  const neg = n < 0; n = Math.abs(n);
  let out;
  if (n < 1000) out = n < 10 && n % 1 ? n.toFixed(1) : Math.floor(n).toString();
  else {
    const e = Math.min(UNITS.length - 1, Math.floor(Math.log10(n) / 3));
    const v = n / Math.pow(1000, e);
    out = (v >= 100 ? Math.floor(v) : v.toFixed(v >= 10 ? 1 : 2).replace(/\.?0+$/, '')) + UNITS[e];
  }
  return (neg ? '-' : '') + out;
}
export const money = (n) => '$' + fmt(n);
export const ICO = {
  cash: 'assets/icons/cash-64.webp',
  influence: 'assets/icons/rep-64.webp',
  teeth: 'assets/icons/ice-64.webp',
  ammo: 'assets/icons/ammo-64.webp',
  medkits: 'assets/icons/medkit-64.webp',
  parts: 'assets/icons/parts-64.webp',
  metal: 'assets/icons/metal-64.webp',
  cloth: 'assets/icons/cloth-64.webp',
  chem: 'assets/icons/chem-64.webp',
  circuit: 'assets/icons/circuit-64.webp',
};
const NAMES = { influence: 'Rep', cash: 'Cash', teeth: 'Ice', ammo: 'Ammo', medkits: 'Medkits', parts: 'Parts', metal: 'Scrap metal', cloth: 'Cloth', chem: 'Chemicals', circuit: 'Helix circuit' };
export const resName = (r) => NAMES[r] || r;

const UI_SVG = {
  hideout: '<path d="M3 11.5L12 4l9 7.5"/><path d="M5 10v9.5h14V10"/><path d="M9.5 19.5V14h5v5.5"/>',
  crew: '<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="17" cy="9.5" r="2.3"/><path d="M15.8 14.3c2 .4 3.7 2 4.2 4.7"/>',
  ops: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/>',
  safehouse: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M12 9v-1.5M12 16.5V15M9 12H7.5M16.5 12H15"/>',
  city: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 1 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  market: '<path d="M12 4v16M6 7h12M4 14l2-7 2 7a2.5 2.5 0 0 1-4 0zM16 14l2-7 2 7a2.5 2.5 0 0 1-4 0zM8 20h8"/>',
  bolt: '<path d="M13 2.5L5.5 13h5.5l-1 8.5L18.5 11H13z" fill="currentColor" stroke="none"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  sound: '<path d="M4.5 9.5H8l4.5-4v13L8 14.5H4.5z"/><path d="M16 8.5a4.5 4.5 0 0 1 0 7M18.8 6a8 8 0 0 1 0 12"/>',
  mute: '<path d="M4.5 9.5H8l4.5-4v13L8 14.5H4.5z"/><path d="M16 9l5 6M21 9l-5 6"/>',
  lock: '<rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>',
  hammer: '<path d="M14.5 4.5l5 5-2 2-1.5-1.5-8 8-3-3 8-8L11.5 5.5z"/><path d="M11 4.5l3.5 0 5 5"/>',
  crate: '<path d="M3.5 7.5L12 3l8.5 4.5v9L12 21l-8.5-4.5z"/><path d="M3.5 7.5L12 12l8.5-4.5M12 12v9"/>',
  folder: '<path d="M3.5 6.5h6l2 2h9v10a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5z"/>',
  track: '<path d="M4 18l5-12M20 18l-5-12M7.5 10h9M6 14h12M4.5 18h15"/>',
  briefcase: '<rect x="3.5" y="7.5" width="17" height="12" rx="2"/><path d="M9 7.5V5.5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5.5v2M3.5 12.5h17"/>',
  shard: '<path d="M12 2.5l7 7.5-7 11.5L5 10z"/><path d="M5 10h14"/>',
  star: '<path d="M12 3l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1-4.4-4.3 6.1-.9z"/>',
  pin: '<path d="M12 17v4.5M7.5 4.5h9l-1.5 5 2.5 3.5h-11L9 9.5z"/>',
  swords: '<path d="M5 19l14-14M15 5h4v4M19 19L5 5M9 5H5v4"/>',
  map: '<path d="M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2z"/><path d="M9 4.5v13M15 6.5v13"/>',
  sparkle: '<path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>',
  ticket: '<path d="M3.5 8a1.5 1.5 0 0 1 1.5-1.5h14A1.5 1.5 0 0 1 20.5 8v2a2 2 0 0 0 0 4v2a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 16v-2a2 2 0 0 0 0-4z"/><path d="M12 6.5v11" stroke-dasharray="2 2"/>',
  paint: '<path d="M18.5 3.5l2 2-9 9-3.5 1.5 1.5-3.5z"/><path d="M7.5 15.5c-2 .5-3 2-3.5 4 2-.5 3.5-1.5 4-3.5"/>',
  shield: '<path d="M12 3l7.5 3v6c0 4.5-3.2 7.8-7.5 9-4.3-1.2-7.5-4.5-7.5-9V6z"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
};
export const uiIco = (name, cls = 'ui-ico') => {
  const d = UI_SVG[name] || UI_SVG.ops;
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
};

const CASH_SVG = `<svg class="ico-svg ico-cash" viewBox="0 0 24 24" aria-hidden="true">
  <rect x="2" y="7" width="18" height="11" rx="2" fill="#1d4d32" stroke="#5cc47f" stroke-width="1.4"/>
  <rect x="4" y="5" width="18" height="11" rx="2" fill="#276942" stroke="#8de6a8" stroke-width="1.4"/>
  <circle cx="13" cy="10.5" r="3.4" fill="#153b25" stroke="#e0b854" stroke-width="1.2"/>
  <path d="M13 8.3v4.4M11.9 9.5c0-.6.5-1 1.1-1s1.1.3 1.1.9c0 .6-.5.8-1.1 1-.6.2-1.1.4-1.1 1s.5.9 1.1.9 1.1-.4 1.1-1" fill="none" stroke="#f5d57a" stroke-width="1.15" stroke-linecap="round"/>
</svg>`;
export const ico = (r, cls = 'ico-img') => {
  if (r === 'cash') return `<img loading="lazy" decoding="async" class="${cls} ico-cashstack" src="assets/icons/cashstack.webp" alt="Cash">`;
  return `<img loading="lazy" decoding="async" class="${cls}" src="${ICO[r] || ICO.cash}" alt="${resName(r)}">`;
};
export function dur(sec) {
  sec = Math.max(0, Math.ceil(sec));
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60), s = sec % 60;
  if (m < 60) return s ? `${m}m ${s}s` : `${m}m`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function rewardText(r) {
  const p = [];
  if (r.cash) p.push(money(r.cash));
  if (r.teeth) p.push(`${ico('teeth')} ${fmt(r.teeth)} Ice`);
  if (r.influence) p.push(`${ico('influence')} ${fmt(r.influence)} Rep`);
  if (r.ammo) p.push(`${ico('ammo')} ${fmt(r.ammo)} ammo`);
  if (r.medkits) p.push(`${ico('medkits')} ${fmt(r.medkits)} medkits`);
  if (r.ticket) p.push(`${uiIco('ticket')} ${r.ticket} rush ticket`);
  if (r.gear) p.push(`${uiIco('crate')} gear`);
  if (r.skin) p.push(`${uiIco('paint')} ${r.skin} finish`);
  return p.join(' · ');
}

export function rewardTextPlain(r) {
  const p = [];
  if (r.cash) p.push(money(r.cash));
  if (r.teeth) p.push(`${fmt(r.teeth)} Ice`);
  if (r.influence) p.push(`${fmt(r.influence)} Rep`);
  if (r.ammo) p.push(`${fmt(r.ammo)} ammo`);
  if (r.medkits) p.push(`${fmt(r.medkits)} medkits`);
  if (r.ticket) p.push(`${r.ticket} rush ticket`);
  if (r.gear) p.push('gear');
  if (r.skin) p.push(`${r.skin} skin`);
  return p.join(' · ');
}
