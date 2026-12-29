/* Lib'row title reader: finds and reads the words on a book cover photo.
   Runs as a web worker on the owner's own device. The photo is never sent anywhere.
   Models: PaddleOCR PP-OCRv6 small (Apache-2.0). Engine: onnxruntime-web (MIT). */
let det, rec, ready;
/* the letters the reading model can pick, in its own order (0 is "no letter") */
let letters = [];
/* keeps its files on the device, so they only download once */
async function getFile(u) {
  let box = null; try { box = await caches.open("librow-title-reader-2"); const old = await box.match(u); if (old) return old; } catch (e) { /* private window */ }
  const r = await fetch(u); if (!r.ok) throw new Error("Couldn't load the title reader");
  if (box) try { await box.put(u, r.clone()); } catch (e) { /* no room: it just loads again next time */ }
  return r;
}

function start(paths) {
  if (!ready) ready = (async () => {
    /* the engine asks to be allowed 4 GB at most, and some iPhones say no to that. It needs far less */
    const Mem = WebAssembly.Memory;
    WebAssembly.Memory = function (o) { if (!o || !o.shared || !(o.maximum > 16384)) return new Mem(o); let e; for (const m of [16384, 12288, 8192]) try { return new Mem({ ...o, maximum: m }); } catch (x) { e = x; } throw e; };
    WebAssembly.Memory.prototype = Mem.prototype;
    importScripts(paths.ort);
    ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = paths.wasm; if (paths.engine) ort.env.wasm.wasmBinary = await (await getFile(paths.engine)).arrayBuffer();
    const load = async u => ort.InferenceSession.create(new Uint8Array(await (await getFile(u)).arrayBuffer()), { executionProviders: ["wasm"], enableCpuMemArena: false, enableMemPattern: false });
    letters = await (await getFile(paths.letters)).json(); det = await load(paths.det); rec = await load(paths.rec);
  })().catch(e => { ready = null; throw e; });
  return ready;
}

/* step 1: where on the photo is there text? */
async function findText(img, tilt = 0, max = 960) {
  /* tilt looks at the photo as if it was turned, so slanted words lie flat */
  const C = Math.cos(tilt * Math.PI / 180), D = Math.sin(tilt * Math.PI / 180), fw = Math.abs(img.width * C) + Math.abs(img.height * D), fh = Math.abs(img.width * D) + Math.abs(img.height * C), mx = img.width / 2, my = img.height / 2;
  const at = (x, y) => [mx + (x - fw / 2) * C - (y - fh / 2) * D, my + (x - fw / 2) * D + (y - fh / 2) * C];
  const s = Math.min(1, max / Math.max(fw, fh)), W = Math.max(32, Math.round(fw * s / 32) * 32), H = Math.max(32, Math.round(fh * s / 32) * 32);
  const x = new Float32Array(3 * W * H), mean = [.485, .456, .406], std = [.229, .224, .225], sx = fw / W, sy = fh / H;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const [qx, qy] = at((i + .5) * sx - .5, (j + .5) * sy - .5), p = pixel(img, qx, qy); for (let c = 0; c < 3; c++) x[c * W * H + j * W + i] = (p[2 - c] / 255 - mean[c]) / std[c]; }
  const out = await det.run({ [det.inputNames[0]]: new ort.Tensor("float32", x, [1, 3, H, W]) }), map = out[det.outputNames[0]].data;
  const seen = new Uint8Array(W * H), boxes = [], stack = [];
  for (let k = 0; k < W * H; k++) {
    if (seen[k] || map[k] <= .3) continue;
    /* gather one blob of text, keeping the left and right end of every row: enough to find its tilt */
    let n = 0, sum = 0; const rows = new Map(); seen[k] = 1; stack.push(k);
    while (stack.length) {
      const q = stack.pop(), qx = q % W, qy = (q - qx) / W; n++; sum += map[q];
      const r = rows.get(qy); if (!r) rows.set(qy, [qx, qx]); else { if (qx < r[0]) r[0] = qx; if (qx > r[1]) r[1] = qx; }
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = qx + dx, ny = qy + dy, m = ny * W + nx; if (nx >= 0 && ny >= 0 && nx < W && ny < H && !seen[m] && map[m] > .3) { seen[m] = 1; stack.push(m); } }
    }
    if (n < 24 || sum / n < .5) continue;
    let best = null;
    for (let a = -45; a < 45; a += 1.5) {
      const c = Math.cos(a * Math.PI / 180), d = Math.sin(a * Math.PI / 180); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
      rows.forEach((r, y) => { for (const px of r) { const u = px * c + y * d, v = -px * d + y * c; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; } });
      const w = u1 - u0 + 1, h = v1 - v0 + 1; if (!best || w * h < best.w * best.h - .5) best = { w, h, c, d, u: (u0 + u1) / 2, v: (v0 + v1) / 2 };
    }
    const grow = best.w * best.h * 1.6 / (2 * (best.w + best.h)), w = best.w + 2 * grow, h = best.h + 2 * grow; if (Math.min(w, h) < 7) continue;
    const [bx, by] = at((best.u * best.c - best.v * best.d) * sx, (best.u * best.d + best.v * best.c) * sy);
    boxes.push({ x: bx, y: by, w: w * sx, h: h * sy, c: best.c * C - best.d * D, d: best.d * C + best.c * D });
  }
  return boxes;
}
const px = [0, 0, 0];
function pixel(img, x, y) {
  const W = img.width, H = img.height, D = img.data; x = x < 0 ? 0 : x > W - 1 ? W - 1 : x; y = y < 0 ? 0 : y > H - 1 ? H - 1 : y;
  const x0 = x | 0, y0 = y | 0, x1 = x0 + 1 < W ? x0 + 1 : x0, y1 = y0 + 1 < H ? y0 + 1 : y0, fx = x - x0, fy = y - y0;
  for (let c = 0; c < 3; c++) px[c] = (D[(y0 * W + x0) * 4 + c] * (1 - fx) + D[(y0 * W + x1) * 4 + c] * fx) * (1 - fy) + (D[(y1 * W + x0) * 4 + c] * (1 - fx) + D[(y1 * W + x1) * 4 + c] * fx) * fy;
  return px;
}

