// v0.11 base facilities: the Clinic and the Factory are buildings. Build one in the Hideout,
// tap it, and its panel opens (no separate menu anywhere else).
import { ITEMS, QUALITY, STAT_DEFS } from '../core/items.js';
import * as P from '../core/progression.js';
import * as FX from '../core/factory.js';
import { HEROES } from '../core/heroes.js';
import { money, dur, esc, ico } from './fmt.js';
import { itemImg, itemCard } from './character.js';
import * as Audio from './audio.js';

const left = (end, now) => `<span data-until="${end}">${dur(Math.max(0, (end - now) / 1000))}</span>`;
const st = (ctx) => (ctx.sub.fac ||= { pick: null });

// v0.28.0 crisp custom vector SVG icons for all 5 medical supplies (zero emoji)
export const MED_SVG = {
  bandages: '<svg viewBox="0 0 24 24" fill="none" stroke="#f0d9d5" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="8" rx="4" fill="#3a1717" stroke="#e05248"/><path d="M9 8v8M15 8v8M11 11h2M11 13h2" stroke="#f7ece8"/></svg>',
  antidote: '<svg viewBox="0 0 24 24" fill="none" stroke="#62e078" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6M10 3v4l-4 7a4 4 0 003.5 6h5A4 4 0 0018 14l-4-7V3" fill="#10321a"/><path d="M9 14h6M12 11v6" stroke="#c8ffd4"/></svg>',
  burn_cream: '<svg viewBox="0 0 24 24" fill="none" stroke="#ff9a48" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 16l9-9 4 4-9 9H5v-4z" fill="#381d0e"/><path d="M14 7l2-2 3 3-2 2M8 13l3 3" stroke="#ffd2a6"/></svg>',
  splint: '<svg viewBox="0 0 24 24" fill="none" stroke="#d8a26a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="3" width="10" height="18" rx="3" fill="#2d2014"/><path d="M7 8h10M7 16h10M12 5v14" stroke="#f2dec0"/></svg>',
  medkit: '<svg viewBox="0 0 24 24" fill="none" stroke="#ff5248" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="14" rx="2.5" fill="#361212"/><path d="M9 6V4h6v2M12 10v6M9 13h6" stroke="#ffffff" stroke-width="2.2"/></svg>',
};
export const HOSPITAL_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="#ff5a4f" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3" fill="#2d1112"/><path d="M12 8v8M8 12h8" stroke="#ffffff" stroke-width="2.4"/></svg>';

// ---------------------------------------------------------------- Hospital & Clinic
function clinicHtml(ctx) {
  const s = ctx.state, now = ctx.now();
  P.tickClinic(s, now);
  const built = P.hospitalBuilt(s);
  const hLv = P.hospitalLevel(s);
  const beds = P.clinicBuilt(s) ? P.clinicSlots(s) : (built ? 2 : 0);
  const bed = (i) => {
    const p = (s.clinic || []).filter((x) => x.start <= now)[i];
    if (!p) return `<div class="bed empty"><div class="bedimg"></div><b class="tiny dim">Bed ${i + 1}</b><span class="tiny faint">Free</span></div>`;
    const h = HEROES[p.hero] || {};
    const pct = Math.min(100, ((now - p.start) / (p.end - p.start)) * 100);
    return `<div class="bed"><div class="bedimg"><img loading="lazy" decoding="async" src="${h.thumb || h.portrait}" alt=""></div><b class="small">${esc(h.name || p.hero)}</b>
      <div class="bar"><i style="width:${pct}%"></i></div><span class="tiny dim">Patching up · ${left(p.end, now)}</span>
      <button class="btn sm gold" data-act="rushPatient" data-id="${p.hero}">Rush · ${ico('teeth')} ${P.RUSH_ICE}</button></div>`;
  };
  const queue = (s.clinic || []).filter((x) => x.start > now);
  const medCards = P.MED_SUPPLIES.map((m) => {
    const cnt = P.medSupplyCount(s, m.id);
    const cost = P.medSupplyCost(s, m.id);
    const can = (s.cash || 0) >= cost;
    return `<div class="medcard">
      <div class="medtop"><span class="medico">${MED_SVG[m.id] || MED_SVG.medkit}</span><div class="medinfo"><b>${esc(m.name)}</b><span class="tiny dim">Cures: ${esc(m.cures)}</span></div><span class="medcnt">×${cnt}</span></div>
      <div class="tiny faint meddesc">${esc(m.desc)}</div>
      <button class="btn sm ${can ? 'red' : 'off'} block" data-act="craftMed" data-id="${m.id}">Craft · ${money(cost)}</button>
    </div>`;
  }).join('');
  const discPct = Math.min(30, Math.max(0, (hLv - 1) * 5));
  const sub = built
    ? `Lv ${hLv} Back-Alley Hospital · ${beds} recovery beds${discPct ? ` · -${discPct}% med crafting cost` : ' · upgrade Hospital for cheaper supplies'}`
    : `Field Medical Bench · Build Back-Alley Hospital on the main map to unlock recovery beds & supply discounts`;
  return `<div class="facp clinicp"><div class="fachead"><img loading="lazy" decoding="async" src="assets/base/clinic.webp" alt=""><div><div class="h" style="font-size:20px">Back-Alley Hospital</div>
      <div class="tiny dim">${sub}</div></div></div>
    <div class="sect" style="margin-top:6px">Field Medical Supplies</div>
    <div class="medgrid">${medCards}</div>
    ${beds ? `<div class="sect" style="margin-top:10px">Recovery Beds (${(s.clinic || []).length}/${beds})</div>
    <div class="beds">${Array.from({ length: beds }, (_, i) => bed(i)).join('')}</div>
    ${queue.length ? `<div class="tiny" style="margin-top:6px">Waiting: ${queue.map((p) => `${esc(HEROES[p.hero]?.name || p.hero)} (${left(p.end, now)})`).join(', ')}</div>` : ''}` : ''}
    </div>`;
}
export function openClinic(ctx) { ctx.modal(clinicHtml(ctx), { cls: 'facmodal' }); }
export function openHospital(ctx) { ctx.modal(clinicHtml(ctx), { cls: 'facmodal' }); }

