# Accidental duplicates: the same photo added twice is skipped (with "Add it anyway"), the same outfit or family look
# saved twice is kept once, and the same outfit logged twice on one day counts once. Hand-added pieces are never skipped.
import sys
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1].startswith('http') else 'http://localhost:8765/goyu.html'
PHOTO = '/tmp/goyu-e2e/photo-normal.jpg'
res = []
def ok(n, c, d=''): res.append(bool(c)); print('PASS' if c else 'FAIL', n, d)
ST = lambda pg, k: pg.evaluate(f"(JSON.parse(localStorage.getItem('goyu.v1')).{k} || []).length")
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    c = b.new_context(viewport={'width': 1280, 'height': 900}); pg = c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.evaluate("localStorage.clear(); localStorage.setItem('goyu.tourSeen','1'); localStorage.setItem('goyu.autoDemoPhotos','off')"); pg.reload(); pg.wait_for_timeout(500)

    def add_photo():
        pg.goto(URL + '#/closet'); pg.wait_for_timeout(400)
        pg.get_by_role('button', name='+ Add clothes').first.click()
        pg.locator('input[type=file][multiple]').set_input_files([PHOTO])
        pg.wait_for_selector('.review, .confirm', timeout=60000); pg.wait_for_timeout(400)
        pg.get_by_role('button', name='Add to closet').click(); pg.wait_for_timeout(1200)

    add_photo()
    ok('first photo added', ST(pg, 'garments') == 1)
    add_photo()
    ok('the same photo again is skipped, and says so', ST(pg, 'garments') == 1 and 'Skipped 1 piece already in the closet' in pg.locator('.toast').inner_text(), pg.locator('.toast').inner_text() if pg.locator('.toast').count() else '')
    pg.get_by_role('button', name='Add it anyway').click(); pg.wait_for_timeout(600)
    ok('"Add it anyway" adds it after all', ST(pg, 'garments') == 2)

    # hand-added twins are fine
    for _ in range(2):
        pg.get_by_role('button', name='+ Add clothes').first.click(); pg.get_by_role('button', name='Add without a photo').click(); pg.wait_for_timeout(200)
        pg.get_by_role('button', name='Add to closet').click(); pg.wait_for_timeout(400)
    ok('two identical pieces added by hand are both kept', ST(pg, 'garments') == 4)

    # outfits: save twice, log twice (a fresh closet with the demo pieces)
    pg.goto(URL); pg.evaluate("localStorage.clear(); localStorage.setItem('goyu.tourSeen','1'); localStorage.setItem('goyu.autoDemoPhotos','off')"); pg.reload(); pg.wait_for_timeout(500)
    pg.goto(URL + '#/organize'); pg.wait_for_timeout(400); pg.get_by_role('button', name='Add the demo closet').first.click(); pg.wait_for_timeout(600)
    pg.goto(URL + '#/create/go'); pg.wait_for_selector('.outfit-card', timeout=20000); pg.wait_for_timeout(500)
    before = ST(pg, 'outfits')
    pg.locator('.outfit-card').first.locator('.heart-btn').click(); pg.wait_for_timeout(300)
    pg.reload(); pg.wait_for_selector('.outfit-card', timeout=20000); pg.wait_for_timeout(500)
    again = pg.locator('.outfit-card').first.locator('.heart-btn')
    ok('after a reload, that outfit already shows as Saved', again.is_disabled() and 'saved' in again.inner_text().lower(), again.inner_text())
    ok('the same outfit is kept once', ST(pg, 'outfits') == before + 1, f'{before} → {ST(pg, "outfits")}')
    # the builder saves through the store, which also refuses the copy
    pg.locator('.outfit-card').first.get_by_role('button', name='Open in builder').click(); pg.wait_for_timeout(600)
    n = ST(pg, 'outfits')
    pg.get_by_role('button', name='♡ Save outfit').click(); pg.wait_for_timeout(400)
    ok('saving the same pieces again from the builder adds no copy, and says so', ST(pg, 'outfits') == n and 'Already in Saved Outfits' in pg.locator('.toast').inner_text(), f'{n} → {ST(pg, "outfits")}')
    pg.goto(URL + '#/create/go'); pg.wait_for_selector('.outfit-card', timeout=20000); pg.wait_for_timeout(500)
    h0 = ST(pg, 'history')
    pg.locator('.outfit-card').first.get_by_role('button', name='I wore this').click(); pg.wait_for_timeout(300)
    pg.reload(); pg.wait_for_selector('.outfit-card', timeout=20000); pg.wait_for_timeout(500)
    w = pg.locator('.outfit-card').first.get_by_role('button', name='✓ Logged today')
    ok('after a reload, it shows as already logged today', w.count() == 1 and w.is_disabled())
    ok('the same outfit logged today counts once', ST(pg, 'history') == h0 + 1, f'{h0} → {ST(pg, "history")}')

    # family looks
    pg.goto(URL + '#/family'); pg.wait_for_timeout(1500)
    pg.get_by_role('button', name='♡ Save family look').click(); pg.wait_for_timeout(300)
    pg.reload(); pg.wait_for_timeout(1500)
    pg.get_by_role('button', name='♡ Save family look').click(); pg.wait_for_timeout(300)
    ok('the same family look saved twice is kept once', ST(pg, 'ensembles') == 1, str(ST(pg, 'ensembles')))
    ok('no page errors', not errs, str(errs))
    b.close()
print('SUMMARY', sum(res), '/', len(res))
