# v0.24.1 soak: plays prologue missions 3-5 through the real battle UI (the player side driven by the same AI the
# rivals use), checking for stuck turns, page errors, tips sitting on top of the acting unit, and that each mission
# ends, pays out and moves the season on. Not a balance test: the AI-driven crew can lose (then it just retries).
import os, sys, time
from playwright.sync_api import sync_playwright
VH = int(os.environ.get('VH', '390')); URL = os.environ.get('BASE', 'http://localhost:8765/')
OUT = os.environ.get('SHOTS', '/tmp/soak'); os.makedirs(OUT, exist_ok=True)
errs, notes = [], []
def through(pg):
    for _ in range(20):
        if not pg.locator('.introsb').count(): return
        pg.wait_for_timeout(250); pg.locator('.introsb').click(); pg.wait_for_timeout(250)
STEP = """async ()=>{const T=await import('./js/core/tactics.js');const c=window.__game,b=c.state.tactics;if(!b||b.status!=='active')return 'done';
  if(b.side!=='player')return 'wait'; const a=T.thinkAsPlayer(b); const r=await window.__tfx.act(a); if(r===null)return 'busy'; if(r&&r.ok===false){await window.__tfx.act({type:'endTurn'});} return 'acted';}"""
COVER = """()=>{const h=document.querySelector('.thint');const b=window.__game.state.tactics;if(!h||!b)return null;const a=b.units.find(u=>u.uid===b.acting);if(!a||a.hp<=0)return null;
  const p=window.__tfx.tileXY(a.x,a.y);if(!p)return null;const r=h.getBoundingClientRect();return (p.x>r.left&&p.x<r.right&&p.y-30>r.top&&p.y-30<r.bottom)?{hint:h.dataset.id,unit:a.hero}:null}"""
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = br.new_page(viewport={'width': 844, 'height': VH}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.goto(URL + '?reset=1&fast=1'); pg.wait_for_selector('#basecv'); pg.wait_for_timeout(500)
    pg.evaluate("(()=>{const c=window.__game,s=c.state; s.prologue={n:2,gate:1,taught:{}}; s.heroes.tutorialDone=true; s.heroes.owned.rook.lv=3; s.stash.dressings=2; c.save(); c.render();})()"); pg.wait_for_timeout(300)
    for n in (3, 4, 5):
        for attempt in range(3):
            pg.wait_for_selector('.nextop'); pg.locator('.nextop').click(); pg.wait_for_timeout(400); through(pg)
            pg.wait_for_function("window.__game.state.tactics", timeout=8000); pg.wait_for_timeout(600)
            t0 = time.time(); last = None; still = time.time(); covered = set()
            while True:
                r = pg.evaluate(STEP)
                cv = pg.evaluate(COVER)
                if cv: covered.add((cv['hint'], cv['unit']))
                if r == 'done' or pg.locator('.resultov').count(): break
                sig = pg.evaluate("(()=>{const b=window.__game.state.tactics;return b?JSON.stringify([b.turn,b.side,b.acting,b.units.map(u=>[u.x,u.y,u.hp,u.ap])]):'x'})()")
                if sig != last: last = sig; still = time.time()
                if time.time() - still > 25:
                    pg.screenshot(path=f'{OUT}/stuck-m{n}-{VH}.png'); notes.append(f'STUCK m{n} {sig[:200]}'); break
                if time.time() - t0 > 240: notes.append(f'TIMEOUT m{n}'); break
                pg.wait_for_timeout(120 if r == 'acted' else 300)
            if covered: notes.append(f'm{n} tip over acting unit: {sorted(covered)}')
            pg.wait_for_selector('.resultov', timeout=15000); pg.wait_for_timeout(500)
            won = pg.evaluate("!!(window.__game.state.lastTactics&&window.__game.state.lastTactics.win)")
            pg.screenshot(path=f'{OUT}/result-m{n}-{attempt}-{VH}.png')
            if won and pg.locator('.resultov .lbox').count():
                pg.locator('.resultov .lbox').click(); pg.wait_for_timeout(900)
            pg.locator('.resultov .btn.red').first.click(); pg.wait_for_timeout(800)
            through(pg)
            if pg.locator('.ptour').count():
                while pg.locator('.ptour').count(): pg.locator('.ptour [data-tour="next"]').click(); pg.wait_for_timeout(250)
            st = pg.evaluate("window.__game.state.prologue.n")
            print(f'm{n} attempt {attempt}: won={won} prologue.n={st}', flush=True)
            if won: assert st == n, st; break
            pg.goto(URL + '?fast=1'); pg.wait_for_selector('#basecv'); pg.wait_for_timeout(500)
    final = pg.evaluate("(()=>{const s=window.__game.state;return {n:s.prologue.n,anvil:!!s.heroes.owned.anvil}})()")
    print('final', final)
    br.close()
print('notes', notes); print('errors', errs[:5])
assert not errs and not [x for x in notes if x.startswith(('STUCK', 'TIMEOUT'))]
print('SOAK OK')
