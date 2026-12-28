// v0.23.0 Workshop panel: break salvage down into materials, then make things from them.
// The intro's first craft uses the same panel (intro mode: three starter recipes, two crafts, a done button).
import { ITEMS, QUALITY, SLOTS } from '../core/items.js';
import { MED_SVG } from './facilities.js';
import * as WS from '../core/workshop.js';
import { esc, ico, resName } from './fmt.js';
import { itemImg } from './character.js';
import * as Audio from './audio.js';

const SHORT = { metal: 'metal', cloth: 'cloth', parts: 'parts', chem: 'chem', circuit: 'circuit' };
const needHtml = (s, need) => Object.entries(need).map(([k, v]) => `<span class="wsneed ${WS.have(s, k) >= v ? '' : 'short'}">${ico(k)}${v} ${SHORT[k]}</span>`).join('');
const gotText = (got) => Object.entries(got).map(([k, v]) => `+${v} ${resName(k).toLowerCase()}`).join(', ');

function recipeRow(s, r, btn) {
  const it = ITEMS[r.res ? '' : (ITEMS['ws_' + r.id] ? 'ws_' + r.id : r.id)];
  const art = r.res ? `<img class="iimg" src="assets/icons/${r.res === 'medkits' ? 'medkit' : r.res}.webp" alt="">` : itemImg(r.id);
  const q = it ? QUALITY[it.q] : null;
  const tag = WS.needsMission(r) ? ' <span class="tiny gold">mission parts</span>' : '';
  return `<div class="benchrow"><span class="iframe ${q ? `q-${it.q}` : ''}">${art}</span>
    <div class="grow"><b ${q ? `style="color:${q.col}"` : ''}>${esc(WS.recipeName(r))}</b>${tag}<div class="wsneeds">${needHtml(s, r.need)}</div></div>${btn}</div>`;
}

export function workshopHtml(ctx, intro = null) {
  const s = ctx.state;
  const mats = WS.MAT_IDS.map((k) => `<span class="wsmat" title="${esc(WS.MATS[k].name)}">${ico(k)}<b>${WS.have(s, k)}</b> <span class="dim">${SHORT[k]}</span></span>`).join('');
  const salv = WS.salvageIn(s);
  const salvRows = salv.length ? salv.map(({ id, n, gives }) => `<div class="benchrow"><span class="iframe q-${ITEMS[id].q}">${itemImg(id)}</span>
      <div class="grow"><b>${esc(ITEMS[id].name)}</b> <span class="dim">×${n}</span><div class="wsneeds">${Object.entries(gives).map(([k, v]) => `<span class="wsneed">${ico(k)}+${v} ${SHORT[k]}</span>`).join('')}</div></div>
      <button class="btn sm" data-act="wsBreak" data-id="${id}">Break down</button></div>`).join('')
    : '<div class="tiny dim">No salvage. Fallen rivals drop it in fights.</div>';
  const gear = intro ? [] : WS.gearSalvageIn(s);
  const gearRows = gear.length ? gear.map(({ id, n, gives }) => {
    const it = ITEMS[id], q = QUALITY[it.q];
    const slot = SLOTS.find((sl) => sl.kind === it.slot);
    return `<div class="benchrow wsgear"><span class="iframe q-${it.q}">${itemImg(id)}</span>
      <div class="grow"><b>${esc(it.name)}</b> <span>×${n}</span><div class="wsgearmeta">${esc(q ? q.name : '')} · ${esc(slot ? slot.name : 'Gear')} · per item</div>
      <div class="wsneeds">${Object.entries(gives).map(([k, v]) => `<span class="wsneed">${MED_SVG[k]}+${v} ${esc(WS.MATS[k].name)}</span>`).join('')}</div></div>
      <button class="btn sm" data-act="wsBreakGear" data-id="${esc(id)}">Break down</button></div>`;
  }).join('') : '<div class="tiny dim">No spare gear. Unequipped weapons, armour and gadgets from missions appear here.</div>';
  const list = intro ? intro.recipes.map((id) => WS.RECIPE_BY_ID[id]) : WS.RECIPES;
  const rows = list.map((r) => {
    if (intro) {
      const made = intro.made.includes(r.id);
      const can = WS.canMake(s, r.id, { bench: 1 }).ok && intro.made.length < 2;
      return recipeRow(s, r, made ? '<span class="tiny gold">Made ✔</span>' : `<button class="btn sm red" data-act="introCraft" data-id="${r.id}" ${can ? '' : 'disabled'}>Make</button>`);
    }
    const can = WS.canMake(s, r.id).ok;
    return recipeRow(s, r, `<button class="btn sm ${can ? 'red' : ''}" data-act="wsMake" data-id="${r.id}" ${can ? '' : 'disabled'}>Make</button>`);
  }).join('');
  const foot = intro ? `<div class="row" style="margin-top:8px;align-items:center"><div class="tiny faint grow">Salvage drops in fights. Build a Scrap Yard, Stitch Shop or Chem Shed for more.</div>
      <button class="btn ${intro.made.length ? 'red' : ''}" data-act="introBenchDone" ${intro.made.length ? '' : 'disabled'}>${intro.made.length ? 'That’ll do' : 'Make one first'}</button></div>` : '';
  return `<div class="facp introbenchp wsp"><div class="fachead"><img loading="lazy" decoding="async" src="assets/base/workshop.webp" alt=""><div><div class="h" style="font-size:22px">Workshop</div>
      <div class="wsmats">${mats}</div></div></div>
    <div class="row" style="align-items:center;margin-top:6px"><div class="sect grow" style="margin:0">1 · Break down salvage</div>${salv.length > 1 ? '<button class="btn sm" data-act="wsBreakAll">Break all</button>' : ''}</div>
    <div class="benchlist">${salvRows}</div>
    ${intro ? '' : `<div class="sect">Break Down spare gear</div><div class="tiny dim">Only unequipped copies are listed. Each tap breaks down one item.</div><div class="benchlist wsgearlist">${gearRows}</div>`}
    <div class="sect">2 · Make${intro ? ' <span class="tiny dim">(up to 2)</span>' : ''}</div>
    <div class="benchlist">${rows}</div>${foot}</div>`;
}

