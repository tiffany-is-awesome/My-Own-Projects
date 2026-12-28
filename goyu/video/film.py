# Films the Goyu walkthrough: the real site in an iframe inside _video_stage.html (camera, pointer, captions, cards).
# Frames come from Chrome's screencast (JPEG q92) with their own timestamps; waits for slow work are cut out.
# Usage (from the repo root, with `python3 -m http.server 8765` running there): python3 goyu/video/film.py OUTDIR [--only N,N]
# Then: encode timeline.json's frames at 30 fps, played ×1.2 (see goyu/video/README.md).
import asyncio, json, os, sys, time, base64, datetime, re
from playwright.async_api import async_playwright

OUT = sys.argv[1]
ONLY = {0, 1, 2, 3, 4, 5, 6, 8, 9, 11, 12, 13}   # the cut on the site (7 builder and 10 phone are kept but skipped)
if '--only' in sys.argv: ONLY = set(int(x) for x in sys.argv[sys.argv.index('--only') + 1].split(','))
STILLS = '--stills' in sys.argv       # save a few full-size stills instead of a full film
BASE = 'http://localhost:8765/'
os.makedirs(OUT + '/frames', exist_ok=True)
GEO = {'results': [{'name': 'Manila', 'country_code': 'PH', 'latitude': 14.5995, 'longitude': 120.9842}]}
FC = {'current': {'temperature_2m': 29}, 'daily': {'temperature_2m_max': [32], 'temperature_2m_min': [25], 'precipitation_probability_max': [20]}}

