// Reusable storage / inventory panel. DOM is created on first open and does no
// per-frame work; when closed there are no timers, animations or key listeners.
const ITEMS = {
  cloth: {
    name: 'Cloth', kind: 'raw',
    icon: '<path d="M7 11l12-5 18 6-12 6z" fill="#c8b995"/><path d="M7 11v6l12 6 18-11v-0l-6 0-12 6z" fill="#a99a76"/><path d="M7 23l12 6 18-7v6l-18 7-12-6z" fill="#8f8060"/><path d="M25 17v6" />'
  },
  scrap: {
    name: 'Scrap', kind: 'raw',
    icon: '<path d="M8 27l7-17 13 4-3 17z" fill="#777e80"/><circle cx="29" cy="25" r="9" fill="#94715a"/><circle cx="29" cy="25" r="3.5" fill="#f5ecd6"/><path d="M12 12l5-5 5 5-3 3" fill="#a3a4a0"/>'
  },
  bandage: {
    name: 'Bandage', kind: 'crafted',
    icon: '<path d="M17 10h16c5 0 8 5 8 12s-3 12-8 12H17z" fill="#ddcfad"/><ellipse cx="17" cy="22" rx="10" ry="12" fill="#eee3c7"/><ellipse cx="17" cy="22" rx="4" ry="5" fill="#9b8966"/><path d="M25 34h15l-3 5H22z" fill="#cbbd9c"/>'
  },
  firstAid: {
    name: 'First Aid Kit', kind: 'crafted',
    icon: '<path d="M17 12V7h14v5" fill="none"/><rect x="6" y="12" width="36" height="25" rx="4" fill="#b96f60"/><path d="M21 17h6v5h5v6h-5v5h-6v-5h-5v-6h5z" fill="#fff6e4" stroke="none"/>'
  },
  ammo: {
    name: 'Ammo', kind: 'crafted',
    icon: '<g fill="#b69c5e"><path d="M10 16c0-5 2-8 4-10 2 2 4 5 4 10v21H10z"/><path d="M22 16c0-5 2-8 4-10 2 2 4 5 4 10v21h-8z"/><path d="M34 16c0-5 2-8 4-10 2 2 4 5 4 10v21h-8z"/></g><path d="M10 17h8m4 0h8m4 0h8" fill="none"/>'
  },
};

export const INVENTORY_ITEMS = ITEMS;

export function formatCapacity(cap) {
  return formatNumber(cap.cash) + ' Cash · ' + formatNumber(cap.items) + ' items';
}

export function formatNumber(n) {
  return Math.round(Number(n) || 0).toLocaleString('en-GB');
}

function sampleInventory() {
  return {
    version: 1,
    cash: 850,
    slots: [
      { id: 'cloth', count: 8 },
      { id: 'scrap', count: 12 },
      { id: 'bandage', count: 5 },
      { id: 'firstAid', count: 2 },
      { id: 'ammo', count: 24 },
    ],
  };
}

// Only Cash, raw materials and crafted items can enter storage.
// Rep and Ice are deliberately not part of this inventory.
export function sanitizeInventory(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.slots)) return sampleInventory();
  return {
    version: 1,
    cash: Math.max(0, Math.floor(Number(data.cash) || 0)),
    slots: data.slots
      .filter((s) => s && Object.prototype.hasOwnProperty.call(ITEMS, s.id) && Number(s.count) > 0)
      .map((s) => ({ id: s.id, count: Math.floor(Number(s.count)) })),
  };
}

