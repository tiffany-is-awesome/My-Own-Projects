from playwright.sync_api import sync_playwright
import json
res=[]
def ok(n,c,d=''): res.append(bool(c)); print('PASS' if c else 'FAIL', n, d)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg=b.new_page()
    pg.goto('http://localhost:8765/goyu.html'); pg.wait_for_timeout(500)
    pg.evaluate("localStorage.clear(); localStorage.setItem('goyu.welcomed','1')"); pg.reload(); pg.wait_for_timeout(500)
    pg.evaluate("location.hash='#/organize'"); pg.wait_for_timeout(500); pg.get_by_role('button', name='Add the demo closet').first.click(); pg.wait_for_timeout(500); pg.evaluate("location.hash='#/home'"); pg.wait_for_timeout(400); pg.wait_for_timeout(500)
    data=pg.evaluate("localStorage.getItem('goyu.v1')")
    # simulate an existing Unique Ava user: data only under the old key
    pg.evaluate("(d) => { localStorage.clear(); localStorage.setItem('unique-ava.v1', d); localStorage.setItem('unique-ava.auth', '{\"x\":1}'); }", data)
    pg.goto('http://localhost:8765/unique-ava.html#/closet'); pg.wait_for_timeout(1200)
    ok('old user lands on goyu.html with closet intact', pg.url.endswith('goyu.html#/closet') and pg.locator('.grid .card-name').count()>15, pg.url)
    keys=pg.evaluate("Object.keys(localStorage)")
    ok('data moved to the new key, old key gone', 'goyu.v1' in keys and 'unique-ava.v1' not in keys, str(keys))
    ok('old sign-in key moved (Supabase then validates it; the fake test session is discarded)', 'unique-ava.auth' not in keys)

    # an existing user from the Wearwise days: closet, settings and an uploaded photo all under the old names
    pg.goto('http://localhost:8765/goyu.html'); pg.evaluate("localStorage.clear(); localStorage.setItem('goyu.tourSeen','1'); localStorage.setItem('goyu.autoDemoPhotos','off')"); pg.reload(); pg.wait_for_timeout(600)
    pg.goto('http://localhost:8765/goyu.html#/closet'); pg.wait_for_timeout(500)
    pg.get_by_role('button', name='+ Add clothes').first.click()
    pg.locator('input[type=file][multiple]').set_input_files(['/tmp/goyu-e2e/photo-normal.jpg'])
    pg.wait_for_selector('.review, .confirm', timeout=60000); pg.wait_for_timeout(400)
    pg.get_by_role('button', name='Add to closet').click(); pg.wait_for_timeout(1500)
    photos = pg.evaluate('''() => new Promise(r => { const o = indexedDB.open('goyu'); o.onsuccess = () => { const t = o.result.transaction('photos'); const q = t.objectStore('photos').getAll();
      q.onsuccess = () => { const v = q.result; o.result.close(); r(v); }; }; })''')
    ok('setup: an uploaded photo is saved on the device', len(photos) >= 1, str(len(photos)))
    pg.evaluate("localStorage.setItem('goyu.tourSeen','1'); localStorage.setItem('goyu.dayIntro','2026-12-14')")
    # rewrite everything to the old names (what a Wearwise-era browser holds), from a page that isn't Goyu so nothing holds the database open
    pg.goto('http://localhost:8765/README.md')
    pg.evaluate('''async () => {
      for (const k of ['v1', 'tourSeen', 'dayIntro', 'autoDemoPhotos']) { const v = localStorage.getItem('goyu.' + k); if (v !== null) { localStorage.setItem('wearwise.' + k, v); localStorage.removeItem('goyu.' + k); } }
      localStorage.setItem('wearwise.auth', '{"x":1}');
      const read = await new Promise(r => { const o = indexedDB.open('goyu'); o.onsuccess = () => { const out = []; const t = o.result.transaction('photos'); const c = t.objectStore('photos').openCursor();
        c.onsuccess = () => { const x = c.result; if (x) { out.push([x.key, x.value]); x.continue(); } }; t.oncomplete = () => { o.result.close(); r(out); }; }; });
      await new Promise(r => { const o = indexedDB.open('wearwise', 1); o.onupgradeneeded = () => o.result.createObjectStore('photos');
        o.onsuccess = () => { const t = o.result.transaction('photos', 'readwrite'); read.forEach(([k, v]) => t.objectStore('photos').put(v, k)); t.oncomplete = () => { o.result.close(); r(); }; }; });
      await new Promise(r => { const d = indexedDB.deleteDatabase('goyu'); d.onsuccess = d.onerror = () => r(); });
    }''')
    old = pg.evaluate("Object.keys(localStorage).filter(k => k.startsWith('wearwise.')).sort()")
    ok('setup: everything now under the old wearwise. names', all(f'wearwise.{k}' in old for k in ('v1', 'tourSeen', 'dayIntro', 'autoDemoPhotos', 'auth')) and not pg.evaluate("Object.keys(localStorage).some(k => k.startsWith('goyu.'))"), str(old))
    pg.goto('http://localhost:8765/goyu.html#/closet'); pg.wait_for_timeout(2000)
    keys = pg.evaluate("Object.keys(localStorage)")
    ok('closet carried over to goyu.v1 (old name gone)', 'goyu.v1' in keys and 'wearwise.v1' not in keys and pg.locator('.grid .card-name').count() == 1, str(keys))
    ok('settings carried over too (tour, greeting, demo photos)', all(k in keys for k in ('goyu.tourSeen', 'goyu.dayIntro', 'goyu.autoDemoPhotos')) and not any(k.startswith('wearwise.') and k != 'wearwise.auth' for k in keys), str(keys))
    ok('sign-in key moved', 'wearwise.auth' not in keys)
    dbs = pg.evaluate("indexedDB.databases().then(d => d.map(x => x.name).sort())")
    n = pg.evaluate('''() => new Promise(r => { const o = indexedDB.open('goyu'); o.onsuccess = () => { const q = o.result.transaction('photos').objectStore('photos').count(); q.onsuccess = () => { o.result.close(); r(q.result); }; }; })''')
    ok('device photos copied to the goyu database, old one removed', n == len(photos) and 'wearwise' not in dbs, f'{n} photos, databases {dbs}')
    # a tab still on the older version saves one more photo into the old database: picked up on the next start
    pg.goto('http://localhost:8765/README.md')
    pg.evaluate('''() => new Promise(r => { const o = indexedDB.open('wearwise', 1); o.onupgradeneeded = () => o.result.createObjectStore('photos');
      o.onsuccess = () => { const t = o.result.transaction('photos', 'readwrite'); t.objectStore('photos').put({ data: 'data:image/png;base64,AAAA', at: Date.now() }, 'late-photo'); t.oncomplete = () => { o.result.close(); r(); }; }; })''')
    pg.goto('http://localhost:8765/goyu.html#/closet'); pg.wait_for_timeout(2000)
    late = pg.evaluate('''() => new Promise(r => { const o = indexedDB.open('goyu'); o.onsuccess = () => { const q = o.result.transaction('photos').objectStore('photos').count('late-photo'); q.onsuccess = () => { o.result.close(); r(q.result); }; }; })''')
    ok('a photo saved later by an old-version tab is folded in on the next start', late == 1 and 'wearwise' not in pg.evaluate("indexedDB.databases().then(d => d.map(x => x.name))"))
    shown = pg.evaluate("[...document.querySelectorAll('.grid .card img')].some(i => i.complete && i.naturalWidth > 0)")
    ok('the uploaded photo still shows in the closet', shown)
    b.close()
print('SUMMARY', sum(res), '/', len(res))
