"""Multi-currency stage C: exchanges between accounts in different currencies. Both real amounts kept, the real rate
worked out, fees as their own expense (in either currency), never income or spending, double taps refused, undo and
delete, and same-currency transfers unchanged."""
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
    js("""() => { LS.removeItem('tiffo.biz.staff'); Store.state = Store.blank(); Store.state.currency = 'PHP'; Store.state.initialBalance = 20000; Store.save(); document.querySelectorAll('#authScreen,#onboarding').forEach(e => e && e.classList.add('hidden')); UI.applyCurrency();
      for (const [n, c] of [['USD Savings', 'USD'], ['USD Wallet', 'USD']]) { const a = Accounts.create(n, 'bank'); a.currency = c; } Store.save(); UI.renderAll(); }""")
    js("() => FX.rate('USD', 'PHP')"); pg.wait_for_timeout(150)
    ids = js("() => Object.fromEntries(Accounts.list().map(a => [a.name, a.id]))")
    cash, usd, usd2 = ids['Cash'] if 'Cash' in ids else js("() => Accounts.DEFAULT"), ids['USD Savings'], ids['USD Wallet']
    bal = lambda i: js("(i) => Accounts.balance(Accounts.get(i))", i)
    def move(frm, to, amount, got=None, fee=None):
        js("() => UI.transferForm()"); pg.wait_for_timeout(30)
        fill('from', frm); fill('to', to); fill('amount', amount)
        if got is not None: fill('got', got)
        if fee is not None: fill('fee', fee)
        return submit()
    n0 = js("() => Store.state.transactions.length")
    e = move(cash, usd, '10000', '175', '50')
    t = js("() => Store.state.transactions.find(t => t.ex)")
    check('pesos to dollars, with a fee', {'e': e, 'cash': bal(cash), 'usd': bal(usd), 'from': t['ex']['from']['amount'], 'to': t['ex']['to']['amount'], 'rate': t['ex']['rate'], 'kind': t['kind'], 'n': js("() => Store.state.transactions.length") - n0}, e='', cash=9950, usd=175, **{'from': 10000}, to=175, rate=0.0175, kind='transfer', n=2)
    m = js("() => Store.totals((t) => t.date.startsWith('2026-12'))")
    check('only the fee counts as spending; nothing as income', {'out': m['expense'], 'in': m['income']}, out=50, **{'in': 0})
    e = move(usd, cash, '100', '5600')
    check('dollars to pesos', {'e': e, 'usd': bal(usd), 'cash': bal(cash)}, e='', usd=75, cash=15550)
    e = move(usd, usd2, '25', None, '1')
    fee = js("() => Store.state.transactions.filter(t => t.category === 'Bank & Transfer Fees').at(-1)")
    check('dollars to dollars, fee in dollars', {'e': e, 'usd': bal(usd), 'w': bal(usd2), 'feeUSD': fee['fx']['amount'], 'feeHome': fee['amount'], 'feeAcc': fee['accountId'] == usd}, e='', usd=49, w=25, feeUSD=1, feeHome=56, feeAcc=True)
    e2 = move(cash, usd, '10000', '175', '50')
    check('a double tap doesn’t save it twice', {'dupe': 'same exchange' in e2, 'usd': bal(usd)}, dupe=True, usd=49)
    js("() => UI.closeForm()")
    check('bad amounts refused', {'got0': 'how much arrived' in move(cash, usd, '100', '0'), 'feeNeg': 'negative' in move(cash, usd, '100', '2', '-5')}, got0=True, feeNeg=True)
    js("() => UI.closeForm()")
    before = js("() => Store.state.transactions.length")
    move(usd2, cash, '10', '560')
    js("() => document.querySelector('#toasts > div:last-child button')?.click()"); pg.wait_for_timeout(50)
    check('undo removes the exchange', {'n': js("() => Store.state.transactions.length") - before, 'w': bal(usd2)}, n=0, w=25)
    xid = js("() => Store.state.transactions.filter(t => t.ex)[0].id")
    js("(id) => UI.editEntry(id)", xid); pg.wait_for_timeout(40)
    view = js("() => document.getElementById('formModal').innerText")
    check('an exchange opens as an exchange', {'t': 'Real rate: 1 PHP = 0.0175 USD' in view and 'arrived in USD Savings' in view}, t=True)
    js("() => document.getElementById('fmDanger').click()"); pg.wait_for_timeout(40); js("() => document.getElementById('confirmYes').click()"); pg.wait_for_timeout(60)
    check('delete takes its fee too', {'gone': js("(id) => !Store.state.transactions.some(t => t.id === id)", xid), 'usd': bal(usd), 'cash': bal(cash), 'fees': js("() => Store.state.transactions.filter(t => t.category === 'Bank & Transfer Fees').length")}, gone=True, usd=-126, cash=25600, fees=1)
    e = move(cash, js("() => Accounts.create('GCash', 'ewallet').id"), '500')
    check('peso to peso unchanged', {'e': e, 'ex': js("() => !!Store.state.transactions.at(-1).ex"), 'cash': bal(cash)}, e='', ex=False, cash=25100)
    err = js("([a, b]) => { try { Store.addTransaction({ kind: 'transfer', amount: 5, fromAccountId: a, toAccountId: b, date: '2026-12-03', category: 'Transfer', description: 'x', ex: { from: { code: 'USD', amount: 5 }, to: { code: 'USD', amount: 5 } } }); return 'saved'; } catch (e) { return e.message; } }", cash, usd)
    check('an exchange that doesn’t match the accounts is refused', {'e': 'doesn’t match' in err}, e=True)
    check('backups keep both amounts', {'ex': js("() => JSON.parse(JSON.stringify(Store.state)).transactions.filter(t => t.ex).length")}, ex=2)
    if errs: fails.append('page errors: ' + '; '.join(errs[:3]))
    b.close()
print('\n'.join('FAIL ' + f for f in fails))
print(f"{passes}/{passes + len(fails)} exchange checks passed")
sys.exit(1 if fails else 0)
