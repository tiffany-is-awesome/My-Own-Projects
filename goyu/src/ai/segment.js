// On-device garment cut-out ("GrabCut"): no AI service, nothing leaves the device.
//
//   1. Start from a rough guess: the photo's edges are background, the middle is probably the garment.
//   2. Learn the colors of each side with a small color model (a mixture of 5 colors each).
//   3. Find the best boundary between them with a graph cut: each pixel prefers the side whose colors it matches,
//      and neighbouring pixels prefer to stay together unless there's a sharp edge between them.
//   4. Repeat 2–3 a few times, so the color models improve.
//   5. Clean up: keep every big part of the garment (a fold or a belt line can split it in two: both halves stay),
//      fill small holes, drop crumbs; then place the outline precisely at full size.
//
// Works on plain pixel arrays ({ data, width, height }, RGBA), so it is tested without a browser.

const K = 5;          // colors per side
const GAMMA = 50;     // how much neighbours want the same side
const ITER = 4;

// ── a tiny Gaussian mixture in RGB (diagonal covariance: fast, good enough here)
function fitGMM(samples, k = K) {
  const n = samples.length / 3;
  if (n < k) return null;
  // k-means++-ish init: spread over the samples
  let cent = [];
  for (let j = 0; j < k; j++) { const i = Math.floor(((j + 0.5) / k) * n) * 3; cent.push([samples[i], samples[i + 1], samples[i + 2]]); }
  const lab = new Uint8Array(n);
  for (let it = 0; it < 6; it++) {
    for (let i = 0; i < n; i++) {
      const r = samples[i * 3], g = samples[i * 3 + 1], b = samples[i * 3 + 2];
      let bj = 0, bd = Infinity;
      for (let j = 0; j < k; j++) { const c = cent[j]; const d = (r - c[0]) ** 2 + (g - c[1]) ** 2 + (b - c[2]) ** 2; if (d < bd) { bd = d; bj = j; } }
      lab[i] = bj;
    }
    const s = Array.from({ length: k }, () => [0, 0, 0, 0]);
    for (let i = 0; i < n; i++) { const t = s[lab[i]]; t[0] += samples[i * 3]; t[1] += samples[i * 3 + 1]; t[2] += samples[i * 3 + 2]; t[3]++; }
    cent = s.map((t, j) => (t[3] ? [t[0] / t[3], t[1] / t[3], t[2] / t[3]] : cent[j]));
  }
  const comps = [];
  for (let j = 0; j < k; j++) {
    let cnt = 0; const m = [0, 0, 0], v = [0, 0, 0];
    for (let i = 0; i < n; i++) if (lab[i] === j) { cnt++; for (let c = 0; c < 3; c++) m[c] += samples[i * 3 + c]; }
    if (!cnt) continue;
    for (let c = 0; c < 3; c++) m[c] /= cnt;
    for (let i = 0; i < n; i++) if (lab[i] === j) for (let c = 0; c < 3; c++) v[c] += (samples[i * 3 + c] - m[c]) ** 2;
    for (let c = 0; c < 3; c++) v[c] = v[c] / cnt + 36; // floor: avoid over-confident components
    comps.push({ w: cnt / n, m, v, norm: Math.log(cnt / n) - 0.5 * Math.log(v[0] * v[1] * v[2]) });
  }
  return comps;
}
/** -log p(color | model) */
function nll(comps, r, g, b) {
  let best = -Infinity;
  for (const c of comps) {
    const l = c.norm - 0.5 * ((r - c.m[0]) ** 2 / c.v[0] + (g - c.m[1]) ** 2 / c.v[1] + (b - c.m[2]) ** 2 / c.v[2]);
    if (l > best) best = l; // max instead of log-sum-exp: plenty here, and fast
  }
  return -best;
}

