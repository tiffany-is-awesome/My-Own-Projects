# Closet / Travel / Family Looks layout: old addresses land in the right place, name badges switch whose closet it is,
# "+ Family" adds a member with an empty closet of their own.
import sys
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1].startswith('http') else 'http://localhost:8765/goyu.html'
res = []
def ok(n, c, d=''): res.append(bool(c)); print('PASS' if c else 'FAIL', n, d)
EXPECT = {  # address → (top menu item, tab, sub-section)
  'closet': ('Closet', 'Clothes', 'All clothes'), 'insights': ('Closet', 'Clothes', 'Insights'),
  'saved': ('Closet', 'Outfits', 'Saved'), 'builder': ('Closet', 'Outfits', 'Builder'), 'inspiration': ('Closet', 'Outfits', 'Inspiration'),
  'history': ('Closet', 'Outfits', 'Outfit'), 'calendar': ('Travel', 'Calendar', None), 'lookbooks': ('Travel', 'Lookbooks', None), 'travel': ('Travel', 'Calendar', None),
}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1280, 'height': 900}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:150]))
    pg.goto(URL); pg.wait_for_timeout(400)
    pg.evaluate("() => { localStorage.clear(); localStorage.setItem('goyu.autoDemoPhotos','off'); localStorage.setItem('goyu.tourSeen','1'); sessionStorage.setItem('goyu.doorsPlayed','1'); }")
    pg.reload(); pg.wait_for_timeout(500)
    pg.goto(URL + '#/organize'); pg.wait_for_timeout(400); pg.get_by_role('button', name='Add the demo closet').click(); pg.wait_for_timeout(600)
    bad = []
    for route, (menu, tab, sub) in EXPECT.items():
        pg.goto(URL + '#/' + route); pg.wait_for_timeout(500)
        m = pg.locator('.nav a.active').inner_text().strip()
        t = pg.locator('.hub-tab.on').inner_text().split('\n')[0].strip().lower()
        s = pg.locator('.hub-sub a.on').inner_text().split(' ')[0] if sub else None
        if m != menu or t != tab.lower() or (sub and not pg.locator('.hub-sub a.on').inner_text().startswith(sub)): bad.append((route, m, t, s))
    ok('every old address opens the right place (menu, tab, section)', not bad, str(bad))
    pg.goto(URL + '#/organize'); pg.wait_for_timeout(400)
    ok('the old Organize address opens Settings (family profiles live there now)', pg.locator('#profiles').count() == 1)
    ok('Clothes has no Organize tab any more', pg.goto(URL + '#/closet') or pg.locator('.hub-sub a', has_text='Organize').count() == 0)
    ok('top menu: Home, Closet, Create an Outfit, Family Looks, Travel', [x.strip() for x in pg.locator('.nav a').all_inner_texts()] == ['Home', 'Closet', 'Create an Outfit', 'Family Looks', 'Travel'])
    # badges switch whose closet it is
    pg.goto(URL + '#/closet'); pg.wait_for_timeout(400)
    pg.locator('.family-strip .member', has_text='Mia').click(); pg.wait_for_timeout(400)
    txt = pg.locator('.grid').inner_text()
    ok("tapping Mia's badge shows Mia's Closet with only her clothes", "Mia's Closet" in pg.locator('h1').inner_text() and 'Mary Janes' in txt and 'Trench' not in txt)
    pg.goto(URL + '#/calendar'); pg.wait_for_timeout(400)
    ok("Travel follows the same person (Mia's Travel)", "Mia's Travel" in pg.locator('h1').inner_text())
    # + Family adds a member
    pg.goto(URL + '#/closet'); pg.wait_for_timeout(300)
    ok('no "+ Edit family" circle in the closet (family is managed in Settings)', pg.locator('.family-strip .member.add').count() == 0)
    pg.goto(URL + '#/settings'); pg.wait_for_timeout(500)
    pg.get_by_label('New member name').fill('Grandma'); pg.locator('#profiles').get_by_role('button', name='Add member').click(); pg.wait_for_timeout(400)
    pg.goto(URL + '#/closet'); pg.wait_for_timeout(400)
    ok('"+ Family" adds Grandma with her own empty closet', "Grandma's Closet" in pg.locator('h1').inner_text() and pg.locator('.family-strip .member', has_text='Grandma').count() == 1 and pg.locator('.grid .card').count() == 0)
    # Family Looks: badges to pick who's going
    pg.goto(URL + '#/family'); pg.wait_for_timeout(400)
    ok('Family Looks: mannequins straight away, review below', pg.locator('.family-result .lineup-fig:not(.ghost)').count() >= 2 and pg.locator('.family-review').count() == 1)
    pg.get_by_role('button', name='Change who & where').click(); pg.wait_for_timeout(200)
    picks = pg.locator('.family-form .member[aria-pressed]')
    ok('Family Looks: everyone is a big badge to tap', picks.count() == 4)
    pg.locator('.family-form .member', has_text='Grandma').click(); pg.wait_for_timeout(200)
    pg.wait_for_timeout(1500)
    ok('Family Looks: dresses the 3 picked (Grandma left out)', pg.locator('.family-result .lineup-fig:not(.ghost)').count() == 3)
    pg.goto(URL + '#/closet'); pg.wait_for_timeout(300); pg.locator('.family-strip .member', has_text='Me').first.click(); pg.wait_for_timeout(300)
    pg.goto(URL + '#/home'); pg.wait_for_timeout(400)
    ok('Home: big "Dress the whole family" banner', pg.locator('.family-banner').is_visible() and 'Grandma' in pg.locator('.family-banner').inner_text())
    ok('no page errors', not errs, str(errs))
    # sub-tab chips (links) keep their label vertically centred
    c = b.new_context(viewport={'width': 390, 'height': 800}); q = c.new_page(); q.goto(URL + '#/closet'); q.wait_for_timeout(900)
    gaps = q.evaluate('''() => [...document.querySelectorAll('.hub-sub .chip')].map(e => { const r = e.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(e);
      const t = g.getBoundingClientRect(); return Math.abs((t.top - r.top) - (r.bottom - t.bottom)); })''')
    ok('sub-tab labels centred in their pills', gaps and max(gaps) <= 2, str(gaps)); c.close()
    # first-time welcome page on phones: nothing makes the page wider than the screen (the hero glow once did)
    widths = []
    for w in (360, 390, 414):
        c = b.new_context(viewport={'width': w, 'height': 844}, is_mobile=True, has_touch=True); q = c.new_page()
        q.goto(URL); q.wait_for_timeout(900); widths.append((w, q.evaluate('innerWidth'))); c.close()
    ok('first-time welcome page fits phones (360/390/414)', all(a == b2 for a, b2 in widths), str(widths))
    b.close()
print('SUMMARY', sum(res), '/', len(res))
