"""Records page (was More and Reports): simple by default (three numbers, two charts, one table), More detail shows the rest: everything recorded, organized, with charts; Settings has its own page (⚙️ in the header);
the document translator and Scam Check are gone; saved documents still open."""
import sys, re, pathlib, json
from playwright.sync_api import sync_playwright
here = pathlib.Path(__file__).resolve().parent
html = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith('--') else here.parent / 'tiffo.html').resolve()
stub = "window.Chart=class{constructor(){}update(){}destroy(){}};Chart.defaults={font:{},color:''};"
fails, passes = [], 0
def check(label, got, **want):
    global passes
    bad = {k: (v, got.get(k)) for k, v in want.items() if got.get(k) != v}
    if bad: fails.append(f"{label}: " + ', '.join(f"{k} want {w} got {g}" for k, (w, g) in bad.items()))
    else: passes += 1
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(timezone_id='Asia/Manila', viewport={'width': 1200, 'height': 900}).new_page(); pg.add_init_script(stub)
    pg.clock.set_fixed_time('2026-12-03T10:00:00+08:00')
    for pat in ['**/chart.umd.min.js', '**/cdn.tailwindcss.com/**', '**/supabase-js@2**', '**/js.puter.com/**', '**/api.frankfurter.*/**']: pg.route(pat, lambda r: r.fulfill(body='', content_type='text/javascript'))
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(html.as_uri()); pg.wait_for_timeout(700)
    js = lambda code, *a: pg.evaluate(code, (a[0] if len(a) == 1 else list(a)) if a else None)
    def fill(k, v): pg.evaluate("([k, v]) => { const el = document.getElementById('fm_' + k); el.value = v; el.dispatchEvent(new Event('change', {bubbles: true})); }", [k, v])
    def submit(): return pg.evaluate("async () => { await UI.submitForm(); return document.getElementById('formModal').classList.contains('hidden') ? '' : (document.getElementById('fmError')?.innerText || 'still open'); }")
    def setv(id, v): js("([id, v]) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); }", [id, v])
    js("""() => { LS.removeItem('tiffo.biz.staff'); Store.state = Store.blank(); Store.state.currency = 'PHP'; Store.save(); document.querySelectorAll('#authScreen,#onboarding').forEach(e => e && e.classList.add('hidden')); UI.applyCurrency(); UI.renderAll(); }""")


    js("""() => { const g = Accounts.create('GCash', 'ewallet'); g.opening = 4000;
      Store.addTransaction({ kind: 'income', amount: 30000, category: 'Salary', description: 'Salary', date: '2026-11-30', accountId: Accounts.DEFAULT });
      Store.addTransaction({ kind: 'expense', amount: 350, category: 'Food', description: 'Jollibee', date: '2026-12-01', accountId: Accounts.DEFAULT });
      Store.addTransaction({ kind: 'expense', amount: 1800, category: 'Groceries', description: 'SM groceries', date: '2026-12-02', accountId: g.id });
      Bills.list().push({ id: uid(), name: 'Meralco', kind: 'bill', freq: 'month', category: 'Utilities', amount: 2800, nextDue: '2026-12-10', day: 10, createdAt: Date.now() });
      (Store.state.documents ||= []).push({ id: 'd1', name: 'Lease.txt', date: '2026-11-02', kind: 'contract', result: { title: 'Lease', summary: 'A one-year lease.', plainEnglish: [{ heading: 'Rent', plain: 'You pay rent monthly.' }], parties: [], risks: [], money: [] } });
      Store.save(); UI.renderAll(); }""")
    # 1. Navigation: Records replaces More and Reports; Settings is its own page
    check('Records in both nav bars, no More or Reports', {'top': js("() => !!document.querySelector('#topNav [data-nav=\"records\"]')"), 'bottom': js("() => !!document.querySelector('#bottomNav [data-nav=\"records\"]')"), 'more': js("() => !!document.querySelector('[data-nav=\"more\"],[data-nav=\"reports\"]')")}, top=True, bottom=True, more=False)
    vis = lambda: js("() => ['recview', 'summary', 'profit', 'spending', 'records', 'settings', 'morelinks'].map(t => !document.querySelector(`[data-tool=\"${t}\"]`).classList.contains('hidden'))")
    js("() => document.querySelector('#bottomNav [data-nav=\"records\"]').click()"); pg.wait_for_timeout(80)
    check('Records is one simple card by default', {'page': js("() => Nav.page"), 'on': vis()}, page='records', on=[True, False, False, False, False, False, False])
    js("() => document.querySelector('[data-rec-detail]').click()"); pg.wait_for_timeout(60)
    check('More detail shows summary, profit, spending, documents', {'on': vis()}, on=[True, True, True, True, True, False, False])
    js("() => document.querySelector('[data-rec-detail]').click()"); pg.wait_for_timeout(60)
    check('and hides them again', {'on': vis()}, on=[True, False, False, False, False, False, False])
    js("() => document.getElementById('settingsBtn').click()"); pg.wait_for_timeout(80)
    check('⚙️ opens Settings', {'page': js("() => Nav.page"), 'on': vis()}, page='settings', on=[False, False, False, False, False, True, True])
    js("() => { history.replaceState(null, '', '#reports'); Nav.read(); }")
    check('old #reports and #more links open Records', {'r': js("() => Nav.page"), 'm': js("() => { history.replaceState(null, '', '#more'); Nav.read(); return Nav.page; }")}, r='records', m='records')
    # 2. Three numbers, two charts
    js("() => { Nav.go('records'); UI.rec.period = 'month'; UI.renderRecView(); }"); pg.wait_for_timeout(80)
    txt = js("() => document.getElementById('recViewRoot').innerText")
    check('this month: came in, went out, left over', {'in': bool(re.search(r'Came in\s*\S?\s*₱0\b', txt)), 'out': '₱2,150' in txt, 'left': '−₱2,150' in txt}, **{'in': True}, out=True, left=True)
    vis2 = js("() => ({ spark: document.querySelectorAll('#recViewRoot polyline').length, acc: document.querySelectorAll('#recViewRoot figure')[2].querySelectorAll('li').length, top: document.querySelectorAll('#recViewRoot figure')[3].innerText })")
    check('more visuals: sparklines, money-by-account bars, biggest spending', {'spark': vis2['spark'], 'acc': vis2['acc'], 'top': 'Biggest spending' in vis2['top'] and 'Groceries' in vis2['top']}, spark=3, acc=2, top=True)
    js("() => document.querySelector('[data-rec-per=\"all\"]').click()"); pg.wait_for_timeout(60)
    txt = js("() => document.getElementById('recViewRoot').innerText")
    check('everything: the salary counts', {'in': '₱30,000' in txt, 'left': '₱27,850' in txt}, **{'in': True}, left=True)
    check('two charts', {'n': js("() => UI._recCharts.length")}, n=2)
    # 3. One table
    R = lambda: js("() => [...document.querySelectorAll('#recTable tbody tr[data-rs-row]')].map(r => r.innerText.replace(/\\s+/g, ' ').trim())")
    rows = R()
    check('money in & out, newest first, with a total', {'n': len(rows), 'first': 'SM groceries' in rows[0], 'total': 'Total · 3' in js("() => document.querySelector('#recTable tfoot').innerText")}, n=3, first=True, total=True)
    js("() => [...document.querySelectorAll('#recTable [data-rs-sort]')].find(b => b.innerText.startsWith('Amount')).click()"); pg.wait_for_timeout(40)
    check('sort by amount', {'first': 'SM groceries' in R()[0]}, first=True)
    js("() => { const i = document.getElementById('rsSearch'); i.value = 'jolli'; i.dispatchEvent(new Event('input', { bubbles: true })); }"); pg.wait_for_timeout(40)
    check('search', {'n': len(R()), 'hit': 'Jollibee' in R()[0], 'focus': js("() => document.activeElement?.id")}, n=1, hit=True, focus='rsSearch')
    js("() => document.querySelector('#recTable tr[data-rs-row]').click()"); pg.wait_for_timeout(60)
    check('tap a row opens that record', {'form': js("() => !document.getElementById('formModal').classList.contains('hidden')")}, form=True)
    js("() => UI.closeForm()")
    js("() => { Nav.go('records'); document.querySelector('#recTable [data-rec-tab=\"bills\"]').click(); }"); pg.wait_for_timeout(40)
    check('bills tab', {'r': R()}, r=[R()[0]] if R() and 'Meralco' in R()[0] else ['x'])
    js("""() => { const bz = Biz.create({ name: 'Sunny Side Bakery', type: 'food', cash: 1000, taxMode: 'none' }); Biz.col('bizItems').push({ id: 'it1', bizId: bz.id, name: 'Ensaymada', kind: 'product', price: 45, cost: 20, createdAt: Date.now() });
      Biz.recordSale(bz.id, { kind: 'sale', lines: [{ name: 'Ensaymada', itemId: 'it1', qty: 4, price: 45 }], accountId: Biz.accounts(bz.id)[0].id, paid: 180 }); Store.save(); Nav.go('records'); UI.renderRecView(); }""")
    js("() => document.querySelector('#recTable [data-rec-tab=\"biz\"]').click()"); pg.wait_for_timeout(60)
    check('a business shows its sales (and can switch)', {'n': len(R()), 'subs': js("() => document.querySelectorAll('#recTable [data-rec-sub]').length")}, n=1, subs=4)
    with pg.expect_download() as d:
        js("() => document.querySelector('#recTable [data-rs-csv]').click()")
    csv = open(d.value.path(), encoding='utf-8-sig').read()
    check('download as CSV', {'head': csv.splitlines()[0].startswith('Date,No.,Customer'), 'rows': len(csv.strip().splitlines())}, head=True, rows=2)
    n0 = js("() => Sheets.list().length")
    js("() => document.querySelector('#recTable [data-rs-sheet]').click()"); pg.wait_for_timeout(120)
    sh = js("() => { const s = Sheets.list().at(-1); return { src: s.tabs[0].links?.[0]?.src, page: Nav.page, cells: Object.keys(s.tabs[0].cells).length }; }")
    check('Open in Sheets makes a live linked table (no copies)', {'made': js("() => Sheets.list().length") - n0, **sh}, made=1, src='sales', page='sheets', cells=0)
    # 3b. Adding Tiffo records inside a sheet lays itself out neatly
    js("""() => { const sh = Sheets.create({ name: 'My Stuff', ws: 'personal' }); sh.tabs[0].cells['A1'] = { v: 'Category' }; sh.tabs[0].cells['B1'] = { v: 'Budget' }; Sheets.save(sh); Nav.go('sheets'); UI.shOpen(sh.id); UI.sh.sel = { c: 1, r: 1, c2: 1, r2: 1 }; UI.shLinkForm(); }""")
    pg.wait_for_timeout(60)
    d = js("() => ({ where: document.getElementById('fm_where')?.value, src: document.getElementById('fm_src')?.value })")
    check('busy tab: defaults to its own new tab, spending by category', d, where='tab', src='bycat')
    js("() => document.getElementById('fmSave').click()"); pg.wait_for_timeout(100)
    t = js("() => { const s = UI.shSheet(), t = UI.shTab(); return { tabs: s.tabs.map(x => x.name), at: [t.links[0].c, t.links[0].r], frozen: t.freezeR, widths: Object.keys(t.colW || {}).length, old: Object.keys(s.tabs[0].cells).length }; }")
    check('new tab, table at A1, header frozen, columns sized, old tab untouched', t, tabs=['Sheet1', 'Spending by category'], at=[0, 0], frozen=1, widths=5, old=2)
    rows = js("() => SheetLinks.SOURCES.bycat.rows({ period: 'all' }).map(r => r.vals[0] + ':' + r.vals[1])")
    check('categories make themselves, biggest first', {'rows': rows}, rows=['Groceries:1800', 'Food:350'])
    # 3c. An old, crowded table (like a budget template with a table dropped in at B2) tidies itself when opened
    js("""() => { const sh = Sheets.create({ name: 'Old Stuff', ws: 'personal' }), t = sh.tabs[0];
      ['Category', 'Budget', 'Spent (from Tiffo)', 'Left'].forEach((h, i) => t.cells[SheetFx.key(i, 0)] = { v: h });
      t.links = [{ id: 'old1', src: 'transactions', c: 1, r: 1, period: 'all', from: '', to: '', kind: '', cat: '' }]; Sheets.save(sh); window.__old = sh.id; Nav.go('sheets'); UI.shOpen(sh.id); }""")
    pg.wait_for_timeout(500)
    t = js("() => { const s = Sheets.get(window.__old); return { tabs: s.tabs.map(x => x.name), first: s.tabs[0].links?.length || 0, at: s.tabs[1] ? [s.tabs[1].links[0].c, s.tabs[1].links[0].r] : null, frozen: s.tabs[1]?.freezeR, typed: Object.keys(s.tabs[0].cells).length, toast: document.getElementById('toasts').innerText.includes('Tidied') }; }")
    check('crowded table moves itself to its own tab at A1, typed cells kept', t, tabs=['Sheet1', 'Transactions'], first=0, at=[0, 0], frozen=1, typed=4, toast=True)
    al = js("() => { const s = Sheets.get(window.__old), c = SheetLinks.build(s, s.tabs[1], s.tabs[1].links[0]); return [c.get('A1').fmt.align, c.get('F1').fmt.align, c.get('A2')?.fmt?.align]; }")
    check('headings line up with their columns', {'al': al}, al=['left', 'right', 'left'])
    # 5. Feedback lives in Settings, no floating button
    check('no floating Feedback button; one in Settings', {'float': js("() => !!document.querySelector('.sfb-btn')"), 'tag': js("() => document.querySelector('script[src*=\"feedback/widget.js\"]')?.dataset.button"), 'btn': js("() => { Nav.go('settings'); return !!document.querySelector('#morelinksRoot [data-feedback]'); }")}, float=False, tag='off', btn=True)
    js("() => { window.SiteFeedback = { open: () => { window.__fb = 1; } }; document.querySelector('#morelinksRoot [data-feedback]').click(); }")
    check('Send feedback opens the feedback box', {'o': js("() => window.__fb")}, o=1)
    # 4. Removed features are gone, saved documents still open
    check('translator and Scam Check removed', {'tr': js("() => !!document.querySelector('[data-tool=\"translator\"],[data-tool=\"scam\"]')"), 'eng': js("() => typeof ScamCheck")}, tr=False, eng='undefined')
    js("() => { Nav.go('records'); UI.renderRecords(); }"); pg.wait_for_timeout(60)
    js("() => document.querySelector('#recDocs [data-rdoc] .rdoc-open')?.click()"); pg.wait_for_timeout(60)
    check('a saved document opens in a pop-up', {'open': js("() => !document.getElementById('docViewer').classList.contains('hidden')"), 'txt': 'rent' in js("() => document.getElementById('docOutput').innerText").lower()}, open=True, txt=True)
    if errs: fails.append('page errors: ' + '; '.join(errs[:3]))
    b.close()
print('\n'.join('FAIL ' + f for f in fails))
print(f"{passes}/{passes + len(fails)} records page checks passed")
sys.exit(1 if fails else 0)
