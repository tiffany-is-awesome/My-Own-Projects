"""Multi-currency: business accounts kept in another currency (e.g. a USD bank account). The balance stays in dollars;
totals use its peso book value; only same-currency invoices, bills and refunds touch it; moving money out at a
different rate is a realized exchange gain or loss."""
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

    js("(b) => { Biz.setCurrent(b); Nav.go('business'); UI.bizTab = 'settings'; UI.renderBiz(); }", bz); pg.wait_for_timeout(60)
    js("() => document.querySelector('[data-biz=\"add-acc\"]').click()"); pg.wait_for_timeout(40)
    fill('name', 'BDO Dollar'); fill('type', 'bank'); fill('currency', 'USD'); fill('opening', '1000'); e = submit()
    check('a dollar balance needs a rate to value it', {'e': 'Type the rate' in e}, e=True)
    fill('openRate', '55'); e = submit()
    usd = js("() => Biz.col('bizAccounts').find(a => a.name === 'BDO Dollar')")
    U = lambda: js("(id) => { const a = Biz.find('bizAccounts', id); return { n: Biz.native(a), b: Biz.balance(a) }; }", usd['id'])
    check('USD account: dollars kept, valued in pesos', {'e': e, 'cur': usd.get('currency'), **U(), 'cash': js("(b) => Biz.cash(b)", bz)}, e='', cur='USD', n=1000, b=55000, cash=56000)
    txt = js("() => document.body.innerText")
    check('the account list shows dollars and the peso value', {'t': '$1,000.00' in txt and '≈ ₱55,000.00' in txt}, t=True)
    # A USD invoice paid into the USD account: no conversion, no gain yet
    sid = js("(b) => Biz.recordSale(b, { kind: 'invoice', lines: [{ name: 'Catering', qty: 5, price: 100 }], fx: { code: 'USD', rate: 56 } }).id", bz)
    js("(id) => UI.bizPayForm(id)", sid); pg.wait_for_timeout(40)
    opts = js("() => [...document.getElementById('fm_acc').options].map(o => o.text)")
    fill('acc', usd['id']); fill('amount', '500'); e = submit()
    pay = js("() => Biz.col('bizPayments').at(-1)")
    check('USD payment into the USD account', {'e': e, 'opt': any('BDO Dollar' in o for o in opts), **U(), 'fx': pay['fxGain'], 'due': js("(id) => Biz.dueOrig(Biz.find('bizSales', id))", sid)}, e='', opt=True, n=1500, b=83000, fx=0, due=0)
    # Pesos can't land in the dollar account
    s2 = js("(b) => Biz.recordSale(b, { kind: 'invoice', lines: [{ name: 'Bread', qty: 1, price: 500 }] }).id", bz)
    err = js("([id, a]) => { try { Biz.receivePayment(id, { amount: 500, accountId: a }); return 'saved'; } catch (e) { return e.message; } }", s2, usd['id'])
    check('a peso payment into the dollar account is refused', {'e': 'kept in USD' in err}, e=True)
    js("(id) => UI.bizPayForm(id)", s2); pg.wait_for_timeout(40)
    opts = js("() => [...document.getElementById('fm_acc').options].map(o => o.text)")
    check('peso forms don’t offer the dollar account', {'o': any('BDO Dollar' in o for o in opts)}, o=False)
    js("() => UI.closeForm()")
    err = js("([b, a]) => { try { Biz.addExpense(b, { amount: 500, category: 'Supplies', accountId: a }); return 'saved'; } catch (e) { return e.message; } }", bz, usd['id'])
    check('a peso expense from the dollar account is refused', {'e': 'kept in USD' in err}, e=True)
    # A USD bill paid from the USD account: book value leaves; the difference is a gain or loss
    bill = js("([b]) => Biz.addExpense(b, { amount: 2850, category: 'Supplies', unpaid: true, fx: { code: 'USD', amount: 50 } }).id", [bz])
    before = U()
    js("(id) => UI.bizPaySupplierForm('bill', id)", bill); pg.wait_for_timeout(40)
    fill('orig', '50'); fill('acc', usd['id']); e = submit()
    sp = js("() => Biz.col('bizSupplierPays').at(-1)")
    avg = round(before['b'] / before['n'], 6)
    check('USD bill from the USD account', {'e': e, 'n': U()['n'], 'cash': sp['cash'], 'fx': sp['fxGain'], 'due': js("(id) => Biz.billDue(Biz.find('bizExpenses', id))", bill)}, e='', n=1450, cash=round(50 * avg, 2), fx=round(2850 - round(50 * avg, 2), 2), due=0)
    # Move dollars to pesos at a better rate: realized gain
    fx0 = js("(b) => Biz.report(b, '2026-12-01', '2026-12-31').fxGain", bz)
    bk = U()['b']; cash0 = js("(b) => Biz.balance(Biz.accounts(b).find(a => a.type === 'cash'))", bz)
    js("(b) => { UI.bizTab = 'settings'; UI.renderBiz(); }", bz)
    js("""(id) => { const el = document.createElement('button'); el.dataset.biz = 'move'; document.getElementById('bizBody').appendChild(el); el.click(); }""", usd['id']); pg.wait_for_timeout(40)
    fill('from', usd['id']); fill('to', js("(b) => Biz.accounts(b).find(a => a.type === 'cash').id", bz)); fill('amount', '2000'); e = submit()
    check('can’t move more dollars than the account has', {'e': 'only has' in e}, e=True)
    fill('amount', '1450'); e = submit()
    check('moving dollars to pesos asks what arrived', {'e': 'arrived' in e}, e=True)
    fill('got', '84100'); e = submit()
    t = js("() => Biz.col('bizTransfers').at(-1)")
    check('dollars to pesos: account empties, pesos arrive, gain recorded', {'e': e, **U(), 'in': round(js("(b) => Biz.balance(Biz.accounts(b).find(a => a.type === 'cash'))", bz) - cash0, 2), 'fx': t['fxGain'], 'rep': round(js("(b) => Biz.report(b, '2026-12-01', '2026-12-31').fxGain", bz) - fx0, 2)},
          e='', n=0, b=0, **{'in': 84100}, fx=round(84100 - bk, 2), rep=round(84100 - bk, 2))
    # Pesos into the dollar account: book value = pesos sent
    js("([b, a]) => Biz.transfer(b, { from: Biz.accounts(b).find(x => x.type === 'cash').id, to: a, amount: 5600, got: 100 })", bz, usd['id'])
    check('pesos to dollars: no gain until the dollars are used', {**U(), 'fx': js("() => Biz.col('bizTransfers').at(-1).fxGain")}, n=100, b=5600, fx=0)
    # Old-style peso transfers unchanged
    cash_id = js("(b) => Biz.accounts(b).find(a => a.type === 'cash').id", bz)
    bank = js("(b) => Biz.addAccount(b, { name: 'GCash biz', type: 'ewallet', opening: 0 }).id", bz)
    t = js("([b, f, to]) => Biz.transfer(b, { from: f, to, amount: 300 })", bz, cash_id, bank)
    check('peso transfers unchanged', {'fx': 'fxGain' in t, 'b': js("(id) => Biz.balance(Biz.find('bizAccounts', id))", bank)}, fx=False, b=300)
    if errs: fails.append('page errors: ' + '; '.join(errs[:3]))
    b.close()
print('\n'.join('FAIL ' + f for f in fails))
print(f"{passes}/{passes + len(fails)} business foreign-account checks passed")
sys.exit(1 if fails else 0)
