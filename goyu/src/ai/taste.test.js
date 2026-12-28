import { describe, it, expect } from 'vitest';
import { buildBrain, features, describeBrain } from './taste.js';
import { generateOutfits } from './generator.js';
import { buildContext } from './context.js';
import { OCCASIONS, DEMO_CLOSET } from '../data/closet.js';

const MINE = DEMO_CLOSET.map((g) => ({ ...g, demo: false })); // as if she added these herself
const byId = new Map(MINE.map((g) => [g.id, g]));
const get = (id) => byId.get(id) || null;
const of = (cat, pred = () => true) => MINE.filter((g) => g.category === cat && pred(g));
const t0 = Date.now() - 1e6;

describe("Goyu's little brain", () => {
  it('stays quiet until it has something to learn from', () => {
    const b = buildBrain({ history: [], outfits: [], skips: [], closet: MINE }, get);
    expect(b.ready).toBe(false);
  });
  it('turns an outfit into plain features', () => {
    const top = of('top')[0];
    const f = features({ top });
    expect(Object.keys(f).some((k) => k.startsWith('color:'))).toBe(true);
  });
  it('learns a favorite color from what she wears and skips', () => {
    const tops = of('top');
    const color = (g) => g.colors?.[0]?.name;
    const fav = color(tops[0]);
    const liked = tops.filter((g) => color(g) === fav);
    const other = tops.filter((g) => color(g) !== fav);
    const bottom = of('bottom')[0];
    const history = Array.from({ length: 6 }, (_, i) => ({ date: '2026-12-0' + (i + 1), createdAt: t0 + i, slots: { top: liked[i % liked.length].id, bottom: bottom.id }, rating: 5 }));
    const skips = other.slice(0, 4).map((g, i) => ({ at: t0 + i, slots: { top: g.id, bottom: bottom.id } }));
    const b = buildBrain({ history, outfits: [], skips, closet: MINE }, get);
    expect(b.ready).toBe(true);
    expect(b.like({ top: liked[0], bottom })).toBeGreaterThan(b.like({ top: other[0], bottom }));
    expect(describeBrain(b).likes.join(' ')).toContain(fav);
    // its nudge is small
    for (const g of tops) expect(Math.abs(b.nudge({ top: g, bottom }))).toBeLessThanOrEqual(4);
  });
  it('never learns from the sample (demo) closet', () => {
    const demoGet = (id) => DEMO_CLOSET.find((g) => g.id === id) || null;
    const tops = DEMO_CLOSET.filter((g) => g.category === 'top'), bottom = DEMO_CLOSET.find((g) => g.category === 'bottom');
    const history = tops.slice(0, 6).map((g, i) => ({ createdAt: t0 + i, slots: { top: g.id, bottom: bottom.id }, rating: 5 }));
    expect(buildBrain({ history, closet: DEMO_CLOSET }, demoGet).ready).toBe(false);
  });
  it('forgets everything from before a reset', () => {
    const bottom = of('bottom')[0];
    const history = of('top').slice(0, 5).map((g, i) => ({ createdAt: t0 + i, slots: { top: g.id, bottom: bottom.id }, rating: 5 }));
    expect(buildBrain({ history, closet: MINE }, get).ready).toBe(true);
    expect(buildBrain({ history, closet: MINE, since: Date.now() }, get).ready).toBe(false);
  });
  it('never overrules the weather: no sandals in heavy rain, however much she loves them', () => {
    const sandals = of('shoes', (g) => g.art === 'sandal');
    if (!sandals.length) return;
    const s = sandals[0];
    const history = Array.from({ length: 10 }, (_, i) => ({ createdAt: t0 + i, slots: { top: of('top')[i % 3].id, bottom: of('bottom')[0].id, shoes: s.id }, rating: 5, tags: ['loved'] }));
    const brain = buildBrain({ history, closet: MINE }, get);
    const ctx = { ...buildContext({ occasion: 'everyday', weather: 'rainy' }, OCCASIONS), brain };
    const r = generateOutfits(MINE, ctx).outfits;
    expect(r.length).toBeGreaterThan(0);
    for (const x of r) expect(x.outfit.shoes?.art).not.toBe('sandal');
  });
});
