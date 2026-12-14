"""Records page (was More, and now includes Reports): everything recorded, organized, with charts; Settings has its own page (⚙️ in the header);
the document translator and Scam Check are gone; saved documents still open."""
import sys, pathlib, json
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
    # 1. Navigation: Records replaces More; Settings is its own page
    check('Records in both nav bars, no More', {'top': js("() => !!document.querySelector('#topNav [data-nav=\"records\"]')"), 'bottom': js("() => !!document.querySelector('#bottomNav [data-nav=\"records\"]')"), 'more': js("() => !!document.querySelector('[data-nav=\"more\"]')")}, top=True, bottom=True, more=False)
    js("() => document.querySelector('#bottomNav [data-nav=\"records\"]').click()"); pg.wait_for_timeout(80)
    on = js("() => ['recview', 'records', 'settings', 'morelinks'].map(t => !document.querySelector(`[data-tool=\"${t}\"]`).classList.contains('hidden'))")
    check('Records page shows records, not settings', {'page': js("() => Nav.page"), 'on': on}, page='records', on=[True, True, False, False])
    js("() => document.getElementById('settingsBtn').click()"); pg.wait_for_timeout(80)
    on = js("() => ['recview', 'records', 'settings', 'morelinks'].map(t => !document.querySelector(`[data-tool=\"${t}\"]`).classList.contains('hidden'))")
    check('⚙️ opens Settings with backup and everything else', {'page': js("() => Nav.page"), 'on': on, 'tip': js("() => !document.getElementById('tipCard').classList.contains('page-off')")}, page='settings', on=[False, False, True, True], tip=True)
    js("() => { history.replaceState(null, '', '#more'); Nav.read(); }")
    check('old #more links open Records', {'p': js("() => Nav.page")}, p='records')
    js("() => { history.replaceState(null, '', '#reports'); Nav.read(); Nav.go(Nav.page); }"); pg.wait_for_timeout(60)
    on = js("() => ['recview', 'summary', 'spending', 'profit', 'records'].map(t => !document.querySelector(`[data-tool=\"${t}\"]`).classList.contains('hidden'))")
    check('Reports and Records are one page', {'p': js("() => Nav.page"), 'on': on, 'tab': js("() => !!document.querySelector('[data-nav=\"reports\"]')")}, p='records', on=[True, True, True, True, True], tab=False)
    # 2. Records content
    js("() => Nav.go('records')"); pg.wait_for_timeout(80)
    txt = js("() => document.getElementById('recViewRoot').innerText")
    check('tiles and groups', {'entries': 'Entries in 2026' in txt, 'money': 'Money entries' in txt, 'bills': 'Bills & subscriptions' in txt, 'docs': 'Documents' in txt, 'notes': 'Notes' in txt, 'sheets': 'Sheets' in txt},
          entries=True, money=True, bills=True, docs=True, notes=True, sheets=True)
    canv = js("() => ['recChartFlow', 'recChartCats', 'recChartWhere', 'recChartNW'].map(id => !!document.getElementById(id))")
    check('four charts drawn', {'c': canv, 'n': js("() => UI._recCharts.length")}, c=[True, True, True, True], n=4)
    cnt = js("() => [...document.querySelectorAll('#recViewRoot summary')].map(s => s.innerText.replace(/\\s+/g, ' ').trim())")
    check('group counts are real', {'money': any('Money entries' in c and c.endswith('3') for c in cnt), 'acc': any('Accounts' in c and c.endswith('2') for c in cnt), 'bills': any('Bills' in c and c.endswith('1') for c in cnt)}, money=True, acc=True, bills=True)
    js("() => document.querySelector('#recViewRoot [data-rec-go=\"plan\"]').click()"); pg.wait_for_timeout(60)
    check('a tile opens its page', {'p': js("() => Nav.page")}, p='plan')
    # 3. Removed features are gone, saved documents still open
    check('translator and Scam Check removed', {'tr': js("() => !!document.querySelector('[data-tool=\"translator\"]')"), 'sc': js("() => !!document.querySelector('[data-tool=\"scam\"]')"), 'eng': js("() => typeof ScamCheck")}, tr=False, sc=False, eng='undefined')
    js("() => { Nav.go('records'); UI.renderRecords(); }"); pg.wait_for_timeout(60)
    js("() => document.querySelector('#recDocs [data-rdoc] .rdoc-open')?.click()"); pg.wait_for_timeout(60)
    check('a saved document opens in a pop-up', {'open': js("() => !document.getElementById('docViewer').classList.contains('hidden')"), 'txt': 'rent' in js("() => document.getElementById('docOutput').innerText").lower()}, open=True, txt=True)
    js("() => document.getElementById('docViewerClose').click()")
    check('and closes', {'c': js("() => document.getElementById('docViewer').classList.contains('hidden')")}, c=True)
    # 4. Record sheets: every record in rows
    js("""() => { const bz = Biz.create({ name: 'Sunny Side Bakery', type: 'food', cash: 1000, taxMode: 'none' }); Biz.col('bizItems').push({ id: 'it1', bizId: bz.id, name: 'Ensaymada', kind: 'product', price: 45, cost: 20, createdAt: Date.now() });
      Biz.recordSale(bz.id, { kind: 'sale', lines: [{ name: 'Ensaymada', itemId: 'it1', qty: 4, price: 45 }], accountId: Biz.accounts(bz.id)[0].id, paid: 180 }); Store.save(); Nav.go('records'); UI.recSheet.tab = 'transactions'; UI.recSheet.biz = null; UI.recSheet.period = 'all'; UI.renderRecSheet(); }""")
    pg.wait_for_timeout(60)
    R = lambda: js("() => [...document.querySelectorAll('#recSheetRoot tbody tr[data-rs-row]')].map(r => r.innerText.replace(/\\s+/g, ' ').trim())")
    rows = R()
    check('money entries in rows, newest first, with a total', {'n': len(rows), 'first': 'SM groceries' in rows[0], 'total': 'Total' in js("() => document.querySelector('#recSheetRoot tfoot').innerText")}, n=3, first=True, total=True)
    js("() => [...document.querySelectorAll('#recSheetRoot [data-rs-sort]')].find(b => b.innerText.startsWith('Amount')).click()"); pg.wait_for_timeout(40)
    check('sort by amount (smallest first)', {'first': 'SM groceries' in R()[0]}, first=True)
    js("() => { const i = document.getElementById('rsSearch'); i.value = 'jolli'; i.dispatchEvent(new Event('input', { bubbles: true })); }"); pg.wait_for_timeout(40)
    check('search', {'rows': R(), 'focus': js("() => document.activeElement?.id")}, rows=[R()[0]] if len(R()) == 1 and 'Jollibee' in R()[0] else ['x'], focus='rsSearch')
    js("() => document.querySelector('#recSheetRoot tr[data-rs-row]').click()"); pg.wait_for_timeout(60)
    check('tap a row opens that record', {'form': js("() => !document.getElementById('formModal').classList.contains('hidden')"), 'title': 'Jollibee' in js("() => document.getElementById('formModal').innerText") or 'Edit' in js("() => document.getElementById('formModal').innerText")}, form=True, title=True)
    js("() => UI.closeForm()")
    js("() => { Nav.go('records'); document.querySelector('#recSheetRoot [data-rs-tab=\"sales\"]').click(); }"); pg.wait_for_timeout(60)
    check('a business tab shows its sales', {'rows': len(R()), 'tabs': js("() => document.querySelectorAll('#recSheetRoot [data-rs-biz]:not([data-rs-biz=\"\"])').length")}, rows=1, tabs=4)
    with pg.expect_download() as d:
        js("() => document.querySelector('#recSheetRoot [data-rs-csv]').click()")
    path = d.value.path(); csv = open(path, encoding='utf-8-sig').read()
    check('CSV download of the tab', {'head': csv.splitlines()[0].startswith('Date,No.,Customer'), 'rows': len(csv.strip().splitlines())}, head=True, rows=2)
    n0 = js("() => Sheets.list().length")
    js("() => document.querySelector('#recSheetRoot [data-rs-sheet]').click()"); pg.wait_for_timeout(120)
    sh = js("() => { const s = Sheets.list().at(-1); return { ws: s.ws, src: s.tabs[0].links?.[0]?.src, page: Nav.page }; }")
    check('Open as a sheet makes a live linked table', {'made': js("() => Sheets.list().length") - n0, **sh}, made=1, ws=js("() => Biz.list()[0].id"), src='sales', page='sheets')
    check('records are never copied into the sheet', {'cells': js("() => Object.keys(Sheets.list().at(-1).tabs[0].cells).length")}, cells=0)
    if errs: fails.append('page errors: ' + '; '.join(errs[:3]))
    b.close()
print('\n'.join('FAIL ' + f for f in fails))
print(f"{passes}/{passes + len(fails)} records page checks passed")
sys.exit(1 if fails else 0)