/* step 2: what does that piece say? turn = quarter turns, for sideways or upside-down photos */
async function readPiece(img, b, turn) {
  const side = turn % 2, bw = side ? b.h : b.w, bh = side ? b.w : b.h, H = 48, W = Math.max(48, Math.min(1600, Math.round(H * bw / bh))), x = new Float32Array(3 * H * W);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    let u = ((i + .5) / W - .5) * bw, v = ((j + .5) / H - .5) * bh;
    for (let t = 0; t < turn; t++) [u, v] = [v, -u];
    const p = pixel(img, b.x + u * b.c - v * b.d, b.y + u * b.d + v * b.c);
    for (let c = 0; c < 3; c++) x[c * H * W + j * W + i] = p[2 - c] / 127.5 - 1;
  }
  const out = (await rec.run({ [rec.inputNames[0]]: new ort.Tensor("float32", x, [1, 3, H, W]) }))[rec.outputNames[0]], [, T, N] = out.dims, P = out.data;
  let text = "", sum = 0, n = 0, last = 0;
  for (let t = 0; t < T; t++) { let k = 0, m = -1; for (let i = 0; i < N; i++) if (P[t * N + i] > m) { m = P[t * N + i]; k = i; } if (k && k !== last) { text += letters[k] || ""; sum += m; n++; } last = k; }
  return { text: text.replace(/\s+/g, " ").trim(), conf: n ? sum / n : 0 };
}
async function readCover(img, tilt = 0, max = 960) {
  const lines = [];
  for (const b of (await findText(img, tilt, max)).sort((a, z) => z.w * z.h - a.w * a.h).slice(0, 40)) {
    const tall = b.h > b.w * 1.6; let r = null;
    for (const turn of tall ? [1, 3, 0] : [0, 2]) { const t = await readPiece(img, b, turn); if (!r || t.conf * Math.min(4, t.text.length) > r.conf * Math.min(4, r.text.length)) r = { ...t, turn }; if (r.conf > .85 && r.text.length > 2) break; }
    if (r.text && r.conf > .5) lines.push({ text: r.text, conf: r.conf, turn: r.turn, size: (r.turn % 2 ? b.w : b.h) / Math.max(img.width, img.height), x: b.x / img.width, y: b.y / img.height });
  }
  /* put the lines back in reading order, whichever way up the photo was taken */
  const v = [0, 0, 0, 0]; lines.forEach(l => v[l.turn] += l.text.length); const way = v.indexOf(Math.max(...v));
  const down = l => [l.y, l.x, 1 - l.y, 1 - l.x][way], across = l => [l.x, 1 - l.y, 1 - l.x, l.y][way];
  return lines.sort((a, z) => Math.abs(down(a) - down(z)) < Math.min(a.size, z.size) * .5 ? across(a) - across(z) : down(a) - down(z)).map(({ text, conf, size, x, y }) => ({ text, conf, size, x, y }));
}
/* a second, slower look for hard covers: turned a few ways and from further away, so slanted and very big letters can be read too */
async function lookAgain(img) {
  const all = await readCover(img), good = l => l.conf ** 3 * Math.min(24, l.text.length);
  for (const [tilt, max] of [[0, 640], [-52, 640], [52, 640], [90, 960], [-30, 640], [30, 640], [-52, 416]]) for (const l of await readCover(img, tilt, max)) {
    if (l.text.replace(/[^\p{L}\d]/gu, "").length < 3) continue;
    const same = all.findIndex(o => Math.hypot((o.x - l.x) * img.width, (o.y - l.y) * img.height) / Math.max(img.width, img.height) < Math.max(o.size, l.size) * 1.2 && Math.min(o.size, l.size) > Math.max(o.size, l.size) * .4);
    if (same < 0) { if (l.conf > .75) all.push(l); } else if (good(l) > good(all[same]) * 1.05) all[same] = l;
  }
  return all.sort((a, z) => a.y - z.y);
}
/* one photo at a time */
let queue = Promise.resolve();
self.onmessage = e => { const { id, paths, img, again } = e.data; queue = queue.then(async () => { try { await start(paths); postMessage({ id, lines: (await (again ? lookAgain(img) : readCover(img))).map(({ text, conf, size }) => ({ text, conf, size })) }); } catch (err) { postMessage({ id, error: err.message || "The title reader stopped" }); } }); };
