# Tap animations: each kind of control gets its own little move (hop, spin, turn, flip, pop, squish, jump),
# links still navigate, and nothing moves when the device asks for reduced motion.
import sys
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1].startswith('http') else 'http://localhost:8765/goyu.html'
res = []
def ok(n, c, d=''): res.append(bool(c)); print('PASS' if c else 'FAIL', n, d)
MOVED = "(sel) => { const e = document.querySelector(sel); return e && e.dataset.wiggled && e.getAnimations().some(a => a.id === 'wiggle') ? e.dataset.wiggled : null; }"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    _nc = b.new_context
    def _ctx(**kw):  # a returning visitor (the first-visit welcome is tested in welcome.py)
        c = _nc(**kw); c.add_init_script("try { localStorage.setItem('goyu.welcomed','1') } catch (e) {}"); return c
    b.new_context = _ctx
    # phone: tab bar
    c = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True); pg = c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL + '#/home'); pg.wait_for_timeout(800)
    pg.locator('.tabbar a[href="#/closet"]').click(); m = pg.evaluate(MOVED, '.tabbar a[href="#/closet"] svg')
    pg.wait_for_timeout(300); ok('phone: tapping a tab-bar icon makes it hop, and still opens the page', m == 'hop' and '#/closet' in pg.url, f'{m} {pg.url[-10:]}')
    pg.locator('.tabbar a.create').click(); m = pg.evaluate(MOVED, '.tabbar a.create svg'); ok('phone: the + spins', m == 'spin', str(m))
    pg.wait_for_timeout(1300); ok('phone: animations finish and leave nothing behind', pg.evaluate("document.querySelector('.tabbar a.create svg').getAnimations().length") == 0 and not errs, str(errs))
    c.close()
    # computer
    c = b.new_context(viewport={'width': 1280, 'height': 800}); pg = c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL + '#/organize'); pg.wait_for_timeout(800); pg.get_by_role('button', name='Add the demo closet').first.click(); pg.wait_for_timeout(500)
    pg.goto(URL + '#/closet'); pg.wait_for_timeout(900)
    pg.locator('.hub-sub .chip').nth(1).click(); pg.wait_for_timeout(400)
    ok('chip pops (even on the redrawn chip)', pg.evaluate("document.querySelector('.hub-sub .chip[href=\"#/insights\"]').dataset.wiggled") == 'pop')
    pg.goto(URL + '#/closet'); pg.wait_for_timeout(700)
    pg.locator('.member').first.click(); ok('avatar jumps', pg.evaluate(MOVED, '.member .avatar-badge') == 'jump')
    pg.locator('.icon-link').click(); ok('settings gear turns', pg.evaluate(MOVED, '.icon-link svg') == 'turn')
    pg.locator('.logo').click(); ok('logo flips', pg.evaluate(MOVED, '.logo-word') == 'flip')
    box = pg.locator('.nav a[href="#/travel"]').bounding_box(); pg.mouse.move(box['x'] + 10, box['y'] + 10); pg.mouse.down()
    ok('the move starts on the press itself, before letting go', pg.evaluate("document.querySelector('.nav a[href=\"#/travel\"]').getAnimations().length") == 1); pg.mouse.up()
    pg.wait_for_timeout(1000); pg.locator('.nav a').nth(2).click(); ok('top menu link pops', pg.evaluate(MOVED, '.nav a:nth-child(3)') == 'pop')
    pg.goto(URL + '#/closet'); pg.wait_for_timeout(800); btn = pg.locator('.btn:not(.heart-btn):visible').first
    btn.evaluate("e => e.addEventListener('click', ev => ev.preventDefault(), { once: true })"); btn.click()
    ok('buttons squish', btn.evaluate("e => e.dataset.wiggled") == 'squish')
    ok('no page errors', not errs, str(errs)); c.close()
    # reduced motion
    c = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, reduced_motion='reduce'); pg = c.new_page()
    pg.goto(URL + '#/home'); pg.wait_for_timeout(800); pg.locator('.tabbar a[href="#/closet"]').click()
    ok('nothing moves with reduced motion', pg.evaluate("document.querySelector('.tabbar a[href=\"#/closet\"] svg').dataset.wiggled") is None); c.close()
    b.close()
print('SUMMARY', sum(res), '/', len(res))