// ── max-flow / min-cut on the pixel grid (Dinic's algorithm on typed arrays)
function makeGraph(nNodes, maxEdges) {
  return { n: nNodes, head: new Int32Array(nNodes).fill(-1), to: new Int32Array(maxEdges), next: new Int32Array(maxEdges), cap: new Float32Array(maxEdges), m: 0 };
}
function addEdge(G, u, v, c1, c2) {
  let e = G.m++; G.to[e] = v; G.cap[e] = c1; G.next[e] = G.head[u]; G.head[u] = e;
  e = G.m++; G.to[e] = u; G.cap[e] = c2; G.next[e] = G.head[v]; G.head[v] = e;
}
function maxflow(G, s, t) {
  const level = new Int32Array(G.n), it = new Int32Array(G.n), q = new Int32Array(G.n);
  const stackV = new Int32Array(G.n), stackE = new Int32Array(G.n);
  for (;;) {
    level.fill(-1); level[s] = 0; let qh = 0, qt = 0; q[qt++] = s;
    while (qh < qt) { const u = q[qh++]; for (let e = G.head[u]; e !== -1; e = G.next[e]) if (G.cap[e] > 1e-6 && level[G.to[e]] < 0) { level[G.to[e]] = level[u] + 1; q[qt++] = G.to[e]; } }
    if (level[t] < 0) break;
    it.set(G.head);
    // iterative DFS for blocking flow
    for (;;) {
      let sp = 0; stackV[0] = s; let found = false;
      while (sp >= 0) {
        const u = stackV[sp];
        if (u === t) { found = true; break; }
        let e = it[u];
        while (e !== -1 && !(G.cap[e] > 1e-6 && level[G.to[e]] === level[u] + 1)) e = G.next[e];
        it[u] = e;
        if (e === -1) { level[u] = -1; sp--; if (sp >= 0) it[stackV[sp]] = G.next[it[stackV[sp]]]; continue; }
        stackE[sp] = e; stackV[++sp] = G.to[e];
      }
      if (!found) break;
      let f = Infinity; for (let i = 0; i < sp; i++) f = Math.min(f, G.cap[stackE[i]]);
      for (let i = 0; i < sp; i++) { G.cap[stackE[i]] -= f; G.cap[stackE[i] ^ 1] += f; }
    }
  }
  // source side = reachable from s in the residual graph
  const side = new Uint8Array(G.n); let qh = 0, qt = 0; q[qt++] = s; side[s] = 1;
  while (qh < qt) { const u = q[qh++]; for (let e = G.head[u]; e !== -1; e = G.next[e]) if (G.cap[e] > 1e-6 && !side[G.to[e]]) { side[G.to[e]] = 1; q[qt++] = G.to[e]; } }
  return side;
}

// ── helpers
function downscale(img, maxSide) {
  const { width: W, height: H, data } = img;
  const sc = Math.min(1, maxSide / Math.max(W, H));
  const w = Math.max(8, Math.round(W * sc)), h = Math.max(8, Math.round(H * sc));
  const out = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // box filter over the source area
    const x0 = Math.floor((x * W) / w), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * W) / w));
    const y0 = Math.floor((y * H) / h), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * H) / h));
    let r = 0, g = 0, b = 0, n = 0;
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { const i = (yy * W + xx) * 4; r += data[i]; g += data[i + 1]; b += data[i + 2]; n++; }
    const o = (y * w + x) * 3; out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n;
  }
  return { w, h, px: out };
}
function components(mask, w, h) {
  const N = w * h, label = new Int32Array(N).fill(-1), sizes = []; const st = new Int32Array(N);
  for (let p0 = 0; p0 < N; p0++) {
    if (!mask[p0] || label[p0] >= 0) continue;
    const id = sizes.length; let sp = 0, size = 0; st[sp++] = p0; label[p0] = id;
    while (sp) {
      const p = st[--sp]; size++;
      const x = p % w, y = (p / w) | 0;
      if (x > 0 && mask[p - 1] && label[p - 1] < 0) { label[p - 1] = id; st[sp++] = p - 1; }
      if (x < w - 1 && mask[p + 1] && label[p + 1] < 0) { label[p + 1] = id; st[sp++] = p + 1; }
      if (y > 0 && mask[p - w] && label[p - w] < 0) { label[p - w] = id; st[sp++] = p - w; }
      if (y < h - 1 && mask[p + w] && label[p + w] < 0) { label[p + w] = id; st[sp++] = p + w; }
    }
    sizes.push(size);
  }
  return { label, sizes };
}

