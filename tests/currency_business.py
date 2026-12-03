"""Multi-currency stage F: business in other currencies. A foreign invoice keeps its currency and amounts and is kept at
its date's rate; payments are in the invoice's currency and record what actually arrived; the difference is a
realized exchange gain or loss on its own line (never sales); foreign expenses and supplier bills work the same way;
Tell Tiffo never auto-saves a business sentence in another currency."""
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
    bz = js("() => Biz.create({ name: 'Sunny Side Bakery', type: 'food', cash: 1000, taxMode: 'none' }).id")
    cust = js("(b) => { const c = Biz.saveCustomer ? Biz.saveCustomer(b, { name: 'Café Uno' }) : null; if (c) return c.id; const x = { id: uid(), bizId: b, name: 'Café Uno', createdAt: Date.now() }; Biz.col('bizCustomers').push(x); Store.save(); return x.id; }", bz)
    acc = js("(b) => Biz.accounts(b)[0].id", bz)
    # A USD invoice through the sell screen
    js("(b) => { Biz.setCurrent(b); Nav.go('business'); UI.bizTab = 'sell'; UI.renderBiz(); }", bz); pg.wait_for_timeout(60)
    js("() => document.querySelector('[data-biz=\"kind-invoice\"]').click()"); pg.wait_for_timeout(40)
    setv('bz_cur', 'USD'); setv('bz_rate', '56'); setv('bz_cust', cust)
    setv('bz_item', '__custom'); js("() => { document.getElementById('bz_name').value = 'Catering for 50'; document.getElementById('bz_qty').value = 10; document.getElementById('bz_price').value = 100; document.querySelector('[data-biz=\"add-line\"]').click(); }")
    tot = js("() => document.getElementById('bz_totals').innerText")
    js("() => document.querySelector('[data-biz=\"save-sale\"]').click()"); pg.wait_for_timeout(100)
    s = js("() => Biz.col('bizSales').at(-1)")
    check('USD invoice: original kept, booked at its rate', {'shown': '$1,000.00' in tot and '₱56,000.00' in tot, 'total': s['total'], 'fx': s['fx']['total'], 'code': s['fx']['code'], 'orig': s['lines'][0]['origPrice'], 'err': js("() => document.getElementById('bz_err')?.textContent || ''")}, shown=True, total=56000, fx=1000, code='USD', orig=100, err='')
    sid = s['id']
    # Part paid in USD; more pesos arrived than the invoice-date value
    js("(id) => UI.bizPayForm(id)", sid); pg.wait_for_timeout(40)
    fill('amount', '400'); fill('received', '22800'); fill('acc', acc); e = submit()
    r = js("(b) => Biz.report(b, '2026-12-01', '2026-12-31')", bz)
    check('a payment records what arrived; the difference is an exchange gain', {'e': e, 'dueUSD': js("(id) => Biz.dueOrig(Biz.find('bizSales', id))", sid), 'due': js("(id) => Biz.dueOn(Biz.find('bizSales', id))", sid), 'cash': js("(a) => Biz.balance(Biz.find('bizAccounts', a))", acc), 'fx': r['fxGain'], 'sales': r['netSales'], 'net': r['netProfit']}, e='', dueUSD=600, due=33600, cash=1000 + 22800, fx=400, sales=56000, net=56400)
    js("(id) => UI.bizPayForm(id)", sid); pg.wait_for_timeout(40)
    fill('amount', '700'); e = submit()
    check('overpaying in USD is refused', {'e': '$600.00 is still owed' in e}, e=True)
    fill('amount', '600'); fill('received', '33000'); fill('acc', acc); e = submit()
    r = js("(b) => Biz.report(b, '2026-12-01', '2026-12-31')", bz)
    check('the rest paid at a weaker rate: a loss, and fully paid', {'e': e, 'st': js("(id) => Biz.payStatus(Biz.find('bizSales', id))", sid), 'fx': r['fxGain'], 'cashIn': r['cashIn'], 'sales': r['netSales']}, e='', st='paid', fx=-200, cashIn=55800, sales=56000)
    doc = js("(id) => UI.bizDocHTML(Biz.find('bizSales', id))", sid)
    check('the invoice reads in dollars', {'d': '$100.00' in doc and '$1,000.00' in doc and 'Amounts in USD' in doc and '₱' not in doc}, d=True)
    js("() => { Nav.go('business'); UI.bizTab = 'reports'; UI.renderBiz(); }"); pg.wait_for_timeout(40)
    check('P&L shows the exchange line', {'t': 'Exchange loss on foreign payments' in js("() => document.body.innerText")}, t=True)
    # Expenses and a supplier bill in USD
    js("() => UI.bizExpenseForm({ fxCode: 'USD' })"); pg.wait_for_timeout(40)
    fill('amount', '2850'); fill('fxAmt', '50'); fill('category', 'Supplies'); fill('acc', acc); e = submit()
    ex = js("() => Biz.col('bizExpenses').at(-1)")
    check('expense paid in USD keeps both', {'e': e, 'amt': ex['amount'], 'usd': ex['fx']['amount'], 'rate': ex['fx']['rate']}, e='', amt=2850, usd=50, rate=57)
    bill = js("(b) => Biz.addExpense(b, { amount: 11200, category: 'Supplies', unpaid: true, vendor: 'Metro Paper', fx: { code: 'USD', amount: 200 } }).id", bz)
    js("(id) => UI.bizPaySupplierForm('bill', id)", bill); pg.wait_for_timeout(40)
    fill('orig', '200'); fill('amount', '11600'); fill('acc', acc); e = submit()
    r2 = js("(b) => Biz.report(b, '2026-12-01', '2026-12-31')", bz)
    check('USD supplier bill paid at a weaker rate: a loss', {'e': e, 'due': js("(id) => Biz.billDue(Biz.find('bizExpenses', id))", bill), 'fx': r2['fxGain'], 'cash': js("(a) => Biz.balance(Biz.find('bizAccounts', a))", acc)}, e='', due=0, fx=-600, cash=1000 + 55800 - 2850 - 11600)
    # Tell Tiffo: "$" in a business sentence always shows the form
    check('“$” in a business sentence is never auto-saved', {'s': js("(b) => { const d = BizNL.parse ? BizNL.parse(b, 'Sold 3 cakes for $30') : { kind: 'sale', text: 'Sold 3 cakes for $30', lines: [{ qty: 3, price: 30 }], unsure: [], notes: [] }; d.text = d.text || 'Sold 3 cakes for $30'; return Tell.sure(b, d); }", bz)}, s=False)
    err = js("(b) => { try { Biz.recordSale(b, { kind: 'sale', lines: [{ name: 'x', qty: 1, price: 10 }], fx: { code: 'USD', rate: 56 }, promoCode: 'X' }); return 'saved'; } catch (e) { return e.message; } }", bz)
    check('promo codes stay with own-currency sales', {'e': 'own currency' in err}, e=True)
    err = js("(b) => { try { Biz.recordSale(b, { kind: 'sale', lines: [{ name: 'x', qty: 1, price: 10 }], fx: { code: 'USD', rate: 0 } }); return 'saved'; } catch (e) { return e.message; } }", bz)
    check('no rate, no sale', {'e': 'Type the rate' in err}, e=True)
    if errs: fails.append('page errors: ' + '; '.join(errs[:3]))
    b.close()
print('\n'.join('FAIL ' + f for f in fails))
print(f"{passes}/{passes + len(fails)} business currency checks passed")
sys.exit(1 if fails else 0)
