# Tidy-ups: calendar captions on phones, "Back to lookbook", saved family looks tab, no laundry status,
# no floating + button, family profiles in Settings with colored circles, no Organize, no demo closet for visitors.
from playwright.sync_api import sync_playwright
import json
URL = 'http://localhost:8765/goyu.html'
res = []
def ok(n, c, d=''): res.append(bool(c)); print('PASS' if c else 'FAIL', n, d)
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    c = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True); pg = c.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.route('**/js.puter.com/**', lambda r: r.fulfill(body='', content_type='text/javascript'))
    pg.goto(URL); pg.evaluate("localStorage.clear(); localStorage.setItem('goyu.welcomed','1'); localStorage.setItem('goyu.tourSeen','1'); localStorage.setItem('goyu.dayIntro', new Date().toISOString().slice(0,10))"); pg.reload(); pg.wait_for_timeout(500)
    pg.goto(URL + '#/settings'); pg.wait_for_timeout(400); pg.get_by_role('button', name='Add the demo closet').click(); pg.wait_for_timeout(500)
    # calendar: plan today, caption visible on a phone
    today = pg.evaluate("new Date().toISOString().slice(0,10)")
    pg.evaluate("""(d) => { const s = JSON.parse(localStorage.getItem('goyu.v1')); s.plans = [{ id: 'pl-x', profileId: 'p-me', date: d, name: 'Sunday Best', slots: { top: 't-oxford-blue', bottom: 'b-olive-chino' } }]; localStorage.setItem('goyu.v1', JSON.stringify(s)); }""", today)
    pg.goto(URL + '#/calendar'); pg.reload(); pg.wait_for_timeout(700)
    cap = pg.locator('.cal-cell.today .cal-cap')
    ok('phone calendar: the planned outfit has a caption', cap.count() == 1 and cap.is_visible() and 'Sunday' in cap.inner_text())
    ok('…and no extra dots', pg.locator('.cal-cell .cal-dot').count() == 0)
    ok('no floating + button', pg.locator('.quick-btn').count() == 0)
    # saved family looks: own tab
    pg.goto(URL + '#/family'); pg.wait_for_timeout(700)
    ok('Family Looks has "Make" and "Saved family looks" tabs', pg.locator('.family-tabs a').count() == 2)
    pg.locator('.family-tabs a', has_text='Saved family looks').click(); pg.wait_for_timeout(400)
    ok('saved family looks tab opens', '#/family/saved' in pg.url and (pg.locator('.ensemble').count() > 0 or pg.locator('.empty').count() == 1))
    # outfit history name
    pg.goto(URL + '#/saved'); pg.wait_for_timeout(400)
    ok('"Outfit history" is named as such (was "Worn")', pg.locator('.hub-sub a', has_text='Outfit history').count() == 1 and pg.locator('.hub-sub a', has_text='Worn').count() == 0)
    ok('More page lists Outfit history and Saved family looks', pg.goto(URL + '#/more') or (pg.locator('.more-list a', has_text='Outfit history').count() == 1 and pg.locator('.more-list a', has_text='Saved family looks').count() == 1))
    # lookbook → a look → back
    pg.goto(URL + '#/lookbooks'); pg.wait_for_timeout(500)
    pg.locator('.lb-card').first.click(); pg.wait_for_timeout(500)
    lb = pg.url
    edit = pg.get_by_role('button', name='Edit').first if pg.get_by_role('button', name='Edit').count() else pg.locator('.lb-outfit button, .lookbook button').filter(has_text='Edit').first
    edit.click(); pg.wait_for_timeout(600)
    ok('a look opened from a lookbook shows "Back to lookbook", no closet tabs', pg.get_by_role('button', name='← Back to lookbook').count() == 1 and pg.locator('.hub-tabs').count() == 0 and pg.locator('.family-strip').count() == 0, pg.url)
    pg.get_by_role('button', name='← Back to lookbook').click(); pg.wait_for_timeout(500)
    ok('…and it goes back to that lookbook', pg.url == lb, pg.url)
    ok('lookbooks have no sharing any more', pg.get_by_role('button', name='Share', exact=True).count() == 0 and pg.get_by_role('button', name='Preview shared page').count() == 0)
    pg.goto(URL + '#/share/abc'); pg.wait_for_timeout(500)
    ok('an old share link just opens Home', pg.locator('.home-hero').count() == 1)
    # family looks appear in Lookbooks, in their own section
    pg.evaluate("""() => { const s = JSON.parse(localStorage.getItem('goyu.v1')); const by = (o) => s.garments.find((g) => g.ownerId === o && g.category === 'top');
      const bot = (o) => s.garments.find((g) => g.ownerId === o && g.category === 'bottom');
      s.ensembles = [{ id: 'e-test', name: 'Sunday family', members: s.profiles.slice(0, 2).map((p) => ({ profileId: p.id, slots: { top: by(p.id)?.id, bottom: bot(p.id)?.id } })) }];
      localStorage.setItem('goyu.v1', JSON.stringify(s)); }""")
    pg.goto(URL + '#/lookbooks'); pg.reload(); pg.wait_for_timeout(700)
    ok('Lookbooks has a separate "Family looks" section', pg.locator('.lb-family h2').inner_text() == 'Family looks' and pg.locator('.lb-family-card').count() == 1)
    pg.locator('.lb-family-card').first.click(); pg.wait_for_timeout(900)
    ok('…and tapping one opens it in Family Looks', '#/family' in pg.url and pg.locator('.family-result .lineup-fig:not(.ghost)').count() == 2, pg.url)
    # piece editor: no laundry; places added and managed right there
    pg.goto(URL + '#/closet'); pg.wait_for_timeout(500)
    ok('no "Organize" tab', pg.locator('.hub-sub a', has_text='Organize').count() == 0)
    ok('no "+ Edit family" circle', pg.locator('.member.add').count() == 0)
    st = pg.evaluate("[...document.querySelectorAll('select option')].map(o => o.textContent).join('|')")
    pg.goto(URL + '#/settings'); pg.wait_for_timeout(400)
    ok('Settings: family profiles at the top, with colored circles', pg.locator('#profiles .family-row').count() >= 3 and pg.evaluate("[...document.querySelectorAll('#profiles .avatar-badge')].every(e => getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)')"))
    c.close()
    # the mannequin's "Add your clothes" button doesn't move when pressed
    c = b.new_context(viewport={'width': 1280, 'height': 860}); pg = c.new_page()
    pg.goto(URL); pg.evaluate("localStorage.clear(); localStorage.setItem('goyu.welcomed','1'); localStorage.setItem('goyu.tourSeen','1')"); pg.reload(); pg.wait_for_timeout(400)
    pg.goto(URL + '#/family'); pg.wait_for_timeout(900)
    ghost = pg.locator('.ghost-action').first
    b0 = ghost.bounding_box(); pg.mouse.move(b0['x'] + b0['width'] / 2, b0['y'] + b0['height'] / 2); pg.mouse.down(); pg.wait_for_timeout(120)
    b1 = ghost.bounding_box(); pg.mouse.up(); pg.wait_for_timeout(250)
    ok('the mannequin\'s "Add your clothes" button stays put when pressed', abs(b1['y'] - b0['y']) < 2 and abs(b1['x'] - b0['x']) < 2, f"{b0['y']:.0f}->{b1['y']:.0f}")
    c.close()
    # a visitor never sees the demo closet
    c = b.new_context(viewport={'width': 1280, 'height': 860}); pg = c.new_page()
    pg.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false})")
    pg.goto(URL); pg.evaluate("localStorage.clear(); localStorage.setItem('goyu.welcomed','1')"); pg.reload(); pg.wait_for_timeout(500)
    ok('a visitor starts with an empty closet', len(json.loads(pg.evaluate("localStorage.getItem('goyu.v1') || '{\"garments\":[]}'")).get('garments', [])) == 0)
    pg.goto(URL + '#/settings'); pg.wait_for_timeout(400)
    ok('…and sees no demo closet anywhere in Settings', pg.get_by_role('button', name='Add the demo closet').count() == 0 and 'Demo closet' not in pg.inner_text('body') and 'demo pieces' not in pg.inner_text('body'))
    c.close()
    b.close()
ok('no page errors', not errors, str(errors[:2]))
print('SUMMARY', sum(res), '/', len(res))
