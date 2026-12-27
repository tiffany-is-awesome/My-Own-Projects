# The AI stylist is Claude, through Goyu's own server function (goyu-ai). SIMULATED: a fake Supabase (sign-in) and a
# fake goyu-ai run inside the browser test. It checks the app's side: sign-in gating, what is sent, limits, fallback,
# no Puter, no AI-photo buttons. It does NOT test the real Claude API (the key is a server secret).
import json, time, base64, re
from playwright.sync_api import sync_playwright
URL = 'http://localhost:8765/goyu.html'
res = []
def ok(n, c, d=''): res.append(bool(c)); print('PASS' if c else 'FAIL', n, d)
UID = '22222222-2222-2222-2222-222222222222'
def b64(o): return base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip('=')
exp = int(time.time()) + 3600
TOKEN = b64({'alg': 'HS256', 'typ': 'JWT'}) + '.' + b64({'sub': UID, 'exp': exp, 'role': 'authenticated', 'email': 'ai@example.com'}) + '.sig'
USER = {'id': UID, 'email': 'ai@example.com', 'aud': 'authenticated', 'role': 'authenticated', 'user_metadata': {'name': 'AI'}, 'app_metadata': {}, 'created_at': '2026-01-01T00:00:00Z'}
SESSION = {'access_token': TOKEN, 'refresh_token': 'r', 'expires_at': exp, 'expires_in': 3600, 'token_type': 'bearer', 'user': USER}
AI = {'calls': [], 'mode': 'ok', 'puter': 0}

def supabase(route, request):
    p = request.url.split('supabase.co', 1)[1]
    if '/functions/v1/goyu-ai' in p:
        body = json.loads(request.post_data or '{}')
        if body.get('task') == 'status':
            return route.fulfill(status=200, content_type='application/json', body=json.dumps({'ready': True, 'provider': 'Claude', 'model': 'claude-haiku-5-5', 'dailyLimit': 30}))
        AI['calls'].append({'auth': request.headers.get('authorization', ''), 'headers': dict(request.headers), 'prompt': body.get('prompt', '')})
        if AI['mode'] == 'limit':
            return route.fulfill(status=429, content_type='application/json', body=json.dumps({'error': "You've used today's 30 AI requests. They refresh tomorrow; the built-in rules engine still works."}))
        ids = re.findall(r'\b([tbsoa]-[a-z0-9-]+)\b', body.get('prompt', ''))
        pick = lambda pre: next((i for i in ids if i.startswith(pre)), None)
        text = json.dumps({'outfits': [{'top': 't-oxford-blue', 'bottom': 'b-olive-chino', 'outer': None, 'shoes': pick('s-'), 'why': 'A crisp shirt with relaxed chinos.'}]})
        return route.fulfill(status=200, content_type='application/json', body=json.dumps({'text': text, 'provider': 'Claude', 'model': 'claude-haiku-5-5'}))
    if '/auth/v1/' in p:
        if p.split('?')[0].endswith('/logout'): return route.fulfill(status=204, body='')
        return route.fulfill(status=200, content_type='application/json', body=json.dumps(USER if p.split('?')[0].endswith('/user') else SESSION))
    if '/storage/v1/object/list/' in p: return route.fulfill(status=200, content_type='application/json', body='[]')
    if request.method in ('GET', 'HEAD'): return route.fulfill(status=200, content_type='application/json', headers={'content-range': '0-0/0'}, body='[]')
    row = {'user_id': UID, 'data': json.loads(request.post_data or '{}').get('data', {}), 'updated_at': time.strftime('%Y-%m-%dT%H:%M:%S+00:00', time.gmtime())}
    return route.fulfill(status=201, content_type='application/json', body=json.dumps([row]))

