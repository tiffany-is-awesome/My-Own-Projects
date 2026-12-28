// The cut-out, measured on photos with a known right answer (src/ai/__fixtures__/scenes.js).
import { describe, it, expect } from 'vitest';
import { segmentGarment } from './segment.js';
import { removeBackground } from './tagger.js';
import { SCENES, iou, kept } from './__fixtures__/scenes.js';

// the old way, for comparison: flood-fill from the edges, then keep only the largest piece
function oldCut({ data, width: w, height: h }) {
  const buf = Uint8ClampedArray.from(data);
  const ctx = { getImageData: () => ({ data: buf }), putImageData: () => {} };
  removeBackground(ctx, w, h, 34);
  const m = new Uint8Array(w * h); for (let p = 0; p < w * h; p++) m[p] = buf[p * 4 + 3] > 0 ? 1 : 0;
  const lab = new Int32Array(w * h).fill(-1); const sizes = [];
  for (let p0 = 0; p0 < w * h; p0++) { if (!m[p0] || lab[p0] >= 0) continue; const id = sizes.length; let n = 0; const st = [p0]; lab[p0] = id;
    while (st.length) { const p = st.pop(); n++; const x = p % w, y = (p / w) | 0; for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) if (q >= 0 && m[q] && lab[q] < 0) { lab[q] = id; st.push(q); } }
    sizes.push(n); }
  const best = sizes.indexOf(Math.max(...sizes));
  for (let p = 0; p < w * h; p++) m[p] = lab[p] === best ? 1 : 0;
  return m;
}

describe('cut-out quality on tricky photos', () => {
  const rows = [];
  for (const [name, { img, truth }] of Object.entries(SCENES)) {
    it(name, () => {
      const t0 = performance.now();
      const { alpha } = segmentGarment(img);
      const ms = performance.now() - t0;
      const o = oldCut(img);
      rows.push([name, iou(o, truth).toFixed(2), kept(o, truth).toFixed(2), iou(alpha, truth).toFixed(2), kept(alpha, truth).toFixed(2), Math.round(ms)]);
      expect(kept(alpha, truth)).toBeGreaterThan(0.93);   // never loses a big part of the garment
      expect(iou(alpha, truth)).toBeGreaterThan(0.88);    // and the outline is close
    });
  }
  it('prints the comparison', () => { console.log('scene | old IoU | old kept | new IoU | new kept | ms\n' + rows.map((r) => r.join(' | ')).join('\n')); });
});

describe('thin parts and crumbs', () => {
  it('keeps thin straps', async () => {
    const { STRAPS } = await import('./__fixtures__/scenes.js');
    const { segmentGarment } = await import('./segment.js');
    const r = segmentGarment(STRAPS.img);
    expect(STRAPS.straps(r.alpha)).toBeGreaterThan(0.9);
  });
  it('leaves out a crumb touching the sleeve', async () => {
    const { LINT, iou } = await import('./__fixtures__/scenes.js');
    const { segmentGarment } = await import('./segment.js');
    const r = segmentGarment(LINT.img);
    expect(LINT.lint(r.alpha)).toBeLessThan(0.2);
    expect(iou(r.alpha, LINT.truth)).toBeGreaterThan(0.9);
  });
});
