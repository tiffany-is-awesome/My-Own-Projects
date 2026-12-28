// Synthetic photos with a known right answer, for testing the cut-out: tricky real-life cases, drawn in code.
const W = 300, H = 380;
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const inPoly = (pts, x, y) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
const TEE = [[95, 60], [135, 50], [150, 62], [165, 50], [205, 60], [260, 105], [235, 140], [210, 120], [212, 320], [88, 320], [90, 120], [65, 140], [40, 105]];
const DRESS = [[115, 40], [185, 40], [180, 120], [230, 340], [70, 340], [120, 120]];
const JEANS = [[90, 40], [210, 40], [225, 345], [165, 345], [150, 140], [135, 345], [75, 345]];

function scene(shape, fill, bgFill, { seed = 1, noise = 6, blur = 0 } = {}) {
  const r = rng(seed);
  const truth = new Uint8Array(W * H), data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = y * W + x, inside = inPoly(shape, x + 0.5, y + 0.5); truth[p] = inside ? 1 : 0;
    const c = inside ? fill(x, y) : bgFill(x, y);
    for (let k = 0; k < 3; k++) data[p * 4 + k] = c[k] + (r() - 0.5) * 2 * noise;
    data[p * 4 + 3] = 255;
  }
  if (blur) { // box blur, to look slightly out of focus
    const src = Uint8ClampedArray.from(data);
    for (let y = blur; y < H - blur; y++) for (let x = blur; x < W - blur; x++) for (let k = 0; k < 3; k++) {
      let s = 0, n = 0; for (let dy = -blur; dy <= blur; dy++) for (let dx = -blur; dx <= blur; dx++) { s += src[((y + dy) * W + x + dx) * 4 + k]; n++; }
      data[(y * W + x) * 4 + k] = s / n;
    }
  }
  return { img: { data, width: W, height: H }, truth };
}
const shade = (c, f) => c.map((v) => v * f);
export const SCENES = {
  'pale shirt on a pale sheet, with a shadow': scene(TEE, (x, y) => shade([238, 232, 222], 1 - 0.0004 * y), (x, y) => shade([226, 214, 196], 1 - 0.25 * (x / W) * (y / H)), { seed: 2 }),
  'striped tee on a white bed (stripes match the bed)': scene(TEE, (x, y) => (Math.floor(y / 22) % 2 ? [244, 243, 240] : [32, 44, 86]), (x, y) => shade([245, 244, 241], 1 - 0.06 * (y / H)), { seed: 3 }),
  // (close to the floor's color, not identical: a real photo always has some shading or edge between them)
  'two-tone top, lower half close to the floor color': scene(TEE, (x, y) => (y < 190 ? [40, 54, 92] : [222, 210, 188]), (x, y) => [196, 182, 158], { seed: 4 }),
  'jeans on a wooden floor': scene(JEANS, (x, y) => [60 + 10 * Math.sin(x / 9), 86, 128], (x, y) => [150 + 25 * Math.sin(y / 3 + Math.sin(x / 40) * 3), 104 + 15 * Math.sin(y / 3), 66], { seed: 5, noise: 9 }),
  'black dress on a dark floor': scene(DRESS, () => [24, 24, 28], () => [62, 60, 64], { seed: 6, noise: 8 }),
  'tee on a busy checked bedspread': scene(TEE, () => [200, 60, 70], (x, y) => ((Math.floor(x / 18) + Math.floor(y / 18)) % 2 ? [236, 232, 224] : [70, 96, 140]), { seed: 8 }),
  'gray tee on a gray sheet (low contrast)': scene(TEE, () => [150, 152, 156], () => [178, 178, 180], { seed: 9, noise: 7 }),
  'dress with a dark shadow beside it': scene(DRESS, () => [210, 170, 60], (x, y) => (x > 175 && x < 250 && y > 70 ? [120, 116, 110] : [214, 208, 200]), { seed: 10 }),
  'slightly blurry photo': scene(TEE, () => [180, 60, 60], (x, y) => [220 - 40 * (y / H), 214 - 40 * (y / H), 205], { seed: 7, blur: 2 }),
};
export const iou = (a, truth) => { let i = 0, u = 0; for (let p = 0; p < truth.length; p++) { const A = a[p] > 0 ? 1 : 0; if (A && truth[p]) i++; if (A || truth[p]) u++; } return i / u; };
export const kept = (a, truth) => { let k = 0, t = 0; for (let p = 0; p < truth.length; p++) if (truth[p]) { t++; if (a[p] > 0) k++; } return k / t; };

// Thin parts and touching crumbs, checked on their own (they are too small to move the IoU).
const paint = (s, test, color, isGarment) => {
  const { data } = s.img;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (test(x, y)) { const p = y * W + x; data[p * 4] = color[0]; data[p * 4 + 1] = color[1]; data[p * 4 + 2] = color[2]; s.truth[p] = isGarment ? 1 : 0; }
  return s;
};
const BODY = [[110, 130], [190, 130], [196, 340], [104, 340]];
/** a slip dress hanging from two straps about 1.5 px wide */
export const STRAPS = (() => {
  const s = scene(BODY, () => [122, 31, 43], () => [201, 187, 160], { seed: 11 });
  paint(s, (x, y) => y >= 40 && y < 131 && ((x >= 122 && x < 124) || (x >= 176 && x < 178)) && (x - 122 < 1.6 || (x >= 176 && x - 176 < 1.6)), [122, 31, 43], true);
  s.straps = (alpha) => { let k = 0, n = 0; for (let y = 50; y < 125; y++) { n += 2; for (const [a, b] of [[120, 126], [174, 180]]) { let hit = false; for (let x = a; x < b; x++) if (alpha[y * W + x]) hit = true; k += hit; } } return k / n; };
  return s;
})();
/** a dark crumb just touching the sleeve, and a few loose ones on the sheet */
export const LINT = (() => {
  const s = scene(TEE, () => [122, 31, 43], () => [201, 187, 160], { seed: 12 });
  const crumbs = [[263, 112, 6], [40, 40, 4], [250, 330, 5], [30, 250, 4]];
  for (const [cx, cy, r] of crumbs) paint(s, (x, y) => (x - cx) ** 2 + (y - cy) ** 2 < r * r && !s.truth[y * W + x], [90, 74, 58], false);
  s.lint = (alpha) => { let k = 0, n = 0; for (let y = 106; y < 119; y++) for (let x = 262; x < 270; x++) if ((x - 263) ** 2 + (y - 112) ** 2 < 25 && !s.truth[y * W + x]) { n++; if (alpha[y * W + x]) k++; } return k / Math.max(1, n); };
  return s;
})();
