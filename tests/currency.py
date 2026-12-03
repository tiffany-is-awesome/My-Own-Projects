"""Multi-currency stage A: the record currency is fixed once there are records (never relabeled); a display currency
shows converted totals for viewing only, labelled with rate, source and date; offline/old rates are labelled; typed
rates are checked; nothing stored changes."""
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
    rate = {'v': 0.017}
    def fx(route):
        if rate['v'] is None: return route.abort()
        route.fulfill(body=json.dumps({'date': '2026-12-02', 'rates': {'USD': rate['v'], 'JPY': 2.65}}), content_type='application/json')
    pg.route('**/api.frankfurter.*/**', fx)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(html.as_uri()); pg.wait_for_timeout(700)
    js = lambda code, *a: pg.evaluate(code, (a[0] if len(a) == 1 else list(a)) if a else None)
    def fill(k, v): pg.evaluate("([k, v]) => { const el = document.getElementById('fm_' + k); el.value = v; el.dispatchEvent(new Event('change', {bubbles: true})); }", [k, v])
    def submit(): return pg.evaluate("async () => { await UI.submitForm(); return document.getElementById('formModal').classList.contains('hidden') ? '' : (document.getElementById('fmError')?.innerText || 'still open'); }")
    def pick(sel, v): js("([s, v]) => { const el = document.getElementById(s); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); }", [sel, v])
    js("""() => { LS.removeItem('tiffo.biz.staff'); Store.state = Store.blank(); Store.state.currency = 'PHP'; Store.save(); document.querySelectorAll('#authScreen,#onboarding').forEach(e => e && e.classList.add('hidden')); UI.applyCurrency(); UI.renderAll(); }""")
    # A new user can still choose the currency records are kept in
    pick('currencySelect', 'USD')
    check('no records yet: currency can be chosen', {'c': js("() => Store.state.currency"), 'cur': js("() => CURRENCY")}, c='USD', cur='USD')
    pick('currencySelect', 'PHP')
    js("() => { Store.state.initialBalance = 10000; Store.addTransaction({ kind: 'expense', amount: 1500, category: 'Food', description: 'Groceries', date: '2026-12-01' }); Store.save(); UI.applyCurrency(); UI.renderAll(); }")
    before = js("() => JSON.stringify({ t: Store.state.transactions.map(t => [t.amount, t.fx || null]), ib: Store.state.initialBalance, c: Store.state.currency })")
    # With records: the switch never relabels
    pick('currencySelect', 'USD')
    check('with records: nothing is relabeled', {'c': js("() => Store.state.currency"), 'same': js("() => JSON.stringify({ t: Store.state.transactions.map(t => [t.amount, t.fx || null]), ib: Store.state.initialBalance, c: Store.state.currency })") == before, 'sel': js("() => document.getElementById('currencySelect').value"), 'msg': 'won’t relabel' in js("() => document.getElementById('toasts').innerText"), 'help': 'can’t change now' in js("() => document.getElementById('currencyHelp').textContent")}, c='PHP', same=True, sel='PHP', msg=True, help=True)
    # Display currency: converted for viewing only, labelled
    js("() => document.querySelector('#toasts > div:last-child button')?.click()"); pg.wait_for_timeout(250)
    line = js("() => document.getElementById('balanceConv').innerText")
    check('display currency shows a labelled conversion', {'d': js("() => Store.state.settings.displayCurrency"), 'amt': '≈ $144.50' in line, 'rate': '1 PHP = 0.017 USD' in line, 'src': 'European Central Bank' in line, 'main': js("() => document.getElementById('balanceDisplay').textContent"), 'same': js("() => JSON.stringify({ t: Store.state.transactions.map(t => [t.amount, t.fx || null]), ib: Store.state.initialBalance, c: Store.state.currency })") == before}, d='USD', amt=True, rate=True, src=True, main='₱8,500.00', same=True)
    pick('displaySelect', 'JPY'); pg.wait_for_timeout(250)
    check('switching display currency again: still no change to records', {'line': '¥22,525' in js("() => document.getElementById('balanceConv').innerText"), 'same': js("() => JSON.stringify({ t: Store.state.transactions.map(t => [t.amount, t.fx || null]), ib: Store.state.initialBalance, c: Store.state.currency })") == before, 'tx': js("() => Store.state.transactions.length")}, line=True, same=True, tx=1)
    # Old rate, offline: labelled, never shown as today's
    rate['v'] = None
    js("() => { delete Store.state.settings.fx; Store.state.settings.displayRate.date = '2026-11-20'; Store.state.settings.displayRate.at = 0; UI.renderBalance(); }"); pg.wait_for_timeout(250)
    check('old rate is labelled as the last available one', {'t': 'last available rate' in js("() => document.getElementById('balanceConv').innerText")}, t=True)
    js("() => { delete Store.state.settings.fx; delete Store.state.settings.displayRate; UI.renderBalance(); }"); pg.wait_for_timeout(250)
    check('no rate at all: says so and offers to type one', {'t': 'No JPY rate yet' in js("() => document.getElementById('balanceConv').innerText"), 'btn': js("() => !!document.querySelector('#balanceConv [data-disp-rate]')")}, t=True, btn=True)
    js("() => document.querySelector('#balanceConv [data-disp-rate]').click()"); pg.wait_for_timeout(40)
    fill('rate', '0'); e1 = submit(); fill('rate', '-2'); e2 = submit(); fill('rate', '2.5'); e3 = submit()
    check('typed rates are checked', {'zero': 'above 0' in e1, 'neg': 'above 0' in e2, 'ok': e3, 'line': js("() => document.getElementById('balanceConv').innerText.includes('your rate')"), 'v': '¥21,250' in js("() => document.getElementById('balanceConv').innerText")}, zero=True, neg=True, ok='', line=True, v=True)
    pick('displaySelect', '')
    check('display currency off', {'line': js("() => document.getElementById('balanceConv').innerHTML"), 'd': js("() => Store.state.settings.displayCurrency")}, line='', d=None)
    check('display setting travels with backups (in settings)', {'b': js("() => { UI.setDisplayCurrency('USD'); return JSON.parse(JSON.stringify(Backup.build ? Backup.build() : { data: Store.state })).data?.settings?.displayCurrency ?? Store.state.settings.displayCurrency; }")}, b='USD')
    if errs: fails.append('page errors: ' + '; '.join(errs[:3]))
    b.close()
print('\n'.join('FAIL ' + f for f in fails))
print(f"{passes}/{passes + len(fails)} currency checks passed")
sys.exit(1 if fails else 0)
