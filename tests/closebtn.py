# v0.24.8 the sticky close button (✕) must not sit on top of any other button in a scrolled sheet. VH=390|340
import os
from playwright.sync_api import sync_playwright
CHK = """()=>{const ov=[...document.querySelectorAll('.overlay')].pop(); if(!ov) return 'nomodal'; const sh=ov.querySelector('.sheet'); const x=sh&&sh.querySelector('.x'); if(!x) return 'nox';
 const out=[]; for (const y of [0, 0.5, 1]) { sh.scrollTop=(sh.scrollHeight-sh.clientHeight)*y; const xr=x.getBoundingClientRect();
 for (const el of sh.querySelectorAll('button,[data-act]')) { if(el===x||x.contains(el)) continue; const r=el.getBoundingClientRect(); if(r.width<2) continue;
  const ix=Math.min(r.right,xr.right)-Math.max(r.left,xr.left), iy=Math.min(r.bottom,xr.bottom)-Math.max(r.top,xr.top);
  if(ix>4&&iy>4 && !el.contains(x)) out.push([y, el.dataset.act||el.className, (el.innerText||'').trim().slice(0,20)]); } }
 return {scrollable: sh.scrollHeight>sh.clientHeight+4, hits: out.slice(0,6)}; }"""
SCREENS = {
 'factory': "(async()=>{const F=await import('./js/ui/facilities.js'); F.openFactory(window.__game);})()",
 'clinic': "(async()=>{const F=await import('./js/ui/facilities.js'); F.openClinic(window.__game);})()",
 'build': "document.querySelector('[data-act=\"openBuild\"]')?.click()",
 'settings': "document.querySelector('[data-act=\"openSettings\"]')?.click()",
 'recruit': "(async()=>{document.querySelector('[data-act=\"nav\"][data-tab=\"crew\"]')?.click(); await new Promise(r=>setTimeout(r,300)); const H=await import('./js/ui/heroes.js'); H.actions.recruitList(window.__game);})()",
 'opsinfo': "(async()=>{const H=await import('./js/ui/heroes.js'); H.actions.opsInfo(window.__game);})()",
 'workshop': "(async()=>{const W=await import('./js/ui/workshop.js'); W.openWorkshop(window.__game);})()",
}
bad=[]
for VH in (int(os.environ.get('VH','340')),):
  with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = br.new_page(viewport={'width': 844, 'height': VH}, device_scale_factor=2, is_mobile=True, has_touch=True)
    errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8765/?reset=1&fast=1&level=16'); pg.wait_for_selector('#basecv'); pg.wait_for_timeout(900)
    def close():
      for _ in range(5):
        if pg.query_selector('.overlay [data-act="closeModal"]'): pg.click('.overlay [data-act="closeModal"] >> nth=-1', force=True); pg.wait_for_timeout(200)
    close()
    for k,js in SCREENS.items():
      pg.evaluate(js); pg.wait_for_timeout(600); r=pg.evaluate(CHK); print(k, r); bad += [k] if isinstance(r, dict) and r['hits'] else []; close()
    print('errs',errs); br.close()
assert not errs, errs
assert not bad, bad
print('CLOSE BUTTON OK')