def puter(route, request):
    AI['puter'] += 1; route.fulfill(body='', content_type='text/javascript')

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    c = b.new_context(viewport={'width': 1280, 'height': 900}); pg = c.new_page()
    errors = []; pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.route('**/*.supabase.co/**', supabase); pg.route('**/js.puter.com/**', puter)
    pg.goto(URL); pg.evaluate("() => { localStorage.clear(); localStorage.setItem('goyu.welcomed','1'); localStorage.setItem('goyu.tourSeen','1'); localStorage.setItem('goyu.showFeedback','on') }"); pg.reload(); pg.wait_for_timeout(800)
    pg.goto(URL + '#/settings'); pg.wait_for_timeout(300); pg.get_by_role('button', name='Add the demo closet').click(); pg.wait_for_timeout(500)
    # signed out
    pg.goto(URL + '#/create'); pg.wait_for_timeout(900)
    ok('signed out: the badge says to sign in for AI', 'sign in for ai' in pg.locator('.ai-status').inner_text().lower(), pg.locator('.ai-status').inner_text())
    ok('…and Create explains the AI stylist (Claude) is for signed-in accounts', 'The AI stylist (Claude) is for signed-in accounts' in pg.inner_text('body') and 'Puter' not in pg.inner_text('body'))
    pg.locator('[data-tour="create-go"]').first.click(); pg.wait_for_timeout(2500)
    ok('signed out: outfits still come, from the rules engine, without asking the AI', pg.locator('.outfit-card').count() > 0 and len(AI['calls']) == 0)
    # signed in
    pg.evaluate("s => localStorage.setItem('goyu.auth', s)", json.dumps(SESSION)); pg.reload(); pg.wait_for_timeout(1500)
    ok('signed in: the badge says Claude is on', 'claude on' in pg.locator('.ai-status').inner_text().lower(), pg.locator('.ai-status').inner_text())
    pg.goto(URL + '#/create'); pg.wait_for_timeout(600)
    pg.locator('[data-tour="create-go"]').first.click(); pg.wait_for_timeout(3000)
    call = AI['calls'][-1] if AI['calls'] else {}
    ok('the request goes to goyu-ai with the person\'s sign-in, and no AI key in the page', bool(call) and call['auth'] == 'Bearer ' + TOKEN and not any('sk-ant' in v for v in call['headers'].values()))
    ok('…and only the text details of the clothes are sent (no photos for outfit picking)', bool(call) and 'base64' not in call['prompt'] and 't-oxford-blue' in call['prompt'])
    src = pg.locator('.source-tag, .tiny, .small').filter(has_text=re.compile('Picked by Claude|rules engine replaced')).count()
    ok("Claude's outfit is shown, checked by the rules engine (or replaced if it didn't pass)", src > 0)
    # over the daily limit
    AI['mode'] = 'limit'
    pg.locator('[data-tour="create-go"]').first.click(); pg.wait_for_timeout(3000)
    body = pg.inner_text('body')
    ok('over the daily limit: a plain message, and the rules engine styles instead', "today's 30 AI requests" in body and pg.locator('.outfit-card').count() > 0)
    # no Puter, no AI-photo buttons
    pg.goto(URL + '#/builder'); pg.wait_for_timeout(800)
    ok('no "Realistic photo (AI)" button any more (Claude makes no images)', pg.get_by_role('button', name=re.compile('Realistic photo')).count() == 0)
    pg.goto(URL + '#/family'); pg.wait_for_timeout(1200)
    ok('Family Looks has no AI photo tab', pg.get_by_role('tab', name=re.compile('AI photo')).count() == 0)
    pg.goto(URL + '#/settings'); pg.wait_for_timeout(500)
    st = pg.inner_text('body')
    ok('Settings: the AI stylist is Claude, and nothing about Puter or Gemini', 'Claude' in st and 'Puter' not in st and 'Gemini' not in st)
    ok('Puter is never loaded', AI['puter'] == 0, str(AI['puter']))
    html = pg.content()
    ok('no API key anywhere in the page', 'sk-ant' not in html and 'ANTHROPIC_API_KEY' not in html)
    c.close(); b.close()
ok('no page errors', not errors, str(errors[:2]))
print('SUMMARY', sum(res), '/', len(res))