/**
 * Segment the garment. `img` = { data (RGBA), width, height }. `hint` (optional) = Uint8Array of the same size,
 * 1 where a first quick guess thinks there is background. Returns { alpha: Uint8ClampedArray (0..255 per pixel), coverage }.
 */
const main = (F) => (F || []).filter((c) => c.w > 0.12);
/**
 * Thin parts (straps, laces, strings) are too thin to survive the small working image. At full size, grow from the
 * cut-out's edge into neighbouring pixels whose own color is clearly one of the garment's main colors. Capped: if it would add more than
 * 2.5% of the photo it is leaking into the background, so it is undone. Returns how many pixels were added.
 */
function growThin(alpha, d, W, H, F, B) {
  if (!F || !B) return 0;
  const M = main(F);
  if (!M.length) return 0;
  const N = W * H, cap = N * 0.025;
  const mainLike = (p) => { const i = p * 4; return M.some((c) => (d[i] - c.m[0]) ** 2 + (d[i + 1] - c.m[1]) ** 2 + (d[i + 2] - c.m[2]) ** 2 < 45 * 45); };
  const pfOf = (p) => { const i = p * 4; const lf = -nll(F, d[i], d[i + 1], d[i + 2]), lb = -nll(B, d[i], d[i + 1], d[i + 2]); return lf - lb; };
  const added = [];
  const queue = new Int32Array(N); let qh = 0, qt = 0;
  for (let p = 0; p < N; p++) if (alpha[p]) {
    const x = p % W;
    if ((x > 0 && !alpha[p - 1]) || (x < W - 1 && !alpha[p + 1]) || (p >= W && !alpha[p - W]) || (p < N - W && !alpha[p + W])) queue[qt++] = p;
  }
  const seen = new Uint8Array(N);
  while (qh < qt) {
    const p = queue[qh++], x = p % W;
    for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) {
      if (q < 0 || q >= N || alpha[q] || seen[q]) continue;
      seen[q] = 1;
      if (pfOf(q) > 4.5 && mainLike(q)) { // about 99% garment by color, and one of its main colors
        alpha[q] = 255; added.push(q); queue[qt++] = q;
        if (added.length > cap) { for (const r of added) alpha[r] = 0; return 0; }
      }
    }
  }
  return added.length;
}

// square min/max filter (separable), radius r
function morph(m, W, H, r, isMax) {
  const t = new Uint8Array(W * H), o = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let v = isMax ? 0 : 1;
    for (let k = -r; k <= r; k++) { const xx = x + k; const q = xx < 0 || xx >= W ? (isMax ? 0 : 0) : m[y * W + xx] ? 1 : 0; v = isMax ? v | q : v & q; if (isMax ? v : !v) break; }
    t[y * W + x] = v;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let v = isMax ? 0 : 1;
    for (let k = -r; k <= r; k++) { const yy = y + k; const q = yy < 0 || yy >= H ? 0 : t[yy * W + x]; v = isMax ? v | q : v & q; if (isMax ? v : !v) break; }
    o[y * W + x] = v;
  }
  return o;
}
/**
 * A crumb or bit of lint just touching the garment: shrink the mask a little (so anything joined by a thin neck comes
 * apart), and drop the small pieces whose color is unlike the garment's main colors; everything else (thin straps
 * included) is left exactly as it was. Returns how many pixels were removed.
 */
