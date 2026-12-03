"""Tell Tiffo: one box for home and business. Routing, saving when sure (with Undo and Move to…), asking when unsure,
the Home and Business boxes sharing the same router, questions, and the page itself."""
import sys, pathlib
from playwright.sync_api import sync_playwright
here = pathlib.Path(__file__).resolve().parent
html = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith('--') else here.parent / 'tiffo.html').resolve()
stub = "window.Chart=class{constructor(){}update(){}destroy(){}};Chart.defaults={font:{},color:''};"
fails, passes = [], 0
def check(name, got, **want):
    global passes
    got = got or {}
    bad = {k: (v, got.get(k)) for k, v in want.items() if got.get(k) is None or (abs(got.get(k) - v) > 0.011 if isinstance(v, (int, float)) and not isinstance(v, bool) else got.get(k) != v)}
    if bad: fails.append(f"{name}: " + ', '.join(f"{k} want {w} got {g}" for k, (w, g) in bad.items()))
    else: passes += 1
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(timezone_id='Asia/Manila', viewport={'width': 390, 'height': 844}).new_page(); pg.add_init_script(stub)
    pg.clock.set_fixed_time('2026-12-03T10:00:00+08:00')
    for pat in ['**/chart.umd.min.js', '**/cdn.tailwindcss.com/**', '**/supabase-js@2**', '**/js.puter.com/**']: pg.route(pat, lambda r: r.fulfill(body='', content_type='text/javascript'))
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(html.as_uri()); pg.wait_for_timeout(700)
    js = lambda code, *a: pg.evaluate(code, (a[0] if len(a) == 1 else list(a)) if a else None)
    formOpen = lambda: not js("() => document.getElementById('formModal').classList.contains('hidden')")
    last = lambda: js("() => (Store.state.tellLog || []).at(-1)")
    pg.evaluate("() => { window.askConfirm = async () => true; }")
    js("() => { CURRENCY = 'PHP'; LS.removeItem('tiffo.biz.staff'); LS.removeItem('tiffo.tell.ws'); Store.state = Store.blank(); Store.state.initialBalance = 10000; Store.save(); document.querySelectorAll('#authScreen,#onboarding').forEach(e => e && e.classList.add('hidden')); UI.renderAll(); }")
    bake = js("() => Biz.create({ name: 'Sunny Side Bakery', type: 'food', cash: 2000, taxMode: 'none' }).id")
    ens = js("(id) => Biz.saveItem(id, { kind: 'product', name: 'Ensaymada', price: 45, cost: 20, track: true, opening: 40 }).id", bake)
    js("(id) => Biz.saveCustomer(id, { name: 'Café Uno' })", bake)
    shop = js("() => Biz.create({ name: 'Sunny Side Stationery', type: 'retail', cash: 1000, taxMode: 'none' }).id")
    nb = js("(id) => Biz.saveItem(id, { kind: 'product', name: 'Notebook', price: 120, cost: 60, track: true, opening: 10 }).id", shop)
    js("(id) => Biz.saveSupplier(id, { name: 'Metro Paper' })", shop)

    # The page and the navigation
    check('Tell is in the bottom bar', {'n': js("() => !!document.querySelector('#bottomNav [data-nav=\"tell\"]')"), 't': js("() => !!document.querySelector('#topNav [data-nav=\"tell\"]')")}, n=True, t=True)
    js("() => Nav.go('tell')")
    check('Tell page shows', {'v': js("() => !!document.querySelector('#tellInput') && document.querySelector('[data-tool=\"tell\"]').offsetParent !== null"), 'chips': js("() => document.querySelectorAll('[data-tell-ws]').length")}, v=True, chips=4)
    def tell(t, ws=None):
        if ws: js("(w) => { LS.setItem('tiffo.tell.ws', w); UI.renderTell(); }", ws)
        pg.fill('#tellInput', t); pg.click('#tellForm button[type=submit]'); pg.wait_for_timeout(120)

    # Routing
    route = lambda t: js("(t) => Tell.route(t, 'auto').ws", t)
    check('routing', {'a': route('Spent ₱250 on groceries using GCash') == 'personal', 'b': route('Sold 4 ensaymada for ₱180') == bake, 'c': route('Sold 2 notebooks for ₱240') == shop,
      'd': route('Bought ₱500 paper from Metro Paper') == shop, 'e': route('Café Uno paid ₱500') == bake, 'f': route('Paid ₱300 for the shop electricity') in (bake, shop), 'g': route('Got ₱5,000 salary') == 'personal'}, a=True, b=True, c=True, d=True, e=True, f=True, g=True)

    # Personal, saved straight away and listed
    tell('Spent ₱250 on groceries', 'auto')
    check('personal saved and listed', {'ws': last()['ws'], 'tx': js("() => Store.state.transactions.length"), 'form': formOpen()}, ws='personal', tx=1, form=False)
    js("() => UI.renderTell()")
    check('listed on the page', {'l': 'groceries' in js("() => document.getElementById('tellRoot').innerText").lower()}, l=True)
    js("(id) => { Tell.undo(id); UI.renderAll(); }", last()['id'])
    check('Undo removes the personal entry', {'tx': js("() => Store.state.transactions.length")}, tx=0)

    # Business, saved straight away into the right business
    tell('Sold 4 ensaymada for ₱180 cash')
    s = js("(id) => Biz.of('bizSales', id).at(-1)", bake)
    check('bakery sale saved', {**(s or {}), 'ws': last()['ws'] == bake, 'form': formOpen()}, total=180, cogs=80, ws=True, form=False)
    check('personal money untouched by business', {'c': js("() => Store.balance()")}, c=10000)
    # Move a business entry to Personal: it's undone there and told again as personal
    tell('Sold 2 notebooks for ₱240 cash')
    moved = last()['id']
    js("(id) => Tell.move(id, 'personal')", moved); pg.wait_for_timeout(150)
    check('moved out of the shop', {'n': js("(id) => Biz.of('bizSales', id).length", shop), 'u': js("(id) => Store.state.tellLog.find(e => e.id === id).undone", moved), 'stock': js("(id) => Biz.stockOf(id).qty", nb)}, n=0, u=True, stock=10)

    # Things that still ask first
    tell('Sold 20 notebooks for ₱2,400 cash')
    check('not enough stock → form, nothing saved', {'n': js("(id) => Biz.of('bizSales', id).length", shop)}, n=0)
    js("() => UI.closeForm && UI.closeForm()"); pg.wait_for_timeout(80); js("() => { const y = document.querySelector('#confirmNo'); y && y.click(); }")
    tell('Sold 1 notebook for ₱30 cash')
    check('below cost → asks', {'n': js("(id) => Biz.of('bizSales', id).length", shop)}, n=0)
    js("() => UI.closeForm && UI.closeForm()")
    tell('Bought packaging for the shop', shop)
    check('missing amount → form', {'form': formOpen(), 'n': js("(id) => Biz.of('bizExpenses', id).length", shop)}, form=True, n=0)
    js("() => UI.closeForm()")
    tell('Received 5 notebooks', shop)
    check('stock deliveries always ask', {'form': formOpen()}, form=True)
    js("() => UI.closeForm()")
    tell('I put in ₱5,000', shop)
    check('owner money always asks', {'form': formOpen()}, form=True)
    js("() => UI.closeForm()")

    # Choosing the workspace
    tell('Spent ₱300 on supplies', bake)
    check('chosen business gets it', {'n': js("(id) => Biz.of('bizExpenses', id).filter(e => e.amount === 300).length", bake), 'ws': last()['ws'] == bake}, n=1, ws=True)
    tell('Bought ₱500 paper from Metro Paper', 'personal')
    check('chosen Personal gets it even with a supplier name', {'ws': last()['ws'] if last()['text'].startswith('Bought ₱500') else 'none'}, ws='personal')

    # Typing happens only on Tell Tiffo; Home and Business point there
    js("([b, e]) => Biz.recordSale(b, { kind: 'invoice', customerId: Biz.customers(b)[0].id, lines: [{ itemId: e, qty: 2, price: 45 }], paid: 0 })", bake, ens)
    js("() => { LS.setItem('tiffo.tell.ws', 'auto'); Nav.go('home'); }")
    check('no typing box on Home', {'v': js("() => document.getElementById('dropzone').offsetParent === null"), 'btn': js("() => !!document.querySelector('#todayRoot [data-today-go=\"tell\"]')")}, v=True, btn=True)
    pg.click('#todayRoot [data-today-go="tell"]'); pg.wait_for_timeout(100)
    check('Home button opens Tell Tiffo', {'p': js("() => Nav.page"), 'f': js("() => document.activeElement?.id")}, p='tell', f='tellInput')
    tell('Café Uno paid ₱90 cash')
    check('Auto → the bakery for its customer', {'k': last()['kind'], 'ws': last()['ws'] == bake, 'owed': js("(b) => Biz.receivables(b)", bake)}, k='payment', ws=True, owed=0)
    tell('Spent ₱120 on lunch')
    check('Auto → personal', {'ws': last()['ws']}, ws='personal')
    js("(id) => { Biz.setCurrent(id); Nav.go('business'); UI.bizTab = 'overview'; UI.renderBiz(); }", shop)
    check('no typing box on the Business overview', {'f': js("() => !!document.getElementById('bizTell')"), 'btn': js("() => !!document.querySelector('[data-biz-tell]')")}, f=False, btn=True)
    pg.click('[data-biz-tell]'); pg.wait_for_timeout(100)
    check('Business button opens Tell set to that business', {'p': js("() => Nav.page"), 'ws': js("() => LS.getItem('tiffo.tell.ws')") == shop, 'on': js("(id) => document.querySelector(`[data-tell-ws=\"${id}\"]`).getAttribute('aria-checked')", shop)}, p='tell', ws=True, on='true')
    pg.fill('#tellInput', 'Sold 1 notebook for ₱120 cash'); pg.click('#tellForm button[type=submit]'); pg.wait_for_timeout(150)
    check('saved into that business', {'ws': last()['ws'] == shop, 'k': last()['kind']}, ws=True, k='sale')
    tell('Who owes me?', 'auto')
    check('questions answered on Tell Tiffo', {'p': js("() => Nav.page"), 'a': 'owe' in js("() => document.getElementById('tellAnswer').innerText").lower()}, p='tell', a=True)
    check('no example buttons, short guidance', {'ex': js("() => document.querySelectorAll('[data-tell-ex]').length"), 'g': 'text a friend' in js("() => document.getElementById('tellRoot').innerText"), 'rows': js("() => document.getElementById('tellInput').rows")}, ex=0, g=True, rows=7)

    # Staff mode stays inside its business
    js("() => { Sec.on = () => true; }")
    emp = js("(id) => Biz.saveEmployee(id, { name: 'Ana', role: 'cashier', payType: 'monthly', rate: 1 }).id", bake)
    js("(e) => Biz.enterStaff(e)", emp)
    check('staff: everything goes to their business', {'r': js("() => Tell.route('Spent ₱250 on groceries', 'personal').ws") == bake}, r=True)
    n0 = js("() => Store.state.transactions.length")
    js("() => Tell.submit('hello there', { forced: 'personal' })"); pg.wait_for_timeout(80)
    check('staff: never falls through to personal money', {'n': js("() => Store.state.transactions.length") - n0}, n=0)
    js("() => Biz.exitStaff()")

    # Backups keep the list
    check('backup keeps the Tell list', {'a': js("() => Backup.ARRAYS.includes('tellLog')")}, a=True)
    if errs: fails.append('page errors: ' + '; '.join(errs[:3]))
    b.close()
print('\n'.join('FAIL ' + f for f in fails))
print(f"{passes}/{passes + len(fails)} Tell Tiffo checks passed")
sys.exit(1 if fails else 0)
