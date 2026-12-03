"""Multi-currency stage B: accounts in their own currency. Balances stay in that currency, totals convert at a labelled
rate, notes in that currency land in that account, amounts in another currency can't be put in it, its currency
locks once it has entries, older accounts are untouched, and nothing is relabeled."""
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
    def fill(k, v): pg.evaluate("([k, v]) => { const el = document.getElementById('fm_' + k); if (el.type === 'checkbox') el.checked = !!v; else el.value = v; el.dispatchEvent(new Event('change', {bubbles: true})); }", [k, v])
    def submit(): return pg.evaluate("async () => { await UI.submitForm(); return document.getElementById('formModal').classList.contains('hidden') ? '' : (document.getElementById('fmError')?.innerText || 'still open'); }")
    js("""() => { LS.removeItem('tiffo.biz.staff'); Store.state = Store.blank(); Store.state.currency = 'PHP'; Store.state.initialBalance = 10000; Store.save(); document.querySelectorAll('#authScreen,#onboarding').forEach(e => e && e.classList.add('hidden')); UI.applyCurrency(); UI.renderAll(); }""")
    old = js("() => JSON.stringify(Store.state.accounts)")
    check('older accounts are in the record currency, untouched', {'cur': js("() => Accounts.cur(Accounts.def())"), 'same': js("() => JSON.stringify(Store.state.accounts)") == old, 'noField': js("() => !('currency' in Accounts.def())")}, cur='PHP', same=True, noField=True)
    # New USD account
    js("() => UI.accountForm(null, 'bank')"); pg.wait_for_timeout(40)
    fill('name', 'USD Savings'); fill('type', 'bank'); fill('currency', 'USD'); fill('bal', '500'); e = submit()
    usd = js("() => Accounts.list().find(a => a.name === 'USD Savings').id")
    js("() => FX.rate('USD', 'PHP').then(() => UI.renderAll())"); pg.wait_for_timeout(200)
    check('USD account keeps dollars; totals convert', {'e': e, 'cur': js("(id) => Accounts.get(id).currency", usd), 'bal': js("(id) => Accounts.balance(Accounts.get(id))", usd), 'home': js("(id) => Accounts.home(Accounts.get(id))", usd), 'total': js("() => Accounts.total()"), 'card': js("() => document.getElementById('balanceDisplay').textContent")}, e='', cur='USD', bal=500, home=28000, total=38000, card='₱38,000.00')
    js("() => Nav.go('accounts')"); pg.wait_for_timeout(50)
    txt = js("() => document.body.innerText")
    check('accounts list shows dollars and the converted amount', {'usd': '$500.00' in txt, 'conv': '≈ ₱28,000.00' in txt and 'European Central Bank' in txt}, usd=True, conv=True)
    # A note in dollars goes to the dollar account
    js("async () => { await Tell.submit('Spent $20 on lunch', { forced: 'personal' }); }"); pg.wait_for_timeout(400)
    sub = js("() => document.getElementById('fmSub')?.textContent || ''")
    e = submit(); pg.wait_for_timeout(200)
    if js("() => !document.getElementById('formModal').classList.contains('hidden')"): e = submit(); pg.wait_for_timeout(150)
    t = js("() => Store.state.transactions.at(-1)")
    check('“Spent $20” lands in the USD account', {'acc': t['accountId'] == usd, 'fx': t['fx']['code'], 'orig': t['fx']['amount'], 'home': t['amount'], 'bal': js("(id) => Accounts.balance(Accounts.get(id))", usd), 'cash': js("() => Accounts.balance(Accounts.def())")}, acc=True, fx='USD', orig=20, home=1120, bal=480, cash=10000)
    check('spending reports count it in pesos once', {'spent': js("() => Store.totals((t) => t.date.startsWith('2026-12')).expense")}, spent=1120)
    # Naming the USD account without a symbol: the amount is in USD
    js("async () => { await UI.submitNote('Spent 15 on books from USD Savings'); }"); pg.wait_for_timeout(400)
    check('“from USD Savings” means dollars', {'title': js("() => document.getElementById('fmTitle').textContent")}, title='Convert USD to PHP')
    js("() => UI.closeForm()")
    # Pesos can't go into a dollar account
    err = js("(id) => { try { Store.addTransaction({ kind: 'expense', amount: 100, category: 'Food', description: 'x', date: '2026-12-03', accountId: id }); return 'saved'; } catch (e) { return e.message; } }", usd)
    check('pesos can’t be put in the USD account', {'e': 'kept in USD' in err, 'n': js("() => Store.state.transactions.length")}, e=True, n=1)
    err = js("(id) => { try { Store.addTransaction({ kind: 'transfer', amount: 100, fromAccountId: Accounts.DEFAULT, toAccountId: id, date: '2026-12-03', description: 't', category: 'Transfer' }); return 'saved'; } catch (e) { return e.message; } }", usd)
    check('a plain transfer into a USD account points to exchanges', {'e': 'Move money between accounts' in err}, e=True)
    tid = js("() => Store.state.transactions.at(-1).id")
    err = js("([tid, id]) => { try { Store.updateTransaction(tid, { accountId: Accounts.DEFAULT, fx: undefined }); Store.updateTransaction(tid, { accountId: id }); return 'saved'; } catch (e) { return e.message; } }", tid, usd)
    check('editing can’t move a peso entry into the USD account', {'e': 'kept in USD' in err}, e=True)
    js("([tid, id]) => { const t = Store.state.transactions.find(x => x.id === tid); t.accountId = id; t.fx = { code: 'USD', amount: 20, rate: 56, source: 'x', date: '2026-12-03' }; Store.save(); }", tid, usd)
    # Currency locks once there are entries
    js("(id) => UI.accountForm(Accounts.get(id))", usd); pg.wait_for_timeout(40)
    check('currency field hidden once the account has entries', {'shown': js("() => { const w = document.querySelector('[data-fid=currency]'); return !!w && !w.classList.contains('hidden'); }")}, shown=False)
    js("() => UI.closeForm()")
    # Display currency changes nothing stored
    before = js("() => JSON.stringify([Store.state.transactions, Store.state.accounts])")
    js("() => UI.setDisplayCurrency('JPY')")
    check('display currency leaves accounts and entries alone', {'same': js("() => JSON.stringify([Store.state.transactions, Store.state.accounts])") == before, 'usd': js("(id) => Accounts.balance(Accounts.get(id))", usd)}, same=True, usd=480)
    # No rate at all: the account is left out of totals and the list says so
    js("() => { delete Store.state.settings.fx; Store.state.settings.fxManual = {}; Store.state.transactions.forEach(t => { if (t.fx) t.fx.rate = 0; }); Accounts._asked = new Set(['USD']); UI.renderAll(); }")
    check('no rate: left out of the total, and said so', {'total': js("() => Accounts.total()"), 'msg': 'no rate yet for your total' in js("() => document.body.innerText")}, total=10000, msg=True)
    check('backups keep the account currency', {'c': js("(id) => JSON.parse(JSON.stringify(Store.state)).accounts.find(a => a.id === id).currency", usd)}, c='USD')
    if errs: fails.append('page errors: ' + '; '.join(errs[:3]))
    b.close()
print('\n'.join('FAIL ' + f for f in fails))
print(f"{passes}/{passes + len(fails)} account-currency checks passed")
sys.exit(1 if fails else 0)
