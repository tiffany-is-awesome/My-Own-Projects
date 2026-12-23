# Layering: a vest or a sweater worn over the top, in the builder, saved outfits and Family Looks.
from playwright.sync_api import sync_playwright
import json
URL = 'http://localhost:8765/goyu.html'
res = []
def ok(n, c, d=''): res.append(bool(c)); print('PASS' if c else 'FAIL', n, d)
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    c = b.new_context(viewport={'width': 1280, 'height': 1000}); pg = c.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.route('**/js.puter.com/**', lambda r: r.fulfill(body='', content_type='text/javascript'))
    pg.goto(URL); pg.evaluate("localStorage.clear(); localStorage.setItem('goyu.tourSeen','1'); localStorage.setItem('goyu.dayIntro', new Date().toISOString().slice(0,10))"); pg.reload(); pg.wait_for_timeout(400)
    pg.goto(URL + '#/organize'); pg.wait_for_timeout(400); pg.get_by_role('button', name='Add the demo closet').first.click(); pg.wait_for_timeout(600)
    pg.goto(URL + '#/builder'); pg.wait_for_timeout(500)
    slot = lambda name: pg.locator('.slots .slot').filter(has_text=name)
    def choose(name, item):
        if slot(name).get_attribute('aria-expanded') != 'true': slot(name).click(); pg.wait_for_timeout(200)
        pg.locator('.picker .pick').filter(has_text=item).first.click(); pg.wait_for_timeout(300)
    ok('no layer slot before there is a top', slot('Layer').count() == 0)
    choose('Top', 'Oxford Button-Down Shirt')
    ok('a "Layer (vest, sweater)" slot appears once there is a top', slot('Layer').count() == 1)
    slot('Layer').click(); pg.wait_for_timeout(200)
    names = pg.locator('.picker .pick').all_inner_texts()
    ok('the layer picker offers the vest and the sweaters', any('Sweater Vest' in n for n in names) and any('Crew Sweater' in n for n in names), str(names))
    ok('…but not shirts or tees', not any('Oxford' in n or 'T-Shirt' in n for n in names))
    pg.locator('.picker .pick').filter(has_text='Merino Sweater Vest').click(); pg.wait_for_timeout(200)
    choose('Bottom', 'Chino')
    ok('the flat-lay shows the shirt, the vest over it, and the bottom', pg.locator('.stage .stage-item').count() == 3)
    ok('the verdict knows about the layer', pg.evaluate("document.body.innerText.toLowerCase().includes('sweater vest')"))
    pg.get_by_role('tab', name='Mannequin').click(); pg.wait_for_timeout(400)
    ok('drawn on the mannequin', pg.locator('.stage svg.stage-layer').count() == 1)
    # swap the top for a sweater: a vest can't go over a sweater, so it comes off
    choose('Top', 'Souffle Yarn Crew Sweater')
    st = json.loads(pg.evaluate("localStorage.getItem('goyu.v1')"))
    ok('a vest comes off when the top becomes a sweater', st['draft']['slots'].get('mid') is None, str(st['draft']['slots']))
    # back to the shirt, sweater over it, and save
    choose('Top', 'Oxford Button-Down Shirt')
    choose('Layer', 'Souffle Yarn Crew Sweater')
    rows = pg.locator('.styling-row').all_inner_texts()
    ok('sleeve choices are for the sweater on top', any('Souffle Yarn Crew Sweater' in r and 'pushed up' in r for r in rows), str(rows))
    pg.locator('input[aria-label="Look name"]').fill('Layered test'); pg.get_by_role('button', name='♡ Save outfit').first.click(); pg.wait_for_timeout(400)
    st = json.loads(pg.evaluate("localStorage.getItem('goyu.v1')"))
    saved = [o for o in st['outfits'] if o['name'] == 'Layered test']
    ok('the saved outfit keeps its layer', saved and saved[0]['slots'].get('mid') == 't-rust-knit', str(saved[:1]))
    c.close()
    b.close()
ok('no page errors', not errors, str(errors[:2]))
print('SUMMARY', sum(res), '/', len(res))
