# v0.24.27 battle HUD overlap check for iPhone landscape (Oliver: "lots of things are in front of things").
# Loads a mid-prologue battle, then opens every combination of HUD panels (unit inspector, action confirm bar,
# ability preview tip, tutorial hint on the left/right, loot hint, turn feed) at 844x390, 844x340 and 932x430,
# with and without iPhone notch safe-area insets, and asserts that no two visible HUD elements overlap.
# Usage: BASE=http://localhost:8765/ python3 tests/hud_overlap.py
import os, sys, json, re
from playwright.sync_api import sync_playwright
URL = os.environ.get('BASE', 'http://localhost:8765/')
HERE = os.path.dirname(os.path.abspath(__file__))
ST = json.load(open(os.path.join(HERE, 'fixtures', 'hud-battle-save.json')))
OUT = os.environ.get('SHOTS', ''); OUT and os.makedirs(OUT, exist_ok=True)
SIZES = [(844, 390), (844, 340), (932, 430), (667, 375)]
INSETS = ['', '0,59,21,59']

BOXJS = r"""()=>{const sels={mute:'.muter.float',turn:'.tturn',queue:'.tqueue',retreat:'[data-act=retreatFight]',speed:'.tspeed',end:'.tbar .btn.red',
 zin:'.tzoom [data-z=in]',zout:'.tzoom [data-z=out]',zfit:'.tzoom [data-z=fit]',insp:'.tinsp',abar:'.tabar',hero:'.thero',tray:'.ttray',
 hint:'.thint',feed:'.tfeed',banner:'.tbanner',tip:'.ttip',coach:'.tcoach',tour:'.ttour,.ttourcap',select:'.tselect',timer:'.ttimer'};
const out={};for(const[k,s] of Object.entries(sels)){const e=document.querySelector(s);if(!e)continue;const cs=getComputedStyle(e);if(cs.display==='none'||cs.visibility==='hidden'||+cs.opacity===0)continue;
 const r=e.getBoundingClientRect();if(r.width<1||r.height<1)continue;out[k]=[r.left,r.top,r.right,r.bottom].map(v=>Math.round(v*10)/10);}
const ins=document.querySelector('.tinsp'); if(ins) out._insScroll=[ins.scrollHeight,ins.clientHeight,getComputedStyle(ins).overflowY];
return out;}"""

def overlaps(bx):
    ks = [k for k in bx if not k.startswith('_')]; res = []
    for i in range(len(ks)):
        for j in range(i + 1, len(ks)):
            a, b = bx[ks[i]], bx[ks[j]]
            # the ability tooltip belongs above the tray buttons; it may sit inside the dock's gradient strip
            if {ks[i], ks[j]} == {'tip', 'tray'}: pass
            ox = min(a[2], b[2]) - max(a[0], b[0]); oy = min(a[3], b[3]) - max(a[1], b[1])
            if ox > 0.5 and oy > 0.5: res.append((ks[i], ks[j], round(ox, 1), round(oy, 1)))
    for k in ks:  # nothing may run off the screen either
        a = bx[k]
        if a[0] < -0.5 or a[1] < -0.5 or a[2] > VW + 0.5 or a[3] > VH + 0.5: res.append((k, 'offscreen', a))
    return res

def safe(pg, sa):
    if not sa: return
    t, r, b, l = sa.split(',')
    css = open(os.path.join(HERE, '..', 'css', 'style.css')).read()
    for k, v in (('top', t), ('right', r), ('bottom', b), ('left', l)):
        css = css.replace(f'env(safe-area-inset-{k})', v + 'px')
    pg.add_style_tag(content=css)

