// v0.23.2 loot box on the victory screen: tap it, it shakes, bursts in the rarity colour and shows the reward.
import { ITEMS, QUALITY } from '../core/items.js';
import { esc, ico, money, resName } from './fmt.js';
import { itemImg } from './character.js';
import * as Audio from './audio.js';

let last = null;
export function boxTile(res) {
  if (!res.box) return '';
  last = res.box;
  return `<div class="rt lbox" data-act="openLootBox" role="button"><img class="lbimg" src="assets/icons/lootbox.webp" alt="Loot box" draggable="false"><b>Loot box</b><span>Tap to open</span></div>`;
}
function rewardHtml(b) {
  const q = QUALITY[b.q];
  let art = '', name = '';
  if (b.item) { art = `<span class="iframe q-${ITEMS[b.item].q}">${itemImg(b.item)}</span>`; name = esc(ITEMS[b.item].name); }
  else if (b.mat) { art = ico(b.mat, 'lbico'); name = `${b.n} ${esc(resName(b.mat).toLowerCase())}${b.circuit ? ` + ${b.circuit} Helix circuit${b.circuit > 1 ? 's' : ''}` : ''}`; }
  else if (b.cash) { art = ico('cash', 'lbico'); name = `${money(b.cash)} Cash`; }
  else if (b.ice) { art = ico('teeth', 'lbico'); name = `${b.ice} Ice`; }
  return `${art}<b style="color:${q.col}">${name}</b><span class="lbq" style="color:${q.col}">${esc(q.name)}</span>`;
}
export const actions = {
  openLootBox(ctx, el) {
    if (!last || el.classList.contains('opening') || el.classList.contains('open')) return;
    const b = last, col = QUALITY[b.q].col;
    el.style.setProperty('--lbc', col);
    el.classList.add('opening');
    Audio.play('build');
    setTimeout(() => {
      el.classList.remove('opening'); el.classList.add('open', `lq-${b.q}`);
      el.innerHTML = rewardHtml(b);
      Audio.play('collect');
    }, ctx.fast ? 50 : 750);
  },
};
