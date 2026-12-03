"""Accounting gaps: dated starting balances, missed bill payments that add up, family-and-friends overpayments, and
staff cash advances taken back through payroll."""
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

    today = '2026-12-03'
    # 1. Starting balance with a date: older entries are history, not taken off again
    js("() => UI.accountForm(null, 'bank')"); pg.wait_for_timeout(40)
    fill('name', 'BPI Savings'); fill('type', 'bank'); fill('bal', '10000'); e = submit()
    bpi = js("() => Accounts.list().find(a => a.name === 'BPI Savings')")
    check('a new account remembers when its balance was true', {'e': e, 'd': bpi.get('openingDate'), 'b': js("(id) => Accounts.balance(Accounts.get(id))", bpi['id'])}, e='', d=today, b=10000)
    js("(id) => { Store.addTransaction({ kind: 'expense', amount: 1500, category: 'Food', description: 'Groceries last month', date: '2026-11-20', accountId: id }); Store.addTransaction({ kind: 'expense', amount: 400, category: 'Food', description: 'Lunch today', date: '2026-12-03', accountId: id }); }", bpi['id'])
    B = lambda up=None: js("([id, up]) => Accounts.balance(Accounts.get(id), up)", [bpi['id'], up])
    check('older entries don’t change today’s balance; newer ones do; history looks back', {'now': B(), 'nov1': B('2026-11-01'), 'dec1': B('2026-12-01')}, now=9600, nov1=11500, dec1=10000)
    check('it still counts as spending', {'s': js("() => Store.state.transactions.filter(t => t.kind === 'expense').reduce((a, t) => a + t.amount, 0)")}, s=1900)
    js("(id) => UI.accountForm(Accounts.get(id))", bpi['id']); pg.wait_for_timeout(40)
    fill('bal', '9000'); e = submit()
    check('correcting the balance keeps the date', {'e': e, 'b': B(), 'd': js("(id) => Accounts.get(id).openingDate", bpi['id'])}, e='', b=9000, d=today)
    js("(id) => UI.accountForm(Accounts.get(id))", bpi['id']); pg.wait_for_timeout(40)
    fill('bal', '12000'); fill('asOf', '2026-11-01'); e = submit()
    check('a past date: the amount is what you had that morning', {'e': e, 'nov1': B('2026-11-01'), 'now': B()}, e='', nov1=12000, now=10100)
    old = js("() => { const a = Accounts.create('Old wallet', 'cash'); a.opening = 500; Store.addTransaction({ kind: 'expense', amount: 100, category: 'Food', description: 'x', date: '2026-10-01', accountId: a.id }); Store.save(); return Accounts.balance(a); }")
    check('older accounts without a date work as before', {'b': old}, b=400)

    # 2. Missed bills add up
    bid = js("() => { const b = { id: uid(), name: 'PLDT Fiber', kind: 'bill', freq: 'month', category: 'Utilities', amount: 1699, nextDue: '2026-09-15', day: 15, createdAt: Date.now() }; Bills.list().push(b); Store.save(); return b.id; }")
    M = lambda: js("(id) => Bills.missed(Bills.get(id), '2026-12-03')", bid)
    m = M()
    check('three missed payments, with the total behind', {'n': m['count'], 'amt': m['amount']}, n=3, amt=5097)
    js("(id) => Bills.pay(Bills.get(id), { date: '2026-12-01' })", bid)
    check('one payment settles the oldest, two still behind', {'next': js("(id) => Bills.get(id).nextDue", bid), 'n': M()['count']}, next='2026-10-15', n=2)
    js("(id) => Bills.pay(Bills.get(id), { amount: 3398, date: '2026-12-02' })", bid)
    check('a double payment settles two', {'next': js("(id) => Bills.get(id).nextDue", bid), 'n': M()['count']}, next='2026-12-15', n=0)
    tl = js("() => { const b = { id: uid(), name: 'Water', kind: 'bill', freq: 'month', category: 'Utilities', amount: 400, nextDue: '2026-10-05', day: 5, createdAt: Date.now() }; Bills.list().push(b); Store.save(); return Timeline.items(30).find(x => x.ref === b); }")
    check('the coming-up list shows the missed total once', {'t': tl['title'], 'a': tl['amount']}, t='Water (2 missed)', a=800)
    js("() => { Nav.go('budgets'); UI.renderBills(); }"); pg.wait_for_timeout(40)
    txt = js("() => document.getElementById('billList').innerText")
    check('the bills list says how far behind', {'t': '2 payments missed' in txt and '800' in txt}, t=True)
    js("() => document.querySelector('#billList [data-bill] .bill-skip').click()"); pg.wait_for_timeout(40)
    w = js("() => Bills.list().find(b => b.name === 'Water')")
    check('“I don’t owe these” moves on without recording payments', {'next': w['nextDue'], 'paid': js("() => Store.state.transactions.filter(t => t.billId && Bills.get(t.billId)?.name === 'Water').length"), 'log': len(w.get('skipped', []))}, next='2026-12-05', paid=0, log=1)

    # 3. Family overpayments
    js("() => { Store.addTransaction({ kind: 'lend', amount: 2000, person: 'Maria', description: 'Lent Maria', date: '2026-11-01', accountId: Accounts.DEFAULT, category: 'Loans' }); Store.addTransaction({ kind: 'repay_in', amount: 2500, person: 'Maria', description: 'Maria paid back', date: '2026-11-20', accountId: Accounts.DEFAULT, category: 'Loans' }); }")
    p = js("() => Loans.people().find(p => p.key === 'maria')")
    t = js("() => Loans.totals()")
    check('Maria paid ₱500 too much: shown, and you owe it back', {'back': p.get('backToThem'), 'they': p['theyOwe'], 'you': t['youOwe'], 'line': 'more than owed' in js("() => Loans.toastLine('Maria')")}, back=500, they=0, you=500, line=True)
    js("() => UI.renderLoans ? UI.renderLoans() : null")
    js("() => { Store.addTransaction({ kind: 'repay_out', amount: 500, person: 'Maria', description: 'Gave Maria back the extra', date: '2026-11-25', accountId: Accounts.DEFAULT, category: 'Loans' }); }")
    p = js("() => Loans.people().find(p => p.key === 'maria')")
    check('giving the extra back settles it', {'back': p.get('backToThem', 0), 'you': js("() => Loans.totals().youOwe"), 'line': 'all settled' in js("() => Loans.toastLine('Maria')")}, back=0, you=0, line=True)
    js("() => { Store.addTransaction({ kind: 'borrow', amount: 1000, person: 'Tito Ben', description: 'Borrowed', date: '2026-11-02', accountId: Accounts.DEFAULT, category: 'Loans' }); Store.addTransaction({ kind: 'repay_out', amount: 1200, person: 'Tito Ben', description: 'Paid back', date: '2026-11-28', accountId: Accounts.DEFAULT, category: 'Loans' }); }")
    p = js("() => Loans.people().find(p => p.key === 'tito ben')")
    check('you paid Tito Ben ₱200 too much: he owes you that', {'b': p.get('backToYou'), 'they': js("() => Loans.totals().theyOwe")}, b=200, they=200)

    # 4. Staff cash advances
    js("(b) => { Biz.setCurrent(b); }", bz)
    emp = js("(b) => Biz.saveEmployee(b, { name: 'J. Dela Cruz', payType: 'monthly', rate: 18000 }).id", bz)
    cash0 = js("(a) => Biz.balance(Biz.find('bizAccounts', a))", acc)
    js("(b) => { Nav.go('business'); UI.bizTab = 'team'; UI.renderBiz(); }", bz); pg.wait_for_timeout(40)
    js("(id) => UI.bizAdvanceForm(id)", emp); pg.wait_for_timeout(40)
    fill('amount', '3000'); fill('acc', acc); e = submit()
    r = js("(b) => Biz.report(b, '2026-12-01', '2026-12-31')", bz)
    check('a cash advance: money out, not an expense, owed back', {'e': e, 'owed': js("(id) => Biz.advanceOwed(id)", emp), 'out': round(cash0 - js("(a) => Biz.balance(Biz.find('bizAccounts', a))", acc), 2), 'exp': r['expenses'], 'cashOut': r['advances']}, e='', owed=3000, out=3000, exp=0, cashOut=3000)
    err = js("([b, id, a]) => { try { Biz.runPayroll(b, { from: '2026-12-01', to: '2026-12-31', accountId: a, lines: [{ empId: id, advance: 4000 }] }); return 'saved'; } catch (e) { return e.message; } }", bz, emp, acc)
    check('can’t take back more than was advanced', {'e': 'only has' in err}, e=True)
    js("([b, id, a]) => Biz.runPayroll(b, { from: '2026-12-01', to: '2026-12-31', accountId: a, lines: [{ empId: id, advance: 1000 }] })", bz, emp, acc)
    run = js("() => Biz.col('bizPayruns').at(-1)")
    r = js("(b) => Biz.report(b, '2026-12-01', '2026-12-31')", bz)
    check('payroll takes part of it back: net is less, wages unchanged', {'net': run['net'], 'gross': run['gross'], 'owed': js("(id) => Biz.advanceOwed(id)", emp), 'wages': r['byCat'].get('Salaries & wages'), 'out': round(cash0 - js("(a) => Biz.balance(Biz.find('bizAccounts', a))", acc), 2)}, net=17000, gross=18000, owed=2000, wages=18000, out=20000)
    js("([b, id]) => Biz.forgiveAdvance(b, { empId: id, amount: 500 })", bz, emp)
    r = js("(b) => Biz.report(b, '2026-12-01', '2026-12-31')", bz)
    check('forgiving part of it makes it pay', {'owed': js("(id) => Biz.advanceOwed(id)", emp), 'wages': r['byCat'].get('Salaries & wages')}, owed=1500, wages=18500)
    js("() => UI.bizPayrollForm()"); pg.wait_for_timeout(40)
    has = js("(id) => !!document.getElementById('fm_adv_' + id)", emp)
    check('the payroll form offers to take back what’s left', {'f': has, 'v': js("(id) => document.getElementById('fm_adv_' + id)?.value", emp)}, f=True, v='1500')
    js("() => UI.closeForm()")
    if errs: fails.append('page errors: ' + '; '.join(errs[:3]))
    b.close()
print('\n'.join('FAIL ' + f for f in fails))
print(f"{passes}/{passes + len(fails)} accounting gap checks passed")
sys.exit(1 if fails else 0)
