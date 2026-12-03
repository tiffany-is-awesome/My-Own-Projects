"""Multi-currency gaps: returns and refunds on foreign sales (refund in the sale's currency, actual pesos out, the
difference a realized exchange gain or loss) and purchase orders in a supplier's currency (costs kept, stock at the
order's rate, paying records what actually left the account)."""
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
    biz = lambda: js("(b) => Biz.report(b, '2026-12-01', '2026-12-31')", bz)
    bal = lambda: js("(a) => Biz.balance(Biz.find('bizAccounts', a))", acc)
    js("(b) => Biz.setCurrent(b)", bz)
    # 1. A USD sale, fully paid at the sale's rate, then part returned with a dollar refund
    sid = js("(b) => Biz.recordSale(b, { kind: 'sale', lines: [{ name: 'Catering for 50', qty: 10, price: 100 }], fx: { code: 'USD', rate: 56 }, accountId: Biz.accounts(b)[0].id, paid: 1000 }).id", bz)
    s = js("(id) => Biz.find('bizSales', id)", sid)
    check('USD sale booked at its rate and settled', {'tot': s['total'], 'due': js("(id) => Biz.dueOrig(Biz.find('bizSales', id))", sid)}, tot=56000, due=0)
    b0 = bal()
    js("(id) => UI.bizReturnForm(id)", sid); pg.wait_for_timeout(40)
    lab = js("() => document.getElementById('formModal').innerText")
    fill('q0', '2'); fill('refund', '250'); fill('acc', acc); e = submit()
    check('refund above what came back (in USD) is refused', {'e': 'can’t be more' in e, 'usd': 'Refunded now, in USD' in lab}, e=True, usd=True)
    fill('refund', '200'); fill('refundCash', '11000'); e = submit()
    ret = js("() => Biz.col('bizReturns').at(-1)")
    r = biz()
    check('dollar refund: original kept, actual pesos out, difference is an exchange gain', {'e': e, 'orig': ret.get('refundOrig'), 'refund': ret['refund'], 'cash': ret.get('cash'), 'fx': ret.get('fxGain'), 'bal': round(b0 - bal(), 2), 'rfx': r['fxGain']},
          e='', orig=200, refund=11200, cash=11000, fx=200, bal=11000, rfx=200)
    # 2. Refund with no peso amount uses the sale's rate: no gain, no loss
    js("(id) => UI.bizReturnForm(id)", sid); pg.wait_for_timeout(40)
    fill('q0', '1'); fill('refund', '100'); fill('acc', acc); e = submit()
    ret = js("() => Biz.col('bizReturns').at(-1)")
    check('no peso amount: the sale’s rate, no exchange line', {'e': e, 'cash': ret.get('cash'), 'fx': ret.get('fxGain')}, e='', cash=5600, fx=0)
    # 3. Unpaid USD sale: a return without a refund lowers what’s still owed in dollars
    s2 = js("(b) => Biz.recordSale(b, { kind: 'invoice', lines: [{ name: 'Cakes', qty: 5, price: 100 }], fx: { code: 'USD', rate: 56 } }).id", bz)
    js("([id, a]) => Biz.returnItems(id, { lines: [{ i: 0, qty: 1 }], refund: 0, accountId: a })", s2, acc)
    check('return on an unpaid USD invoice lowers the dollar balance', {'due': js("(id) => Biz.dueOrig(Biz.find('bizSales', id))", s2)}, due=400)

    # 4. A purchase order in USD
    js("(b) => { Biz.col('bizItems').push({ id: 'itm1', bizId: b, name: 'Flour sack', kind: 'product', price: 2000, cost: 1100, track: true, createdAt: Date.now() }); Biz.col('bizSuppliers').push({ id: 'sup1', bizId: b, name: 'Metro Paper', terms: 30, createdAt: Date.now() }); Store.save(); }", bz)
    tracked = js("() => Biz.tracked(Biz.find('bizItems', 'itm1'))")
    js("() => UI.bizPOForm()"); pg.wait_for_timeout(40)
    fill('sup', 'sup1'); fill('cur', 'USD'); fill('it0', 'itm1'); fill('q0', '10'); fill('c0', '20'); fill('ship', '10'); e = submit()
    check('USD purchase order needs a rate', {'e': 'Type the rate' in e, 'tracked': tracked}, e=True, tracked=True)
    fill('rate', '55'); e = submit()
    po = js("() => Biz.col('bizPurchases').at(-1)")
    check('USD PO keeps dollar costs and books pesos at its rate', {'e': e, 'code': po.get('fx', {}).get('code'), 'orig': po['lines'][0].get('origCost'), 'cost': po['lines'][0]['unitCost'], 'ship': po['shipping'], 'oship': po['fx']['shipping']},
          e='', code='USD', orig=20, cost=1100, ship=550, oship=10)
    js("(id) => UI.bizReceiveForm(id)", po['id']); pg.wait_for_timeout(40)
    lab = js("() => document.getElementById('formModal').textContent")
    cval = js("() => document.getElementById('fm_c0').value")
    e = submit()
    check('receiving shows dollar costs and stocks at peso cost', {'e': e, 'lab': 'in USD' in lab, 'c': cval, 'due': js("(id) => Biz.purchaseDue(Biz.find('bizPurchases', id))", po['id']), 'dueO': js("(id) => Biz.purchaseDueOrig(Biz.find('bizPurchases', id))", po['id'])},
          e='', lab=True, c='20', due=11550, dueO=210)
    b1 = bal(); fx0 = biz()['fxGain']
    js("(id) => UI.bizPaySupplierForm('po', id)", po['id']); pg.wait_for_timeout(40)
    fill('orig', '300'); e = submit()
    check('paying more dollars than owed is refused', {'e': 'is owed' in e}, e=True)
    fill('orig', '210'); fill('amount', '11760'); fill('acc', acc); e = submit()
    r = biz()
    check('paid in dollars at a weaker peso: settled, actual cash out, a loss', {'e': e, 'due': js("(id) => Biz.purchaseDue(Biz.find('bizPurchases', id))", po['id']), 'out': round(b1 - bal(), 2), 'fx': round(r['fxGain'] - fx0, 2)},
          e='', due=0, out=11760, fx=-210)
    js("() => { Nav.go('business'); UI.bizTab = 'stock'; UI.renderBiz(); }"); pg.wait_for_timeout(40)
    # 5. Own-currency PO still works the old way
    p2 = js("(b) => Biz.createPurchase(b, { supplierId: 'sup1', lines: [{ itemId: 'itm1', qty: 2, unitCost: 1000 }] })", bz)
    check('peso PO unchanged', {'fx': 'fx' in p2, 'c': p2['lines'][0]['unitCost']}, fx=False, c=1000)

    # 6. Personal: a USD loan whose money arrived in pesos, and one that arrived in a USD account
    js("() => { Nav.go('home'); const u = Accounts.create('USD Savings', 'bank'); u.currency = 'USD'; Store.save(); }")
    usd = js("() => Accounts.list().find(a => a.name === 'USD Savings').id")
    cash0 = js("() => Accounts.balance(Accounts.get(Accounts.DEFAULT))")
    js("() => UI.accountForm(null, 'loan', { drawdown: true })"); pg.wait_for_timeout(40)
    fill('name', 'Dollar Loan'); fill('type', 'loan'); fill('currency', 'USD'); fill('owed', '500'); fill('drawdown', True); fill('into', js("() => Accounts.DEFAULT")); e = submit()
    check('loan in USD paid out in pesos asks what arrived', {'e': 'arrived' in e}, e=True)
    fill('gotInto', '28000'); e = submit()
    ln = js("() => Accounts.list().find(a => a.name === 'Dollar Loan')")
    check('USD loan drawdown into pesos: owe dollars, pesos arrive, not income', {'e': e, 'cur': ln.get('currency'), 'owed': js("() => Accounts.owedOn(Accounts.list().find(a => a.name === 'Dollar Loan'))"), 'cash': round(js("() => Accounts.balance(Accounts.get(Accounts.DEFAULT))") - cash0, 2), 'inc': js("() => Store.state.transactions.filter(t => Money.kind(t) === 'income').length"), 'p': ln.get('principal')},
          e='', cur='USD', owed=500, cash=28000, inc=0, p=500)
    js("() => UI.accountForm(null, 'loan', { drawdown: true })"); pg.wait_for_timeout(40)
    fill('name', 'Dollar Loan 2'); fill('type', 'loan'); fill('currency', 'USD'); fill('owed', '300'); fill('drawdown', True); fill('into', usd); e = submit()
    check('USD loan into a USD account: no second amount needed', {'e': e, 'owed': js("() => Accounts.owedOn(Accounts.list().find(a => a.name === 'Dollar Loan 2'))"), 'usd': js("(u) => Accounts.balance(Accounts.get(u))", usd)}, e='', owed=300, usd=300)
    # 7. Installments on a USD card: price and installments in dollars, spending in pesos at the rate
    js("() => { const c = Accounts.create('USD Card', 'credit'); c.currency = 'USD'; c.statementDay = 5; c.dueDay = 25; Store.save(); }")
    card = js("() => Accounts.list().find(a => a.name === 'USD Card').id")
    js("() => UI.installmentForm()"); pg.wait_for_timeout(40)
    fill('name', 'Laptop'); fill('total', '1200'); fill('count', '6'); fill('via', card); fill('category', 'Shopping'); fill('fxRate', '56'); e = submit()
    t = js("() => Store.state.transactions.find(t => t.planId)")
    pl = js("() => Debts.plans().at(-1)")
    check('USD card installment: dollars owed, pesos spent once', {'e': e, 'amt': t['amount'], 'fx': t.get('fx', {}).get('amount'), 'cur': pl.get('cur'), 'per': pl['perPay'], 'owed': js("(c) => Accounts.owedOn(Accounts.get(c))", card), 'unb': js("(c) => Debts.unbilledOn(c, '2026-12-03')", card)},
          e='', amt=67200, fx=1200, cur='USD', per=200, owed=1200, unb=1200)
    nxt = js("() => Debts.planStatus()[Debts.plans().at(-1).id]")
    check('one installment billed per month after the first date', {'left': nxt['left'], 'next': nxt['next']}, left=1200, next='2027-01-03')
    js("() => UI.installmentForm()"); pg.wait_for_timeout(40)
    js("() => { Store.state.settings.fx = {}; Store.state.settings.fxManual = {}; }")
    fill('name', 'Phone'); fill('total', '600'); fill('count', '3'); fill('via', card); e = submit()
    t2 = js("() => Store.state.transactions.filter(t => t.planId).at(-1)")
    check('no rate typed: uses the last known rate and says so', {'e': e, 'amt': t2['amount'], 'src': t2['fx']['source']}, e='', amt=33600, src='saved rate')
    if errs: fails.append('page errors: ' + '; '.join(errs[:3]))
    b.close()
print('\n'.join('FAIL ' + f for f in fails))
print(f"{passes}/{passes + len(fails)} currency gap checks passed")
sys.exit(1 if fails else 0)
