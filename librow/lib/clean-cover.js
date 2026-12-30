/* Lib'row cover cleaner. Runs on her own phone or computer: finds the book in a photo, cuts away the table,
   straightens it (same proportions, nothing stretched), softens glare and evens out the light. Dull covers get more light and colour, but never an unrealistic amount. Plain picture maths, no AI.
   In: { id, bytes }. Out: { id, bytes, quad } or { id, none: "why" }. When it isn't sure, it says none and the photo stays as it was.
   The same steps live in covers-2026-12-30/ in the project files. Uses OpenCV (Apache 2.0). */
/* global cv */
let ready = null;
const start = () => ready ||= (async () => {
  importScripts("opencv.js"); let m = self.cv; if (typeof m === "function") m = m();
  await new Promise((ok, no) => { /* never await the module itself: it answers "then" forever */
    const done = x => { delete x.then; self.cv = m = x; ok(); }, t0 = Date.now(), look = () => m.Mat ? done(m) : Date.now() - t0 > 60000 ? no(new Error("OpenCV didn't start")) : setTimeout(look, 40);
    if (m instanceof Promise) m.then(x => { m = x; look(); }, no); else look();
  });
})();
const clip = (v, a, b) => v < a ? a : v > b ? b : v, pct = (arr, p) => { const s = Float32Array.from(arr).sort(), i = (s.length - 1) * p / 100, f = Math.floor(i); return s[f] + (s[Math.min(f + 1, s.length - 1)] - s[f]) * (i - f); };
const D2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function fit(A, n, D, W) { /* smooth background colour: least squares on 6 terms */
  const M = Array.from({ length: 6 }, () => new Float64Array(9));
  for (const i of n) { const t = A(i); for (let r = 0; r < 6; r++) { for (let c = 0; c < 6; c++) M[r][c] += t[r] * t[c]; for (let c = 0; c < 3; c++) M[r][6 + c] += t[r] * D[i * 3 + c]; } }
  for (let r = 0; r < 6; r++) M[r][r] += 1e-6;
  for (let p = 0; p < 6; p++) { let b = p; for (let r = p + 1; r < 6; r++) if (Math.abs(M[r][p]) > Math.abs(M[b][p])) b = r; [M[p], M[b]] = [M[b], M[p]]; for (let r = 0; r < 6; r++) if (r !== p) { const f = M[r][p] / M[p][p]; for (let c = p; c < 9; c++) M[r][c] -= f * M[p][c]; } }
  return (i, c) => { const t = A(i); let s = 0; for (let r = 0; r < 6; r++) s += t[r] * M[r][6 + c] / M[r][r]; return s; };
}
function order(q) {
  const cx = q.reduce((s, p) => s + p[0], 0) / 4, cy = q.reduce((s, p) => s + p[1], 0) / 4;
  q = q.slice().sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
  let k = 0; q.forEach((p, i) => { if (p[0] + p[1] < q[k][0] + q[k][1]) k = i; }); return [0, 1, 2, 3].map(i => q[(i + k) % 4]);
}
function sides(pts, q, tol) { /* a straight line through the outline along each side */
  const L = [];
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4], n = D2(a, b), d = [(b[0] - a[0]) / n, (b[1] - a[1]) / n];
    let p = pts.filter(c => { const x = c[0] - a[0], y = c[1] - a[1], t = (x * d[0] + y * d[1]) / n; return Math.abs(-x * d[1] + y * d[0]) < tol && t > .08 && t < .92; });
    if (p.length < 20) { L.push([a, d]); continue; }
    let o = a, v = d;
    for (let k = 0; k < 3; k++) {
      const m = cv.matFromArray(p.length, 1, cv.CV_32FC2, p.flat()), l = new cv.Mat(); cv.fitLine(m, l, cv.DIST_HUBER, 0, .01, .01); v = [l.data32F[0], l.data32F[1]]; o = [l.data32F[2], l.data32F[3]]; m.delete(); l.delete();
      const e = p.map(c => Math.abs(-(c[0] - o[0]) * v[1] + (c[1] - o[1]) * v[0])), lim = Math.max(2, pct(e, 75)), keep = p.filter((c, j) => e[j] < lim); if (keep.length > 15) p = keep;
    }
    L.push([o, v]);
  }
  const out = [];
  for (let i = 0; i < 4; i++) {
    const [p, d] = L[(i + 3) % 4], [r, e] = L[i], det = d[0] * -e[1] + e[0] * d[1]; if (Math.abs(det) < .2) return q;
    const x = r[0] - p[0], y = r[1] - p[1], t = (x * -e[1] + e[0] * y) / det; out.push([p[0] + d[0] * t, p[1] + d[1] * t]);
  }
  return out;
}
function find(src) { /* src: RGB */
  const s = 450 / Math.max(src.rows, src.cols), S = new cv.Mat(), T = new cv.Mat(), lab8 = new cv.Mat(), trash = [S, T, lab8];
  cv.resize(src, S, new cv.Size(0, 0), s, s, cv.INTER_AREA); const H = S.rows, W = S.cols, N = H * W;
  const labOf = sig => { cv.GaussianBlur(S, T, new cv.Size(0, 0), sig); cv.cvtColor(T, lab8, cv.COLOR_RGB2Lab); return Float32Array.from(lab8.data); };
  const lab = labOf(1.2), lab1 = labOf(1);
  const stepAt = (L, a, b, g, n, t0, t1) => { const len = D2(a, b) + 1e-6, nx = (b[1] - a[1]) / len, ny = -(b[0] - a[0]) / len, e = new Float32Array(n);
    for (let k = 0; k < n; k++) { const t = t0 + (t1 - t0) * k / (n - 1), x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, i = (clip(Math.round(y + ny * g), 0, H - 1) * W + clip(Math.round(x + nx * g), 0, W - 1)) * 3, j = (clip(Math.round(y - ny * g), 0, H - 1) * W + clip(Math.round(x - nx * g), 0, W - 1)) * 3; e[k] = Math.hypot(L[i] - L[j], L[i + 1] - L[j + 1], L[i + 2] - L[j + 2]); }
    e.sort(); return [e[n >> 1], e[n >> 2]]; };
  const A = i => { const x = (i % W) / W, y = Math.floor(i / W) / W; return [1, x, y, x * y, x * x, y * y]; };
  const y0 = H * .3 | 0, y1 = H * .7 | 0, x0 = W * .35 | 0, x1 = W * .65 | 0, k9 = cv.Mat.ones(9, 9, cv.CV_8U), k11 = cv.Mat.ones(11, 11, cv.CV_8U); trash.push(k9, k11); let best = null;
  for (const m of [.03, .06, .1]) {
    const b = Math.max(2, m * W | 0), c = Math.max(3, .012 * W | 0), ring = [], dist = new Float32Array(N);
    for (let i = 0; i < N; i++) { const x = i % W, y = i / W | 0; if (x < b || y < b || x >= W - b || y >= H - b) ring.push(i); }
    let keep = ring;
    for (let r = 0; r < 4; r++) { const f = fit(A, keep, lab); const last = r === 3, d = i => Math.hypot((lab[i * 3] - f(i, 0)) * .6, (lab[i * 3 + 1] - f(i, 1)) * 1.3, (lab[i * 3 + 2] - f(i, 2)) * 1.3); const e = ring.map(d), lim = Math.max(9, pct(e, 65)); if (last) for (let i = 0; i < N; i++) dist[i] = d(i); keep = ring.filter((_, j) => e[j] < lim); }
    for (const mode of [0, 1]) {
      const g = new cv.Mat(H, W, cv.CV_8U), G = g.data;
      for (let i = 0; i < N; i++) { const x = i % W, y = i / W | 0, core = y >= y0 && y < y1 && x >= x0 && x < x1; G[i] = mode ? (core || dist[i] > 16 ? 255 : 0) : core ? 1 : dist[i] < 11 ? 2 : dist[i] > 32 ? 1 : (x < c || y < c || x >= W - c || y >= H - c) ? 0 : 3; }
      if (!mode) { const bg = new cv.Mat(), fg = new cv.Mat(); try { cv.grabCut(S, g, new cv.Rect(0, 0, 1, 1), bg, fg, 3, cv.GC_INIT_WITH_MASK); } finally { bg.delete(); fg.delete(); } const R = g.data; for (let i = 0; i < N; i++) R[i] = R[i] === 1 || R[i] === 3 ? 255 : 0; }
      cv.morphologyEx(g, g, cv.MORPH_CLOSE, k9); cv.morphologyEx(g, g, cv.MORPH_OPEN, k11);
      const cs = new cv.MatVector(), hi = new cv.Mat(); cv.findContours(g, cs, hi, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_NONE); hi.delete(); g.delete();
      let cn = null, ar = 0; for (let i = 0; i < cs.size(); i++) { const q = cs.get(i), a = cv.contourArea(q); if (a > ar) { if (cn) cn.delete(); cn = q; ar = a; } else q.delete(); } cs.delete(); if (!cn) continue;
      const pts = []; for (let i = 0; i < cn.rows; i++) pts.push([cn.data32S[i * 2], cn.data32S[i * 2 + 1]]);
      const hu = new cv.Mat(); cv.convexHull(cn, hu); const per = cv.arcLength(hu, true), tries = [];
      for (let e = .01; e < .12; e += .005) { const ap = new cv.Mat(); cv.approxPolyDP(hu, ap, e * per, true); const four = ap.rows === 4 && [0, 1, 2, 3].map(i => [ap.data32S[i * 2], ap.data32S[i * 2 + 1]]); ap.delete(); if (four) { tries.push(four); break; } }
      tries.push(cv.RotatedRect.points(cv.minAreaRect(cn)).map(p => [p.x, p.y])); hu.delete();
      const full = cv.Mat.zeros(H, W, cv.CV_8U), v1 = new cv.MatVector(); v1.push_back(cn); cv.drawContours(full, v1, -1, new cv.Scalar(255), -1); v1.delete(); cn.delete();
      for (const q0 of tries) {
        const Q = order(sides(pts, order(q0), 9)), f = cv.Mat.zeros(H, W, cv.CV_8U), pm = cv.matFromArray(4, 1, cv.CV_32SC2, Q.flat().map(Math.round)), v = new cv.MatVector(); v.push_back(pm); cv.fillPoly(f, v, new cv.Scalar(255)); v.delete(); pm.delete();
        let and = 0, or = 0; const a = f.data, z = full.data; for (let i = 0; i < N; i++) { if (a[i] && z[i]) and++; if (a[i] || z[i]) or++; } f.delete();
        const ed = [0, 1, 2, 3].map(i => stepAt(lab, Q[i], Q[(i + 1) % 4], 4, 60, .05, .95)[0]), ang = Math.max(...[0, 1, 2, 3].map(i => { const p = Q[(i + 3) % 4], o = Q[i], n = Q[(i + 1) % 4], u = [p[0] - o[0], p[1] - o[1]], w = [n[0] - o[0], n[1] - o[1]]; return Math.abs(u[0] * w[0] + u[1] * w[1]) / (Math.hypot(...u) * Math.hypot(...w) + 1e-6); }));
        let area = 0; for (let i = 0; i < 4; i++) area += Q[i][0] * Q[(i + 1) % 4][1] - Q[(i + 1) % 4][0] * Q[i][1]; area = Math.abs(area) / 2 / N;
        const cap = ed.map(e => Math.min(e, 24)), sc = and / Math.max(1, or) + .25 * Math.min(...cap) / 24 + .25 * cap.reduce((x, y) => x + y) / 96 - 1.2 * ang - (area < .2 || area > .97 ? 1 : 0);
        if (!best || sc > best.sc) best = { sc, Q, ang, area };
      }
      full.delete();
    }
  }
  trash.forEach(m => m.delete()); if (!best) return null;
  /* a side resting on the lamp's soft glow moves in to the crisp edge of the book */
  const Q = best.Q, val = (a, b) => { const [m, p] = stepAt(lab1, a, b, 3, 70, .04, .96); return Math.min(m, 30) + Math.min(p, 20); };
  for (let i = 0; i < 4; i++) {
    const a = Q[i].slice(), b = Q[(i + 1) % 4].slice(), pa = Q[(i + 3) % 4], pb = Q[(i + 2) % 4], c0 = val(a, b); if (c0 >= 16) continue;
    const at = (p, q, f) => [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f], all = []; let mx = 0;
    for (let f = 0; f < 70; f++) for (let g = Math.max(0, f - 26); g < Math.min(70, f + 27); g++) { const v = val(at(a, pa, f * .006), at(b, pb, g * .006)); mx = Math.max(mx, v); all.push([v, f, g]); }
    if (mx <= c0 + 22) continue;
    const good = all.filter(x => x[0] >= .82 * mx), t = Math.min(...good.map(x => x[1] + x[2])), pick = good.filter(x => x[1] + x[2] < t + 6).reduce((x, y) => y[0] > x[0] ? y : x);
    /* glow on a table is smooth; letters or artwork in the strip mean it belongs to the book, so then it isn't sure */
    let busy = 0, all2 = 0; for (let u = 0; u < 60; u++) for (let v = 0; v < 12; v++) { const t = .04 + .92 * u / 59, z = .06 + .8 * v / 11, l = at(at(a, pa, pick[1] * .006 * z), at(b, pb, pick[2] * .006 * z), t), x = Math.round(l[0]), y = Math.round(l[1]); if (x < 5 || y < 5 || x > W - 6 || y > H - 6) continue; const g = (y * W + x) * 3; let d = 0; for (const o of [4, 4 * W]) d = Math.max(d, Math.hypot(lab1[g + o * 3] - lab1[g - o * 3], lab1[g + o * 3 + 1] - lab1[g - o * 3 + 1], lab1[g + o * 3 + 2] - lab1[g - o * 3 + 2])); all2++; if (d > 32) busy++; }
    if (busy > .2 * all2) best.cut = true;
    Q[i] = at(a, pa, pick[1] * .006); Q[(i + 1) % 4] = at(b, pb, pick[2] * .006);
  }
  best.edgeOf = R => { const P = R.map(p => [p[0] * s, p[1] * s]); return Math.min(...[0, 1, 2, 3].map(i => val(P[i], P[(i + 1) % 4]))); }; best.Q = Q.map(p => [p[0] / s, p[1] / s]); return best;
}
function whole(src, q) { /* moves each side out to the outer edge of the cover, so no strip of it is lost */
  const s = Math.min(1, 1000 / Math.max(src.rows, src.cols)), S = new cv.Mat(); cv.resize(src, S, new cv.Size(0, 0), s, s, cv.INTER_AREA); cv.GaussianBlur(S, S, new cv.Size(0, 0), 1.3); cv.cvtColor(S, S, cv.COLOR_RGB2Lab);
  const H = S.rows, W = S.cols, L = S.data; q = q.map(p => [p[0] * s, p[1] * s]); const cx = q.reduce((t, p) => t + p[0], 0) / 4, cy = q.reduce((t, p) => t + p[1], 0) / 4, n = 64, m = 62, z0 = -22;
  const T = Array.from({ length: n }, (_, i) => .03 + .94 * i / (n - 1) - .5);
  const lines = q.map((a, i) => {
    const b = q[(i + 1) % 4], len = D2(a, b), d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]; let N = [d[1], -d[0]]; if ((cx - a[0]) * N[0] + (cy - a[1]) * N[1] > 0) N = [-N[0], -N[1]];
    const e = new Float32Array(n * m);
    for (let r = 0; r < n; r++) for (let c = 0; c < m; c++) {
      const at = z => { const t = (T[r] + .5) * len, x = a[0] + d[0] * t + N[0] * z, y = a[1] + d[1] * t + N[1] * z; return [(clip(Math.round(y), 0, H - 1) * W + clip(Math.round(x), 0, W - 1)) * 3, x >= 0 && y >= 0 && x <= W - 1 && y <= H - 1]; };
      const [o, ok] = at(z0 + c + 3), [j] = at(z0 + c - 3); e[r * m + c] = ok ? Math.min(40, Math.hypot(L[o] - L[j], L[o + 1] - L[j + 1], L[o + 2] - L[j + 2])) : 0;
    }
    const all = []; let mx = 0;
    for (let tilt = -18; tilt <= 18; tilt += 1.5) for (let c = 0; c < m; c++) {
      const v = []; let sum = 0; for (let r = 0; r < n; r++) { const k = Math.round(c + T[r] * tilt); if (k >= 0 && k < m) { v.push(e[r * m + k]); sum += e[r * m + k]; } } if (v.length < n * .9) continue;
      const sc = sum / v.length * .5 + pct(v, 50) * .5; mx = Math.max(mx, sc); all.push([sc, z0 + c, tilt]);
    }
    if (mx < 9) return [a, b];
    const far = Math.max(...all.filter(x => x[0] >= .72 * mx).map(x => x[1])), [, z, tilt] = all.filter(x => Math.abs(x[1] - far) <= 4).reduce((x, y) => y[0] > x[0] ? y : x), off = [];
    for (let r = 0; r < n; r++) { const k = Math.round(z + T[r] * tilt - z0); let g = -1, v = 12; for (let c = Math.max(0, k - 4); c < Math.min(m, k + 9); c++) if (e[r * m + c] > v) { v = e[r * m + c]; g = c; } if (g >= 0) off.push(g - k); }
    const zz = z + (off.length > 20 ? clip(pct(off, 80), 0, 6) : 0); if (zz > 13 || zz < -6 || Math.abs(tilt) > 14) return [a, b];
    return [[a[0] + N[0] * (zz - tilt / 2), a[1] + N[1] * (zz - tilt / 2)], [b[0] + N[0] * (zz + tilt / 2), b[1] + N[1] * (zz + tilt / 2)]];
  });
  S.delete();
  return lines.map(([r, r2], i) => { const [p, p2] = lines[(i + 3) % 4], d = [p2[0] - p[0], p2[1] - p[1]], e = [r2[0] - r[0], r2[1] - r[1]], x = r[0] - p[0], y = r[1] - p[1], t = (x * -e[1] + e[0] * y) / (d[0] * -e[1] + e[0] * d[1]); return [(p[0] + d[0] * t) / s, (p[1] + d[1] * t) / s]; });
}
function trace(L, w, h, a, b, cen) { /* follows the real edge along one side: books bow a little. Gives how far it is from the straight line, or null when it can't tell */
  const R = 9, m = 90, k = 2 * R + 1, n = D2(a, b), d = [(b[0] - a[0]) / n, (b[1] - a[1]) / n]; let N = [d[1], -d[0]]; if ((cen[0] - a[0]) * N[0] + (cen[1] - a[1]) * N[1] > 0) N = [-N[0], -N[1]];
  const at = (r, z, o) => { const t = (.015 + .97 * r / (m - 1)) * n, x = a[0] + d[0] * t + N[0] * z, y = a[1] + d[1] * t + N[1] * z, ok = x >= 0 && y >= 0 && x <= w - 1 && y <= h - 1, X = clip(x, 0, w - 1), Y = clip(y, 0, h - 1), x0 = Math.min(Math.floor(X), w - 2), y0 = Math.min(Math.floor(Y), h - 2), fx = X - x0, fy = Y - y0, i = (y0 * w + x0) * 3, e = i + w * 3;
    for (let c = 0; c < 3; c++) o[c] = (L[i + c] * (1 - fx) + L[i + 3 + c] * fx) * (1 - fy) + (L[e + c] * (1 - fx) + L[e + 3 + c] * fx) * fy; return ok; };
  const o = [0, 0, 0], q = [0, 0, 0], T0 = [], T = []; /* what the table looks like beside this side */
  for (let r = 0; r < m; r++) { const v = [[], [], []]; for (let z = R + 5; z < R + 15; z++) { at(r, z, o); for (let c = 0; c < 3; c++) v[c].push(o[c]); } T0.push(v.map(x => pct(x, 50))); }
  for (let r = 0; r < m; r++) T.push([0, 1, 2].map(c => { let t = 0; for (let u = -7; u <= 7; u++) { let g = Math.abs(r + u); if (g > m - 1) g = 2 * (m - 1) - g; t += T0[g][c]; } return t / 15; }));
  const dc = (v, t) => Math.hypot((v[1] - t[1]) * 1.6, (v[2] - t[2]) * 1.6) + Math.max(0, v[0] - t[0]) * .8 + Math.max(0, t[0] - v[0]) * .25;
  const step = new Float32Array(m * k), D = new Float64Array(m * k), B = new Int16Array(m * k);
  for (let r = 0; r < m; r++) for (let c = 0; c < k; c++) { const ok = at(r, c - R + 2, o); at(r, c - R - 2, q); step[r * k + c] = ok ? Math.min(45, Math.hypot(o[0] - q[0], o[1] - q[1], o[2] - q[2])) : 0; D[r * k + c] = step[r * k + c] + .6 * Math.min(dc(q, T[r]), 40) - .6 * Math.min(dc(o, T[r]), 40); }
  for (let r = 1; r < m; r++) for (let c = 0; c < k; c++) { let v = -1e9, g = 0; for (let u = 0; u < k; u++) { const e = D[(r - 1) * k + u] - Math.abs(u - c) * 7; if (e > v) { v = e; g = u; } } D[r * k + c] += v; B[r * k + c] = g; }
  let c = 0; for (let u = 1; u < k; u++) if (D[(m - 1) * k + u] > D[(m - 1) * k + c]) c = u;
  const v = new Float64Array(m), g = new Float64Array(m); let seen = 0; for (let r = m - 1; r >= 0; r--) { v[r] = c - R; if (step[r * k + c] > 10) { g[r] = 1; seen++; } c = B[r * k + c]; }
  if (seen < .45 * m) return { N, f: () => 0 };
  const X = r => .97 * (2 * r / (m - 1) - 1); let W = Float64Array.from(g), co; /* a gentle curve through it */
  const val = x => co.reduce((s, y) => s * x + y, 0);
  for (let t = 0; t < 5; t++) {
    const M = Array.from({ length: 5 }, () => new Float64Array(6)); for (let r = 0; r < m; r++) { const z = (W[r] + 1e-3) ** 2, x = X(r), p = [x ** 4, x ** 3, x * x, x, 1]; for (let i = 0; i < 5; i++) { for (let j = 0; j < 5; j++) M[i][j] += z * p[i] * p[j]; M[i][5] += z * p[i] * v[r]; } }
    for (let p = 0; p < 5; p++) { let e = p; for (let r = p + 1; r < 5; r++) if (Math.abs(M[r][p]) > Math.abs(M[e][p])) e = r; [M[p], M[e]] = [M[e], M[p]]; for (let r = 0; r < 5; r++) if (r !== p) { const f = M[r][p] / M[p][p]; for (let j = p; j < 6; j++) M[r][j] -= f * M[p][j]; } }
    co = M.map((r, i) => r[5] / r[i]); for (let r = 0; r < m; r++) W[r] = g[r] / (1 + ((val(X(r)) - v[r]) / 1.2) ** 2);
  }
  return { N, f: val };
}
function outline(src, q) { /* four gently curved sides and the corners where they meet */
  const s = Math.min(1, 900 / Math.max(src.rows, src.cols)), S = new cv.Mat(); cv.resize(src, S, new cv.Size(0, 0), s, s, cv.INTER_AREA); cv.GaussianBlur(S, S, new cv.Size(0, 0), .9); cv.cvtColor(S, S, cv.COLOR_RGB2Lab);
  q = q.map(p => [p[0] * s, p[1] * s]); const cen = [0, 1].map(c => q.reduce((t, p) => t + p[c], 0) / 4), n = 81;
  const cur = q.map((a, i) => { const b = q[(i + 1) % 4], t = trace(S.data, S.cols, S.rows, a, b, cen); return Array.from({ length: n }, (_, j) => { const u = j / (n - 1), z = clip(t.f(u * 2 - 1), -9, 10) - .8; return [a[0] + u * (b[0] - a[0]) + z * t.N[0], a[1] + u * (b[1] - a[1]) + z * t.N[1]]; }); }); S.delete();
  const K = cur.map((r, i) => { const p = cur[(i + 3) % 4].slice(-8), d = [p[7][0] - p[0][0], p[7][1] - p[0][1]], e = [r[7][0] - r[0][0], r[7][1] - r[0][1]], x = r[0][0] - p[0][0], y = r[0][1] - p[0][1], t = (x * -e[1] + e[0] * y) / (d[0] * -e[1] + e[0] * d[1]); return [p[0][0] + d[0] * t, p[0][1] + d[1] * t]; });
  cur.forEach((c, i) => { const f = c[0].slice(), l = c[n - 1].slice(), a = K[i], b = K[(i + 1) % 4]; c.forEach((p, j) => { const u = j / (n - 1), y = (1 - u) ** 4, z = u ** 4; for (let k = 0; k < 2; k++) p[k] = (p[k] + y * (a[k] - f[k]) + z * (b[k] - l[k])) / s; }); });
  return { cur, K: K.map(p => [p[0] / s, p[1] / s]) };
}
const between = (x, X, Y) => { /* straight-line reading of a table of values; X goes up */ let a = 0, b = X.length - 1; if (x <= X[0]) return Y[0]; if (x >= X[b]) return Y[b]; while (b - a > 1) { const m = (a + b) >> 1; if (X[m] <= x) a = m; else b = m; } return Y[a] + (Y[b] - Y[a]) * (x - X[a]) / (X[b] - X[a] || 1); };
function warp(src, q) { /* straightens the cover along its real outline, so no table is left at the rim and nothing is cut off */
  const { cur, K } = outline(src, q), len = c => c.reduce((s, p, i) => i ? s + D2(p, c[i - 1]) : 0, 0), w = (len(cur[0]) + len(cur[2])) / 2, h = (len(cur[1]) + len(cur[3])) / 2, f = Math.min(1.35, 900 / Math.max(w, h)), W = Math.round(w * f), H = Math.round(h * f);
  const a = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, 1, 0, 1, 1, 0, 1]), b = cv.matFromArray(4, 1, cv.CV_32FC2, K.flat()), Mm = cv.getPerspectiveTransform(a, b), M = Array.from(Mm.data64F); [a, b, Mm].forEach(m => m.delete());
  const P = (x, y) => { const z = M[6] * x + M[7] * y + M[8]; return [(M[0] * x + M[1] * y + M[2]) / z, (M[3] * x + M[4] * y + M[5]) / z]; };
  const bend = (i, ax, n) => { /* how far the real side is from a straight one */
    const c = i < 2 ? cur[i] : cur[i].slice().reverse(), A = K[[0, 1, 3, 0][i]], B = K[[1, 2, 2, 3][i]], l = D2(A, B), d = [(B[0] - A[0]) / l, (B[1] - A[1]) / l], N = [-d[1], d[0]], al = c.map(p => (p[0] - A[0]) * d[0] + (p[1] - A[1]) * d[1]), off = c.map(p => (p[0] - A[0]) * N[0] + (p[1] - A[1]) * N[1]);
    return Array.from({ length: n }, (_, j) => { const t = (j + .5) / n, e = ax ? P(t, i ? 1 : 0) : P(i === 1 ? 1 : 0, t), z = between((e[0] - A[0]) * d[0] + (e[1] - A[1]) * d[1], al, off); return [N[0] * z, N[1] * z]; }); };
  const T = bend(0, 1, W), B = bend(2, 1, W), Lf = bend(3, 0, H), Rt = bend(1, 0, H), mx = new cv.Mat(H, W, cv.CV_32F), my = new cv.Mat(H, W, cv.CV_32F), o = new cv.Mat();
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) { const u = (x + .5) / W, v = (y + .5) / H, p = P(u, v); mx.data32F[i] = p[0] + (1 - v) * T[x][0] + v * B[x][0] + (1 - u) * Lf[y][0] + u * Rt[y][0]; my.data32F[i] = p[1] + (1 - v) * T[x][1] + v * B[x][1] + (1 - u) * Lf[y][1] + u * Rt[y][1]; }
  cv.remap(src, o, mx, my, cv.INTER_CUBIC, cv.BORDER_REPLICATE, new cv.Scalar()); mx.delete(); my.delete(); return o;
}
function calm(v, E, w, h) { /* glare may only grow where the picture itself gets brighter: plain paper beside dark words is not glare */
  const st = .0008, go = (i, j) => { const e = v[j] + Math.max(E[i] - E[j], 0) + st; if (e < v[i]) v[i] = e; };
  for (let r = 0; r < 8; r++) {
    const p = Float32Array.from(v); let mx = 0;
    for (let i = w; i < w * h; i++) go(i, i - w); for (let i = w * h - w - 1; i >= 0; i--) go(i, i + w);
    for (let y = 0; y < h; y++) { for (let x = 1; x < w; x++) go(y * w + x, y * w + x - 1); for (let x = w - 2; x >= 0; x--) go(y * w + x, y * w + x + 1); }
    for (let i = 0; i < w * h; i++) mx = Math.max(mx, p[i] - v[i]); if (mx < .003) break;
  }
}
function enhance(im) { /* im: RGB, 8 bit. Gives RGBA pixels. */
  const H = im.rows, W = im.cols, N = H * W, x = new Float32Array(N * 3), bin = [], mat = (h, w) => { const m = new cv.Mat(h, w, cv.CV_32F); bin.push(m); return m; }, size = new cv.Size(W, H), any = new cv.Size(0, 0), lum = j => x[j] * .299 + x[j + 1] * .587 + x[j + 2] * .114;
  for (let i = 0; i < N * 3; i++) x[i] = im.data[i] / 255;
  const C0 = new Float32Array(N), Y0 = new Float32Array(N); let sat = 0; for (let i = 0; i < N; i++) { const j = i * 3; C0[i] = Math.max(x[j], x[j + 1], x[j + 2]) - Math.min(x[j], x[j + 1], x[j + 2]); Y0[i] = lum(j); sat += C0[i] / N; }
  /* 1. glare is a bright veil on top of the print; the darkest spots nearby show how strong it is */
  const s = 220 / Math.max(H, W), sm = mat(1, 1); cv.resize(im, sm, any, s, s, cv.INTER_AREA); const h = sm.rows, w = sm.cols, n = h * w, m = mat(h, w), g0 = mat(h, w), v = mat(h, w), E = mat(h, w), t = mat(h, w);
  for (let i = 0; i < n; i++) { const j = i * 3, d = sm.data; m.data32F[i] = Math.min(d[j], d[j + 1], d[j + 2]) / 255; g0.data32F[i] = (d[j] * .299 + d[j + 1] * .587 + d[j + 2] * .114) / 255; }
  const r = Math.max(5, .075 * Math.min(h, w) | 0) | 1, el = q => { const k = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(q, q)); bin.push(k); return k; }, k1 = el(r), k2 = el((r >> 1) | 1), blur = (a, b, q) => cv.GaussianBlur(a, b, any, q);
  blur(m, t, .8); cv.erode(t, v, k1); cv.dilate(v, v, k2); cv.morphologyEx(t, E, cv.MORPH_CLOSE, k1); blur(E, E, 1.5); calm(v.data32F, E.data32F, w, h);
  { const box = a => cv.blur(a, a, new cv.Size(2 * r + 1, 2 * r + 1)), [mi, mp, ip, ii] = [0, 0, 0, 0].map(() => mat(h, w)), I = g0.data32F, p = v.data32F; /* keeps to the real edges of the patch */
    for (let i = 0; i < n; i++) { mi.data32F[i] = I[i]; mp.data32F[i] = p[i]; ip.data32F[i] = I[i] * p[i]; ii.data32F[i] = I[i] * I[i]; } [mi, mp, ip, ii].forEach(box);
    for (let i = 0; i < n; i++) { const a = mi.data32F[i], b = mp.data32F[i], c = (ip.data32F[i] - a * b) / (ii.data32F[i] - a * a + .004); ip.data32F[i] = c; ii.data32F[i] = b - c * a; } box(ip); box(ii);
    for (let i = 0; i < n; i++) p[i] = Math.min(ip.data32F[i] * I[i] + ii.data32F[i], m.data32F[i] + .02); }
  blur(v, v, r * .22); const base = pct(v.data32F, 25), g = v.data32F; for (let i = 0; i < n; i++) g[i] = clip(g[i] - base, 0, .75) * .85;
  const big = mat(1, 1), G = new Float32Array(N), top = mat(H, W); cv.resize(v, big, size, 0, 0, cv.INTER_CUBIC);
  for (let i = 0; i < N; i++) { const a = G[i] = clip(big.data32F[i], 0, .68); let q = 0; for (let c = i * 3; c < i * 3 + 3; c++) { x[c] = clip((x[c] - a) / (1 - a), 0, 1); if (x[c] > q) q = x[c]; } top.data32F[i] = q; }
  /* 2. even out the lamp light, looking only where there is no glare */
  const L = mat(1, 1), Wt = mat(h, w); cv.resize(top, L, new cv.Size(w, h), 0, 0, cv.INTER_AREA); for (let i = 0; i < n; i++) { Wt.data32F[i] = Math.exp(-((g[i] / .12) ** 2)) + .05; L.data32F[i] *= Wt.data32F[i]; }
  blur(L, L, 38); blur(Wt, t, 38); let up = 0, un = 0; for (let i = 0; i < n; i++) { L.data32F[i] /= t.data32F[i]; up += L.data32F[i] * Wt.data32F[i]; un += Wt.data32F[i]; }
  for (let i = 0; i < n; i++) L.data32F[i] = clip(Math.pow(up / un / Math.max(L.data32F[i], .08), .55), .78, 1.4);
  const ww = mat(1, 1); cv.resize(L, big, size, 0, 0, cv.INTER_CUBIC); cv.resize(Wt, ww, size); const p = [0, 0, 0]; let ws = 0;
  for (let i = 0; i < N; i++) { const a = ww.data32F[i]; ws += a; for (let c = 0; c < 3; c++) { const q = x[i * 3 + c] *= big.data32F[i]; p[c] += Math.pow(Math.min(q, 1), 6) * a; } }
  /* 3. undo the warm lamp, within limits */
  for (let c = 0; c < 3; c++) p[c] = Math.pow(p[c] / ws, 1 / 6); const pm = Math.max(...p), wb = p.map(q => clip(Math.pow(pm / q, .6), 1, 1.22)), Y = new Float32Array(N); let ok = [];
  for (let i = 0; i < N; i++) { const j = i * 3, c = clip((Math.min(x[j], x[j + 1], x[j + 2]) - .72) / .2, 0, 1); for (let q = 0; q < 3; q++) x[j + q] *= wb[q] * (1 - c) + c; Y[i] = lum(j); if (ww.data32F[i] > .6) ok.push(Y[i]); }
  /* 4. brighten a dull photo by its glare-free part */
  if (ok.length < .2 * N) ok = Y; const so = Float32Array.from(ok).sort(), at = q => { const i = (so.length - 1) * q / 100, f = Math.floor(i); return so[f] + (so[Math.min(f + 1, so.length - 1)] - so[f]) * (i - f); };
  const lo = Math.min(at(.7), .12) * .7, hi = clip(at(98), .6, 1), md = clip((at(50) - lo) / (hi - lo), 0, 1), gm = md < .45 ? clip(Math.log(Math.max(.45, md)) / Math.log(Math.max(md, .02)), .78, 1) : 1;
  /* 5. colours: dull covers get clearly more, colourful ones hardly any, plain paper stays white */
  const viv = 1.05 + .4 * clip((.36 - sat) / .2, 0, 1), O = new Float32Array(N * 3), y1 = mat(H, W);
  for (let i = 0; i < N; i++) {
    const j = i * 3, y = Math.max((Y[i] - lo) / (hi - lo), 0), z = Math.pow(clip(y > .85 ? .85 + .15 * Math.tanh((y - .85) / .15) : y, 0, 1), gm), k = clip(ww.data32F[i] * 1.25 - .2, 0, 1), y2 = k * z + (1 - k) * Math.min(z, Y[i]), f = y2 / Math.max(Y[i], .02), a = x[j] * f, b = x[j + 1] * f, c = x[j + 2] * f, ch = Math.max(a, b, c) - Math.min(a, b, c);
    const cap = viv * C0[i] * Math.pow(clip(y2 / Math.max(Y0[i], .05), 1, 1.6), .6) * Math.pow(1 - G[i], -.6), e = Math.min(1 + (viv - 1) * clip(ch / .12, 0, 1), cap / Math.max(ch, 1e-4));
    O[j] = clip(y2 + (a - y2) * e, 0, 1); O[j + 1] = clip(y2 + (b - y2) * e, 0, 1); O[j + 2] = clip(y2 + (c - y2) * e, 0, 1); y1.data32F[i] = O[j] * .299 + O[j + 1] * .587 + O[j + 2] * .114;
  }
  blur(y1, big, 1.3); const out = new Uint8ClampedArray(N * 4); /* sharpen light and dark only, never the colours */
  for (let i = 0; i < N; i++) { const d = (y1.data32F[i] - big.data32F[i]) * .35; for (let c = 0; c < 3; c++) out[i * 4 + c] = (O[i * 3 + c] + d) * 255; out[i * 4 + 3] = 255; }
  bin.forEach(q => q.delete()); return new ImageData(out, W, H);
}
async function clean(bytes) {
  await start(); const pic = await createImageBitmap(new Blob([bytes], { type: "image/jpeg" })), k = Math.min(1, 1600 / Math.max(pic.width, pic.height)), W = Math.round(pic.width * k), H = Math.round(pic.height * k);
  const c = new OffscreenCanvas(W, H), g = c.getContext("2d", { willReadFrequently: true }); g.imageSmoothingQuality = "high"; g.drawImage(pic, 0, 0, W, H); pic.close();
  const rgba = cv.matFromImageData(g.getImageData(0, 0, W, H)), src = new cv.Mat(); cv.cvtColor(rgba, src, cv.COLOR_RGBA2RGB); rgba.delete(); c.width = c.height = 1;
  try {
    const f = find(src); if (f) { f.Q = whole(src, f.Q); f.edge = f.edgeOf(f.Q); } if (!f || f.sc < .85 || f.edge < 14 || f.ang > .22 || f.cut) return { none: f ? `unsure ${f.sc.toFixed(2)} ${f.edge.toFixed(0)}` : "no book", quad: f && f.Q };
    const cut = warp(src, f.Q), px = enhance(cut); cut.delete(); const o = new OffscreenCanvas(px.width, px.height); o.getContext("2d").putImageData(px, 0, 0);
    const out = await (await o.convertToBlob({ type: "image/jpeg", quality: .86 })).arrayBuffer(); o.width = o.height = 1; return { bytes: out, quad: f.Q, sc: f.sc, edge: f.edge };
  } finally { src.delete(); }
}
let turn = Promise.resolve();
self.onmessage = e => { const { id, bytes } = e.data; turn = turn.then(() => clean(bytes)).then(r => self.postMessage({ id, ...r }, r.bytes ? [r.bytes] : []), err => self.postMessage({ id, none: String(err && err.message || err) })); };