function dropAppendages(alpha, d, W, H, mainColors) {
  const N = W * H;
  let removed = 0;
  if (mainColors.length) for (const f of [0.004, 0.008]) { // a thin neck, then a wider one
    const r = Math.max(2, Math.round(Math.min(W, H) * f));
    const er = morph(alpha, W, H, r, false);
    const { label, sizes } = components(er, W, H);
    if (sizes.length < 2) continue;
    const big = Math.max(...sizes);
    const sums = sizes.map(() => [0, 0, 0]);
    for (let p = 0; p < N; p++) if (er[p]) { const t = sums[label[p]], i = p * 4; t[0] += d[i]; t[1] += d[i + 1]; t[2] += d[i + 2]; }
    const drop = sizes.map((n, l) => {
      if (n >= big * 0.03) return false;
      const m = sums[l].map((v) => v / n);
      return mainColors.every((c) => (m[0] - c.m[0]) ** 2 + (m[1] - c.m[1]) ** 2 + (m[2] - c.m[2]) ** 2 > 45 * 45);
    });
    if (!drop.some(Boolean)) continue;
    const dm = new Uint8Array(N), km = new Uint8Array(N);
    for (let p = 0; p < N; p++) if (er[p]) (drop[label[p]] ? dm : km)[p] = 1;
    const nearDrop = morph(dm, W, H, 2 * r + 1, true), nearKeep = morph(km, W, H, r + 1, true);
    for (let p = 0; p < N; p++) if (alpha[p] && nearDrop[p] && !nearKeep[p]) { alpha[p] = 0; removed++; }
  }
  // specks: leftovers of what was removed, and crumbs the edge check let through on their own
  const { label, sizes } = components(alpha, W, H);
  if (!sizes.length) return removed;
  const big = Math.max(...sizes);
  for (let p = 0; p < N; p++) if (alpha[p] && sizes[label[p]] < big * 0.003) { alpha[p] = 0; removed++; }
  return removed;
}

