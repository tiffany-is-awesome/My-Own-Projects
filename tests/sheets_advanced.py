"""Sheets stage 5: templates (with live Tiffo figures and linked tables), filters, charts, Excel (.xlsx) export and
import (including a deflate-compressed file like Excel makes, with honest warnings), version history."""
import sys, pathlib
from playwright.sync_api import sync_playwright
here = pathlib.Path(__file__).resolve().parent
html = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith('--') else here.parent / 'tiffo.html').resolve()
stub = "window.Chart=class{constructor(c,o){this.o=o;(window.__charts||=[]).push(this)}update(){}destroy(){this.dead=1}};Chart.defaults={font:{},color:''};"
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
    def submit(): return pg.evaluate("async () => { await UI.submitForm(); return document.getElementById('formModal').classList.contains('hidden') ? '' : (document.getElementById('fmError')?.innerText || 'still open'); }")
    def val(k): return js("(k) => { const p = SheetFx.parseKey(k), t = UI.shTab(); return SheetFx.display(UI.shBook().value(t, p.c, p.r), UI.shCellAt(t, k)?.fmt || {}, (n, d) => UI.shMoney(n, d)); }", k)
    def setc(k, v): js("([k, v]) => { const p = SheetFx.parseKey(k); UI.sh.sel = { c: p.c, r: p.r, c2: p.c, r2: p.r }; UI.shCommitEdit(v, null); }", [k, v])
    def selr(a, z): js("([a, z]) => { const p = SheetFx.parseKey(a), q = SheetFx.parseKey(z); UI.sh.sel = { c: p.c, r: p.r, c2: q.c, r2: q.r }; UI.shDrawGrid(); }", [a, z])
    def newsheet(tpl, ws, name=''):
        js("() => { UI.sh = null; Nav.go('sheets'); UI.renderSheets(); document.querySelector('[data-sh-tpl]').click(); }"); pg.wait_for_timeout(40)
        fill('ws', ws); fill('tpl', tpl); fill('name', name); return submit()
    js("""async () => { CURRENCY = 'PHP'; setCurrency('PHP'); LS.removeItem('tiffo.biz.staff'); Store.state = Store.blank(); Store.state.initialBalance = 10000; Store.save(); document.querySelectorAll('#authScreen,#onboarding').forEach(e => e && e.classList.add('hidden'));
      Store.addTransaction({ kind: 'expense', amount: 2500, category: 'Food', description: 'Groceries', date: '2026-12-01' });
      Store.addTransaction({ kind: 'expense', amount: 600, category: 'Transport', description: 'Fare', date: '2026-12-02' });
      Store.addTransaction({ kind: 'income', amount: 30000, category: 'Salary', description: 'Pay', date: '2026-11-30' }); UI.renderAll(); }""")
    bz = js("() => Biz.create({ name: 'Sunny Side Bakery', type: 'food', cash: 1000, taxMode: 'none' }).id")
    js("""(b) => { const it = Biz.saveItem(b, { name: 'Pandesal', price: 10, cost: 4, trackStock: false }); Biz.recordSale(b, { kind: 'invoice', lines: [{ itemId: it.id, name: 'Pandesal', qty: 50, price: 10 }], paid: 200, accountId: Biz.accounts(b)[0].id, method: 'cash', date: '2026-12-02', dueDate: '2026-12-10' }); Biz.addExpense(b, { amount: 120, category: 'Ingredients', vendor: 'Metro Paper', accountId: Biz.accounts(b)[0].id, date: '2026-12-02' }); }""", bz)
    tx0 = js("() => Store.state.transactions.length")
    # Templates
    check('templates offered', {'n': js("() => SheetTemplates.LIST.length >= 15"), 'opt': js("() => { document.querySelector('[data-sh-tpl]')?.click(); return true; }")}, n=True, opt=True)
    js("() => UI.closeForm()")
    e = newsheet('budget', 'personal')
    check('monthly budget template fills its own categories', {'e': e, 'name': js("() => UI.shSheet().name"), 'a2': val('A2'), 'spent': val('B2'), 'a3': val('A3'), 'trans': val('B3')}, e='', name='Monthly budget', a2='Food', spent='₱2,500.00', a3='Transport', trans='₱600.00')
    check('budget template is a live table (nothing to type)', {'links': js("() => UI.shTab().links.length"), 'head': val('A1'), 'frozen': js("() => UI.shTab().freezeR")}, links=1, head='Category', frozen=1)
    e = newsheet('sales', 'personal')
    check('business template refuses a personal sheet', {'e': 'choose the business' in e}, e=True)
    js("() => UI.closeForm()")
    e = newsheet('sales', bz)
    check('sales tracker: linked sales + live figures', {'e': e, 'cust': val('C2'), 'month': val('J3'), 'owed': val('J4')}, e='', cust='Walk-in', month='₱500.00', owed='₱300.00')
    e = newsheet('inventory', bz)
    setc('G2', '100')
    check('inventory planner works beside linked products', {'e': e, 'p': val('A2'), 'order': val('H2'), 'blank': val('H3')}, e='', p='Pandesal', order='200', blank='')
    e = newsheet('debt', 'personal')
    check('debt planner', {'months': val('E2'), 'int': val('F2')}, months='13', int='₱4,133.25')
    e = newsheet('cost', 'general')
    check('product cost calculator', {'cost': val('D6'), 'margin': val('D9')}, cost='₱41.00', margin='18%')
    e = newsheet('profit', bz)
    check('profit calculator', {'p': val('B4')}, p='₱380.00')
    check('templates never record money', {'tx': js("() => Store.state.transactions.length") - tx0}, tx=0)
    # Filters
    e = newsheet('table', 'general', 'Stock list')
    rows = [['Item', 'Kind', 'Qty'], ['Flour', 'Dry', '10'], ['Eggs', 'Fresh', '30'], ['Sugar', 'Dry', '5'], ['Milk', 'Fresh', '12']]
    for r, row in enumerate(rows):
        for c, v in enumerate(row): setc(chr(65 + c) + str(r + 1), v)
    setc('E1', '=SUM(C2:C5)'); setc('D1', '')
    selr('A1', 'A1'); js("() => UI.shCmd('filter')")
    check('filter adds ▾ to headings', {'f': js("() => JSON.stringify([UI.shTab().filter.c1, UI.shTab().filter.c2, UI.shTab().filter.r])"), 'btns': js("() => document.querySelectorAll('#shGrid [data-sh-filt]').length")}, f='[0,2,0]', btns=3)
    js("() => UI.shFilterForm(1)"); pg.wait_for_timeout(40)
    labels = js("() => [...document.querySelectorAll('#fmFields label')].map(l => l.textContent).join('|')")
    fill('v1', False); e = submit()   # values sorted: Dry, Fresh → untick Fresh
    check('filter by value hides rows', {'e': e, 'hid': js("() => [...UI.shHidden(UI.shTab())].join(',')"), 'dom': js("() => !!document.querySelector('#shGrid td[data-r=\"2\"]')"), 'sum': val('E1'), 'lab': 'Fresh' in labels}, e='', hid='2,4', dom=False, sum='57', lab=True)
    js("() => UI.shFilterForm(2)"); pg.wait_for_timeout(40); fill('op', '>'); fill('n', '6'); e = submit()
    check('number rule as well', {'hid': js("() => [...UI.shHidden(UI.shTab())].sort().join(',')")}, hid='2,3,4')
    js("() => UI.shCmd('filter')")
    check('remove the filter', {'hid': js("() => UI.shHidden(UI.shTab()) === null"), 'f': js("() => !UI.shTab().filter")}, hid=True, f=True)
    # Charts
    selr('A1', 'C5'); js("() => UI.shCmd('chart')"); pg.wait_for_timeout(40); fill('type', 'bar'); fill('title', 'Stock'); e = submit()
    d = js("() => UI.shChartData(UI.shTab(), UI.shTab().charts[0])")
    check('bar chart from a selection', {'e': e, 'n': js("() => UI.shTab().charts.length"), 'canvas': js("() => !!document.querySelector('#shCharts canvas')"), 'labels': ','.join(d['labels']), 'sets': ','.join(s['label'] for s in d['sets']), 'qty': ','.join(str(x) if x is not None else 'null' for x in d['sets'][1]['data'])}, e='', n=1, canvas=True, labels='Flour,Eggs,Sugar,Milk', sets='Kind,Qty', qty='10,30,5,12')
    setc('C2', '15')
    check('chart follows the numbers', {'v': js("() => window.__charts.filter(c => !c.dead).at(-1).o.data.datasets[1].data[0]")}, v=15)
    selr('A3', 'A3'); js("() => { const s = document.getElementById('shIns'); s.value = 'rowA'; s.dispatchEvent(new Event('change', { bubbles: true })); }")
    check('inserting a row inside the data grows the chart', {'r': js("() => JSON.stringify(UI.shTab().charts[0].range)")}, r='{"c1":0,"c2":2,"r1":0,"r2":5}')
    js("() => UI.shUndo()")
    # Excel: write, then read back
    js("() => { const t = UI.shTab(); t.cells.F1 = { v: '2026-12-03', fmt: { n: 'date', b: true } }; t.cells.F2 = { v: '=TIFFO(\"spent\")' }; t.cells.F3 = { v: '<b>&amp;</b>' }; t.freezeR = 1; Sheets.save(UI.shSheet()); UI.shDirty(); }")
    rt = js("""async () => { const blob = SheetXlsx.write(UI.shSheet(), UI.shBook(), (t) => UI.shOverlay(t)); const f = new File([blob], 'x.xlsx'); const r = await SheetXlsx.read(f); const c = r.tabs[0].cells; return { n: r.tabs.length, name: r.tabs[0].name, a2: c.A2.v, e1: c.E1.v, f1: c.F1.v, f1fmt: JSON.stringify(c.F1.fmt), f2: c.F2.v, f3: c.F3.v, warn: r.warn.length, size: blob.size }; }""")
    check('Excel round trip', {'n': rt['n'], 'a2': rt['a2'], 'formula': rt['e1'], 'date': rt['f1'], 'fmt': rt['f1fmt'], 'tiffo': rt['f2'], 'esc': rt['f3'], 'warn': rt['warn']}, n=1, a2='Flour', formula='=SUM(C2:C5)', date=str(46359), fmt='{"n":"date","b":true}', tiffo='3100', esc='<b>&amp;</b>', warn=0)
    # A compressed file like Excel makes: shared strings, a date style, a formula Tiffo doesn't have, merged cells
    made = js("""async () => {
      const enc = new TextEncoder(), files = {
        '[Content_Types].xml': '<Types/>',
        'xl/workbook.xml': '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sales Nov" sheetId="1" r:id="rId1"/></sheets></workbook>',
        'xl/_rels/workbook.xml.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>',
        'xl/sharedStrings.xml': '<sst><si><t>Customer</t></si><si><t>Café Uno</t></si><si><r><t>J. Dela</t></r><r><t> Cruz</t></r></si><si><t>=evil()</t></si></sst>',
        'xl/styles.xml': '<styleSheet><fonts><font/><font><b/></font></fonts><fills><fill/><fill/><fill/></fills><cellXfs><xf numFmtId="0" fontId="0"/><xf numFmtId="14" fontId="0"/><xf numFmtId="0" fontId="1"/></cellXfs></styleSheet>',
        'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="s" s="2"><v>0</v></c><c r="B1" t="inlineStr"><is><t>Total</t></is></c><c r="C1" t="inlineStr"><is><t>Date</t></is></c></row><row r="2"><c r="A2" t="s"><v>1</v></c><c r="B2"><v>1500</v></c><c r="C2" s="1"><v>46327</v></c><c r="D2"><f>TEXT(B2,"0")</f><v>1500</v></c><c r="E2"><f>B2*2</f><v>3000</v></c></row><row r="3"><c r="A3" t="s"><v>2</v></c><c r="B3"><v>250.5</v></c><c r="F3" t="s"><v>3</v></c><c r="G3" t="b"><v>1</v></c></row></sheetData><mergeCells count="1"><mergeCell ref="A5:B5"/></mergeCells></worksheet>' };
      const crcT = SheetXlsx.CRC; const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
      const parts = [], cen = []; let off = 0;
      for (const [name, text] of Object.entries(files)) { const nb = enc.encode(name), data = enc.encode(text), comp = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
        const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(8, 8, true); h.setUint32(14, crc(data), true); h.setUint32(18, comp.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nb.length, true); parts.push(new Uint8Array(h.buffer), nb, comp);
        const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(10, 8, true); c.setUint32(16, crc(data), true); c.setUint32(20, comp.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nb.length, true); c.setUint32(42, off, true); cen.push(new Uint8Array(c.buffer), nb); off += 30 + nb.length + comp.length; }
      const cl = cen.reduce((a, x) => a + x.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, 5 + 1, true); e.setUint16(10, Object.keys(files).length, true); e.setUint32(12, cl, true); e.setUint32(16, off, true);
      window.__xl = new File([...parts, ...cen, new Uint8Array(e.buffer)], 'November sales.xlsx'); return window.__xl.size; }""")
    js("() => { UI.sh = null; UI.renderSheets(); UI.shImportXlsx(window.__xl, false); }"); pg.wait_for_timeout(200)
    note = js("() => document.getElementById('formModal').innerText")
    check('Excel import preview is honest', {'sheets': '1 sheet (Sales Nov)' in note, 'f': 'last calculated values were kept' in note, 'merge': 'Merged cells' in note, 'orig': 'original file isn’t changed' in note}, sheets=True, f=True, merge=True, orig=True)
    fill('ws', 'general'); e = submit()
    check('Excel import', {'e': e, 'name': js("() => UI.shSheet().name"), 'tab': js("() => UI.shTab().name"), 'a2': val('A2'), 'a3': val('A3'), 'bold': js("() => UI.shTab().cells.A1.fmt?.b"), 'date': val('C2'), 'kept': val('D2'), 'f': js("() => UI.shTab().cells.E2.v"), 'calc': val('E2'), 'text': val('F3'), 'bool': val('G3')}, e='', name='November sales', tab='Sales Nov', a2='Café Uno', a3='J. Dela Cruz', bold=True, date='Nov 1, 2026', kept='1500', f='=B2*2', calc='3000', text='=evil()', bool='TRUE')
    js("() => { UI.sh = null; UI.renderSheets(); UI.shImportFile(new File(['x'], 'old.xls'), false); }")
    check('old .xls: honest message', {'t': 'Old Excel files (.xls)' in js("() => document.getElementById('toasts').innerText")}, t=True)
    # Version history
    sid = js("() => Sheets.list().find(s => s.name === 'Stock list').id")
    js("(id) => UI.shOpen(id)", sid); pg.wait_for_timeout(50)
    v0 = js("(id) => UI.shVersions(id).length", sid)
    setc('A2', 'Bread')
    check('no new version within 10 minutes', {'n': js("(id) => UI.shVersions(id).length", sid) - v0}, n=0)
    pg.clock.set_fixed_time('2026-12-03T10:20:00+08:00')
    setc('A2', 'Rice')
    check('a version every 10 minutes of editing', {'n': js("(id) => UI.shVersions(id).length", sid) - v0}, n=1)
    pg.clock.set_fixed_time('2026-12-03T10:40:00+08:00')
    setc('A2', 'Oats'); setc('A2', 'Corn')
    vs = js("(id) => UI.shVersions(id).map(v => JSON.parse(v.tabs)[0].cells.A2?.v)", sid)
    js("() => UI.shCmd('noop')"); js("() => { const s = document.getElementById('shFileMenu'); s.value = 'history'; s.dispatchEvent(new Event('change', { bubbles: true })); }"); pg.wait_for_timeout(40)
    opts = js("() => document.getElementById('fm_v').options.length")
    js("(id) => { const sel = document.getElementById('fm_v'); sel.value = UI.shVersions(id).find(v => JSON.parse(v.tabs)[0].cells.A2?.v === 'Rice').id; }", sid); e = submit()
    check('go back to an earlier version', {'e': e, 'a2': val('A2'), 'opts': opts >= 2, 'saved': 'Oats' in ','.join(x or '' for x in vs) or 'Rice' in ','.join(x or '' for x in vs)}, e='', a2='Rice', opts=True, saved=True)
    js("() => UI.shUndo()")
    check('undo going back', {'a2': val('A2')}, a2='Corn')
    check('backups include sheets and versions', {'b': js("() => Backup.ARRAYS.includes('sheetVersions') && Backup.ARRAYS.includes('sheets')")}, b=True)
    if errs: fails.append('page errors: ' + '; '.join(errs[:3]))
    b.close()
print('\n'.join('FAIL ' + f for f in fails))
print(f"{passes}/{passes + len(fails)} advanced sheets checks passed")
sys.exit(1 if fails else 0)