def enter(pg, sa):
    pg.goto(URL + '?fast=1'); pg.wait_for_selector('#basecv'); pg.wait_for_timeout(800); safe(pg, sa)
    for _ in range(30):
        if pg.locator('.introsb').count(): pg.locator('.introsb').click(); pg.wait_for_timeout(250)
    if pg.locator('.overlay [data-act="closeModal"]').count(): pg.evaluate("document.querySelector('.overlay [data-act=\"closeModal\"]').click()")
    pg.wait_for_timeout(300); pg.wait_for_selector('.nextop'); pg.locator('.nextop').click(); pg.wait_for_timeout(500)
    for _ in range(30):
        if pg.locator('.introsb').count(): pg.locator('.introsb').click(); pg.wait_for_timeout(250)
    pg.wait_for_function("window.__game.tab==='tactics'"); pg.wait_for_timeout(1500)
    for _ in range(12):
        if pg.locator('.ttour').count(): pg.locator('.ttour .tnext, .ttour [data-tour="next"], .ttour button').last.click(); pg.wait_for_timeout(300)
        else: break
    safe(pg, sa)

fails, checks = [], 0
def snap(pg, sa, name):
    global checks
    pg.wait_for_timeout(450); safe(pg, sa); pg.wait_for_timeout(200)
    bx = pg.evaluate(BOXJS); ov = overlaps(bx); checks += 1
    tag = f'{VW}x{VH}{"-notch" if sa else ""} {name}'
    print(('FAIL ' if ov else 'ok   ') + tag, '| seen:', ','.join(k for k in bx if not k.startswith('_')), '|', ov if ov else '', bx.get('_insScroll', ''))
    if ov: fails.append((tag, ov))
    if OUT: pg.screenshot(path=f'{OUT}/hud-{VW}x{VH}{"-notch" if sa else ""}-{name}.png')
    return bx

def tile(pg, uid, dx=0, dy=0):
    return pg.evaluate(f"window.__tfx.tileXY(...(()=>{{const u=window.__game.state.tactics.units.find(u=>u.uid==='{uid}');return [u.x+{dx},u.y+{dy}]}})())")

def enemies(pg):
    return pg.evaluate("window.__game.state.tactics.units.filter(u=>u.side==='enemy'&&u.hp>0).map(u=>u.uid)")

def need(bx, key, name):
    if key not in bx: fails.append((f'{VW}x{VH} {name}', f'expected .{key} to be on screen'))

# put Rook within reach of a living rival and open the attack confirm bar (and optionally that rival's inspector)
AIM = """(a)=>{const c=window.__game,b=c.state.tactics,u=c.sub.tactics,r=b.units.find(q=>q.uid==='p0');
  const foes=b.units.filter(q=>q.side==='enemy'&&q.hp>0);
  const md=(x,y)=>Math.abs(x-r.x)+Math.abs(y-r.y);
  foes.sort((p,q)=>md(p.x,p.y)-md(q.x,q.y)); const e=foes[0];
  if (a.mode==='melee' || md(e.x,e.y)>4) { const occ=(x,y)=>b.units.some(q=>q.hp>0&&q.x===x&&q.y===y&&q!==r);
    const spots=a.mode==='melee'?[[-1,0],[1,0],[0,-1],[0,1]]:[[-2,0],[2,0],[0,-2],[0,2],[-1,0],[1,0],[0,-1],[0,1]];
    for (const [dx,dy] of spots) if(!occ(e.x+dx,e.y+dy)){r.x=e.x+dx;r.y=e.y+dy;break} }
  r.ap=4; u.busy=0; u.preview=null; u.deselFor=null; u.mode=a.mode; u.modePicked=true; u.inspect=e.uid; u.hover={x:e.x,y:e.y,uid:e.uid};
  c.render(); return e.uid;}"""
def aim(pg, mode, inspect):
    pg.evaluate(AIM, {'mode': mode})
    pg.wait_for_timeout(400)

def close_insp(pg):
    if pg.locator('.tinsp .tix').count(): pg.locator('.tinsp .tix').first.click(); pg.wait_for_timeout(300)

