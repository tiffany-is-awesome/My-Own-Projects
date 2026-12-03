"""Multi-currency stage D: combined figures. Cash flow nets an exchange to zero, totals and net worth convert foreign
money at today's rate, net worth names the part that comes from exchange-rate changes (not income), spending counts
foreign entries once at their date's rate, and exports and Sheets carry original amounts."""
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
    for pat in ['**/chart.umd.min.js', '**/cdn.tailwindcss.com/**', '**/supabase-js@2**', '**/js.puter.com/**']: pg.route(pat, lambda r: r.fulfill(body='', content_type='text/javascript'))
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(html.as_uri()); pg.wait_for_timeout(700)
    js = lambda code, *a: pg.evaluate(code, (a[0] if len(a) == 1 else list(a)) if a else None)
    setrate = lambda r: js("(r) => { (Store.state.settings ||= {}).fx = { 'USD>PHP@latest': { rate: r, date: '2026-12-02', source: 'European Central Bank reference rate', at: Date.now() } }; Store.save(); }", r)
    js("""() => { LS.removeItem('tiffo.biz.staff'); Store.state = Store.blank(); Store.state.currency = 'PHP'; Store.state.initialBalance = 20000; Store.save(); document.querySelectorAll('#authScreen,#onboarding').forEach(e => e && e.classList.add('hidden')); UI.applyCurrency();
      const u = Accounts.create('USD Savings', 'bank'); u.currency = 'USD'; Store.save(); }""")
    setrate(57.0)
    usd = js("() => Accounts.list().find(a => a.name === 'USD Savings').id")
    js("(u) => { UI.recordExchange(Accounts.DEFAULT, u, 10000, 175, '2026-12-01');  Store.addTransaction({ kind: 'expense', amount: 1140, category: 'Food', description: 'Dinner', date: '2026-12-02', accountId: u, fx: { code: 'USD', amount: 20, rate: 57, source: 'x', date: '2026-12-02' } }); UI.renderAll(); }", usd)
    ex = js("() => Store.state.transactions.find(t => t.ex).id")
    check('cash flow: an exchange is not money leaving', {'d': js("(id) => Accounts.cashDelta(Store.state.transactions.find(t => t.id === id))", ex)}, d=0)
    check('balances: dollars stay dollars; total converts at today’s rate', {'usd': js("(u) => Accounts.balance(Accounts.get(u))", usd), 'cash': js("() => Accounts.balance(Accounts.def())"), 'total': js("() => Accounts.total()")}, usd=155, cash=10000, total=10000 + 155 * 57)
    check('spending counts the foreign dinner once, at its date’s rate', {'out': js("() => Store.totals((t) => t.date.startsWith('2026-12')).expense"), 'in': js("() => Store.totals((t) => t.date.startsWith('2026-12')).income")}, out=1140, **{'in': 0})
    setrate(59.0); js("() => UI.renderAll()")
    nw = js("() => document.getElementById('nwConv').innerText")
    eff = js("(u) => Accounts.fxEffect(Accounts.get(u))", usd)
    check('net worth names the exchange-rate part, not as income', {'eff': eff, 'line': '+₱285.00 from exchange-rate changes on money in USD' in nw and 'isn’t income' in nw, 'income': js("() => Store.totals(() => true).income")}, eff=155 * 59 - (10000 - 1140), line=True, income=0)
    csv = js("() => { const r = Exporter.build(); return typeof r === 'string' ? r : JSON.stringify(r); }")
    check('CSV export carries original amounts', {'hdr': 'Original amount' in csv and 'Original currency' in csv, 'dinner': '20.00' in csv and 'USD' in csv, 'ex': '10000 → 175' in csv}, hdr=True, dinner=True, ex=True)
    js("() => { Nav.go('sheets'); const s = Sheets.create({ name: 'FX', ws: 'personal' }); s.tabs[0].links = [{ id: 'l1', src: 'transactions', c: 0, r: 0, period: 'month', from: '', to: '', kind: 'spend', cat: '', orig: true }]; Sheets.save(s); UI.shOpen(s.id); }"); pg.wait_for_timeout(80)
    row = js("() => { const t = UI.shTab(), b = UI.shBook(); return [5, 6, 7].map(c => b.value(t, c, 1)); }")
    check('Sheets: amount in pesos plus the original', {'row': json.dumps(row)}, row='[-1140, -20, "USD"]')
    js("() => { UI.shAddTab(); UI.sh.sel = { c: 0, r: 0, c2: 0, r2: 0 }; UI.shLinkForm(); }"); pg.wait_for_timeout(40)
    js("() => { const el = document.getElementById('fm_src'); el.value = 'transactions'; el.dispatchEvent(new Event('change', { bubbles: true })); }")
    pg.evaluate("async () => { await UI.submitForm(); }")
    check('a new table gets the original columns when there are foreign entries', {'orig': js("() => !!UI.shTab().links[0].orig"), 'h': js("() => UI.shBook().value(UI.shTab(), 7, 0)")}, orig=True, h='Original currency')
    check('TIFFO("balance") is the converted total', {'v': js("() => SheetLinks.figure(UI.shSheet(), ['balance'])")}, v=10000 + 155 * 59)
    if errs: fails.append('page errors: ' + '; '.join(errs[:3]))
    b.close()
print('\n'.join('FAIL ' + f for f in fails))
print(f"{passes}/{passes + len(fails)} currency report checks passed")
sys.exit(1 if fails else 0)
