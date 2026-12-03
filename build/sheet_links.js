/* =========================================================================
   SHEETS — linked Tiffo data. A linked table is only a definition stored on
   the tab ({ src, c, r, period… }); its cells are worked out from your
   records each time the sheet is drawn, so they're always current and can
   never be typed over or saved back. Personal and General sheets can show
   personal records; a business sheet can show only its own business.
   ========================================================================= */
const SheetLinks = {
  PERIODS: [['month', 'This month'], ['last', 'Last month'], ['year', 'This year'], ['all', 'Everything'], ['custom', 'Between two dates']],
  range(l) {
    const t = new Date(), y = t.getFullYear(), m = t.getMonth(), iso = (d) => toISODate(d);
    if (l.period === 'month') return [iso(new Date(y, m, 1)), iso(new Date(y, m + 1, 0))];
    if (l.period === 'last') return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))];
    if (l.period === 'year') return [`${y}-01-01`, `${y}-12-31`];
    if (l.period === 'custom') return [l.from || '0000-01-01', l.to || '9999-12-31'];
    return ['0000-01-01', '9999-12-31'];
  },
  inRange(l, d) { const [a, b] = this.range(l); return d >= a && d <= b; },
  D(iso) { return iso ? SheetFx.readDate(iso) : null; },
  periodLabel(l) { return l.period === 'custom' ? `${l.from || '…'} to ${l.to || '…'}` : (this.PERIODS.find(([k]) => k === l.period) || [, ''])[1]; },
  // Each source: label, scope ('personal' | 'business'), dated?, columns [heading, format], rows(link, bizId) → [{ id, vals }], open(id, bizId).
  SOURCES: {
    transactions: { label: 'Transactions', scope: 'personal', dated: true, cols: [['Date', 'date'], ['Description'], ['Category'], ['Type'], ['Account'], ['Amount', 'currency']],
      rows(l) { const cat = String(l.cat || '').trim().toLowerCase();
        return Store.state.transactions.filter((t) => SheetLinks.inRange(l, t.date) && (l.kind === 'spend' ? Money.spend(t) !== 0 : l.kind === 'earn' ? Money.earn(t) !== 0 : true) && (!cat || String(t.category || '').toLowerCase() === cat))
          .sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt || 0) - (b.createdAt || 0))
          .map((t) => ({ id: t.id, vals: [SheetLinks.D(t.date), t.description || '', t.category || '', KINDS[Money.kind(t)]?.label || '', Accounts.get(Accounts.idOf(t))?.name || '', round2((KINDS[Money.kind(t)]?.dir || 0) < 0 ? -t.amount : t.amount)] })); },
      open(id) { if (!Store.state.transactions.some((t) => t.id === id)) return toast('That record no longer exists.'); Nav.go('activity'); UI.editEntry(id); } },
    accounts: { label: 'Accounts, cards and loans', scope: 'personal', cols: [['Account'], ['Type'], ['Balance', 'currency'], ['Money I have or owe']],
      rows() { return Accounts.list().map((a) => ({ id: a.id, vals: [a.name, (ACCOUNT_TYPES[a.type] || ACCOUNT_TYPES.other).label || a.type, Accounts.balance(a), Accounts.owes(a) ? 'Owe' : a.notMine ? 'Not mine' : 'Have'] })); },
      open(id) { const a = Accounts.get(id); if (!a) return toast('That account no longer exists.'); Nav.go('accounts'); UI.accountForm(a); } },
    budgets: { label: 'Budgets (this month)', scope: 'personal', cols: [['Category'], ['Limit', 'currency'], ['Spent', 'currency'], ['Left', 'currency']],
      rows() { const mon = Budgets.month(); return (Store.state.budgets || []).map((b) => { const s = Budgets.stats(b, mon); return { id: b.id, vals: [b.category, s.limit, s.spent, s.left] }; }); },
      open() { Nav.go('plan'); } },
    pockets: { label: 'Savings pockets', scope: 'personal', cols: [['Pocket'], ['Saved', 'currency'], ['Goal', 'currency']],
      rows() { return Pockets.list().filter((p) => !p.archived).map((p) => ({ id: p.id, vals: [p.name, Pockets.balance(p), p.goal ?? p.target ?? null] })); },
      open() { Nav.go('accounts'); } },
    bills: { label: 'Bills', scope: 'personal', cols: [['Bill'], ['Amount', 'currency'], ['Next due', 'date'], ['How often']],
      rows() { return Bills.active().map((b) => ({ id: b.id, vals: [b.name, b.amount ?? null, SheetLinks.D(b.nextDue), b.freq || b.every || ''] })); },
      open(id) { const b = Bills.list().find((x) => x.id === id); if (!b) return toast('That bill no longer exists.'); Nav.go('plan'); UI.billForm(b); } },
    investments: { label: 'Investments', scope: 'personal', cols: [['Investment'], ['Invested', 'currency'], ['Value now', 'currency'], ['Gain', 'currency']],
      rows() { return Invest.active().map((h) => { const c = Invest.calc(h); return { id: h.id, vals: [h.name, c.invested, round2(c.value), round2(c.gain)] }; }); },
      open() { Nav.go('own'); } },
    assets: { label: 'Things I own', scope: 'personal', cols: [['Asset'], ['Value', 'currency']],
      rows() { return Assets.active().map((a) => ({ id: a.id, vals: [a.name, Assets.value(a)] })); },
      open() { Nav.go('own'); } },
    sales: { label: 'Sales and invoices', scope: 'business', dated: true, cols: [['Date', 'date'], ['No.'], ['Customer'], ['Total', 'currency'], ['Paid', 'currency'], ['Still owed', 'currency'], ['Status']],
      rows(l, biz) { return Biz.of('bizSales', biz).filter((s) => s.status !== 'void' && SheetLinks.inRange(l, s.date) && (l.kind !== 'unpaid' || Biz.dueOn(s) > 0)).sort((a, b) => a.date.localeCompare(b.date)).map((s) => ({ id: s.id, vals: [SheetLinks.D(s.date), s.no, Biz.find('bizCustomers', s.customerId)?.name || 'Walk-in', s.total, Biz.paidOn(s), Biz.dueOn(s), Biz.dueOn(s) > 0 ? 'Unpaid' : 'Paid'] })); },
      open(id, biz) { SheetLinks.goBiz(biz, 'invoices', () => UI.bizViewSale?.(id)); } },
    expenses: { label: 'Business expenses', scope: 'business', dated: true, cols: [['Date', 'date'], ['Category'], ['Paid to'], ['Amount', 'currency']],
      rows(l, biz) { const cat = String(l.cat || '').trim().toLowerCase(); return Biz.of('bizExpenses', biz).filter((e) => SheetLinks.inRange(l, e.date) && (!cat || String(e.category || '').toLowerCase() === cat)).sort((a, b) => a.date.localeCompare(b.date)).map((e) => ({ id: e.id, vals: [SheetLinks.D(e.date), e.category || '', e.vendor || '', e.amount] })); },
      open(id, biz) { SheetLinks.goBiz(biz, 'expenses'); } },
    products: { label: 'Products and stock', scope: 'business', cols: [['Product'], ['Price', 'currency'], ['Cost', 'currency'], ['In stock', 'number0'], ['Stock value', 'currency']],
      rows(l, biz) { return Biz.of('bizItems', biz).filter((i) => !i.archived).map((i) => { const st = Biz.stockOf(i.id); return { id: i.id, vals: [i.name, i.price ?? null, st.avg || i.cost || null, st.qty, round2(st.value)] }; }); },
      open(id, biz) { SheetLinks.goBiz(biz, 'products', () => { const x = Biz.find('bizItems', id); if (x) UI.bizItemForm?.(x); }); } },
    customers: { label: 'Customers', scope: 'business', cols: [['Customer'], ['Phone'], ['Still owes', 'currency']],
      rows(l, biz) { const sales = Biz.of('bizSales', biz); return Biz.of('bizCustomers', biz).map((c) => ({ id: c.id, vals: [c.name, c.phone || '', round2(sales.filter((s) => s.customerId === c.id).reduce((a, s) => a + Biz.dueOn(s), 0))] })); },
      open(id, biz) { SheetLinks.goBiz(biz, 'customers', () => { const x = Biz.find('bizCustomers', id); if (x) UI.bizCustomerForm?.(x); }); } },
  },
  goBiz(biz, tab, then) { if (!Biz.get(biz)) return toast('That business no longer exists.'); Biz.setCurrent(biz); UI.bizTab = tab; Nav.go('business'); UI.renderBiz(); then?.(); },
  /** Which sources a sheet may use. */
  allowed(sheet) {
    if (sheet.ws === 'personal' || sheet.ws === 'general') return Sheets.staff() ? [] : Object.keys(this.SOURCES).filter((k) => this.SOURCES[k].scope === 'personal');
    if (!Biz.get(sheet.ws)) return [];
    const st = Sheets.staff(); if (st && (st.bizId !== sheet.ws || !Biz.can('reports'))) return [];
    return Object.keys(this.SOURCES).filter((k) => this.SOURCES[k].scope === 'business');
  },
  /** Cells for one linked table: Map key → { v, fmt, link }. */
  build(sheet, tab, l) {
    const src = this.SOURCES[l.src], out = new Map(); if (!src) return out;
    const ok = this.allowed(sheet).includes(l.src), rows = ok ? src.rows(l, sheet.ws) : [];
    const fmtOf = (f) => (f === 'number0' ? { n: 'number', d: 0 } : f ? { n: f } : undefined);
    src.cols.forEach(([h], j) => out.set(SheetFx.key(l.c + j, l.r), { v: h, fmt: { b: true, bg: '#e0f2fe' }, link: { t: l.id, head: true } }));
    if (!ok) { out.set(SheetFx.key(l.c, l.r + 1), { v: 'This sheet can’t show that data here.', link: { t: l.id } }); return out; }
    rows.forEach((row, i) => row.vals.forEach((v, j) => out.set(SheetFx.key(l.c + j, l.r + 1 + i), { v: v === '' ? null : v, fmt: fmtOf(src.cols[j][1]), link: { t: l.id, id: row.id } })));
    if (!rows.length) out.set(SheetFx.key(l.c, l.r + 1), { v: 'Nothing yet', fmt: { i: true, color: '#78716c' }, link: { t: l.id } });
    return out;
  },
  /** Every linked cell on a tab, plus the typed cells a table now covers (it can grow as records are added). */
  overlay(sheet, tab) {
    const m = new Map(), covered = [];
    for (const l of tab.links || []) for (const [k, cell] of this.build(sheet, tab, l)) { if (m.has(k)) continue; m.set(k, cell); if ((tab.cells[k]?.v ?? '') !== '') covered.push(k); }
    m.covered = covered; return m;
  },
  /** TIFFO("spent", "Food", "2026-11") and friends. */
  figure(sheet, args) {
    const [what0, a, b] = args, what = String(what0 || '').toLowerCase().trim(), X = SheetFx;
    const month = (v) => { if (v === undefined || v === null || v === '') return toISODate(new Date()).slice(0, 7); if (typeof v === 'number') { const d = X.fromSerial(v); return `${d.y}-${String(d.m).padStart(2, '0')}`; } const m = /^(\d{4})-(\d{1,2})/.exec(String(v)); if (!m) throw X.err('#VALUE!', 'Give the month like "2026-11".'); return `${m[1]}-${m[2].padStart(2, '0')}`; };
    const biz = sheet.ws !== 'personal' && sheet.ws !== 'general' ? sheet.ws : null;
    const PERSONAL = ['spent', 'earned', 'balance', 'budget', 'left'], BUSINESS = ['sales', 'expenses', 'cash', 'owed'];
    if (!PERSONAL.includes(what) && !BUSINESS.includes(what)) throw X.err('#VALUE!', `TIFFO() knows: ${[...PERSONAL, ...BUSINESS].join(', ')}.`);
    if (biz && PERSONAL.includes(what)) throw X.err('#REF!', 'This is a business sheet; it can only use business figures (sales, expenses, cash, owed).');
    if (!biz && BUSINESS.includes(what)) throw X.err('#REF!', 'Business figures only work in a sheet that belongs to that business.');
    if (biz) { const st = Sheets.staff(); if (st && (st.bizId !== biz || !Biz.can('reports'))) throw X.err('#REF!', 'Your role can’t see the business’s figures.'); }
    else if (Sheets.staff()) throw X.err('#REF!', 'Staff mode can’t see personal figures.');
    const cat = (v) => String(v ?? '').trim().toLowerCase();
    if (what === 'spent' || what === 'earned') { const ym = month(b), c = cat(a); return round2(Store.state.transactions.filter((t) => t.date.startsWith(ym) && (!c || cat(t.category) === c)).reduce((x, t) => x + (what === 'spent' ? Money.spend(t) : Money.earn(t)), 0)); }
    if (what === 'balance') { if (a === undefined || a === null || a === '') return Accounts.total(); const acc = Accounts.list().find((x) => cat(x.name) === cat(a)); if (!acc) throw X.err('#N/A', `There’s no account called “${a}”.`); return Accounts.balance(acc); }
    if (what === 'budget' || what === 'left') { const bd = (Store.state.budgets || []).find((x) => cat(x.category) === cat(a)); if (!bd) throw X.err('#N/A', `There’s no budget for “${a ?? ''}”.`); const s = Budgets.stats(bd); return what === 'budget' ? s.limit : s.left; }
    if (what === 'sales') { const ym = month(a); return round2(Biz.of('bizSales', biz).filter((s) => s.status !== 'void' && s.date.startsWith(ym)).reduce((x, s) => x + s.total, 0)); }
    if (what === 'expenses') { const ym = month(b), c = cat(a); return round2(Biz.of('bizExpenses', biz).filter((e) => e.date.startsWith(ym) && (!c || cat(e.category) === c)).reduce((x, e) => x + e.amount, 0)); }
    if (what === 'cash') return round2(Biz.accounts(biz).reduce((x, acc) => x + Biz.balance(acc), 0));
    if (what === 'owed') return round2(Biz.of('bizSales', biz).reduce((x, s) => x + Biz.dueOn(s), 0));
  },
};