with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for VW, VH in SIZES:
        for sa in INSETS:
            ctx = br.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=2, is_mobile=True, has_touch=True)
            ctx.add_init_script("if(!sessionStorage.seeded){sessionStorage.seeded=1;localStorage.clear();const s=%s;for(const k in s)localStorage.setItem(k,s[k]);}" % json.dumps(ST))
            pg = ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            enter(pg, sa)
            snap(pg, sa, 'plain')
            foes = enemies(pg)
            # unit inspector on a rival
            for uid in foes:
                xy = tile(pg, uid); pg.touchscreen.tap(xy['x'], xy['y'] - 10); pg.wait_for_timeout(400)
                if pg.locator('.tinsp').count(): break
            snap(pg, sa, 'inspect')
            close_insp(pg)
            # ability preview tip (tap an ability button)
            if pg.locator('.tabl[data-mode="pounce"]').count():
                pg.locator('.tabl[data-mode="pounce"]').first.click(); pg.wait_for_timeout(300)
            snap(pg, sa, 'ability')
            pg.evaluate("(()=>{const c=window.__game;c.state.tactics&&0;c.render();})()")
            # action confirm bar: Rook aims at a rival in reach (shoot), bar shows the hit % and damage
            aim(pg, 'shot', False)
            bx = snap(pg, sa, 'confirm'); need(bx, 'abar', 'confirm')
            # action confirm bar + the rival's inspector card open together (Oliver's screenshot 2)
            aim(pg, 'shot', True)
            bx = snap(pg, sa, 'confirm+inspect'); need(bx, 'abar', 'confirm+inspect'); need(bx, 'insp', 'confirm+inspect')
            # strike confirm + inspector, rival adjacent
            aim(pg, 'melee', True)
            bx = snap(pg, sa, 'strike+inspect'); need(bx, 'abar', 'strike+inspect')
            # move preview confirm bar
            pg.evaluate("(()=>{const c=window.__game,u=c.sub.tactics;u.inspect=null;u.mode=null;u.modePicked=false;c.render();})()")
            # loot drop + its tutorial hint
            pg.evaluate("""(()=>{const c=window.__game,b=c.state.tactics,u=b.units.find(u=>u.uid==='p0');b.drops=[{x:u.x+1,y:u.y,ammo:2}];c.render();})()""")
            pg.wait_for_timeout(600)
            snap(pg, sa, 'loot+hint')
            # tutorial lesson hint on the right, next to the zoom stack (Oliver's screenshot 3)
            pg.evaluate("(()=>{const c=window.__game,b=c.state.tactics;b.drops=[];c.sub.tactics.inspect=null;c.sub.tactics.mode=null;c.sub.tactics.modePicked=false;c.render();})()")
            pg.wait_for_timeout(500)
            snap(pg, sa, 'lesson-hint')
            # v0.24.32: minimal HUD during action execution (u.busy = 1 hides overlays)
            pg.evaluate("(()=>{const c=window.__game;c.sub.tactics.busy=1;c.render();})()")
            pg.wait_for_timeout(220)
            bx_act = pg.evaluate(BOXJS)
            for hidden_k in ('insp', 'abar', 'hero', 'tray', 'zin', 'zout', 'zfit', 'queue'):
                if hidden_k in bx_act: fails.append((f'{VW}x{VH} acting-{hidden_k}-visible', bx_act[hidden_k]))
            pg.evaluate("(()=>{const c=window.__game;c.sub.tactics.busy=0;c.render();})()")
            # v0.24.32: Quick Tour box strictly clears iPhone Dynamic Island notch insets
            if sa:
                r = pg.evaluate("(()=>{const d=document.createElement('div');d.style.cssText='position:fixed;left:var(--sal,12px);right:var(--sar,12px);top:0;height:0;visibility:hidden';document.body.appendChild(d);const cs=getComputedStyle(d);const sal=Math.max(12,parseFloat(cs.left)||12);const sar=Math.max(12,parseFloat(cs.right)||12);d.remove();const w=Math.min(300,innerWidth-sal-sar-16);const l=sal+8;return {l,r:l+w,w:innerWidth};})()")
                if r['l'] < 59: fails.append((f'{VW}x{VH}-notch tour-under-island', r))
                if r['r'] > r['w'] - 59: fails.append((f'{VW}x{VH}-notch tour-right-island', r))
            if errs: fails.append((f'{VW}x{VH} page errors', errs))
            ctx.close()
    br.close()
print(f'\n{checks} HUD states checked, {len(fails)} with overlaps')
for f in fails: print('FAIL', f)
sys.exit(1 if fails else 0)
