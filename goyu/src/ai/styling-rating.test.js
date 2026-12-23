// How it's worn changes the rating, in the direction a stylist would expect, and says why.
import { describe, it, expect } from 'vitest';
import { critique } from './critic.js';
import { buildContext } from './context.js';
import { OCCASIONS } from '../data/closet.js';

const shirt = { id: 's', name: 'White Oxford Shirt', category: 'top', art: 'shirt', sleeve: 'long', formality: 3, warmth: 2, weight: 'light', colors: [{ name: 'white', hex: '#fff' }], style: 'classic' };
const knit = { id: 'k', name: 'Chunky Knit', category: 'top', art: 'knit', sleeve: 'long', formality: 2, warmth: 3, weight: 'heavy', fit: 'relaxed', colors: [{ name: 'cream', hex: '#eee' }], style: 'casual' };
const trousers = { id: 't', name: 'Navy Trousers', category: 'bottom', art: 'trousers', formality: 3, warmth: 2, weight: 'mid', colors: [{ name: 'navy', hex: '#1f2a44' }], style: 'classic' };
const jeans = { id: 'j', name: 'Blue Jeans', category: 'bottom', art: 'jeans', formality: 2, warmth: 2, weight: 'mid', fit: 'relaxed', colors: [{ name: 'blue', hex: '#3a5a8a' }], style: 'casual' };
const loafers = { id: 'l', name: 'Brown Loafers', category: 'shoes', art: 'loafer', formality: 3, warmth: 1, colors: [{ name: 'brown', hex: '#6b4423' }], water: 2 };
const trench = { id: 'tr', name: 'Trench Coat', category: 'outer', art: 'trench', formality: 3, warmth: 3, weight: 'mid', water: 4, colors: [{ name: 'beige', hex: '#c8b48a' }] };
const denim = { id: 'dj', name: 'Denim Jacket', category: 'outer', art: 'jacket', formality: 2, warmth: 2, weight: 'mid', colors: [{ name: 'blue', hex: '#3a5a8a' }] };
const ctx = (occasion, weather) => buildContext({ occasion, weather }, OCCASIONS);
const score = (o, c, st) => critique(o, c, st).overall;
const said = (o, c, st) => critique(o, c, st).pillars.flatMap((p) => [...p.pros, ...p.cons]).join(' ');

describe('styling changes the rating', () => {
  const church = ctx('church', 'warm');
  const base = { top: shirt, bottom: trousers, shoes: loafers };
  it('a shirt tucked in rates higher for church than untucked', () => {
    expect(score(base, church, { tuck: 'in' })).toBeGreaterThan(score(base, church, { tuck: 'out' }));
    expect(said(base, church, { tuck: 'out' })).toMatch(/untucked .* looks casual/i);
  });
  it('a chunky knit is better with a front tuck than fully tucked', () => {
    const o = { top: knit, bottom: jeans, shoes: loafers };
    const c = ctx('everyday', 'cool');
    expect(score(o, c, { tuck: 'half' })).toBeGreaterThan(score(o, c, { tuck: 'in' }));
  });
  it('in the rain, a trench belted closed beats it worn open', () => {
    const o = { ...base, outer: trench }, c = ctx('work', 'rainy');
    expect(score(o, c, { jacket: 'closed' })).toBeGreaterThan(score(o, c, { jacket: 'open' }));
    expect(said(o, c, { jacket: 'closed' })).toMatch(/Belted/);
  });
  it('a jacket tied at the waist is worse when it is cold', () => {
    const o = { top: shirt, bottom: jeans, shoes: loafers, outer: denim }, c = ctx('everyday', 'cold');
    expect(score(o, c, { jacket: 'waist' })).toBeLessThan(score(o, c, { jacket: 'closed' }));
  });
  it('rolled sleeves help in the heat but not at a wedding; rolled trousers are too casual for church', () => {
    const hot = ctx('everyday', 'hot');
    expect(score(base, hot, { sleeves: 'rolled' })).toBeGreaterThan(score(base, hot, {}));
    const wedding = ctx('wedding', 'warm');
    expect(score(base, wedding, { sleeves: 'rolled' })).toBeLessThan(score(base, wedding, {}));
    expect(score(base, church, { legs: 'rolled' })).toBeLessThan(score(base, church, { legs: 'full' }));
  });
  it('without styling, the rating is exactly as before', () => {
    expect(score(base, church, null)).toBe(critique(base, church).overall);
  });
});
