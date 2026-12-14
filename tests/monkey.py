# v0.24.21 random-tap monkey: taps visible [data-act] buttons on a post-prologue save, never the destructive ones,
# and fails on a page error or a screen with nothing tappable (soft-lock). N=taps, SEED=int, VH=340|390
import os, random, json, sys
from playwright.sync_api import sync_playwright
VH = int(os.environ.get('VH', '340')); N = int(os.environ.get('N', '400')); SEED = int(os.environ.get('SEED', '1'))
ST = os.environ.get('STATE', '/tmp/m4state.json')
SKIP = {'resetGame', 'wipe', 'deleteSave', 'importSave', 'exportSave', 'signOut', 'buyIce', 'buy', 'openShop', 'adBoost', 'watchAd', 'refillEnergy', 'quit', 'introSkip'}
rnd = random.Random(SEED); errs = []; log = []
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = br.new_page(viewport={'width': 844, 'height': VH}, device_scale_factor=1, is_mobile=True, has_touch=True)
    pg.on('pageerror', lambda e: errs.append(('pageerror', (getattr(e,'stack',None) or str(e))[:600], list(log[-6:]))))
    pg.on('console', lambda m: errs.append(('console', m.text, list(log[-6:]))) if m.type == 'error' else None)
    LV = os.environ.get('LEVEL')
    st = {} if LV else json.load(open(ST))
    if not LV: pg.add_init_script("if(!sessionStorage.seeded){sessionStorage.seeded=1;localStorage.clear();const s=%s;for(const k in s)localStorage.setItem(k,s[k]);}" % json.dumps(st))
    pg.goto('http://localhost:8765/?reset=1&fast=1&level=%s' % LV if LV else 'http://localhost:8765/?fast=1'); pg.wait_for_selector('#basecv', timeout=15000); pg.wait_for_timeout(800)
    dead = 0
    for i in range(N):
        els = pg.evaluate("""()=>[...document.querySelectorAll('[data-act]')].filter(n=>{const r=n.getBoundingClientRect();const cs=getComputedStyle(n);return r.width>4&&r.height>4&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth&&cs.visibility!=='hidden'&&cs.pointerEvents!=='none'&&!n.disabled}).map(n=>{const r=n.getBoundingClientRect();return [n.dataset.act,Math.round(r.left+r.width/2),Math.round(r.top+r.height/2)]})""")
        els = [e for e in els if e[0] not in SKIP]
        if not els:
            dead += 1
            if dead > 3: errs.append(('nothing tappable', pg.evaluate("window.__game.tab"), list(log[-6:]))); break
            pg.wait_for_timeout(500); continue
        dead = 0
        a, x, y = rnd.choice(els); log.append(f'{i}:{a}')
        if x < 0 or y < 0 or x >= 844 or y >= VH: continue
        try: pg.mouse.click(x, y)
        except Exception as e: errs.append(('click', str(e)[:100], list(log[-4:]))); break
        pg.wait_for_timeout(120)
        if i % 40 == 0 and pg.locator('.resultov').count() == 0 and pg.evaluate("window.__game.tab") == 'tactics': pg.evaluate("window.__game.go('base')")
    tab = pg.evaluate("window.__game.tab"); br.close()
print('taps', len(log), 'final tab', tab, 'errors', len(errs))
for e in errs[:8]: print(e)
sys.exit(1 if errs else 0)
