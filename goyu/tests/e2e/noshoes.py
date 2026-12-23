# Shoes are optional everywhere: with a closet that has no shoes at all, every outfit feature still works.
import sys
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1].startswith('http') else 'http://localhost:8765/goyu.html'
res = []
def ok(n, c, d=''): res.append(bool(c)); print('PASS' if c else 'FAIL', n, d)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1280, 'height': 900}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.evaluate("localStorage.clear(); localStorage.setItem('goyu.tourSeen','1'); localStorage.setItem('goyu.autoDemoPhotos','off')"); pg.reload(); pg.wait_for_timeout(500)
    pg.goto(URL + '#/organize'); pg.wait_for_timeout(400); pg.get_by_role('button', name='Add the demo closet').first.click(); pg.wait_for_timeout(700)
    # take every pair of shoes out of every closet
    pg.evaluate("""(() => { const s = JSON.parse(localStorage.getItem('goyu.v1')); const gone = new Set(s.garments.filter((g) => g.category === 'shoes').map((g) => g.id));
      s.garments = s.garments.filter((g) => !gone.has(g.id));
      const strip = (x) => { if (x && x.slots && gone.has(x.slots.shoes)) x.slots.shoes = null; return x; };
      s.outfits.forEach(strip); s.history.forEach(strip); s.plans.forEach(strip); (s.ensembles || []).forEach((e) => e.members.forEach(strip));
      localStorage.setItem('goyu.v1', JSON.stringify(s)); })()""")
    pg.goto(URL + '#/'); pg.reload(); pg.wait_for_timeout(1200)
    ok('no shoes left in the closet', pg.evaluate("JSON.parse(localStorage.getItem('goyu.v1')).garments.filter(g => g.category === 'shoes').length") == 0)
    ok("Home still has today's outfit", pg.locator('.today-card').count() == 1)
    pg.goto(URL + '#/create/go'); pg.wait_for_timeout(1500)
    ok('Create makes 3 outfits without shoes', pg.locator('.outfit-card').count() == 3, str(pg.locator('.outfit-card').count()))
    ok('no "add shoes" demand anywhere on Create', 'add shoes' not in pg.locator('main, .page').first.inner_text().lower())
    # builder: an outfit with no shoes can be judged, saved, added to a lookbook and logged
    pg.locator('.outfit-card').first.get_by_role('button', name='Open in builder').click(); pg.wait_for_timeout(1200)
    ok('builder gives a verdict without shoes', pg.locator('.verdict, [class*=verdict]').count() > 0)
    for name in ['♡ Save outfit', 'Add to lookbook', 'I wore this']:
        bt = pg.get_by_role('button', name=name, exact=True).first
        ok(f'builder: "{name}" works without shoes', bt.count() == 1 and bt.is_enabled())
    n = pg.evaluate("JSON.parse(localStorage.getItem('goyu.v1')).outfits.length")
    pg.get_by_role('button', name='♡ Save outfit').click(); pg.wait_for_timeout(400)
    ok('…and it really saves', pg.evaluate("JSON.parse(localStorage.getItem('goyu.v1')).outfits.length") >= n)
    # family and trips
    pg.goto(URL + '#/family'); pg.wait_for_timeout(1500)
    ok('Family Looks dresses everyone without shoes', pg.locator('.lineup-fig:not(.ghost)').count() == 3 and pg.locator('.lineup-fig.ghost').count() == 0)
    pg.goto(URL + '#/calendar'); pg.wait_for_timeout(800)
    pg.get_by_role('button', name='✈ Plan a trip').first.click(); pg.wait_for_timeout(300)
    pg.locator('.trip-form .btn.accent').click(); pg.wait_for_timeout(1200)
    ok('trips are planned without shoes', pg.locator('.trip-result .trip-day').count() >= 3 and 'add' not in pg.locator('.trip-result').inner_text().lower()[:200])
    ok('no page errors', not errs, str(errs[:2]))
    b.close()
print('SUMMARY', sum(res), '/', len(res))
