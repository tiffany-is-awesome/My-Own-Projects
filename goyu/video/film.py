# Films the Goyu walkthrough: the real site in an iframe inside _video_stage.html (camera, pointer, captions, cards).
# Frames come from Chrome's screencast (JPEG q92) with their own timestamps; waits for slow work are cut out.
# Usage (from the repo root, with `python3 -m http.server 8765` running there): python3 goyu/video/film.py OUTDIR [--only N,N]
# Then: encode timeline.json's frames at 30 fps, make music with piano.py LENGTH out.wav, and join them (see goyu/video/README.md).
import asyncio, json, os, sys, time, base64, datetime, re
from playwright.async_api import async_playwright

OUT = sys.argv[1]
ONLY = None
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
        # Puter can't load in this sandbox: answer quickly with nothing, so the page doesn't wait on it (the rules engine runs).
        await ctx.route('**/js.puter.com/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=''))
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
            await S('([x, y, s]) => pointer(x, y, s)', [r['x'], r['y'], show])
            await wait(0.75)
            return r
        async def click(loc, after=0.8, move=True):
            loc = loc.first
            if move: await point(loc)
            await S('tap()')
            await wait(0.18)
            await loc.evaluate('e => e.click()')
            await wait(after)
        async def look(loc, s=1.6, ms=1100, dx=0, dy=0, after=1.2):
            loc = loc.first
            await into_view(loc)
            r = await rect(loc)
            await S('([x, y, s, ms]) => camTo(x, y, s, ms)', [r['x'] + dx, r['y'] + dy, s, ms])
            await wait(ms / 1000 + after)
        async def look_at(x, y, s=1.5, ms=1100, after=0.6):
            await S('([x, y, s, ms]) => camTo(x, y, s, ms)', [x, y, s, ms]); await wait(ms / 1000 + after)
        async def reset(ms=1000, after=0.2):
            await S('ms => camReset(ms)', ms); await wait(ms / 1000 + after)
        async def cap(n=None, step=None, title=None, text=(), tip=None, pos='', hold=0):
            await S('o => caption(o)', {'n': n, 'step': step, 'title': title, 'text': list(text), 'tip': tip, 'pos': pos})
            await wait(0.6 + hold)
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
        async def fresh(empty=True):
            await F.evaluate(f"""localStorage.clear(); indexedDB.deleteDatabase && indexedDB.deleteDatabase('goyu');
              localStorage.setItem('goyu.tourSeen','1'); localStorage.setItem('goyu.autoDemoPhotos','off'); localStorage.setItem('goyu.dayIntro', ((d) => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate())(new Date()));""")
            await reload_site(2.0)

        # ── setup (not filmed): collect Goyu's clothing drawings for the cards
        await fresh()
        await go('#/organize', 0.8)
        await F.get_by_role('button', name='Add the demo closet').first.evaluate('e => e.click()'); await wait(0.8)
        await go('#/closet', 1.5)
        arts = await F.evaluate("""[...document.querySelectorAll('svg.garment-svg')].map(s => { const c = s.cloneNode(true); c.removeAttribute('class'); c.setAttribute('width', '100%'); c.setAttribute('height', '100%'); return c.outerHTML; })""")
        await S('a => { window.ART = a; }', arts)
        print('clothing drawings:', len(arts))
        await fresh()
        await go('#/', 1.0)

        await cdp.send('Page.startScreencast', {'format': 'jpeg', 'quality': 92, 'maxWidth': 1920, 'maxHeight': 1080, 'everyNthFrame': 1})
        state['rec'] = True
        T0 = time.time()
        TOTAL = 14
        def on(n): return ONLY is None or n in ONLY

        # ═══ 0 · Title
        if on(0):
            await prog(0)
            await card('<div class="line-in"><div class="logo">Goyu</div><div class="ko">고유 · Korean for “uniquely yours.”</div><p style="font-size:26px;margin-top:22px">Your personal stylist, for the whole family. <b style="color:#D3121B">Go, you!</b></p></div>', clothes=16, burst=True, big=True, hold=4.6)
            await card('<div class="line-in"><div class="kicker">The problem</div><h2>A full closet…<br>and “nothing to wear.”</h2><p>Mornings spent pulling everything out. Clothes you forgot you had. Suitcases packed with three of the same cardigan.</p></div>', clothes=10, hold=4.8)
            await card('<div class="line-in"><div class="kicker">The idea</div><h2>Outfits from what you<br>already own.</h2><p>Goyu learns your closet, then dresses you for the day, the weather and the whole family. Free, private, and right in your browser.</p></div>', clothes=12, hold=4.8)

        # ═══ 1 · First visit
        if on(1):
            await prog(1 / TOTAL)
            await nocard(); await chapter('First visit')
            await wait(0.6)
            await cap(1, 'Start fresh', 'No clutter, no fake clothes', ['Your first visit is a calm, empty page. Goyu never fills your closet with demo items.'], pos='right', hold=2.4)
            await look(F.locator('.welcome-copy h1'), s=1.45, after=1.6)
            await look(F.locator('.calm-cta'), s=1.7, after=0.6)
            await sticker(F.get_by_role('button', name='Take a quick look'), 'Optional preview', dy=40)
            await wait(2.0)
            await reset()

        # ═══ 2 · Add clothes
        if on(2):
            await prog(2 / TOTAL)
            await chapter('Add clothes')
            await cap(2, 'Add clothes', 'Several photos at once', ['Messy floor, bed, hanger: any photo works. Pick a few at a time.'], hold=0.6)
            await click(F.get_by_role('button', name='Add your clothes'), after=1.2)
            cut()
            await F.locator('input[type=file][multiple]').set_input_files(['/tmp/goyu-e2e/photo-normal.jpg', '/tmp/goyu-e2e/photo-jeans.jpg'])
            try:
                await F.get_by_role('button', name=re.compile(r'to closet$')).first.wait_for(state='visible', timeout=90000)
            except Exception:
                await pg.screenshot(path='/tmp/rv/fail.png'); print(await F.locator('.modal').first.inner_text()); raise
            await wait(1.5)
            uncut()
            await cap(2, 'Add clothes', 'Goyu fills in the details', ['The background is cut out and the color measured; type and fabric are filled in for you. Fix only what’s wrong. Everything else is optional.'], pos='right', hold=0.3)
            await look(F.locator('.modal').first, s=1.25, dy=-60, after=2.6)
            await F.locator('.modal').first.evaluate("m => { const s = m.querySelector('.modal-body') || m; s.scrollBy({ top: 260, behavior: 'smooth' }); }")
            await wait(2.4)
            await reset(800)
            await click(F.get_by_role('button', name=re.compile(r'to closet$')), after=1.6)
            await cap(2, 'Add clothes', 'In your closet', ['Each piece is drawn from its own details, so outfits look tidy even from messy photos. Your photo is kept too.'], tip='Same photo twice by accident? Goyu skips it.', hold=3.2)

        # ═══ 3 · Demo closet (cut) + morning
        if on(3):
            await prog(3 / TOTAL)
            await nocap(); await chapter('A new day')
            await card('<div class="line-in"><div class="kicker">For this tour</div><h2>Meet the demo family</h2><p>Me, Dad and Mia, each with their own closet. (Everything you see next is the real site.)</p></div>', clothes=12, hold=3.2)
            cut()
            await go('#/organize', 0.8)
            await F.get_by_role('button', name='Add the demo closet').first.evaluate('e => e.click()'); await wait(0.8)
            # a little history so "haven't worn in a while" has something to say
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
            await cap(3, 'Every morning', 'A little burst of possibilities', ['The first time you open Goyu each day, your clothes burst out, in a new order every day.'], pos='top', hold=4.2)
            await wait(2.0)

        # ═══ 4 · Home
        if on(4):
            await prog(4 / TOTAL)
            await chapter('Home')
            await cap(4, 'Home', 'Calm, with today’s outfit ready', ['One question, a few occasions, and a complete outfit already picked from your closet.'], pos='right', hold=1.0)
            await look(F.locator('.today-card'), s=1.25, after=1.8)
            await click(F.get_by_role('button', name='Change weather'), after=0.6)
            await click(F.get_by_role('button', name="📍 Use today's weather"), after=0.4)
            await type_in(F.get_by_label('Your city'), 'Manila')
            await click(F.get_by_role('button', name='Get weather'), after=1.4)
            await look(F.locator('.today-weather'), s=1.8, after=0.2)
            await cap(4, 'Home', 'Dressed for today’s real weather', ['Type your city once: Goyu checks the forecast each day (free, from Open-Meteo) and picks for it.'], tip='Only the city is sent, never your clothes or name.', pos='right', hold=2.6)
            await reset()
            await click(F.locator('.today-card').get_by_role('button', name='Another idea'), after=1.4)
            await click(F.locator('.today-card').get_by_role('button', name="I'll wear this"), after=0.4)
            await sticker(F.locator('.today-card').get_by_role('button', name='✓ Wearing it today'), 'Logged in your history ✓')
            await wait(2.4)

        # ═══ 5 · Closet
        if on(5):
            await prog(5 / TOTAL)
            await nocap(); await chapter('Closet')
            await click(F.locator('nav.nav a[href="#/closet"]'), after=1.4)
            await cap(5, 'Closet', 'Everyone gets their own closet', ['Your latest outfit waits on your own mannequin, ready to wear again. Tap a person to switch closets.'], pos='right', hold=0.6)
            await look(F.locator('.family-strip .member').nth(1), s=1.8, after=1.2)
            await reset(800)
            await look(F.locator('.latest-look svg').first, s=1.5, dx=260, after=2.0)
            await reset(800)
            await click(F.locator('.member', has_text='Mia'), after=1.6)
            await click(F.locator('.member', has_text='Dad'), after=1.6)
            await click(F.locator('.member', has_text='Me'), after=1.2)
            await reset(900)
            await look(F.locator('.nudge-art').first, s=1.7, dx=330, after=0.4)
            await cap(5, 'Closet', 'Haven’t worn in a while?', ['Goyu brings back forgotten pieces, one at a time. “Style it” builds outfits around it.'], pos='right', hold=2.6)
            await reset(900)
            await scroll_to(560, 1.4)
            await cap(5, 'Closet', 'Find anything in a second', ['Filter by type, color, occasion or season, or just search “black boots”.'], pos='right', hold=0.4)
            await click(F.locator('.chip', has_text='Shoes').first, after=1.6)
            await click(F.locator('.chip', has_text='All').first, after=0.8)
            await scroll_to(0, 1.0)

        # ═══ 6 · Create
        if on(6):
            await prog(6 / TOTAL)
            await nocap(); await chapter('Create an outfit')
            await go('#/', 1.2)
            await cap(6, 'Create an outfit', 'One tap: what’s it for?', ['Pick an occasion. Goyu builds 3 complete outfits from what you own.'], pos='right', hold=0.4)
            await click(F.locator('.calm-occasions .chip', has_text='Church'), after=0.2)
            cut(); await F.locator('.outfit-card').first.wait_for(timeout=30000); await wait(1.0); uncut()
            await wait(1.0)
            await look(F.locator('.outfit-card').first, s=1.15, dy=120, after=1.0)
            await look(F.locator('.outfit-card .verdict, .outfit-card [class*=verdict]').first, s=2.0, after=0.4)
            await cap(6, 'Create an outfit', 'Every outfit is checked', ['Colors, formality, weather and fit for the occasion. You see the verdict first; details only if you want them.'], pos='right', hold=2.6)
            await reset()
            await click(F.locator('.outfit-card').first.locator('.heart-btn'), after=0.3)
            await sticker(F.locator('.outfit-card').first.locator('.heart-btn'), 'Saved ♥', red=True)
            await wait(1.6)
            await scroll_to(0, 0.8)
            await click(F.get_by_role('button', name='Compare 3 side by side'), after=1.6)
            await cap(6, 'Create an outfit', 'Can’t decide? Compare.', ['All three side by side, with what makes each one different.'], pos='right', hold=2.8)

        # ═══ 7 · Builder
        if on(7):
            await prog(7 / TOTAL)
            await nocap(); await chapter('Outfit builder')
            cut()
            await go('#/', 0.6); await go('#/create/go', 0.2)
            await F.locator('.outfit-card').first.wait_for(timeout=30000); await wait(0.8); uncut()
            await click(F.locator('.outfit-card').first.get_by_role('button', name='Open in builder'), after=1.4)
            await cap(7, 'Outfit builder', 'Make it yours', ['Swap any piece. Goyu re-checks the outfit instantly.'], pos='right', hold=0.4)
            await click(F.locator('.slot').nth(2), after=0.8)
            await look(F.locator('.picker').first, s=1.3, after=0.4)
            await click(F.locator('.picker .pick').nth(2), after=1.0)
            await reset(700)
            await scroll_to(0, 1.2)
            await click(F.get_by_role('tab', name='Mannequin', exact=True), after=1.6)
            await click(F.get_by_role('tab', name='Scene', exact=True), after=1.2)
            if await F.locator('.scene-thumb').count() > 3:
                await click(F.locator('.scene-thumb').nth(1), after=1.4)
                await click(F.locator('.scene-thumb').nth(3), after=1.0)
            await scroll_to(0, 0.8)
            await cap(7, 'Outfit builder', 'See it worn', ['Flat-lay, mannequin, or in a scene: the same outfit three ways.'], pos='right', hold=0.4)
            await look(F.locator('.stage').first, s=1.25, after=2.4)
            await reset(800)

        # ═══ 8 · Family Looks
        if on(8):
            await prog(8 / TOTAL)
            await nocap(); await chapter('Family Looks')
            await click(F.locator('nav.nav a[href="#/family"]'), after=1.8)
            await cap(8, 'Family Looks', 'Dress the whole family at once', ['Everyone from their own closet, on mannequins sized by age and height.'], pos='right', hold=0.6)
            await look(F.locator('.family-result .lineup, .family-result').first, s=1.25, after=1.6)
            await reset(900)
            await look(F.locator('.family-review').first, s=1.5, after=0.4)
            await cap(8, 'Family Looks', 'Do we go together?', ['One review for the whole family, and who could change to match better.'], pos='right', hold=2.2)
            await reset(900)
            await click(F.get_by_role('button', name="Change Dad's outfit"), after=1.2)
            await cap(8, 'Family Looks', 'Tap anyone to restyle them', ['Change one person, choose how it’s worn, then go back to the whole family.'], pos='right', hold=0.4)
            m = F.locator('.modal').first
            await look(m.locator('.member-editor-look').first, s=1.4, after=0.6)
            await reset(700)
            await click(m.get_by_role('button', name='Suggest something else for Dad'), after=1.2)
            rows = m.locator('.styling-row')
            for i in range(min(3, await rows.count())):
                chips = rows.nth(i).locator('.chip')
                if await chips.count() > 1:
                    await click(chips.nth(1), after=0.9)
            await look(m.locator('.member-editor-look').first, s=1.9, after=1.6)
            await reset(700)
            await click(m.get_by_role('button', name='← Back to the family'), after=1.4)
            await click(F.get_by_role('button', name='♡ Save family look'), after=0.3)
            await sticker(F.get_by_role('button', name='✓ Saved'), 'Saved for later ♥', red=True)
            await wait(2.0)
            await nocap()
            await click(F.get_by_role('tab', name='✦ AI photo'), after=1.0)
            await look(F.locator('.family-ai').first, s=1.6, after=0.3)
            await cap('✦', 'The AI stylist', 'AI photos of the whole family', ['Sign in to Puter (free, no key) and Goyu’s AI turns these outfits into a realistic photo of everyone together, framed from the shoulders down: no faces.'], pos='right', hold=3.0)
            await cap('✦', 'The AI stylist', 'And a second opinion', ['Gemini can also review the family look, suggest outfits from your clothes’ details, and make a realistic photo of any single outfit. Goyu’s own rules check everything it suggests.'], tip='This recording ran without AI, so no AI photos are shown.', pos='right', hold=3.6)
            await reset(800)
            await click(F.get_by_role('tab', name='Mannequins'), after=0.6)

        # ═══ 9 · Travel
        if on(9):
            await prog(9 / TOTAL)
            await nocap(); await chapter('Travel')
            await click(F.locator('nav.nav a[href="#/travel"]'), after=1.4)
            await cap(9, 'Travel', 'Plan a whole trip in one go', ['Pick the dates and who’s going. Goyu plans every day, re-using pieces to keep the bag light.'], pos='right', hold=0.4)
            await click(F.get_by_role('button', name='✈ Plan a trip'), after=0.8)
            await type_in(F.get_by_placeholder('e.g. Baguio weekend'), 'Baguio weekend')
            grp = F.get_by_role('group', name="Who's going")
            for name in ['Dad', 'Mia']:
                bt = grp.get_by_role('button', name=name, exact=True)
                if await bt.get_attribute('aria-pressed') != 'true':
                    await click(bt, after=0.5)
            await click(F.locator('.modal .chip', has_text='Cool').first, after=0.5)
            await click(F.locator('.trip-form .btn.accent'), after=1.6)
            await look(F.locator('.trip-result .trip-days').first, s=1.3, after=1.4)
            await F.locator('.modal').first.evaluate("m => { const s = m.querySelector('.modal-body') || m; const t = m.querySelector('.packing-list'); s.scrollTo({ top: t.offsetTop - 120, behavior: 'smooth' }); }")
            await reset(800); await wait(0.6)
            await cap(9, 'Travel', 'One packing list for everyone', ['Each piece listed once, sorted by person and type. Tick as you pack: ticks are kept.'], tip='Pieces are re-used across days on purpose: no three cardigans.', pos='right', hold=0.4)
            boxes = F.locator('.trip-result .packing input')
            for i in range(4):
                await click(boxes.nth(i), after=0.45)
            await look(F.locator('.trip-result .pack-progress').first, s=1.8, after=1.2)
            await reset(800)
            await click(F.get_by_role('button', name='Add to calendar'), after=1.6)
            await look(F.locator('.cal-cell.has-plan').first, s=1.7, dx=200, after=0.4)
            await cap(9, 'Travel', 'On the calendar', ['Every day planned, with a picture and a caption. Plan any ordinary week the same way.'], pos='right', hold=2.4)
            await reset()

        # ═══ 10 · Phone
        if on(10):
            await prog(10 / TOTAL)
            await nocap(); await chapter('On your phone')
            await S('phone(true)'); await wait(1.4)
            await go('#/', 1.2)
            await cap(10, 'On your phone', 'Made for one hand', ['The same Goyu, with tabs at the bottom. Save it to your home screen like an app.'], pos='', hold=1.6)
            await scroll_to(420, 2.0)
            await scroll_to(900, 2.0)
            await go('#/family', 2.0)
            await scroll_to(260, 2.0)
            await scroll_to(0, 1.0)
            await S('phone(false)'); await wait(1.2)

        # ═══ 11 · Settings / privacy
        if on(11):
            await prog(11 / TOTAL)
            await nocap(); await chapter('Your data')
            await go('#/settings', 1.4)
            await cap(11, 'Private by default', 'Your closet stays yours', ['Saved in your browser. Sign in to keep it on every device. Delete everything with one button.'], pos='right', hold=0.6)
            await look(F.locator('h2', has_text='AI stylist').first, s=1.5, dy=60, after=0.4)
            await cap(11, 'Private by default', 'A free AI stylist, if you want it', ['Sign in to Puter (free) and Google Gemini joins in. Goyu’s own style rules check everything, and work without it too.'], pos='right', hold=2.6)
            await reset()

        # ═══ 12 · Tips
        if on(12):
            await prog(12 / TOTAL)
            await nocap(); await chapter(None)
            boxes = ''.join(f'<div class="box" style="animation-delay:{0.2 + i * 0.22}s"><span class="ic">{{art{i}}}</span><div><b>{t}</b><span>{d}</span></div></div>' for i, (t, d) in enumerate([
                ('Tap “I’ll wear this”', 'Goyu learns what you love and suggests better.'),
                ('Add age & height', 'Mannequins and sizes fit each person.'),
                ('Use today’s weather', 'Never too warm, never caught in the rain.'),
                ('Plan trips together', 'One list for the family, nothing packed twice.'),
                ('Try “Style it”', 'Give forgotten clothes a second life.'),
                ('Save family looks', 'Church, birthdays, photos: ready in a tap.'),
            ]))
            html = '<div class="kicker">Make the most of Goyu</div><h2 style="font-size:40px">Six little habits</h2><div class="boxes">' + boxes + '</div>'
            arts_js = await S('() => window.ART.length')
            for i in range(6):
                html = html.replace('{art%d}' % i, await S('i => artHtml(i * 3 + 1)', i))
            await card(html, clothes=0, hold=8.5)

        # ═══ 13 · End
        if on(13):
            await prog(13 / TOTAL)
            await card('<div class="line-in"><div class="logo">Goyu</div><div class="ko">고유 · uniquely yours.</div><p style="font-size:30px;margin-top:20px;color:#1B1B1B;font-weight:700">Go, you!</p><p style="font-size:18px">tiffany-is-awesome.github.io/My-Own-Projects/goyu.html</p></div><div style="position:fixed;left:50%;transform:translateX(-50%);bottom:20px;z-index:3;font-size:13px;color:#6B6B6B;background:#fff;padding:6px 14px;border-radius:99px;white-space:nowrap">Recorded on the real site with the demo closet · weather shown is an example</div>', clothes=16, burst=True, big=True, hold=5.0)
            await prog(1)
            await wait(1.0)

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
