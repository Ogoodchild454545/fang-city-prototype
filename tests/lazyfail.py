# v0.24.18 if the battle code fails to download, the fight screen offers Try again instead of hanging on 'Loading the fight…'
import os
from playwright.sync_api import sync_playwright
BASE = os.environ.get('BASE', 'http://localhost:8765/')
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = br.new_page(viewport={'width':844,'height':340}); errs=[]
    pg.on('pageerror', lambda e: errs.append(str(e)))
    block={'on':True}
    pg.route('**/js/ui/tactics.js*', lambda r: r.abort() if block['on'] else r.continue_())
    pg.goto(BASE + '?reset=1&fast=1'); pg.wait_for_selector('#basecv')
    pg.evaluate("""async ()=>{const T=await import('./js/core/tactics.js');const O=await import('./js/core/ops.js');const c=window.__game,s=c.state;
      const map=O.opMap({map:'docklands'},1,1);const b=T.startBattle({map,player:['rook'],enemy:['ghound'],seed:7,label:'x',kind:'op',pvp:false,reward:{cash:1,influence:0},loadout:{recs:{rook:T.packFromState(s,'rook')},ammo:{rook:6},medkits:{}},enemyRecs:[{lv:1}]});
      s.tactics=b;c.sub.tactics=null;c.go('tactics');}""")
    pg.wait_for_timeout(2500)
    print('failed view:', pg.evaluate("document.querySelector('#screen').innerText"))
    block['on']=False
    pg.click('[data-act="tstubRetry"]'); pg.wait_for_selector('#tacv', timeout=8000); assert not errs, errs; print('LAZY RETRY OK')
    br.close()
assert True
