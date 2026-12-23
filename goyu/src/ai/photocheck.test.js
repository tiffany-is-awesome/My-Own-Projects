// The photo check's measures, on small made-up images.
import { describe, it, expect } from 'vitest';
import { brightness, edgeStrength, edgeContact, checkPhoto } from './photocheck.js';

function img(w, h, fn) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = fn(x, y); const i = (y * w + x) * 4; data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255; }
  return { data, width: w, height: h };
}
const bg = [215, 205, 190], red = [150, 30, 40];
const sweaterAt = (x0, y0, x1, y1) => (x, y) => (x >= x0 && x < x1 && y >= y0 && y < y1 ? red : bg);
function blur(im, r) {   // box blur, for a blurry copy
  const { width: w, height: h, data } = im; const out = new Uint8ClampedArray(data);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
    let s = 0, n = 0; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h) { s += data[(yy * w + xx) * 4 + c]; n++; } }
    out[(y * w + x) * 4 + c] = s / n;
  }
  return { ...im, data: out };
}

describe('photo check', () => {
  const good = img(160, 200, sweaterAt(40, 40, 120, 160));
  it('a clear photo of one piece raises nothing', () => {
    expect(checkPhoto(good, { origWidth: 900, origHeight: 1200, cut: { cut: 'clean', touches: 0, pieces: 1 } })).toEqual([]);
  });
  it('dark and washed-out photos are flagged', () => {
    const dark = img(160, 200, (x, y) => sweaterAt(40, 40, 120, 160)(x, y).map((v) => v * 0.15));
    const white = img(160, 200, (x, y) => (x > 70 && x < 90 && y > 80 && y < 120 ? [200, 200, 200] : [255, 255, 255]));
    expect(brightness(dark).mean).toBeLessThan(48);
    expect(checkPhoto(dark).map((i) => i.id)).toContain('dark');
    expect(checkPhoto(white).map((i) => i.id)).toContain('bright');
  });
  it('blur is measured against contrast', () => {
    const soft = blur(good, 6);
    expect(edgeStrength(good) / brightness(good).spread).toBeGreaterThan(2);
    expect(checkPhoto(soft).map((i) => i.id)).toContain('blurry');
  });
  it('a piece running off two edges is cut off; a gradient background is not', () => {
    const corner = img(160, 200, sweaterAt(0, 0, 90, 120));
    const gradient = img(160, 200, (x, y) => (x >= 40 && x < 120 && y >= 40 && y < 160 ? red : [130 + y * 0.6, 120 + x * 0.5, 110]));
    expect(edgeContact(corner)).toBe(2);
    expect(edgeContact(gradient)).toBe(0);
    expect(checkPhoto(corner).map((i) => i.id)).toContain('cutoff');
  });
  it('tiny photos, several pieces and empty photos are flagged', () => {
    expect(checkPhoto(good, { origWidth: 150, origHeight: 200 }).map((i) => i.id)).toContain('small');
    expect(checkPhoto(good, { cut: { cut: 'clean', touches: 0, pieces: 2 } }).map((i) => i.id)).toContain('several');
    const wall = img(160, 200, () => bg);
    expect(checkPhoto(wall, { cut: { cut: 'kept-original', reason: 'too-little' } }).map((i) => i.id)).toEqual(['nothing']);
  });
});
