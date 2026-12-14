# v0.24.21 tapping salvage (scrap, rags, battery...) in Rook's gear stash must not throw or leave the screen broken. VH=390|340
import os
from playwright.sync_api import sync_playwright
VH = int(os.environ.get('VH', '340')); errs = []
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = br.new_page(viewport={'width': 844, 'height': VH}, device_scale_factor=1, is_mobile=True, has_touch=True)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8765/?reset=1&fast=1&level=16'); pg.wait_for_selector('#basecv'); pg.wait_for_timeout(900)
    pg.evaluate("(()=>{const s=window.__game.state; s.stash.scrap=3; s.stash.rags=2; s.stash.battery=1; window.__game.save&&window.__game.save();})()")
    pg.evaluate("(async()=>{const c=window.__game; c.sub.char={hero:'rook'}; c.go('hero');})()") if False else None
    pg.evaluate("document.querySelector('[data-act=\"nav\"][data-tab=\"crew\"]').click()"); pg.wait_for_timeout(400)
    pg.evaluate("document.querySelector('[data-act=\"openHero\"][data-id=\"rook\"]').click()"); pg.wait_for_selector('.charscr'); pg.wait_for_timeout(300)
    for id in ('scrap', 'rags', 'battery'):
        sel = f'.sitem[data-id="{id}"]'
        assert pg.locator(sel).count() == 1, f'{id} should be listed in the stash'
        pg.evaluate(f"document.querySelector('{sel}').click()"); pg.wait_for_timeout(200)
    assert 'salvage' in pg.locator('.toast, #toast, [class*=toast]').last.inner_text().lower(), 'tap should say where salvage goes'
    # the screen still works afterwards
    pg.evaluate("document.querySelector('.cslot[data-slot=\"jacket\"]').click()"); pg.wait_for_timeout(200)
    assert pg.locator('.charscr').count() == 1
    br.close()
print('errors', errs); assert not errs; print('SALVAGE TAP OK', VH)