const CSS = [
  '#inventoryOverlay{position:fixed;inset:0;z-index:100;display:flex;align-items:center;justify-content:center;',
  'padding:max(8px,var(--sat,0px)) max(10px,env(safe-area-inset-right)) max(8px,var(--sab,0px)) max(10px,env(safe-area-inset-left));',
  'box-sizing:border-box;background:rgba(245,236,214,.78);touch-action:manipulation;color:#30291f;',
  'font-family:Verdana,Tahoma,Arial,sans-serif;user-select:none;-webkit-user-select:none;}',
  '#inventoryOverlay[hidden]{display:none!important;}',
  '#inventoryPanel{box-sizing:border-box;width:min(100%,900px);height:min(100%,680px);display:flex;flex-direction:column;',
  'background:#f5ecd6;color:#30291f;border:2px solid #8c7958;border-radius:16px;box-shadow:0 8px 28px rgba(60,45,25,.25);',
  'padding:12px 14px;gap:9px;overflow:hidden;}',
  '#inventoryPanel *{box-sizing:border-box;}',
  '#inventoryPanel .inv-head{display:flex;align-items:center;justify-content:space-between;gap:10px;}',
  '#inventoryPanel h2{margin:0;font-size:23px;line-height:1.2;font-weight:700;letter-spacing:.01em;text-align:left;}',
  '#inventoryPanel button{appearance:none;-webkit-appearance:none;font-family:inherit;color:#30291f;background:#fff8e9;',
  'border:1.5px solid #8c7958;border-radius:11px;min-height:46px;min-width:46px;padding:6px 16px;font-size:17px;font-weight:700;',
  'cursor:pointer;touch-action:manipulation;letter-spacing:.01em;}',
  '#inventoryPanel button:focus-visible{outline:3px solid #315e70;outline-offset:2px;}',
  '#inventoryPanel .inv-cash,#inventoryPanel .inv-items-head{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:18px;font-weight:700;}',
  '#inventoryPanel .inv-cash{background:#e9dbbc;border:1px solid #cbb995;border-radius:10px;padding:7px 12px;}',
  '#inventoryPanel .inv-items-head{padding:0 2px;font-size:17px;}',
  '#inventoryPanel .inv-grid{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;',
  '-webkit-overflow-scrolling:touch;display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));',
  'grid-auto-rows:104px;gap:8px;padding:2px 4px 4px 2px;align-content:start;}',
  '#inventoryPanel .inv-slot{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;',
  'gap:3px;border:1.5px solid #9f8b68;border-radius:10px;background:#fff8e9;padding:6px 4px;color:#30291f;text-align:center;}',
  '#inventoryPanel .inv-slot svg{width:43px;height:39px;flex:none;stroke:#403326;stroke-width:1.6;stroke-linejoin:round;stroke-linecap:round;}',
  '#inventoryPanel .inv-label{font-size:15px;line-height:1.12;font-weight:700;}',
  '#inventoryPanel .inv-count{position:absolute;right:5px;top:4px;min-width:25px;padding:1px 5px;border-radius:7px;',
  'background:#e5d5b3;color:#30291f;font-size:14px;line-height:1.25;font-weight:700;}',
  '#inventoryPanel .inv-slot.empty{background:transparent;border:1.5px dashed rgba(110,91,62,.28);}',
  '#inventoryPanel .inv-foot{display:flex;align-items:stretch;gap:10px;border-top:1px solid #cbb995;padding-top:9px;}',
  '#inventoryPanel .inv-upgrade{flex:1;display:flex;flex-direction:column;justify-content:center;text-align:left;',
  'background:#e9dbbc!important;border-color:#b6a380!important;cursor:default;font-size:15px;line-height:1.25;padding:5px 12px;min-height:49px;}',
  '#inventoryPanel .inv-upgrade span{font-size:14px;font-weight:400;color:#30291f;}',
  '#inventoryPanel .inv-move{min-width:120px;}',
  '@media (max-height:500px){',
  '#inventoryPanel{padding:7px 10px;gap:5px;border-radius:12px;}',
  '#inventoryPanel h2{font-size:21px;}',
  '#inventoryPanel button{min-height:44px;min-width:44px;}',
  '#inventoryPanel .inv-cash{padding:4px 10px;font-size:17px;}',
  '#inventoryPanel .inv-items-head{font-size:16px;}',
  '#inventoryPanel .inv-grid{grid-template-columns:repeat(auto-fill,minmax(108px,1fr));grid-auto-rows:88px;gap:6px;}',
  '#inventoryPanel .inv-slot{padding:3px;gap:1px;}',
  '#inventoryPanel .inv-slot svg{width:39px;height:35px;}',
  '#inventoryPanel .inv-label{font-size:14px;}',
  '#inventoryPanel .inv-foot{padding-top:5px;}',
  '#inventoryPanel .inv-upgrade{min-height:44px;flex-direction:row;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;}',
  '}',
  '#campCard.storage-card{flex-wrap:wrap;width:max-content;max-width:min(340px,calc(100vw - 16px));',
  'font-family:Verdana,Tahoma,Arial,sans-serif;font-size:15px;padding:9px 10px;background:#f5ecd6;}',
  '#campCard .camp-capacity{flex:1 0 100%;font-size:15px;line-height:1.3;font-weight:600;color:#30291f;}',
  '#campCard .camp-capacity[hidden]{display:none;}',
  '#campCard.storage-card #campUpgrade{order:3;flex:1 0 100%;font-size:14px;line-height:1.3;min-height:44px;opacity:1;color:#30291f;text-align:left;}',
  '#campCard.storage-card #campMove{order:4;flex:1 0 100%;font-size:15px;min-height:44px;}',
].join('');