export function segmentGarment(img, hint = null, { maxSide = 150 } = {}) {
  const { width: W, height: H } = img;
  const { w, h, px } = downscale(img, maxSide);
  const N = w * h;
  const band = Math.max(2, Math.round(Math.min(w, h) * 0.03));
  // trimap: 0 = surely background (the border band), 2 = unknown
  const tri = new Uint8Array(N).fill(2);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x < band || y < band || x >= w - band || y >= h - band) tri[y * w + x] = 0;
  // the first guess of which pixels are garment: the interior, sharpened by the hint when it looks sensible
  let fg = new Uint8Array(N);
  let hinted = 0;
  if (hint) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const sx = Math.min(W - 1, Math.floor(((x + 0.5) * W) / w)), sy = Math.min(H - 1, Math.floor(((y + 0.5) * H) / h));
      const p = y * w + x; fg[p] = tri[p] && !hint[sy * W + sx] ? 1 : 0; hinted += fg[p];
    }
  }
  if (!hint || hinted < N * 0.03 || hinted > N * 0.95) {
    // colors seen along the photo's edges start as background, wherever they are (a shadow beside the garment);
    // everything else in the middle starts as garment
    const bandS = []; for (let p = 0; p < N; p++) if (!tri[p]) bandS.push(px[p * 3], px[p * 3 + 1], px[p * 3 + 2]);
    const edgeColors = fitGMM(bandS, 6) || [];
    let n = 0;
    for (let p = 0; p < N; p++) {
      if (!tri[p]) { fg[p] = 0; continue; }
      const a = p * 3;
      const r = px[a], g = px[a + 1], b = px[a + 2], sum = r + g + b + 1;
      const near = edgeColors.some((c) => {
        if ((r - c.m[0]) ** 2 + (g - c.m[1]) ** 2 + (b - c.m[2]) ** 2 < 26 * 26 + 2 * (c.v[0] + c.v[1] + c.v[2]) / 3) return true;
        // a shadow: the same tint as the background, just darker
        const cs = c.m[0] + c.m[1] + c.m[2] + 1, ratio = sum / cs;
        const tint = Math.abs(r / sum - c.m[0] / cs) + Math.abs(g / sum - c.m[1] / cs) + Math.abs(b / sum - c.m[2] / cs);
        return ratio > 0.55 && ratio < 0.98 && tint < 0.025;
      });
      fg[p] = near ? 0 : 1; n += fg[p];
    }
    if (n < N * 0.03) for (let p = 0; p < N; p++) fg[p] = tri[p] ? 1 : 0; // nothing stood out: the whole middle
  }

  // smoothness weights (8-neighbourhood), from the average color contrast (beta)
  const nbrs = [[1, 0, 1], [0, 1, 1], [1, 1, Math.SQRT1_2], [-1, 1, Math.SQRT1_2]];
  let sum = 0, cnt = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (const [dx, dy] of nbrs) {
    const xx = x + dx, yy = y + dy; if (xx < 0 || yy >= h || xx >= w) continue;
    const a = (y * w + x) * 3, b = (yy * w + xx) * 3;
    sum += (px[a] - px[b]) ** 2 + (px[a + 1] - px[b + 1]) ** 2 + (px[a + 2] - px[b + 2]) ** 2; cnt++;
  }
  const beta = 1 / (2 * Math.max(1, sum / cnt));

  const grabcut = (iters) => { for (let iter = 0; iter < iters; iter++) {
    const fS = [], bS = [];
    for (let p = 0; p < N; p++) { const a = p * 3; (fg[p] ? fS : bS).push(px[a], px[a + 1], px[a + 2]); }
    const F = fitGMM(fS), B = fitGMM(bS);
    if (!F || !B) break;
    const S = N, T = N + 1;
    const G = makeGraph(N + 2, (N * 2 + N * 4) * 2 + 16);
    for (let p = 0; p < N; p++) {
      const a = p * 3;
      if (tri[p] === 0) { addEdge(G, p, T, 1e9, 0); continue; }
      // cost of calling p background = how garment-like it is, and the other way round
      const toBg = nll(F, px[a], px[a + 1], px[a + 2]), toFg = nll(B, px[a], px[a + 1], px[a + 2]);
      const mn = Math.min(toBg, toFg);
      addEdge(G, S, p, toFg - mn, 0);   // cut this (p goes to background side) costs toFg - mn
      addEdge(G, p, T, toBg - mn, 0);
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (const [dx, dy, dist] of nbrs) {
      const xx = x + dx, yy = y + dy; if (xx < 0 || yy >= h || xx >= w) continue;
      const p = y * w + x, q = yy * w + xx, a = p * 3, b = q * 3;
      const d2 = (px[a] - px[b]) ** 2 + (px[a + 1] - px[b + 1]) ** 2 + (px[a + 2] - px[b + 2]) ** 2;
      const wgt = GAMMA * dist * Math.exp(-beta * d2);
      addEdge(G, p, q, wgt, wgt);
    }
    const side = maxflow(G, S, T);
    let changed = 0;
    for (let p = 0; p < N; p++) { const v = side[p] ? 1 : 0; if (v !== fg[p]) changed++; fg[p] = v; }
    if (changed < N * 0.002) break;
  } };
  grabcut(ITER);

  // Bands the garment's own colors can't explain (white stripes on a white bed): a short vertical gap with garment
  // above AND below, in the same column, is part of the garment. Only vertical, so the space between trouser legs
  // (open at the bottom) or under a sleeve (nothing below it) is never filled.
  const maxGap = Math.round(h * 0.1);
  for (let x = 0; x < w; x++) {
    let last = -1;
    for (let y = 0; y < h; y++) {
      if (!fg[y * w + x]) continue;
      if (last >= 0 && y - last > 1 && y - last - 1 <= maxGap) for (let yy = last + 1; yy < y; yy++) fg[yy * w + x] = 1;
      last = y;
    }
  }

  // clean-up: keep every big part (not only the largest), drop crumbs, fill small holes
  let { label, sizes } = components(fg, w, h);
  if (sizes.length) {
    const big = Math.max(...sizes);
    for (let p = 0; p < N; p++) if (fg[p] && sizes[label[p]] < Math.max(big * 0.12, N * 0.004)) fg[p] = 0;
  }
  const inv = new Uint8Array(N); for (let p = 0; p < N; p++) inv[p] = fg[p] ? 0 : 1;
  ({ label, sizes } = components(inv, w, h));
  const touchesEdge = new Set();
  for (let x = 0; x < w; x++) { touchesEdge.add(label[x]); touchesEdge.add(label[(h - 1) * w + x]); }
  for (let y = 0; y < h; y++) { touchesEdge.add(label[y * w]); touchesEdge.add(label[y * w + w - 1]); }
  for (let p = 0; p < N; p++) if (inv[p] && !touchesEdge.has(label[p]) && sizes[label[p]] < N * 0.012) fg[p] = 1; // small enclosed holes

  // back to full size: smooth the small mask, then settle the uncertain edge pixels by color at full resolution
  const fSamples = [], bSamples = [];
  for (let p = 0; p < N; p += 2) { const a = p * 3; (fg[p] ? fSamples : bSamples).push(px[a], px[a + 1], px[a + 2]); }
  const F = fitGMM(fSamples), B = fitGMM(bSamples);
  const alpha = new Uint8ClampedArray(W * H);
  const sample = (fx, fy) => { // bilinear on the small mask
    const x = Math.min(w - 1.001, Math.max(0, fx)), y = Math.min(h - 1.001, Math.max(0, fy));
    const x0 = Math.floor(x), y0 = Math.floor(y), tx = x - x0, ty = y - y0, i = y0 * w + x0;
    return (fg[i] * (1 - tx) + fg[i + 1] * tx) * (1 - ty) + (fg[i + w] * (1 - tx) + fg[i + w + 1] * tx) * ty;
  };
  // the edge zone: within 2 small-mask pixels of the outline; there each pixel is decided by its own color too
  const zone = new Uint8Array(N);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = y * w + x;
    for (let dy = -2; dy <= 2 && !zone[p]; dy++) for (let dx = -2; dx <= 2; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < w && yy < h && fg[yy * w + xx] !== fg[p]) { zone[p] = 1; break; }
    }
  }
  let cov = 0;
  const d = img.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const sx = Math.min(w - 1, Math.floor((x * w) / W)), sy = Math.min(h - 1, Math.floor((y * h) / H));
    const v = sample(((x + 0.5) * w) / W - 0.5, ((y + 0.5) * h) / H - 0.5);
    let a;
    if (!zone[sy * w + sx]) a = v >= 0.5 ? 255 : 0;
    else if (F && B) { // on the edge: decide by this pixel's own color
      const i = (y * W + x) * 4;
      const lf = -nll(F, d[i], d[i + 1], d[i + 2]), lb = -nll(B, d[i], d[i + 1], d[i + 2]);
      const pf = 1 / (1 + Math.exp(Math.max(-30, Math.min(30, lb - lf)))); // P(garment | color)
      a = 0.35 * v + 0.65 * pf > 0.5 ? 255 : 0;
    } else a = v >= 0.5 ? 255 : 0;
    alpha[y * W + x] = a; if (a) cov++;
  }
  cov += growThin(alpha, d, W, H, F, B);
  cov -= dropAppendages(alpha, d, W, H, main(F));
  // a one-pixel soft edge
  const soft = Uint8ClampedArray.from(alpha);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const p = y * W + x; if (!alpha[p]) continue;
    if (!alpha[p - 1] || !alpha[p + 1] || !alpha[p - W] || !alpha[p + W]) soft[p] = 170;
  }
  return { alpha: soft, coverage: cov / (W * H) };
}
