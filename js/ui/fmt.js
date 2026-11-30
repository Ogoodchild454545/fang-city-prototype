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
export const ico = (r, cls = 'ico-img') => `<img loading="lazy" decoding="async" class="${cls}" src="${ICO[r] || ICO.cash}" alt="${resName(r)}">`;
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
  if (r.ticket) p.push(`🎟️ ${r.ticket} rush ticket`);
  if (r.gear) p.push(`🎒 gear`);
  if (r.skin) p.push(`✨ ${r.skin} skin`);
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
