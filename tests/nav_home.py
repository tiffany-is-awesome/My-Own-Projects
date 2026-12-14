"""Navigation, Home, search and header: Personal group with tabs, old links, the Today card figures, search across
personal and business records (staff mode limited), the workspace-aware header, grouped business tabs, daytime card."""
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
    js("""async () => { CURRENCY = 'PHP'; LS.removeItem('tiffo.biz.staff'); Store.state = Store.blank(); Store.state.initialBalance = 10000; Store.save(); document.querySelectorAll('#authScreen,#onboarding').forEach(e => e && e.classList.add('hidden'));
      for (const t of ['Spent ₱250 on groceries', 'Got ₱5,000 salary', 'Spent ₱1,000 on rent']) await UI.submitNote(t);
      Store.state.budgets = [{ id: 'b1', category: 'Groceries', amount: 1000 }];
      Bills.list().push({ id: 'bl1', name: 'Meralco', amount: 2300, nextDue: '2026-12-10', active: true, kind: 'utility', freq: 'month' }); Store.save(); UI.renderAll(); Nav.go('home'); }""")
    # Navigation
    check('phone bar', {'n': js("() => [...document.querySelectorAll('#bottomNav [data-nav]')].map(b => b.dataset.nav).join(',')")}, n='home,personal,tell,business,records')
    js("() => Nav.go('personal')")
    check('Personal opens its first tab, with the tab bar', {'p': js("() => Nav.page"), 'tabs': js("() => !document.getElementById('personalTabs').classList.contains('hidden')"), 'on': js("() => document.querySelector('#bottomNav [data-nav=\"personal\"]').getAttribute('aria-current')")}, p='activity', tabs=True, on='page')
    js("() => document.querySelector('[data-ptab=\"accounts\"]').click()")
    check('tab bar works and is remembered', {'p': js("() => Nav.page"), 'again': js("() => { Nav.go('home'); Nav.go('personal'); return Nav.page; }")}, p='accounts', again='accounts')
    check('old #money link still works', {'p': js("() => { location.hash = '#money'; Nav.read(); return Nav.page; }")}, p='accounts')
    js("() => Nav.go('home')")
    check('tab bar hidden off Personal', {'h': js("() => document.getElementById('personalTabs').classList.contains('hidden')")}, h=True)
    where = lambda tool: js("(t) => Nav.OF[t]", tool)
    check('cards in their new homes', {'ledger': where('ledger'), 'bills': where('bills'), 'accounts': where('accounts'), 'invest': where('invest'), 'household': where('household'), 'spending': where('spending')}, ledger='activity', bills='plan', accounts='accounts', invest='own', household='household', spending='reports')
    # Home Today card
    txt = js("() => document.getElementById('todayRoot').innerText")
    check('Today: money, in, out, coming up, budgets', {'cash': '₱13,750' in txt, 'in': '₱5,000' in txt, 'out': '₱1,250' in txt, 'up': 'Meralco' in txt, 'bud': 'Groceries' in txt and '₱250 of ₱1,000' in txt}, cash=True, **{'in': True}, out=True, up=True, bud=True)
    check('Tell button on Home, no typing box', {'b': js("() => !!document.querySelector('#todayRoot [data-today-go=\"tell\"]')"), 'box': js("() => document.getElementById('dropzone').offsetParent === null")}, b=True, box=True)
    check('new people get the charts folded', {'c': js("() => { const k = Store.state.layout; delete Store.state.layout; const r = Layout.state().collapsed.join(','); Store.state.layout = k; return r; }")}, c='categories,balance')
    # Search
    sb = js("() => Biz.create({ name: 'Sunny Side Bakery', type: 'food', cash: 2000, taxMode: 'none' }).id")
    js("(id) => { Biz.saveCustomer(id, { name: 'Café Uno' }); Biz.saveItem(id, { kind: 'product', name: 'Ensaymada', price: 45, cost: 20 }); }", sb)
    groups = lambda q: js("(q) => Search.find(q).map(h => h.group + ':' + h.label)", q)
    check('search finds personal records', {'g': any(x.startswith('Records:') and 'roceries' in x for x in groups('groceries'))}, g=True)
    check('search finds bills and accounts', {'b': any(x.startswith('Bills') for x in groups('meralco')), 'a': any(x.startswith('Accounts') for x in groups('cash'))}, b=True, a=True)
    check('search finds business records', {'c': any('customers' in x for x in groups('cafe uno')), 'p': any('products' in x for x in groups('ensay'))}, c=True, p=True)
    js("() => UI.openSearch()"); pg.fill('#searchInput', 'Café Uno'); pg.wait_for_timeout(250)
    pg.click('#searchResults [data-sr="0"]'); pg.wait_for_timeout(150)
    check('opening a result goes to the record', {'p': js("() => Nav.page"), 'form': js("() => !document.getElementById('formModal').classList.contains('hidden')")}, p='business', form=True)
    js("() => UI.closeForm()")
    js("() => { Sec.on = () => true; }"); emp = js("(id) => Biz.saveEmployee(id, { name: 'Ana', role: 'cashier', payType: 'monthly', rate: 1 }).id", sb)
    js("(e) => Biz.enterStaff(e)", emp)
    check('staff search: only their business', {'personal': len([x for x in groups('groceries') if x.startswith('Records')]), 'cust': any('customers' in x for x in groups('cafe'))}, personal=0, cust=True)
    js("() => Biz.exitStaff()")
    # Header follows the workspace
    js("(id) => { Biz.setCurrent(id); Nav.go('business'); }", sb)
    check('header shows the business cash inside Business', {'l': js("() => document.querySelector('#balanceCard > div').textContent"), 'v': js("() => document.getElementById('balanceDisplay').textContent")}, l='Sunny Side Bakery: cash & bank', v='₱2,000.00')
    js("() => Nav.go('home')")
    check('header shows your money elsewhere', {'l': js("() => document.querySelector('#balanceCard > div').textContent"), 'v': js("() => document.getElementById('balanceDisplay').textContent")}, l='Money available now', v='₱13,750.00')
    # Business tabs in groups
    js("(id) => { Biz.setCurrent(id); Nav.go('business'); UI.bizTab = 'stock'; UI.renderBiz(); }", sb)
    rows = js("() => [...document.querySelectorAll('#bizRoot nav')].map(n => [...n.querySelectorAll('[data-biztab]')].map(b => b.textContent.trim()).join('|'))")
    check('grouped business tabs', {'top': rows[0], 'sub': rows[1] if len(rows) > 1 else ''}, top='Overview|Sell|Stock|People|Money|Reports|Settings', sub='Products & services|Stock|Production|Suppliers & purchases')
    # Daytime card is light; night keeps the dark card
    js("() => document.documentElement.classList.remove('dark')")
    light = js("() => getComputedStyle(document.getElementById('balanceCard')).backgroundImage")
    js("() => document.documentElement.classList.add('dark')")
    dark = js("() => getComputedStyle(document.getElementById('balanceCard')).backgroundImage")
    check('daytime balance card is light', {'l': '240, 253, 250' in light, 'd': light != dark}, l=True, d=True)
    if errs: fails.append('page errors: ' + '; '.join(errs[:3]))
    b.close()
print('\n'.join('FAIL ' + f for f in fails))
print(f"{passes}/{passes + len(fails)} navigation & home checks passed")
sys.exit(1 if fails else 0)
