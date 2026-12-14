# v0.24.19 with storage full (setItem throws) the game keeps working and warns once. VH=390|340
import os
from playwright.sync_api import sync_playwright
VH = int(os.environ.get('VH', '340')); BASE = os.environ.get('BASE', 'http://localhost:8765/')
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = br.new_page(viewport={'width': 844, 'height': VH}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE + '?reset=1&fast=1&level=16'); pg.wait_for_selector('#basecv'); pg.wait_for_timeout(800)
    pg.evaluate("(()=>{ Storage.prototype.setItem = function(){ throw new DOMException('full', 'QuotaExceededError'); }; return 1; })()")
    for tab in ('crew', 'missions', 'base'):
        pg.evaluate(f"document.querySelector('[data-act=\"nav\"][data-tab=\"{tab}\"]').click()"); pg.wait_for_timeout(400)
    pg.evaluate("window.__game.save(); window.__game.save()"); pg.wait_for_timeout(400)
    toasts = pg.evaluate("[...document.querySelectorAll('.toast')].map(t=>t.innerText)")
    assert sum('Could not save' in t for t in toasts) == 1, toasts
    assert not errs, errs
    print('FULL STORAGE OK', VH); br.close()