export function createInventoryPanel({ onMove, onClose } = {}) {
  let overlay = null;
  let isOpen = false;
  let els = null;
  let previousFocus = null;

  function keydown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      close(true);
    } else if (e.key === 'Tab' && overlay) {
      const buttons = Array.from(overlay.querySelectorAll('button:not(:disabled)'));
      if (!buttons.length) return;
      const first = buttons[0], last = buttons[buttons.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      else if (!overlay.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    }
  }

  function build() {
    ensureInventoryStyles();
    overlay = document.createElement('div');
    overlay.id = 'inventoryOverlay';
    overlay.hidden = true;
    overlay.innerHTML =
      '<section id="inventoryPanel" role="dialog" aria-modal="true" aria-labelledby="inventoryTitle">' +
      '<div class="inv-head"><h2 id="inventoryTitle"></h2><button type="button" class="inv-close">Close</button></div>' +
      '<div class="inv-cash"><span>Cash</span><span class="inv-cash-value"></span></div>' +
      '<div class="inv-items-head"><span>Items</span><span class="inv-used"></span></div>' +
      '<div class="inv-grid" aria-label="Item slots"></div>' +
      '<div class="inv-foot"><button type="button" class="inv-upgrade" disabled></button>' +
      '<button type="button" class="inv-move">Move</button></div>' +
      '</section>';
    document.body.appendChild(overlay);
    for (const type of ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchmove', 'touchend', 'click', 'wheel', 'dblclick']) {
      overlay.addEventListener(type, (e) => e.stopPropagation(), { passive: type.startsWith('touch') || type === 'wheel' });
    }
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(true); });
    els = {
      title: overlay.querySelector('#inventoryTitle'),
      close: overlay.querySelector('.inv-close'),
      cash: overlay.querySelector('.inv-cash-value'),
      used: overlay.querySelector('.inv-used'),
      grid: overlay.querySelector('.inv-grid'),
      upgrade: overlay.querySelector('.inv-upgrade'),
      move: overlay.querySelector('.inv-move'),
    };
    els.close.addEventListener('click', () => close(true));
    els.move.addEventListener('click', () => {
      close(false);
      if (onMove) onMove();
    });
  }

  function open({ title, capacity, nextCapacity, nextName, inventory }) {
    if (!overlay) build();
    els.title.textContent = title;
    els.cash.textContent = formatNumber(inventory.cash) + ' / ' + formatNumber(capacity.cash);
    const slots = inventory.slots.filter((s) => s && ITEMS[s.id]);
    els.used.textContent = formatNumber(slots.length) + ' / ' + formatNumber(capacity.items) + ' slots';
    const frag = document.createDocumentFragment();
    const total = Math.max(capacity.items, slots.length);
    for (let i = 0; i < total; i++) {
      const slot = document.createElement('div');
      slot.className = 'inv-slot';
      const s = slots[i];
      if (s) {
        const item = ITEMS[s.id];
        slot.innerHTML = '<svg viewBox="0 0 48 44" aria-hidden="true">' + item.icon + '</svg>';
        const label = document.createElement('span');
        label.className = 'inv-label';
        label.textContent = item.name;
        const count = document.createElement('span');
        count.className = 'inv-count';
        count.textContent = '×' + formatNumber(s.count);
        slot.append(label, count);
        slot.setAttribute('aria-label', item.name + ', ' + s.count);
      } else {
        slot.classList.add('empty');
        slot.setAttribute('aria-label', 'Empty slot');
      }
      frag.appendChild(slot);
    }
    els.grid.replaceChildren(frag);
    els.grid.scrollTop = 0;
    els.upgrade.replaceChildren();
    const upTitle = document.createElement('strong');
    upTitle.textContent = nextCapacity ? 'Upgrade · Coming soon' : 'Upgrade';
    els.upgrade.appendChild(upTitle);
    const upDetail = document.createElement('span');
    upDetail.textContent = nextCapacity
      ? (nextName ? nextName + ': ' : '') + formatCapacity(nextCapacity)
      : 'Maximum level';
    els.upgrade.appendChild(upDetail);
    previousFocus = document.activeElement;
    overlay.hidden = false;
    isOpen = true;
    document.addEventListener('keydown', keydown);
    els.close.focus({ preventScroll: true });
  }

  function close(notify = true) {
    if (!isOpen) return;
    isOpen = false;
    overlay.hidden = true;
    document.removeEventListener('keydown', keydown);
    els.grid.replaceChildren();
    if (previousFocus && previousFocus.isConnected && previousFocus.focus) {
      previousFocus.focus({ preventScroll: true });
    }
    previousFocus = null;
    if (notify && onClose) onClose();
  }

  return { open, close, isOpen: () => isOpen };
}

