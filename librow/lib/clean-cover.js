/* Lib'row cover cleaner. Runs on her own phone or computer: finds the book in a photo, cuts away the table,
   straightens it (same proportions, nothing stretched), softens glare and evens out the light. Colours stay close to the photo: dull ones get a small lift, never an unrealistic one. Plain picture maths, no AI.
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
function warp(src, q) {
  const cx = q.reduce((s, p) => s + p[0], 0) / 4, cy = q.reduce((s, p) => s + p[1], 0) / 4, w = (D2(q[0], q[1]) + D2(q[2], q[3])) / 2, h = (D2(q[1], q[2]) + D2(q[3], q[0])) / 2, f = Math.min(1.35, 900 / Math.max(w, h)), W = Math.round(w * f), H = Math.round(h * f);
  const a = cv.matFromArray(4, 1, cv.CV_32FC2, q.flatMap(p => [cx + (p[0] - cx) * .998, cy + (p[1] - cy) * .998])), b = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, W, 0, W, H, 0, H]), M = cv.getPerspectiveTransform(a, b), o = new cv.Mat();
  cv.warpPerspective(src, o, M, new cv.Size(W, H), cv.INTER_CUBIC, cv.BORDER_REPLICATE, new cv.Scalar()); [a, b, M].forEach(m => m.delete()); return o;
}
function enhance(im) { /* im: RGB, 8 bit. Gives RGBA pixels. */
  const H = im.rows, W = im.cols, N = H * W, x = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) x[i] = im.data[i] / 255;
  const cap = new Float32Array(N); for (let i = 0; i < N; i++) { const j = i * 3; cap[i] = Math.max(x[j], x[j + 1], x[j + 2]) - Math.min(x[j], x[j + 1], x[j + 2]); } /* how colourful the photo is */
  const viv = 1.04 + .18 * clip((.34 - cap.reduce((a, b) => a + b, 0) / N) / .22, 0, 1); /* dull photos may get up to a fifth more colour, bright ones hardly any */
  const s = 160 / Math.max(H, W), sm = new cv.Mat(), size = new cv.Size(W, H); cv.resize(im, sm, new cv.Size(0, 0), s, s, cv.INTER_AREA);
  const h = sm.rows, w = sm.cols, m = new cv.Mat(h, w, cv.CV_32F); for (let i = 0; i < h * w; i++) m.data32F[i] = Math.min(sm.data[i * 3], sm.data[i * 3 + 1], sm.data[i * 3 + 2]) / 255; sm.delete();
  const r = Math.max(5, .11 * Math.min(h, w) | 0) | 1, k = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(r, r)), big = new cv.Mat();
  cv.GaussianBlur(m, m, new cv.Size(0, 0), 1); cv.erode(m, m, k); cv.GaussianBlur(m, m, new cv.Size(0, 0), r * .55); k.delete();
  const base = pct(m.data32F, 25); for (let i = 0; i < h * w; i++) m.data32F[i] = clip(m.data32F[i] - base, 0, .75) * .8;
  cv.resize(m, big, size, 0, 0, cv.INTER_CUBIC); const top = new cv.Mat(H, W, cv.CV_32F);
  for (let i = 0; i < N; i++) { const g = clip(big.data32F[i], 0, .7); let t = 0; cap[i] /= Math.sqrt(1 - g); for (let c = i * 3; c < i * 3 + 3; c++) { x[c] = clip((x[c] - g) / (1 - g), 0, 1); if (x[c] > t) t = x[c]; } top.data32F[i] = t; }
  const lit = new cv.Mat(); cv.resize(top, lit, new cv.Size(0, 0), s, s, cv.INTER_AREA); cv.GaussianBlur(lit, lit, new cv.Size(0, 0), 32); top.delete(); let mean = 0; for (const v of lit.data32F) mean += v; mean /= lit.data32F.length;
  for (let i = 0; i < lit.data32F.length; i++) lit.data32F[i] = clip(Math.pow(mean / Math.max(lit.data32F[i], .08), .45), .75, 1.35);
  cv.resize(lit, big, size, 0, 0, cv.INTER_CUBIC); const p = [0, 0, 0];
  for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) { const v = x[i * 3 + c] *= big.data32F[i]; p[c] += Math.pow(Math.min(v, 1), 6); }
  [m, big, lit].forEach(q => q.delete()); for (let c = 0; c < 3; c++) p[c] = Math.pow(p[c] / N, 1 / 6); const pm = Math.max(...p), wb = p.map(v => clip(Math.pow(pm / v, .6), 1, 1.22));
  const Y = new Float32Array(N); for (let i = 0; i < N; i++) { const j = i * 3, c = clip((Math.min(x[j], x[j + 1], x[j + 2]) - .72) / .2, 0, 1); for (let q = 0; q < 3; q++) x[j + q] *= wb[q] * (1 - c) + c; Y[i] = x[j] * .299 + x[j + 1] * .587 + x[j + 2] * .114; }
  const so = Float32Array.from(Y).sort(), at = q => { const i = (N - 1) * q / 100, f = Math.floor(i); return so[f] + (so[Math.min(f + 1, N - 1)] - so[f]) * (i - f); };
  const lo = Math.min(at(.7), .05) * .5, hi = Math.max(at(98.5), .82), md = clip((at(50) - lo) / (hi - lo), 0, 1), gm = md < .42 ? clip(Math.log(Math.max(.42, md)) / Math.log(Math.max(md, .02)), .85, 1) : 1;
  const o = new cv.Mat(H, W, cv.CV_32FC3), O = o.data32F, y1 = new cv.Mat(H, W, cv.CV_32F);
  for (let i = 0; i < N; i++) {
    const j = i * 3, y = Math.max((Y[i] - lo) / (hi - lo), 0), t = Math.pow(clip(y > .9 ? .9 + .1 * Math.tanh((y - .9) / .1) : y, 0, 1), gm), f = t / Math.max(Y[i], .02), a = x[j] * f, b = x[j + 1] * f, c = x[j + 2] * f, k = Math.min(viv, viv * cap[i] / Math.max(Math.max(a, b, c) - Math.min(a, b, c), 1e-4));
    O[j] = clip(t + (a - t) * k, 0, 1); O[j + 1] = clip(t + (b - t) * k, 0, 1); O[j + 2] = clip(t + (c - t) * k, 0, 1); y1.data32F[i] = O[j] * .299 + O[j + 1] * .587 + O[j + 2] * .114;
  }
  const bl = new cv.Mat(); cv.GaussianBlur(y1, bl, new cv.Size(0, 0), 1.3); const out = new Uint8ClampedArray(N * 4); /* sharpen light and dark only, never the colours */
  for (let i = 0; i < N; i++) { const d = (y1.data32F[i] - bl.data32F[i]) * .35; for (let c = 0; c < 3; c++) out[i * 4 + c] = (O[i * 3 + c] + d) * 255; out[i * 4 + 3] = 255; }
  y1.delete();
  o.delete(); bl.delete(); return new ImageData(out, W, H);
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
