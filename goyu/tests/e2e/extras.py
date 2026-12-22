# Packing list (family trip, kept ticks), "haven't worn in a while" nudge, and today's weather.
# NOTE: Open-Meteo is faked with page.route here (this test machine can't reach it). This checks Goyu's side only;
# it is not a live test of the weather service.
import sys, json
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1].startswith('http') else 'http://localhost:8765/goyu.html'
res = []
def ok(n, c, d=''): res.append(bool(c)); print('PASS' if c else 'FAIL', n, d)
GEO = {'results': [{'name': 'Baguio', 'country_code': 'PH', 'latitude': 16.4023, 'longitude': 120.596}]}
FC = {'current': {'temperature_2m': 17}, 'daily': {'temperature_2m_max': [20], 'temperature_2m_min': [13], 'precipitation_probability_max': [80]}}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    c = b.new_context(viewport={'width': 1280, 'height': 900}); pg = c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    asked = []
    pg.route('**/geocoding-api.open-meteo.com/**', lambda r: (asked.append(r.request.url), r.fulfill(status=200, content_type='application/json', body=json.dumps(GEO))))
    pg.route('**/api.open-meteo.com/**', lambda r: (asked.append(r.request.url), r.fulfill(status=200, content_type='application/json', body=json.dumps(FC))))
    pg.goto(URL); pg.evaluate("localStorage.clear(); localStorage.setItem('goyu.tourSeen','1'); localStorage.setItem('goyu.autoDemoPhotos','off')"); pg.reload(); pg.wait_for_timeout(500)
    pg.goto(URL + '#/organize'); pg.wait_for_timeout(400); pg.get_by_role('button', name='Add the demo closet').first.click(); pg.wait_for_timeout(600)

    # ── weather
    pg.goto(URL + '#/create'); pg.wait_for_timeout(1200)
    if pg.get_by_role('button', name='Change').count(): pg.get_by_role('button', name='Change').first.click(); pg.wait_for_timeout(300)
    pg.get_by_role('button', name="📍 Use today's weather").click()
    pg.get_by_label('Your city').fill('Baguio'); pg.get_by_role('button', name='Get weather').click(); pg.wait_for_timeout(800)
    chip = pg.locator('.live-chip.on')
    ok('city → today\'s weather chip, picked', chip.count() == 1 and '18°C' in chip.inner_text() and 'rain likely' in chip.inner_text(), chip.inner_text() if chip.count() else '')
    ok('only the city name and rounded coordinates were sent', any('name=Baguio' in u for u in asked) and any('latitude=16.4&longitude=120.6' in u for u in asked), str(asked))
    pg.locator('.create-go .btn.accent').click(); pg.wait_for_selector('.outfit-card', timeout=20000); pg.wait_for_timeout(500)
    ok('outfits are made for the real weather', 'Rainy 18°C' in pg.locator('.ctx-summary').inner_text(), pg.locator('.ctx-summary').inner_text())
    pg.goto(URL + '#/family'); pg.wait_for_timeout(1500)
    ok('the family page starts with today\'s weather too', '18°C' in pg.locator('body').inner_text())
    pg.route('**/api.open-meteo.com/**', lambda r: r.fulfill(status=503, body='down'))
    pg.evaluate("localStorage.removeItem('goyu.weather')")
    pg.goto(URL + '#/create'); pg.reload(); pg.wait_for_timeout(1200)
    if pg.get_by_role('button', name='Change').count(): pg.get_by_role('button', name='Change').first.click(); pg.wait_for_timeout(300)
    pg.get_by_role('button', name="📍 Use today's weather").click(); pg.get_by_label('Your city').fill('Baguio'); pg.get_by_role('button', name='Get weather').click(); pg.wait_for_timeout(800)
    ok('weather service down → says so honestly, no made-up weather', "Couldn't reach the weather service" in pg.locator('.live-err').inner_text() and pg.locator('.live-chip.on').count() == 0)

    # ── nudge: log an outfit worn 60 days ago, then check it's suggested
    pg.evaluate("""(() => { const s = JSON.parse(localStorage.getItem('goyu.v1')); const me = s.activeProfile;
      const mine = s.garments.filter(g => g.ownerId === me && g.category === 'top');
      const d = new Date(Date.now() - 60*86400000).toISOString().slice(0,10);
      s.history = mine.map((g, i) => ({ id: 'w'+i, profileId: me, date: d, slots: { top: g.id } }));
      localStorage.setItem('goyu.v1', JSON.stringify(s)); localStorage.removeItem('goyu.nudge'); })()""")
    pg.goto(URL + '#/create'); pg.reload(); pg.wait_for_timeout(1200)
    n = pg.locator('.nudge')
    ok("Create shows a \"haven't worn in a while\" piece", n.count() == 1 and ('days ago' in n.inner_text() or 'worn it yet' in n.inner_text()), n.inner_text().replace('\n', ' ') if n.count() else '')
    pg.goto(URL + '#/closet'); pg.wait_for_timeout(800)
    ok('the closet shows it too', pg.locator('.nudge').count() == 1)
    pg.locator('.nudge').get_by_role('button', name='Style it').click(); pg.wait_for_timeout(1200)
    ok('"Style it" opens Style me with that piece', '#/style/' in pg.url)
    pg.goto(URL + '#/closet'); pg.wait_for_timeout(600)
    pg.locator('.nudge').get_by_role('button', name='Not today').click(); pg.wait_for_timeout(200)
    pg.reload(); pg.wait_for_timeout(800)
    ok('"Not today" hides it for the rest of the day', pg.locator('.nudge').count() == 0)

    # ── family trip + packing list
    pg.goto(URL + '#/calendar'); pg.wait_for_timeout(800)
    if pg.get_by_role('button', name='✈ Plan a trip').count() == 0:
        pg.goto(URL + '#/travel'); pg.wait_for_timeout(800)
    pg.get_by_role('button', name='✈ Plan a trip').first.click(); pg.wait_for_timeout(300)
    pg.get_by_placeholder('e.g. Baguio weekend').fill('Family Baguio')
    whos = pg.get_by_role('group', name="Who's going").get_by_role('button')
    names = whos.all_inner_texts()
    for i in range(whos.count()):
        if whos.nth(i).get_attribute('aria-pressed') != 'true': whos.nth(i).click()
    pg.locator('.trip-form .btn.accent').click(); pg.wait_for_timeout(1500)
    people = pg.locator('.trip-result .pack-who').count()
    ok('a family trip makes one packing list, by person', people >= 2, f'{people} people: {names}')
    ok('pieces are grouped by kind', pg.locator('.trip-result .pack-kind').count() >= 4)
    ids = pg.locator('.trip-result .packing li').count()
    pg.locator('.trip-result .packing input').first.check(); pg.wait_for_timeout(100)
    ok('ticking updates "X of Y packed"', f'1 of {ids} packed' in pg.locator('.trip-result .pack-progress').inner_text(), pg.locator('.trip-result .pack-progress').inner_text())
    pg.get_by_role('button', name='Add to calendar').click(); pg.wait_for_timeout(800)
    ok('saved for each person', pg.evaluate("JSON.parse(localStorage.getItem('goyu.v1')).trips.filter(t => t.name === 'Family Baguio').length") == people)
    card = pg.locator('.trip-card', has_text='Family Baguio').first
    card.get_by_role('button', name='Packing list').click(); pg.wait_for_timeout(300)
    ok('the tick made while planning is kept', f'1 of {ids} packed' in card.locator('.pack-progress').inner_text())
    card.locator('.packing input').nth(1).check(); pg.wait_for_timeout(200)
    pg.reload(); pg.wait_for_timeout(1000)
    card = pg.locator('.trip-card', has_text='Family Baguio').first
    card.get_by_role('button', name='Packing list').click(); pg.wait_for_timeout(300)
    ok('ticks survive a reload', f'2 of {ids} packed' in card.locator('.pack-progress').inner_text(), card.locator('.pack-progress').inner_text())
    card.get_by_role('button', name='Clear ticks').click(); pg.wait_for_timeout(200)
    ok('"Clear ticks" unticks everything', f'0 of {ids} packed' in card.locator('.pack-progress').inner_text())
    pg.set_viewport_size({'width': 390, 'height': 844}); pg.wait_for_timeout(300)
    pg.screenshot(path='/tmp/goyu-e2e/extras-phone.png', full_page=True)
    ok('no page errors', not errs, str(errs[:2]))
    b.close()
print('SUMMARY', sum(res), '/', len(res))