// Install shared styles for the inventory panel and the storage selection card.
export function ensureInventoryStyles() {
  if (document.getElementById('inventory-style')) return;
  const style = document.createElement('style');
  style.id = 'inventory-style';
  style.textContent = CSS;
  document.head.appendChild(style);
}

// Salvage Bench panel: cream, dark text, large labels. Reuses the inventory
// overlay styles. Sample breakdowns only; breaking items down is coming soon.
const SALVAGE_SAMPLES = [
  { name: 'Broken Radio', gives: '2 Scrap + 1 Wire' },
  { name: 'First Aid Kit', gives: '2 Cloth + 1 Scrap' },
];

const SALVAGE_CSS = [
  '#salvageOverlay{position:fixed;inset:0;z-index:100;display:flex;align-items:center;justify-content:center;',
  'padding:max(8px,var(--sat,0px)) max(10px,env(safe-area-inset-right)) max(8px,var(--sab,0px)) max(10px,env(safe-area-inset-left));',
  'box-sizing:border-box;background:rgba(245,236,214,.78);touch-action:manipulation;color:#30291f;',
  'font-family:Verdana,Tahoma,Arial,sans-serif;user-select:none;-webkit-user-select:none;}',
  '#salvageOverlay[hidden]{display:none!important;}',
  '#salvagePanel{box-sizing:border-box;width:min(100%,640px);max-height:100%;display:flex;flex-direction:column;',
  'background:#f5ecd6;color:#30291f;border:2px solid #8c7958;border-radius:16px;box-shadow:0 8px 28px rgba(60,45,25,.25);',
  'padding:14px 16px;gap:12px;overflow-y:auto;}',
  '#salvagePanel *{box-sizing:border-box;}',
  '#salvagePanel .sv-head{display:flex;align-items:center;justify-content:space-between;gap:10px;}',
  '#salvagePanel h2{margin:0;font-size:25px;line-height:1.2;font-weight:700;text-align:left;}',
  '#salvagePanel h3{margin:0 0 8px;font-size:20px;line-height:1.25;font-weight:700;}',
  '#salvagePanel button{appearance:none;-webkit-appearance:none;font-family:inherit;color:#30291f;background:#fff8e9;',
  'border:1.5px solid #8c7958;border-radius:11px;min-height:48px;min-width:48px;padding:6px 18px;font-size:18px;font-weight:700;',
  'cursor:pointer;touch-action:manipulation;}',
  '#salvagePanel button:focus-visible{outline:3px solid #315e70;outline-offset:2px;}',
  '#salvagePanel button:disabled{opacity:1;cursor:default;background:#e9dbbc;border-color:#b6a380;}',
  '#salvagePanel .sv-list{display:flex;flex-direction:column;gap:8px;}',
  '#salvagePanel .sv-row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;',
  'background:#fff8e9;border:1.5px solid #9f8b68;border-radius:10px;padding:10px 12px;font-size:19px;line-height:1.3;font-weight:700;}',
  '#salvagePanel .sv-gives{font-weight:400;}',
  '#salvagePanel .sv-soon{font-size:15px;font-weight:700;background:#e5d5b3;border-radius:7px;padding:3px 8px;}',
  '#salvagePanel .sv-foot{display:flex;align-items:stretch;gap:10px;border-top:1px solid #cbb995;padding-top:10px;}',
  '#salvagePanel .sv-upgrade{flex:1;text-align:left;font-size:18px;line-height:1.25;}',
  '#salvagePanel .sv-move{min-width:120px;}',
  '@media (max-height:500px){',
  '#salvagePanel{padding:8px 12px;gap:7px;border-radius:12px;}',
  '#salvagePanel h2{font-size:22px;}',
  '#salvagePanel h3{font-size:18px;margin-bottom:5px;}',
  '#salvagePanel .sv-row{padding:6px 10px;font-size:17px;}',
  '#salvagePanel button{min-height:44px;font-size:17px;}',
  '}',
].join('');

