# Family Looks: the whole family together (mannequins sized by height / AI photo), one review of how they look
# together, tap a person to change just their outfit and how they wear it, back to the family, save and reopen.
# Age and height on family members; each member's closet shows their latest outfit on a mannequin.
import sys
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1].startswith('http') else 'http://localhost:8765/goyu.html'
res = []
def ok(n, c, d=''): res.append(bool(c)); print('PASS' if c else 'FAIL', n, d)
H = "() => [...document.querySelectorAll('.family-result .lineup-stage svg > g')].map(g => +g.getAttribute('transform').match(/scale\\(([\\d.]+)/)[1])"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    c = b.new_context(viewport={'width': 1280, 'height': 900}); pg = c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.evaluate("localStorage.clear(); localStorage.setItem('goyu.tourSeen','1'); localStorage.setItem('goyu.autoDemoPhotos','off')"); pg.reload(); pg.wait_for_timeout(500)
    pg.goto(URL + '#/organize'); pg.wait_for_timeout(500); pg.get_by_role('button', name='Add the demo closet').first.click(); pg.wait_for_timeout(600)

    # age and height: family profiles are edited in Settings
    pg.goto(URL + '#/settings'); pg.wait_for_timeout(400)
    pg.get_by_role('button', name="Open Dad's profile").click(); pg.wait_for_timeout(300)
    ok("tapping a person opens their profile", pg.locator('.profile-card').count() == 1 and "Dad's profile" in pg.locator('.profile-modal').inner_text())
    fig0 = pg.locator('.profile-figure svg').inner_html()
    pg.get_by_label('Height of Dad in cm (optional)').fill('188'); pg.wait_for_timeout(250)
    ok("the profile's mannequin resizes as the height changes", pg.locator('.profile-figure svg').inner_html() != fig0 and '188 cm' in pg.locator('.profile-figure').inner_text())
    pg.locator('.profile-modal .modal-close, .profile-modal [aria-label="Close"]').first.click(); pg.wait_for_timeout(250)
    pg.get_by_role('button', name="Open Mia's profile").click(); pg.wait_for_timeout(300)
    pg.get_by_label('Age of Mia (optional)').fill('6'); pg.wait_for_timeout(200)
    pg.locator('.profile-modal .modal-close, .profile-modal [aria-label="Close"]').first.click(); pg.wait_for_timeout(250)
    prof = pg.evaluate("JSON.parse(localStorage.getItem('goyu.v1')).profiles.map(p => [p.name, p.kind, p.age ?? null, p.height ?? null])")
    ok('age and height saved; age under 13 makes a child', ['Dad', 'adult', None, 188] in prof and ['Mia', 'child', 6, None] in prof, str(prof))

    # the family look
    pg.goto(URL + '#/family'); pg.wait_for_timeout(500); pg.wait_for_timeout(1500)
    ok('everyone shown together on mannequins', pg.locator('.family-result .lineup-fig:not(.ghost)').count() == 3)
    s = pg.evaluate(H)
    ok('mannequins sized by height (Dad 188 cm tallest, Mia 6 years smallest)', s[1] > s[0] > s[2], str(s))
    ok('one review of how the family looks together', pg.locator('.family-review .verdict-label').inner_text().lower() in ('great together', 'goes well together', 'could go together better'))

    # change one person, then back to the family
    DAD = """() => document.querySelector(`.family-result .lineup-fig[aria-label="Change Dad's outfit"]`).dataset.pieces"""
    before = pg.evaluate(DAD)
    pg.get_by_role('button', name="Change Dad's outfit").click(); pg.wait_for_timeout(400)
    m = pg.locator('.modal')
    ok('tapping a person opens just their outfit', m.count() == 1 and "Dad's outfit" in m.locator('h2, h3').first.inner_text())
    m.locator('.slot-row').nth(0).locator('.slot-opt').last.click(); pg.wait_for_timeout(200)
    ok('their outfit changes on the spot', m.locator('.slot-row').nth(0).locator('.slot-opt.on').count() == 1)
    m.get_by_role('button', name='Suggest something else for Dad').click(); pg.wait_for_timeout(300)
    if m.locator('.styling-row').count():
        m.locator('.styling-row').first.locator('.chip').nth(1).click(); pg.wait_for_timeout(150)
    ok('"how it\'s worn" choices offered', m.locator('.styling-row').count() >= 1, str(m.locator('.styling-row').all_inner_texts()))
    m.get_by_role('button', name='← Back to the family').click(); pg.wait_for_timeout(400)
    after = pg.evaluate(DAD)
    ok('back to the family, with Dad\'s new outfit in the line-up', pg.locator('.modal').count() == 0 and before != after)

    # rolled sleeve drawn
    pg.get_by_role('button', name="Change Me's outfit").click() if pg.get_by_role('button', name="Change Me's outfit").count() else None
    m = pg.locator('.modal'); m.locator('.slot-row').nth(0).locator('.slot-opt').nth(2).click(); pg.wait_for_timeout(150)
    for lab in ('Jacket or coat', 'Over the top'):   # no jacket or layer over the shirt, so its own sleeves show
        row = m.locator('.slot-row').filter(has_text=lab)
        if row.count() and row.get_by_role('button', name='None', exact=True).count(): row.get_by_role('button', name='None', exact=True).click(); pg.wait_for_timeout(150)
    p0 = m.locator('.member-editor-look svg').inner_html()
    m.get_by_role('button', name='Right rolled up', exact=True).click(); pg.wait_for_timeout(150)
    ok('a rolled sleeve is drawn on the mannequin', m.locator('.member-editor-look svg').inner_html() != p0)
    # how it's worn changes this one member's rating
    SC = "() => [...document.querySelectorAll('.modal .worn-effects li, .modal .verdict')].map(e => e.textContent).join('|')"
    rows = m.locator('.styling-row'); scores = {pg.evaluate(SC)}
    for i in range(rows.count()):
        for j in range(rows.nth(i).locator('.chip').count()):
            rows.nth(i).locator('.chip').nth(j).click(); pg.wait_for_timeout(120); scores.add(pg.evaluate(SC))
    ok("this member's rating changes with how it's worn, and says why", len(scores) >= 2 and pg.locator('.modal .worn-effects li').count() + sum('↑' in x or '↓' in x for x in scores) > 0, str(list(scores)[:3]))
    m.get_by_role('button', name='← Back to the family').click(); pg.wait_for_timeout(300)

    ok('mannequins are faceless and drawn to fit (no photos pasted on)', pg.locator('.family-result .stage-photo-piece').count() == 0)
    # AI photo tab (the AI itself needs Puter, which this test can't reach)
    pg.get_by_role('tab', name='✦ AI photo').click(); pg.wait_for_timeout(200)
    ok('AI photo option offered, no faces promised', pg.get_by_role('button', name='Make an AI photo of the family').count() == 1 and 'no faces' in pg.locator('.family-ai').inner_text())
    pg.get_by_role('tab', name='Mannequins').click()

    # save, reopen
    pg.get_by_role('button', name='♡ Save family look').click(); pg.wait_for_timeout(300)
    e = pg.evaluate("JSON.parse(localStorage.getItem('goyu.v1')).ensembles[0]")
    ok('saved with everyone\'s outfit and styling', len(e['members']) == 3 and any(m.get('styling') for m in e['members']), str([m.get('styling') for m in e['members']]))
    pg.goto(URL + '#/family/saved'); pg.reload(); pg.wait_for_timeout(700)
    ok('saved family looks have their own tab', pg.locator('.family-tabs .chip.on').inner_text().startswith('Saved family looks') and pg.locator('.ensemble').count() >= 1)
    pg.locator('.ensemble').first.get_by_role('button', name='Open').click(); pg.wait_for_timeout(600)
    ok('a saved family look reopens for more changes', pg.locator('.family-result .lineup-fig:not(.ghost)').count() == 3 and pg.get_by_role('button', name='✓ Saved').count() == 1)

    # each member's mannequin in their closet
    pg.goto(URL + '#/closet'); pg.wait_for_timeout(700)
    ok("your closet shows your mannequin with your latest outfit", pg.locator('.latest-look svg').count() == 1 and 'Latest saved outfit' in pg.locator('.latest-look').inner_text().replace('\n', ' ').title().replace('Latest Saved Outfit', 'Latest saved outfit'))
    pg.locator('.member', has_text='Mia').first.click(); pg.wait_for_timeout(600)
    ok("Mia's closet shows her own mannequin", "Mia" in pg.locator('.latest-look').inner_text())
    ok('no page errors', not errs, str(errs))
    c.close()

    # effortless start: a brand-new user sees mannequins straight away, adds people and clothes without leaving
    c = b.new_context(viewport={'width': 1280, 'height': 900}); pg = c.new_page()
    pg.goto(URL); pg.evaluate("localStorage.clear(); localStorage.setItem('goyu.tourSeen','1')"); pg.reload(); pg.wait_for_timeout(400)
    pg.goto(URL + '#/family'); pg.wait_for_timeout(700)
    ok('new user: their own mannequin straight away, with "Add your clothes" (no extra "+ Add someone" figure)', pg.get_by_role('button', name='Add your clothes').count() == 1 and pg.get_by_role('button', name='+ Add someone').count() == 0)
    pg.get_by_role('button', name='Change who & where').click(); pg.wait_for_timeout(200)
    ok('no "+ Edit family" circle; a line points to Settings', pg.locator('.member.add').count() == 0 and pg.locator('a[href="#/settings"]', has_text='Settings').count() >= 1)
    pg.locator('.family-form a[href="#/settings"], a[href="#/settings"]:has-text("Settings")').first.click(); pg.wait_for_timeout(600)
    ok('…which opens the family profiles', '#/settings' in pg.url and pg.locator('#profiles').count() == 1, pg.url)
    pg.locator('.profile-add input').first.fill('Ana'); pg.locator('.profile-add').get_by_role('button').first.click(); pg.wait_for_timeout(300)
    pg.goto(URL + '#/family'); pg.wait_for_timeout(700)
    pg.get_by_role('button', name="Add Ana's clothes").click(); pg.wait_for_timeout(300)
    pg.get_by_role('button', name='Add without a photo').click(); pg.wait_for_timeout(200)
    pg.locator('.item-form select').nth(0).select_option('dress'); pg.get_by_role('button', name='Add to closet').click(); pg.wait_for_timeout(800)
    ok('…Ana is dressed on the spot, still on Family Looks', '#/family' in pg.url and pg.locator('.lineup-fig[aria-label="Change Ana\'s outfit"]').count() == 1)
    if pg.get_by_role('button', name='Change who & where').count(): pg.get_by_role('button', name='Change who & where').click(); pg.wait_for_timeout(200)
    pg.goto(URL + '#/settings'); pg.wait_for_timeout(400)
    pg.get_by_role('button', name="Open Ana's profile").click(); pg.wait_for_timeout(300)
    pg.get_by_label('Name of Ana').fill('Anna'); pg.wait_for_timeout(200)
    ok('rename a family member', 'Anna' in pg.evaluate("JSON.parse(localStorage.getItem('goyu.v1')).profiles.map(p => p.name)"))
    card = pg.locator('.profile-modal')
    card.get_by_role('button', name='Remove Anna').click(); pg.wait_for_timeout(150); card.get_by_role('button', name='Delete Anna and their clothes?').click(); pg.wait_for_timeout(300)
    ok('remove a family member (after confirming)', 'Anna' not in pg.evaluate("JSON.parse(localStorage.getItem('goyu.v1')).profiles.map(p => p.name)"))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    c.close()

    # phone
    c = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True); pg = c.new_page()
    pg.goto(URL); pg.evaluate("localStorage.clear(); localStorage.setItem('goyu.tourSeen','1')"); pg.reload(); pg.wait_for_timeout(400)
    pg.goto(URL + '#/organize'); pg.wait_for_timeout(400); pg.get_by_role('button', name='Add the demo closet').first.click(); pg.wait_for_timeout(500)
    pg.goto(URL + '#/family'); pg.wait_for_timeout(400); pg.wait_for_timeout(1200)
    ok('phone: the line-up fits without sideways scrolling of the page', pg.evaluate('document.documentElement.scrollWidth') <= 391)
    c.close()
    b.close()
print('SUMMARY', sum(res), '/', len(res))
