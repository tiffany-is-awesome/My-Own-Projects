// Photo check, on this device: does a clothing photo need retaking? (too dark, washed out, blurry, too small,
// the piece cut off by the frame, several pieces in one photo, or nothing that looks like a piece at all).
// Pure functions on raw pixels, so they're quick and testable. When the AI stylist is on, Gemini also says whether
// the photo shows clothing at all (see tagGarment in stylist.js); that check is added in the upload window.

const lum = (px, i) => 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];

/** Brightness (mean and spread, 0–255) of an RGBA image. */
export function brightness({ data, width, height }) {
  let s = 0, s2 = 0, hot = 0; const n = width * height;
  for (let i = 0; i < data.length; i += 4) { const l = lum(data, i); s += l; s2 += l * l; if (l >= 250) hot++; }
  const mean = s / n;
  return { mean, spread: Math.sqrt(Math.max(0, s2 / n - mean * mean)), clipped: hot / n };
}

/**
 * Edge strength: the average of the strongest 0.5% of brightness changes between neighbouring pixels.
 * A sharp photo has crisp edges somewhere (the garment's outline, seams, folds), even if most of it is plain;
 * a blurry one has none. Works on the photo as resized for processing (longest side about 640 px).
 */
export function edgeStrength({ data, width, height }) {
  const g = new Float32Array(width * height);
  for (let p = 0, i = 0; p < g.length; p++, i += 4) g[p] = lum(data, i);
  const hist = new Uint32Array(256);
  let n = 0;
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    const p = y * width + x;
    const m = Math.min(255, Math.abs(g[p + 1] - g[p - 1]) + Math.abs(g[p + width] - g[p - width]));
    hist[m | 0]++; n++;
  }
  const top = Math.max(1, Math.round(n * 0.005));
  let left = top, sum = 0;
  for (let v = 255; v >= 0 && left > 0; v--) { const k = Math.min(hist[v], left); sum += k * v; left -= k; }
  return sum / top;
}

/**
 * How many edges of the photo have a piece running off them. Along each edge, a stretch (at least 12% of it) that
 * is clearly unlike the rest of that edge, and that starts or ends with a sharp change of color, means something
 * crosses the frame there. A smooth fade (a gradient background or light falloff) has no sharp change, so it
 * doesn't count.
 */
export function edgeContact({ data, width, height }) {
  const at = (x, y) => { const i = (y * width + x) * 4; return [data[i], data[i + 1], data[i + 2]]; };
  const n = 160;
  const line = (fn, len) => Array.from({ length: n }, (_, k) => fn(Math.min(len - 1, Math.round((k / (n - 1)) * (len - 1)))));
  const sides = [line((x) => at(x, 1), width), line((x) => at(x, height - 2), width), line((y) => at(1, y), height), line((y) => at(width - 2, y), height)];
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  let count = 0;
  for (const side of sides) {
    // smooth a little (JPEG noise), then find that edge's own background: its most common color
    const sm = side.map((_, k) => [0, 1, 2].map((j) => (side[Math.max(0, k - 1)][j] + side[k][j] + side[Math.min(n - 1, k + 1)][j]) / 3));
    const bins = new Map();
    for (const c of sm) { const key = c.map((v) => v >> 5).join(','); bins.set(key, (bins.get(key) || []).concat([c])); }
    const mode = [...bins.values()].sort((a, b) => b.length - a.length)[0];
    const bg = [0, 1, 2].map((j) => mode.reduce((a, c) => a + c[j], 0) / mode.length);
    // runs of samples clearly unlike the background, bordered by a sharp jump
    let k = 0, found = false;
    while (k < n && !found) {
      if (d(sm[k], bg) <= 70) { k++; continue; }
      const start = k; while (k < n && d(sm[k], bg) > 70) k++;
      const len = k - start;
      const sharp = (start > 0 && d(sm[start], sm[start - 1]) > 45) || (k < n && d(sm[k - 1], sm[k]) > 45);
      if (len >= n * 0.12 && sharp) found = true;
    }
    if (found) count++;
  }
  return count;
}

export const PHOTO_TIPS = {
  dark: { title: 'Too dark', tip: 'Retake it near a window or with the lights on.' },
  bright: { title: 'Washed out', tip: 'Too much light or flash. Retake it out of direct sun.' },
  blurry: { title: 'Blurry', tip: 'Hold the phone still and tap the piece to focus, then retake it.' },
  small: { title: 'Very small photo', tip: 'Use a bigger photo (not a thumbnail or a screenshot of one).' },
  cutoff: { title: 'Part of it is out of the photo', tip: 'Step back so the whole piece fits, with a little space around it.' },
  several: { title: 'More than one piece?', tip: 'Goyu reads one piece per photo. Lay out one at a time.' },
  nothing: { title: 'No piece found', tip: 'Goyu couldn’t find a piece of clothing here. Retake it on a plain background that contrasts with it.' },
  notclothing: { title: 'This doesn’t look like clothing', tip: 'Skip it, or keep it if the AI got it wrong.' },
};

/**
 * Everything worth flagging about a photo. `img` is the resized photo; `orig` the original size; `cut` the
 * background-removal result ({ cut: 'clean' | 'kept-original', reason, touches, pieces }).
 * Returns [{ id, title, tip }], most important first; empty when the photo looks fine.
 */
export function checkPhoto(img, { origWidth, origHeight, cut = {} } = {}) {
  const issues = [];
  const add = (id) => issues.push({ id, ...PHOTO_TIPS[id] });
  const b = brightness(img);
  if (b.mean < 48) add('dark');
  else if (b.clipped >= 0.45 && b.mean > 220) add('bright');     // most of the photo blown out to white
  // Sharpness relative to the photo's contrast: crisp edges are steep for how bright/dark the photo is.
  // (Measured: sharp photos 2–5, a slightly soft one 1.7 (fine), a properly blurry one 0.8.)
  // A flat, featureless photo (a blank wall) has no edges either: that's "nothing found", not "blurry".
  const e = edgeStrength(img);
  if (b.spread >= 6 && (e / b.spread < 1.25 || e < 15)) add('blurry');
  if (origWidth && origHeight && Math.max(origWidth, origHeight) < 320) add('small');
  if (cut.cut === 'kept-original' && cut.reason === 'too-little' && b.spread < 6) add('nothing');
  // the piece runs off the photo: either it touches two or more edges, or it fills the whole frame (no background left)
  // (all four sides busy is more likely a patterned background than a cut-off piece)
  const sides = edgeContact(img);
  if ((cut.cut === 'clean' && cut.touches >= 2) || (cut.cut === 'kept-original' && cut.reason === 'too-much') || (sides >= 2 && sides <= 3)) add('cutoff');
  if (cut.cut === 'clean' && cut.pieces >= 2) add('several');
  return issues;
}
