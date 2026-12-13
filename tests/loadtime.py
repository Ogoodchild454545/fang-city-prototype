# Cold-load time to the hideout on a throttled phone-like connection (150 ms RTT, 8 Mbps), 3 runs, median.
import os, time, statistics
from playwright.sync_api import sync_playwright
URL = os.environ.get('BASE', 'http://localhost:8765/')
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ts = []
    for i in range(3):
        ctx = br.new_context(viewport={'width': 844, 'height': 390}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = ctx.new_page(); cdp = ctx.new_cdp_session(pg); cdp.send('Network.enable')
        cdp.send('Network.emulateNetworkConditions', {'offline': False, 'latency': 150, 'downloadThroughput': 1_000_000, 'uploadThroughput': 500_000})
        t0 = time.time(); pg.goto(URL + '?reset=1&fast=1'); pg.wait_for_selector('#basecv', timeout=60000); ts.append(round((time.time() - t0) * 1000)); ctx.close()
    print('load ms', ts, 'median', statistics.median(ts))
    br.close()
