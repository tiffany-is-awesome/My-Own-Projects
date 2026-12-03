"""Multi-currency stage E (part 2): cards and loans kept in another currency. Balance and statement stay in that
currency, "what I owe" and net worth convert, upcoming payments name the original amount, payments come from the same
currency (or through an exchange), interest keeps its original amount, and nothing is counted as spending twice."""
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
    pg.clock.set_fixed_time('2026-12-20T10:00:00+08:00')
    for pat in ['**/chart.umd.min.js', '**/cdn.tailwindcss.com/**', '**/supabase-js@2**', '**/js.puter.com/**', '**/api.frankfurter.*/**']: pg.route(pat, lambda r: r.fulfill(body='', content_type='text/javascript'))
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(html.as_uri()); pg.wait_for_timeout(700)
    js = lambda code, *a: pg.evaluate(code, (a[0] if len(a) == 1 else list(a)) if a else None)
    def fill(k, v): pg.evaluate("([k, v]) => { const el = document.getElementById('fm_' + k); if (el.type === 'checkbox') el.checked = !!v; else el.value = v; el.dispatchEvent(new Event('change', {bubbles: true})); }", [k, v])
    def submit(): return pg.evaluate("async () => { await UI.submitForm(); return document.getElementById('formModal').classList.contains('hidden') ? '' : (document.getElementById('fmError')?.innerText || 'still open'); }")
    js("""() => { LS.removeItem('tiffo.biz.staff'); Store.state = Store.blank(); Store.state.currency = 'PHP'; Store.state.initialBalance = 50000; (Store.state.settings ||= {}).fx = { 'USD>PHP@latest': { rate: 56, date: '2026-12-19', source: 'European Central Bank reference rate', at: Date.now() } }; Store.save(); document.querySelectorAll('#authScreen,#onboarding').forEach(e => e && e.classList.add('hidden')); UI.applyCurrency();
      const u = Accounts.create('USD Savings', 'bank'); u.currency = 'USD'; Accounts.setOpening(u, 1000); Store.save(); UI.renderAll(); }""")
    js("() => UI.accountForm(null, 'credit')"); pg.wait_for_timeout(40)
    fill('name', 'USD Card'); fill('type', 'credit'); fill('currency', 'USD'); fill('owed', '0'); fill('statementDay', '15'); fill('dueDay', '5'); e = submit()
    ids = js("() => Object.fromEntries(Accounts.list().map(a => [a.name, a.id]))")
    card, usd = ids['USD Card'], ids['USD Savings']
    check('a USD card', {'e': e, 'cur': js("(c) => Accounts.cur(Accounts.get(c))", card)}, e='', cur='USD')
    js("(c) => { Store.addTransaction({ kind: 'expense', amount: 5600, category: 'Shopping', description: 'Online store', date: '2026-12-10', accountId: c, fx: { code: 'USD', amount: 100, rate: 56, source: 'x', date: '2026-12-10' } }); Store.addTransaction({ kind: 'expense', amount: 1120, category: 'Food', description: 'Dinner', date: '2026-12-17', accountId: c, fx: { code: 'USD', amount: 20, rate: 56, source: 'x', date: '2026-12-17' } }); UI.renderAll(); }", card)
    check('owed stays in dollars; totals convert', {'owed': js("(c) => Accounts.owedOn(Accounts.get(c))", card), 'home': js("() => Accounts.owed()"), 'nw': js("() => NetWorth.at().debts"), 'spent': js("() => Store.totals((t) => t.date.startsWith('2026-12')).expense")}, owed=120, home=6720, nw=6720, spent=6720)
    st = js("(c) => Debts.statement(Accounts.get(c))", card)
    check('statement in dollars', {'billed': st['billed'], 'due': st['due']}, billed=100, due=100)
    js("() => Nav.go('accounts')"); pg.wait_for_timeout(60)
    js("() => { UI.renderDebts(); UI.renderNetWorth(); }")
    check('debt list in dollars; net worth list converts and names the dollars', {'debt': '$120.00' in js("() => document.getElementById('debtList').innerHTML") and '$100 due' in js("() => document.getElementById('debtList').innerHTML") and '$3 (estimate)' in js("() => document.getElementById('debtList').innerHTML"), 'nw': 'USD Card ($120.00)' in js("() => document.body.innerText") and '₱6,720.00' in js("() => document.body.innerText"), 'noMix': 'USD Card₱120.00' not in js("() => document.body.innerText")}, debt=True, nw=True, noMix=True)
    up = js("() => Debts.upcoming(40).filter(u => u.cur === 'USD').map(u => [u.title, u.amount])")
    check('upcoming payment in pesos, naming the dollars', {'u': json.dumps(up)}, u=json.dumps([['USD Card bill ($100.00)', 5600]]))
    # Pay from the dollar account: not spending
    js("(c) => UI.payDebtForm(Accounts.get(c))", card); pg.wait_for_timeout(40)
    fill('amount', '40'); fill('from', usd); e = submit()
    check('pay $40 from dollars', {'e': e, 'owed': js("(c) => Accounts.owedOn(Accounts.get(c))", card), 'usd': js("(u) => Accounts.balance(Accounts.get(u))", usd), 'due': js("(c) => Debts.statement(Accounts.get(c)).due", card), 'spent': js("() => Store.totals((t) => t.date.startsWith('2026-12')).expense")}, e='', owed=80, usd=960, due=60, spent=6720)
    js("(c) => UI.payDebtForm(Accounts.get(c))", card); pg.wait_for_timeout(40)
    fill('amount', '10'); fill('from', js("() => Accounts.DEFAULT")); e = submit()
    check('paying a dollar card from pesos points to Move money', {'e': 'Move money between accounts' in e}, e=True)
    js("() => UI.closeForm()")
    js("() => UI.transferForm()"); pg.wait_for_timeout(30)
    fill('from', js("() => Accounts.DEFAULT")); fill('to', card); fill('amount', '3400'); fill('got', '60'); e = submit()
    check('pay the rest with pesos through an exchange', {'e': e, 'owed': js("(c) => Accounts.owedOn(Accounts.get(c))", card), 'due': js("(c) => Debts.statement(Accounts.get(c)).due", card), 'cash': js("() => Accounts.balance(Accounts.def())")}, e='', owed=20, due=0, cash=46600)
    # A USD loan with interest
    js("() => UI.accountForm(null, 'loan')"); pg.wait_for_timeout(40)
    fill('name', 'USD Loan'); fill('type', 'loan'); fill('currency', 'USD'); fill('owed', '500'); fill('rate', '12'); fill('dueDay', '25'); e = submit()
    loan = js("() => Accounts.list().find(a => a.name === 'USD Loan').id")
    js("(l) => UI.payDebtForm(Accounts.get(l))", loan); pg.wait_for_timeout(40)
    fill('amount', '55'); fill('interest', '5'); fill('from', usd); e = submit()
    it = js("() => Store.state.transactions.find(t => t.category === 'Interest & Fees')")
    check('loan payment: principal in dollars, interest keeps its dollars', {'e': e, 'owed': js("(l) => Accounts.owedOn(Accounts.get(l))", loan), 'usd': js("(u) => Accounts.balance(Accounts.get(u))", usd), 'iHome': it['amount'], 'iUSD': it['fx']['amount'], 'paidIn': js("(l) => Debts.interestIn(Accounts.get(l), '2026-12-20')", loan)}, e='', owed=450, usd=905, iHome=280, iUSD=5, paidIn=5)
    check('what I owe converts both', {'home': js("() => Accounts.owed()")}, home=(20 + 450) * 56)
    check('a peso card still works as before', {'v': js("() => { const c = Accounts.create('BPI', 'credit'); Store.addTransaction({ kind: 'expense', amount: 1000, category: 'Food', description: 'x', date: '2026-12-18', accountId: c.id }); return Accounts.owedOn(c); }")}, v=1000)
    if errs: fails.append('page errors: ' + '; '.join(errs[:3]))
    b.close()
print('\n'.join('FAIL ' + f for f in fails))
print(f"{passes}/{passes + len(fails)} foreign card and loan checks passed")
sys.exit(1 if fails else 0)
