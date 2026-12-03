"""Notes: write, format, pin, archive, tags, folders, Personal/Business, links to records (shown on the record),
old notes fields shown, search, never money, staff limits, backup, nothing runs as code."""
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
    pg = b.new_context(timezone_id='Asia/Manila', viewport={'width': 1100, 'height': 900}).new_page(); pg.add_init_script(stub)
    pg.clock.set_fixed_time('2026-12-03T10:00:00+08:00')
    for pat in ['**/chart.umd.min.js', '**/cdn.tailwindcss.com/**', '**/supabase-js@2**', '**/js.puter.com/**']: pg.route(pat, lambda r: r.fulfill(body='', content_type='text/javascript'))
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(html.as_uri()); pg.wait_for_timeout(700)
    js = lambda code, *a: pg.evaluate(code, (a[0] if len(a) == 1 else list(a)) if a else None)
    def fill(k, v): pg.evaluate("([k, v]) => { const el = document.getElementById('fm_' + k); if (el.type === 'checkbox') el.checked = !!v; else el.value = v; el.dispatchEvent(new Event('change', {bubbles: true})); }", [k, v])
    def submit(): return pg.evaluate("async () => { await UI.submitForm(); return document.getElementById('formModal').classList.contains('hidden') ? '' : (document.getElementById('formModal').innerText || ''); }")
    js("""async () => { CURRENCY = 'PHP'; LS.removeItem('tiffo.biz.staff'); Store.state = Store.blank(); Store.state.initialBalance = 10000; Store.save(); document.querySelectorAll('#authScreen,#onboarding').forEach(e => e && e.classList.add('hidden'));
      await UI.submitNote('Spent ₱250 on groceries'); UI.renderAll(); }""")
    bz = js("() => Biz.create({ name: 'Sunny Side Bakery', type: 'food', cash: 1000, taxMode: 'none' }).id")
    cust = js("(id) => Biz.saveCustomer(id, { name: 'Café Uno', notes: 'Prefers delivery on Fridays' }).id", bz)
    tx0 = js("() => Store.state.transactions.length")
    js("() => Nav.go('notes')")
    check('Notes page and nav', {'nav': js("() => !!document.querySelector('#topNav [data-nav=\"notes\"]')"), 'page': js("() => document.querySelector('[data-tool=\"notes\"]').offsetParent !== null"), 'more': js("() => !!document.querySelector('#morelinksRoot [data-today-go=\"notes\"]')")}, nav=True, page=True, more=True)
    # A personal note with a checklist, and the money rule
    pg.click('[data-note-new]'); pg.wait_for_timeout(60)
    fill('title', 'Paid supplier ₱2,000'); fill('body', 'Remember:\n- ask about bulk discount\n[ ] call Metro Paper\n[x] check invoice'); fill('ws', 'personal'); fill('pinned', True); fill('tags', 'suppliers, #todo'); fill('folder', 'Shop')
    e = submit()
    if e: fails.append('save note: ' + e[:200])
    n = js("() => Notes.list()[0]")
    check('note saved', {'t': n['title'], 'ws': n['ws'], 'pin': n['pinned'], 'tags': ','.join(n['tags']), 'f': n['folder']}, t='Paid supplier ₱2,000', ws='personal', pin=True, tags='suppliers,todo', f='Shop')
    check('a note never records money', {'tx': js("() => Store.state.transactions.length") - tx0, 'biz': js("(id) => Biz.of('bizExpenses', id).length + Biz.col('bizSupplierPays').length", bz)}, tx=0, biz=0)
    body = js("() => document.getElementById('notesRoot').innerHTML")
    check('formatting: list and checklist', {'ul': '<ul' in body, 'cb': body.count('data-note-check'), 'done': 'line-through' in body}, ul=True, cb=2, done=True)
    js("() => document.querySelector('[data-note-check][data-line=\"2\"]').click()"); pg.wait_for_timeout(80)
    check('tick a checklist line', {'b': '[x] call Metro Paper' in js("() => Notes.list()[0].body")}, b=True)
    # A business note linked from the customer record
    js("([b, c]) => { Biz.setCurrent(b); UI.bizCustomerForm(Biz.find('bizCustomers', c)); }", bz, cust); pg.wait_for_timeout(60)
    check('customer form shows the notes strip', {'s': js("() => !!document.querySelector('#fmFields [data-note-strip]')")}, s=True)
    pg.click('[data-note-for]'); pg.wait_for_timeout(80)
    fill('title', 'Delivery'); fill('body', 'Gate code 1234'); e = submit()
    if e: fails.append('linked note: ' + e[:200])
    ln = js("() => Notes.list().at(-1)")
    check('linked note belongs to the business', {'ws': ln['ws'] == bz, 'link': ln['links'][0]['type'], 'label': ln['links'][0]['label']}, ws=True, link='customer', label='Café Uno')
    js("([b, c]) => UI.bizCustomerForm(Biz.find('bizCustomers', c))", bz, cust); pg.wait_for_timeout(60)
    check('the record shows its note', {'s': 'Delivery' in js("() => document.querySelector('#fmFields [data-note-strip]').innerText")}, s=True)
    js("() => UI.closeForm()")
    # Filters, old notes field, search
    js("() => { Nav.go('notes'); UI.notesF = null; UI.renderNotes(); }")
    titles = lambda: js("() => [...document.querySelectorAll('#notesRoot [data-note-open]')].map(b => b.textContent.trim())")
    check('all notes, pinned first, old customer note included', {'first': titles()[0].endswith('Paid supplier ₱2,000'), 'field': any('Customer: Café Uno' in t for t in titles()), 'n': len(titles())}, first=True, field=True, n=3)
    js("(id) => document.querySelector(`[data-nf-ws=\"${id}\"]`).click()", bz)
    check('filter by business', {'n': len(titles()), 'p': any('Paid supplier' in t for t in titles())}, n=2, p=False)
    js("() => { UI.notesF.ws = 'all'; UI.notesF.tag = 'todo'; UI.renderNotes(); }")
    check('filter by tag', {'n': len(titles())}, n=1)
    js("() => { UI.notesF.tag = ''; }")
    pg.fill('#notesSearch', 'gate code'); pg.wait_for_timeout(300)
    check('search notes', {'n': len(titles()), 't': titles()[0] if titles() else ''}, n=1, t='Delivery')
    check('search everything finds notes', {'g': any(h.startswith('Notes:') for h in js("() => Search.find('bulk discount').map(h => h.group + ':' + h.label)"))}, g=True)
    # Archive and delete with undo
    js("() => { const n = Notes.list().at(-1); Notes.save({ ...n, tags: n.tags.join(','), archived: true }, n); UI.notesF = { q: '', ws: 'all', view: 'all', tag: '', folder: '' }; UI.renderNotes(); }")
    check('archived notes leave the main list', {'n': len(titles())}, n=2)
    js("() => { UI.notesF.view = 'archived'; UI.renderNotes(); }")
    check('and show under Archived', {'n': len(titles())}, n=1)
    js("() => { UI.noteForm(Notes.list()[0]); }"); pg.wait_for_timeout(60)
    js("() => document.getElementById('fmDanger').click()"); pg.wait_for_timeout(100)
    check('deleted', {'n': js("() => Notes.list().length")}, n=1)
    js("() => document.querySelector('#toasts button')?.click()"); pg.wait_for_timeout(100)
    check('undo brings it back', {'n': js("() => Notes.list().length")}, n=2)
    # Staff see only their business's notes; backups keep notes
    js("() => { Sec.on = () => true; }"); emp = js("(id) => Biz.saveEmployee(id, { name: 'Ana', role: 'cashier', payType: 'monthly', rate: 1 }).id", bz)
    js("(e) => Biz.enterStaff(e)", emp)
    check('staff: only their business', {'n': js("() => Notes.visible().length"), 'ws': js("(b) => Notes.visible().every(n => n.ws === b)", bz)}, n=1, ws=True)
    js("() => { UI.notesF = null; Nav.go('notes'); }")
    check('staff can open Notes and see only business notes', {'p': js("() => (UI.notesF = null, Nav.page)"), 'personal': js("() => document.getElementById('notesRoot').textContent.includes('Paid supplier')")}, p='notes', personal=False)
    js("() => Biz.exitStaff()")
    js("() => { Store.state.notes.push({ id: 'zz', ws: 'personal', title: 'Fresh pasted note', body: '', tags: [], links: [], createdAt: 1, updatedAt: 1 }); Nav.go('notes'); }")
    js("() => { Store.state.notes.push({ id: 'dash', ws: 'personal', title: 'Dash list', body: '- [ ] rice', tags: [], links: [], createdAt: 2, updatedAt: 2 }); Notes.toggle('dash', 0); }")
    check('"- [ ] item" is a checklist too', {'b': js("() => Notes.get('dash').body"), 'box': js("() => Notes.render(Notes.get('dash')).includes('checkbox')")}, b='- [x] rice', box=True)
    check('opening Notes redraws it', {'t': js("() => document.getElementById('notesRoot').textContent.includes('Fresh pasted note')")}, t=True)
    check('backups keep notes', {'a': js("() => Backup.ARRAYS.includes('notes')")}, a=True)
    # Nothing in a note runs as code
    X = '<img src=x onerror="window.__x=1">'
    js("(X) => { Notes.save({ title: X, body: X + '\\n- ' + X + '\\n[ ] ' + X, tags: X, folder: X, ws: 'personal', link: { type: 'customer', id: 'x', label: X } }); UI.notesF = null; Nav.go('notes'); UI.renderNotes(); UI.openSearch(); document.getElementById('searchInput').value = 'img'; UI.renderSearch('img'); }", X)
    pg.wait_for_timeout(150)
    check('nothing runs as code', {'x': js("() => !!window.__x")}, x=False)
    if errs: fails.append('page errors: ' + '; '.join(errs[:3]))
    b.close()
print('\n'.join('FAIL ' + f for f in fails))
print(f"{passes}/{passes + len(fails)} notes checks passed")
sys.exit(1 if fails else 0)