export function createSalvagePanel({ onMove, onClose } = {}) {
  let overlay = null;
  let isOpen = false;
  let previousFocus = null;

  function keydown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      close(true);
    }
  }

  function build() {
    if (!document.getElementById('salvage-style')) {
      const style = document.createElement('style');
      style.id = 'salvage-style';
      style.textContent = SALVAGE_CSS;
      document.head.appendChild(style);
    }
    overlay = document.createElement('div');
    overlay.id = 'salvageOverlay';
    overlay.hidden = true;
    const rows = SALVAGE_SAMPLES.map((s) =>
      '<div class="sv-row"><span>' + s.name + ' <span class="sv-gives">&rarr; ' + s.gives + '</span></span>' +
      '<span class="sv-soon">Coming soon</span></div>').join('');
    overlay.innerHTML =
      '<section id="salvagePanel" role="dialog" aria-modal="true" aria-labelledby="salvageTitle">' +
      '<div class="sv-head"><h2 id="salvageTitle">Salvage Bench (Level 1)</h2>' +
      '<button type="button" class="sv-close">Close</button></div>' +
      '<div><h3>Break down items</h3><div class="sv-list">' + rows + '</div></div>' +
      '<div class="sv-foot"><button type="button" class="sv-upgrade" disabled>Upgrade &middot; Coming soon &mdash; Workshop</button>' +
      '<button type="button" class="sv-move">Move</button></div>' +
      '</section>';
    document.body.appendChild(overlay);
    for (const type of ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchmove', 'touchend', 'click', 'wheel', 'dblclick']) {
      overlay.addEventListener(type, (e) => e.stopPropagation(), { passive: type.startsWith('touch') || type === 'wheel' });
    }
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(true); });
    overlay.querySelector('.sv-close').addEventListener('click', () => close(true));
    overlay.querySelector('.sv-move').addEventListener('click', () => {
      close(false);
      if (onMove) onMove();
    });
  }

  function open() {
    if (!overlay) build();
    previousFocus = document.activeElement;
    overlay.hidden = false;
    isOpen = true;
    document.addEventListener('keydown', keydown);
    overlay.querySelector('.sv-close').focus({ preventScroll: true });
  }

  function close(notify = true) {
    if (!isOpen) return;
    isOpen = false;
    overlay.hidden = true;
    document.removeEventListener('keydown', keydown);
    if (previousFocus && previousFocus.isConnected && previousFocus.focus) {
      previousFocus.focus({ preventScroll: true });
    }
    previousFocus = null;
    if (notify && onClose) onClose();
  }

  return { open, close, isOpen: () => isOpen };
}
