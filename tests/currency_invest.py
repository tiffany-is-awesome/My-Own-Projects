"""Multi-currency stage E (part 1): a card's foreign transaction fee as its own expense, paying a peso card from a
dollar account (an exchange, not spending), and investments priced in another currency: value and gain stay in that
currency, totals convert, and exchange-rate changes are kept apart from the investment's own gain."""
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
    pg.route('**/api.frankfurter.*/**', lambda r: r.fulfill(body=json.dumps({'date': '2026-12-02', 'rates': {'PHP': 56.0}}), content_type='application/json'))
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(html.as_uri()); pg.wait_for_timeout(700)
    js = lambda code, *a: pg.evaluate(code, (a[0] if len(a) == 1 else list(a)) if a else None)
    def fill(k, v): pg.evaluate("([k, v]) => { const el = document.getElementById('fm_' + k); el.value = v; el.dispatchEvent(new Event('change', {bubbles: true})); }", [k, v])
    def submit(): return pg.evaluate("async () => { await UI.submitForm(); return document.getElementById('formModal').classList.contains('hidden') ? '' : (document.getElementById('fmError')?.innerText || 'still open'); }")
    setrate = lambda r: js("(r) => { (Store.state.settings ||= {}).fx = { 'USD>PHP@latest': { rate: r, date: '2026-12-02', source: 'European Central Bank reference rate', at: Date.now() } }; Store.save(); }", r)
    js("""() => { LS.removeItem('tiffo.biz.staff'); Store.state = Store.blank(); Store.state.currency = 'PHP'; Store.state.initialBalance = 100000; Store.save(); document.querySelectorAll('#authScreen,#onboarding').forEach(e => e && e.classList.add('hidden')); UI.applyCurrency();
      const u = Accounts.create('USD Savings', 'bank'); u.currency = 'USD'; Accounts.setOpening(u, 2000); const c = Accounts.create('BPI Card', 'credit'); Store.save(); UI.renderAll(); }""")
    setrate(56.0)
    ids = js("() => Object.fromEntries(Accounts.list().map(a => [a.name, a.id]))")
    usd, card = ids['USD Savings'], ids['BPI Card']
    # Card foreign fee
    js("(c) => UI.fxForm('Spent $25 on Netflix with BPI Card', { kind: 'expense', amount: 25, category: 'Subscriptions', description: 'Netflix', account: { id: c, name: 'BPI Card' }, needs: [], why: [], confidence: 0.9, date: '2026-12-03' }, { code: 'USD', value: 25 })", card)
    pg.wait_for_selector('#fm_ffee', state='attached', timeout=5000)
    fill('actual', '1450'); fill('ffee', '36.25'); e = submit(); pg.wait_for_timeout(120)
    pg.wait_for_timeout(200)
    if js("() => !document.getElementById('formModal').classList.contains('hidden')"): e = submit(); pg.wait_for_timeout(80)
    m = js("() => Store.state.transactions.filter(t => t.accountId && t.date === '2026-12-03').map(t => [t.category, t.amount, t.fx?.amount || null])")
    check('card purchase in dollars plus its foreign fee line', {'e': e, 'rows': json.dumps(m), 'owed': js("(c) => Accounts.owedOn(Accounts.get(c))", card)}, e='', rows=json.dumps([['Other Expense', 1450, 25], ['Bank & Transfer Fees', 36.25, None]]), owed=1486.25)
    # Pay the peso card from the dollar account: an exchange
    js("() => UI.transferForm()"); pg.wait_for_timeout(30)
    fill('from', usd); fill('to', card); fill('amount', '26'); fill('got', '1486.25'); e = submit()
    check('pay a peso card from dollars (not spending)', {'e': e, 'owed': js("(c) => Accounts.owedOn(Accounts.get(c))", card), 'usd': js("(u) => Accounts.balance(Accounts.get(u))", usd), 'spent': js("() => Store.totals((t) => t.date.startsWith('2026-12')).expense")}, e='', owed=0, usd=1974, spent=1486.25)
    # US shares bought from the dollar account
    js("() => UI.holdingForm()"); pg.wait_for_timeout(40)
    fill('name', 'US index fund'); fill('type', 'etf'); fill('how', 'buy'); fill('currency', 'USD'); fill('amount', '1000'); fill('from', usd); e = submit()
    h = js("() => Invest.list().find(x => x.name === 'US index fund').id")
    check('US shares bought with dollars', {'e': e, 'cur': js("(h) => Invest.list().find(x => x.id === h).currency", h), 'usd': js("(u) => Accounts.balance(Accounts.get(u))", usd), 'native': js("(h) => Invest.calc(Invest.list().find(x => x.id === h)).value", h), 'home': js("(h) => Invest.calcHome(Invest.list().find(x => x.id === h)).value", h), 'spent': js("() => Store.totals((t) => t.date.startsWith('2026-12')).expense")}, e='', cur='USD', usd=974, native=1000, home=56000, spent=1486.25)
    # More of it, bought from pesos at the amount the bank actually took
    js("(h) => UI.tradeForm(Invest.list().find(x => x.id === h), 'buy')", h); pg.wait_for_timeout(40)
    fill('amount', '500'); fill('acc', js("() => Accounts.DEFAULT")); fill('homeAmt', '29000'); e = submit()
    check('more bought from pesos at the real amount', {'e': e, 'native': js("(h) => Invest.calc(Invest.list().find(x => x.id === h)).invested", h), 'cash': js("() => Accounts.balance(Accounts.def())"), 'avg': js("(h) => Math.round(Invest.avgRate(Invest.list().find(x => x.id === h)) * 1000) / 1000", h)}, e='', native=1500, cash=71000, avg=round((56000 + 29000) / 1500, 3))
    # Value goes up in dollars; the peso changes too: the two are kept apart
    js("(h) => UI.tradeForm(Invest.list().find(x => x.id === h), 'value')", h); pg.wait_for_timeout(40)
    fill('amount', '1800'); submit()
    setrate(58.0); js("() => UI.renderAll()")
    c = js("(h) => { const x = Invest.list().find(y => y.id === h); return { n: Invest.calc(x), hm: Invest.calcHome(x) }; }", h)
    check('investment gain vs exchange-rate change', {'gainUSD': c['n']['gain'], 'gainPHP': c['hm']['gain'], 'fx': c['hm']['fxPart'], 'value': c['hm']['value']}, gainUSD=300, gainPHP=300 * 58, fx=round(1500 * (58 - 85000 / 1500), 2), value=1800 * 58)
    js("() => Nav.go('own')"); pg.wait_for_timeout(60)
    li = js("() => document.getElementById('invList').innerText")
    check('the list shows dollars, the peso value, and the exchange-rate part', {'usd': '$1,800.00' in li and '+$300.00' in li, 'php': '≈ ₱104,400.00' in li and 'from exchange rates' in li}, usd=True, php=True)
    check('net worth counts it in pesos', {'inv': js("() => NetWorth.at().invest")}, inv=1800 * 58)
    # No rate and no peso amount: say so
    js("() => { Store.state.settings.fx = {}; Store.state.settings.fxManual = {}; }")
    js("() => UI.holdingForm()"); pg.wait_for_timeout(40)
    fill('name', 'Euro bond'); fill('type', 'bond'); fill('how', 'buy'); fill('currency', 'EUR'); fill('amount', '100'); e = submit()
    check('no rate: asks for the peso amount instead of guessing', {'e': 'needs a EUR rate' in e}, e=True)
    js("() => UI.closeForm()")
    js("() => { const x = { id: 'old1', name: 'MP2', type: 'retirement', opening: { date: '2026-01-01', cost: 5000, units: 0 } }; Invest.list().push(x); Store.save(); }")
    check('older investments are in pesos, untouched', {'cur': js("() => Invest.cur(Invest.list().find(x => x.id === 'old1'))"), 'v': js("() => Invest.calcHome(Invest.list().find(x => x.id === 'old1')).value"), 'noField': js("() => !('currency' in Invest.list().find(x => x.id === 'old1'))")}, cur='PHP', v=5000, noField=True)
    if errs: fails.append('page errors: ' + '; '.join(errs[:3]))
    b.close()
print('\n'.join('FAIL ' + f for f in fails))
print(f"{passes}/{passes + len(fails)} investment and card currency checks passed")
sys.exit(1 if fails else 0)
