"""Sheets stage 6, final checks: two devices editing one sheet (cell-by-cell merge, conflicts kept in history), storage
failure is reported honestly, malformed CSV/Excel files, a large sheet, saving with no network, and the phone layout."""
import sys, pathlib, json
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
    def submit(): return pg.evaluate("async () => { await UI.submitForm(); return document.getElementById('formModal').classList.contains('hidden') ? '' : (document.getElementById('fmError')?.innerText || 'still open'); }")
    toasts = lambda: js("() => document.getElementById('toasts').innerText")
    js("""async () => { CURRENCY = 'PHP'; setCurrency('PHP'); LS.removeItem('tiffo.biz.staff'); Store.state = Store.blank(); Store.save(); document.querySelectorAll('#authScreen,#onboarding').forEach(e => e && e.classList.add('hidden')); UI.renderAll(); }""")

    # ---------- Two devices, one sheet ----------
    m = js("""() => {
      const S = (o) => JSON.parse(JSON.stringify(o)), sheet = { id: 'sh1', name: 'Budget', ws: 'personal', tabs: [{ id: 't1', name: 'Sheet1', cells: { A1: { v: 'Item' }, B1: { v: 'Amount' }, A2: { v: 'Rice' }, B2: { v: '1200' }, A3: { v: 'Load' }, B3: { v: '300' } }, colW: {}, rowH: {}, rows: 100, cols: 26, freezeR: 0, freezeC: 0 }], active: 0, createdAt: 1, updatedAt: 1000 };
      const base = { ...Store.blank(), sheets: [sheet], sheetVersions: [], savedAt: 1000 }, fp = SyncMerge.fingerprint(base);
      const run = (fa, fb, ta = 2000, tb = 3000) => { const A = S(base), B = S(base); fa(A.sheets[0]); fb(B.sheets[0]); A.sheets[0].updatedAt = ta; B.sheets[0].updatedAt = tb; A.savedAt = ta; B.savedAt = tb; return SyncMerge.merge(A, B, fp); };
      const r1 = run((s) => { s.tabs[0].cells.B2 = { v: '1500' }; }, (s) => { s.tabs[0].cells.C3 = { v: '=B3*2' }; });
      const r2 = run((s) => { s.tabs[0].cells.B2 = { v: '1500' }; }, (s) => { s.tabs[0].cells.B2 = { v: '999' }; });
      const r3 = run((s) => { delete s.tabs[0].cells.A3; delete s.tabs[0].cells.B3; }, (s) => { s.tabs[0].cells.A2 = { v: 'Bigas' }; });
      const r4 = run((s) => { s.tabs.push({ id: 't2', name: 'Sheet2', cells: { A1: { v: 'new tab' } }, colW: {}, rowH: {}, rows: 100, cols: 26, freezeR: 0, freezeC: 0 }); }, (s) => { s.tabs[0].name = 'Main'; s.tabs[0].cells.D1 = { v: 'Note' }; });
      const r5 = run((s) => { s.tabs[0].cells.B2 = { v: '1500', fmt: { b: true } }; }, (s) => { s.tabs[0].colW = { 0: 200 }; });
      const r6 = SyncMerge.merge(S(base), S(base), null);   // first sync, nothing changed
      const c = (r) => r.sheets[0].tabs[0].cells;
      return { both: [c(r1).B2.v, c(r1).C3.v].join(','), clashWin: c(r2).B2.v, clashKept: r2.sheetVersions.length, clashOld: JSON.parse(r2.sheetVersions[0]?.tabs || '[]')[0]?.cells.B2.v, clashLabel: r2.sheetVersions[0]?.label || '',
        del: [!!c(r3).A3, !!c(r3).B3, c(r3).A2.v].join(','), noClash: r1.sheetVersions.length,
        tabs: r4.sheets[0].tabs.map((t) => t.name).join(','), tabCell: c(r4).D1?.v, newTab: r4.sheets[0].tabs[1]?.cells.A1.v,
        fmtAndWidth: [JSON.stringify(c(r5).B2), r5.sheets[0].tabs[0].colW[0]].join(' '), first: r6.sheets.length };
    }""")
    check('different cells on two devices: both kept', {'v': m['both'], 'versions': m['noClash']}, v='1500,=B3*2', versions=0)
    check('same cell on both: newer wins, other copy kept', {'v': m['clashWin'], 'kept': m['clashKept'], 'old': m['clashOld'], 'lbl': 'edited on both' in m['clashLabel']}, v='999', kept=1, old='1500', lbl=True)
    check('deleted on one device, edited elsewhere on the other', {'v': m['del']}, v='false,false,Bigas')
    check('a new tab and a renamed tab both survive', {'tabs': m['tabs'], 'cell': m['tabCell'], 'new': m['newTab']}, tabs='Main,Sheet2', cell='Note', new='new tab')
    check('formatting on one device, column width on the other', {'v': m['fmtAndWidth']}, v='{"v":"1500","fmt":{"b":true}} 200')
    check('first sync keeps everything', {'n': m['first']}, n=1)
    # The kept copy shows up in Version history in the app
    js("""() => { const r = SyncMerge.merge(JSON.parse(JSON.stringify(Store.state)), JSON.parse(JSON.stringify(Store.state)), null); Store.state = r;
      const s = Sheets.create({ name: 'Shared', ws: 'personal' }); s.tabs[0].cells.A1 = { v: 'x' }; (Store.state.sheetVersions ||= []).push({ id: 'cv1', sheetId: s.id, at: Date.now(), tabs: JSON.stringify(s.tabs), label: 'Other device’s copy (1 cell edited on both)' }); Store.save(); Nav.go('sheets'); UI.shOpen(s.id); UI.shHistory(); }""")
    pg.wait_for_timeout(40)
    check('conflict copy is in Version history', {'t': 'Other device’s copy' in js("() => document.getElementById('fm_v').innerText")}, t=True)
    js("() => UI.closeForm()")

    # ---------- Saving is reported honestly ----------
    js("() => { window.__setItem = LS.setItem; LS.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; UI.sh.sel = { c: 1, r: 1, c2: 1, r2: 1 }; UI.shCommitEdit('42', null); }")
    check('storage full: says “Not saved”', {'s': 'Not saved' in js("() => document.getElementById('shStatus').textContent")}, s=True)
    js("() => { LS.setItem = window.__setItem; UI.sh.sel = { c: 1, r: 2, c2: 1, r2: 2 }; UI.shCommitEdit('43', null); }")
    check('storage back: says saved', {'s': js("() => document.getElementById('shStatus').textContent")}, s='Saved on this device')
    ctx.set_offline(True)
    js("() => { UI.sh.sel = { c: 1, r: 3, c2: 1, r2: 3 }; UI.shCommitEdit('44', null); }")
    check('no network: still saved on this device', {'s': js("() => document.getElementById('shStatus').textContent"), 'v': js("() => JSON.parse(LS.getItem(Store.key())).sheets.find(s => s.name === 'Shared').tabs[0].cells.B4.v")}, s='Saved on this device', v='44')
    ctx.set_offline(False)

    # ---------- Malformed files ----------
    def imp(name, data, mime='text/csv'):
        js("() => { UI.closeForm?.(); document.getElementById('toasts').innerHTML = ''; }")
        pg.set_input_files('#shFile', files=[{'name': name, 'mimeType': mime, 'buffer': data}])
        try: pg.wait_for_function("() => document.getElementById('toasts').innerText.trim() || !document.getElementById('formModal').classList.contains('hidden')", timeout=3000)
        except Exception: pass
        pg.wait_for_timeout(50)
        return {'toast': toasts(), 'form': js("() => !document.getElementById('formModal').classList.contains('hidden') ? document.getElementById('formModal').innerText : ''")}
    js("() => { UI.sh = null; UI.renderSheets(); }")
    r = imp('empty.csv', b'')
    check('empty CSV', {'t': 'empty' in r['toast']}, t=True)
    r = imp('quotes.csv', b'a,"b\nc,d')
    check('unclosed quote is warned about', {'w': 'isn’t closed' in r['form']}, w=True)
    js("() => UI.closeForm()")
    r = imp('binary.csv', bytes(range(256)) * 4)
    check('binary junk as CSV: previewed, not crashed', {'ok': r['form'] != '' or r['toast'] != ''}, ok=True)
    js("() => UI.closeForm()")
    big = ('a,b\n' + '1,2\n' * 5200).encode()
    r = imp('big.csv', big)
    check('too many rows: says how many are imported', {'w': 'only the first 5,000' in r['form']}, w=True)
    js("() => UI.closeForm()")
    r = imp('broken.xlsx', b'PK\x03\x04 not really a zip', 'application/octet-stream')
    check('broken Excel file', {'t': 'isn’t a valid .xlsx' in r['toast'] or 'damaged' in r['toast']}, t=True)
    nowb = js("""async () => { const z = SheetXlsx.zip([['hello.txt', 'hi']]); try { await SheetXlsx.read(new File([z], 'x.xlsx')); return 'read'; } catch (e) { return e.message; } }""")
    check('a zip that isn’t a workbook', {'t': 'isn’t an Excel workbook' in nowb}, t=True)
    huge = js("""async () => { try { await SheetXlsx.read({ size: 20e6, name: 'x.xlsx', arrayBuffer: async () => new ArrayBuffer(0) }); return 'read'; } catch (e) { return e.message; } }""")
    check('an Excel file over 10 MB', {'t': 'over 10 MB' in huge}, t=True)

    # ---------- A large sheet ----------
    t = js("""() => { const s = Sheets.create({ name: 'Large', ws: 'personal' }), tab = s.tabs[0];
        for (let r = 1; r <= 5000; r++) { tab.cells['A' + r] = { v: 'Item ' + r }; tab.cells['B' + r] = { v: String(r % 97) }; tab.cells['C' + r] = { v: String((r * 7) % 13) }; tab.cells['D' + r] = { v: '=B' + r + '*C' + r }; tab.cells['E' + r] = { v: '=IF(D' + r + '>500,"big","")' }; }
        tab.cells.G1 = { v: '=SUM(D1:D5000)' }; tab.cells.G2 = { v: '=COUNTIF(E1:E5000,"big")' }; tab.cells.G3 = { v: '=VLOOKUP("Item 4321",A1:D5000,4,FALSE)' }; tab.rows = 5000;
        const t0 = performance.now(); const ok = Sheets.save(s); const tSave = performance.now() - t0;
        const t1 = performance.now(); UI.shOpen(s.id); const tOpen = performance.now() - t1;
        const t2 = performance.now(); UI.sh.sel = { c: 1, r: 9, c2: 1, r2: 9 }; UI.shCommitEdit('50', null); const tEdit = performance.now() - t2;
        const b = UI.shBook(); let sum = 0; for (let r = 1; r <= 5000; r++) sum += (r === 10 ? 50 : r % 97) * ((r * 7) % 13);
        return { ok, tSave, tOpen, tEdit, g1: b.value(tab, 6, 0), want: sum, g3: b.value(tab, 6, 2), kb: Math.round(LS.getItem(Store.key()).length / 1024) }; }""")
    check('large sheet: correct and quick', {'sum': t['g1'] == t['want'], 'lookup': t['g3'], 'open': t['tOpen'] < 2000, 'edit': t['tEdit'] < 2000, 'saved': t['ok']}, sum=True, lookup=(4321 % 97) * ((4321 * 7) % 13), open=True, edit=True, saved='device')
    print(f"  (large sheet: save {t['tSave']:.0f} ms, open {t['tOpen']:.0f} ms, edit+recalculate {t['tEdit']:.0f} ms, stored {t['kb']} KB)")

    # ---------- Formula accuracy spot checks in the app ----------
    f = js("""() => { const s = Sheets.create({ name: 'Maths', ws: 'general' }), t = s.tabs[0], set = (k, v) => (t.cells[k] = { v });
        set('A1', '0.1'); set('A2', '0.2'); set('A3', '=A1+A2'); set('A4', '=A3=0.3'); set('A5', '=ROUND(2.675,2)'); set('A6', '=1/3*3'); set('A7', '=SUM(1e15,1)'); set('A8', '=10%*200');
        const b = SheetFx.book(s.tabs); return [3, 4, 5, 6, 7].map((r) => b.value(t, 0, r - 1)).concat([b.value(t, 0, 7)]); }""")
    check('everyday maths is exact', {'v': json.dumps(f)}, v='[0.3, true, 2.68, 1, 1000000000000000, 20]')   # 15 significant digits, as in Excel

    # ---------- Phone ----------
    pg.set_viewport_size({'width': 390, 'height': 844}); pg.wait_for_timeout(50)
    js("() => { UI.sh = null; UI.shOpen(Sheets.list().find(s => s.name === 'Maths').id); }"); pg.wait_for_timeout(80)
    pg.click('#shGrid td[data-c="1"][data-r="0"]')
    js("() => { const i = document.getElementById('shInput'); i.value = 'typed on a phone'; i.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('[data-sh-cmd=\"commit\"]').click(); }")
    check('phone: tap a cell, type in the bottom bar', {'v': js("() => UI.shTab().cells.B1?.v"), 'bar': js("() => getComputedStyle(document.getElementById('shBar')).position"), 'wide': js("() => document.documentElement.scrollWidth <= 392"), 'noEditor': js("() => !document.getElementById('shCellEdit')")}, v='typed on a phone', bar='fixed', wide=True, noEditor=True)
    if errs: fails.append('page errors: ' + '; '.join(errs[:3]))
    b.close()
print('\n'.join('FAIL ' + f for f in fails))
print(f"{passes}/{passes + len(fails)} final sheets checks passed")
sys.exit(1 if fails else 0)
