# Easier everyday use: details filled in automatically, optional details really optional, the verdict first with
# reasons and scores folded away, and the most common actions one tap away from any page.
import sys
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1].startswith('http') else 'http://localhost:8765/goyu.html'
res = []
def ok(n, c, d=''): res.append(bool(c)); print('PASS' if c else 'FAIL', n, d)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    c = b.new_context(viewport={'width': 1280, 'height': 860}); pg = c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.evaluate("localStorage.clear(); localStorage.setItem('goyu.tourSeen','1'); localStorage.setItem('goyu.autoDemoPhotos','off')"); pg.reload(); pg.wait_for_timeout(600)

    # 1. add a piece by hand from the Travel page, without leaving it, typing nothing
    pg.goto(URL + '#/travel'); pg.wait_for_timeout(500)
    pg.locator('.quick-btn').click(); pg.wait_for_timeout(200)
    ok('quick actions: four common actions', pg.locator('.quick-item').count() == 4, str(pg.locator('.quick-item').all_inner_texts()))
    pg.get_by_role('menuitem', name='Add clothes').click(); pg.wait_for_timeout(300)
    ok('"Add clothes" opens right here (no trip to the closet)', pg.locator('.modal').count() == 1 and '#/travel' in pg.url, pg.url)
    pg.get_by_role('button', name='Add without a photo').click(); pg.wait_for_timeout(300)
    ok('only the essentials show; more details are folded away', pg.locator('.more-details').count() == 1 and not pg.locator('.more-details').evaluate('e => e.open') and not pg.get_by_text('Where it\'s kept').is_visible())
    ok('name is optional and filled in from color + type', pg.locator('.item-form input[aria-label="Name"]').input_value() == 'Black T-Shirt')
    pg.locator('.item-form select').nth(0).select_option('outer'); pg.locator('.item-form select').nth(1).select_option('coat'); pg.wait_for_timeout(200)
    summ = pg.locator('.more-details > summary').inner_text()
    ok('changing the type refills the details (coat: wool, warm, autumn/winter)', pg.locator('.item-form input[aria-label="Name"]').input_value() == 'Black Coat' and 'Wool blend' in summ and 'Autumn, Winter' in summ, summ)
    pg.locator('.more-details > summary').click(); pg.wait_for_timeout(200)
    pg.locator('.item-form input[placeholder="cotton, wool, denim…"]').fill('Cashmere')
    pg.locator('.item-form select').nth(1).select_option('trench'); pg.wait_for_timeout(200)
    ok('something typed by hand is kept when the type changes', pg.locator('.item-form input[placeholder="cotton, wool, denim…"]').input_value() == 'Cashmere' and pg.locator('.item-form input[aria-label="Name"]').input_value() == 'Black Trench Coat')
    ok('nothing is required: Add is enabled', pg.get_by_role('button', name='Add to closet').is_enabled())
    pg.get_by_role('button', name='Add to closet').click(); pg.wait_for_timeout(500)
    ok('added, still on Travel', '#/travel' in pg.url and pg.locator('.modal').count() == 0, pg.url)
    g = pg.evaluate("JSON.parse(localStorage.getItem('goyu.v1')).garments[0]")
    ok('saved with everything filled in', g['name'] == 'Black Trench Coat' and g['material'] == 'Cashmere' and g['water'] == 4 and g['occasions'] and g['seasons'], str({k: g.get(k) for k in ('name', 'material', 'water', 'seasons', 'occasions')}))

    # 2. outfit feedback: verdict first, reasoning and scores folded
    pg.goto(URL + '#/organize'); pg.wait_for_timeout(500)
    if pg.get_by_role('button', name='Add the demo closet').count(): pg.get_by_role('button', name='Add the demo closet').first.click(); pg.wait_for_timeout(500)
    pg.goto(URL + '#/create/go'); pg.wait_for_selector('.outfit-card', timeout=20000); pg.wait_for_timeout(500)
    card = pg.locator('.outfit-card').first
    ok('feedback off by default: verdict only, no reasons or score numbers', card.locator('.verdict').first.is_visible() and pg.locator('details.score-details, .score-ring').count() == 0)
    pg.goto(URL + '#/settings'); pg.wait_for_timeout(500)
    pg.get_by_label('Show reasons and detailed scores under outfits').check(); pg.wait_for_timeout(300)
    ok('Settings switch is saved', pg.evaluate("localStorage.getItem('goyu.showFeedback')") == 'on')
    pg.goto(URL + '#/create/go'); pg.wait_for_selector('.outfit-card', timeout=20000); pg.wait_for_timeout(500)
    card = pg.locator('.outfit-card').first
    ok('switched on: reasons and scores appear, folded under the verdict', card.locator('details.score-details').count() == 1 and not card.locator('p.why').is_visible())
    card.locator('details.score-details > summary').click(); pg.wait_for_timeout(200)
    ok('…and open with a tap', card.locator('p.why').is_visible() and card.locator('.mini-bar').count() >= 4)
    ok('quick button not shown on Create (it has its own buttons)', pg.locator('.quick-btn').count() == 0)
    card.get_by_role('button', name='Open in builder').click(); pg.wait_for_timeout(800)
    ok('builder: verdict first, detailed scores folded', pg.get_by_role('heading', name='Verdict').is_visible() and not pg.locator('.pillar').first.is_visible())
    pg.goto(URL + '#/settings'); pg.wait_for_timeout(400); pg.get_by_label('Show reasons and detailed scores under outfits').uncheck(); pg.wait_for_timeout(200)
    pg.goto(URL + '#/builder'); pg.wait_for_timeout(700)
    ok('switched off again: builder shows the verdict without the scores section', pg.get_by_role('heading', name='Verdict').is_visible() and pg.locator('details.score-details').count() == 0)

    # 3. the quick menu jumps straight to the page
    pg.locator('.quick-btn').click(); pg.get_by_role('menuitem', name='Plan a day').click(); pg.wait_for_timeout(500)
    ok('quick menu: Plan a day opens the calendar', '#/calendar' in pg.url, pg.url)
    pg.locator('.quick-btn').click(); pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    ok('Escape closes the menu', pg.locator('.quick-menu').count() == 0)
    pg.goto(URL + '#/settings'); pg.wait_for_timeout(800)
    ok('no floating Feedback tab; feedback lives in Settings', pg.locator('.sfb-btn').count() == 0 and pg.get_by_role('button', name='Send feedback').count() == 1)
    pg.get_by_role('button', name='Send feedback').click(); pg.wait_for_timeout(400)
    ok('Send feedback opens the feedback form (not sent in this test)', pg.locator('.sfb-bg').count() == 1)
    pg.keyboard.press('Escape'); pg.locator('.sfb-bg [data-x]').first.click() if pg.locator('.sfb-bg [data-x]').count() else None
    ok('no page errors', not errs, str(errs))
    c.close()

    # 4. phone: the button sits above the tab bar
    c = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True); pg = c.new_page()
    pg.goto(URL + '#/home'); pg.wait_for_timeout(700)
    q = pg.locator('.quick-btn').bounding_box(); t = pg.locator('.tabbar').bounding_box()
    ok('phone: quick button sits above the tab bar', q['y'] + q['height'] <= t['y'], f'{q} {t}')
    c.close()
    b.close()
print('SUMMARY', sum(res), '/', len(res))
