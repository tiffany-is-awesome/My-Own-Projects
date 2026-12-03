/* =========================================================================
   SHEETS — your own spreadsheets. A sheet never changes a money record:
   money is recorded through Tell Tiffo; Sheets is for tables and sums.
   Each spreadsheet is one record in Store.state.sheets (backed up, synced
   and encrypted like everything else).
   ========================================================================= */
const Sheets = {
  RH: 28, CW: 96,
  list() { return (Store.state.sheets ||= []); },
  staff() { return typeof Biz !== 'undefined' && Biz.staff?.(); },
  /** Staff only see their business's sheets. */
  visible() { const st = this.staff(); return this.list().filter((s) => !st || s.ws === st.bizId); },
  get(id) { return this.visible().find((s) => s.id === id) || null; },
  okWs(ws) { return ws === 'personal' || ws === 'general' || (typeof Biz !== 'undefined' && Biz.get(ws)) ? ws : 'personal'; },
  wsName(ws) { return ws === 'personal' ? 'Personal' : ws === 'general' ? 'General' : (typeof Biz !== 'undefined' && Biz.get(ws)?.name) || 'Business'; },
  blankTab(name = 'Sheet1') { return { id: uid(), name, cells: {}, colW: {}, rowH: {}, rows: 100, cols: 26, freezeR: 0, freezeC: 0 }; },
  create(v = {}) {
    const st = this.staff();
    const s = { id: uid(), name: String(v.name || 'Untitled sheet').trim().slice(0, 80) || 'Untitled sheet', desc: String(v.desc || '').slice(0, 300), folder: String(v.folder || '').trim().slice(0, 40), ws: st ? st.bizId : this.okWs(v.ws), pinned: false, archived: false, tabs: v.tabs || [this.blankTab()], active: 0, createdAt: Date.now(), updatedAt: Date.now() };
    this.list().push(s); this.save(s); return s;
  },
  /** Returns how it was saved: 'device', 'encrypted', or false if it wasn't. */
  save(s) { if (s) s.updatedAt = Date.now(); return Store.save(); },
  remove(id) { const L = this.list(), i = L.findIndex((s) => s.id === id); if (i < 0) return null; const [x] = L.splice(i, 1); this.save(); return { x, i }; },
  restore(r) { if (!r) return; this.list().splice(Math.min(r.i, this.list().length), 0, r.x); this.save(); },
  duplicate(s) { const c = JSON.parse(JSON.stringify(s)); Object.assign(c, { id: uid(), name: (s.name + ' (copy)').slice(0, 80), pinned: false, createdAt: Date.now(), updatedAt: Date.now() }); c.tabs.forEach((t) => (t.id = uid())); this.list().push(c); this.save(); return c; },
  /** The used area of a tab: { c2, r2 } (−1 when empty). */
  used(tab) { let c2 = -1, r2 = -1; for (const [k, cell] of Object.entries(tab.cells)) { if ((cell.v ?? '') === '' && !cell.link) continue; const p = SheetFx.parseKey(k); if (!p) continue; if (p.c > c2) c2 = p.c; if (p.r > r2) r2 = p.r; } return { c2, r2 }; },
  /** Plain values of a tab for CSV (numbers stay numbers, dates as YYYY-MM-DD). */
  toCSV(sheet, tab, book) {
    const u = this.used(tab), out = [];
    for (let r = 0; r <= u.r2; r++) {
      const row = [];
      for (let c = 0; c <= u.c2; c++) {
        const v = book.value(tab, c, r), f = tab.cells[SheetFx.key(c, r)]?.fmt || {};
        let s = v === null ? '' : SheetFx.isErr(v) ? v.err : typeof v === 'number' ? (f.n === 'date' ? (() => { const d = SheetFx.fromSerial(v); return `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`; })() : String(+v.toPrecision(15))) : SheetFx.str(v);
        row.push(SheetFx.csvCell(s));
      }
      out.push(row.join(','));
    }
    return '\uFEFF' + out.join('\r\n');
  },
};

