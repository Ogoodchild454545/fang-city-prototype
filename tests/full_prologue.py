# v0.24.20 one continuous run of the whole prologue from a brand-new game, through the real UI: storyboard, mission 1,
# build, workshop, equip, mission 2, the hideout tour, then missions 3-5 with their hideout tours and Anvil joining.
# The fights are played by the game's own AI on the player side (a perfect-ish player), so this checks the FLOW (no
# dead ends, no stuck states, no errors, a clear next action at every step), not the difficulty. VH=390|340
import os, time
from playwright.sync_api import sync_playwright
VH = int(os.environ.get('VH', '340')); URL = os.environ.get('BASE', 'http://localhost:8765/')
OUT = os.environ.get('SHOTS', '/tmp/fullpro'); os.makedirs(OUT, exist_ok=True)
errs, notes, marks = [], [], []
STEP = """async ()=>{const T=await import('./js/core/tactics.js');const c=window.__game,b=c.state.tactics;if(!b||b.status!=='active')return 'done';
  if(b.side!=='player')return 'wait'; if(document.querySelector('.ttour'))return 'tour'; const a=T.thinkAsPlayer(b); const r=await window.__tfx.act(a); if(r===null)return 'busy'; if(r&&r.ok===false){await window.__tfx.act({type:'endTurn'});} return 'acted';}"""
def mark(name): marks.append((name, round(time.time() - T0, 1))); print(f'[{marks[-1][1]:6.1f}s] {name}', flush=True)
def tap(pg, sel): pg.locator(sel).first.click(); pg.wait_for_timeout(350)
def shot(pg, n): pg.mouse.move(2, VH - 2); pg.wait_for_timeout(250); pg.screenshot(path=f'{OUT}/{n}-{VH}.png')
def story(pg):
    for _ in range(40):
        if not pg.locator('.introsb').count(): return
        pg.wait_for_timeout(250); pg.locator('.introsb').click(); pg.wait_for_timeout(250)
def tours(pg):
    for _ in range(12):
        if pg.locator('.ttour').count():
            b = pg.locator('.ttour .tnext, .ttour [data-tour="next"], .ttour button').last
            b.click(); pg.wait_for_timeout(300)
        elif pg.locator('.ptour').count(): pg.locator('.ptour [data-tour="next"]').click(); pg.wait_for_timeout(300)
        else: return
def fight(pg, label, jitter=0):
    t0 = time.time(); last = None; still = time.time()
    pg.wait_for_function("window.__game.state.tactics && window.__game.tab==='tactics'", timeout=15000); pg.wait_for_timeout(800)
    tours(pg)
    print('  start', pg.evaluate("(()=>{const b=window.__game.state.tactics;return b?JSON.stringify(b.units.map(u=>[u.side[0],u.hero||u.kind,u.hp,u.maxHp,u.lv])):'none'})()"))
    if os.environ.get('FIGHTSHOTS'): shot(pg, f'fight-{label.split()[0]}-start')
    for _ in range(jitter):  # a retry with the same seed would replay the same fight: do something different first
        for _w in range(40):
            if pg.evaluate("window.__game.state.tactics.side==='player'"): break
            pg.wait_for_timeout(250)
        pg.evaluate("window.__tfx.act({type:'endTurn'})"); pg.wait_for_timeout(1500)
    while True:
        r = pg.evaluate(STEP)
        if r == 'done' or pg.locator('.resultov').count(): break
        if r == 'tour': tours(pg)
        sig = pg.evaluate("(()=>{const b=window.__game.state.tactics;return b?JSON.stringify([b.turn,b.side,b.acting,b.units.map(u=>[u.x,u.y,u.hp,u.ap])]):'x'})()")
        if sig != last: last = sig; still = time.time()
        if time.time() - still > 25: shot(pg, f'stuck-{label}'); notes.append(f'STUCK {label}'); break
        if time.time() - t0 > 240: notes.append(f'TIMEOUT {label}'); break
        pg.wait_for_timeout(120 if r == 'acted' else 300)
    pg.wait_for_selector('.resultov', timeout=15000); pg.wait_for_timeout(600)
    assert not pg.locator('.ttour').count(), 'a tour layer is covering the result screen'
    won = pg.evaluate("!!(window.__game.state.lastTactics&&window.__game.state.lastTactics.win)")
    mark(f'{label}: {"won" if won else "LOST"} in {time.time()-t0:.0f}s')
    if not won: shot(pg, f'lost-{label.replace(" ","")}'); print('  result', pg.locator('.resultov').inner_text().replace(chr(10),' | ')[:260]); print('  after-loss', pg.evaluate("(()=>{const b=window.__game.state.lastTactics||window.__game.state.tactics;return JSON.stringify({turn:b.turn,units:(b.units||[]).map(u=>[u.side[0],u.hero||u.kind,u.hp,u.x,u.y])})})()"))
    return won
def leave(pg):
    if pg.locator('.resultov .lbox').count(): pg.locator('.resultov .lbox').click(); pg.wait_for_timeout(900)
    pg.locator('.resultov .btn.red').first.click(); pg.wait_for_timeout(900)
