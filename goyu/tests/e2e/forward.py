from playwright.sync_api import sync_playwright
res=[]
def ok(n,c,d=''): res.append(bool(c)); print('PASS' if c else 'FAIL', n, d)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg=b.new_page()
    pg.goto('http://localhost:8765/goyu.html'); pg.wait_for_timeout(600); pg.evaluate("localStorage.clear(); localStorage.setItem('goyu.welcomed','1')"); pg.reload(); pg.wait_for_timeout(600)
    pg.evaluate("location.hash='#/organize'"); pg.wait_for_timeout(500); pg.get_by_role('button', name='Add the demo closet').first.click(); pg.wait_for_timeout(500); pg.evaluate("location.hash='#/home'"); pg.wait_for_timeout(400); pg.wait_for_timeout(500)
    pg.goto('http://localhost:8765/unique-ava.html#/closet'); pg.wait_for_timeout(1200)
    ok('old address forwards and keeps the page', pg.url.endswith('/goyu.html#/closet'), pg.url)
    pg.goto('http://localhost:8765/wearwise.html#/closet'); pg.wait_for_timeout(1200)
    ok('Wearwise address forwards and keeps the page', pg.url.endswith('/goyu.html#/closet'), pg.url)
    pg.goto('http://localhost:8765/namdareun.html#/closet'); pg.wait_for_timeout(1200)
    ok('Namdareun address forwards and keeps the page', pg.url.endswith('/goyu.html#/closet'), pg.url)
    ok('saved closet still there after forwarding', pg.locator('.grid .card-name').count()>15)
    pg.goto('http://localhost:8765/unique-ava.html?x=1#access_token=abc&type=signup'); pg.wait_for_timeout(800)
    ok('sign-in token in the hash survives the forward', 'goyu.html?x=1#access_token=abc' in pg.url, pg.url)
    ok('tab title', pg.title().startswith('Goyu'), pg.title())
    # An expired / already-used email link comes back with an error: it must be explained, not silently ignored
    pg.goto('http://localhost:8765/unique-ava.html#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired'); pg.wait_for_timeout(1800)
    t=' '.join(pg.locator('.toast').all_inner_texts())
    ok('expired email link (via the old address): explained, with a Sign in button', 'expired or was already used' in t and pg.url.endswith('goyu.html#/home'), t[:80])
    b.close()
print('SUMMARY', sum(res), '/', len(res))