const SheetsUI = {
  sh: null,        // the open spreadsheet: { id, sel, edit }
  shHist: {},      // undo/redo per spreadsheet (this session only)
  shF: null,       // list filters
  shSheet() { return this.sh && Sheets.get(this.sh.id); },
  shTab() { const s = this.shSheet(); return s ? s.tabs[Math.min(s.active || 0, s.tabs.length - 1)] : null; },
  shMobile() { return matchMedia('(max-width: 639px)').matches; },
  shMoney(v, d) { try { return new Intl.NumberFormat(CONFIG.LOCALE, { style: 'currency', currency: CURRENCY, minimumFractionDigits: d, maximumFractionDigits: d }).format(v); } catch (e) { return fmt(v); } },
  shBook() { const s = this.shSheet(); if (!s) return null; if (!this._shBook || this._shBookFor !== s) { this._shBook = SheetFx.book(s.tabs, { linked: (cell, tab) => this.shLinked?.(cell, tab, s) ?? null }); this._shBookFor = s; } return this._shBook; },
  shDirty() { this._shBook?.clear(); },

  renderSheets() {
    const root = $('#sheetsRoot'); if (!root) return;
    if (this.sh && !this.shSheet()) this.sh = null;
    return this.sh ? this.renderSheetEditor(root) : this.renderSheetHome(root);
  },
  /** Called with every redraw of the app: don't disturb someone who is typing in a cell. */
  renderSheetsIfIdle() { if (Nav.page !== 'sheets') return; if (this.sh?.edit) return; if (this.sh) { this.shDirty(); this.shDrawGrid(); this.shDrawTabs(); return; } this.renderSheets(); },

  /* ---------------- the list of spreadsheets ---------------- */
  renderSheetHome(root) {
    const f = (this.shF ||= { q: '', ws: 'all', view: 'all', sort: 'edited', folder: '' }), staff = Sheets.staff(), bizs = staff ? [] : Biz.list();
    let list = Sheets.visible().filter((s) => (f.view === 'archived' ? s.archived : !s.archived) && (f.view !== 'pinned' || s.pinned) && (f.ws === 'all' || s.ws === f.ws) && (!f.folder || s.folder === f.folder));
    if (f.q) { const q = f.q.toLowerCase(); list = list.filter((s) => [s.name, s.desc, s.folder, ...s.tabs.map((t) => t.name)].join(' ').toLowerCase().includes(q)); }
    list.sort((a, b) => (b.pinned - a.pinned) || (f.sort === 'name' ? a.name.localeCompare(b.name) : f.sort === 'created' ? b.createdAt - a.createdAt : b.updatedAt - a.updatedAt));
    const folders = [...new Set(Sheets.visible().map((s) => s.folder).filter(Boolean))].sort();
    const chip = (attr, val, label, on) => `<button type="button" ${attr}="${escapeHTML(val)}" class="shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${on ? 'bg-teal-600 text-white' : 'bg-stone-100 dark:bg-stone-800'}">${escapeHTML(label)}</button>`;
    root.innerHTML = `<div class="flex flex-wrap items-end justify-between gap-2"><div><h2 class="text-xl font-bold">Sheets</h2><p class="text-sm text-stone-600 dark:text-stone-400">Your own spreadsheets for tables, lists and calculations. A sheet never changes your money records; to record money, use <button type="button" data-today-go="tell" class="underline font-semibold">Tell Tiffo</button>.</p></div>
        <div class="flex gap-2"><button type="button" data-sh-import class="rounded-xl border border-stone-200 dark:border-stone-700 px-3 py-2 text-sm font-semibold">Import CSV</button><button type="button" data-sh-new class="rounded-xl bg-teal-600 text-white px-4 py-2 font-semibold">+ New sheet</button></div></div>
      <div class="mt-3 flex gap-2"><input id="shSearch" type="search" value="${escapeHTML(f.q)}" placeholder="Search sheets" class="flex-1 min-w-0 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2">
        <select id="shSort" aria-label="Sort" class="rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2 text-sm"><option value="edited" ${f.sort === 'edited' ? 'selected' : ''}>Last edited</option><option value="name" ${f.sort === 'name' ? 'selected' : ''}>Name</option><option value="created" ${f.sort === 'created' ? 'selected' : ''}>Newest</option></select></div>
      <div class="mt-2 flex gap-1 overflow-x-auto pb-1">${chip('data-shf-view', 'all', 'All', f.view === 'all' && f.ws === 'all')}${chip('data-shf-view', 'pinned', 'Pinned', f.view === 'pinned')}
        ${staff ? '' : chip('data-shf-ws', 'personal', 'Personal', f.ws === 'personal') + chip('data-shf-ws', 'general', 'General', f.ws === 'general')}${bizs.map((b) => chip('data-shf-ws', b.id, b.name, f.ws === b.id)).join('')}${chip('data-shf-view', 'archived', 'Archived', f.view === 'archived')}
        ${folders.length ? `<select id="shFolder" aria-label="Folder" class="shrink-0 rounded-full border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-2 text-xs"><option value="">All folders</option>${folders.map((x) => `<option ${f.folder === x ? 'selected' : ''}>${escapeHTML(x)}</option>`).join('')}</select>` : ''}</div>
      <div class="mt-3 grid gap-2 sm:grid-cols-2">${list.map((s) => `<div class="rounded-xl border border-stone-200 dark:border-stone-800 p-3 flex gap-3 items-start">
          <button type="button" data-sh-open="${s.id}" class="flex-1 min-w-0 text-left"><span class="font-semibold">${s.pinned ? '📌 ' : ''}${escapeHTML(s.name)}</span>
            <span class="block text-xs text-stone-500">${escapeHTML(Sheets.wsName(s.ws))}${s.folder ? ' · 📁 ' + escapeHTML(s.folder) : ''} · ${s.tabs.length} tab${s.tabs.length === 1 ? '' : 's'} · edited ${escapeHTML(prettyDate(toISODate(new Date(s.updatedAt))))}</span>
            ${s.desc ? `<span class="block text-sm text-stone-600 dark:text-stone-400 truncate">${escapeHTML(s.desc)}</span>` : ''}</button>
          <select data-sh-act="${s.id}" aria-label="More for ${escapeHTML(s.name)}" class="shrink-0 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-1.5 py-1 text-xs"><option value="">⋯</option><option value="details">Name & details</option><option value="dup">Duplicate</option><option value="pin">${s.pinned ? 'Unpin' : 'Pin'}</option><option value="archive">${s.archived ? 'Unarchive' : 'Archive'}</option><option value="delete">Delete…</option></select></div>`).join('')
        || `<p class="text-sm text-stone-500 sm:col-span-2">${Sheets.visible().length ? 'No sheets match.' : 'No sheets yet. Tap “+ New sheet” to start one, or import a CSV file.'}</p>`}</div>
      <input id="shFile" type="file" accept=".csv,text/csv,text/plain,.tsv" class="hidden">`;
  },
  shDetails(s = null, after) {
    const staff = Sheets.staff(), opts = staff ? [[staff.bizId, Sheets.wsName(staff.bizId)]] : [['personal', 'Personal'], ['general', 'General (not money-related)'], ...Biz.list().map((b) => [b.id, b.name])];
    this.form({ title: s ? 'Sheet details' : 'New sheet', fields: [
      { id: 'name', label: 'Name', value: s?.name || '', placeholder: 'e.g. Monthly budget' },
      { id: 'ws', label: 'Belongs to', type: 'select', value: s?.ws || (this.shF?.ws && this.shF.ws !== 'all' ? this.shF.ws : staff ? staff.bizId : 'personal'), options: opts, hint: 'Business sheets are kept with that business; staff only see their business’s sheets.' },
      { id: 'desc', label: 'Description', type: 'textarea', value: s?.desc || '', advanced: true },
      { id: 'folder', label: 'Folder', value: s?.folder || '', advanced: true, placeholder: 'e.g. 2026' },
      { id: 'pinned', label: 'Pin to the top', type: 'checkbox', value: !!s?.pinned, advanced: true }],
    save: s ? 'Save' : 'Create sheet',
    onSave: (v) => {
      if (!String(v.name || '').trim()) return 'Give the sheet a name.';
      if (!s) { const n = Sheets.create(v); n.pinned = !!v.pinned; Sheets.save(n); this.shOpen(n.id); after?.(n); return; }
      Object.assign(s, { name: String(v.name).trim().slice(0, 80), ws: Sheets.staff() ? s.ws : Sheets.okWs(v.ws), desc: String(v.desc || '').slice(0, 300), folder: String(v.folder || '').trim().slice(0, 40), pinned: !!v.pinned });
      Sheets.save(s); this.renderSheets();
    } });
  },
  shOpen(id) {
    const s = Sheets.get(id); if (!s) return toast('That sheet no longer exists.');
    this.sh = { id, sel: { c: 0, r: 0, c2: 0, r2: 0 }, edit: null };
    if (Nav.page !== 'sheets') Nav.go('sheets'); else this.renderSheets();
    this.shOfferDraft(s);
  },

  /* ---------------- the editor ---------------- */
  renderSheetEditor(root) {
    const s = this.shSheet(), mob = this.shMobile();
    const btn = (attr, label, title) => `<button type="button" ${attr} title="${escapeHTML(title)}" aria-label="${escapeHTML(title)}" class="shrink-0 rounded-lg px-2.5 py-1.5 text-sm hover:bg-stone-100 dark:hover:bg-stone-800">${label}</button>`;
    const sel = (id, label, opts) => `<select id="${id}" aria-label="${escapeHTML(label)}" class="shrink-0 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 px-1.5 py-1 text-sm"><option value="">${escapeHTML(label)}</option>${opts.map(([v, l]) => `<option value="${v}">${escapeHTML(l)}</option>`).join('')}</select>`;
    root.innerHTML = `<div class="flex flex-wrap items-center gap-2"><button type="button" data-sh-back class="rounded-lg px-2 py-1 text-sm font-semibold hover:bg-stone-100 dark:hover:bg-stone-800">← Sheets</button>
        <button type="button" data-sh-details class="min-w-0 text-left font-bold text-lg truncate max-w-[60vw]">${escapeHTML(s.name)}</button><span class="text-[11px] rounded-full px-2 py-0.5 bg-stone-100 dark:bg-stone-800">${escapeHTML(Sheets.wsName(s.ws))}</span>
        <span id="shStatus" role="status" class="ml-auto text-xs text-stone-500">Saved on this device</span>
        ${sel('shFileMenu', 'File', [['csvtab', 'Import CSV as a new tab'], ['csv', 'Download this tab as CSV'], ['print', 'Print or save as PDF'], ['dup', 'Duplicate this sheet'], ['help', 'Supported formulas']])}</div>
      <div class="mt-2 flex gap-0.5 overflow-x-auto pb-1 items-center border-y border-stone-100 dark:border-stone-800 py-1" role="toolbar" aria-label="Formatting">
        ${btn('data-sh-cmd="undo"', '↶', 'Undo (Ctrl+Z)')}${btn('data-sh-cmd="redo"', '↷', 'Redo (Ctrl+Y)')}<span class="w-px h-5 bg-stone-200 dark:bg-stone-700 mx-1"></span>
        ${btn('data-sh-cmd="b"', '<b>B</b>', 'Bold (Ctrl+B)')}${btn('data-sh-cmd="i"', '<i>I</i>', 'Italic (Ctrl+I)')}${btn('data-sh-cmd="u"', '<u>U</u>', 'Underline (Ctrl+U)')}
        ${sel('shFmt', 'Format', [['auto', 'Automatic'], ['number', 'Number 1,234.00'], ['currency', `Money ${CURRENCY_SYMBOL}`], ['accounting', 'Accounting'], ['percent', 'Percent %'], ['date', 'Date'], ['time', 'Time'], ['text', 'Plain text']])}
        ${btn('data-sh-cmd="dec-"', '.0←', 'Fewer decimals')}${btn('data-sh-cmd="dec+"', '.00→', 'More decimals')}
        ${sel('shAlign', 'Align', [['left', 'Left'], ['center', 'Centre'], ['right', 'Right'], ['top', 'Top'], ['middle', 'Middle'], ['bottom', 'Bottom']])}
        <label class="shrink-0 flex items-center gap-1 text-xs px-1" title="Text colour">A<input id="shColor" type="color" value="#1c1917" class="w-6 h-6 p-0 border-0 bg-transparent"></label>
        <label class="shrink-0 flex items-center gap-1 text-xs px-1" title="Fill colour">▧<input id="shFill" type="color" value="#fef9c3" class="w-6 h-6 p-0 border-0 bg-transparent"></label>
        ${btn('data-sh-cmd="wrap"', '↵', 'Wrap text')}${btn('data-sh-cmd="border"', '▢', 'Borders')}${btn('data-sh-cmd="clearfmt"', '⌫ᶠ', 'Clear formatting')}
        <span class="w-px h-5 bg-stone-200 dark:bg-stone-700 mx-1"></span>
        ${sel('shIns', 'Insert', [['rowA', 'Row above'], ['rowB', 'Row below'], ['colL', 'Column left'], ['colR', 'Column right']])}
        ${sel('shDel', 'Delete', [['rows', 'Selected rows'], ['cols', 'Selected columns']])}
        ${sel('shSortSel', 'Sort', [['asc', 'Sort selection A→Z / 1→9'], ['desc', 'Sort selection Z→A / 9→1']])}
        ${sel('shFreeze', 'Freeze', [['none', 'Nothing frozen'], ['row', 'Top row'], ['col', 'First column'], ['both', 'Top row and first column']])}
        ${btn('data-sh-cmd="find"', '🔍', 'Find')}${btn('data-sh-cmd="replace"', '⇄', 'Find and replace')}</div>
      <div id="shBar" class="${mob ? 'fixed inset-x-0 bottom-16 z-30 border-t shadow-lg px-2 py-2' : 'mt-2'} flex items-center gap-2 bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700">
        <span id="shName" class="w-14 shrink-0 text-center text-xs font-semibold rounded-md bg-stone-100 dark:bg-stone-800 py-1.5">A1</span><span class="text-stone-400 text-sm italic">ƒx</span>
        <input id="shInput" autocomplete="off" spellcheck="false" aria-label="Cell contents" class="flex-1 min-w-0 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-950 px-2 py-1.5 font-mono text-sm">
        ${mob ? '<button type="button" data-sh-cmd="commit" class="rounded-lg bg-teal-600 text-white px-3 py-1.5 font-semibold">✓</button>' : ''}</div>
      <p id="shErr" class="hidden mt-1 text-xs text-rose-600"></p>
      <div id="shGrid" tabindex="0" role="grid" aria-label="${escapeHTML(s.name)}" class="sh-grid relative mt-2 overflow-auto rounded-lg border border-stone-200 dark:border-stone-700 ${mob ? 'h-[52vh]' : 'h-[62vh]'} outline-none focus:ring-2 focus:ring-teal-500/40"></div>
      <div id="shTabs" class="mt-2 flex gap-1 overflow-x-auto items-center"></div>
      <p class="mt-2 text-[11px] text-stone-500 ${mob ? 'mb-24' : ''}">Typed values are plain · <span class="sh-leg-f px-1">formula cells</span> calculate · <span class="sh-leg-l px-1">linked cells</span> show Tiffo records and are read-only. Start with = for a formula, like =SUM(B2:B10).</p>
      <input id="shFile" type="file" accept=".csv,text/csv,text/plain,.tsv" class="hidden">`;
    this.shDrawGrid(); this.shDrawTabs(); this.shSyncBar();
    if (!mob) setTimeout(() => $('#shGrid')?.focus({ preventScroll: true }), 0);
  },
  shColW(tab, c) { return tab.colW?.[c] || Sheets.CW; },
  shRowH(tab, r) { return tab.rowH?.[r] || Sheets.RH; },
  shRowTop(tab, r) { let y = r * Sheets.RH; for (const [k, h] of Object.entries(tab.rowH || {})) if (+k < r) y += h - Sheets.RH; return y; },
  shCellStyle(f = {}, v) {
    const st = [];
    if (f.b) st.push('font-weight:700'); if (f.i) st.push('font-style:italic'); if (f.u) st.push('text-decoration:underline');
    if (/^#[0-9a-f]{6}$/i.test(f.color || '')) st.push('color:' + f.color); if (/^#[0-9a-f]{6}$/i.test(f.bg || '')) st.push('background-color:' + f.bg);
    const al = f.align || (typeof v === 'number' || SheetFx.isErr(v) ? 'right' : typeof v === 'boolean' ? 'center' : 'left'); st.push('text-align:' + al);
    if (f.valign) st.push('vertical-align:' + f.valign);
    if (f.wrap) st.push('white-space:normal;word-break:break-word'); if (f.border) st.push('border:1px solid #57534e');
    return st.join(';');
  },
  shDrawGrid() {
    const g = $('#shGrid'), s = this.shSheet(), tab = this.shTab(); if (!g || !tab) return;
    const book = this.shBook(), sel = this.sh.sel, [c1, c2] = [Math.min(sel.c, sel.c2), Math.max(sel.c, sel.c2)], [r1, r2] = [Math.min(sel.r, sel.r2), Math.max(sel.r, sel.r2)];
    const H = g.clientHeight || 500, top = g.scrollTop, HDR = 26, RW = 44;
    // Which rows are on screen (rows can have their own heights).
    let first = tab.freezeR, y = this.shRowTop(tab, first);
    while (first < tab.rows - 1 && y + this.shRowH(tab, first) < top) { y += this.shRowH(tab, first); first++; }
    first = Math.max(tab.freezeR, first - 5); const padTop = this.shRowTop(tab, first) - this.shRowTop(tab, tab.freezeR);
    let last = first, yy = this.shRowTop(tab, first); while (last < tab.rows - 1 && yy < top + H + 200) { yy += this.shRowH(tab, last); last++; }
    const padBot = Math.max(0, this.shRowTop(tab, tab.rows) - this.shRowTop(tab, last + 1));
    const lefts = []; let x = RW; for (let c = 0; c < tab.cols; c++) { lefts.push(x); x += this.shColW(tab, c); }
    const cell = (c, r, frozenTop) => {
      const k = SheetFx.key(c, r), raw = tab.cells[k], v = book.value(tab, c, r), f = raw?.fmt || {};
      const isF = typeof raw?.v === 'string' && raw.v[0] === '=', cls = ['sh-c']; if (isF) cls.push('sh-f'); if (raw?.link) cls.push('sh-l'); if (SheetFx.isErr(v)) cls.push('sh-e');
      const inSel = c >= c1 && c <= c2 && r >= r1 && r <= r2; if (inSel) cls.push('sh-sel'); if (c === sel.c && r === sel.r) cls.push('sh-act');
      let style = this.shCellStyle(f, v); if (c < tab.freezeC) style += `;position:sticky;left:${lefts[c]}px;z-index:${frozenTop ? 3 : 2}`; if (frozenTop !== undefined) style += `;position:sticky;top:${frozenTop}px;z-index:${c < tab.freezeC ? 4 : 2}`;
      const title = SheetFx.isErr(v) ? ` title="${escapeHTML(v.why || SheetFx.WHY[v.err] || '')}"` : raw?.link ? ' title="From your Tiffo records (read-only)"' : '';
      return `<td data-c="${c}" data-r="${r}" class="${cls.join(' ')}" style="${style}"${title}>${escapeHTML(SheetFx.display(v, f, (n, d) => this.shMoney(n, d)))}</td>`;
    };
    const rowHead = (r, frozenTop) => `<th scope="row" data-rh="${r}" class="sh-rh ${r >= r1 && r <= r2 ? 'sh-hsel' : ''}" style="position:sticky;left:0;z-index:${frozenTop !== undefined ? 5 : 3}${frozenTop !== undefined ? `;top:${frozenTop}px` : ''}">${r + 1}<span class="sh-rz-r" data-rz-r="${r}"></span></th>`;
    let frozen = '', ft = HDR; for (let r = 0; r < tab.freezeR && r < tab.rows; r++) { frozen += `<tr style="height:${this.shRowH(tab, r)}px">${rowHead(r, ft)}${Array.from({ length: tab.cols }, (_, c) => cell(c, r, ft)).join('')}</tr>`; ft += this.shRowH(tab, r); }
    let body = ''; for (let r = first; r <= last && r < tab.rows; r++) body += `<tr style="height:${this.shRowH(tab, r)}px">${rowHead(r)}${Array.from({ length: tab.cols }, (_, c) => cell(c, r)).join('')}</tr>`;
    g.innerHTML = `<table class="sh-table" style="width:${x}px"><colgroup><col style="width:${RW}px">${Array.from({ length: tab.cols }, (_, c) => `<col style="width:${this.shColW(tab, c)}px">`).join('')}</colgroup>
      <thead><tr style="height:${HDR}px"><th class="sh-corner" style="position:sticky;top:0;left:0;z-index:6"></th>${Array.from({ length: tab.cols }, (_, c) => `<th scope="col" data-ch="${c}" class="sh-ch ${c >= c1 && c <= c2 ? 'sh-hsel' : ''}" style="position:sticky;top:0;z-index:${c < tab.freezeC ? 5 : 4}${c < tab.freezeC ? `;left:${lefts[c]}px` : ''}">${SheetFx.col(c)}<span class="sh-rz" data-rz="${c}"></span></th>`).join('')}</tr>${frozen}</thead>
      <tbody>${padTop ? `<tr style="height:${padTop}px"><td colspan="${tab.cols + 1}"></td></tr>` : ''}${body}${padBot ? `<tr style="height:${padBot}px"><td colspan="${tab.cols + 1}"></td></tr>` : ''}</tbody></table>
      ${last >= tab.rows - 1 && tab.rows < SheetFx.MAX_ROWS ? `<div class="p-2"><button type="button" data-sh-cmd="more" class="text-xs font-semibold underline">+ 100 more rows</button></div>` : ''}`;
    this._shRange = [first, last];
    if (this.sh.edit && !this.shMobile()) this.shPlaceEditor();
  },
  shDrawTabs() {
    const box = $('#shTabs'), s = this.shSheet(); if (!box || !s) return;
    box.innerHTML = s.tabs.map((t, i) => `<button type="button" data-sh-tab="${i}" class="shrink-0 rounded-t-lg border-b-2 px-3 py-1.5 text-sm ${i === s.active ? 'border-teal-600 font-semibold bg-teal-50 dark:bg-teal-900/30' : 'border-transparent bg-stone-100 dark:bg-stone-800'}">${escapeHTML(t.name)}</button>`).join('')
      + `<button type="button" data-sh-cmd="addtab" class="shrink-0 rounded-lg px-2.5 py-1.5 text-sm font-semibold hover:bg-stone-100 dark:hover:bg-stone-800" aria-label="Add a tab">＋</button>
      <button type="button" data-sh-cmd="tabmenu" class="shrink-0 rounded-lg px-2.5 py-1.5 text-xs underline">Rename, move or delete this tab</button>`;
  },
  /** Show the active cell in the formula bar. */
  shSyncBar() {
    const tab = this.shTab(); if (!tab) return; const { c, r } = this.sh.sel, k = SheetFx.key(c, r), raw = tab.cells[k];
    $('#shName').textContent = Math.min(this.sh.sel.c, this.sh.sel.c2) !== Math.max(this.sh.sel.c, this.sh.sel.c2) || this.sh.sel.r !== this.sh.sel.r2 ? `${SheetFx.key(Math.min(c, this.sh.sel.c2), Math.min(r, this.sh.sel.r2))}:${SheetFx.key(Math.max(c, this.sh.sel.c2), Math.max(r, this.sh.sel.r2))}`.slice(0, 11) : k;
    const inp = $('#shInput'); if (inp && document.activeElement !== inp) inp.value = raw?.link ? this.shLinkLabel?.(raw) || '' : raw?.v ?? '';
    if (inp) inp.readOnly = !!raw?.link;
    const v = this.shBook().value(tab, c, r), e = $('#shErr');
    if (e) { if (SheetFx.isErr(v)) { e.textContent = `${v.err} — ${v.why || SheetFx.WHY[v.err] || ''}`; e.classList.remove('hidden'); } else if (raw?.link) { e.innerHTML = `This cell shows a Tiffo record and can’t be changed here. <button type="button" data-sh-cmd="openlink" class="underline font-semibold">Open original</button>`; e.classList.remove('hidden'); e.classList.replace('text-rose-600', 'text-sky-700'); } else { e.classList.add('hidden'); e.classList.replace('text-sky-700', 'text-rose-600'); } }
  },
  shStatus(how) {
    const el = $('#shStatus'); if (!el) return;
    el.textContent = how === false ? '⚠️ Not saved: your browser storage is full or locked. Download a CSV now.' : how === 'encrypted' ? 'Saved on this device (encrypted)' : 'Saved on this device' + (typeof Cloud !== 'undefined' && Cloud.on?.() ? ' · syncing' : '');
    el.className = 'ml-auto text-xs ' + (how === false ? 'text-rose-600 font-semibold' : 'text-stone-500');
  },

  /* ---------------- changing cells (everything goes through here, for undo) ---------------- */
  shDo(fn, { all = false } = {}) {
    const s = this.shSheet(); if (!s) return;
    const h = (this.shHist[s.id] ||= { undo: [], redo: [] });
    const before = JSON.stringify(all ? { tabs: s.tabs } : { tab: s.active, data: s.tabs[s.active] });
    const res = fn(); if (res === false) return;
    if (JSON.stringify(all ? { tabs: s.tabs } : { tab: s.active, data: s.tabs[s.active] }) === before) return;
    h.undo.push({ all, before, active: s.active, sel: { ...this.sh.sel } }); if (h.undo.length > 60) h.undo.shift(); h.redo = [];
    this.shCommitSave();
  },
  shCommitSave() { const s = this.shSheet(); this.shDirty(); this.shStatus(Sheets.save(s)); this.shDrawGrid(); this.shSyncBar(); },
  shUndo(redo = false) {
    const s = this.shSheet(); const h = this.shHist[s?.id]; if (!h) return; const from = redo ? h.redo : h.undo, to = redo ? h.undo : h.redo; const step = from.pop(); if (!step) return toast(redo ? 'Nothing to redo.' : 'Nothing to undo.');
    const now = JSON.stringify(step.all ? { tabs: s.tabs } : { tab: step.active, data: s.tabs[step.active] }); to.push({ ...step, before: now });
    const b = JSON.parse(step.before); if (step.all) s.tabs = b.tabs; else s.tabs[b.tab] = b.data;
    s.active = Math.min(step.active, s.tabs.length - 1); this.sh.sel = { ...step.sel }; this._shBookFor = null; this.shStatus(Sheets.save(s)); this.shDrawGrid(); this.shDrawTabs(); this.shSyncBar();
  },
  /** Store what someone typed. Linked cells are never changed. */
  shSet(tab, c, r, raw) {
    const k = SheetFx.key(c, r), cell = tab.cells[k];
    if (cell?.link) return 'linked';
    raw = String(raw ?? '').slice(0, 5000);
    if (raw === '' && !cell?.fmt) { delete tab.cells[k]; return; }
    const lit = raw[0] === '=' ? {} : SheetFx.literal(raw), fmt = { ...(cell?.fmt || {}) };
    if (lit.n && !fmt.n) fmt.n = lit.n;
    tab.cells[k] = { ...(cell || {}), v: raw, ...(Object.keys(fmt).length ? { fmt } : {}) };
    if (r >= tab.rows - 1 && tab.rows < SheetFx.MAX_ROWS) tab.rows = Math.min(SheetFx.MAX_ROWS, r + 50);
    if (c >= tab.cols - 1 && tab.cols < SheetFx.MAX_COLS) tab.cols = Math.min(SheetFx.MAX_COLS, c + 5);
  },
  shSelRange() { const s = this.sh.sel; return { c1: Math.min(s.c, s.c2), c2: Math.max(s.c, s.c2), r1: Math.min(s.r, s.r2), r2: Math.max(s.r, s.r2) }; },
  shEachSel(fn) { const { c1, c2, r1, r2 } = this.shSelRange(); for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) fn(c, r); },
  shFormat(patch) {
    const tab = this.shTab(); let linked = 0;
    this.shDo(() => this.shEachSel((c, r) => { const k = SheetFx.key(c, r), cell = tab.cells[k] || { v: '' }; const f = typeof patch === 'function' ? patch({ ...(cell.fmt || {}) }) : { ...(cell.fmt || {}), ...patch };
      for (const x of Object.keys(f)) if (f[x] === undefined || f[x] === null || f[x] === false) delete f[x];
      if (cell.link) linked++; tab.cells[k] = { ...cell, fmt: f }; if (!Object.keys(f).length) delete tab.cells[k].fmt; if (!tab.cells[k].fmt && (tab.cells[k].v ?? '') === '' && !tab.cells[k].link) delete tab.cells[k]; }));
  },
  shCommitEdit(text, move = 'down') {
    const tab = this.shTab(), { c, r } = this.sh.sel; this.sh.edit = null; this.shClearDraft();
    $('#shCellEdit')?.remove();
    const cur = tab.cells[SheetFx.key(c, r)]?.v ?? '';
    if (String(text) !== String(cur)) {
      let blocked = false; this.shDo(() => { if (this.shSet(tab, c, r, text) === 'linked') { blocked = true; return false; } });
      if (blocked) toast('That cell shows a Tiffo record and is read-only. Use “Open original” to change the record.');
    }
    if (move) this.shMove(move === 'down' ? 0 : move === 'right' ? 1 : 0, move === 'down' ? 1 : 0); else { this.shDrawGrid(); this.shSyncBar(); }
    if (!this.shMobile()) $('#shGrid')?.focus({ preventScroll: true });
  },
  shMove(dc, dr, extend = false) {
    const tab = this.shTab(), s = this.sh.sel;
    const nc = Math.max(0, Math.min(SheetFx.MAX_COLS - 1, (extend ? s.c2 : s.c) + dc)), nr = Math.max(0, Math.min(SheetFx.MAX_ROWS - 1, (extend ? s.r2 : s.r) + dr));
    if (nr >= tab.rows) tab.rows = Math.min(SheetFx.MAX_ROWS, nr + 50); if (nc >= tab.cols) tab.cols = Math.min(SheetFx.MAX_COLS, nc + 5);
    if (extend) Object.assign(s, { c2: nc, r2: nr }); else Object.assign(s, { c: nc, r: nr, c2: nc, r2: nr });
    this.shReveal(extend ? nc : s.c, extend ? nr : s.r); this.shDrawGrid(); this.shSyncBar();
  },
  shReveal(c, r) {
    const g = $('#shGrid'), tab = this.shTab(); if (!g) return;
    const top = this.shRowTop(tab, r), h = this.shRowH(tab, r), fz = this.shRowTop(tab, tab.freezeR) + 26;
    if (top < g.scrollTop + fz - 26 - (tab.freezeR ? 0 : 0) && r >= tab.freezeR) g.scrollTop = Math.max(0, top - (fz - 26));
    else if (top + h + 26 > g.scrollTop + g.clientHeight) g.scrollTop = top + h + 26 - g.clientHeight + 4;
    let x = 44; for (let i = 0; i < c; i++) x += this.shColW(tab, i); const w = this.shColW(tab, c);
    if (x < g.scrollLeft + 44 && c >= tab.freezeC) g.scrollLeft = Math.max(0, x - 44); else if (x + w > g.scrollLeft + g.clientWidth) g.scrollLeft = x + w - g.clientWidth + 4;
  },
  /* In-cell editor (desktop). On phones the bar at the bottom is the editor. */
  shStartEdit(initial = null) {
    const tab = this.shTab(), { c, r } = this.sh.sel, cell = tab.cells[SheetFx.key(c, r)];
    if (cell?.link) { this.shSyncBar(); return toast('That cell shows a Tiffo record and is read-only.'); }
    const text = initial !== null ? initial : cell?.v ?? '';
    this.sh.edit = { c, r };
    if (this.shMobile()) { const i = $('#shInput'); i.value = text; i.focus(); return; }
    $('#shCellEdit')?.remove();
    const ed = document.createElement('input'); ed.id = 'shCellEdit'; ed.autocomplete = 'off'; ed.spellcheck = false; ed.setAttribute('aria-label', 'Edit ' + SheetFx.key(c, r));
    ed.className = 'absolute z-20 border-2 border-teal-600 bg-white dark:bg-stone-950 px-1 text-sm font-mono outline-none';
    ed.value = text; $('#shGrid').appendChild(ed); this.shPlaceEditor(); ed.focus(); ed.setSelectionRange(text.length, text.length);
    $('#shInput').value = text; this.shSaveDraft(text);
  },
  shPlaceEditor() {
    const ed = $('#shCellEdit'), g = $('#shGrid'); if (!ed || !this.sh.edit) return;
    const td = g.querySelector(`td[data-c="${this.sh.edit.c}"][data-r="${this.sh.edit.r}"]`); if (!td) return;
    const a = td.getBoundingClientRect(), b = g.getBoundingClientRect();
    Object.assign(ed.style, { left: a.left - b.left + g.scrollLeft + 'px', top: a.top - b.top + g.scrollTop + 'px', minWidth: a.width + 'px', height: a.height + 'px' });
  },
  shCancelEdit() { this.sh.edit = null; this.shClearDraft(); $('#shCellEdit')?.remove(); this.shSyncBar(); $('#shGrid')?.focus({ preventScroll: true }); },
  /* A typed-but-not-saved edit survives the page closing. */
  shSaveDraft(text) { try { LS.setItem('tiffo.sheet.draft', JSON.stringify({ sid: this.sh.id, tab: this.shTab().id, key: SheetFx.key(this.sh.edit.c, this.sh.edit.r), text, at: Date.now() })); } catch (e) {} },
  shClearDraft() { try { LS.removeItem('tiffo.sheet.draft'); } catch (e) {} },
  shOfferDraft(s) {
    let d; try { d = JSON.parse(LS.getItem('tiffo.sheet.draft') || 'null'); } catch (e) {} if (!d || d.sid !== s.id) return;
    const ti = s.tabs.findIndex((t) => t.id === d.tab), tab = s.tabs[ti]; if (!tab || (tab.cells[d.key]?.v ?? '') === d.text) return this.shClearDraft();
    toast(`An edit to ${escapeHTML(d.key)} wasn’t finished before the page closed.`, { duration: 12000, action: { label: 'Restore it', fn: () => { s.active = ti; const p = SheetFx.parseKey(d.key); this.sh.sel = { c: p.c, r: p.r, c2: p.c, r2: p.r }; this.shDrawTabs(); this.shCommitEdit(d.text, null); } } });
  },

  /* ---------------- rows, columns, sort, find ---------------- */
  shInsertDelete(axis, at, n) {
    const s = this.shSheet(), tab = this.shTab(), k = axis === 'r' ? 'r' : 'c';
    const limit = axis === 'r' ? SheetFx.MAX_ROWS : SheetFx.MAX_COLS;
    if (n > 0 && (axis === 'r' ? Sheets.used(tab).r2 : Sheets.used(tab).c2) + n >= limit) return toast(`A tab can have up to ${limit.toLocaleString()} ${axis === 'r' ? 'rows' : 'columns'}.`);
    const linkedHit = n < 0 && Object.entries(tab.cells).some(([key, cell]) => { const p = SheetFx.parseKey(key); return cell.link && p[k] >= at && p[k] < at - n; });
    if (linkedHit) return toast('Those rows hold linked Tiffo data. Remove the linked table first (select it and press Delete).');
    this.shDo(() => {
      for (const t of s.tabs) for (const cell of Object.values(t.cells)) if (typeof cell.v === 'string' && cell.v[0] === '=') cell.v = SheetFx.shift(cell.v, { axis, at, n, tabName: tab.name, sameTab: t === tab });
      const out = {};
      for (const [key, cell] of Object.entries(tab.cells)) { const p = SheetFx.parseKey(key); if (n < 0 && p[k] >= at && p[k] < at - n) continue; if (p[k] >= at) p[k] += n; out[SheetFx.key(p.c, p.r)] = cell; }
      tab.cells = out;
      const sizes = axis === 'r' ? (tab.rowH ||= {}) : (tab.colW ||= {}), moved = {};
      for (const [i, w] of Object.entries(sizes)) { const j = +i; if (n < 0 && j >= at && j < at - n) continue; moved[j >= at ? j + n : j] = w; }
      if (axis === 'r') tab.rowH = moved; else tab.colW = moved;
      if (axis === 'r') tab.rows = Math.max(1, Math.min(SheetFx.MAX_ROWS, tab.rows + n)); else tab.cols = Math.max(1, Math.min(SheetFx.MAX_COLS, tab.cols + n));
    }, { all: true });
  },
  shSort(desc) {
    const tab = this.shTab(), { c1, c2, r1, r2 } = this.shSelRange(), key = this.sh.sel.c;
    if (r2 <= r1) return toast('Select the rows to sort first (drag over them, including every column that belongs together).');
    for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) if (tab.cells[SheetFx.key(c, r)]?.link) return toast('Linked Tiffo data can’t be sorted here; it keeps the order of your records.');
    const book = this.shBook(), rows = [];
    for (let r = r1; r <= r2; r++) { const cells = []; for (let c = c1; c <= c2; c++) cells.push(tab.cells[SheetFx.key(c, r)]); rows.push({ r, v: book.value(tab, key, r), cells }); }
    rows.sort((a, b) => { if (a.v === null && b.v !== null) return 1; if (b.v === null && a.v !== null) return -1; const x = SheetFx.compare(SheetFx.isErr(a.v) ? null : a.v, SheetFx.isErr(b.v) ? null : b.v); return desc ? -x : x; });
    this.shDo(() => rows.forEach((row, i) => { const to = r1 + i; row.cells.forEach((cell, j) => { const k = SheetFx.key(c1 + j, to); if (!cell) { delete tab.cells[k]; return; } const v = typeof cell.v === 'string' && cell.v[0] === '=' ? SheetFx.offset(cell.v, 0, to - row.r) : cell.v; tab.cells[k] = { ...cell, v }; }); }));
  },
  shFind(replace = false) {
    this.form({ title: replace ? 'Find and replace' : 'Find', fields: [{ id: 'q', label: 'Find', value: this._shQ || '' }, ...(replace ? [{ id: 'with', label: 'Replace with', value: '' }] : []), { id: 'mc', label: 'Match capital letters', type: 'checkbox', value: false }, ...(replace ? [{ id: 'all', label: 'In every tab of this sheet', type: 'checkbox', value: false }] : [])],
      save: replace ? 'Replace all' : 'Find next',
      onSave: (v) => {
        const q = String(v.q || ''); if (!q) return 'Type what to look for.'; this._shQ = q;
        const s = this.shSheet(), tab = this.shTab(), book = this.shBook(), has = (str) => (v.mc ? str.includes(q) : str.toLowerCase().includes(q.toLowerCase()));
        if (!replace) {
          const hits = Object.entries(tab.cells).map(([k, cell]) => ({ k, p: SheetFx.parseKey(k), cell })).filter(({ p, cell }) => has(String(cell.v ?? '')) || has(SheetFx.display(book.value(tab, p.c, p.r), cell.fmt || {}))).sort((a, b) => a.p.r - b.p.r || a.p.c - b.p.c);
          if (!hits.length) return 'Not found in this tab.';
          const cur = this.sh.sel, next = hits.find((h) => h.p.r > cur.r || (h.p.r === cur.r && h.p.c > cur.c)) || hits[0];
          this.sh.sel = { c: next.p.c, r: next.p.r, c2: next.p.c, r2: next.p.r }; this.shReveal(next.p.c, next.p.r); this.shDrawGrid(); this.shSyncBar();
          toast(`${hits.length} match${hits.length === 1 ? '' : 'es'} · showing ${next.k}`, { action: { label: 'Next', fn: () => this.shFindNext() } }); return;
        }
        let n = 0; const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), v.mc ? 'g' : 'gi');
        this.shDo(() => { for (const t of v.all ? s.tabs : [tab]) for (const cell of Object.values(t.cells)) { if (cell.link || typeof cell.v !== 'string' || !re.test(cell.v)) continue; re.lastIndex = 0; cell.v = cell.v.replace(re, () => { n++; return String(v.with ?? ''); }); } }, { all: !!v.all });
        toast(n ? `Replaced ${n} time${n === 1 ? '' : 's'}.` : 'Nothing to replace.', n ? { action: { label: 'Undo', fn: () => this.shUndo() } } : {});
      } });
  },
  shFindNext() { const q = this._shQ; if (!q) return; const tab = this.shTab(), book = this.shBook(), cur = this.sh.sel; const hits = Object.entries(tab.cells).map(([k, cell]) => ({ k, p: SheetFx.parseKey(k), cell })).filter(({ p, cell }) => String(cell.v ?? '').toLowerCase().includes(q.toLowerCase()) || SheetFx.display(book.value(tab, p.c, p.r), cell.fmt || {}).toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.p.r - b.p.r || a.p.c - b.p.c); if (!hits.length) return; const next = hits.find((h) => h.p.r > cur.r || (h.p.r === cur.r && h.p.c > cur.c)) || hits[0]; this.sh.sel = { c: next.p.c, r: next.p.r, c2: next.p.c, r2: next.p.r }; this.shReveal(next.p.c, next.p.r); this.shDrawGrid(); this.shSyncBar(); toast(`Showing ${next.k}`, { action: { label: 'Next', fn: () => this.shFindNext() } }); },

  /* ---------------- tabs ---------------- */
  shTabMenu() {
    const s = this.shSheet(), tab = this.shTab(), i = s.active;
    this.form({ title: 'This tab', fields: [{ id: 'name', label: 'Name', value: tab.name }, { id: 'pos', label: 'Position', type: 'select', value: String(i), options: s.tabs.map((t, j) => [String(j), `${j + 1}. ${t.name}${j === i ? ' (this tab)' : ''}`]) }, { id: 'dup', label: 'Make a copy of this tab', type: 'checkbox', value: false }],
      danger: s.tabs.length > 1 ? { label: 'Delete this tab', fn: async () => { if (!(await askConfirm(`Delete the tab “${tab.name}”? You can undo this right after.`, 'Delete tab'))) return; this.shDo(() => { s.tabs.splice(i, 1); s.active = Math.max(0, i - 1); }, { all: true }); this.sh.sel = { c: 0, r: 0, c2: 0, r2: 0 }; this.shDrawTabs(); this.shDrawGrid(); toast('Tab deleted.', { action: { label: 'Undo', fn: () => this.shUndo() } }); } } : undefined,
      onSave: (v) => {
        const name = String(v.name || '').trim().slice(0, 40); if (!name) return 'Give the tab a name.'; if (/[!']/.test(name)) return 'Tab names can’t contain ! or \'.';
        if (s.tabs.some((t, j) => j !== i && t.name.toLowerCase() === name.toLowerCase())) return 'Another tab already has that name.';
        this.shDo(() => {
          const old = tab.name;
          if (old !== name) for (const t of s.tabs) for (const cell of Object.values(t.cells)) if (typeof cell.v === 'string' && cell.v[0] === '=') cell.v = this.shRenameRefs(cell.v, old, name);
          tab.name = name; const to = +v.pos; if (to !== i) { s.tabs.splice(i, 1); s.tabs.splice(to, 0, tab); s.active = to; }
          if (v.dup) { const c = JSON.parse(JSON.stringify(tab)); c.id = uid(); let n = 2; while (s.tabs.some((t) => t.name === `${name} (${n})`)) n++; c.name = `${name} (${n})`; s.tabs.splice(s.active + 1, 0, c); s.active += 1; }
        }, { all: true });
        this._shBookFor = null; this.shDrawTabs(); this.shDrawGrid();
      } });
  },
  shRenameRefs(f, old, name) { const q = (n) => (/^[A-Za-z_][\w.]*$/.test(n) ? n : `'${n}'`); const parts = f.split(/("(?:[^"]|"")*")/); return parts.map((p, i) => (i % 2 ? p : p.replace(new RegExp(`(^|[^\\w.'])(${old.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}|'${old.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "''")}')!`, 'gi'), (m, pre) => `${pre}${q(name)}!`))).join(''); },
  shAddTab() { const s = this.shSheet(); let n = s.tabs.length + 1; while (s.tabs.some((t) => t.name.toLowerCase() === `sheet${n}`)) n++; this.shDo(() => { s.tabs.push(Sheets.blankTab(`Sheet${n}`)); s.active = s.tabs.length - 1; }, { all: true }); this._shBookFor = null; this.sh.sel = { c: 0, r: 0, c2: 0, r2: 0 }; this.shDrawTabs(); this.shDrawGrid(); this.shSyncBar(); },

  /* ---------------- copy and paste (tab-separated, like other spreadsheets) ---------------- */
  shCopy(e, cut) {
    const tab = this.shTab(), book = this.shBook(), { c1, c2, r1, r2 } = this.shSelRange(), lines = [], raw = [];
    for (let r = r1; r <= r2; r++) { const L = [], R = []; for (let c = c1; c <= c2; c++) { const cell = tab.cells[SheetFx.key(c, r)]; L.push(SheetFx.display(book.value(tab, c, r), cell?.fmt || {}).replace(/[\t\n]/g, ' ')); R.push(cell && !cell.link ? JSON.parse(JSON.stringify(cell)) : cell?.link ? { v: SheetFx.str(book.value(tab, c, r)) } : null); } lines.push(L.join('\t')); raw.push(R); }
    const text = lines.join('\n'); this._shClip = { text, raw, c: c1, r: r1 };
    e.clipboardData.setData('text/plain', text); e.preventDefault();
    if (cut) { let linked = 0; this.shDo(() => this.shEachSel((c, r) => { const k = SheetFx.key(c, r); if (tab.cells[k]?.link) linked++; else delete tab.cells[k]; })); if (linked) toast('Linked Tiffo cells were copied but not cut.'); }
  },
  shPaste(e) {
    const text = e.clipboardData.getData('text/plain'); if (!text) return; e.preventDefault();
    const tab = this.shTab(), { c, r } = this.sh.sel, clip = this._shClip && this._shClip.text === text ? this._shClip : null;
    const rows = clip ? clip.raw : text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n').map((l) => l.split('\t').map((v) => ({ v })));
    if (r + rows.length > SheetFx.MAX_ROWS || c + Math.max(...rows.map((x) => x.length)) > SheetFx.MAX_COLS) return toast('That paste goes past the edge of the sheet.');
    let linked = 0;
    this.shDo(() => rows.forEach((row, i) => row.forEach((cell, j) => {
      const cc = c + j, rr = r + i, k = SheetFx.key(cc, rr); if (tab.cells[k]?.link) { linked++; return; }
      if (!cell) { delete tab.cells[k]; return; }
      const v = clip && typeof cell.v === 'string' && cell.v[0] === '=' ? SheetFx.offset(cell.v, cc - (clip.c + j), rr - (clip.r + i)) : cell.v;
      if (clip) { tab.cells[k] = { ...cell, v }; if (rr >= tab.rows) tab.rows = Math.min(SheetFx.MAX_ROWS, rr + 50); if (cc >= tab.cols) tab.cols = Math.min(SheetFx.MAX_COLS, cc + 5); } else this.shSet(tab, cc, rr, v);
    })));
    this.sh.sel = { c, r, c2: c + Math.max(...rows.map((x) => x.length)) - 1, r2: r + rows.length - 1 }; this.shDrawGrid(); this.shSyncBar();
    if (linked) toast(`${linked} linked cell${linked === 1 ? ' was' : 's were'} left as they are (read-only).`);
  },

  /* ---------------- CSV, print ---------------- */
  shImportFile(file, intoCurrent) {
    if (!file) return; if (file.size > 5e6) return toast('That file is over 5 MB. Split it into smaller files first.');
    if (/\.xlsx?$/i.test(file.name)) return toast('Excel files aren’t supported yet. In Excel, use File → Save As → CSV, then import that.');
    const rd = new FileReader();
    rd.onload = () => {
      const { rows, delim, unclosed } = SheetFx.csvParse(String(rd.result || ''));
      if (!rows.length || rows.every((r) => r.every((v) => v === ''))) return toast('That file is empty.');
      const width = Math.max(...rows.map((r) => r.length)), warn = [];
      const formulas = rows.reduce((a, r) => a + r.filter((v) => /^=/.test(v)).length, 0), ragged = rows.some((r) => r.length !== width);
      if (rows.length > SheetFx.MAX_ROWS) warn.push(`The file has ${rows.length.toLocaleString()} rows; only the first ${SheetFx.MAX_ROWS.toLocaleString()} will be imported.`);
      if (width > SheetFx.MAX_COLS) warn.push(`The file has ${width} columns; only the first ${SheetFx.MAX_COLS} will be imported.`);
      if (formulas) warn.push(`${formulas} cell${formulas === 1 ? '' : 's'} start${formulas === 1 ? 's' : ''} with “=”. CSV files carry results, not formulas, so ${formulas === 1 ? 'it' : 'they'} will be kept as text.`);
      if (ragged) warn.push('Some rows have fewer columns than others; the missing cells will be empty.');
      if (unclosed) warn.push('A quoted value isn’t closed, so the end of the file may be in one cell. Check it after importing.');
      const preview = rows.slice(0, 8).map((r) => `<tr>${r.slice(0, 8).map((v) => `<td class="border border-stone-200 dark:border-stone-700 px-1.5 py-0.5 max-w-[8rem] truncate">${escapeHTML(v)}</td>`).join('')}</tr>`).join('');
      const s = intoCurrent ? this.shSheet() : null, staff = Sheets.staff();
      this.form({ title: 'Import CSV', sub: `${file.name} · ${rows.length.toLocaleString()} rows × ${width} columns · separated by ${delim === '\t' ? 'tabs' : `“${delim}”`}. Your original file isn’t changed.`, fields: [
        { id: 'pv', type: 'note', html: `<div class="overflow-x-auto"><table class="text-xs">${preview}</table></div>${rows.length > 8 || width > 8 ? '<p class="text-xs text-stone-500 mt-1">Showing the first 8 rows and columns.</p>' : ''}${warn.length ? `<ul class="mt-2 text-xs text-amber-800 dark:text-amber-300 list-disc pl-4">${warn.map((w) => `<li>${escapeHTML(w)}</li>`).join('')}</ul>` : ''}` },
        { id: 'name', label: s ? 'New tab name' : 'Sheet name', value: file.name.replace(/\.[^.]+$/, '').slice(0, 40) },
        ...(s ? [] : [{ id: 'ws', label: 'Belongs to', type: 'select', value: staff ? staff.bizId : 'personal', options: (staff ? [[staff.bizId, Sheets.wsName(staff.bizId)]] : [['personal', 'Personal'], ['general', 'General'], ...Biz.list().map((b) => [b.id, b.name])]) }]),
        { id: 'hdr', label: 'Make the first row bold (headings)', type: 'checkbox', value: true }],
      save: 'Import', onSave: (v) => {
        const tab = Sheets.blankTab(String(v.name || 'Imported').trim().slice(0, 40).replace(/[!']/g, '') || 'Imported');
        const R = rows.slice(0, SheetFx.MAX_ROWS);
        R.forEach((row, r) => row.slice(0, SheetFx.MAX_COLS).forEach((val, c) => { if (val === '') return; const raw = /^=/.test(val) ? "'" + val : val; this.shSet(tab, c, r, raw); if (v.hdr && r === 0) tab.cells[SheetFx.key(c, r)].fmt = { ...(tab.cells[SheetFx.key(c, r)].fmt || {}), b: true }; }));
        tab.rows = Math.min(SheetFx.MAX_ROWS, Math.max(100, R.length + 20)); tab.cols = Math.min(SheetFx.MAX_COLS, Math.max(26, width + 2)); if (v.hdr) tab.freezeR = 1;
        if (s) { while (s.tabs.some((t) => t.name.toLowerCase() === tab.name.toLowerCase())) tab.name = (tab.name + ' 2').slice(0, 40); this.shDo(() => { s.tabs.push(tab); s.active = s.tabs.length - 1; }, { all: true }); this._shBookFor = null; this.sh.sel = { c: 0, r: 0, c2: 0, r2: 0 }; this.shDrawTabs(); this.shDrawGrid(); }
        else { const n = Sheets.create({ name: v.name || 'Imported', ws: v.ws, tabs: [tab] }); this.shOpen(n.id); }
        toast(`✓ Imported ${R.length.toLocaleString()} rows.`);
      } });
    };
    rd.onerror = () => toast('Couldn’t read that file.');
    rd.readAsText(file);
  },
  shDownloadCSV() {
    const s = this.shSheet(), tab = this.shTab(), csv = Sheets.toCSV(s, tab, this.shBook());
    try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = `${(s.name + '-' + tab.name).replace(/[^\w-]+/g, '-')}.csv`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); toast('✓ CSV downloaded (values, not formulas).'); }
    catch (e) { toast('Couldn’t download the file here.'); }
  },
  shPrint() {
    const s = this.shSheet(), tab = this.shTab(), book = this.shBook(), u = Sheets.used(tab); if (u.r2 < 0) return toast('This tab is empty.');
    let html = `<h1 style="font:600 16px system-ui;margin:0 0 8px">${escapeHTML(s.name)} — ${escapeHTML(tab.name)}</h1><table style="border-collapse:collapse;font:12px system-ui">`;
    for (let r = 0; r <= u.r2; r++) { html += '<tr>'; for (let c = 0; c <= u.c2; c++) { const cell = tab.cells[SheetFx.key(c, r)], v = book.value(tab, c, r); html += `<td style="border:1px solid #ccc;padding:2px 6px;${this.shCellStyle(cell?.fmt, v)}">${escapeHTML(SheetFx.display(v, cell?.fmt || {}, (n, d) => this.shMoney(n, d)))}</td>`; } html += '</tr>'; }
    let p = $('#shPrint'); if (!p) { p = document.createElement('div'); p.id = 'shPrint'; document.body.appendChild(p); }
    p.innerHTML = html + '</table>'; document.body.classList.add('sh-printing');
    const done = () => { document.body.classList.remove('sh-printing'); window.removeEventListener('afterprint', done); }; window.addEventListener('afterprint', done);
    setTimeout(() => { try { window.print(); } catch (e) { toast('Printing isn’t available here.'); } setTimeout(done, 1500); }, 50);
  },
  shHelp() {
    const names = Object.keys(SheetFx.FUNCS ||= SheetFx.makeFuncs()).sort();
    this.form({ title: 'Supported formulas', save: 'Close', fields: [{ id: 'h', type: 'note', html: `<div class="text-sm space-y-2"><p>Start with <b>=</b>. Use + − * / ^ for maths, &amp; to join text, and = &lt;&gt; &lt; &gt; &lt;= &gt;= to compare. Point at cells like <b>B2</b>, ranges like <b>B2:B20</b>, whole columns like <b>B:B</b>, and other tabs like <b>Sheet2!A1</b>. Put $ before a letter or number (<b>$B$2</b>) to keep it fixed when copying.</p>
        <p><b>Functions:</b> ${names.join(', ')}.</p><p>These are the only functions Tiffo Sheets understands; it doesn’t support every Excel function. Anything else shows <b>#NAME?</b> rather than a wrong answer.</p>
        <p><b>Errors:</b> ${Object.entries(SheetFx.WHY).map(([k, w]) => `<b>${k}</b> ${escapeHTML(w)}`).join(' ')}</p></div>` }], onSave: () => {} });
  },

  /* ---------------- events ---------------- */
  bindSheets() {
    const root = $('#sheetsRoot'); if (!root) return;
    root.addEventListener('click', async (e) => {
      const t = e.target;
      if (t.closest('[data-sh-new]')) return this.shDetails();
      if (t.closest('[data-sh-import]')) { this._shImportInto = false; return $('#shFile').click(); }
      const op = t.closest('[data-sh-open]'); if (op) return this.shOpen(op.dataset.shOpen);
      const fv = t.closest('[data-shf-view]'); if (fv) { Object.assign(this.shF, { view: fv.dataset.shfView, ...(fv.dataset.shfView === 'all' ? { ws: 'all', folder: '' } : {}) }); return this.renderSheets(); }
      const fw = t.closest('[data-shf-ws]'); if (fw) { Object.assign(this.shF, { ws: this.shF.ws === fw.dataset.shfWs ? 'all' : fw.dataset.shfWs, view: this.shF.view === 'archived' ? 'archived' : 'all' }); return this.renderSheets(); }
      if (t.closest('[data-sh-back]')) { if (this.sh?.edit) this.shCommitEdit(($('#shCellEdit') || $('#shInput')).value, null); this.sh = null; return this.renderSheets(); }
      if (t.closest('[data-sh-details]')) return this.shDetails(this.shSheet());
      const tb = t.closest('[data-sh-tab]'); if (tb) { if (this.sh.edit) this.shCommitEdit(($('#shCellEdit') || $('#shInput')).value, null); this.shSheet().active = +tb.dataset.shTab; Sheets.save(this.shSheet()); this.sh.sel = { c: 0, r: 0, c2: 0, r2: 0 }; $('#shGrid').scrollTop = 0; this.shDrawTabs(); this.shDrawGrid(); this.shSyncBar(); return; }
      const cmd = t.closest('[data-sh-cmd]')?.dataset.shCmd; if (cmd) return this.shCmd(cmd);
    });
    root.addEventListener('change', async (e) => {
      const t = e.target, v = t.value;
      if (t.id === 'shFile') { const f = t.files?.[0]; t.value = ''; return this.shImportFile(f, this._shImportInto); }
      if (t.id === 'shSort') { this.shF.sort = v; return this.renderSheets(); }
      if (t.id === 'shFolder') { this.shF.folder = v; return this.renderSheets(); }
      if (t.dataset.shAct) { const s = Sheets.get(t.dataset.shAct); t.value = ''; if (!s) return;
        if (v === 'details') return this.shDetails(s);
        if (v === 'dup') { Sheets.duplicate(s); toast('✓ Copy made.'); return this.renderSheets(); }
        if (v === 'pin') { s.pinned = !s.pinned; Sheets.save(s); return this.renderSheets(); }
        if (v === 'archive') { s.archived = !s.archived; Sheets.save(s); this.renderSheets(); return toast(s.archived ? 'Archived. Find it under “Archived”.' : 'Back in your sheets.'); }
        if (v === 'delete') { if (!(await askConfirm(`Delete “${s.name}” and all its tabs? Your money records aren’t affected.`, 'Delete sheet'))) return; const r = Sheets.remove(s.id); this.renderSheets(); toast('Sheet deleted.', { duration: 8000, action: { label: 'Undo', fn: () => { Sheets.restore(r); this.renderSheets(); } } }); return; }
      }
      if (!this.sh) return;
      if (t.id === 'shFileMenu') { t.value = ''; if (v === 'csvtab') { this._shImportInto = true; return $('#shFile').click(); } if (v === 'csv') return this.shDownloadCSV(); if (v === 'print') return this.shPrint(); if (v === 'dup') { const c = Sheets.duplicate(this.shSheet()); toast('✓ Copy made.'); return this.shOpen(c.id); } if (v === 'help') return this.shHelp(); }
      if (t.id === 'shFmt') { t.value = ''; return this.shFormat((f) => ({ ...f, n: v === 'auto' ? undefined : v })); }
      if (t.id === 'shAlign') { t.value = ''; return this.shFormat(['top', 'middle', 'bottom'].includes(v) ? { valign: v } : { align: v }); }
      if (t.id === 'shColor') return this.shFormat({ color: v });
      if (t.id === 'shFill') return this.shFormat({ bg: v });
      if (t.id === 'shIns') { t.value = ''; const { c1, c2, r1, r2 } = this.shSelRange(); if (v === 'rowA') return this.shInsertDelete('r', r1, r2 - r1 + 1); if (v === 'rowB') return this.shInsertDelete('r', r2 + 1, r2 - r1 + 1); if (v === 'colL') return this.shInsertDelete('c', c1, c2 - c1 + 1); if (v === 'colR') return this.shInsertDelete('c', c2 + 1, c2 - c1 + 1); }
      if (t.id === 'shDel') { t.value = ''; const { c1, c2, r1, r2 } = this.shSelRange(); if (v === 'rows') return this.shInsertDelete('r', r1, -(r2 - r1 + 1)); if (v === 'cols') return this.shInsertDelete('c', c1, -(c2 - c1 + 1)); }
      if (t.id === 'shSortSel') { t.value = ''; return this.shSort(v === 'desc'); }
      if (t.id === 'shFreeze') { t.value = ''; const tab = this.shTab(); return this.shDo(() => { tab.freezeR = v === 'row' || v === 'both' ? 1 : 0; tab.freezeC = v === 'col' || v === 'both' ? 1 : 0; }); }
    });
    root.addEventListener('input', (e) => {
      if (e.target.id === 'shSearch') { clearTimeout(this._shT); const q = e.target.value; this._shT = setTimeout(() => { this.shF.q = q; this.renderSheets(); const s = $('#shSearch'); s.focus(); s.setSelectionRange(q.length, q.length); }, 150); return; }
      if (!this.sh) return;
      if (e.target.id === 'shCellEdit') { $('#shInput').value = e.target.value; this.shSaveDraft(e.target.value); }
      if (e.target.id === 'shInput') { if (!this.sh.edit) this.sh.edit = { c: this.sh.sel.c, r: this.sh.sel.r }; const ce = $('#shCellEdit'); if (ce) ce.value = e.target.value; this.shSaveDraft(e.target.value); }
    });
    root.addEventListener('keydown', (e) => {
      if (!this.sh) return; const t = e.target;
      if (t.id === 'shCellEdit' || t.id === 'shInput') {
        if (e.key === 'Enter') { e.preventDefault(); return this.shCommitEdit(t.value, e.shiftKey ? null : 'down'); }
        if (e.key === 'Tab' && t.id === 'shCellEdit') { e.preventDefault(); return this.shCommitEdit(t.value, 'right'); }
        if (e.key === 'Escape') { e.preventDefault(); return this.shCancelEdit(); }
        if (t.id === 'shCellEdit' && ['ArrowUp', 'ArrowDown'].includes(e.key) && t.value[0] !== '=') { e.preventDefault(); this.shCommitEdit(t.value, null); return this.shMove(0, e.key === 'ArrowUp' ? -1 : 1); }
        return;
      }
      if (t.id !== 'shGrid') return;
      const k = e.key, mod = e.ctrlKey || e.metaKey;
      if (mod && k.toLowerCase() === 'z') { e.preventDefault(); return this.shUndo(e.shiftKey); }
      if (mod && k.toLowerCase() === 'y') { e.preventDefault(); return this.shUndo(true); }
      if (mod && ['b', 'i', 'u'].includes(k.toLowerCase())) { e.preventDefault(); return this.shCmd(k.toLowerCase()); }
      if (mod && k.toLowerCase() === 'a') { e.preventDefault(); const u = Sheets.used(this.shTab()); this.sh.sel = { c: 0, r: 0, c2: Math.max(0, u.c2), r2: Math.max(0, u.r2) }; this.shDrawGrid(); return this.shSyncBar(); }
      if (mod && k.toLowerCase() === 'f') { e.preventDefault(); return this.shFind(false); }
      const arrows = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
      if (arrows[k]) { e.preventDefault(); return this.shMove(...arrows[k], e.shiftKey); }
      if (k === 'Tab') { e.preventDefault(); return this.shMove(e.shiftKey ? -1 : 1, 0); }
      if (k === 'Enter' || k === 'F2') { e.preventDefault(); return this.shStartEdit(); }
      if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); const tab = this.shTab(); let linked = 0; this.shDo(() => this.shEachSel((c, r) => { const key = SheetFx.key(c, r), cell = tab.cells[key]; if (!cell) return; if (cell.link) { linked++; if (cell.linkHead) this.shUnlinkTable?.(tab, cell); return; } if (cell.fmt) tab.cells[key] = { fmt: cell.fmt, v: '' }; else delete tab.cells[key]; })); if (linked && !this.shUnlinkTable) toast('Linked Tiffo cells are read-only.'); return; }
      if (k.length === 1 && !mod && !e.altKey) { e.preventDefault(); return this.shStartEdit(k); }
    });
    // Mouse: select, drag to extend, double-click to edit; click while typing a formula adds the cell to it.
    root.addEventListener('mousedown', (e) => {
      if (!this.sh) return; const rz = e.target.closest('[data-rz]'), rzr = e.target.closest('[data-rz-r]');
      if (rz || rzr) { e.preventDefault(); const tab = this.shTab(), i = +(rz ? rz.dataset.rz : rzr.dataset.rzR), start = rz ? e.clientX : e.clientY, w0 = rz ? this.shColW(tab, i) : this.shRowH(tab, i); const before = JSON.stringify({ tab: this.shSheet().active, data: tab });
        const mv = (ev) => { const d = (rz ? ev.clientX : ev.clientY) - start; if (rz) (tab.colW ||= {})[i] = Math.max(32, Math.min(600, w0 + d)); else (tab.rowH ||= {})[i] = Math.max(20, Math.min(300, w0 + d)); this.shDrawGrid(); };
        const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); const h = (this.shHist[this.sh.id] ||= { undo: [], redo: [] }); h.undo.push({ all: false, before, active: this.shSheet().active, sel: { ...this.sh.sel } }); h.redo = []; this.shStatus(Sheets.save(this.shSheet())); };
        addEventListener('mousemove', mv); addEventListener('mouseup', up); return; }
      const ch = e.target.closest('[data-ch]'), rh = e.target.closest('[data-rh]'), tab = this.shTab();
      if (ch) { const c = +ch.dataset.ch; this.sh.sel = e.shiftKey ? { ...this.sh.sel, c2: c, r: 0, r2: tab.rows - 1 } : { c, r: 0, c2: c, r2: tab.rows - 1 }; this.shDrawGrid(); this.shSyncBar(); return; }
      if (rh) { const r = +rh.dataset.rh; this.sh.sel = e.shiftKey ? { ...this.sh.sel, r2: r, c: 0, c2: tab.cols - 1 } : { c: 0, r, c2: tab.cols - 1, r2: r }; this.shDrawGrid(); this.shSyncBar(); return; }
      const td = e.target.closest('td[data-c]'); if (!td) return;
      const c = +td.dataset.c, r = +td.dataset.r, ed = $('#shCellEdit') || (this.sh.edit ? $('#shInput') : null);
      if (ed && this.sh.edit && /^=.*[(,+\-*/^&=<>:]\s*$/.test(ed.value) && !(c === this.sh.edit.c && r === this.sh.edit.r)) { e.preventDefault(); ed.value += SheetFx.key(c, r); $('#shInput').value = ed.value; ed.focus(); return; }
      if (this.sh.edit) this.shCommitEdit(ed ? ed.value : '', null);
      e.preventDefault(); $('#shGrid').focus({ preventScroll: true });
      if (e.shiftKey) Object.assign(this.sh.sel, { c2: c, r2: r }); else this.sh.sel = { c, r, c2: c, r2: r };
      this.shDrawGrid(); this.shSyncBar();
      if (this.shMobile()) return;
      const mv = (ev) => { const o = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.('td[data-c]'); if (o && (+o.dataset.c !== this.sh.sel.c2 || +o.dataset.r !== this.sh.sel.r2)) { Object.assign(this.sh.sel, { c2: +o.dataset.c, r2: +o.dataset.r }); this.shDrawGrid(); this.shSyncBar(); } };
      const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); }; addEventListener('mousemove', mv); addEventListener('mouseup', up);
    });
    root.addEventListener('dblclick', (e) => { if (this.sh && e.target.closest('td[data-c]')) this.shStartEdit(); });
    root.addEventListener('scroll', (e) => { if (e.target.id !== 'shGrid') return; cancelAnimationFrame(this._shRaf); this._shRaf = requestAnimationFrame(() => { const [f, l] = this._shRange || [0, 0], g = e.target, tab = this.shTab(); const firstNow = Math.floor(g.scrollTop / Sheets.RH); if (firstNow < f + 3 || firstNow > l - 25) this.shDrawGrid(); else this.shPlaceEditor(); }); }, true);
    document.addEventListener('copy', (e) => { if (this.sh && document.activeElement?.id === 'shGrid') this.shCopy(e, false); });
    document.addEventListener('cut', (e) => { if (this.sh && document.activeElement?.id === 'shGrid') this.shCopy(e, true); });
    document.addEventListener('paste', (e) => { if (this.sh && document.activeElement?.id === 'shGrid') this.shPaste(e); });
    addEventListener('resize', () => { if (Nav.page === 'sheets' && this.sh && !this.sh.edit) { clearTimeout(this._shRs); this._shRs = setTimeout(() => this.renderSheets(), 200); } });
  },
  shCmd(cmd) {
    const tab = this.shTab();
    if (cmd === 'undo') return this.shUndo(); if (cmd === 'redo') return this.shUndo(true);
    if (['b', 'i', 'u', 'wrap', 'border'].includes(cmd)) { const k = this.sh.sel, on = !tab.cells[SheetFx.key(k.c, k.r)]?.fmt?.[cmd]; return this.shFormat({ [cmd]: on }); }
    if (cmd === 'dec-' || cmd === 'dec+') { const k = this.sh.sel, cell = tab.cells[SheetFx.key(k.c, k.r)], v = this.shBook().value(tab, k.c, k.r), cur = Number.isInteger(cell?.fmt?.d) ? cell.fmt.d : typeof v === 'number' ? Math.min(10, (String(+v.toPrecision(12)).split('.')[1] || '').length) : 2; return this.shFormat({ d: Math.max(0, Math.min(10, cur + (cmd === 'dec+' ? 1 : -1))) }); }
    if (cmd === 'clearfmt') return this.shFormat(() => ({}));
    if (cmd === 'find') return this.shFind(false); if (cmd === 'replace') return this.shFind(true);
    if (cmd === 'addtab') return this.shAddTab(); if (cmd === 'tabmenu') return this.shTabMenu();
    if (cmd === 'more') { this.shDo(() => { tab.rows = Math.min(SheetFx.MAX_ROWS, tab.rows + 100); }); return; }
    if (cmd === 'commit') { const i = $('#shInput'); return this.shCommitEdit(i.value, 'down'); }
    if (cmd === 'openlink') return this.shOpenLink?.();
  },
};
