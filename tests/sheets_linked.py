"""Sheets stage 4: linked Tiffo data. Read-only linked tables that refresh when records change, "Open original",
no duplicated or changed records, personal/business separation, staff limits, TIFFO() figures, tables move with
inserted rows and can't be cut through, covered typed cells are kept, CSV includes linked values, nothing runs as code."""
import sys, pathlib
from playwright.sync_api import sync_playwright
here = pathlib.Path(__file__).resolve().parent
html = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith('--') else here.parent / 'tiffo.html').resolve()
stub = "window.Chart=class{constructor(){}update(){}destroy(){}};Chart.defaults={font:{},color:''};"
fails, passes = [], 0
def check(label, got, **want):
    global passes
    got = got or {}
    bad = {k: (v, got.get(k)) for k, v in want.items() if got.get(k) is None or (abs(got.get(k) - v) > 0.011 if isinstance(v, (int, float)) and not isinstance(v, bool) else got.get(k) != v)}
    if bad: fails.append(f"{label}: " + ', '.join(f"{k} want {w} got {g}" for k, (w, g) in bad.items()))
    else: passes += 1
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(timezone_id='Asia/Manila', viewport={'width': 1300, 'height': 900}).new_page(); pg.add_init_script(stub)
    pg.clock.set_fixed_time('2026-12-03T10:00:00+08:00')
    for pat in ['**/chart.umd.min.js', '**/cdn.tailwindcss.com/**', '**/supabase-js@2**', '**/js.puter.com/**']: pg.route(pat, lambda r: r.fulfill(body='', content_type='text/javascript'))
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(html.as_uri()); pg.wait_for_timeout(700)
    js = lambda code, *a: pg.evaluate(code, (a[0] if len(a) == 1 else list(a)) if a else None)
    def fill(k, v): pg.evaluate("([k, v]) => { const el = document.getElementById('fm_' + k); if (el.type === 'checkbox') el.checked = !!v; else el.value = v; el.dispatchEvent(new Event('change', {bubbles: true})); }", [k, v])
    def submit(): return pg.evaluate("async () => { await UI.submitForm(); return document.getElementById('formModal').classList.contains('hidden') ? '' : (document.getElementById('fmError')?.innerText || document.getElementById('formModal').innerText || ''); }")
    def cell(k): return js("(k) => { const p = SheetFx.parseKey(k); UI.shReveal(p.c, p.r); UI.shDrawGrid(); const td = document.querySelector(`#shGrid td[data-c=\"${p.c}\"][data-r=\"${p.r}\"]`); return td ? td.textContent : null; }", k)
    def sel(k): js("(k) => { const p = SheetFx.parseKey(k); UI.sh.sel = { c: p.c, r: p.r, c2: p.c, r2: p.r }; UI.shDrawGrid(); UI.shSyncBar(); document.getElementById('shGrid').focus(); }", k)
    def typ(k, text): sel(k); pg.keyboard.press('F2'); pg.keyboard.type(text); pg.keyboard.press('Enter'); pg.wait_for_timeout(20)
    def link(src, at, **o):
        sel(at); js("() => UI.shLinkForm()"); pg.wait_for_timeout(40); fill('src', src)
        if js("() => !!document.getElementById('fm_where')"): fill('where', 'here')
        for k, v in o.items(): fill(k, v)
        return submit()
    toasts = lambda: js("() => document.getElementById('toasts').innerText")
    js("""async () => { CURRENCY = 'PHP'; setCurrency('PHP'); LS.removeItem('tiffo.biz.staff'); Store.state = Store.blank(); Store.state.initialBalance = 10000; Store.save(); document.querySelectorAll('#authScreen,#onboarding').forEach(e => e && e.classList.add('hidden'));
      Store.addTransaction({ kind: 'expense', amount: 250, category: 'Food', description: 'Groceries', date: '2026-12-01' });
      Store.addTransaction({ kind: 'expense', amount: 120, category: 'Transport', description: 'Jeep fare', date: '2026-12-02' });
      Store.addTransaction({ kind: 'income', amount: 5000, category: 'Salary', description: 'Pay', date: '2026-12-02' });
      Store.addTransaction({ kind: 'expense', amount: 999, category: 'Food', description: 'Last month', date: '2026-11-20' });
      Store.state.budgets.push({ id: 'bud1', category: 'Food', amount: 3000 }); Store.save(); UI.renderAll(); }""")
    b1 = js("() => Biz.create({ name: 'Sunny Side Bakery', type: 'food', cash: 1000, taxMode: 'none' }).id")
    b2 = js("() => Biz.create({ name: 'Café Uno', type: 'food', cash: 500, taxMode: 'none' }).id")
    js("""([b1, b2]) => { const it = Biz.saveItem(b1, { name: 'Pandesal', price: 10, cost: 4, trackStock: false }); const ac = Biz.accounts(b1)[0].id;
        Biz.recordSale(b1, { kind: 'sale', lines: [{ itemId: it.id, name: 'Pandesal', qty: 30, price: 10 }], paid: 300, accountId: ac, method: 'cash', date: '2026-12-02' });
        const it2 = Biz.saveItem(b2, { name: 'Latte', price: 150, cost: 50, trackStock: false }); Biz.recordSale(b2, { kind: 'sale', lines: [{ itemId: it2.id, name: 'Latte', qty: 2, price: 150 }], paid: 300, accountId: Biz.accounts(b2)[0].id, method: 'cash', date: '2026-12-02' }); }""", b1, b2)
    counts = lambda: js("() => [Store.state.transactions.length, Biz.col('bizSales').length, Biz.col('bizExpenses').length, Biz.col('bizItems').length].join(',')")
    c0 = counts()
    js("() => { Nav.go('sheets'); const s = Sheets.create({ name: 'December spending', ws: 'personal' }); UI.shOpen(s.id); }"); pg.wait_for_timeout(80)
    check('personal sheet offers personal records only', {'src': js("() => SheetLinks.allowed(UI.shSheet()).join(',')")}, src='transactions,bycat,accounts,budgets,pockets,bills,investments,assets')
    e = link('transactions', 'A1', period='month')
    check('insert a linked table', {'e': e, 'h': cell('A1'), 'f1': cell('F1'), 'desc': cell('B2'), 'amt': cell('F2'), 'inc': cell('F4'), 'rows': js("() => [...UI.shOverlay(UI.shTab()).keys()].filter(k => k.startsWith('A')).length"), 'cls': js("() => document.querySelector('#shGrid td[data-c=\"0\"][data-r=\"1\"]').classList.contains('sh-l')")}, e='', h='Date', f1='Amount', desc='Groceries', amt='-₱250.00', inc='₱5,000.00', rows=4, cls=True)
    typ('H1', '=SUM(F2:F20)'); typ('H2', '=SUMIF(C2:C20,"Food",F2:F20)')
    check('formulas use linked cells', {'sum': cell('H1'), 'food': cell('H2')}, sum='4630', food='-250')
    # Read-only
    typ('B2', 'Hacked'); sel('B2'); pg.keyboard.press('Delete')
    check('linked cells are read-only', {'b2': cell('B2'), 'rec': js("() => Store.state.transactions.find(t => t.date === '2026-12-01').description"), 'msg': 'read-only' in toasts()}, b2='Groceries', rec='Groceries', msg=True)
    js("() => { const dt = new DataTransfer(); dt.setData('text/plain', 'x\\ty'); UI.sh.sel = { c: 1, r: 1, c2: 1, r2: 1 }; document.getElementById('shGrid').focus(); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }")
    check('paste can’t overwrite linked cells', {'b2': cell('B2')}, b2='Groceries')
    sel('B2'); check('formula bar explains and offers Open original', {'t': 'From your Tiffo records' in js("() => document.getElementById('shErr').innerText"), 'open': js("() => !!document.querySelector('#shErr [data-sh-cmd=\"openlink\"]')"), 'ro': js("() => document.getElementById('shInput').readOnly")}, t=True, open=True, ro=True)
    # Live: new and changed records show up by themselves
    js("() => { Store.addTransaction({ kind: 'expense', amount: 80, category: 'Food', description: 'Bread', date: '2026-12-03' }); UI.renderAll(); }")
    check('new record appears', {'b5': cell('B5'), 'sum': cell('H1'), 'food': cell('H2')}, b5='Bread', sum='4550', food='-330')
    js("() => { const t = Store.state.transactions.find(t => t.description === 'Groceries'); t.amount = 300; Store.save(); UI.renderAll(); }")
    check('changed record updates', {'f2': cell('F2'), 'food': cell('H2')}, f2='-₱300.00', food='-380')
    check('nothing is stored as cells (no copies of records)', {'n': js("() => Object.keys(UI.shTab().cells).length"), 'links': js("() => UI.shTab().links.length"), 'json': 'Groceries' in js("() => JSON.stringify(UI.shTab())")}, n=2, links=1, json=False)
    # Open original
    sel('C3'); js("() => UI.shOpenLink()"); pg.wait_for_timeout(80)
    check('Open original opens the record', {'page': js("() => Nav.page"), 'form': js("() => !document.getElementById('formModal').classList.contains('hidden')")}, page='activity', form=True)
    js("() => UI.closeForm()"); js("() => Nav.go('sheets')"); pg.wait_for_timeout(400)
    # Typed cells in the way; tables that grow over typed cells
    typ('A9', 'my note')
    e = link('accounts', 'A8')
    check('won’t cover typed cells when inserting', {'e': 'typed cells in the way' in e}, e=True)
    js("() => UI.closeForm()"); pg.wait_for_timeout(400)
    typ('A7', 'below the table')
    js("() => { Store.addTransaction({ kind: 'expense', amount: 10, category: 'Food', description: 'Candy', date: '2026-12-03' }); Store.addTransaction({ kind: 'expense', amount: 11, category: 'Food', description: 'Gum', date: '2026-12-03' }); UI.renderAll(); }")
    check('a grown table keeps covered typed cells and says so', {'kept': js("() => UI.shTab().cells.A7.v"), 'note': 'grown over 1 typed cell' in js("() => document.getElementById('shNote').textContent")}, kept='below the table', note=True)
    js("() => { const t = Store.state.transactions; t.splice(t.findIndex(x => x.description === 'Gum'), 1); Store.save(); UI.renderAll(); }")
    # Rows: insert above moves the table; deleting through it is refused
    sel('A1'); js("() => { const s = document.getElementById('shIns'); s.value = 'rowA'; s.dispatchEvent(new Event('change', { bubbles: true })); }")
    check('insert a row above: the table moves down', {'a2': cell('A2'), 'h': js("() => UI.shTab().cells.H2?.v"), 'v': cell('H2')}, a2='Date', h='=SUM(F3:F21)', v='4490')
    sel('B4'); js("() => { const s = document.getElementById('shDel'); s.value = 'rows'; s.dispatchEvent(new Event('change', { bubbles: true })); }")
    check('can’t delete through a linked table', {'a2': cell('A2'), 'msg': 'linked Tiffo table' in toasts()}, a2='Date', msg=True)
    js("() => UI.shUndo()")
    # CSV includes linked values
    csv = js("() => Sheets.toCSV(UI.shSheet(), UI.shTab(), UI.shBook(), UI.shOverlay(UI.shTab()))")
    check('CSV includes linked values', {'g': 'Groceries' in csv, 'd': '2026-12-01' in csv}, g=True, d=True)
    # TIFFO() figures
    typ('J1', '=TIFFO("spent","Food")'); typ('J2', '=TIFFO("earned")'); typ('J3', '=TIFFO("budget","Food")-TIFFO("spent","Food")'); typ('J4', '=TIFFO("spent","Food","2026-11")'); typ('J5', '=TIFFO("sales")'); typ('J6', '=TIFFO("nope")')
    check('TIFFO() figures', {'spent': cell('J1'), 'earned': cell('J2'), 'left': cell('J3'), 'nov': cell('J4'), 'biz': cell('J5'), 'bad': cell('J6')}, spent='390', earned='5000', left='2610', nov='999', biz='#REF!', bad='#VALUE!')
    # Remove the table, then undo
    sel('B3'); js("() => UI.shCmd('editlink')"); pg.wait_for_timeout(40); js("() => document.getElementById('fmDanger').click()"); pg.wait_for_timeout(60)
    check('remove the table (records untouched)', {'b3': cell('B3'), 'links': js("() => UI.shTab().links.length"), 'tx': js("() => Store.state.transactions.length")}, b3='', links=0, tx=6)
    js("() => UI.shUndo()")
    check('undo brings it back', {'links': js("() => UI.shTab().links.length")}, links=1)
    # Business sheets: only that business
    js("(b) => { const s = Sheets.create({ name: 'Bakery sales', ws: b }); UI.sh = null; UI.shOpen(s.id); }", b1); pg.wait_for_timeout(60)
    check('business sheet offers business records only', {'src': js("() => SheetLinks.allowed(UI.shSheet()).join(',')")}, src='sales,expenses,products,customers')
    e = link('sales', 'A1', period='all')
    check('only this business’s sales', {'e': e, 'cust': cell('C2'), 'tot': cell('D2'), 'other': cell('B3')}, e='', cust='Walk-in', tot='₱300.00', other='')
    typ('H1', '=TIFFO("sales")'); typ('H2', '=TIFFO("spent")'); typ('H3', '=TIFFO("cash")')
    check('business TIFFO()', {'sales': cell('H1'), 'personal': cell('H2'), 'cash': cell('H3')}, sales='300', personal='#REF!', cash='1300')
    # Staff without reports permission see no business figures
    sid = js("() => UI.sh.id")
    js("() => { Sec.on = () => true; }"); emp = js("(id) => Biz.saveEmployee(id, { name: 'Ana', role: 'cashier', payType: 'monthly', rate: 1 }).id", b1)
    js("(e) => Biz.enterStaff(e)", emp)
    js("(id) => { Nav.go('sheets'); UI.sh = null; UI._shBookFor = null; UI.shOpen(id); }", sid); pg.wait_for_timeout(60)
    check('staff without reports: no linked data', {'can': js("() => Biz.can('reports')"), 'src': js("() => SheetLinks.allowed(UI.shSheet()).length"), 'b2': cell('C2'), 'fig': cell('H1')}, can=False, src=0, b2='', fig='#REF!')
    js("() => Biz.exitStaff()")
    # Nothing runs as code; no records were created or changed by any of this
    js("() => { Store.addTransaction({ kind: 'expense', amount: 1, category: 'Food', description: '<img src=x onerror=\"window.__x=1\">', date: '2026-12-03' }); UI.renderAll(); }")
    js("() => { UI.sh = null; UI.shOpen(Sheets.list()[0].id); }"); pg.wait_for_timeout(60)
    check('nothing runs as code', {'x': js("() => !!window.__x")}, x=False)
    check('no records created by sheets', {'c': js("() => [Store.state.transactions.length - 1, Biz.col('bizSales').length, Biz.col('bizExpenses').length, Biz.col('bizItems').length].join(',')")}, c=','.join([str(int(c0.split(',')[0]) + 2)] + c0.split(',')[1:]))
    if errs: fails.append('page errors: ' + '; '.join(errs[:3]))
    b.close()
print('\n'.join('FAIL ' + f for f in fails))
print(f"{passes}/{passes + len(fails)} linked-data checks passed")
sys.exit(1 if fails else 0)
