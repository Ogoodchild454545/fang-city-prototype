# First paint and "fonts ready" on a throttled phone-like connection (150 ms RTT, 1 MB/s), 3 runs, median.
import os, time, statistics
from playwright.sync_api import sync_playwright
URL = os.environ.get('BASE', 'http://localhost:8765/')
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    fcp, fr = [], []
    for i in range(3):
        ctx = br.new_context(viewport={'width': 844, 'height': 390}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = ctx.new_page(); cdp = ctx.new_cdp_session(pg); cdp.send('Network.enable')
        cdp.send('Network.emulateNetworkConditions', {'offline': False, 'latency': 150, 'downloadThroughput': 1_000_000, 'uploadThroughput': 500_000})
        pg.goto(URL + '?reset=1&fast=1'); pg.wait_for_selector('#basecv', timeout=60000)
        r = pg.evaluate("""async () => { await document.fonts.ready; await document.fonts.load('600 16px Oswald');
          const p = performance.getEntriesByName('first-contentful-paint')[0];
          const f = performance.getEntriesByType('resource').filter(e => /woff2/.test(e.name)).map(e => e.responseEnd);
          return { fcp: p ? Math.round(p.startTime) : -1, font: f.length ? Math.round(Math.max(...f)) : -1 }; }""")
        fcp.append(r['fcp']); fr.append(r['font']); ctx.close()
    print('fcp ms', fcp, 'median', statistics.median(fcp), '| fonts loaded ms', fr, 'median', statistics.median(fr))
    br.close()