const SheetLinksUI = {
  shOverlay(tab) { const s = this.shSheet(); if (!s) return null; (this._shOv ||= new Map()); if (!this._shOv.has(tab.id)) this._shOv.set(tab.id, SheetLinks.overlay(s, tab)); return this._shOv.get(tab.id); },
  /** What's in a cell, linked data first. */
  shCellAt(tab, k) { return this.shOverlay(tab)?.get(k) || tab.cells[k]; },
  shLinkOf(tab, cell) { return cell?.link ? (tab.links || []).find((l) => l.id === cell.link.t) : null; },
  shLinkForm(l = null) {
    const s = this.shSheet(), tab = this.shTab(), ok = SheetLinks.allowed(s);
    if (!ok.length) return toast(Sheets.staff() ? 'Your role can’t show Tiffo records in a sheet.' : 'This sheet’s business no longer exists.');
    const at = l ? { c: l.c, r: l.r } : { c: Math.min(this.sh.sel.c, this.sh.sel.c2), r: Math.min(this.sh.sel.r, this.sh.sel.r2) };
    this.form({ title: l ? 'Linked Tiffo data' : 'Show Tiffo records here', sub: `A read-only table at ${SheetFx.key(at.c, at.r)} that updates when your records change. Editing the sheet never changes a record.`, fields: [
      { id: 'src', label: 'Show', type: 'select', value: l?.src || ok[0], options: ok.map((k) => [k, SheetLinks.SOURCES[k].label]) },
      { id: 'period', label: 'Dates (for transactions, sales and expenses)', type: 'select', value: l?.period || 'month', options: SheetLinks.PERIODS },
      { id: 'from', label: 'From', type: 'date', value: l?.from || '', advanced: true }, { id: 'to', label: 'To', type: 'date', value: l?.to || '', advanced: true },
      { id: 'kind', label: 'Only', type: 'select', value: l?.kind || '', options: [['', 'Everything'], ['spend', 'Spending (transactions)'], ['earn', 'Income (transactions)'], ['unpaid', 'Unpaid (sales)']], advanced: true },
      { id: 'cat', label: 'Only this category', value: l?.cat || '', placeholder: 'e.g. Food', advanced: true }],
      save: l ? 'Save' : 'Insert',
      danger: l ? { label: 'Remove this table', fn: () => { this.shDo(() => { tab.links = tab.links.filter((x) => x.id !== l.id); }); this._shOv = null; this.shDirty(); this.shDrawGrid(); this.shSyncBar(); toast('Linked table removed. Your records are untouched.', { action: { label: 'Undo', fn: () => this.shUndo() } }); } } : undefined,
      onSave: (v) => {
        if (!ok.includes(v.src)) return 'Pick something to show.';
        if (v.period === 'custom' && v.from && v.to && v.from > v.to) return '“From” is after “To”.';
        const def = { id: l?.id || uid(), src: v.src, c: at.c, r: at.r, period: v.period, from: v.from || '', to: v.to || '', kind: v.kind || '', cat: String(v.cat || '').trim().slice(0, 40) };
        const cells = SheetLinks.build(s, tab, def), others = new Map(); for (const x of tab.links || []) if (x.id !== def.id) for (const [k] of SheetLinks.build(s, tab, x)) others.set(k, 1);
        const typed = [...cells.keys()].filter((k) => (tab.cells[k]?.v ?? '') !== ''), clash = [...cells.keys()].some((k) => others.has(k));
        if (clash) return 'That would overlap another linked table. Pick an empty spot.';
        if (typed.length) return `There are typed cells in the way (${typed.slice(0, 3).join(', ')}${typed.length > 3 ? '…' : ''}). Pick an empty spot, or move them first.`;
        this.shDo(() => { tab.links = [...(tab.links || []).filter((x) => x.id !== def.id), def]; const w = SheetLinks.SOURCES[def.src].cols.length; if (def.c + w >= tab.cols) tab.cols = Math.min(SheetFx.MAX_COLS, def.c + w + 2); });
        this._shOv = null; this.shDirty(); this.shDrawGrid(); this.shSyncBar();
      } });
  },
  shOpenLink() {
    const tab = this.shTab(), { c, r } = this.sh.sel, cell = this.shCellAt(tab, SheetFx.key(c, r)), l = this.shLinkOf(tab, cell);
    if (!l || !cell.link.id) return; SheetLinks.SOURCES[l.src]?.open(cell.link.id, this.shSheet().ws);
  },
};
