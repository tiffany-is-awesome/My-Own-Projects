"""Sheets (brief 11, stage 3): create, type, formulas, errors, formatting, undo/redo, copy/paste, insert/delete
rows (formulas follow), sort, tabs and cross-tab formulas, find/replace, CSV import (preview + warnings) and export,
autosave across a reload, unfinished-edit recovery, staff separation, never money, nothing runs as code, big sheets,
phone editor."""
import sys, pathlib, time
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
    ctx = b.new_context(timezone_id='Asia/Manila', viewport={'width': 1200, 'height': 900})
    pg = ctx.new_page(); pg.add_init_script(stub)
    pg.clock.set_fixed_time('2026-12-03T10:00:00+08:00')
    for pat in ['**/chart.umd.min.js', '**/cdn.tailwindcss.com/**', '**/supabase-js@2**', '**/js.puter.com/**']: pg.route(pat, lambda r: r.fulfill(body='', content_type='text/javascript'))
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(html.as_uri()); pg.wait_for_timeout(700)
    js = lambda code, *a: pg.evaluate(code, (a[0] if len(a) == 1 else list(a)) if a else None)
    def fill(k, v): pg.evaluate("([k, v]) => { const el = document.getElementById('fm_' + k); if (el.type === 'checkbox') el.checked = !!v; else el.value = v; el.dispatchEvent(new Event('change', {bubbles: true})); }", [k, v])
    def submit(): return pg.evaluate("async () => { await UI.submitForm(); return document.getElementById('formModal').classList.contains('hidden') ? '' : (document.getElementById('formModal').innerText || ''); }")
    def cell(k): return js("(k) => { const p = SheetFx.parseKey(k), td = document.querySelector(`#shGrid td[data-c=\"${p.c}\"][data-r=\"${p.r}\"]`); return td ? td.textContent : null; }", k)
    def raw(k): return js("(k) => UI.shTab().cells[k]?.v ?? ''", k)
    def click(k, shift=False):
        c, r = js("(k) => { const p = SheetFx.parseKey(k); UI.shReveal(p.c, p.r); UI.shDrawGrid(); return [p.c, p.r]; }", k)
        pg.click(f'#shGrid td[data-c="{c}"][data-r="{r}"]', modifiers=['Shift'] if shift else [])
    def typ(k, text):
        click(k)
        if not text[0].isascii(): pg.keyboard.press('F2')
        pg.keyboard.type(text); pg.keyboard.press('Enter'); pg.wait_for_timeout(20)
    def clip(kind, text=None):
        return js("([kind, text]) => { const dt = new DataTransfer(); if (text !== null) dt.setData('text/plain', text); document.getElementById('shGrid').focus(); document.dispatchEvent(new ClipboardEvent(kind, { clipboardData: dt, bubbles: true, cancelable: true })); return dt.getData('text/plain'); }", [kind, text])
    js("""async () => { CURRENCY = 'PHP'; setCurrency('PHP'); LS.removeItem('tiffo.biz.staff'); LS.removeItem('tiffo.sheet.draft'); Store.state = Store.blank(); Store.state.initialBalance = 10000; Store.save(); document.querySelectorAll('#authScreen,#onboarding').forEach(e => e && e.classList.add('hidden')); UI.renderAll(); }""")
    bz = js("() => Biz.create({ name: 'Sunny Side Bakery', type: 'food', cash: 1000, taxMode: 'none' }).id")
    tx0 = js("() => Store.state.transactions.length")

    # Where Sheets lives
    js("() => Nav.go('sheets')")
    check('Sheets page', {'page': js("() => Nav.page"), 'shown': js("() => document.getElementById('sheetsRoot').offsetParent !== null"), 'nav': js("() => !!document.querySelector('#topNav [data-nav=\"sheets\"]')"), 'more': js("() => !!document.querySelector('#morelinksRoot [data-today-go=\"sheets\"]')"), 'empty': 'No sheets yet' in js("() => document.getElementById('sheetsRoot').innerText")}, page='sheets', shown=True, nav=True, more=True, empty=True)
    # Create
    pg.click('[data-sh-new]'); pg.wait_for_timeout(60); fill('name', 'Monthly budget'); fill('ws', 'personal'); e = submit()
    if e: fails.append('create: ' + e[:200])
    check('new sheet opens in the editor', {'open': js("() => !!document.getElementById('shGrid')"), 'name': js("() => UI.shSheet().name"), 'tabs': js("() => UI.shSheet().tabs.length")}, open=True, name='Monthly budget', tabs=1)
    # Typing and formulas
    typ('A1', 'Item'); typ('B1', 'Amount'); typ('A2', 'Rice'); typ('B2', '1,200'); typ('A3', 'Load'); typ('B3', '₱300'); typ('A4', 'Total'); typ('B4', '=SUM(B2:B3)')
    check('typed values and a formula', {'a2': cell('A2'), 'b2': cell('B2'), 'b3': cell('B3'), 'b4': cell('B4'), 'raw': raw('B4'), 'fcls': js("() => document.querySelector('#shGrid td[data-c=\"1\"][data-r=\"3\"]').classList.contains('sh-f')")}, a2='Rice', b2='1200', b3='₱300.00', b4='1500', raw='=SUM(B2:B3)', fcls=True)
    typ('B5', '=IF(B4>1000,"High","Normal")'); typ('B6', '=B2/0'); typ('B7', '=FOO(1)'); typ('B8', '=B8+1'); typ('B9', '=AVERAGE(B2:B3)')
    check('formula results and clear errors', {'if': cell('B5'), 'div': cell('B6'), 'name': cell('B7'), 'cycle': cell('B8'), 'avg': cell('B9')}, **{'if': 'High'}, div='#DIV/0!', name='#NAME?', cycle='#CYCLE!', avg='750')
    click('B6'); check('the error is explained', {'msg': 'divided by zero' in js("() => document.getElementById('shErr').textContent"), 'shown': js("() => !document.getElementById('shErr').classList.contains('hidden')")}, msg=True, shown=True)
    # Clicking a cell while typing a formula adds it
    click('C2'); pg.keyboard.type('=B2*'); click('B3'); pg.keyboard.press('Enter')
    check('click to add a cell to a formula', {'raw': raw('C2'), 'v': cell('C2')}, raw='=B2*B3', v='360000')
    for k in ['B6', 'B7', 'B8', 'C2']: click(k); pg.keyboard.press('Delete')
    # Formatting
    click('B2'); click('B4', shift=True)
    js("() => { const s = document.getElementById('shFmt'); s.value = 'currency'; s.dispatchEvent(new Event('change', { bubbles: true })); }")
    pg.keyboard.press('Control+b')
    check('money format and bold on a selection', {'b2': cell('B2'), 'b4': cell('B4'), 'bold': js("() => UI.shTab().cells.B3.fmt.b"), 'n': js("() => UI.shTab().cells.B4.fmt.n")}, b2='₱1,200.00', b4='₱1,500.00', bold=True, n='currency')
    pg.keyboard.press('Control+z')
    check('undo', {'bold': js("() => !!UI.shTab().cells.B3.fmt.b"), 'n': js("() => UI.shTab().cells.B4.fmt.n")}, bold=False, n='currency')
    pg.keyboard.press('Control+y')
    check('redo', {'bold': js("() => !!UI.shTab().cells.B3.fmt.b")}, bold=True)
    js("() => { const s = document.getElementById('shFmt'); s.value = 'percent'; s.dispatchEvent(new Event('change', { bubbles: true })); }")
    check('percent format', {'b2': cell('B2')}, b2='120,000%')
    pg.keyboard.press('Control+z')
    # Copy and paste: formulas move like in other spreadsheets
    click('B4'); copied = clip('copy'); click('C4'); clip('paste', copied)
    check('copy a formula across', {'raw': raw('C4'), 'v': cell('C4'), 'clip': copied}, raw='=SUM(C2:C3)', v='₱0.00', clip='₱1,500.00')
    click('C4'); pg.keyboard.press('Delete'); js("() => { UI.shFormat(() => ({})); }")
    click('E1'); clip('paste', 'Flour\t250\nSugar\t1,100.50')
    check('paste from another spreadsheet', {'e2': cell('E2'), 'f2': cell('F2'), 'sel': js("() => UI.shSelRange().r2")}, e2='Sugar', f2='1100.5', sel=1)
    click('E1'); click('F2', shift=True); pg.keyboard.press('Delete')
    # Insert and delete rows: formulas follow
    click('A3'); js("() => { const s = document.getElementById('shIns'); s.value = 'rowA'; s.dispatchEvent(new Event('change', { bubbles: true })); }")
    check('insert a row', {'raw': raw('B5'), 'a4': cell('A4'), 'a3': cell('A3')}, raw='=SUM(B2:B4)', a4='Load', a3='')
    typ('A3', 'Fare'); typ('B3', '50')
    check('new row is counted', {'v': cell('B5')}, v='₱1,550.00')
    click('A3'); js("() => { const s = document.getElementById('shDel'); s.value = 'rows'; s.dispatchEvent(new Event('change', { bubbles: true })); }")
    check('delete the row', {'raw': raw('B4'), 'v': cell('B4')}, raw='=SUM(B2:B3)', v='₱1,500.00')
    # Sort
    click('B2'); click('A3', shift=True)
    js("() => { const s = document.getElementById('shSortSel'); s.value = 'asc'; s.dispatchEvent(new Event('change', { bubbles: true })); }")
    check('sort by amount', {'a2': cell('A2'), 'a3': cell('A3'), 'total': cell('B4')}, a2='Load', a3='Rice', total='₱1,500.00')
    # Tabs and formulas across tabs
    js("() => UI.shAddTab()")
    typ('A1', '=Sheet1!B4*2')
    check('a second tab reads the first', {'tabs': js("() => UI.shSheet().tabs.length"), 'v': cell('A1')}, tabs=2, v='3000')
    js("() => { UI.shSheet().active = 0; UI._shBookFor = null; UI.shDrawTabs(); UI.shDrawGrid(); UI.shTabMenu(); }"); pg.wait_for_timeout(50); fill('name', 'Budget'); e = submit()
    if e: fails.append('rename tab: ' + e[:200])
    check('renaming a tab updates formulas', {'f': js("() => UI.shSheet().tabs[1].cells.A1.v"), 'v': js("() => { const s = UI.shSheet(); return SheetFx.book(s.tabs).value(s.tabs[1], 0, 0); }")}, f='=Budget!B4*2', v=3000)
    # Find and replace
    js("() => UI.shFind(true)"); pg.wait_for_timeout(40); fill('q', 'Rice'); fill('with', 'Bigas'); e = submit()
    check('replace', {'a3': cell('A3'), 'e': e}, a3='Bigas', e='')
    # CSV export (values, safe for Excel)
    typ('A6', '=1+1'); typ('A7', "'=HYPERLINK(1)")
    csv = js("() => Sheets.toCSV(UI.shSheet(), UI.shTab(), UI.shBook())")
    check('CSV export', {'total': '1500' in csv, 'calc': '\r\n2' in csv or ',2' in csv or '\n2' in csv, 'safe': "'=HYPERLINK(1)" in csv, 'hdr': csv.startswith('﻿Item,Amount')}, total=True, calc=True, safe=True, hdr=True)
    # Autosave: survives a reload
    check('save status', {'s': js("() => document.getElementById('shStatus').textContent")}, s='Saved on this device')
    sid = js("() => UI.sh.id")
    pg.reload(); pg.wait_for_timeout(700)
    js("() => document.querySelectorAll('#authScreen,#onboarding').forEach(e => e && e.classList.add('hidden'))")
    check('saved across a reload', {'n': js("() => Sheets.list().length"), 'f': js("(id) => Sheets.get(id).tabs[0].cells.B4.v", sid), 'tab': js("(id) => Sheets.get(id).tabs[0].name", sid)}, n=1, f='=SUM(B2:B3)', tab='Budget')
    # An unfinished edit is offered back after the page closes
    js("(id) => UI.shOpen(id)", sid); pg.wait_for_timeout(80)
    click('D2'); pg.keyboard.type('Half typed note')
    pg.reload(); pg.wait_for_timeout(700)
    js("() => document.querySelectorAll('#authScreen,#onboarding').forEach(e => e && e.classList.add('hidden'))")
    js("(id) => UI.shOpen(id)", sid); pg.wait_for_timeout(120)
    js("() => [...document.querySelectorAll('#toasts button')].find(b => b.textContent === 'Restore it')?.click()"); pg.wait_for_timeout(60)
    check('unfinished edit restored', {'v': raw('D2')}, v='Half typed note')
    # CSV import with a preview and honest warnings
    js("() => { UI.sh = null; UI.renderSheets(); }")
    pg.set_input_files('#shFile', files=[{'name': 'sales.csv', 'mimeType': 'text/csv', 'buffer': 'Date,Customer,Total\n2026-11-02,"Café Uno, Makati",1500\n2026-11-03,J. Dela Cruz,=2*3\n2026-11-04,Metro Paper\n'.encode()}])
    pg.wait_for_timeout(150)
    note = js("() => document.getElementById('formModal').innerText")
    check('import preview warns', {'rows': '4 rows × 3 columns' in note, 'f': 'kept as text' in note, 'ragged': 'fewer columns' in note, 'orig': 'original file isn’t changed' in note}, rows=True, f=True, ragged=True, orig=True)
    fill('ws', 'general'); e = submit()
    if e: fails.append('import: ' + e[:200])
    check('imported', {'name': js("() => UI.shSheet().name"), 'ws': js("() => UI.shSheet().ws"), 'b2': cell('B2'), 'c3': cell('C3'), 'date': cell('A2'), 'frz': js("() => UI.shTab().freezeR"), 'bold': js("() => UI.shTab().cells.A1.fmt.b")}, name='sales', ws='general', b2='Café Uno, Makati', c3='=2*3', date='Nov 2, 2026', frz=1, bold=True)
    pg.set_input_files('#shFile', files=[{'name': 'book.xlsx', 'mimeType': 'application/octet-stream', 'buffer': b'PK..'}]); pg.wait_for_timeout(200)
    check('a broken Excel file: honest message', {'t': 'isn’t a valid .xlsx file' in js("() => document.getElementById('toasts').innerText")}, t=True)
    # A sheet never touches money records
    check('sheets never record money', {'tx': js("() => Store.state.transactions.length") - tx0, 'biz': js("(b) => Biz.of('bizSales', b).length + Biz.of('bizExpenses', b).length", bz)}, tx=0, biz=0)
    # Nothing runs as code
    X = '<img src=x onerror="window.__x=1">'
    js("(X) => { const s = Sheets.create({ name: X, ws: 'personal' }); s.tabs[0].name = 'T'; s.tabs[0].cells.A1 = { v: X }; s.tabs[0].cells.A2 = { v: '=\"' + X.replace(/\"/g, '\"\"') + '\"' }; Sheets.save(s); UI.sh = null; UI.renderSheets(); UI.shOpen(s.id); }", X); pg.wait_for_timeout(100)
    check('nothing runs as code', {'x': js("() => !!window.__x"), 'shown': cell('A1')}, x=False, shown=X)
    # Staff only see their business's sheets
    js("(b) => { Sheets.create({ name: 'Bakery stock plan', ws: b }); UI.sh = null; }", bz)
    js("() => { Sec.on = () => true; }"); emp = js("(id) => Biz.saveEmployee(id, { name: 'Ana', role: 'cashier', payType: 'monthly', rate: 1 }).id", bz)
    js("(e) => Biz.enterStaff(e)", emp)
    js("() => Nav.go('sheets')")
    check('staff: only their business', {'n': js("() => Sheets.visible().length"), 'name': js("() => Sheets.visible()[0]?.name"), 'page': js("() => Nav.page"), 'other': js("() => Sheets.get(Sheets.list()[0].id) === null")}, n=1, name='Bakery stock plan', page='sheets', other=True)
    js("() => Biz.exitStaff()")
    # Delete with confirmation, then undo
    n0 = js("() => Sheets.list().length")
    js("() => { UI.sh = null; UI.shF = null; UI.renderSheets(); const s = document.querySelector('[data-sh-act]'); s.value = 'delete'; s.dispatchEvent(new Event('change', { bubbles: true })); }"); pg.wait_for_timeout(80)
    js("() => document.getElementById('confirmYes').click()"); pg.wait_for_timeout(80)
    check('delete asks first', {'n': js("() => Sheets.list().length") - n0}, n=-1)
    js("() => document.querySelector('#toasts > div:last-child button')?.click()"); pg.wait_for_timeout(60)
    check('undo delete', {'n': js("() => Sheets.list().length") - n0}, n=0)
    check('backups and search include sheets', {'b': js("() => Backup.ARRAYS.includes('sheets')"), 's': js("() => Search.find('stock plan').some(r => r.title === 'Bakery stock plan' || r.label === 'Bakery stock plan' || JSON.stringify(r).includes('Bakery stock plan'))")}, b=True, s=True)
    # A big sheet stays quick
    t = js("""() => { const s = Sheets.create({ name: 'Big', ws: 'personal' }), tab = s.tabs[0]; for (let r = 0; r < 5000; r++) { tab.cells['A' + (r + 1)] = { v: String(r + 1) }; tab.cells['B' + (r + 1)] = { v: '=A' + (r + 1) + '*2' }; } tab.cells.C1 = { v: '=SUM(B1:B5000)' }; tab.rows = 5000; Sheets.save(s);
        const t0 = performance.now(); UI.shOpen(s.id); const ms = performance.now() - t0; const g = document.getElementById('shGrid'); g.scrollTop = 4900 * 28; UI.shDrawGrid(); return { ms, v: UI.shBook().value(tab, 2, 0), rows: g.querySelectorAll('tbody tr').length, last: !!g.querySelector('td[data-r="4910"]') && !g.querySelector('td[data-r="100"]') }; }""")
    check('5,000 rows: opens fast, draws only what’s on screen', {'fast': t['ms'] < 1500, 'v': t['v'], 'few': t['rows'] < 120, 'last': t['last']}, fast=True, v=25005000, few=True, last=True)
    # Phone: the bar at the bottom is the editor
    js("() => { UI.sh = null; }")
    pg.set_viewport_size({'width': 390, 'height': 844}); pg.wait_for_timeout(50)
    js("(id) => UI.shOpen(id)", sid); pg.wait_for_timeout(80)
    pos = js("() => getComputedStyle(document.getElementById('shBar')).position")
    js("() => { UI.sh.sel = { c: 3, r: 5, c2: 3, r2: 5 }; UI.shSyncBar(); const i = document.getElementById('shInput'); i.value = '=2+3'; i.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('[data-sh-cmd=\"commit\"]').click(); }")
    check('phone editor', {'pos': pos, 'v': raw('D6'), 'wide': js("() => document.documentElement.scrollWidth <= 392")}, pos='fixed', v='=2+3', wide=True)
    if errs: fails.append('page errors: ' + '; '.join(errs[:3]))
    b.close()
print('\n'.join('FAIL ' + f for f in fails))
print(f"{passes}/{passes + len(fails)} sheets checks passed")
sys.exit(1 if fails else 0)
