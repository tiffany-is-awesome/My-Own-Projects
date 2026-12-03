/* =========================================================================
   SHEETS — formula engine. A small, tested parser (no eval, no outside
   library). Supported functions are listed in SheetFx.FUNCS; anything else
   is a clear #NAME? error, never a guess.
   Values: number | string | boolean | null (empty) | { err, why }.
   Dates are day numbers (like spreadsheets: 1 = 1900-01-01 style, counted
   from 1899-12-30), shown with the Date format.
   ========================================================================= */
const SheetFx = {
  MAX_ROWS: 5000, MAX_COLS: 200,
  col(n) { let s = ''; n += 1; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; },
  colNum(s) { let n = 0; for (const ch of String(s).toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; },
  key(c, r) { return this.col(c) + (r + 1); },
  parseKey(k) { const m = /^([A-Z]{1,3})(\d+)$/.exec(String(k).toUpperCase()); return m ? { c: this.colNum(m[1]), r: +m[2] - 1 } : null; },
  err(code, why) { return { err: code, why }; },
  isErr(v) { return !!v && typeof v === 'object' && 'err' in v; },
  WHY: { '#DIV/0!': 'Something is divided by zero (or an empty cell).', '#REF!': 'A cell or sheet this formula points to doesn’t exist (maybe it was deleted).', '#NAME?': 'Tiffo doesn’t know that function or name.', '#VALUE!': 'A value is the wrong type, like text where a number is needed.', '#CYCLE!': 'This formula depends on itself.', '#NUM!': 'The number is out of range.', '#N/A': 'Nothing matched.', '#ERROR!': 'Tiffo couldn’t read this formula.' },

  /* ---------- dates ---------- */
  EPOCH: Date.UTC(1899, 11, 30),
  toSerial(y, m, d) { return Math.round((Date.UTC(y, m - 1, d) - this.EPOCH) / 864e5); },
  fromSerial(n) { const d = new Date(this.EPOCH + Math.floor(n) * 864e5); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; },
  MONTHS: ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'],
  /** A typed date: 2026-12-03, Dec 3 2026, 3 Dec 2026. (No 12/3/2026: month and day order is ambiguous.) */
  readDate(s) {
    let m = /^\s*(\d{4})-(\d{1,2})-(\d{1,2})\s*$/.exec(s);
    if (m) return this.okDate(+m[1], +m[2], +m[3]);
    m = /^\s*([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})\s*$/.exec(s);
    if (m) { const mo = this.MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()); return mo < 0 ? null : this.okDate(+m[3], mo + 1, +m[2]); }
    m = /^\s*(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})\s*$/.exec(s);
    if (m) { const mo = this.MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()); return mo < 0 ? null : this.okDate(+m[3], mo + 1, +m[1]); }
    return null;
  },
  okDate(y, m, d) { if (m < 1 || m > 12 || d < 1 || d > 31) return null; const s = this.toSerial(y, m, d), b = this.fromSerial(s); return b.m === m && b.d === d ? s : null; },
  /** A typed time: 14:30, 2:30 pm. Returns a fraction of a day. */
  readTime(s) { const m = /^\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?\s*$/i.exec(s); if (!m) return null; let h = +m[1]; const mi = +m[2], se = +(m[3] || 0); if (m[4]) { if (h < 1 || h > 12) return null; h = (h % 12) + (/pm/i.test(m[4]) ? 12 : 0); } if (h > 23 || mi > 59 || se > 59) return null; return (h * 3600 + mi * 60 + se) / 86400; },

  /* ---------- reading what someone typed ---------- */
  /** A plain number as people type it: 1,234.50 · ₱1,500 · -20 · (300) · 12% · $5. Returns null if it isn't one. */
  readNumber(s) {
    let t = String(s).trim(); if (!t) return null;
    let neg = false, pct = false;
    if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1).trim(); }
    if (t.endsWith('%')) { pct = true; t = t.slice(0, -1).trim(); }
    if (/^[-+]/.test(t)) { if (t[0] === '-') neg = !neg; t = t.slice(1).trim(); }
    t = t.replace(/^(?:₱|PHP|P(?=\d)|\$|USD|€|£|¥)\s?/i, '');
    if (!/^(\d{1,3}(,\d{3})+|\d+)?(\.\d+)?([eE][-+]?\d+)?$/.test(t) || !/\d/.test(t)) return null;
    let n = parseFloat(t.replace(/,/g, '')); if (!Number.isFinite(n)) return null;
    if (pct) n /= 100; return neg ? -n : n;
  },
  /** What a typed (non-formula) entry means. { v, n? } where n is a format it suggests. */
  literal(raw) {
    if (raw === undefined || raw === null || raw === '') return { v: null };
    const s = String(raw);
    if (s[0] === "'") return { v: s.slice(1) };          // a leading ' keeps it as text
    if (/^0\d+$/.test(s.trim())) return { v: s };     // 0917…: keep the leading zero (phone numbers, codes)
    if (/^(true|false)$/i.test(s.trim())) return { v: /^true$/i.test(s.trim()) };
    const n = this.readNumber(s);
    if (n !== null) return { v: n, n: /%\s*\)?$/.test(s.trim()) ? 'percent' : /^\(?\s*[-+]?\s*(?:₱|PHP|\$|USD|€|£|¥)/i.test(s.trim()) ? 'currency' : null };
    const d = this.readDate(s); if (d !== null) return { v: d, n: 'date' };
    const tm = this.readTime(s); if (tm !== null) return { v: tm, n: 'time' };
    return { v: s };
  },

  /* ---------- tokens ---------- */
  tokenize(src) {
    const out = []; let i = 0;
    const R = {
      ws: /^\s+/, num: /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?/, str: /^"((?:[^"]|"")*)"/,
      sheet: /^(?:'((?:[^']|'')+)'|([A-Za-z_][\w.]*))!/, colr: /^\$?([A-Za-z]{1,3}):\$?([A-Za-z]{1,3})(?![\w(])/,
      ref: /^\$?([A-Za-z]{1,3})\$?(\d+)(?![\w(])/, fn: /^([A-Za-z][A-Za-z0-9.]*)\s*\(/, bool: /^(TRUE|FALSE)(?![\w(])/i,
      op: /^(<>|<=|>=|[-+*/^&=<>%(),:;])/,
    };
    while (i < src.length) {
      const s = src.slice(i); let m;
      if ((m = R.ws.exec(s))) { i += m[0].length; continue; }
      if (s.startsWith('#REF!')) throw this.err('#REF!', this.WHY['#REF!']);
      if ((m = R.str.exec(s))) { out.push({ t: 'str', v: m[1].replace(/""/g, '"') }); i += m[0].length; continue; }
      if ((m = R.num.exec(s))) { out.push({ t: 'num', v: parseFloat(m[0]) }); i += m[0].length; continue; }
      let sheet = null, j = 0;
      if ((m = R.sheet.exec(s))) { sheet = m[1] ? m[1].replace(/''/g, "'") : m[2]; j = m[0].length; }
      const rest = s.slice(j);
      if ((m = R.colr.exec(rest))) { out.push({ t: 'colr', sheet, c1: this.colNum(m[1]), c2: this.colNum(m[2]) }); i += j + m[0].length; continue; }
      if ((m = R.ref.exec(rest))) { out.push({ t: 'ref', sheet, c: this.colNum(m[1]), r: +m[2] - 1 }); i += j + m[0].length; continue; }
      if (sheet) throw this.err('#REF!', 'A sheet name must be followed by a cell, like Sheet2!A1.');
      if ((m = R.bool.exec(s))) { out.push({ t: 'bool', v: m[1].toUpperCase() === 'TRUE' }); i += m[0].length; continue; }
      if ((m = R.fn.exec(s))) { out.push({ t: 'fn', v: m[1].toUpperCase() }); i += m[0].length; continue; }
      if ((m = R.op.exec(s))) { out.push({ t: 'op', v: m[1] === ';' ? ',' : m[1] }); i += m[0].length; continue; }
      if (/^[A-Za-z_]/.test(s)) throw this.err('#NAME?', `Tiffo doesn’t know “${s.match(/^[\w.]+/)[0]}”. Text needs "quotes".`);
      throw this.err('#ERROR!', `Unexpected “${s[0]}”.`);
    }
    return out;
  },

  /* ---------- parser (precedence: compare < & < + - < * / < ^ < unary < %) ---------- */
  parse(src) {
    const T = this.tokenize(src); let p = 0;
    const peek = () => T[p], isOp = (v) => T[p]?.t === 'op' && T[p].v === v, take = () => T[p++];
    const fail = (why) => { throw this.err('#ERROR!', why); };
    const cmp = () => { let a = cat(); while (T[p]?.t === 'op' && ['=', '<>', '<', '>', '<=', '>='].includes(T[p].v)) { const op = take().v; a = { t: 'bin', op, a, b: cat() }; } return a; };
    const cat = () => { let a = add(); while (isOp('&')) { take(); a = { t: 'bin', op: '&', a, b: add() }; } return a; };
    const add = () => { let a = mul(); while (isOp('+') || isOp('-')) { const op = take().v; a = { t: 'bin', op, a, b: mul() }; } return a; };
    const mul = () => { let a = pow(); while (isOp('*') || isOp('/')) { const op = take().v; a = { t: 'bin', op, a, b: pow() }; } return a; };
    const pow = () => { let a = un(); while (isOp('^')) { take(); a = { t: 'bin', op: '^', a, b: un() }; } return a; };
    const un = () => { if (isOp('-')) { take(); return { t: 'neg', a: un() }; } if (isOp('+')) { take(); return un(); } return pct(); };
    const pct = () => { let a = prim(); while (isOp('%')) { take(); a = { t: 'pct', a }; } return a; };
    const prim = () => {
      const k = take(); if (!k) fail('The formula ends too early.');
      if (k.t === 'num' || k.t === 'str' || k.t === 'bool') return { t: k.t, v: k.v };
      if (k.t === 'colr') return { t: 'range', sheet: k.sheet, c1: Math.min(k.c1, k.c2), c2: Math.max(k.c1, k.c2), r1: 0, r2: null };
      if (k.t === 'ref') {
        if (isOp(':')) { take(); const e = take(); if (!e || e.t !== 'ref') fail('A range needs two cells, like A1:B5.'); return { t: 'range', sheet: k.sheet, c1: Math.min(k.c, e.c), c2: Math.max(k.c, e.c), r1: Math.min(k.r, e.r), r2: Math.max(k.r, e.r) }; }
        return { t: 'ref', sheet: k.sheet, c: k.c, r: k.r };
      }
      if (k.t === 'fn') {
        const args = [];
        if (isOp(')')) { take(); return { t: 'fn', name: k.v, args }; }
        for (;;) { args.push(isOp(',') || isOp(')') ? { t: 'blank' } : cmp()); if (isOp(',')) { take(); continue; } if (isOp(')')) { take(); break; } fail(`${k.v}( is missing a closing bracket.`); }
        return { t: 'fn', name: k.v, args };
      }
      if (k.t === 'op' && k.v === '(') { const a = cmp(); if (!isOp(')')) fail('A bracket isn’t closed.'); take(); return a; }
      fail(`Unexpected “${k.v}”.`);
    };
    const ast = cmp(); if (p < T.length) fail(`Unexpected “${T[p].v ?? T[p].t}”.`);
    return ast;
  },

  /* ---------- coercion ---------- */
  num(v) {
    if (this.isErr(v)) return v; if (v === null || v === undefined || v === '') return 0;
    if (typeof v === 'number') return v; if (typeof v === 'boolean') return v ? 1 : 0;
    const n = this.readNumber(v); if (n !== null) return n;
    const d = this.readDate(v); if (d !== null) return d;
    return this.err('#VALUE!', `“${String(v).slice(0, 30)}” isn’t a number.`);
  },
  str(v) { if (v === null || v === undefined) return ''; if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE'; if (typeof v === 'number') return String(+v.toPrecision(15)); return String(v); },
  bool(v) { if (this.isErr(v)) return v; if (v === null) return false; if (typeof v === 'boolean') return v; if (typeof v === 'number') return v !== 0; if (/^true$/i.test(v)) return true; if (/^false$/i.test(v)) return false; return this.err('#VALUE!', `“${String(v).slice(0, 30)}” isn’t TRUE or FALSE.`); },
  round(n, d = 0) { const p = 10 ** d, x = Math.abs(n) * p; const r = Math.round(+x.toPrecision(15)); return Math.sign(n) * r / p; },
  clean(n) { return Number.isFinite(n) ? +n.toPrecision(15) : this.err('#NUM!', 'The result is too big or not a number.'); },
  compare(a, b) {   // -1 / 0 / 1; numbers < text < booleans
    const rank = (v) => (v === null ? -1 : typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : 2);
    if (a === null) a = typeof b === 'string' ? '' : typeof b === 'boolean' ? false : 0;
    if (b === null) b = typeof a === 'string' ? '' : typeof a === 'boolean' ? false : 0;
    const ra = rank(a), rb = rank(b); if (ra !== rb) return ra < rb ? -1 : 1;
    if (typeof a === 'string') { const x = a.toLowerCase(), y = b.toLowerCase(); return x < y ? -1 : x > y ? 1 : 0; }
    return a < b ? -1 : a > b ? 1 : 0;
  },
  /** SUMIF-style criteria: 5, ">100", "<>x", "Food", "F*". */
  matcher(crit) {
    if (this.isErr(crit)) return () => false;
    if (typeof crit === 'number' || typeof crit === 'boolean') return (v) => v === crit || (typeof crit === 'number' && typeof v === 'string' && this.readNumber(v) === crit);
    const m = /^(<=|>=|<>|<|>|=)?([\s\S]*)$/.exec(crit === null ? '' : String(crit)), op = m[1] || '=', rhs = m[2];
    const n = this.readNumber(rhs) ?? this.readDate(rhs);
    if (n !== null && rhs.trim() !== '') return (v) => { const x = typeof v === 'number' ? v : typeof v === 'string' ? this.readNumber(v) : null; if (x === null) return op === '<>'; return { '=': x === n, '<>': x !== n, '<': x < n, '>': x > n, '<=': x <= n, '>=': x >= n }[op]; };
    if (op === '=' || op === '<>') {
      const re = new RegExp('^' + rhs.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/~\*/g, '\u0001').replace(/~\?/g, '\u0002').replace(/\*/g, '[\\s\\S]*').replace(/\?/g, '[\\s\\S]').replace(/\u0001/g, '\\*').replace(/\u0002/g, '\\?') + '$', 'i');
      const hit = (v) => (rhs === '' ? v === null || v === '' : re.test(this.str(v)));
      return op === '=' ? hit : (v) => !hit(v);
    }
    return (v) => typeof v === 'string' && { '<': v.toLowerCase() < rhs.toLowerCase(), '>': v.toLowerCase() > rhs.toLowerCase(), '<=': v.toLowerCase() <= rhs.toLowerCase(), '>=': v.toLowerCase() >= rhs.toLowerCase() }[op];
  },

  /* ---------- functions ---------- */
  // Each gets (args, ev) where args are AST nodes; ev.val(node) gives a value, ev.list(node) a flat list with { fromRange }.
  FUNCS: null,
  makeFuncs() {
    const F = {}, X = this;
    const nums = (ev, args, opts = {}) => { const out = []; for (const a of args) { if (a.t === 'blank') continue; if (a.t === 'range') { for (const v of ev.cells(a)) { if (X.isErr(v)) return v; if (typeof v === 'number') out.push(v); else if (opts.countText && v !== null && v !== '') out.push(0); } } else { const v = ev.val(a); if (X.isErr(v)) return v; if (v === null) continue; const n = X.num(v); if (X.isErr(n)) return n; out.push(n); } } return out; };
    const need = (args, lo, hi = lo) => { if (args.length < lo || args.length > hi) throw X.err('#VALUE!', `Needs ${lo === hi ? lo : `${lo} to ${hi}`} value${hi === 1 ? '' : 's'}.`); };
    const N = (ev, a) => { const v = X.num(ev.val(a)); if (X.isErr(v)) throw v; return v; };
    const S = (ev, a) => { const v = ev.val(a); if (X.isErr(v)) throw v; return X.str(v); };
    const B = (ev, a) => { const v = X.bool(ev.val(a)); if (X.isErr(v)) throw v; return v; };
    const agg = (fn) => (args, ev) => { const l = nums(ev, args); return X.isErr(l) ? l : fn(l); };
    F.SUM = agg((l) => X.clean(l.reduce((a, b) => a + b, 0)));
    F.PRODUCT = agg((l) => X.clean(l.reduce((a, b) => a * b, 1)));
    F.AVERAGE = agg((l) => (l.length ? X.clean(l.reduce((a, b) => a + b, 0) / l.length) : X.err('#DIV/0!', 'There are no numbers to average.')));
    F.MIN = agg((l) => (l.length ? l.reduce((a, b) => (b < a ? b : a)) : 0));
    F.MAX = agg((l) => (l.length ? l.reduce((a, b) => (b > a ? b : a)) : 0));
    F.MEDIAN = agg((l) => { if (!l.length) return X.err('#NUM!', 'There are no numbers.'); const s = [...l].sort((a, b) => a - b), h = s.length >> 1; return s.length % 2 ? s[h] : X.clean((s[h - 1] + s[h]) / 2); });
    F.COUNT = (args, ev) => { let n = 0; for (const a of args) { if (a.t === 'range') { for (const v of ev.cells(a)) if (typeof v === 'number') n++; } else if (a.t !== 'blank') { const v = ev.val(a); if (typeof v === 'number' || (typeof v === 'string' && X.readNumber(v) !== null)) n++; } } return n; };
    F.COUNTA = (args, ev) => { let n = 0; for (const a of args) { if (a.t === 'range') { for (const v of ev.cells(a)) if (v !== null && v !== '') n++; } else if (a.t !== 'blank') { const v = ev.val(a); if (v !== null) n++; } } return n; };
    F.COUNTBLANK = (args, ev) => { need(args, 1); if (args[0].t !== 'range') throw X.err('#VALUE!', 'COUNTBLANK needs a range.'); return ev.cells(args[0]).filter((v) => v === null || v === '').length; };
    F.IF = (args, ev) => { need(args, 2, 3); const c = B(ev, args[0]); const pick = c ? args[1] : args[2]; return !pick || pick.t === 'blank' ? (c ? 0 : false) : ev.val(pick); };
    F.IFERROR = (args, ev) => { need(args, 2); const v = ev.val(args[0]); return X.isErr(v) ? ev.val(args[1]) : v; };
    F.AND = (args, ev) => { let r = true; for (const a of args) { if (a.t === 'range') { for (const v of ev.cells(a)) { if (X.isErr(v)) return v; if (typeof v === 'boolean' || typeof v === 'number') r = r && X.bool(v); } } else r = B(ev, a) && r; } return r; };
    F.OR = (args, ev) => { let r = false; for (const a of args) { if (a.t === 'range') { for (const v of ev.cells(a)) { if (X.isErr(v)) return v; if (typeof v === 'boolean' || typeof v === 'number') r = r || X.bool(v); } } else r = B(ev, a) || r; } return r; };
    F.NOT = (args, ev) => { need(args, 1); return !B(ev, args[0]); };
    F.ROUND = (args, ev) => { need(args, 1, 2); return X.round(N(ev, args[0]), args[1] ? Math.trunc(N(ev, args[1])) : 0); };
    F.ROUNDUP = (args, ev) => { need(args, 1, 2); const n = N(ev, args[0]), p = 10 ** (args[1] ? Math.trunc(N(ev, args[1])) : 0); return Math.sign(n) * Math.ceil(+(Math.abs(n) * p).toPrecision(15)) / p; };
    F.ROUNDDOWN = (args, ev) => { need(args, 1, 2); const n = N(ev, args[0]), p = 10 ** (args[1] ? Math.trunc(N(ev, args[1])) : 0); return Math.sign(n) * Math.floor(+(Math.abs(n) * p).toPrecision(15)) / p; };
    F.ABS = (args, ev) => { need(args, 1); return Math.abs(N(ev, args[0])); };
    F.SUMIF = (args, ev) => {
      need(args, 2, 3); if (args[0].t !== 'range' || (args[2] && args[2].t !== 'range')) throw X.err('#VALUE!', 'SUMIF needs ranges, like SUMIF(A2:A20,"Food",B2:B20).');
      const m = X.matcher(ev.val(args[1])), keys = ev.grid(args[0]), sums = args[2] ? ev.grid(X.sameShape(args[2], args[0])) : keys; let t = 0;
      keys.forEach((row, i) => row.forEach((v, j) => { if (m(v)) { const s = sums[i]?.[j]; if (typeof s === 'number') t += s; } })); return X.clean(t);
    };
    F.COUNTIF = (args, ev) => { need(args, 2); if (args[0].t !== 'range') throw X.err('#VALUE!', 'COUNTIF needs a range.'); const m = X.matcher(ev.val(args[1])); return ev.cells(args[0]).filter((v) => m(v)).length; };
    F.AVERAGEIF = (args, ev) => {
      need(args, 2, 3); if (args[0].t !== 'range' || (args[2] && args[2].t !== 'range')) throw X.err('#VALUE!', 'AVERAGEIF needs ranges.');
      const m = X.matcher(ev.val(args[1])), keys = ev.grid(args[0]), vals = args[2] ? ev.grid(X.sameShape(args[2], args[0])) : keys; let t = 0, n = 0;
      keys.forEach((row, i) => row.forEach((v, j) => { const s = vals[i]?.[j]; if (m(v) && typeof s === 'number') { t += s; n++; } })); return n ? X.clean(t / n) : X.err('#DIV/0!', 'Nothing matched.');
    };
    const ifs = (args, ev, start) => {
      if ((args.length - start) % 2 || args.length - start < 2) throw X.err('#VALUE!', 'Give pairs of range and condition.');
      const pairs = []; for (let i = start; i < args.length; i += 2) { if (args[i].t !== 'range') throw X.err('#VALUE!', 'Each condition needs a range.'); pairs.push([ev.grid(args[i]), X.matcher(ev.val(args[i + 1]))]); }
      const [g0] = pairs[0]; if (pairs.some(([g]) => g.length !== g0.length || g[0]?.length !== g0[0]?.length)) throw X.err('#VALUE!', 'All the ranges must be the same size.');
      return { g0, ok: (i, j) => pairs.every(([g, m]) => m(g[i][j])) };
    };
    F.SUMIFS = (args, ev) => { if (args[0]?.t !== 'range') throw X.err('#VALUE!', 'SUMIFS starts with the range to add up.'); const { g0, ok } = ifs(args, ev, 1), s = ev.grid(args[0]); if (s.length !== g0.length || s[0]?.length !== g0[0]?.length) throw X.err('#VALUE!', 'All the ranges must be the same size.'); let t = 0; g0.forEach((row, i) => row.forEach((_, j) => { if (ok(i, j) && typeof s[i][j] === 'number') t += s[i][j]; })); return X.clean(t); };
    F.COUNTIFS = (args, ev) => { const { g0, ok } = ifs(args, ev, 0); let n = 0; g0.forEach((row, i) => row.forEach((_, j) => { if (ok(i, j)) n++; })); return n; };
    F.TODAY = (args) => { need(args, 0); const d = new Date(); return X.toSerial(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
    F.DATE = (args, ev) => { need(args, 3); const y = Math.trunc(N(ev, args[0])), m = Math.trunc(N(ev, args[1])), d = Math.trunc(N(ev, args[2])); const s = Math.round((Date.UTC(y, m - 1, d) - X.EPOCH) / 864e5); if (!Number.isFinite(s) || y < 1900 || y > 9999) throw X.err('#NUM!', 'That date is out of range.'); return s; };
    const part = (k) => (args, ev) => { need(args, 1); const n = N(ev, args[0]); if (n < 0) throw X.err('#NUM!', 'That isn’t a date.'); return X.fromSerial(n)[k]; };
    F.YEAR = part('y'); F.MONTH = part('m'); F.DAY = part('d');
    F.CONCAT = (args, ev) => { let s = ''; for (const a of args) { if (a.t === 'range') { for (const v of ev.cells(a)) { if (X.isErr(v)) return v; s += X.str(v); } } else if (a.t !== 'blank') s += S(ev, a); } return s; };
    F.CONCATENATE = F.CONCAT;
    F.LEFT = (args, ev) => { need(args, 1, 2); const n = args[1] ? N(ev, args[1]) : 1; if (n < 0) throw X.err('#VALUE!', 'The count can’t be negative.'); return S(ev, args[0]).slice(0, n); };
    F.RIGHT = (args, ev) => { need(args, 1, 2); const n = args[1] ? N(ev, args[1]) : 1; if (n < 0) throw X.err('#VALUE!', 'The count can’t be negative.'); const s = S(ev, args[0]); return n ? s.slice(-n) : ''; };
    F.MID = (args, ev) => { need(args, 3); const st = N(ev, args[1]), n = N(ev, args[2]); if (st < 1 || n < 0) throw X.err('#VALUE!', 'MID starts at 1 and needs a count of 0 or more.'); return S(ev, args[0]).substr(st - 1, n); };
    F.LEN = (args, ev) => { need(args, 1); return S(ev, args[0]).length; };
    F.UPPER = (args, ev) => { need(args, 1); return S(ev, args[0]).toUpperCase(); };
    F.LOWER = (args, ev) => { need(args, 1); return S(ev, args[0]).toLowerCase(); };
    F.TRIM = (args, ev) => { need(args, 1); return S(ev, args[0]).trim().replace(/\s+/g, ' '); };
    return F;
  },
  /** A sum range sized like the criteria range (as spreadsheets do). */
  sameShape(r, like) { return { ...r, r2: r.r2 === null || like.r2 === null ? null : r.r1 + (like.r2 - like.r1), c2: r.c1 + (like.c2 - like.c1) }; },

  /* ---------- a book: the tabs of one spreadsheet, evaluated lazily ---------- */
  book(tabs, opts = {}) {
    const X = this; X.FUNCS ||= X.makeFuncs();
    const memo = new Map(), busy = new Set();
    const tabOf = (name, from) => (name == null ? from : tabs.find((t) => t.name.toLowerCase() === String(name).toLowerCase()));
    const lastRows = new Map(), lastRow = (tab) => { if (lastRows.has(tab.id)) return lastRows.get(tab.id); let m = -1; for (const k of Object.keys(tab.cells)) { const p = X.parseKey(k); if (p && p.r > m) m = p.r; } lastRows.set(tab.id, m); return m; };
    const B = {
      value(tab, c, r) {
        const id = tab.id + '!' + c + ',' + r; if (memo.has(id)) return memo.get(id);
        const cell = tab.cells[X.key(c, r)]; let v;
        if (cell?.link && opts.linked) v = opts.linked(cell, tab);
        else if (typeof cell?.v === 'string' && cell.v[0] === '=' && cell.v.length > 1) {
          if (busy.has(id)) return X.err('#CYCLE!', X.WHY['#CYCLE!']);
          busy.add(id); try { v = B.formula(tab, cell.v.slice(1)); } finally { busy.delete(id); }
        } else v = X.literal(cell?.v).v;
        if (v === undefined) v = null; memo.set(id, v); return v;
      },
      formula(tab, src) {
        let ast; try { ast = X.parse(src); } catch (e) { return X.isErr(e) ? e : X.err('#ERROR!', X.WHY['#ERROR!']); }
        try { const v = ev(tab).val(ast); if (v && typeof v === 'object' && v.range) return v.cells.length === 1 ? v.cells[0] : X.err('#VALUE!', 'A formula can show one value; wrap the range in SUM(…) or similar.'); return typeof v === 'number' ? X.clean(v) : v; }
        catch (e) { if (X.isErr(e)) return e; throw e; }
      },
      clear() { memo.clear(); lastRows.clear(); },
    };
    const ev = (tab) => {
      const E = {
        rangeTab(n) { const t = tabOf(n.sheet, tab); if (!t) throw X.err('#REF!', `There’s no sheet called “${n.sheet}”.`); return t; },
        grid(n) { const t = E.rangeTab(n), r2 = n.r2 === null ? Math.max(lastRow(t), 0) : n.r2; if ((r2 - n.r1 + 1) * (n.c2 - n.c1 + 1) > 200000) throw X.err('#NUM!', 'That range is too big.'); const g = []; for (let r = n.r1; r <= r2; r++) { const row = []; for (let c = n.c1; c <= n.c2; c++) row.push(B.value(t, c, r)); g.push(row); } return g; },
        cells(n) { return E.grid(n).flat(); },
        val(n) {
          switch (n.t) {
            case 'num': case 'str': case 'bool': return n.v;
            case 'blank': return null;
            case 'ref': { const t = tabOf(n.sheet, tab); if (!t) return X.err('#REF!', `There’s no sheet called “${n.sheet}”.`); return B.value(t, n.c, n.r); }
            case 'range': return { range: true, cells: E.cells(n) };
            case 'neg': { const v = X.num(E.val(n.a)); return X.isErr(v) ? v : -v; }
            case 'pct': { const v = X.num(E.val(n.a)); return X.isErr(v) ? v : v / 100; }
            case 'fn': { const f = X.FUNCS[n.name]; if (!f) return X.err('#NAME?', `Tiffo doesn’t have a ${n.name} function. See the list of supported functions.`); try { return f(n.args, E); } catch (e) { if (X.isErr(e)) return e; throw e; } }
            case 'bin': {
              let a = E.val(n.a), b = E.val(n.b);
              if (a?.range) a = a.cells.length === 1 ? a.cells[0] : X.err('#VALUE!', 'Use SUM(…) to add up a range.');
              if (b?.range) b = b.cells.length === 1 ? b.cells[0] : X.err('#VALUE!', 'Use SUM(…) to add up a range.');
              if (X.isErr(a)) return a; if (X.isErr(b)) return b;
              if (n.op === '&') return X.str(a) + X.str(b);
              if (['=', '<>', '<', '>', '<=', '>='].includes(n.op)) { const c = X.compare(a, b); return { '=': c === 0, '<>': c !== 0, '<': c < 0, '>': c > 0, '<=': c <= 0, '>=': c >= 0 }[n.op]; }
              const x = X.num(a), y = X.num(b); if (X.isErr(x)) return x; if (X.isErr(y)) return y;
              if (n.op === '+') return x + y; if (n.op === '-') return x - y; if (n.op === '*') return x * y;
              if (n.op === '/') return y === 0 ? X.err('#DIV/0!', X.WHY['#DIV/0!']) : x / y;
              if (n.op === '^') { const p = Math.pow(x, y); return Number.isFinite(p) ? p : X.err('#NUM!', 'The result is too big or not a number.'); }
            }
          }
          return X.err('#ERROR!', X.WHY['#ERROR!']);
        },
      };
      return E;
    };
    return B;
  },

  /* ---------- moving references (insert/delete rows and columns, paste, sort) ---------- */
  /** Rewrite the cell references in a formula. fn({c,r,ac,ar,sheet,end}) returns {c,r} or null (→ #REF!). */
  remap(formula, fn) {
    const parts = formula.split(/("(?:[^"]|"")*")/);
    const RNG = /((?:'(?:[^']|'')+'|[A-Za-z_][\w.]*)!)?(\$?)([A-Za-z]{1,3})(\$?)(\d+)(?::(\$?)([A-Za-z]{1,3})(\$?)(\d+))?(?![\w(!])/g;
    return parts.map((p, i) => (i % 2 ? p : p.replace(RNG, (all, pre, ac1, c1, ar1, r1, ac2, c2, ar2, r2, off, whole) => {
      const before = whole[off - 1]; if (before && /[\w.$'"]/.test(before)) return all;
      const sheet = pre ? pre.slice(0, -1).replace(/^'|'$/g, '').replace(/''/g, "'") : null;
      const one = (ac, c, ar, r, end) => fn({ c: this.colNum(c), r: +r - 1, ac: !!ac, ar: !!ar, sheet, end });
      const a = one(ac1, c1, ar1, r1, c2 ? 'start' : null);
      if (!c2) return a ? (pre || '') + ac1 + this.col(a.c) + ar1 + (a.r + 1) : '#REF!';
      const b = one(ac2, c2, ar2, r2, 'end');
      if (!a || !b || a.r > b.r || a.c > b.c) return '#REF!';
      return (pre || '') + ac1 + this.col(a.c) + ar1 + (a.r + 1) + ':' + ac2 + this.col(b.c) + ar2 + (b.r + 1);
    }))).join('');
  },
  /** For copy/paste: move relative parts by (dc, dr). */
  offset(formula, dc, dr) { return this.remap(formula, (x) => { const c = x.ac ? x.c : x.c + dc, r = x.ar ? x.r : x.r + dr; return c < 0 || r < 0 ? null : { c, r }; }); },
  /** Insert (n>0) or delete (n<0) rows/columns at index `at` of tab `tabName`. */
  shift(formula, { axis, at, n, tabName, sameTab }) {
    return this.remap(formula, (x) => {
      if (x.sheet ? x.sheet.toLowerCase() !== tabName.toLowerCase() : !sameTab) return { c: x.c, r: x.r };
      const k = axis === 'r' ? 'r' : 'c', p = { c: x.c, r: x.r };
      if (n > 0) { if (p[k] >= at) p[k] += n; return p; }
      const d = -n; if (p[k] < at) return p; if (p[k] >= at + d) { p[k] -= d; return p; }
      if (x.end === 'start') { p[k] = at; return p; } if (x.end === 'end') { p[k] = at - 1; return p[k] < 0 ? null : p; }
      return null;
    });
  },

  /* ---------- showing values ---------- */
  display(v, f = {}, money) {
    if (v === null || v === undefined) return '';
    if (this.isErr(v)) return v.err;
    if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
    if (typeof v === 'string') return v;
    const d = Number.isInteger(f.d) ? Math.max(0, Math.min(10, f.d)) : null;
    const grp = (x, dd) => x.toLocaleString('en-PH', { minimumFractionDigits: dd ?? 0, maximumFractionDigits: dd ?? 10 });
    switch (f.n) {
      case 'number': return grp(v, d ?? 2);
      case 'currency': return (money ? money(v, d ?? 2) : grp(v, d ?? 2));
      case 'accounting': { const s = money ? money(Math.abs(v), d ?? 2) : grp(Math.abs(v), d ?? 2); return v < 0 ? `(${s})` : v === 0 ? '–' : s; }
      case 'percent': return grp(this.round(v * 100, d ?? 0), d ?? 0) + '%';
      case 'date': { if (v < 0 || v > 2958465) return String(v); const x = this.fromSerial(v); return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][x.m - 1]} ${x.d}, ${x.y}`; }
      case 'time': { const s = Math.round((((v % 1) + 1) % 1) * 86400), h = Math.floor(s / 3600) % 24, m = Math.floor((s % 3600) / 60); return `${(h % 12) || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; }
      case 'text': return this.str(v);
    }
    if (d !== null) return grp(v, d);
    const r = +v.toPrecision(12); return Math.abs(r) >= 1e15 || (r !== 0 && Math.abs(r) < 1e-9) ? r.toExponential(6) : String(r);
  },

  /* ---------- CSV ---------- */
  csvParse(text) {
    const t = String(text).replace(/^\uFEFF/, ''), first = t.split(/\r?\n/, 1)[0] || '';
    const delim = [',', ';', '\t'].map((d) => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
    const rows = []; let row = [], cur = '', q = false, quoted = false;
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (q) { if (ch === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; continue; }
      if (ch === '"' && cur === '') { q = true; quoted = true; continue; }
      if (ch === delim) { row.push(cur); cur = ''; quoted = false; continue; }
      if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; quoted = false; continue; }
      cur += ch;
    }
    if (cur !== '' || quoted || row.length) { row.push(cur); rows.push(row); }
    return { rows, delim, unclosed: q };
  },
  csvCell(s) { s = String(s ?? ''); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; },
};
if (typeof module !== 'undefined') module.exports = SheetFx;