let introOpts = null;
export function openWorkshop(ctx, intro = null) {
  introOpts = intro;
  ctx.modal(workshopHtml(ctx, intro && intro()), { cls: `facmodal wsmodal${intro ? ' introbench' : ''}` });
}
export function refreshWorkshop(ctx) {
  const el = document.querySelector('.wsmodal .sheet');
  if (!el) return;
  // v0.24.7 keep the scroll position: on a short phone screen every Make / Break down used to jump back to the top
  const y = el.scrollTop;
  el.innerHTML = '<button class="x" data-act="closeModal">✕</button>' + workshopHtml(ctx, introOpts && introOpts());
  el.scrollTop = y;
}

export const actions = {
  openWorkshop: (ctx) => openWorkshop(ctx),
  wsBreak(ctx, el) {
    const r = WS.breakDown(ctx.state, el.dataset.id, 1);
    if (!r.ok) return ctx.toast(r.reason);
    Audio.play('collect'); ctx.toast(`Broke down ${ITEMS[r.id].name}: ${gotText(r.got)}`); ctx.save(); refreshWorkshop(ctx);
  },
  wsBreakGear(ctx, el) {
    const r = WS.breakDownGear(ctx.state, el.dataset.id, 1);
    if (!r.ok) return ctx.toast(r.reason);
    Audio.play('collect'); ctx.toast('Broke down ' + ITEMS[r.id].name + ': ' + gotText(r.got)); ctx.save(); refreshWorkshop(ctx);
  },
  wsBreakAll(ctx) {
    const r = WS.breakAll(ctx.state);
    if (!r.ok) return ctx.toast(r.reason);
    Audio.play('collect'); ctx.toast(`Broke down ${r.n} salvage: ${gotText(r.got)}`); ctx.save(); refreshWorkshop(ctx);
  },
  wsMake(ctx, el) {
    const r = WS.make(ctx.state, el.dataset.id);
    if (!r.ok) return ctx.toast(r.reason);
    Audio.play('build'); ctx.toast(`Made: ${r.name}`); ctx.save(); refreshWorkshop(ctx);
  },
};
