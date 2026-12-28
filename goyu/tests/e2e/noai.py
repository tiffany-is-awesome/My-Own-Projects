# Goyu uses no AI service: it is styled by its own rulebook and a little on-device brain.
# This checks, in a real browser, that no AI is offered, nothing is sent to an AI (even when signed in),
# the Settings page explains the rulebook and the little brain, and the little brain really learns.
# The sign-in server is a fake (SIMULATED); everything else is the real page.
import json, time, base64, re
from playwright.sync_api import sync_playwright
URL = 'http://localhost:8765/goyu.html'
res = []
def ok(n, c, d=''): res.append(bool(c)); print('PASS' if c else 'FAIL', n, d)
UID = '22222222-2222-2222-2222-222222222222'
def b64(o): return base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip('=')
exp = int(time.time()) + 3600
TOKEN = b64({'alg': 'HS256', 'typ': 'JWT'}) + '.' + b64({'sub': UID, 'exp': exp, 'role': 'authenticated', 'email': 'me@example.com'}) + '.sig'
USER = {'id': UID, 'email': 'me@example.com', 'aud': 'authenticated', 'role': 'authenticated', 'user_metadata': {}, 'app_metadata': {}, 'created_at': '2026-01-01T00:00:00Z'}
SESSION = {'access_token': TOKEN, 'refresh_token': 'r', 'expires_at': exp, 'expires_in': 3600, 'token_type': 'bearer', 'user': USER}
SEEN = {'ai': 0}
AI_HOSTS = re.compile(r'goyu-ai|anthropic|puter|openai|generativelanguage|huggingface', re.I)

def supabase(route, request):
    p = request.url.split('supabase.co', 1)[1]
    if '/functions/v1/' in p: SEEN['ai'] += 1; return route.fulfill(status=500, body='')
    if '/auth/v1/' in p:
        if p.split('?')[0].endswith('/logout'): return route.fulfill(status=204, body='')
        return route.fulfill(status=200, content_type='application/json', body=json.dumps(USER if p.split('?')[0].endswith('/user') else SESSION))
    if '/storage/v1/object/list/' in p: return route.fulfill(status=200, content_type='application/json', body='[]')
    if request.method in ('GET', 'HEAD'): return route.fulfill(status=200, content_type='application/json', headers={'content-range': '0-0/0'}, body='[]')
    row = {'user_id': UID, 'data': json.loads(request.post_data or '{}').get('data', {}), 'updated_at': time.strftime('%Y-%m-%dT%H:%M:%S+00:00', time.gmtime())}
    return route.fulfill(status=201, content_type='application/json', body=json.dumps([row]))

BANNED = re.compile(r'\bClaude\b|AI stylist|Puter|Gemini|Ask the AI', re.I)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    c = b.new_context(viewport={'width': 1280, 'height': 900}); pg = c.new_page()
    errors = []; pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('request', lambda r: SEEN.__setitem__('ai', SEEN['ai'] + 1) if AI_HOSTS.search(r.url) else None)
    pg.route('**/*.supabase.co/**', supabase)
    pg.goto(URL); pg.evaluate("() => { localStorage.clear(); localStorage.setItem('goyu.welcomed','1'); localStorage.setItem('goyu.tourSeen','1'); localStorage.setItem('goyu.demoTools','1') }"); pg.reload(); pg.wait_for_timeout(800)
    pg.goto(URL + '#/settings'); pg.wait_for_timeout(300); pg.get_by_role('button', name='Add the demo closet').click(); pg.wait_for_timeout(500)
    for signed in (False, True):
        if signed: pg.evaluate("s => localStorage.setItem('goyu.auth', s)", json.dumps(SESSION)); pg.reload(); pg.wait_for_timeout(1500)
        who = 'signed in' if signed else 'signed out'
        hits = []
        for route in ['#/home', '#/closet', '#/create', '#/builder', '#/family', '#/inspiration', '#/settings', '#/history', '#/calendar']:
            pg.goto(URL + route); pg.wait_for_timeout(700)
            m = BANNED.search(pg.inner_text('body'))
            if m: hits.append(f'{route}: {m.group(0)}')
        ok(f'{who}: no page offers or mentions an AI service', not hits, '; '.join(hits[:3]))
        ok(f'{who}: no AI badge', pg.locator('.ai-status').count() == 0)
        pg.goto(URL + '#/create'); pg.wait_for_timeout(600)
        ok(f'{who}: Create says the rulebook builds the outfits', "Goyu's rulebook builds the outfits" in pg.inner_text('body'))
        pg.locator('[data-tour="create-go"]').first.click(); pg.wait_for_timeout(2200)
        ok(f'{who}: outfits come, from the rulebook', pg.locator('.outfit-card').count() > 0)
    ok('nothing was ever sent to an AI service', SEEN['ai'] == 0, str(SEEN['ai']))
    # Settings: how Goyu styles
    pg.goto(URL + '#/settings'); pg.wait_for_timeout(500)
    sec = pg.locator('#how-goyu-styles')
    ok('Settings has "How Goyu styles", free and on the device', sec.count() == 1 and 'without any AI service' in sec.inner_text())
    n = int(re.search(r'\((\d+) stylist rules', sec.inner_text()).group(1))
    ok('the rulebook is elaborate (45+ rules)', n >= 45, str(n))
    ok('the little brain is still listening on a new closet', 'Still listening' in sec.inner_text())
    sec.get_by_role('button', name=re.compile('weather', re.I)).click(); pg.wait_for_timeout(200)
    ok('a chapter opens and lists its rules in plain words', sec.locator('.rulebook-body li').count() >= 4 and 'rain' in sec.locator('.rulebook-body').inner_text().lower())
    # teach the little brain: wear navy five times, rated 5
    pg.evaluate("""() => { const s = JSON.parse(localStorage.getItem('goyu.v1'));
      const g = s.garments; const tops = g.filter(x => x.category === 'top'); const bot = g.find(x => x.category === 'bottom');
      const fav = tops[0]; const col = fav.colors[0].name; fav.demo = false; bot.demo = false; // as if she added these herself
      for (let i = 0; i < 6; i++) s.history.unshift({ id: 'w' + i, profileId: s.activeProfile, date: '2026-12-0' + (i + 1), createdAt: Date.now() - 1e5 + i, slots: { top: fav.id, bottom: bot.id }, rating: 5 });
      localStorage.setItem('goyu.v1', JSON.stringify(s)); window.__fav = col; return col; }""")
    pg.reload(); pg.wait_for_timeout(1200)
    pg.goto(URL + '#/settings'); pg.wait_for_timeout(500)
    t = pg.locator('#how-goyu-styles').inner_text()
    ok('after six loved outfits, the little brain has learned and says what it leans toward', 'It has learned from' in t and 'Leaning toward' in t, t[t.find('The little brain'):][:220].replace('\n', ' '))
    btn = pg.get_by_role('button', name='Reset the little brain'); btn.click(); pg.wait_for_timeout(150)
    pg.get_by_role('button', name=re.compile('Click again to forget')).click(); pg.wait_for_timeout(500)
    ok('Reset makes it forget', 'Still listening' in pg.locator('#how-goyu-styles').inner_text())
    st = pg.inner_text('body')
    ok('the privacy list says nothing is sent to any AI', 'Not sent to any AI' in st)
    html = pg.content()
    ok('no API key anywhere in the page', 'sk-ant' not in html and 'ANTHROPIC_API_KEY' not in html)
    c.close(); b.close()
ok('no page errors', not errors, str(errors[:2]))
print('SUMMARY', sum(res), '/', len(res))
