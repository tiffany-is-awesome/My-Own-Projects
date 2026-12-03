/* =========================================================================
   SHEETS — Excel files (.xlsx). Read and written here, without an outside
   library: an .xlsx file is a zip of XML files. Reading uses the browser's
   own unzip (DecompressionStream); writing stores the files uncompressed.
   Values, formulas Tiffo understands, dates and bold come across; other
   formatting, charts and merged cells don't, and the preview says so.
   ========================================================================= */
const SheetXlsx = {
  CRC: (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })(),
  crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = this.CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; },
  /** A zip with stored (uncompressed) files. */
  zip(files) {
    const enc = new TextEncoder(), parts = [], central = []; let off = 0;
    for (const [name, text] of files) {
      const nb = enc.encode(name), data = enc.encode(text), crc = this.crc32(data), h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nb.length, true);
      parts.push(new Uint8Array(h.buffer), nb, data);
      const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nb.length, true); c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), nb); off += 30 + nb.length + data.length;
    }
    const cl = central.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cl, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  },
  async unzip(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(buf); let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('This isn’t a valid .xlsx file.');
    const n = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true); const out = new Map(), dec = new TextDecoder();
    for (let i = 0; i < n; i++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('This .xlsx file is damaged.');
      const method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
      if (!/^(\[Content_Types\]\.xml|xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|styles\.xml|worksheets\/[^/]+\.xml))$/.test(name)) { out.set(name, null); continue; }
      const start = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true), raw = u8.subarray(start, start + size);
      if (method === 0) out.set(name, dec.decode(raw));
      else if (method === 8) { if (typeof DecompressionStream === 'undefined') throw new Error('This browser can’t open .xlsx files. Save it as CSV in Excel, or update your browser.'); const s = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')); out.set(name, await new Response(s).text()); }
      else throw new Error('This .xlsx file uses a kind of compression Tiffo can’t read.');
    }
    return out;
  },
  /** Read a workbook: [{ name, cells: { A1: { v, fmt } } }] plus honest warnings. */
  async read(file) {
    if (file.size > 10e6) throw new Error('That file is over 10 MB. Split it into smaller files first.');
    const files = await this.unzip(await file.arrayBuffer()), xml = (n) => (files.get(n) ? new DOMParser().parseFromString(files.get(n), 'application/xml') : null), warn = new Set();
    const wb = xml('xl/workbook.xml'); if (!wb) throw new Error('This isn’t an Excel workbook.');
    const rels = xml('xl/_rels/workbook.xml.rels'), target = {}; for (const r of rels?.getElementsByTagName('Relationship') || []) target[r.getAttribute('Id')] = r.getAttribute('Target');
    const ss = [...(xml('xl/sharedStrings.xml')?.getElementsByTagName('si') || [])].map((si) => [...si.getElementsByTagName('t')].map((t) => t.textContent).join(''));
    const st = xml('xl/styles.xml'), custom = {}; for (const f of st?.getElementsByTagName('numFmt') || []) custom[f.getAttribute('numFmtId')] = f.getAttribute('formatCode') || '';
    const xfs = [...(st?.getElementsByTagName('cellXfs')[0]?.getElementsByTagName('xf') || [])], fonts = [...(st?.getElementsByTagName('fonts')[0]?.getElementsByTagName('font') || [])];
    const styleOf = (s) => { const x = xfs[+s]; if (!x) return {}; const id = x.getAttribute('numFmtId'), code = custom[id] || ''; const f = {};
      if ((+id >= 14 && +id <= 17) || +id === 22 || (code && /[dmy]/i.test(code.replace(/"[^"]*"|\[[^\]]*\]/g, '')) && !/^[#0.,%\s]*$/.test(code))) f.n = /h|s/i.test(code.replace(/"[^"]*"/g, '')) && !/[dy]/i.test(code) ? 'time' : 'date';
      else if (+id === 9 || +id === 10 || /%/.test(code)) f.n = 'percent'; else if ([5, 6, 7, 8, 44].includes(+id) || /[₱$€£¥]|\[\$/.test(code)) f.n = 'currency'; else if ([3, 4, 39, 40].includes(+id)) f.n = 'number';
      if (fonts[+x.getAttribute('fontId')]?.getElementsByTagName('b').length) f.b = true; return f; };
    const known = new Set(Object.keys(SheetFx.FUNCS ||= SheetFx.makeFuncs())), out = [];
    for (const s of wb.getElementsByTagName('sheet')) {
      const name = String(s.getAttribute('name') || 'Sheet').replace(/[!']/g, '').slice(0, 40), rid = s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
      const path = 'xl/' + String(target[rid] || '').replace(/^\/?xl\//, '').replace(/^\//, ''), doc = xml(path); if (!doc) { warn.add(`The sheet “${name}” couldn’t be read.`); continue; }
      if (doc.getElementsByTagName('mergeCell').length) warn.add('Merged cells come in as separate cells.');
      if (doc.getElementsByTagName('drawing').length) warn.add('Charts and pictures aren’t imported.');
      const cells = {}; let n = 0;
      for (const c of doc.getElementsByTagName('c')) {
        const ref = c.getAttribute('r'), p = ref && SheetFx.parseKey(ref); if (!p) continue;
        if (p.r >= SheetFx.MAX_ROWS || p.c >= SheetFx.MAX_COLS) { warn.add(`Only the first ${SheetFx.MAX_ROWS.toLocaleString()} rows and ${SheetFx.MAX_COLS} columns of a sheet are imported.`); continue; }
        const t = c.getAttribute('t'), f = c.getElementsByTagName('f')[0]?.textContent, v = c.getElementsByTagName('v')[0]?.textContent, fmt = styleOf(c.getAttribute('s'));
        let raw = null;
        if (f) { let ok = false; try { const fs = f.match(/[A-Z][A-Z0-9.]*(?=\s*\()/gi) || []; SheetFx.parse(f); ok = fs.every((x) => known.has(x.toUpperCase())) && !/\[|\bINDIRECT\b|_xlfn\./i.test(f); } catch (e) {} if (ok) raw = '=' + f; else warn.add('Some formulas use functions Tiffo doesn’t have; their last calculated values were kept instead.'); }
        if (raw === null) {
          if (t === 's') raw = ss[+v] ?? ''; else if (t === 'inlineStr') raw = [...c.getElementsByTagName('t')].map((x) => x.textContent).join(''); else if (t === 'b') raw = v === '1' ? 'TRUE' : 'FALSE'; else if (t === 'e') raw = "'" + (v || '#ERROR!'); else if (t === 'str') raw = v ?? ''; else raw = v ?? '';
          if ((t === 's' || t === 'inlineStr' || t === 'str') && /^[=']/.test(raw)) raw = "'" + raw;
          else if (raw !== '' && !t && fmt.n !== 'date' && fmt.n !== 'time' && !/^-?\d/.test(raw)) raw = "'" + raw;
        }
        if (raw === '' && !Object.keys(fmt).length) continue;
        cells[ref] = { v: raw, ...(Object.keys(fmt).length ? { fmt } : {}) }; n++;
      }
      out.push({ name, cells, n });
    }
    if (!out.length) throw new Error('No sheets were found in that file.');
    if (st && st.getElementsByTagName('fill').length > 2) warn.add('Colours, borders and column widths aren’t imported; values, formulas, dates and bold are.');
    return { tabs: out, warn: [...warn] };
  },
  esc(s) { return String(s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ''); },
  /** Write a spreadsheet as .xlsx. Linked Tiffo data and TIFFO() become plain values. */
  write(sheet, book, overlayOf) {
    const known = new Set(Object.keys(SheetFx.FUNCS ||= SheetFx.makeFuncs())); known.delete('TIFFO');
    const sheetsXml = sheet.tabs.map((tab, i) => {
      const ov = overlayOf(tab), keys = new Set([...Object.keys(tab.cells), ...(ov ? ov.keys() : [])]), rows = new Map();
      for (const k of keys) { const p = SheetFx.parseKey(k); if (!p) continue; if (!rows.has(p.r)) rows.set(p.r, []); rows.get(p.r).push(p.c); }
      const body = [...rows.keys()].sort((a, b) => a - b).map((r) => `<row r="${r + 1}">${rows.get(r).sort((a, b) => a - b).map((c) => {
        const k = SheetFx.key(c, r), cell = ov?.get(k) || tab.cells[k], v = book.value(tab, c, r), f = cell?.fmt || {};
        const s = f.n === 'date' ? (f.b ? 4 : 1) : f.n === 'time' ? 5 : f.n === 'percent' ? 6 : f.n === 'currency' || f.n === 'accounting' || f.n === 'number' ? (f.b ? 7 : 3) : f.b ? 2 : 0, sa = s ? ` s="${s}"` : '';
        const formula = !cell?.link && typeof cell?.v === 'string' && cell.v[0] === '=' && (cell.v.match(/[A-Z][A-Z0-9.]*(?=\s*\()/gi) || []).every((x) => known.has(x.toUpperCase())) ? `<f>${this.esc(cell.v.slice(1))}</f>` : '';
        if (v === null) return formula ? `<c r="${k}"${sa}>${formula}</c>` : `<c r="${k}"${sa}/>`;
        if (SheetFx.isErr(v)) return `<c r="${k}" t="e"${sa}>${formula}<v>${this.esc(v.err)}</v></c>`;
        if (typeof v === 'number') return `<c r="${k}"${sa}>${formula}<v>${v}</v></c>`;
        if (typeof v === 'boolean') return `<c r="${k}" t="b"${sa}>${formula}<v>${v ? 1 : 0}</v></c>`;
        return formula ? `<c r="${k}" t="str"${sa}>${formula}<v>${this.esc(v)}</v></c>` : `<c r="${k}" t="inlineStr"${sa}><is><t xml:space="preserve">${this.esc(v)}</t></is></c>`;
      }).join('')}</row>`).join('');
      const cols = Object.entries(tab.colW || {}).map(([c, w]) => `<col min="${+c + 1}" max="${+c + 1}" width="${(w / 7).toFixed(2)}" customWidth="1"/>`).join('');
      const pane = tab.freezeR || tab.freezeC ? `<sheetViews><sheetView workbookViewId="0"><pane ${tab.freezeC ? `xSplit="${tab.freezeC}" ` : ''}${tab.freezeR ? `ySplit="${tab.freezeR}" ` : ''}topLeftCell="${SheetFx.key(tab.freezeC, tab.freezeR)}" activePane="bottomRight" state="frozen"/></sheetView></sheetViews>` : '';
      return [`xl/worksheets/sheet${i + 1}.xml`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${pane}${cols ? `<cols>${cols}</cols>` : ''}<sheetData>${body}</sheetData></worksheet>`];
    });
    const names = sheet.tabs.map((t, i) => `<sheet name="${this.esc(t.name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('');
    return this.zip([
      ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheet.tabs.map((t, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
      ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names}</sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheet.tabs.map((t, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheet.tabs.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="mmm d, yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="8"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/><xf numFmtId="18" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="10" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="4" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/></cellXfs></styleSheet>'],
      ...sheetsXml,
    ]);
  },
};

/* =========================================================================
   SHEETS — templates. Starting points only: their “spent”, “sales” and
   linked tables read your records; nothing here records money.
   ========================================================================= */
const SheetTemplates = {
  /** Build a tab from rows: strings starting with = are formulas. */
  tab(name, rows, { w = {}, fmt = {}, bold = [0], freeze = 1, links = [] } = {}) {
    const t = Sheets.blankTab(name);
    rows.forEach((row, r) => row.forEach((v, c) => { if (v === null || v === undefined || v === '') return; const k = SheetFx.key(c, r), f = { ...(fmt[SheetFx.col(c)] && r > 0 ? fmt[SheetFx.col(c)] : {}), ...(bold.includes(r) ? { b: true } : {}) }; t.cells[k] = { v: String(v), ...(Object.keys(f).length ? { fmt: f } : {}) }; }));
    t.colW = Object.fromEntries(Object.entries(w).map(([c, px]) => [SheetFx.colNum(c), px])); t.freezeR = freeze; t.links = links.map((l) => ({ id: uid(), period: 'month', from: '', to: '', kind: '', cat: '', ...l })); return t;
  },
  money: { n: 'currency' },
  LIST: [
    { id: 'budget', group: 'Personal', label: 'Monthly budget', scope: 'personal', build() { const cats = ['Food', 'Transport', 'Bills', 'Load and internet', 'Fun']; const S = SheetTemplates; return [S.tab('Budget', [['Category', 'Budget', 'Spent (from Tiffo)', 'Left'], ...cats.map((c, i) => [c, '', `=TIFFO("spent",A${i + 2})`, `=B${i + 2}-C${i + 2}`]), ['Total', `=SUM(B2:B${cats.length + 1})`, `=SUM(C2:C${cats.length + 1})`, `=SUM(D2:D${cats.length + 1})`]], { w: { A: 160, B: 110, C: 150, D: 110 }, fmt: { B: S.money, C: S.money, D: S.money }, bold: [0, cats.length + 1] })]; } },
    { id: 'annual', group: 'Personal', label: 'Annual budget', scope: 'personal', build() { const S = SheetTemplates, y = new Date().getFullYear(), m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; return [S.tab(`Budget ${y}`, [['Month', 'Budget', 'Spent (from Tiffo)', 'Earned (from Tiffo)', 'Left'], ...m.map((x, i) => [x, '', `=TIFFO("spent","","${y}-${String(i + 1).padStart(2, '0')}")`, `=TIFFO("earned","","${y}-${String(i + 1).padStart(2, '0')}")`, `=B${i + 2}-C${i + 2}`]), ['Total', '=SUM(B2:B13)', '=SUM(C2:C13)', '=SUM(D2:D13)', '=SUM(E2:E13)']], { w: { A: 90, B: 110, C: 150, D: 160, E: 110 }, fmt: { B: S.money, C: S.money, D: S.money, E: S.money }, bold: [0, 13] })]; } },
    { id: 'household', group: 'Personal', label: 'Household expense tracker', scope: 'personal', build() { const S = SheetTemplates; return [S.tab('Expenses', [[], [], [], [], [], [], [], [], ['', '', '', '', '', '', '', 'Category', 'Spent this month'], ...['Food', 'Transport', 'Bills', 'Household'].map((c, i) => ['', '', '', '', '', '', '', c, `=TIFFO("spent",H${i + 10})`])], { w: { B: 160, H: 130, I: 130 }, fmt: { I: S.money }, bold: [8], freeze: 1, links: [{ src: 'transactions', c: 0, r: 0, kind: 'spend' }] })]; } },
    { id: 'savings', group: 'Personal', label: 'Savings planner', scope: 'personal', build() { const S = SheetTemplates; return [S.tab('Savings', [['Goal', 'Target', 'Saved so far', 'Save each month', 'Months to go'], ['Emergency fund', '30000', '5000', '2500', '=IF(D2>0,ROUNDUP(MAX(B2-C2,0)/D2,0),"")'], ['', '', '', '', '=IF(D3>0,ROUNDUP(MAX(B3-C3,0)/D3,0),"")'], ['', '', '', '', '=IF(D4>0,ROUNDUP(MAX(B4-C4,0)/D4,0),"")']], { w: { A: 160, B: 110, C: 120, D: 130, E: 110 }, fmt: { B: S.money, C: S.money, D: S.money } })]; } },
    { id: 'debt', group: 'Personal', label: 'Debt repayment planner', scope: 'personal', build() { const S = SheetTemplates; return [S.tab('Debts', [['Debt', 'Balance', 'Interest a year', 'Monthly payment', 'Months to pay', 'Total interest'], ['Credit card', '20000', '36%', '2000', '=IFERROR(ROUNDUP(NPER(C2/12,-D2,B2),0),"Never: pay more")', '=IFERROR(ROUND(D2*NPER(C2/12,-D2,B2)-B2,2),"")'], ['', '', '', '', '', ''], ['Total', '=SUM(B2:B3)', '', '=SUM(D2:D3)', '', '=SUM(F2:F3)']], { w: { A: 140, B: 110, C: 120, D: 130, E: 140, F: 120 }, fmt: { B: S.money, C: { n: 'percent' }, D: S.money, F: S.money }, bold: [0, 3] })]; } },
    { id: 'subs', group: 'Personal', label: 'Subscription tracker', scope: 'personal', build() { const S = SheetTemplates; return [S.tab('Subscriptions', [['Service', 'Monthly cost', 'Renews on', 'Yearly cost'], ['Streaming', '549', '', '=B2*12'], ['Cloud storage', '149', '', '=B3*12'], ['', '', '', '=B4*12'], ['Total', '=SUM(B2:B4)', '', '=SUM(D2:D4)']], { w: { A: 150, B: 120, C: 120, D: 120 }, fmt: { B: S.money, C: { n: 'date' }, D: S.money }, bold: [0, 4] })]; } },
    { id: 'allowance', group: 'Personal', label: 'Allowance tracker', scope: 'personal', build() { const S = SheetTemplates; return [S.tab('Allowance', [['Date', 'Given to', 'Amount', 'Note'], ['', '', '', ''], ['Total', '', '=SUM(C2:C200)', '']], { w: { A: 110, B: 140, C: 110, D: 200 }, fmt: { A: { n: 'date' }, C: S.money }, bold: [0, 2] })]; } },
    { id: 'sales', group: 'Small business', label: 'Sales tracker', scope: 'business', build() { const S = SheetTemplates; return [S.tab('Sales', [[], [], ['', '', '', '', '', '', '', '', 'This month', '=TIFFO("sales")'], ['', '', '', '', '', '', '', '', 'Still owed to you', '=TIFFO("owed")']], { w: { C: 150, I: 140, J: 120 }, fmt: { J: S.money }, bold: [], links: [{ src: 'sales', c: 0, r: 0 }] })]; } },
    { id: 'inventory', group: 'Small business', label: 'Inventory planner', scope: 'business', build() { const S = SheetTemplates, rows = [[...Array(6).fill(''), 'Reorder when below', 'Order this many']]; for (let r = 2; r <= 60; r++) rows.push([...Array(6).fill(''), '', `=IF(OR(A${r}="",G${r}=""),"",IF(D${r}<G${r},G${r}*2-D${r},0))`]); return [S.tab('Stock', rows, { w: { A: 150, G: 150, H: 140 }, links: [{ src: 'products', c: 0, r: 0 }] })]; } },
    { id: 'cost', group: 'Small business', label: 'Product cost calculator', scope: 'general', build() { const S = SheetTemplates; return [S.tab('Cost', [['Ingredient or part', 'Quantity', 'Cost each', 'Cost'], ['Flour (kg)', '0.5', '60', '=B2*C2'], ['Sugar (kg)', '0.1', '80', '=B3*C3'], ['Packaging', '1', '3', '=B4*C4'], ['', '', '', '=B5*C5'], ['Cost per item', '', '', '=SUM(D2:D5)'], ['Selling price', '', '', '50'], ['Profit per item', '', '', '=D7-D6'], ['Margin', '', '', '=IFERROR(D8/D7,0)']], { w: { A: 170, B: 90, C: 100, D: 110 }, fmt: { C: S.money, D: S.money }, bold: [0, 5, 7] }), ].map((t) => { t.cells.D9.fmt = { n: 'percent', b: true }; return t; }); } },
    { id: 'profit', group: 'Small business', label: 'Profit calculator', scope: 'business', build() { const S = SheetTemplates; return [S.tab('Profit', [['This month', 'Amount'], ['Sales (from Tiffo)', '=TIFFO("sales")'], ['Expenses (from Tiffo)', '=TIFFO("expenses")'], ['Profit', '=B2-B3'], ['Margin', '=IFERROR(B4/B2,0)']], { w: { A: 180, B: 130 }, fmt: { B: S.money }, bold: [0, 3] })].map((t) => { t.cells.B5.fmt = { n: 'percent' }; return t; }); } },
    { id: 'orders', group: 'Small business', label: 'Order tracker', scope: 'general', build() { const S = SheetTemplates; return [S.tab('Orders', [['Order', 'Customer', 'Date', 'Status', 'Amount'], ['', '', '', 'New', ''], ['Total', '', '', '', '=SUM(E2:E300)']], { w: { A: 90, B: 160, C: 110, D: 110, E: 110 }, fmt: { C: { n: 'date' }, E: S.money }, bold: [0, 2] })]; } },
    { id: 'custpay', group: 'Small business', label: 'Customer payment tracker', scope: 'business', build() { const S = SheetTemplates; return [S.tab('Customers', [[], ['', '', '', '', 'Total owed', '=TIFFO("owed")']], { w: { A: 170, E: 120, F: 120 }, fmt: { F: S.money }, bold: [], links: [{ src: 'customers', c: 0, r: 0 }] })]; } },
    { id: 'supppay', group: 'Small business', label: 'Supplier payment tracker', scope: 'general', build() { const S = SheetTemplates; return [S.tab('Suppliers', [['Supplier', 'Bill', 'Due', 'Amount', 'Paid', 'Balance'], ['', '', '', '', '', '=D2-E2'], ['Total', '', '', '=SUM(D2:D200)', '=SUM(E2:E200)', '=SUM(F2:F200)']], { w: { A: 150, B: 100, C: 110, D: 110, E: 110, F: 110 }, fmt: { C: { n: 'date' }, D: S.money, E: S.money, F: S.money }, bold: [0, 2] })]; } },
    { id: 'bizbudget', group: 'Small business', label: 'Monthly business budget', scope: 'business', build() { const S = SheetTemplates, cats = ['Ingredients', 'Rent', 'Wages', 'Utilities', 'Marketing']; return [S.tab('Budget', [['Category', 'Budget', 'Spent (from Tiffo)', 'Left'], ...cats.map((c, i) => [c, '', `=TIFFO("expenses",A${i + 2})`, `=B${i + 2}-C${i + 2}`]), ['Total', `=SUM(B2:B${cats.length + 1})`, `=SUM(C2:C${cats.length + 1})`, `=SUM(D2:D${cats.length + 1})`]], { w: { A: 150, B: 110, C: 150, D: 110 }, fmt: { B: S.money, C: S.money, D: S.money }, bold: [0, cats.length + 1] })]; } },
    { id: 'tasks', group: 'General', label: 'Task planner', scope: 'general', build() { const S = SheetTemplates; return [S.tab('Tasks', [['Task', 'Who', 'Due', 'Status', 'Done'], ['', '', '', 'To do', 'FALSE'], ['Done so far', '', '', '', '=COUNTIF(E2:E200,TRUE)&" of "&COUNTA(A2:A200)']], { w: { A: 220, B: 110, C: 110, D: 100, E: 110 }, fmt: { C: { n: 'date' } }, bold: [0, 2] })]; } },
    { id: 'project', group: 'General', label: 'Project tracker', scope: 'general', build() { const S = SheetTemplates; return [S.tab('Project', [['Step', 'Owner', 'Start', 'End', 'Days', 'Status'], ['', '', '', '', '=IF(OR(C2="",D2=""),"",DAYS(D2,C2))', 'Not started']], { w: { A: 200, B: 110, C: 110, D: 110, E: 70, F: 110 }, fmt: { C: { n: 'date' }, D: { n: 'date' } } })]; } },
    { id: 'checklist', group: 'General', label: 'Simple checklist', scope: 'general', build() { const S = SheetTemplates; return [S.tab('Checklist', [['Done?', 'Item'], ['FALSE', ''], ['FALSE', '']], { w: { A: 70, B: 260 } })]; } },
    { id: 'table', group: 'General', label: 'Custom data table', scope: 'general', build() { const S = SheetTemplates; return [S.tab('Table', [['Column 1', 'Column 2', 'Column 3', 'Column 4']], { w: { A: 130, B: 130, C: 130, D: 130 } })]; } },
  ],
  get(id) { return this.LIST.find((t) => t.id === id); },
  /** A template can go where its data comes from: personal → Personal/General; business → a business; general → anywhere. */
  fits(t, ws) { return t.scope === 'general' || (t.scope === 'personal' ? ws === 'personal' || ws === 'general' : ws !== 'personal' && ws !== 'general'); },
};

const SheetsAdvUI = {
  /* ---------------- filters ---------------- */
  shHidden(tab) {
    const f = tab.filter; if (!f || !Object.keys(f.rules || {}).length) return null;
    if (this._shHid && this._shHidFor === tab) return this._shHid;
    const book = this.shBook(), hid = new Set(), last = Sheets.used(tab, this.shOverlay(tab)).r2;
    for (let r = f.r + 1; r <= last; r++) for (const [c, rule] of Object.entries(f.rules)) {
      const v = book.value(tab, +c, r), cell = this.shCellAt(tab, SheetFx.key(+c, r)), shown = SheetFx.display(v, cell?.fmt || {}, (n, d) => this.shMoney(n, d));
      const ok = rule.type === 'values' ? !rule.hide.includes(shown) : rule.type === 'text' ? shown.toLowerCase().includes(String(rule.q).toLowerCase()) : typeof v === 'number' && { '>': v > rule.n, '<': v < rule.n, '=': v === rule.n, '>=': v >= rule.n, '<=': v <= rule.n }[rule.op];
      if (!ok) { hid.add(r); break; }
    }
    this._shHid = hid; this._shHidFor = tab; return hid;
  },
  shToggleFilter() {
    const tab = this.shTab();
    if (tab.filter) { this.shDo(() => { delete tab.filter; }); this._shHid = null; return toast('Filter removed; every row is showing.'); }
    let { c1, c2, r1 } = this.shSelRange();
    if (c1 === c2) { const has = (c) => (this.shCellAt(tab, SheetFx.key(c, r1))?.v ?? '') !== ''; while (c1 > 0 && has(c1 - 1)) c1--; while (c2 < tab.cols - 1 && has(c2 + 1)) c2++; }
    this.shDo(() => { tab.filter = { r: r1, c1, c2, rules: {} }; });
    toast(`Filter on row ${r1 + 1}: use the ▾ in each heading.`);
  },
  shFilterForm(c) {
    const tab = this.shTab(), f = tab.filter, book = this.shBook(), last = Sheets.used(tab, this.shOverlay(tab)).r2, rule = f.rules[c] || {}, vals = new Map();
    for (let r = f.r + 1; r <= last; r++) { const cell = this.shCellAt(tab, SheetFx.key(c, r)); const s = SheetFx.display(book.value(tab, c, r), cell?.fmt || {}, (n, d) => this.shMoney(n, d)); vals.set(s, (vals.get(s) || 0) + 1); }
    const list = [...vals.keys()].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).slice(0, 40);
    this.form({ title: `Filter ${SheetFx.col(c)}`, sub: vals.size > 40 ? 'Only the first 40 values are listed; use “Contains” or a number rule for the rest.' : '', fields: [
      { id: 'q', label: 'Show rows that contain', value: rule.type === 'text' ? rule.q : '' },
      { id: 'op', label: 'Or a number rule', type: 'select', value: rule.type === 'num' ? rule.op : '', options: [['', 'No number rule'], ['>', 'More than'], ['>=', 'At least'], ['<', 'Less than'], ['<=', 'At most'], ['=', 'Equal to']] },
      { id: 'n', label: 'Number', type: 'number', value: rule.type === 'num' ? rule.n : '' },
      ...list.map((s, i) => ({ id: 'v' + i, label: `${s === '' ? '(empty)' : s}  ·  ${vals.get(s)}`, type: 'checkbox', value: !(rule.type === 'values' && rule.hide.includes(s)) }))],
      save: 'Apply', danger: { label: 'Show everything in this column', fn: () => { this.shDo(() => { delete f.rules[c]; }); this._shHid = null; this.shDrawGrid(); } },
      onSave: (v) => {
        let r = null;
        if (String(v.q || '').trim()) r = { type: 'text', q: String(v.q).trim() };
        else if (v.op && v.n !== '' && v.n !== null && Number.isFinite(+v.n)) r = { type: 'num', op: v.op, n: +v.n };
        else { const hide = list.filter((s, i) => !v['v' + i]); if (hide.length === list.length && list.length) return 'Leave at least one value ticked.'; if (hide.length) r = { type: 'values', hide }; }
        this.shDo(() => { if (r) f.rules[c] = r; else delete f.rules[c]; }); this._shHid = null; this.shDrawGrid();
      } });
  },

  /* ---------------- charts ---------------- */
  shChartForm(ch = null) {
    const tab = this.shTab(), { c1, c2, r1, r2 } = ch ? ch.range : this.shSelRange();
    if (!ch && (r2 - r1 < 1 || (c2 === c1 && r2 - r1 < 1))) return toast('Select the data first: a column of labels and one or more columns of numbers, with headings on top.');
    this.form({ title: ch ? 'Chart' : 'New chart', sub: `From ${SheetFx.key(c1, r1)}:${SheetFx.key(c2, r2)}. It updates when the numbers change.`, fields: [
      { id: 'type', label: 'Kind', type: 'select', value: ch?.type || 'bar', options: [['bar', 'Bar'], ['line', 'Line'], ['area', 'Area'], ['pie', 'Pie (first column of numbers)'], ['doughnut', 'Doughnut']] },
      { id: 'title', label: 'Title', value: ch?.title || '' }],
      save: ch ? 'Save' : 'Add chart', danger: ch ? { label: 'Remove chart', fn: () => { this.shDo(() => { tab.charts = tab.charts.filter((x) => x.id !== ch.id); }); this.shDrawCharts(); } } : undefined,
      onSave: (v) => { this.shDo(() => { const def = { id: ch?.id || uid(), type: v.type, title: String(v.title || '').slice(0, 80), range: { c1, c2, r1, r2 } }; tab.charts = [...(tab.charts || []).filter((x) => x.id !== def.id), def]; }); this.shDrawCharts(); } });
  },
  shChartData(tab, ch) {
    const { c1, c2, r1, r2 } = ch.range, book = this.shBook(), hid = this.shHidden(tab), labels = [], sets = [];
    const head = (c) => SheetFx.str(book.value(tab, c, r1)) || SheetFx.col(c);
    const numCols = []; for (let c = c1 + (c2 > c1 ? 1 : 0); c <= c2; c++) numCols.push(c);
    for (const c of numCols) sets.push({ label: head(c), data: [] });
    for (let r = r1 + 1; r <= r2; r++) { if (hid?.has(r)) continue; const cell = this.shCellAt(tab, SheetFx.key(c1, r)); labels.push(c2 > c1 ? SheetFx.display(book.value(tab, c1, r), cell?.fmt || {}) : String(r + 1)); numCols.forEach((c, i) => { const v = book.value(tab, c, r); sets[i].data.push(typeof v === 'number' ? v : null); }); }
    return { labels, sets };
  },
  shDrawCharts() {
    const box = $('#shCharts'), tab = this.shTab(); if (!box || !tab) return;
    (this._shCharts || []).forEach((c) => { try { c.destroy?.(); } catch (e) {} }); this._shCharts = [];
    const list = tab.charts || []; box.classList.toggle('hidden', !list.length);
    box.innerHTML = list.map((ch) => `<figure class="rounded-xl border border-stone-200 dark:border-stone-700 p-2"><figcaption class="flex justify-between items-center text-sm font-semibold"><span>${escapeHTML(ch.title || 'Chart')}</span><button type="button" data-sh-chart="${ch.id}" class="text-xs underline font-normal">Change</button></figcaption><div style="position:relative;height:220px"><canvas data-sh-canvas="${ch.id}" aria-label="${escapeHTML(ch.title || 'Chart')}" role="img"></canvas></div></figure>`).join('');
    if (typeof Chart === 'undefined') return;
    const COLORS = ['#0d9488', '#f59e0b', '#6366f1', '#ef4444', '#10b981', '#8b5cf6', '#0ea5e9', '#f97316'];
    for (const ch of list) {
      const cv = box.querySelector(`[data-sh-canvas="${ch.id}"]`); if (!cv) continue; const d = this.shChartData(tab, ch), round = ch.type === 'pie' || ch.type === 'doughnut';
      try { this._shCharts.push(new Chart(cv, { type: ch.type === 'area' ? 'line' : ch.type, data: { labels: d.labels, datasets: (round ? d.sets.slice(0, 1) : d.sets).map((s, i) => ({ ...s, backgroundColor: round ? d.labels.map((_, j) => COLORS[j % COLORS.length]) : COLORS[i % COLORS.length] + (ch.type === 'area' ? '55' : ''), borderColor: round ? '#fff' : COLORS[i % COLORS.length], fill: ch.type === 'area', tension: 0.25 })) }, options: { responsive: true, maintainAspectRatio: false, animation: false, plugins: { legend: { display: round || d.sets.length > 1 } } } })); } catch (e) {}
    }
  },

  /* ---------------- Excel files ---------------- */
  async shImportXlsx(file, intoCurrent) {
    let res; try { res = await SheetXlsx.read(file); } catch (e) { return toast(escapeHTML(e.message || 'Couldn’t read that file.')); }
    const s = intoCurrent ? this.shSheet() : null, staff = Sheets.staff(), total = res.tabs.reduce((a, t) => a + t.n, 0);
    const preview = res.tabs.slice(0, 1).map((t) => { const rows = []; for (let r = 0; r < 6; r++) { const row = []; for (let c = 0; c < 6; c++) row.push(t.cells[SheetFx.key(c, r)]?.v ?? ''); rows.push(row); } return rows.map((r) => `<tr>${r.map((v) => `<td class="border border-stone-200 dark:border-stone-700 px-1.5 py-0.5 max-w-[8rem] truncate">${escapeHTML(String(v))}</td>`).join('')}</tr>`).join(''); }).join('');
    this.form({ title: 'Import Excel file', sub: `${file.name} · ${res.tabs.length} sheet${res.tabs.length === 1 ? '' : 's'} (${res.tabs.map((t) => t.name).join(', ').slice(0, 120)}) · ${total.toLocaleString()} cells. Your original file isn’t changed.`, fields: [
      { id: 'pv', type: 'note', html: `<div class="overflow-x-auto"><table class="text-xs">${preview}</table></div><p class="text-xs text-stone-500 mt-1">The first sheet’s top corner.</p>${res.warn.length ? `<ul class="mt-2 text-xs text-amber-800 dark:text-amber-300 list-disc pl-4">${res.warn.map((w) => `<li>${escapeHTML(w)}</li>`).join('')}</ul>` : ''}` },
      ...(s ? [] : [{ id: 'name', label: 'Sheet name', value: file.name.replace(/\.[^.]+$/, '').slice(0, 80) }, { id: 'ws', label: 'Belongs to', type: 'select', value: staff ? staff.bizId : 'personal', options: staff ? [[staff.bizId, Sheets.wsName(staff.bizId)]] : [['personal', 'Personal'], ['general', 'General'], ...Biz.list().map((b) => [b.id, b.name])] }])],
      save: 'Import', onSave: (v) => {
        const tabs = res.tabs.map((t) => { const tab = Sheets.blankTab(t.name || 'Sheet'); tab.cells = t.cells; let mr = 0, mc = 0; for (const k of Object.keys(t.cells)) { const p = SheetFx.parseKey(k); if (p.r > mr) mr = p.r; if (p.c > mc) mc = p.c; } tab.rows = Math.min(SheetFx.MAX_ROWS, Math.max(100, mr + 20)); tab.cols = Math.min(SheetFx.MAX_COLS, Math.max(26, mc + 3)); return tab; });
        if (s) { for (const t of tabs) { while (s.tabs.some((x) => x.name.toLowerCase() === t.name.toLowerCase())) t.name = (t.name + ' 2').slice(0, 40); } this.shDo(() => { s.tabs.push(...tabs); s.active = s.tabs.length - tabs.length; }, { all: true }); this._shBookFor = null; this.sh.sel = { c: 0, r: 0, c2: 0, r2: 0 }; this.shDrawTabs(); this.shDrawGrid(); }
        else { const n = Sheets.create({ name: v.name || 'Imported', ws: v.ws, tabs }); this.shOpen(n.id); }
        toast(`✓ Imported ${tabs.length} sheet${tabs.length === 1 ? '' : 's'}.`);
      } });
  },
  shDownloadXlsx() {
    const s = this.shSheet();
    try { const blob = SheetXlsx.write(s, this.shBook(), (t) => this.shOverlay(t)), a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${s.name.replace(/[^\w-]+/g, '-')}.xlsx`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      toast('✓ Excel file downloaded. Values, formulas, dates and bold are included; colours aren’t. Linked Tiffo data and TIFFO() are saved as plain values.', { duration: 8000 }); }
    catch (e) { toast('Couldn’t make the Excel file here.'); }
  },

  /* ---------------- version history ---------------- */
  shVersions(id) { return (Store.state.sheetVersions ||= []).filter((v) => v.sheetId === id).sort((a, b) => b.at - a.at); },
  /** Keep a copy at most every 10 minutes of editing, and the last 15 per sheet. */
  shSnapshot(s, force = false, label = '') {
    const list = this.shVersions(s.id), json = JSON.stringify(s.tabs);
    if (!force && list[0] && (Date.now() - list[0].at < 10 * 60e3 || list[0].tabs === json)) return;
    if (list[0]?.tabs === json) return;
    Store.state.sheetVersions.push({ id: uid(), sheetId: s.id, at: Date.now(), tabs: json, label });
    const mine = this.shVersions(s.id); if (mine.length > 15) { const drop = new Set(mine.slice(15).map((v) => v.id)); Store.state.sheetVersions = Store.state.sheetVersions.filter((v) => !drop.has(v.id)); }
  },
  shHistory() {
    const s = this.shSheet(), list = this.shVersions(s.id);
    if (!list.length) return toast('No earlier versions yet. Tiffo keeps a copy about every 10 minutes while you edit.');
    this.form({ title: 'Version history', sub: 'Tiffo keeps up to 15 earlier versions of this sheet. Going back keeps a copy of what you have now, so you can undo.', fields: [
      { id: 'v', label: 'Go back to', type: 'select', value: list[0].id, options: list.map((v) => [v.id, `${new Date(v.at).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })}${v.label ? ' · ' + v.label : ''} · ${JSON.parse(v.tabs).length} tab(s)`]) }],
      save: 'Go back to this version', onSave: (val) => {
        const v = list.find((x) => x.id === val.v); if (!v) return 'Pick a version.';
        this.shSnapshot(s, true, 'Before going back');
        this.shDo(() => { s.tabs = JSON.parse(v.tabs); s.active = 0; }, { all: true }); this._shBookFor = null; this.sh.sel = { c: 0, r: 0, c2: 0, r2: 0 }; this.shDrawTabs(); this.shDrawGrid(); this.shDrawCharts();
        toast('✓ Back to that version.', { action: { label: 'Undo', fn: () => { this.shUndo(); this.shDrawCharts(); } } });
      } });
  },
};