T0 = time.time()
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = br.new_page(viewport={'width': 844, 'height': VH}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.goto(URL + '?reset=1'); pg.click('#play'); pg.wait_for_selector('.introsb'); mark('storyboard')
    story(pg); mark('storyboard done')
    for attempt in range(6):
        if fight(pg, f'M1 try{attempt}', attempt): break
        leave(pg); story(pg)
    leave(pg); story(pg); pg.wait_for_selector('.introcard'); mark('hideout: build step'); os.environ.get('DUMP') and open('/tmp/s_base.json', 'w').write(pg.evaluate("JSON.stringify(Object.fromEntries(Object.entries(localStorage)))")); shot(pg, 'p1-build-step')
    tap(pg, '.introcard [data-act="openBuild"]'); tap(pg, '[data-act="buildCat"][data-cat="money"]'); tap(pg, '[data-act="pickBuild"][data-type="stall"]'); tap(pg, '[data-act="placeOk"]'); pg.wait_for_timeout(500)
    assert pg.evaluate("window.__game.state.intro.step") == 'craft'
    tap(pg, '[data-act="introBuildWorkshop"]'); tap(pg, '[data-act="placeOk"]'); pg.wait_for_timeout(400)
    tap(pg, '[data-act="introBench"]'); pg.wait_for_selector('.introbench.wsmodal'); tap(pg, '[data-act="wsBreakAll"]')
    tap(pg, '[data-act="introCraft"][data-id="leather"]'); tap(pg, '[data-act="introCraft"][data-id="workboots"]'); tap(pg, '[data-act="introBenchDone"]')
    pg.wait_for_selector('.introcard'); tap(pg, '.introcard [data-act="openHero"]'); pg.wait_for_selector('.charscr'); pg.wait_for_timeout(300)
    tap(pg, '.cslot[data-slot="jacket"]'); tap(pg, '.sitem[data-id="ws_leather"]'); shot(pg, 'p2-equip-done'); tap(pg, '.introcoach [data-act="introEquipDone"]')
    mark('crafted and equipped'); os.environ.get('DUMP') and open('/tmp/s_equip.json', 'w').write(pg.evaluate("JSON.stringify(Object.fromEntries(Object.entries(localStorage)))"))
    pg.wait_for_selector('.introsb'); story(pg)
    for attempt in range(6):
        if fight(pg, f'M2 try{attempt}', attempt): break
        leave(pg); pg.wait_for_timeout(600); story(pg)
        if pg.locator('.introcard [data-act="introM2"]').count(): tap(pg, '.introcard [data-act="introM2"]'); story(pg)
    leave(pg); story(pg); pg.wait_for_timeout(800)
    # the hideout tour: Skip is always on screen and Next walks it
    for _ in range(14):
        if pg.locator('.ttour').count(): shot(pg, 'p3-hideout-tour') if _ == 0 else None; tours(pg)
        else: break
    mark('hideout tour done'); os.environ.get('DUMP') and open('/tmp/s_tour.json', 'w').write(pg.evaluate("JSON.stringify(Object.fromEntries(Object.entries(localStorage)))")); assert not pg.evaluate("document.querySelector('.introcard')"), 'intro card still on screen'
    nx = pg.locator('.nextop').inner_text().replace('\n', ' '); print('NEXT OP says:', nx); assert 'Prologue 3/5' in nx, nx
    for n in (3, 4, 5):
        for attempt in range(6):
            pg.wait_for_selector('.nextop'); pg.locator('.nextop').click(); pg.wait_for_timeout(400); story(pg)
            won = fight(pg, f'M{n} try{attempt}', attempt)
            if won and pg.locator('.resultov .lbox').count(): pg.locator('.resultov .lbox').click(); pg.wait_for_timeout(900)
            leave(pg); story(pg); tours(pg)
            if won: break
            pg.goto(URL + '?fast=1'); pg.wait_for_selector('#basecv'); pg.wait_for_timeout(600)
        assert pg.evaluate("window.__game.state.prologue.n") == n, f'prologue n after M{n}'
        if os.environ.get('DUMP') and n == 4: open('/tmp/m4state.json', 'w').write(pg.evaluate("JSON.stringify(Object.fromEntries(Object.entries(localStorage)))"))
        shot(pg, f'p4-after-m{n}'); mark(f'after M{n}: next op = ' + pg.locator('.nextop').inner_text().replace('\n', ' ')[:60] if pg.locator('.nextop').count() else f'after M{n}')
    fin = pg.evaluate("(()=>{const s=window.__game.state;return {n:s.prologue.n,anvil:!!s.heroes.owned.anvil,tab:window.__game.tab,tutorialDone:s.heroes.tutorialDone}})()"); print('final', fin)
    assert fin['anvil'] and fin['n'] == 5 and fin['tab'] == 'base', fin
    br.close()
print('notes', notes); print('errors', errs[:5])
assert not errs and not [x for x in notes if x.startswith(('STUCK', 'TIMEOUT'))]
print('FULL PROLOGUE OK', VH)
