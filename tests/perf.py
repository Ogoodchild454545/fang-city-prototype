# Performance probe: cold load (bytes, requests, time to the hideout), JS heap, and battle frame rate per map
# under 4x CPU throttling (a rough stand-in for an iPhone). Prints one JSON line per measurement.
import os, json, time
from playwright.sync_api import sync_playwright
VH = int(os.environ.get('VH', '390')); URL = os.environ.get('BASE', 'http://localhost:8765/')
MAPS = os.environ.get('MAPS', 'docklands,gator_farm,foundry,rail_sidings,neon_strip').split(',')
THR = float(os.environ.get('THROTTLE', '4'))
out = {}
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--enable-precise-memory-info'])
    ctx = br.new_context(viewport={'width': 844, 'height': VH}, device_scale_factor=3, is_mobile=True, has_touch=True)
    pg = ctx.new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    cdp = ctx.new_cdp_session(pg); cdp.send('Network.enable'); cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
    cdp.send('Emulation.setCPUThrottlingRate', {'rate': THR})
    got = {'n': 0, 'b': 0}
    def fin(e):
        got['n'] += 1; got['b'] += e.get('encodedDataLength', 0)
    cdp.on('Network.loadingFinished', fin)
    t0 = time.time(); pg.goto(URL + '?reset=1&fast=1'); pg.wait_for_selector('#basecv'); t1 = time.time(); pg.wait_for_timeout(2500)
    out['load'] = {'ms': round((t1 - t0) * 1000), 'requests': got['n'], 'kB': round(got['b'] / 1024)}
    def fps(sec=4):
        return pg.evaluate("""(sec)=>new Promise(r=>{let n=0,t0=performance.now(),worst=0,last=t0;function f(t){n++;worst=Math.max(worst,t-last);last=t;if(t-t0<sec*1000)requestAnimationFrame(f);else r({fps:Math.round(n*1000/(t-t0)),worstMs:Math.round(worst)})}requestAnimationFrame(f)})""", sec)
    def heap(): return pg.evaluate("performance.memory?Math.round(performance.memory.usedJSHeapSize/1048576):null")
    pg.wait_for_timeout(1500)
    out['base'] = {**fps(), 'heapMB': heap()}
    for m in MAPS:
        got['n'] = 0; got['b'] = 0
        pg.evaluate("""async (m)=>{const T=await import('./js/core/tactics.js');const O=await import('./js/core/ops.js');const c=window.__game,s=c.state;
          const map=O.opMap({map:m},2,3);const b=T.startBattle({map,player:['rook'],enemy:['ghound','grat','gboar'],seed:7,label:'perf',kind:'op',pvp:false,reward:{cash:1,influence:0},loadout:{recs:{rook:T.packFromState(s,'rook')},ammo:{rook:6},medkits:{}},enemyRecs:[{lv:1},{lv:1},{lv:1}]});
          s.tactics=b;c.sub.tactics=null;c.sub.afterBattle='base';c.go('tactics');}""", m)
        pg.wait_for_timeout(2500)
        n0 = pg.evaluate("window.__tfx && window.__tfx.perf() ? window.__tfx.perf().n : 0")
        f = fps(); pf = pg.evaluate("window.__tfx && window.__tfx.perf()") or {}
        draws = (pf.get('n', 0) - n0) / 4
        out[m] = {**f, 'draws/s': round(draws), 'drawMs': round(pf.get('avg', 0), 1), 'p95Ms': round(pf.get('p95', 0), 1), 'busy%': round(draws * pf.get('avg', 0) / 10), 'heapMB': heap(), 'kB': round(got['b'] / 1024)}
        pg.evaluate("(()=>{const c=window.__game;c.state.tactics=null;c.go('base')})()"); pg.wait_for_timeout(800)
    out['errors'] = errs
    br.close()
print(json.dumps(out))
