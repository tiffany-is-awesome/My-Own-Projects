import { describe, it, expect } from 'vitest';
import { RULES, CHAPTERS, rulebookEffects } from './rulebook.js';
import { critique } from './critic.js';
import { buildContext } from './context.js';
import { OCCASIONS } from '../data/closet.js';

const ctx = (occasion, weather) => buildContext({ occasion, weather }, OCCASIONS);
const g = (id, category, art, color, hex, extra = {}) => ({ id, name: `${color} ${art}`, category, art, colors: [{ name: color, hex }], formality: 3, warmth: 2, ...extra });
const fired = (o, c, st) => rulebookEffects(o, c, st).map((e) => e.rule);

describe('the rulebook', () => {
  it('every rule is written down properly', () => {
    const ids = new Set();
    for (const r of RULES) {
      expect(r.id && r.title && r.why).toBeTruthy();
      expect(CHAPTERS.some((c) => c.id === r.chapter)).toBe(true);
      expect(ids.has(r.id)).toBe(false); ids.add(r.id);
      expect(!!r.builtIn !== !!r.check).toBe(true); // either described (built in) or checked here
    }
    expect(RULES.length).toBeGreaterThanOrEqual(45);
    for (const c of CHAPTERS) expect(RULES.some((r) => r.chapter === c.id)).toBe(true);
  });
  it('no white dress at a wedding', () => {
    const o = { top: g('d', 'dress', 'dress', 'white', '#F7F6F2', { formality: 4.5 }), shoes: g('s', 'shoes', 'loafer', 'black', '#1E1E1E', { formality: 4 }) };
    expect(fired(o, ctx('wedding', 'mild'))).toContain('occasion-wedding-white');
    const blue = { ...o, top: { ...o.top, colors: [{ name: 'light blue', hex: '#A9C3DB' }] } };
    expect(critique(o, ctx('wedding', 'mild')).overall).toBeLessThan(critique(blue, ctx('wedding', 'mild')).overall);
  });
  it('classic pairs and repeated colors are praised', () => {
    const o = { top: g('t', 'top', 'knit', 'navy', '#1F2A44'), bottom: g('b', 'bottom', 'trousers', 'camel', '#B88A55'), shoes: g('s', 'shoes', 'loafer', 'brown', '#6B4A33'), bag: g('bg', 'accessory', 'tote', 'brown', '#6B4A33') };
    const f = fired(o, ctx('work', 'mild'));
    expect(f).toContain('color-classic-pair');
    expect(f).toContain('finish-bag-shoes');
  });
  it('weather rules: suede in rain, shorts in the cold, linen in the cold, a scarf when cold', () => {
    const suede = { top: g('t', 'top', 'tee', 'white', '#F7F6F2'), bottom: g('b', 'bottom', 'jeans', 'navy', '#1F2A44'), shoes: g('s', 'shoes', 'loafer', 'brown', '#6B4A33', { material: 'Suede' }) };
    expect(fired(suede, ctx('everyday', 'rainy'))).toContain('weather-suede-rain');
    const shorts = { top: g('t', 'top', 'tee', 'white', '#F7F6F2'), bottom: g('b', 'bottom', 'shorts', 'khaki', '#A79B6E') };
    expect(fired(shorts, ctx('everyday', 'cold'))).toContain('weather-bare-cold');
    const linen = { top: g('t', 'top', 'shirt', 'white', '#F7F6F2', { material: 'Linen' }), bottom: g('b', 'bottom', 'trousers', 'navy', '#1F2A44') };
    expect(fired(linen, ctx('everyday', 'cold'))).toContain('weather-linen-cold');
    expect(fired({ ...linen, accessory: g('a', 'accessory', 'scarf', 'gray', '#8E8F92') }, ctx('everyday', 'cold'))).toContain('weather-scarf-cold');
  });
  it('a guessed fabric is never treated as fact', () => {
    const o = { top: g('t', 'top', 'tee', 'white', '#F7F6F2'), bottom: g('b', 'bottom', 'jeans', 'navy', '#1F2A44'), shoes: g('s', 'shoes', 'loafer', 'brown', '#6B4A33', { material: 'Suede', unverified: ['material'] }) };
    expect(fired(o, ctx('everyday', 'rainy'))).not.toContain('weather-suede-rain');
  });
  it('a belt is shown only when the top is tucked', () => {
    const o = { top: g('t', 'top', 'shirt', 'white', '#F7F6F2'), bottom: g('b', 'bottom', 'trousers', 'navy', '#1F2A44'), accessory: g('a', 'accessory', 'belt', 'brown', '#6B4A33') };
    expect(fired(o, ctx('work', 'mild'), { tuck: 'out' })).toContain('shape-belt-hidden');
    expect(fired(o, ctx('work', 'mild'), { tuck: 'in' })).not.toContain('shape-belt-hidden');
  });
  it('kids get easy clothes and shoes they can run in', () => {
    const o = { top: g('t', 'top', 'tee', 'red', '#C2272D'), bottom: g('b', 'bottom', 'shorts', 'navy', '#1F2A44'), outer: g('o', 'outer', 'blazer', 'navy', '#1F2A44'), shoes: g('s', 'shoes', 'loafer', 'brown', '#6B4A33') };
    const kid = { ...ctx('school', 'hot'), child: true };
    expect(fired(o, kid)).toEqual(expect.arrayContaining(['kids-easy', 'kids-shoes']));
    expect(fired(o, ctx('school', 'hot'))).not.toContain('kids-shoes');
  });
  it('rules show up in the critique, in plain words', () => {
    const o = { top: g('d', 'dress', 'dress', 'white', '#F7F6F2', { formality: 4.5 }) };
    const c = critique(o, ctx('wedding', 'mild'));
    expect(c.pillars.flatMap((p) => p.cons).join(' ')).toMatch(/bride/);
  });
});