// ---------------------------------------------------------------- Factory
function statBits(it) {
  const out = [];
  if (it.wpn) out.push(`${it.wpn.dmg[0]}–${it.wpn.dmg[1]} dmg${it.wpn.typ !== 'melee' ? ` · r${it.wpn.range}` : ''}`);
  for (const d of STAT_DEFS) if (it[d.id]) out.push(`${it[d.id] > 0 ? '+' : ''}${it[d.id]}${d.pct ? '%' : ''} ${d.short}`);
  return out.join(' · ');
}
function factoryHtml(ctx) {
  const s = ctx.state, now = ctx.now(), f = st(ctx);
  const job = FX.factoryJob(s, now);
  const list = FX.blueprintList(s);
  const owned = list.filter((x) => x.owned);
  if (!f.pick || !ITEMS[f.pick]) f.pick = (owned[0] || list[0]).id;
  const bench = job
    ? `<div class="bench"><span class="iframe q-${job.item.q}">${itemImg(job.id)}</span><div class="grow"><b style="color:${QUALITY[job.item.q].col}">${esc(job.item.name)}</b>
        <div class="bar"><i style="width:${Math.min(100, ((now - job.start) / (job.end - job.start)) * 100)}%"></i></div>
        <span class="tiny dim">${job.done ? '<span class="green">Ready to collect</span>' : `On the bench · ${left(job.end, now)}`}</span></div>
        ${job.done ? '<button class="btn red" data-act="fxCollect">Collect</button>' : `<button class="btn gold sm" data-act="fxRush">Finish · ${ico('teeth')} ${FX.rushIce(job.left)}</button>`}</div>`
    : '<div class="bench empty tiny dim">The bench is free. Pick a blueprint and craft.</div>';
  const card = (x) => `<button class="bpc q-${x.item.q} ${x.owned ? '' : 'nobp'} ${f.pick === x.id ? 'sel' : ''}" data-act="fxPick" data-id="${x.id}" title="${esc(x.item.name)}">
      <span class="iframe q-${x.item.q}">${itemImg(x.id)}</span>${x.owned ? '' : '<i class="bplock">🔒</i>'}<span class="slab">${esc(x.item.name)}</span></button>`;
  const pk = list.find((x) => x.id === f.pick);
  const r = pk.recipe;
  const can = FX.canCraft(s, pk.id, now);
  const have = (ok, txt) => `<span class="${ok ? '' : 'red'}">${txt}</span>`;
  const cost = `<div class="fxcost">${have((s.parts || 0) >= r.parts, `${itemImg('parts', 'mini')} ${r.parts} parts <span class="dim">(${s.parts || 0})</span>`)}
      ${have(s.cash >= r.cash, `${money(r.cash)}`)} <span class="dim">· ⏱ ${dur(r.min * 60)}</span></div>`;
  const btn = pk.owned
    ? `<button class="btn ${can.ok ? 'red' : 'off'} block" data-act="fxCraft" data-id="${pk.id}">${can.ok ? 'Craft' : esc(can.reason)}</button>`
    : '<div class="tiny red">No blueprint yet. Blueprints turn up in op loot, Rookie Track rewards and crates.</div>';
  return `<div class="facp factoryp"><div class="fachead"><img loading="lazy" decoding="async" src="assets/base/factory.webp" alt=""><div><div class="h" style="font-size:22px">Factory</div>
      <div class="tiny dim">${owned.length}/${list.length} blueprints · ${itemImg('blueprint', 'mini')} find more in op loot</div></div></div>
    ${bench}
    <div class="fxbody"><div class="bpgrid">${list.map(card).join('')}</div>
      <div class="fxprev"><div class="sect" style="margin-top:0">Preview</div>${itemCard(pk.id, '', s)}${cost}${btn}</div></div></div>`;
}
export function openFactory(ctx) { ctx.modal(factoryHtml(ctx), { cls: 'facmodal' }); }
const refreshFactory = (ctx) => { const el = document.querySelector('.facmodal .sheet'); if (el) el.innerHTML = '<button class="x" data-act="closeModal">✕</button>' + factoryHtml(ctx); };
const refreshClinic = (ctx) => { const el = document.querySelector('.facmodal .sheet'); if (el) el.innerHTML = '<button class="x" data-act="closeModal">✕</button>' + clinicHtml(ctx); };