frames = []          # (t, path)
cuts = []            # (t0, t1)
state = {'cut_at': None, 'n': 0, 'rec': False}

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
        ctx = await b.new_context(viewport={'width': 1280, 'height': 720}, device_scale_factor=1.5)
        await ctx.route('**/geocoding-api.open-meteo.com/**', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(GEO)))
        await ctx.route('**/api.open-meteo.com/**', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(FC)))
        await ctx.add_init_script("Object.defineProperty(navigator, 'webdriver', { get: () => false })")
        pg = await ctx.new_page()
        await pg.goto(BASE + 'goyu/video/stage.html')
        cdp = await ctx.new_cdp_session(pg)

        async def on_frame(ev):
            try:
                await cdp.send('Page.screencastFrameAck', {'sessionId': ev['sessionId']})
            except Exception:
                pass
            if not state['rec'] or state['cut_at'] is not None:
                return
            state['n'] += 1
            path = f"{OUT}/frames/{state['n']:06d}.jpg"
            with open(path, 'wb') as f:
                f.write(base64.b64decode(ev['data']))
            frames.append((ev['metadata']['timestamp'], path))
        cdp.on('Page.screencastFrame', lambda ev: asyncio.ensure_future(on_frame(ev)))

        # a tiny ticker so a frame arrives at least ~30 times a second, even when nothing moves
        await pg.evaluate("""(() => { const t = document.createElement('div'); t.style.cssText = 'position:absolute;right:0;bottom:0;width:2px;height:2px;z-index:99;background:#fff'; document.body.appendChild(t); let k = 0; setInterval(() => { k ^= 1; t.style.background = k ? '#fff' : '#fefefe'; }, 33); })()""")

        S = lambda js, *a: pg.evaluate(js, *a)
        async def site_frame():
            for _ in range(50):
                for f in pg.frames:
                    if f != pg.main_frame: return f
                await asyncio.sleep(0.1)
        await S("document.getElementById('site').src = '../../goyu.html'")
        await asyncio.sleep(2.5)
        F = await site_frame()

        async def wait(sec): await asyncio.sleep(sec)
        def cut():
            state['cut_at'] = time.time()
        def uncut():
            if state['cut_at'] is not None:
                cuts.append((state['cut_at'], time.time())); state['cut_at'] = None
        async def L(sel):
            return F.locator(sel)
        async def rect(loc):
            return await loc.evaluate("e => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, top: r.top, bottom: r.bottom }; }")
        async def into_view(loc, block='center'):
            r = await rect(loc)
            vh = await F.evaluate('innerHeight')
            if r['top'] < 70 or r['bottom'] > vh - 10:
                await loc.evaluate(f"e => e.scrollIntoView({{ behavior: 'smooth', block: '{block}' }})")
                await wait(0.9)
        async def point(loc, show=True):
            await into_view(loc)
            r = await rect(loc)
            await S('([x, y, rc]) => pointer(x, y, rc)', [r['x'], r['y'], {'x': r['x'] - r['w'] / 2, 'y': r['y'] - r['h'] / 2, 'w': r['w'], 'h': r['h']}])
            await wait(0.6)
            return r
        async def click(loc, after=0.8, move=True):
            loc = loc.first
            if move: await point(loc)
            await S('tap()')
            await wait(0.18)
            await loc.evaluate('e => e.click()')
            await wait(after)
        async def look(loc, s=1.6, ms=850, dx=0, dy=0, after=1.0):
            loc = loc.first
            await into_view(loc)
            r = await rect(loc)
            await S('([x, y, s, ms]) => camTo(x, y, s, ms)', [r['x'] + dx, r['y'] + dy, s, ms])
            await S('([rc, ms]) => focusOn(rc, ms)', [{'x': r['x'] - r['w'] / 2, 'y': r['y'] - r['h'] / 2, 'w': r['w'], 'h': r['h']}, ms])
            await wait(ms / 1000 + after)
        async def look_at(x, y, s=1.5, ms=1100, after=0.6):
            await S('([x, y, s, ms]) => camTo(x, y, s, ms)', [x, y, s, ms]); await wait(ms / 1000 + after)
        async def reset(ms=800, after=0.1):
            await S('ms => camReset(ms)', ms); await wait(ms / 1000 + after)
        async def cap(n=None, title=None, text=(), tip=None, hold=0, keep=()):
            await S('o => caption(o)', {'n': n, 'title': title, 'text': list(text), 'tip': tip})
            rects = []
            for k in keep:
                try:
                    loc = F.locator(k).first if isinstance(k, str) else k.first
                    if await loc.count():
                        r = await rect(loc)
                        rects.append({'x': r['x'] - r['w'] / 2, 'y': r['y'] - r['h'] / 2, 'w': r['w'], 'h': r['h']})
                except Exception:
                    pass
            await wait(0.45)   # the caption fades in after the old one fades out
            await S('r => keepClear(r)', rects)
            await wait(0.1 + hold)
        async def nocap(): await S('caption(null)'); await wait(0.45)
        async def chapter(t): pass
        async def card(html, clothes=0, burst=False, big=False, hold=3.5):
            await S('([h, o]) => showCard(h, o)', [html, {'clothes': clothes, 'burst': burst, 'big': big}]); await wait(0.7 + hold)
        async def nocard(): await S('hideCard()'); await wait(0.7)
        async def sticker(loc, text, red=False, dy=-34, ms=1800):
            r = await rect(loc.first)
            await S('([x, y, t, r, ms]) => sticker(x, y, t, r, ms)', [r['x'] - 40, r['y'] + dy, text, red, ms])
        async def scroll_to(y, after=1.0):
            await F.evaluate(f'window.scrollTo({{ top: {y}, behavior: "smooth" }})'); await wait(after)
        async def go(hash, after=1.2):
            await F.evaluate(f'location.hash = "{hash}"'); await wait(after)
        QUIET = """(() => { if (window.__quiet) return; window.__quiet = 1;
          const hide = () => document.querySelectorAll('p, span, div').forEach((e) => { if (e.children.length === 0 && e.textContent.length < 160 && /Puter\\) could not be reached|could not be reached\\. Showing the built-in/.test(e.textContent)) e.style.display = 'none'; });
          new MutationObserver(hide).observe(document.body, { childList: true, subtree: true }); hide(); })()"""
        async def reload_site(after=1.5):
            nonlocal F
            await F.evaluate('location.reload()'); await wait(0.6)
            F = await site_frame()
            try: await F.evaluate(QUIET)
            except Exception: pass
            await wait(max(0, after - 0.6))
        async def prog(f): await S('f => progress(f)', f)
        async def type_in(loc, text):
            loc = loc.first
            await click(loc, after=0.2)
            await loc.press_sequentially(text, delay=85)
            await wait(0.4)

        today = datetime.date.today().isoformat()
        yday = (datetime.date.today() - datetime.timedelta(days=1)).isoformat()
        async def fresh(empty=True, welcome=False):
            await F.evaluate(f"""localStorage.clear(); indexedDB.deleteDatabase && indexedDB.deleteDatabase('goyu');
              {'' if welcome else "localStorage.setItem('goyu.tourSeen','1'); localStorage.setItem('goyu.welcomed','1');"} localStorage.setItem('goyu.autoDemoPhotos','off'); localStorage.setItem('goyu.dayIntro', ((d) => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate())(new Date()));""")
            await reload_site(2.0)

        async def load_family():
            # off camera: fill the closets for the tour (the sample closet is hidden from visitors), then mark the
            # pieces as ordinary ones, so no "Demo" labels or sample tools appear anywhere in the video
            await F.evaluate("localStorage.setItem('goyu.demoTools','1')")
            await go('#/settings', 0.8)
            await F.get_by_role('button', name='Add the demo closet').first.evaluate('e => e.click()'); await wait(0.8)
            await F.evaluate("""(() => { const s = JSON.parse(localStorage.getItem('goyu.v1'));
              for (const k of ['garments', 'outfits', 'catalogs', 'inspirations', 'profiles', 'ensembles']) s[k] = (s[k] || []).map((x) => ({ ...x, demo: false }));
              localStorage.setItem('goyu.v1', JSON.stringify(s)); localStorage.removeItem('goyu.demoTools'); })()""")

        # ── setup (not filmed): collect Goyu's clothing drawings for the cards
        await fresh()
        await load_family()
        await go('#/closet', 1.5)
        arts = await F.evaluate("""[...document.querySelectorAll('svg.garment-svg')].map(s => { const c = s.cloneNode(true); c.removeAttribute('class'); c.setAttribute('width', '100%'); c.setAttribute('height', '100%'); return c.outerHTML; })""")
        await S('a => { window.ART = a; }', arts)
        print('clothing drawings:', len(arts))
        await fresh(welcome=True)
        await go('#/', 1.0)

        await cdp.send('Page.startScreencast', {'format': 'jpeg', 'quality': 92, 'maxWidth': 1920, 'maxHeight': 1080, 'everyNthFrame': 1})
        state['rec'] = True
        T0 = time.time()
        TOTAL = 14
        def on(n): return ONLY is None or n in ONLY

        # ═══ 0 · Title (≈8 s)
        if on(0):
            await prog(0)
            await card('<div class="line-in"><div class="logo">Goyu</div><div class="ko">고유 · Korean for “uniquely yours.”</div><p style="font-size:26px;margin-top:22px">Your personal stylist, for the whole family. <b style="color:#D3121B">Go, you!</b></p></div>', clothes=16, burst=True, big=True, hold=3.0)
            await card('<div class="line-in"><div class="kicker">The idea</div><h2>A full closet and<br>“nothing to wear”?</h2><p>Goyu builds outfits from clothes you already own: for the day, the weather and the whole family.</p></div>', clothes=12, hold=2.6)

        # ═══ 1 · First visit (≈5 s)
        if on(1):
            await prog(1 / TOTAL)
            await nocard()
            await cap(1, 'Welcome', ['A quiet hello first: what Goyu is, in three steps.'], hold=0.2, keep=['.fw-title', '.fw-steps', '.fw-note', '.fw-go'])
            await look(F.locator('.fw-steps').first, s=1.25, after=1.6)
            await reset()
            await click(F.get_by_role('button', name="Let's begin"), after=1.2)
            await cap(1, 'A calm Home', ['Your closet starts empty: only your own clothes go in it.'], hold=0.2, keep=['.home-hero-copy h1', '.hero-buttons', '.hero-quiet', '.hero-lede'])
            await wait(1.6)

        # ═══ 2 · Add clothes (≈12 s)
        if on(2):
            await prog(2 / TOTAL)
            await cap(2, 'Add clothes', ['Take photos with your camera, or pick several at once. Messy photos are fine.'], hold=0.1, keep=['.hero-buttons'])
            await click(F.get_by_role('button', name='Add your clothes'), after=0.6)
            cut()
            await F.locator('input[type=file][multiple]').set_input_files(['/tmp/goyu-e2e/photo-normal.jpg', '/tmp/goyu-e2e/photo-jeans.jpg', '/tmp/pc/white-sweater-blurry.jpg'])
            await F.get_by_role('button', name=re.compile(r'to closet$')).first.wait_for(state='visible', timeout=90000)
            await wait(1.0)
            uncut()
            await cap(2, 'Add clothes', ['Background cut out, color measured, the rest filled in. Fix only what’s wrong.'], hold=0.1, keep=['.modal .review, .modal .confirm'])
            await look(F.locator('.modal').first, s=1.2, dy=-60, after=2.6)
            await reset()
            # the photo check: the blurry one is flagged, and retaken
            await click(F.locator('.review-thumb').nth(2), after=0.8)
            await cap(2, 'Photo check', ['Blurry, dark or cut-off photos are flagged, with a tip. Retake just that one.'], hold=0.1, keep=['.photo-check'])
            await look(F.locator('.photo-check').first, s=1.5, after=2.2)
            await reset()
            await point(F.locator('.photo-check label.btn').first)
            await S('tap()')
            cut()
            await F.locator('.photo-check input[type=file]').set_input_files('/tmp/pc/white-sweater.jpg')
            await wait(0.6)
            await F.wait_for_function("!document.querySelector('.review .loading-bar')", timeout=60000)
            await wait(0.6)
            uncut()
            await wait(1.2)
            await click(F.get_by_role('button', name=re.compile(r'to closet$')), after=1.6)

        # ═══ 3 · Demo family + morning (≈7 s)
        if on(3):
            await prog(3 / TOTAL)
            await nocap()
            await card('<div class="line-in"><div class="kicker">For this tour</div><h2>Meet the family</h2><p>Me, Dad and Mia, each with their own closet, already filled in. Everything next is the real site.</p></div>', clothes=12, hold=1.6)
            cut()
            await load_family()
            await F.evaluate("""(() => { const s = JSON.parse(localStorage.getItem('goyu.v1')); const me = s.activeProfile;
              const d = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
              const mine = s.garments.filter((g) => g.ownerId === me);
              const tops = mine.filter((g) => g.category === 'top'), bottoms = mine.filter((g) => g.category === 'bottom');
              s.history = tops.slice(0, 6).map((g, i) => ({ id: 'w' + i, profileId: me, date: d(3 + i * 4), slots: { top: g.id, bottom: bottoms[i % bottoms.length]?.id } }));
              localStorage.setItem('goyu.v1', JSON.stringify(s)); localStorage.setItem('goyu.dayIntro', 'YDAY'); })()""".replace('YDAY', yday))
            await F.evaluate("location.hash = '#/'")
            await reload_site(0.2)
            await nocard()
            uncut()
            await cap(3, 'Every morning', ['Your clothes burst out, in a new order each day.'], hold=3.6, keep=['.home-hero-copy'])

        # ═══ 4 · Home + weather (≈13 s)
        if on(4):
            await prog(4 / TOTAL)
            await cap(4, 'Home', ['Today’s outfit, already picked from your closet.'], hold=0.2, keep=['.today-card .today-body'])
            await look(F.locator('.today-card'), s=1.2, after=1.2)
            await click(F.get_by_role('button', name='Change weather'), after=0.3)
            await click(F.get_by_role('button', name="📍 Use today's weather"), after=0.2)
            await type_in(F.get_by_label('Your city'), 'Manila')
            await click(F.get_by_role('button', name='Get weather'), after=1.0)
            await cap(4, 'Real weather', ['Type your city once. Goyu dresses you for today’s forecast.'], tip='Only the city is sent', hold=0.2, keep=['.today-weather', '.live-chip'])
            await look(F.locator('.today-weather'), s=1.7, after=1.8)
            await reset()
            await click(F.locator('.today-card').get_by_role('button', name="I'll wear this"), after=0.3)
            await sticker(F.locator('.today-card').get_by_role('button', name='✓ Wearing it today'), 'Logged ✓')
            await wait(1.0)

        # ═══ 5 · Closet (≈10 s)
        if on(5):
            await prog(5 / TOTAL)
            await click(F.locator('nav.nav a[href="#/closet"]'), after=1.6)
            await cap(5, 'Closets', ['Everyone has their own closet, and their own mannequin.'], hold=0.1, keep=['.family-strip', '.latest-look'])
            await click(F.locator('.member', has_text='Mia'), after=1.4)
            # family profiles live in Settings
            await click(F.locator('a.icon-link[href="#/settings"]'), after=1.0)
            await cap(5, 'Profiles, in Settings', ['Add family members; set each one’s age and height.'], hold=0.1, keep=['#profiles .family-list'])
            await click(F.get_by_role('button', name="Open Mia's profile"), after=0.8)
            await cap(5, 'Profiles, in Settings', ['The mannequin is sized to each person.'], hold=0.1, keep=['.profile-figure', '.profile-modal input', '.profile-modal .chips', '.profile-modal .label'])
            await type_in(F.get_by_label('Height of Mia in cm (optional)'), '138')
            await look(F.locator('.profile-figure').first, s=1.5, after=1.4)
            await reset()
            await click(F.locator('.profile-modal .close'), after=0.5)
            # say thanks: the milk tea, further down Settings
            await F.locator('#milk-tea').evaluate("e => e.scrollIntoView({ behavior: 'smooth', block: 'center' })")
            await wait(0.9)
            await cap(5, 'Say thanks', ['A milk tea for the developer, if Goyu helps. Completely optional.'], hold=0.1, keep=['#milk-tea'])
            await look(F.locator('#milk-tea').first, s=1.3, after=1.4)
            await reset()
            await scroll_to(0, 0.5)
            await click(F.locator('nav.nav a[href="#/closet"]'), after=1.0)
            await click(F.locator('.member', has_text='Me'), after=0.9)
            await cap(5, 'Rediscover', ['Forgotten pieces come back. “Style it” builds outfits around one.'], hold=0.1, keep=['.nudge'])
            await look(F.locator('.nudge-art').first, s=1.6, dx=330, after=1.8)
            await reset()

        # ═══ 6 · Create (≈11 s)
        if on(6):
            await prog(6 / TOTAL)
            await go('#/', 0.8)
            await cap(6, 'Create', ['Pick an occasion: 3 complete outfits from what you own.'], hold=0.1, keep=['.calm-occasions'])
            await click(F.locator('.calm-occasions .chip', has_text='Church'), after=0.2)
            cut(); await F.locator('.outfit-card').first.wait_for(timeout=30000); await wait(0.8); uncut()
            await wait(0.8)
            await cap(6, 'Every outfit is checked', ['Colors, formality and weather. The verdict first; details if you want them.'], hold=0.1, keep=['.outfit-card .verdict', '.outfit-card h3'])
            await look(F.locator('.outfit-card .verdict, .outfit-card [class*=verdict]').first, s=1.9, after=1.8)
            await reset()
            await click(F.locator('.outfit-card').first.locator('.heart-btn'), after=0.2)
            await sticker(F.locator('.outfit-card').first.locator('.heart-btn'), 'Saved ♥', red=True)
            await wait(1.0)

        # ═══ 7 · Builder (≈9 s)
        if on(7):
            await prog(7 / TOTAL)
            await click(F.locator('.outfit-card').first.get_by_role('button', name='Open in builder'), after=1.2)
            await cap(7, 'Builder', ['Swap any piece, then see it worn: on a mannequin or in a scene.'], hold=0.1)
            await scroll_to(0, 0.6)
            await click(F.get_by_role('tab', name='Mannequin', exact=True), after=1.2)
            await click(F.get_by_role('tab', name='Scene', exact=True), after=0.8)
            if await F.locator('.scene-thumb').count() > 3:
                await click(F.locator('.scene-thumb').nth(3), after=0.8)
            await scroll_to(0, 0.5)
            await look(F.locator('.stage').first, s=1.2, after=1.4)
            await reset()

        # ═══ 8 · Family + how Goyu styles (≈22 s)
        if on(8):
            await prog(8 / TOTAL)
            await click(F.locator('nav.nav a[href="#/family"]'), after=1.6)
            await cap(8, 'Family Looks', ['Everyone dressed together, from their own closets. One review for all.'], hold=0.1, keep=['.family-result .lineup, .lineup'])
            await look(F.locator('.family-result').first, s=1.2, after=1.8)
            await reset()
            await click(F.get_by_role('button', name="Change Dad's outfit"), after=0.9)
            await cap(8, 'Restyle anyone', ['Tap a person: swap pieces, roll sleeves, tuck in, cuff trousers.'], hold=0.1, keep=['.modal .member-editor-look', '.modal .styling-row'])
            m = F.locator('.modal').first
            rows = m.locator('.styling-row')
            for i in range(min(2, await rows.count())):
                chips = rows.nth(i).locator('.chip')
                if await chips.count() > 1:
                    await click(chips.nth(1), after=0.6)
            await look(m.locator('.member-editor-look').first, s=1.8, after=1.2)
            await reset()
            await click(m.get_by_role('button', name='← Back to the family'), after=1.0)
            # how Goyu styles: the rulebook and the little brain, in Settings (no AI service)
            await nocap()
            await click(F.locator('a.icon-link[href="#/settings"]'), after=0.8)
            await F.locator('#how-goyu-styles').evaluate("e => e.scrollIntoView({ behavior: 'smooth', block: 'start' })")
            await wait(0.6)
            await click(F.locator('#how-goyu-styles .rulebook-head', has_text='weather'), after=0.6)
            await F.locator('#how-goyu-styles .rulebook-body').evaluate("e => e.scrollIntoView({ behavior: 'smooth', block: 'center' })")
            await wait(0.6)
            await cap('✦', 'Free, and all on your device', ['No AI service: a rulebook of stylist rules you can read, plus a little brain that learns your taste.'], hold=0.1, keep=['#how-goyu-styles .rulebook-body ol'])
            await look(F.locator('#how-goyu-styles .rulebook-body').first, s=1.3, after=2.6)
            await reset()
            await nocap()
            await scroll_to(0, 0.4)

        # ═══ 9 · Travel: a day, a family trip, the packing list (≈24 s)
        if on(9):
            await prog(9 / TOTAL)
            await click(F.locator('nav.nav a[href="#/travel"]'), after=1.0)
            await cap(9, 'Travel: plan ahead', ['Tap any day to plan what to wear: from your saved outfits, or let Goyu suggest one.'], hold=0.2, keep=['.cal-grid .cal-cell.today'])
            # near the end of a month there may be fewer than 8 days left: plan in next month then
            moved = await F.locator('.cal-cell:not(.out):not(.past)').count() < 9
            if moved:
                await F.get_by_role('button', name='Next month').click(); await wait(0.5)
            day = F.locator('.cal-cell:not(.out):not(.past)').nth(7)
            await click(day, after=1.0)
            await look(F.locator('.modal .pick-grid').first, s=1.25, after=0.6)
            await click(F.locator('.modal .pick-outfit').first, after=0.8)
            await reset()
            if await F.locator('.modal .close').count():
                await click(F.locator('.modal .close'), after=0.5)
            if moved:
                await F.get_by_role('button', name='Previous month').click(); await wait(0.5)
            await cap(9, 'Whole trips, too', ['Pick the dates and who’s going: Goyu plans every day for everyone, re-using pieces to keep bags light.'], hold=0.1, keep=['.modal .trip-form', '.modal .trip-result .trip-days'])
            await click(F.get_by_role('button', name='✈ Plan a trip'), after=0.5)
            await type_in(F.get_by_placeholder('e.g. Baguio weekend'), 'Baguio')
            grp = F.get_by_role('group', name="Who's going")
            for name in ['Dad', 'Mia']:
                bt = grp.get_by_role('button', name=name, exact=True)
                if await bt.get_attribute('aria-pressed') != 'true':
                    await click(bt, after=0.3)
            await click(F.locator('.trip-form .btn.accent'), after=1.4)
            await F.locator('.modal').first.evaluate("m => { const s = m.querySelector('.modal-body') || m; const t = m.querySelector('.packing-list'); s.scrollTo({ top: t.offsetTop - 120, behavior: 'smooth' }); }")
            await wait(0.8)
            await cap(9, 'One packing list', ['Each piece once, sorted by person. Tick as you pack: ticks are kept for later.'], hold=0.1, keep=['.modal .pack-progress', '.modal .packing-list .pack-person'])
            boxes = F.locator('.trip-result .packing input')
            for i in range(3):
                await click(boxes.nth(i), after=0.3)
            await look(F.locator('.trip-result .pack-progress').first, s=1.7, after=0.8)
            await reset()
            await click(F.get_by_role('button', name='Add to calendar'), after=1.2)
            await cap(9, 'On the calendar', ['Every day planned, with a picture and the outfit’s name.'], hold=0.1, keep=['.cal-cell.today'])
            await look(F.locator('.cal-cell.today').first, s=1.6, dx=260, after=1.6)
            await reset()

        # ═══ 11 · Lookbooks (≈20 s)
        if on(11):
            await prog(11 / TOTAL)
            await click(F.locator('a.hub-tab[data-tab="lookbooks"]'), after=1.2)
            await cap(11, 'Lookbooks', ['Saved outfits grouped your way: a collection like “Spring Rotation”, or a trip.'], hold=0.6, keep=['.lb-card'])
            await click(F.locator('.lb-card', has_text='Kyoto'), after=1.4)
            await cap(11, 'Pack light', ['See how many looks you get from how few pieces: the versatility score.'], hold=0.1, keep=['.stat'])
            await scroll_to(0, 0.6)
            await look(F.locator('.stat', has_text='Versatility score').first, s=1.8, dx=-100, after=1.8)
            await reset()
            await F.locator('.packing-list').first.evaluate("e => e.scrollIntoView({ behavior: 'smooth', block: 'center' })")
            await wait(1.0)
            await cap(11, 'Trip lookbooks pack themselves', ['Every piece the looks need, listed once, with its own ticks.'], hold=2.8, keep=['.packing-list'])
            await scroll_to(0, 0.8)

        # ═══ 10 · Phone (≈6 s)
        if on(10):
            await prog(10 / TOTAL)
            await S('phone(true)'); await wait(1.0)
            await go('#/', 0.6)
            await cap(10, 'On your phone', ['The same Goyu, made for one hand. Private: saved in your browser.'], hold=0.1)
            await scroll_to(380, 1.6)
            await scroll_to(0, 0.8)
            await S('phone(false)'); await wait(0.8)

        # ═══ 12 · Tips (≈6 s)
        if on(12):
            await prog(12 / TOTAL)
            await nocap()
            boxes = ''.join(f'<div class="box" style="animation-delay:{0.15 + i * 0.15}s"><span class="ic">{{art{i}}}</span><div><b>{t}</b><span>{d}</span></div></div>' for i, (t, d) in enumerate([
                ('Tap “I’ll wear this”', 'Suggestions learn what you love.'),
                ('Add age & height', 'Mannequins fit each person.'),
                ('Use today’s weather', 'Never too warm, never caught in rain.'),
                ('Try the builder', 'See any outfit on a mannequin or in a scene.'),
            ]))
            html = '<div class="kicker">Make the most of Goyu</div><h2 style="font-size:40px">Four little habits</h2><div class="boxes">' + boxes + '</div>'
            for i in range(4):
                html = html.replace('{art%d}' % i, await S('i => artHtml(i * 3 + 1)', i))
            await card(html, clothes=0, hold=5.0)

        # ═══ 13 · End (≈5 s)
        if on(13):
            await prog(13 / TOTAL)
            await card('<div class="line-in"><div class="logo">Goyu</div><div class="ko">고유 · uniquely yours.</div><p style="font-size:30px;margin-top:20px;color:#1B1B1B;font-weight:700">Go, you!</p><p style="font-size:20px">Free · private · on your phone too</p><p style="font-size:18px">tiffany-is-awesome.github.io/My-Own-Projects/goyu.html</p></div><div data-keep style="position:fixed;left:50%;transform:translateX(-50%);bottom:20px;z-index:3;font-size:13px;color:#6B6B6B;background:#fff;padding:6px 14px;border-radius:99px;white-space:nowrap">Recorded on the real site, with sample clothes filled in for the tour · weather shown is an example</div>', clothes=16, burst=True, big=True, hold=4.0)
            await prog(1)
            await wait(0.6)

        state['rec'] = False
        await cdp.send('Page.stopScreencast')
        await wait(0.5)
        print('filmed', round(time.time() - T0, 1), 's wall,', len(frames), 'frames,', len(cuts), 'cuts')
        # timeline without the cut-out waits
        def out_t(t):
            return t - sum(min(c1, t) - c0 for c0, c1 in cuts if c0 < t)
        tl = [(out_t(t), pth) for t, pth in sorted(frames)]
        json.dump(tl, open(OUT + '/timeline.json', 'w'))
        print('video length', round(tl[-1][0] - tl[0][0], 1), 's')
        await b.close()

try:
    asyncio.run(main())
except Exception as e:
    print('FAILED:', str(e).split(chr(10))[0])
    raise
