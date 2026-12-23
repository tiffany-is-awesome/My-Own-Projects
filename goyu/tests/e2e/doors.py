# Closet doors: open every time you come into Closet from another section, not when moving between the closet's
# own tabs, wait for the start-of-day greeting, never block clicks, and stay off with reduced motion.
import datetime, sys
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1].startswith('http') else 'http://localhost:8765/goyu.html'
HUMAN = "Object.defineProperty(navigator,'webdriver',{get:()=>false}); try { localStorage.setItem('goyu.welcomed','1'); localStorage.setItem('goyu.demoTools','1') } catch (e) {}"  # a returning visitor (the first-visit welcome is tested in welcome.py)
res = []
def ok(n, c, d=''): res.append(bool(c)); print('PASS' if c else 'FAIL', n, d)
doors = lambda pg: pg.locator('.closet-doors').count()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    # straight onto Closet at the start of the day: greeting first, then the doors
    c = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True); c.add_init_script(HUMAN); pg = c.new_page()
    pg.clock.set_fixed_time(datetime.datetime(2026, 12, 13, 8, 0, 0)); pg.goto(URL + '#/closet'); pg.wait_for_timeout(600)
    ok('waits while the start-of-day greeting is showing', pg.locator('.day-intro').count() == 1 and doors(pg) == 0)
    pg.wait_for_selector('.day-intro', state='detached', timeout=6000); pg.wait_for_timeout(300)
    ok('then the doors open', doors(pg) == 1)
    ok('the doors never block taps', pg.evaluate("getComputedStyle(document.querySelector('.closet-doors')).pointerEvents") == 'none')
    pg.wait_for_timeout(2400); ok('and go away by themselves', doors(pg) == 0)
    # moving around inside the closet: no doors
    pg.locator('.hub-sub .chip[href="#/insights"]').click(); pg.wait_for_timeout(300)
    pg.locator('.hub-sub .chip[href="#/closet"]').click(); pg.wait_for_timeout(300)
    ok('no doors when switching tabs inside the closet', doors(pg) == 0)
    pg.locator('.tabbar a[href="#/home"]').click(); pg.wait_for_timeout(300); pg.locator('.tabbar a[href="#/closet"]').click(); pg.wait_for_timeout(300)
    ok('doors open again when coming back from Home', doors(pg) == 1)
    pg.wait_for_timeout(2500)
    pg.locator('.tabbar a[href="#/travel"]').click(); pg.wait_for_timeout(300); pg.locator('.tabbar a[href="#/closet"]').click(); pg.wait_for_timeout(300)
    ok('…and from Travel', doors(pg) == 1)
    c.close()
    # computer, top menu
    c = b.new_context(viewport={'width': 1280, 'height': 800}); c.add_init_script(HUMAN); pg = c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL + '#/home'); pg.evaluate("localStorage.setItem('goyu.dayIntro', `${new Date().getFullYear()}-${new Date().getMonth()+1}-${new Date().getDate()}`)"); pg.reload(); pg.wait_for_timeout(500)
    pg.locator('.nav a[href="#/closet"]').click(); pg.wait_for_timeout(300)
    ok('computer: doors open from the top menu', doors(pg) == 1 and not errs, str(errs)); c.close()
    # reduced motion
    c = b.new_context(viewport={'width': 1280, 'height': 800}, reduced_motion='reduce'); c.add_init_script(HUMAN); pg = c.new_page()
    pg.goto(URL + '#/home'); pg.wait_for_timeout(500); pg.goto(URL + '#/closet'); pg.wait_for_timeout(400)
    ok('nothing with reduced motion', doors(pg) == 0); c.close()
    b.close()
print('SUMMARY', sum(res), '/', len(res))
