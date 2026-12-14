// v0.24.12 Settings > Unit style (Figurines / Classic). Split out of actors.js so Settings can read and
// change it without loading the battle renderer at startup.
const STYLE_KEY = 'fangcity.unitStyle';
function initialStyle() {
  try {
    const q = new URLSearchParams(location.search).get('style');
    if (q === 'classic' || q === 'fig') { localStorage.setItem(STYLE_KEY, q); return q; }
    const v = localStorage.getItem(STYLE_KEY);
    return v === 'classic' ? 'classic' : 'fig';
  } catch (e) { return 'fig'; }
}
let STYLE = typeof window !== 'undefined' ? initialStyle() : 'classic';
export function unitStyle() { return STYLE; }
export function isFig() { return STYLE === 'fig'; }
export function setUnitStyle(v) {
  STYLE = v === 'classic' ? 'classic' : 'fig';
  try { localStorage.setItem(STYLE_KEY, STYLE); } catch (e) { /* private mode */ }
  return STYLE;
}
// test hook: the style calls are available before the battle renderer loads (actors.js replaces this with the full set)
if (typeof window !== 'undefined' && !window.__actors) window.__actors = { unitStyle, setUnitStyle };
