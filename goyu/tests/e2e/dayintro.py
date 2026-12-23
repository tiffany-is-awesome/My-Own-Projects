# Start-of-day greeting: big clothes, style words and stars of different sizes burst from the centre and fill a pure white
# screen except the middle with the words; rearranged each day; plays once a day, lifts away by itself, a tap skips it,
# never on shared links or with reduced motion. (Test browsers normally skip it; here we pretend to be a normal browser.)
import datetime, io, sys
from PIL import Image
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1].startswith('http') else 'http://localhost:8765/goyu.html'
res = []
def ok(n, c, d=''): res.append(bool(c)); print('PASS' if c else 'FAIL', n, d)
HUMAN = "Object.defineProperty(navigator, 'webdriver', { get: () => false }); try { localStorage.setItem('goyu.welcomed','1'); localStorage.setItem('goyu.demoTools','1') } catch (e) {}"  # a returning visitor (the first-visit welcome is tested in welcome.py)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    def ctx(**kw):
        c = b.new_context(viewport={'width': 1280, 'height': 800}, **kw); c.add_init_script(HUMAN); return c, c.new_page()
    for label, hour, word in [('morning', 8, 'Good morning'), ('evening', 20, 'Good evening')]:
        c, pg = ctx(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.clock.set_fixed_time(datetime.datetime(2026, 12, 12, hour, 0, 0))
        pg.goto(URL + '#/home'); pg.wait_for_selector('.day-intro', timeout=4000)
        t = pg.locator('.day-greet').inner_text()
        sizes = set(pg.eval_on_selector_all('.day-star', 'els => els.map(e => e.style.width)'))
        ok(f'{label}: "{word}", clothes, style words and stars of different sizes', t == word and pg.locator('.day-cloth').count() >= 7 and pg.locator('.day-word').count() >= 3 and len(sizes) >= 3, f'{t}, star sizes {sorted(sizes)}')
        pg.wait_for_timeout(3900)
        ok(f'{label}: lifts away by itself (~3.3 s)', pg.locator('.day-intro').count() == 0 and not errs, str(errs))
        pg.reload(); pg.wait_for_timeout(600)
        ok(f'{label}: not again the same day', pg.locator('.day-intro').count() == 0)
        c.close()
    c, pg = ctx(); pg.clock.set_fixed_time(datetime.datetime(2026, 12, 12, 9, 0, 0)); pg.goto(URL); pg.wait_for_selector('.day-intro'); pg.wait_for_timeout(300)
    pg.locator('.day-intro').click(); pg.wait_for_timeout(900); ok('a tap skips it', pg.locator('.day-intro').count() == 0)
    pg.clock.set_fixed_time(datetime.datetime(2026, 12, 13, 7, 30, 0)); pg.reload(); pg.wait_for_timeout(500)
    ok('plays again the next day', pg.locator('.day-intro').count() > 0); c.close()
    # rearranged each day, same all day; clothes on screen and clear of the greeting (computer and phone)
    def mix(day, hour, w=1280, h=800, mob=False):
        c = b.new_context(viewport={'width': w, 'height': h}, is_mobile=mob, has_touch=mob); c.add_init_script(HUMAN); q = c.new_page()
        q.clock.set_fixed_time(datetime.datetime(2026, 12, day, hour, 0, 0)); q.goto(URL); q.wait_for_selector('.day-intro')
        q.evaluate('document.getAnimations().forEach(a => { a.pause(); a.currentTime = 1600; })'); q.wait_for_timeout(100)
        m = q.get_attribute('.day-intro', 'data-mix'); bg = q.evaluate("getComputedStyle(document.querySelector('.day-intro')).backgroundColor")
        box = q.evaluate('''() => { const tx = (sel) => { const rg = document.createRange(); rg.selectNodeContents(document.querySelector(sel)); return rg.getBoundingClientRect(); };
          const g = tx('.day-greet'), l = tx('.day-line'); return { l: Math.min(g.left, l.left), r: Math.max(g.right, l.right), t: g.top, b: l.bottom }; }''')
        bad = q.evaluate('''(box) => [...document.querySelectorAll('.day-cloth path')].filter(p => { const r = p.getBoundingClientRect();
            return r.left < box.r && r.right > box.l && r.top < box.b && r.bottom > box.t; }).map(p => p.closest('.day-cloth').dataset.kind)''', box)
        im = Image.open(io.BytesIO(q.screenshot())).convert('RGB'); px = im.load(); white = tot = 0
        for y in range(0, im.height, 4):
            for x in range(0, im.width, 4):
                if box['l'] - 50 < x < box['r'] + 50 and box['t'] - 70 < y < box['b'] + 70: continue  # the middle
                tot += 1; white += px[x, y] == (255, 255, 255)
        c.close(); return m, bg, bad, round(white / tot, 2)
    a1, bg, bad1, w1 = mix(12, 8); a2 = mix(12, 15)[0]; a3 = mix(13, 8)[0]
    ok('pure white background', bg == 'rgb(255, 255, 255)', bg)
    ok('same burst all day, rearranged the next day', a1 == a2 and a1 != a3, f'{a1[:40]}… / {a3[:40]}…')
    runs = [(bad1, w1)] + [mix(d, 8, 390, 844, True)[2:] for d in range(12, 19)] + [mix(d, 8, 360, 640, True)[2:] for d in (12, 14)] + [mix(d, 8, 1440, 900)[2:] for d in (15, 16)]
    ok('no clothes over the greeting (11 screens/days)', all(not x for x, _ in runs), str([x for x, _ in runs]))
    ok('clothes fill the screen outside the middle (white < 45%)', all(f < 0.45 for _, f in runs), str([f for _, f in runs]))
    c, pg = ctx(); pg.goto(URL + '#/share/abc'); pg.wait_for_timeout(600); ok('never on a shared lookbook link', pg.locator('.day-intro').count() == 0); c.close()
    c, pg = ctx(reduced_motion='reduce'); pg.goto(URL); pg.wait_for_timeout(600)
    ok('never with reduced motion', pg.locator('.day-intro').count() == 0 or not pg.locator('.day-intro').is_visible()); c.close()
    b.close()
print('SUMMARY', sum(res), '/', len(res))
