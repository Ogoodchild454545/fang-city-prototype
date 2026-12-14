# v0.24.23 random taps inside a real fight (canvas, ability bar, panels), then the fight must still be finishable.
# Starts prologue mission 5 from a post-M4 save. STATE=/tmp/m4state.json SEED=n VH=340|390 ROUNDS=n
import os, random, json, sys
from playwright.sync_api import sync_playwright
VH = int(os.environ.get('VH', '340')); SEED = int(os.environ.get('SEED', '1')); ROUNDS = int(os.environ.get('ROUNDS', '4'))
ST = json.load(open(os.environ.get('STATE', '/tmp/m4state.json'))); rnd = random.Random(SEED); errs = []; notes = []
STEP = open(os.path.join(os.path.dirname(__file__), 'full_prologue.py')).read().split('STEP = """')[1].split('"""')[0]
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = br.new_page(viewport={'width': 844, 'height': VH}, device_scale_factor=1, is_mobile=True, has_touch=True)
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.add_init_script("if(!sessionStorage.seeded){sessionStorage.seeded=1;localStorage.clear();const s=%s;for(const k in s)localStorage.setItem(k,s[k]);}" % json.dumps(ST))
    pg.goto('http://localhost:8765/?fast=1'); pg.wait_for_selector('#basecv', timeout=15000); pg.wait_for_timeout(800)
    for r in range(ROUNDS):
        if pg.locator('.overlay [data-act="closeModal"]').count(): pg.evaluate("document.querySelector('.overlay [data-act=\"closeModal\"]').click()")
        for _ in range(30):
            if pg.locator('.introsb').count(): pg.locator('.introsb').click(); pg.wait_for_timeout(250)
        pg.wait_for_selector('.nextop'); pg.locator('.nextop').click(); pg.wait_for_timeout(500)
        for _ in range(30):
            if pg.locator('.introsb').count(): pg.locator('.introsb').click(); pg.wait_for_timeout(250)
        pg.wait_for_function("window.__game.tab==='tactics'"); pg.wait_for_timeout(1000)
        for i in range(120):
            if pg.locator('.resultov').count(): break
            if rnd.random() < 0.5:
                x, y = rnd.randint(0, 843), rnd.randint(40, VH - 5)
            else:
                els = pg.evaluate("""()=>[...document.querySelectorAll('.twrap button,.twrap [data-act],.twrap [data-tact]')].filter(n=>{const r=n.getBoundingClientRect();return r.width>4&&r.height>4&&r.top<innerHeight&&r.bottom>0}).map(n=>{const r=n.getBoundingClientRect();return [Math.round(r.left+r.width/2),Math.round(r.top+r.height/2),(n.innerText||'').slice(0,12)]})""")
                els = [e for e in els if 'retreat' not in e[2].lower()]
                if not els: continue
                x, y, _ = rnd.choice(els)
            pg.mouse.click(x, y); pg.wait_for_timeout(90)
        # now the fight must still be finishable by normal play
        import time; t0 = time.time()
        while time.time() - t0 < 150 and not pg.locator('.resultov').count():
            pg.evaluate(STEP); pg.wait_for_timeout(150)
        if not pg.locator('.resultov').count(): notes.append(f'round {r}: fight did not finish after random taps'); pg.screenshot(path=f'/tmp/bm-stuck-{SEED}-{r}.png'); break
        won = pg.locator('.resultov').inner_text().upper().count('VICTORY') > 0
        print('round', r, 'won' if won else 'lost', flush=True)
        pg.locator('.resultov .btn.red').last.click(); pg.wait_for_timeout(900); pg.evaluate("window.__game.go('base')")
    br.close()
print('errors', errs[:4], 'notes', notes); sys.exit(1 if errs or notes else 0)
