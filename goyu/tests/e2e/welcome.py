# First visit: a quiet welcome (no clothes), then a relaxing Home with drawn clothes and stars drifting in the margins.
from playwright.sync_api import sync_playwright
import json, os
URL = os.environ.get('GOYU_URL', 'http://localhost:8765/goyu.html')
res = []
def ok(n, c, d=''): res.append(bool(c)); print('PASS' if c else 'FAIL', n, d)
errors = []
garments = lambda pg: len(json.loads(pg.evaluate("localStorage.getItem('goyu.v1') || '{}'")).get('garments', []) or [])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for W, H, tag in [(1280, 860, 'desktop'), (390, 844, 'phone')]:
        c = b.new_context(viewport={'width': W, 'height': H}); pg = c.new_page()
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.route('**/js.puter.com/**', lambda r: r.fulfill(body='', content_type='text/javascript'))
        pg.goto(URL); pg.wait_for_timeout(1500)
        fw = pg.locator('.first-welcome')
        ok(f'[{tag}] a first visit opens with a welcome', fw.count() == 1 and 'Welcome' in fw.inner_text())
        ok(f'[{tag}] the welcome shows no clothes', fw.locator('.garment-svg, .garment-img').count() == 0)
        ok(f'[{tag}] it explains Goyu in three steps', fw.locator('.fw-steps li').count() == 3)
        ok(f'[{tag}] no morning clothes burst on top of it', pg.locator('.day-intro').count() == 0)
        ok(f'[{tag}] the closet is empty', garments(pg) == 0)
        ok(f'[{tag}] the welcome fits the screen width', pg.evaluate('document.documentElement.scrollWidth') <= W + 1)
        pg.get_by_role('button', name="Let's begin").click(); pg.wait_for_timeout(1200)
        ok(f'[{tag}] "Let\'s begin" opens Home', fw.count() == 0 and pg.locator('.home-start').count() == 1)
        ok(f'[{tag}] Home: a calm, solid color block, not a gradient', pg.evaluate("getComputedStyle(document.querySelector('.home-hero')).backgroundImage") == 'none' and pg.locator('.calm-sky').count() == 0)
        rail = pg.locator('.rail .rail-piece')
        ok(f'[{tag}] …with drawn clothes on a rail, swaying', rail.count() >= 4 and pg.evaluate("getComputedStyle(document.querySelector('.rail-hang')).animationName") == 'railSway', str(rail.count()))
        ok(f'[{tag}] …and twinkling stars', pg.locator('.rail .rail-star').count() >= 4)
        ok(f'[{tag}] the drawings are decoration only: the closet is still empty', garments(pg) == 0)
        ok(f'[{tag}] the drawings never cover the words or buttons', pg.evaluate("""() => {
            const words = [...document.querySelectorAll('.home-hero-copy h1, .home-hero-copy p, .home-hero-copy button, .home-hero-copy a')].map(e => e.getBoundingClientRect());
            return [...document.querySelectorAll('.rail-piece, .shelf-item')].every(e => { const r = e.getBoundingClientRect();
              return words.every(w => r.right < w.left || r.left > w.right || r.bottom < w.top || r.top > w.bottom); });
        }"""))
        ok(f'[{tag}] the add button is easy to click (nothing on top)', pg.evaluate("""() => { const b = document.querySelector('.start-go').getBoundingClientRect(); const e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!e.closest('.start-go'); }"""))
        pg.reload(); pg.wait_for_timeout(1200)
        ok(f'[{tag}] the welcome shows only once', pg.locator('.first-welcome').count() == 0)
        c.close()
    # "Show me around first" starts the tour; Escape works as "Let's begin"
    c = b.new_context(viewport={'width': 1280, 'height': 860}); pg = c.new_page()
    pg.route('**/js.puter.com/**', lambda r: r.fulfill(body='', content_type='text/javascript'))
    pg.goto(URL); pg.wait_for_timeout(1500)
    pg.get_by_role('button', name='Show me around first').click(); pg.wait_for_timeout(1400)
    ok('"Show me around first" starts the tour', pg.locator('.first-welcome').count() == 0 and pg.locator('[role=dialog]').count() >= 1)
    c.close()
    c = b.new_context(viewport={'width': 1280, 'height': 860}); pg = c.new_page()
    pg.route('**/js.puter.com/**', lambda r: r.fulfill(body='', content_type='text/javascript'))
    pg.goto(URL); pg.wait_for_timeout(1500); pg.keyboard.press('Escape'); pg.wait_for_timeout(900)
    ok('Escape closes the welcome', pg.locator('.first-welcome').count() == 0)
    # someone who already uses Goyu never sees it
    pg.evaluate("localStorage.clear(); localStorage.setItem('goyu.tourSeen','1')"); pg.reload(); pg.wait_for_timeout(1200)
    ok('people who have used Goyu before never see it', pg.locator('.first-welcome').count() == 0)
    pg.goto(URL + '#/organize'); pg.wait_for_timeout(400); pg.get_by_role('button', name='Add the demo closet').first.click(); pg.wait_for_timeout(500)
    pg.goto(URL + '#/'); pg.wait_for_timeout(1000)
    ok('the usual Home: the same calm block, its rail holding drawings of your own clothes', pg.locator('.home.calm .home-hero .rail-piece').count() >= 3 and pg.locator('.calm-sky').count() == 0)
    c.close()
    b.close()
ok('no page errors', not errors, str(errors[:2]))
print('SUMMARY', sum(res), '/', len(res))
