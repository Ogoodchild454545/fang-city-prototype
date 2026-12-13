# v0.24.3 save/load: reload in the middle of a prologue fight, the fight resumes; win it and you land back at the
# hideout with the after-mission beat and tour (not the City screen). Also an old v1 save loads cleanly.
import os, json
from playwright.sync_api import sync_playwright
VH = int(os.environ.get('VH', '390')); URL = os.environ.get('BASE', 'http://localhost:8765/')
errs = []
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = br.new_page(viewport={'width': 844, 'height': VH}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL + '?reset=1&fast=1'); pg.wait_for_selector('#basecv'); pg.wait_for_timeout(400)
    pg.evaluate("(()=>{const c=window.__game,s=c.state; s.prologue={n:2,gate:1,taught:{}}; s.heroes.tutorialDone=true; c.save(); c.render();})()")
    pg.wait_for_timeout(300); pg.locator('.nextop').click(); pg.wait_for_timeout(300)
    for _ in range(10):
        if not pg.locator('.introsb').count(): break
        pg.wait_for_timeout(250); pg.locator('.introsb').click(); pg.wait_for_timeout(250)
    pg.wait_for_function("window.__game.state.tactics", timeout=8000); pg.wait_for_timeout(500)
    pg.evaluate("window.__game.save()")
    pg.goto(URL + '?fast=1'); pg.wait_for_timeout(2000)
    st = pg.evaluate("(()=>{const b=window.__game.state.tactics;return b?{p:b.prologue,tab:window.__game.tab}:null})()"); print('after reload', st)
    assert st and st['p'] == 3 and st['tab'] == 'tactics', st
    pg.evaluate("(()=>{const c=window.__game,b=c.state.tactics; for(const u of b.units) if(u.side==='enemy') u.hp=0; b.status='win'; c.render();})()")
    pg.wait_for_selector('.resultov', timeout=8000); pg.wait_for_timeout(500)
    pg.locator('.resultov .btn.red').first.click(); pg.wait_for_timeout(900)
    tab = pg.evaluate("window.__game.tab"); tag = pg.evaluate("(()=>{const e=document.querySelector('.introsb .sbtag');return e&&e.textContent})()")
    print('back at', tab, 'beat', tag); assert tab == 'base' and tag == 'Two of us'
    # an old v1 save
    v1 = open('tests/fixtures/v1save.json').read()
    pg.close(); ctx2 = br.new_context(viewport={'width': 844, 'height': VH}, device_scale_factor=2, is_mobile=True, has_touch=True)
    ctx2.add_init_script("if (!sessionStorage.getItem('seeded')) { localStorage.clear(); localStorage.setItem('fangcity.save.v1', " + json.dumps(v1) + "); sessionStorage.setItem('seeded', '1'); }")
    pg = ctx2.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL + '?fast=1'); pg.wait_for_selector('#basecv', timeout=10000); pg.wait_for_timeout(1200)
    if pg.locator('.overlay .btn.red, .modal .btn.red').count(): pg.locator('.overlay .btn.red, .modal .btn.red').first.click(); pg.wait_for_timeout(400)
    o = pg.evaluate("(()=>{const s=window.__game.state;return {v:s.v,cash:s.cash,pro:s.prologue||null,next:(document.querySelector('.nextop')||{}).textContent||''}})()")
    print('old save', o); assert o['cash'] >= 0 and 'Prologue' not in o['next'], o
    pg.screenshot(path='/tmp/reload-oldsave.png')
    br.close()
print('errors', errs); assert not errs
print('RELOAD OK')
