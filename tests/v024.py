# v0.24.0 Season 1 prologue (missions 3-5) and bleeding: season card, beats, crew of two, tours, Anvil boss + joining.
import os, sys
sys.argv = sys.argv[:1]
from playwright.sync_api import sync_playwright
VH = int(os.environ.get('VH', '390')); URL = os.environ.get('BASE', 'http://localhost:8765/')
OUT = os.environ.get('SHOTS', '/tmp/v024'); os.makedirs(OUT, exist_ok=True)
errs = []
def shot(pg, n, wait=300):
    pg.mouse.move(2, VH - 2); pg.wait_for_timeout(wait); pg.screenshot(path=f'{OUT}/{n}-{VH}.png'); print('shot', n)
def tap(pg, sel): pg.locator(sel).first.click(); pg.wait_for_timeout(350)
def sbtag(pg): return pg.evaluate("(()=>{const e=document.querySelector('.introsb');return e?e.querySelector('.sbtag').textContent:null})()")
def through(pg):
    tags = []
    for _ in range(20):
        t = sbtag(pg)
        if t is None: break
        tags.append(t); pg.wait_for_timeout(300); pg.locator('.introsb').click(); pg.wait_for_timeout(300)
    return list(dict.fromkeys(tags))
def win(pg):
    pg.evaluate("(()=>{const c=window.__game,b=c.state.tactics; for(const u of b.units) if(u.side==='enemy') u.hp=0; b.status='win'; c.render();})()")
    pg.wait_for_selector('.resultov', timeout=8000); pg.wait_for_timeout(600)
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = br.new_page(viewport={'width': 844, 'height': VH}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL + '?reset=1&fast=1'); pg.wait_for_selector('#basecv'); pg.wait_for_timeout(500)
    pg.evaluate("(()=>{const c=window.__game,s=c.state; s.prologue={n:2,gate:1,taught:{}}; s.stash.dressings=2; c.save(); c.render();})()"); pg.wait_for_timeout(400)
    assert 'Prologue 3/5' in pg.locator('.nextop').inner_text()
    lock = pg.evaluate("window.__game && (()=>{return null})()")
    tap(pg, '#nav [data-tab="missions"]'); pg.wait_for_selector('.seasons')
    rows = pg.locator('.snrow').evaluate_all("ns=>ns.map(n=>n.className.split(' ')[1])"); print('season rows', rows)
    assert rows == ['complete', 'complete', 'unlocked', 'locked', 'locked']
    shot(pg, 'season-card')
    tap(pg, '[data-act="prologueGo"]'); pg.wait_for_selector('.introsb')
    tags = through(pg); print('M3 beats', tags); assert tags == ['Hale’s offer']
    pg.wait_for_function("window.__game.state.tactics && window.__game.tab==='tactics'", timeout=8000); pg.wait_for_timeout(900)
    crew = pg.evaluate("window.__game.state.tactics.units.filter(u=>u.side==='player').map(u=>u.hero)"); print('crew', crew); assert crew == ['rook', 'sledge']
    # bleeding: open a wound on Rook and show the chip + the Bandage button
    pg.evaluate("(()=>{const c=window.__game,b=c.state.tactics,r=b.units.find(u=>u.hero==='rook'); r.bleed=2; c.render();})()"); pg.wait_for_timeout(600)
    assert pg.locator('[data-tm="bandage"], [data-mode="bandage"], .tray [data-id="bandage"]').count() or 'Bandage' in pg.locator('body').inner_text(), 'no Bandage button'
    shot(pg, 'm3-crew-bleed')
    win(pg); assert pg.locator('.resultov .lbox').count() == 1
    tap(pg, '.resultov .btn.red'); pg.wait_for_timeout(800)
    tags = through(pg); print('after M3', tags); assert tags == ['Two of us']
    pg.wait_for_selector('.ptour', timeout=5000); shot(pg, 'tour-after-m3')
    assert 'Scrap Yard' in pg.locator('.ptour').text_content()
    tap(pg, '.ptour [data-tour="next"]'); tap(pg, '.ptour [data-tour="next"]'); assert not pg.locator('.ptour').count()
    st = pg.evaluate("(()=>{const s=window.__game.state;return {n:s.prologue.n,t:s.prologue.taught,tour:s.prologue.tour||null}})()"); print(st)
    assert st['n'] == 3 and st['t'].get('mats') and st['tour'] is None
    # mission 5: Anvil
    pg.evaluate("(()=>{const c=window.__game,s=c.state; s.prologue.n=4; delete s.prologue.tour; c.save(); c.render();})()"); pg.wait_for_timeout(300)
    tap(pg, '.nextop'); pg.wait_for_selector('.introsb')
    tags = through(pg); print('M5 beats', tags); assert tags == ['The depot', 'Anvil']
    pg.wait_for_timeout(900)
    boss = pg.evaluate("(()=>{const b=window.__game.state.tactics;const a=b.units.find(u=>u.hero==='anvilhx');return a&&{hp:a.maxHp,x:a.x,y:a.y}})()"); print('boss', boss); assert boss
    pg.evaluate("(()=>{const c=window.__game,b=c.state.tactics,a=b.units.find(u=>u.hero==='anvilhx'); c.sub.tactics && (c.sub.tactics.inspect=a.uid); })()")
    shot(pg, 'm5-anvil-boss')
    win(pg); txt = pg.locator('.resultov').text_content(); assert 'Anvil joins your crew' in txt, txt
    tap(pg, '.resultov .btn.red'); pg.wait_for_timeout(800)
    tags = through(pg); print('after M5', tags); assert tags == ['Anvil', 'Anvil joins your crew', 'Fang City']
    st = pg.evaluate("(()=>{const s=window.__game.state;return {n:s.prologue.n,anvil:!!s.heroes.owned.anvil}})()"); assert st == {'n': 5, 'anvil': True}, st
    assert 'Prologue' not in pg.locator('.nextop').inner_text()
    br.close()
assert not errs, errs
print('v024 ok')
