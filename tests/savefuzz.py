# v0.24.22 old/partial save fuzz: delete one field from a post-prologue save (every top-level key, plus every key one level
# down), load it, visit every bottom tab and check for page errors. A save with a missing field must still open.
# Usage: STATE=/tmp/m4state.json [LIMIT=n] python3 tests/savefuzz.py
import os, json, sys
from concurrent.futures import ThreadPoolExecutor
from playwright.sync_api import sync_playwright
ST = json.load(open(os.environ.get('STATE', '/tmp/m4state.json'))); KEY = 'fangcity.save.v2'
base = json.loads(ST[KEY]); LIMIT = int(os.environ.get('LIMIT', '0'))
paths = [(k,) for k in base]
for k, v in base.items():
    if isinstance(v, dict): paths += [(k, kk) for kk in v][:25]
if LIMIT: paths = paths[:LIMIT]
def mutate(path):
    s = json.loads(json.dumps(base)); d = s
    for k in path[:-1]: d = d[k]
    del d[path[-1]]; return s
def run(chunk):
    bad = []
    with sync_playwright() as p:
        br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for path in chunk:
            ctx = br.new_context(viewport={'width': 844, 'height': 340}, is_mobile=True, has_touch=True); pg = ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)[:140]))
            st = dict(ST); st[KEY] = json.dumps(mutate(path))
            pg.add_init_script("if(!sessionStorage.seeded){sessionStorage.seeded=1;localStorage.clear();const s=%s;for(const k in s)localStorage.setItem(k,s[k]);}" % json.dumps(st))
            try:
                pg.goto('http://localhost:8765/?fast=1'); pg.wait_for_selector('#basecv', timeout=8000); pg.wait_for_timeout(500)
                if pg.locator('.overlay [data-act="closeModal"]').count(): pg.evaluate("document.querySelector('.overlay [data-act=\"closeModal\"]').click()")
                for tab in ('crew', 'missions', 'shop', 'base'):
                    pg.evaluate(f"document.querySelector('[data-act=\"nav\"][data-tab=\"{tab}\"]')&&document.querySelector('[data-act=\"nav\"][data-tab=\"{tab}\"]').click()"); pg.wait_for_timeout(250)
                pg.evaluate("document.querySelector('.nextop')&&document.querySelector('.nextop').click()"); pg.wait_for_timeout(500)
            except Exception as e: errs.append('boot: ' + str(e)[:100])
            if errs: bad.append(('/'.join(path), errs[:2]))
            ctx.close()
        br.close()
    return bad
N = 3; chunks = [paths[i::N] for i in range(N)]
with ThreadPoolExecutor(N) as ex: res = [b for r in ex.map(run, chunks) for b in r]
print('paths tried', len(paths), 'bad', len(res))
for b in res: print(b)
sys.exit(1 if res else 0)
