"""Brief 10, part 12: the 24 test scenarios and the unusual cases, end to end in one book. Each check names the
scenario it covers. (Deeper checks for each area are in the other currency_*.py files.)"""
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
    pg.route('**/api.frankfurter.*/**', lambda r: r.abort())   # offline: only cached or typed rates
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(html.as_uri()); pg.wait_for_timeout(700)
    js = lambda code, *a: pg.evaluate(code, (a[0] if len(a) == 1 else list(a)) if a else None)
    snap = lambda: js("() => JSON.stringify([Store.state.transactions, Store.state.accounts, Store.state.currency])")
    rates = lambda usd, jpy: js("([u, j]) => { Store.state.settings.fx = { 'USD>PHP@latest': { rate: u, date: '2026-12-02', source: 'European Central Bank reference rate', at: Date.now() }, 'JPY>PHP@latest': { rate: j, date: '2026-12-02', source: 'European Central Bank reference rate', at: Date.now() } }; Store.save(); }", [usd, jpy])
    js("""() => { LS.removeItem('tiffo.biz.staff'); Store.state = Store.blank(); Store.state.currency = 'PHP'; Store.state.initialBalance = 100000; Store.state.settings = {}; Store.save(); document.querySelectorAll('#authScreen,#onboarding').forEach(e => e && e.classList.add('hidden')); UI.applyCurrency();
      const u = Accounts.create('USD Savings', 'bank'); u.currency = 'USD'; Accounts.setOpening(u, 500); const j = Accounts.create('Yen cash', 'cash'); j.currency = 'JPY'; Accounts.setOpening(j, 20000); Store.save(); }""")
    rates(56, 0.38)
    ids = js("() => Object.fromEntries(Accounts.list().map(a => [a.name, a.id]))"); usd, jpy, php = ids['USD Savings'], ids['Yen cash'], js("() => Accounts.DEFAULT")
    bal = lambda i: js("(i) => Accounts.balance(Accounts.get(i))", i)
    # 3, 4
    check('3 accounts in PHP, USD and JPY', {'php': bal(php), 'usd': bal(usd), 'jpy': bal(jpy)}, php=100000, usd=500, jpy=20000)
    check('4 combined net worth converts each at its rate', {'nw': js("() => NetWorth.at().net")}, nw=100000 + 500 * 56 + 20000 * 0.38)
    # 1, 2
    before = snap(); js("() => { UI.setDisplayCurrency('EUR'); UI.setDisplayCurrency('JPY'); UI.setDisplayCurrency(''); }")
    check('1–2 changing the display currency changes no record', {'same': snap() == before}, same=True)
    # 13, 14, 5
    js("(u) => { Store.addTransaction({ kind: 'income', amount: 56000, category: 'Salary', description: 'Client', date: '2026-12-01', accountId: u, fx: { code: 'USD', amount: 1000, rate: 56, source: 'x', date: '2026-12-01' } }); Store.addTransaction({ kind: 'expense', amount: 1120, category: 'Food', description: 'Lunch', date: '2026-12-02', accountId: u, fx: { code: 'USD', amount: 20, rate: 56, source: 'x', date: '2026-12-02' } }); }", usd)
    m = js("() => Store.totals((t) => t.date.startsWith('2026-12'))")
    check('13–14 foreign income and expense: in the USD account, once each in pesos', {'usd': bal(usd), 'in': m['income'], 'out': m['expense']}, usd=1480, **{'in': 56000}, out=1120)
    rates(60, 0.38)
    check('5–6 a new current rate moves balances, not past entries', {'entry': js("() => Store.state.transactions.find(t => t.description === 'Client').amount"), 'home': js("(u) => Accounts.home(Accounts.get(u))", usd), 'in': js("() => Store.totals((t) => t.date.startsWith('2026-12')).income")}, entry=56000, home=1480 * 60, **{'in': 56000})
    # 7, 8, 9
    js("() => { Store.state.settings.fx = {}; FX.saveManual('JPY', 'PHP', 0.4); }")
    check('7 a typed rate is used when there’s no reference rate', {'jpy': js("(j) => Accounts.home(Accounts.get(j))", jpy), 'how': 'your rate' in js("() => Accounts.rateFor('JPY').how")}, jpy=8000, how=True)
    js("() => { Store.state.settings.fxManual = {}; Store.state.transactions.forEach(t => { if (t.fx?.code === 'JPY') t.fx.rate = 0; }); Accounts._asked = new Set(['JPY']); }")
    check('8 no rate at all: left out of totals, never guessed', {'h': js("(j) => Accounts.home(Accounts.get(j))", jpy)}, h=None)
    rates(56, 0.38)
    check('9 offline: the last stored rate is used (and labelled with its date)', {'r': js("() => Accounts.rateFor('USD').rate"), 'how': '2026-12-02' in js("() => Accounts.rateFor('USD').how")}, r=56, how=True)
    # 10, 11, 12, 24
    g = js("() => { const a = Accounts.create('GCash', 'ewallet'); UI.recordTransfer(Accounts.DEFAULT, a.id, 500, '2026-12-03'); return a.id; }")
    check('10 same-currency transfer: not income or spending', {'g': bal(g), 'out': js("() => Store.totals((t) => t.date === '2026-12-03').expense")}, g=500, out=0)
    x = js("(u) => { const r = UI.recordExchange(Accounts.DEFAULT, u, 11200, 200, '2026-12-03', 25); const d = UI.recordExchange(Accounts.DEFAULT, u, 11200, 200, '2026-12-03', 25); return [typeof r === 'object', typeof d === 'string' && d.includes('same exchange')]; }", usd)
    check('11–12, 24 exchange with a fee; a repeat isn’t saved twice', {'ok': x[0], 'dupe': x[1], 'usd': bal(usd), 'fee': js("() => Store.totals((t) => t.date === '2026-12-03').expense")}, ok=True, dupe=True, usd=1680, fee=25)
    # 15, 16, 17 (one each; details in currency_debts and currency_invest)
    l = js("() => { const a = Accounts.create('USD Loan', 'loan'); a.currency = 'USD'; Accounts.setOpening(a, -300); Store.save(); return a.id; }")
    check('15 a USD loan stays dollars; what I owe converts', {'o': js("(l) => Accounts.owedOn(Accounts.get(l))", l), 'h': js("(l) => Accounts.owedHome(Accounts.get(l))", l)}, o=300, h=16800)
    c = js("() => { const a = Accounts.create('USD Card', 'credit'); a.currency = 'USD'; Store.addTransaction({ kind: 'expense', amount: 560, category: 'Shopping', description: 'Online', date: '2026-12-03', accountId: a.id, fx: { code: 'USD', amount: 10, rate: 56, source: 'x', date: '2026-12-03' } }); return Accounts.owedOn(a); }")
    check('16 a foreign card purchase', {'c': c}, c=10)
    inv = js("(u) => { const h = { id: 'h1', name: 'US fund', type: 'etf', currency: 'USD', createdAt: 1 }; Invest.list().push(h); const m = Invest.moneyFor('USD', 100, u); Store.addTransaction({ kind: 'invest', ...m, category: 'Investments', date: '2026-12-03', accountId: u, holdingId: 'h1', description: 'Bought' }); return [Invest.calc(h).invested, Invest.calcHome(h).value]; }", usd)
    check('17 a foreign investment', {'n': inv[0], 'h': inv[1]}, n=100, h=5600)
    # 18, 19, 20
    bz = js("() => Biz.create({ name: 'Sunny Side Bakery', type: 'food', cash: 0, taxMode: 'none' }).id")
    f = js("""(b) => { const acc = Biz.accounts(b)[0].id; const s = Biz.recordSale(b, { kind: 'invoice', lines: [{ name: 'Catering', qty: 1, price: 1000 }], fx: { code: 'USD', rate: 56 }, customerId: null });
        Biz.receivePayment(s.id, { amount: 500, received: 28500, accountId: acc });
        const ret = Biz.recordReturn ? (() => { try { Biz.recordReturn(s.id, { lines: [{ index: 0, qty: 0.2 }], refund: 0, date: '2026-12-03' }); return 'ok'; } catch (e) { return e.message; } })() : 'n/a';
        const e = Biz.addExpense(b, { amount: 5800, category: 'Supplies', unpaid: true, vendor: 'Metro Paper', fx: { code: 'USD', amount: 100 } }); Biz.paySupplier(b, { expenseId: e.id, orig: 100, amount: 5700, accountId: acc });
        const r = Biz.report(b, '2026-12-01', '2026-12-31'); return { total: s.total, fxTotal: s.fx.total, dueO: Biz.dueOrig(s), fx: r.fxGain, sales: r.netSales }; }""", bz)
    check('18–19 foreign sale and supplier bill: gains and losses on their own line', {'total': f['total'], 'fxTotal': f['fxTotal'], 'fx': f['fx'], 'sales': f['sales']}, total=56000, fxTotal=1000, fx=500 + 100, sales=56000)
    check('20 partly paid foreign invoice: still owed in its currency', {'d': f['dueO']}, d=500)
    # 23 rounding and decimals
    r = js("""() => { const k = Accounts.create('Won', 'bank'); k.currency = 'KRW'; const y = Accounts.get(Object.values(Object.fromEntries(Accounts.list().map(a => [a.name, a.id])))[0]);
        const jy = Accounts.list().find(a => a.name === 'Yen cash');
        const e1 = UI.recordExchange(Accounts.DEFAULT, jy.id, 1000, 2650.7, '2026-12-04'), e2 = UI.recordExchange(Accounts.DEFAULT, k.id, 1000, 24312.6, '2026-12-04'), e3 = UI.recordExchange(Accounts.DEFAULT, Accounts.list().find(a => a.name === 'USD Savings').id, 1, 0.01, '2026-12-04');
        return { jpy: e1.ex.to.amount, krw: e2.ex.to.amount, kbal: Accounts.balance(k), tiny: e3.ex.to.amount, kwd: roundIn('KWD', 5.4321), digits: [curDigits('JPY'), curDigits('PHP'), curDigits('KWD')].join(',') }; }""")
    check('23 each currency keeps its own decimals', {'jpy': r['jpy'], 'krw': r['krw'], 'kbal': r['kbal'], 'tiny': r['tiny'], 'kwd': r['kwd'], 'd': r['digits']}, jpy=2651, krw=24313, kbal=24313, tiny=0.01, kwd=5.432, d='0,2,3')
    big = js("(u) => { const t = UI.recordExchange(Accounts.DEFAULT, u, 1e9, 17857142.86, '2026-12-05'); return [t.ex.from.amount, t.ex.to.amount]; }", usd)
    check('very large amounts', {'b': json.dumps(big)}, b=json.dumps([1000000000, 17857142.86]))
    # Unusual: zero or negative rates
    z = js("""(b) => { const out = []; const tr = (f) => { try { f(); out.push('saved'); } catch (e) { out.push('refused'); } };
        tr(() => Biz.recordSale(b, { kind: 'sale', lines: [{ name: 'x', qty: 1, price: 1 }], fx: { code: 'USD', rate: 0 } }));
        tr(() => Biz.recordSale(b, { kind: 'sale', lines: [{ name: 'x', qty: 1, price: 1 }], fx: { code: 'USD', rate: -5 } }));
        Store.state.settings.displayCurrency = 'USD'; tr(() => Display.setManual(0)); tr(() => Display.setManual(-1));
        out.push(typeof UI.recordExchange(Accounts.DEFAULT, Accounts.list().find(a => a.name === 'USD Savings').id, 100, 0, '2026-12-06')); return out.join(','); }""", bz)
    check('zero or negative rates are refused', {'z': z}, z='refused,refused,refused,refused,string')
    # 21 backup and restore, 22 sync
    bk = js("""() => { const b0 = JSON.parse(JSON.stringify(Backup.build())); const before = JSON.stringify([Store.state.accounts.map(a => a.currency || ''), Store.state.transactions.filter(t => t.fx || t.ex).length]);
        Store.state = Store.blank(); const v = Backup.validate(b0); Backup.restore(v, 'replace');
        return [before, JSON.stringify([Store.state.accounts.map(a => a.currency || ''), Store.state.transactions.filter(t => t.fx || t.ex).length]), !!Biz.col('bizSales').find(s => s.fx)]; }""")
    check('21 backup and restore keep every currency detail', {'same': bk[0] == bk[1], 'biz': bk[2]}, same=True, biz=True)
    sy = js("""() => { const base = JSON.parse(JSON.stringify(Store.state)), fp = SyncMerge.fingerprint(base), A = JSON.parse(JSON.stringify(base)), B = JSON.parse(JSON.stringify(base));
        const u = A.accounts.find(a => a.name === 'USD Savings'); A.transactions.push({ id: 'syncA', kind: 'expense', type: 'expense', amount: 560, category: 'Food', description: 'A', date: '2026-12-07', accountId: u.id, fx: { code: 'USD', amount: 10, rate: 56 }, createdAt: 1 });
        B.accounts.push({ id: 'eurAcc', name: 'EUR', type: 'bank', currency: 'EUR' }); A.savedAt = 2; B.savedAt = 3;
        const m = SyncMerge.merge(A, B, fp); return [!!m.transactions.find(t => t.id === 'syncA' && t.fx.code === 'USD'), m.accounts.find(a => a.id === 'eurAcc')?.currency, m.accounts.find(a => a.name === 'USD Savings').currency]; }""")
    check('22 sync from two devices keeps currencies and originals', {'s': json.dumps(sy)}, s=json.dumps([True, 'EUR', 'USD']))
    if errs: fails.append('page errors: ' + '; '.join(errs[:3]))
    b.close()
print('\n'.join('FAIL ' + f for f in fails))
print(f"{passes}/{passes + len(fails)} currency scenario checks passed")
sys.exit(1 if fails else 0)
