# v0.24.14 Retreat needs two taps (it sits next to End turn); after retreating from a prologue fight the
# player lands back at the hideout with the same mission still next. VH=390|340
import os
from playwright.sync_api import sync_playwright
VH = int(os.environ.get('VH', '340')); URL = os.environ.get('BASE', 'http://localhost:8765/')
R = "document.querySelector('[data-act=\"retreatFight\"]')"
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = br.new_page(viewport={'width': 844, 'height': VH}, device_scale_factor=2, is_mobile=True, has_touch=True); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL + '?reset=1&fast=1'); pg.wait_for_selector('#basecv'); pg.wait_for_timeout(500)
    pg.evaluate("(()=>{const c=window.__game,s=c.state; s.heroes.tutorialDone=true; s.prologue={n:2,gate:1,taught:{}}; c.save(); c.render();})()"); pg.wait_for_timeout(400)
    pg.locator('.nextop').first.click(); pg.wait_for_timeout(600)
    for _ in range(10):
        if pg.query_selector('.introsb'): pg.locator('.introsb').click(); pg.wait_for_timeout(250)
        else: break
    pg.wait_for_function("window.__game.state.tactics && window.__game.tab==='tactics'", timeout=10000); pg.wait_for_timeout(1200)
    pg.evaluate(R + ".click()"); pg.wait_for_timeout(400)
    assert pg.evaluate("!!window.__game.state.tactics") and not pg.query_selector('.resultov'), 'one tap must not end the fight'
    assert 'GIVE UP' in pg.evaluate(R + ".innerText").upper()
    pg.wait_for_timeout(3300)
    assert 'RETREAT' in pg.evaluate(R + ".innerText").upper(), 'the button resets after 3 s'
    pg.evaluate(R + ".click()"); pg.wait_for_timeout(300); pg.evaluate(R + ".click()"); pg.wait_for_timeout(900)
    assert pg.query_selector('.resultov'), 'two taps retreat'
    assert 'TO THE HIDEOUT' in pg.locator('.resultov .btn.red').first.inner_text().upper(), 'story fights say where Continue goes'
    for _ in range(3):
        if pg.query_selector('.overlay [data-act="closeModal"]'): pg.click('.overlay [data-act="closeModal"] >> nth=-1', force=True); pg.wait_for_timeout(400)
    assert pg.evaluate("window.__game.tab") == 'base'
    assert 'Prologue 3/5' in pg.locator('.nextop').inner_text()
    assert not errs, errs
    print('RETREAT OK', VH); br.close()
