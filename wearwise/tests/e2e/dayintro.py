# Start-of-day greeting: hangers drop onto a clothes rail with the day's greeting; plays once a day, lifts away by itself, a tap skips it,
# never on shared links or with reduced motion. (Test browsers normally skip it; here we pretend to be a normal browser.)
import datetime, sys
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1].startswith('http') else 'http://localhost:8765/goyu.html'
res = []
def ok(n, c, d=''): res.append(bool(c)); print('PASS' if c else 'FAIL', n, d)
HUMAN = "Object.defineProperty(navigator, 'webdriver', { get: () => false })"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    def ctx(**kw):
        c = b.new_context(viewport={'width': 1280, 'height': 800}, **kw); c.add_init_script(HUMAN); return c, c.new_page()
    for label, hour, word in [('morning', 8, 'Good morning'), ('evening', 20, 'Good evening')]:
        c, pg = ctx(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.clock.set_fixed_time(datetime.datetime(2026, 12, 12, hour, 0, 0))
        pg.goto(URL + '#/home'); pg.wait_for_selector('.day-intro', timeout=4000)
        t = pg.locator('.day-greet').inner_text()
        ok(f'{label}: "{word}", four hangers on the rail', t == word and pg.locator('.day-hanger').count() == 4 and pg.locator('.day-rail').count() == 1, t)
        pg.wait_for_timeout(3900)
        ok(f'{label}: lifts away by itself (~3.3 s)', pg.locator('.day-intro').count() == 0 and not errs, str(errs))
        pg.reload(); pg.wait_for_timeout(600)
        ok(f'{label}: not again the same day', pg.locator('.day-intro').count() == 0)
        c.close()
    c, pg = ctx(); pg.clock.set_fixed_time(datetime.datetime(2026, 12, 12, 9, 0, 0)); pg.goto(URL); pg.wait_for_selector('.day-intro'); pg.wait_for_timeout(300)
    pg.locator('.day-intro').click(); pg.wait_for_timeout(900); ok('a tap skips it', pg.locator('.day-intro').count() == 0)
    pg.clock.set_fixed_time(datetime.datetime(2026, 12, 13, 7, 30, 0)); pg.reload(); pg.wait_for_timeout(500)
    ok('plays again the next day', pg.locator('.day-intro').count() > 0); c.close()
    c, pg = ctx(); pg.goto(URL + '#/share/abc'); pg.wait_for_timeout(600); ok('never on a shared lookbook link', pg.locator('.day-intro').count() == 0); c.close()
    c, pg = ctx(reduced_motion='reduce'); pg.goto(URL); pg.wait_for_timeout(600)
    ok('never with reduced motion', pg.locator('.day-intro').count() == 0 or not pg.locator('.day-intro').is_visible()); c.close()
    b.close()
print('SUMMARY', sum(res), '/', len(res))
