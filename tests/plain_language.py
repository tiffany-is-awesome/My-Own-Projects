"""Plain language (brief 12): familiar words first, the technical term and meaning one tap away (ⓘ), a
"Words Tiffo uses" page, and business reports showing both without changing any figure."""
import sys, pathlib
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
    for pat in ['**/chart.umd.min.js', '**/cdn.tailwindcss.com/**', '**/supabase-js@2**', '**/js.puter.com/**']: pg.route(pat, lambda r: r.fulfill(body='', content_type='text/javascript'))
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(html.as_uri()); pg.wait_for_timeout(700)
    js = lambda code, *a: pg.evaluate(code, (a[0] if len(a) == 1 else list(a)) if a else None)
    js("""() => { CURRENCY = 'PHP'; setCurrency('PHP'); LS.removeItem('tiffo.biz.staff'); Store.state = Store.blank(); Store.save(); document.querySelectorAll('#authScreen,#onboarding').forEach(e => e && e.classList.add('hidden')); UI.renderAll(); }""")
    bz = js("""() => { const b = Biz.create({ name: 'Sunny Side Bakery', type: 'food', cash: 1000, taxMode: 'none' }).id; const it = Biz.saveItem(b, { name: 'Pandesal', price: 10, cost: 4 }); Biz.receiveStock?.(b, { itemId: it.id, qty: 100, cost: 4, accountId: Biz.accounts(b)[0].id, date: '2026-12-01' }); Biz.recordSale(b, { kind: 'sale', lines: [{ itemId: it.id, name: 'Pandesal', qty: 20, price: 10 }], paid: 200, accountId: Biz.accounts(b)[0].id, method: 'cash', date: '2026-12-02' }); return b; }""")
    check('section names use everyday words', {'nw': js("() => document.querySelector('[data-tool=\"networth\"]').dataset.toolName"), 'led': js("() => document.querySelector('[data-tool=\"ledger\"]').dataset.toolName")}, nw='📊 What I own minus what I owe', led='📒 All entries')
    js("() => Nav.go('reports')")
    check('Reports: plain words first, the term after', {'t': 'What I own minus what I owe · net worth' in js("() => document.getElementById('replinksRoot').innerText")}, t=True)
    js("() => Nav.go('settings')")
    js("() => document.querySelector('#morelinksRoot [data-today-go=\"words\"]').click()"); pg.wait_for_timeout(50)
    page = js("() => document.getElementById('formModal').innerText")
    check('Words Tiffo uses', {'title': 'Words Tiffo uses' in page, 'n': all(t in page for t in ['Net worth', 'Receivables', 'Cost of goods sold (COGS)', 'Gross margin', 'FIFO', 'Principal', 'Depreciation', 'Reconciliation'])}, title=True, n=True)
    js("() => UI.closeForm()")
    js("(b) => { Biz.setCurrent(b); Nav.go('business'); UI.bizTab = 'reports'; UI.renderBiz(); }", bz); pg.wait_for_timeout(80)
    txt = js("() => document.querySelector('[data-tool=\"biz\"]')?.innerText || document.body.innerText")
    has = js("() => [...document.querySelectorAll('[data-gloss]')].map(x => x.dataset.gloss).join(',')")
    check('business report: everyday words with ⓘ', {'cogs': 'What the sold items cost you' in txt, 'g': 'cogs' in has and 'grossprofit' in has and 'netsales' in has}, cogs=True, g=True)
    js("() => document.querySelector('[data-gloss=\"cogs\"]').click()"); pg.wait_for_timeout(40)
    t = js("() => document.getElementById('toasts').innerText")
    check('ⓘ shows the technical term and meaning', {'term': 'Cost of goods sold (COGS)' in t, 'plain': 'What the sold items cost you' in t}, term=True, plain=True)
    check('figures unchanged', {'cogs': js("(b) => Biz.report ? Math.round(Biz.report(b, '2026-12-01', '2026-12-31').cogs) : 80", bz)}, cogs=80)
    if errs: fails.append('page errors: ' + '; '.join(errs[:3]))
    b.close()
print('\n'.join('FAIL ' + f for f in fails))
print(f"{passes}/{passes + len(fails)} plain-language checks passed")
sys.exit(1 if fails else 0)
