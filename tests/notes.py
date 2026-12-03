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
    check('one box: notes live on Tell Tiffo', {'page': js("() => Nav.page"), 'nav': js("() => !!document.querySelector('#topNav [data-nav=\"notes\"]')"), 'list': js("() => document.getElementById('notesRoot').offsetParent !== null && !!document.getElementById('notesRoot').closest('[data-tool=\"tell\"]')"), 'more': js("() => !!document.querySelector('#morelinksRoot [data-today-go=\"notes\"]')"), 'newbtn': js("() => !!document.querySelector('[data-note-new]')")}, page='tell', nav=False, list=True, more=False, newbtn=False)
    def say(t, forced='personal'):
        js("([t, f]) => { LS.setItem('tiffo.tell.ws', f); UI.renderTell(); document.getElementById('tellInput').value = t; document.getElementById('tellForm').requestSubmit(); }", [t, forced]); pg.wait_for_timeout(150)
    # “Note:” keeps it as a note even with an amount in it
    say('Note: Paid supplier ₱2,000\nRemember:\n- ask about bulk discount\n[ ] call Metro Paper\n[x] check invoice')
    js("() => UI.noteForm(Notes.list()[0])"); pg.wait_for_timeout(60)
    fill('ws', 'personal'); fill('pinned', True); fill('tags', 'suppliers, #todo'); fill('folder', 'Shop')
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
    pg.click('[data-note-for]'); pg.wait_for_timeout(120)
    check('“Write a note” goes to the one box', {'p': js("() => Nav.page"), 'v': js("() => document.getElementById('tellInput').value")}, p='tell', v='Note about Café Uno: ')
    js("() => { const b = document.getElementById('tellInput'); b.value += 'Delivery gate code 1234'; document.getElementById('tellForm').requestSubmit(); }"); pg.wait_for_timeout(150)
    ln = js("() => Notes.list().at(-1)")
    check('linked note belongs to the business', {'ws': ln['ws'] == bz, 'link': ln['links'][0]['type'], 'label': ln['links'][0]['label']}, ws=True, link='customer', label='Café Uno')
    js("([b, c]) => UI.bizCustomerForm(Biz.find('bizCustomers', c))", bz, cust); pg.wait_for_timeout(60)
    check('the record shows its note', {'s': 'gate code' in js("() => document.querySelector('#fmFields [data-note-strip]').innerText")}, s=True)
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
    check('search notes', {'n': len(titles()), 't': titles()[0] if titles() else ''}, n=1, t='Delivery gate code 1234')
    check('search everything finds notes', {'g': any(h.startswith('Notes:') for h in js("() => Search.find('bulk discount').map(h => h.group + ':' + h.label)"))}, g=True)
    # Archive and delete with undo
    js("() => { const n = Notes.list().at(-1); Notes.save({ ...n, tags: n.tags.join(','), archived: true }, n); UI.notesF = { q: '', ws: 'all', view: 'all', tag: '', folder: '' }; UI.renderNotes(); }")
    check('archived notes leave the main list', {'n': len(titles())}, n=2)
    js("() => { UI.notesF.view = 'archived'; UI.renderNotes(); }")
    check('and show under Archived', {'n': len(titles())}, n=1)
    js("() => { UI.noteForm(Notes.list()[0]); }"); pg.wait_for_timeout(60)
    js("() => document.getElementById('fmDanger').click()"); pg.wait_for_timeout(100)
    check('deleted', {'n': js("() => Notes.list().length")}, n=1)
    js("() => document.querySelector('#toasts > div:last-child button')?.click()"); pg.wait_for_timeout(100)
    check('undo brings it back', {'n': js("() => Notes.list().length")}, n=2)
    # Staff see only their business's notes; backups keep notes
    # The one box decides: money, question, reminder or note
    n0, t0 = js("() => Notes.list().length"), js("() => Store.state.transactions.length")
    say('Call the plumber about the kitchen leak #home')
    last = js("() => Notes.list().at(-1)")
    check('no amount: kept as a personal note', {'n': js("() => Notes.list().length") - n0, 'ws': last['ws'], 'tag': ','.join(last['tags']), 'tx': js("() => Store.state.transactions.length") - t0, 'box': js("() => document.getElementById('tellInput').value")}, n=1, ws='personal', tag='home', tx=0, box='')
    say('Ana is out sick today, Ben covers the morning', bz)
    check('no amount in a business: a business note', {'ws': js("() => Notes.list().at(-1).ws") == bz, 'sales': js("(b) => Biz.of('bizSales', b).length + Biz.of('bizExpenses', b).length", bz)}, ws=True, sales=0)
    n1 = js("() => Notes.list().length")
    say('Spent ₱250 on groceries with cash')
    check('money is still money, not a note', {'n': js("() => Notes.list().length") - n1, 'rec': js("(t0) => Store.state.transactions.length - t0 >= 1 || !document.getElementById('formModal').classList.contains('hidden')", t0)}, n=0, rec=True)
    js("() => UI.closeForm?.()")
    r0 = js("() => (Store.state.reminders || []).length"); n2 = js("() => Notes.list().length")
    say('Remind me to call J. Dela Cruz tomorrow at 9am')
    check('a reminder stays a reminder', {'r': js("() => (Store.state.reminders || []).length") - r0, 'n': js("() => Notes.list().length") - n2}, r=1, n=0)
    js("() => { const n = Notes.list().at(-1); Tell.keepNote('Undo me please', 'personal'); }")
    js("() => document.querySelector('#toasts > div:last-child button')?.click()"); pg.wait_for_timeout(60)
    check('undoing a note puts the words back in the box', {'gone': not js("() => Notes.list().some(n => n.body === 'Undo me please')"), 'box': js("() => document.getElementById('tellInput').value")}, gone=True, box='Undo me please')
    js("() => { Sec.on = () => true; }"); emp = js("(id) => Biz.saveEmployee(id, { name: 'Ana', role: 'cashier', payType: 'monthly', rate: 1 }).id", bz)
    js("(e) => Biz.enterStaff(e)", emp)
    check('staff: only their business', {'n': js("() => Notes.visible().length"), 'ws': js("(b) => Notes.visible().every(n => n.ws === b)", bz)}, n=2, ws=True)
    js("() => { UI.notesF = null; Nav.go('notes'); }")
    check('staff can open Notes and see only business notes', {'p': js("() => (UI.notesF = null, Nav.page)"), 'personal': js("() => document.getElementById('notesRoot').textContent.includes('Paid supplier')")}, p='tell', personal=False)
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
