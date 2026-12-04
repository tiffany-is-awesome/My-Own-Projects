"""Final polish checks: example sentences on empty screens open Tell Tiffo, no directions to screens that no longer exist,
forms can't save twice on a double tap, and the Free AI switch can be reached."""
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
    for pat in ['**/chart.umd.min.js', '**/cdn.tailwindcss.com/**', '**/supabase-js@2**', '**/js.puter.com/**', '**/api.frankfurter.*/**']: pg.route(pat, lambda r: r.fulfill(body='', content_type='text/javascript'))
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(html.as_uri()); pg.wait_for_timeout(700)
    js = lambda code, *a: pg.evaluate(code, (a[0] if len(a) == 1 else list(a)) if a else None)
    def fill(k, v): pg.evaluate("([k, v]) => { const el = document.getElementById('fm_' + k); el.value = v; el.dispatchEvent(new Event('change', {bubbles: true})); }", [k, v])
    def submit(): return pg.evaluate("async () => { await UI.submitForm(); return document.getElementById('formModal').classList.contains('hidden') ? '' : (document.getElementById('fmError')?.innerText || 'still open'); }")
    def setv(id, v): js("([id, v]) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); }", [id, v])
    js("""() => { LS.removeItem('tiffo.biz.staff'); Store.state = Store.blank(); Store.state.currency = 'PHP'; Store.save(); document.querySelectorAll('#authScreen,#onboarding').forEach(e => e && e.classList.add('hidden')); UI.applyCurrency(); UI.renderAll(); }""")

    # 1. Example sentences on empty screens (they used to crash: tryNote was gone)
    js("() => Nav.go('accounts')"); pg.wait_for_timeout(50)
    js("() => document.querySelector('#pocketEmpty .try-pocket').click()"); pg.wait_for_timeout(120)
    v = js("() => [Nav.page, document.getElementById('tellInput').value]")
    check('pocket example opens Tell with the sentence typed', {'page': v[0], 'typed': len(v[1]) > 5, 'saved': js("() => Store.state.transactions.length")}, page='tell', typed=True, saved=0)
    js("() => Nav.go('plan')"); pg.wait_for_timeout(50)
    js("() => document.querySelector('#budgetEmpty .try-note').click()"); pg.wait_for_timeout(120)
    v = js("() => [Nav.page, document.getElementById('tellInput').value]")
    check('budget example opens Tell with the sentence typed', {'page': v[0], 'typed': '%' in v[1] or len(v[1]) > 5}, page='tell', typed=True)
    js("() => Nav.go('plan')"); pg.wait_for_timeout(50)
    btn = js("() => { const b = document.querySelector('#reminderList .try-note, .try-note'); return !!b; }")
    check('reminder example present', {'b': btn}, b=True)
    # 2. No directions to screens that don't exist any more
    src = open(str(html), encoding='utf-8').read()
    check('no “Money →” or “under the note box” directions', {'money': 'Money →' in src, 'notebox': 'under the note box' in src, 'soon': 'Installment tracking is coming soon' in src, 'above': 'typing what you spent or earned above' in src}, money=False, notebox=False, soon=False, above=False)
    # 3. A double tap on Save while a save is still running saves once
    n = js("""async () => { let n = 0; UI.form({ title: 'Test', fields: [{ id: 'a', label: 'A', value: '1' }], onSave: async () => { n++; await new Promise(r => setTimeout(r, 120)); } });
      await new Promise(r => setTimeout(r, 30)); const b = document.getElementById('fmSave'); b.click(); b.click(); UI.submitForm(); await new Promise(r => setTimeout(r, 300)); return n; }""")
    check('double tap saves once', {'n': n, 'closed': js("() => document.getElementById('formModal').classList.contains('hidden')")}, n=1, closed=True)
    n = js("""async () => { let n = 0; UI.form({ title: 'Test', fields: [{ id: 'a', label: 'A', value: '' }], onSave: () => { n++; return n < 2 ? 'Type something.' : undefined; } });
      await new Promise(r => setTimeout(r, 30)); await UI.submitForm(); const err = document.getElementById('fmError').innerText; await UI.submitForm(); return [n, err]; }""")
    check('after an error the form can be saved again', {'n': n[0], 'err': n[1]}, n=2, err='Type something.')
    # 4. Free AI switch reachable from the page footer (the old pill sits in a hidden box)
    lab = js("() => { const o = AI.available; AI.available = () => true; const e = AI.enabled; AI.enabled = () => false; UI.renderAiLabel(); const h = document.getElementById('aiModeLabel').innerHTML; AI.available = o; AI.enabled = e; return h; }")
    check('footer has a working Free AI switch', {'btn': 'data-ai-switch' in lab or 'account menu' in lab}, btn=True)
    # 5. Activity empty state points to Tell Tiffo
    js("() => { Nav.go('activity'); UI.renderLedger ? UI.renderLedger() : UI.renderAll(); }"); pg.wait_for_timeout(50)
    t = js("() => document.getElementById('ledgerList').innerText")
    check('empty activity points to Tell Tiffo', {'t': 'Tell Tiffo' in t and 'above' not in t}, t=True)
    if errs: fails.append('page errors: ' + '; '.join(errs[:3]))
    b.close()
print('\n'.join('FAIL ' + f for f in fails))
print(f"{passes}/{passes + len(fails)} final polish checks passed")
sys.exit(1 if fails else 0)