// Hideout live tick: count down timers in an open panel; redraw when something finishes.
export function live(ctx, now) {
  const el = document.querySelector('.facmodal');
  if (!el) return;
  el.querySelectorAll('[data-until]').forEach((n) => { const v = dur(Math.max(0, (+n.dataset.until - now) / 1000)); if (n.textContent !== v) n.textContent = v; });
  const due = [...el.querySelectorAll('[data-until]')].some((n) => +n.dataset.until <= now && !n.dataset.fired);
  if (due) { el.querySelectorAll('[data-until]').forEach((n) => { n.dataset.fired = 1; }); if (el.querySelector('.factoryp')) refreshFactory(ctx); else refreshClinic(ctx); }
}

export const actions = {
  openClinic, openHospital, openFactory,
  craftMed(ctx, el) { const r = P.craftMedSupply(ctx.state, el.dataset.id); if (!r.ok) return ctx.toast(r.reason); Audio.play('collect'); ctx.toast(`Crafted ${r.item.name} (×${r.count})`); ctx.save(); refreshClinic(ctx); ctx.live(); },
  rushPatient(ctx, el) { const r = P.rushPatient(ctx.state, el.dataset.id, ctx.now()); if (!r.ok) return ctx.toast(r.reason); ctx.toast(`${HEROES[el.dataset.id].name} is patched up`); ctx.save(); refreshClinic(ctx); },
  fxPick(ctx, el) { st(ctx).pick = el.dataset.id; refreshFactory(ctx); },
  fxCraft(ctx, el) {
    const r = FX.startCraft(ctx.state, el.dataset.id, ctx.now());
    if (!r.ok) return ctx.toast(r.reason);
    Audio.play('build'); ctx.toast(`On the bench: ${ITEMS[r.id].name}`); ctx.save(); refreshFactory(ctx); ctx.live();
  },
  fxCollect(ctx) {
    const r = FX.collectCraft(ctx.state, ctx.now());
    if (!r.ok) return ctx.toast(r.reason);
    Audio.play('collect'); ctx.toast(`Crafted: ${r.item.name} (${QUALITY[r.item.q].name}) — in your stash`); ctx.save(); refreshFactory(ctx);
  },
  fxRush(ctx) {
    const r = FX.rushCraft(ctx.state, ctx.now());
    if (!r.ok) return ctx.toast(r.reason);
    Audio.play('collect'); ctx.toast(`Crafted: ${r.item.name} (${QUALITY[r.item.q].name}) — in your stash`); ctx.save(); refreshFactory(ctx); ctx.live();
  },
};
