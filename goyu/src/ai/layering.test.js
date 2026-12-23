// Layering: a vest or a sweater worn over the top, under the jacket.
import { describe, it, expect } from 'vitest';
import { critique, layeringEffects, warmthOf } from './critic.js';
import { candidates, generateOutfits } from './generator.js';
import { buildContext } from './context.js';
import { describeStyling } from './imagine.js';
import { stylingChoices } from '../data/styling.js';
import { OCCASIONS, slotOf, fitsSlot, canLayer } from '../data/closet.js';
import { reducer, initialState } from '../store.jsx';

const col = (name, hex) => [{ name, hex }];
const shirt = { id: 's', name: 'White Oxford Shirt', category: 'top', art: 'shirt', sleeve: 'long', formality: 3, warmth: 2, weight: 'light', colors: col('white', '#fff'), style: 'classic' };
const tee = { id: 'te', name: 'Grey Tee', category: 'top', art: 'tee', sleeve: 'short', formality: 1, warmth: 1, weight: 'light', colors: col('grey', '#999'), style: 'casual' };
const knit = { id: 'k', name: 'Navy Crewneck', category: 'top', art: 'knit', sleeve: 'long', formality: 2, warmth: 3, weight: 'mid', colors: col('navy', '#1f2a44'), style: 'classic' };
const chunky = { ...knit, id: 'ck', name: 'Chunky Cable Knit', warmth: 4, weight: 'heavy' };
const vest = { id: 'v', name: 'Camel Sweater Vest', category: 'top', art: 'vest', sleeve: 'sleeveless', formality: 3, warmth: 2, weight: 'light', colors: col('camel', '#c19a6b'), style: 'preppy' };
const waistcoat = { id: 'w', name: 'Charcoal Waistcoat', category: 'top', art: 'vest', sleeve: 'sleeveless', formality: 4, warmth: 2, weight: 'mid', colors: col('charcoal', '#36454f'), style: 'classic' };
const trousers = { id: 't', name: 'Navy Trousers', category: 'bottom', art: 'trousers', formality: 3, warmth: 2, weight: 'mid', colors: col('navy', '#1f2a44'), style: 'classic' };
const blazer = { id: 'b', name: 'Grey Blazer', category: 'outer', art: 'blazer', formality: 4, warmth: 2, weight: 'mid', fit: 'fitted', colors: col('grey', '#888'), style: 'business' };
const loafers = { id: 'l', name: 'Brown Loafers', category: 'shoes', art: 'loafer', formality: 3, warmth: 1, water: 2, colors: col('brown', '#6b4423') };
const ctx = (occasion, weather) => buildContext({ occasion, weather }, OCCASIONS);

describe('what can be layered', () => {
  it('a vest is a middle layer; a sweater can be a top or a layer', () => {
    expect(slotOf(vest)).toBe('mid');
    expect(slotOf(knit)).toBe('top');
    expect(fitsSlot(knit, 'mid')).toBe(true);
    expect(fitsSlot(shirt, 'mid')).toBe(false);
  });
  it('goes over a shirt, tee or turtleneck, never a sweater over a sweater', () => {
    expect(canLayer(shirt, vest)).toBe(true);
    expect(canLayer(shirt, knit)).toBe(true);
    expect(canLayer(tee, vest)).toBe(true);
    expect(canLayer(knit, vest)).toBe(false);
    expect(canLayer(knit, chunky)).toBe(false);
    expect(canLayer(shirt, shirt)).toBe(false);
  });
});

describe('the critic judges layers', () => {
  it('a shirt collar over a vest is praised; a vest that cannot layer is flagged', () => {
    const text = layeringEffects({ top: shirt, mid: vest, bottom: trousers }, ctx('work', 'cool')).map((e) => e.text).join(' ');
    expect(text).toMatch(/collar/);
    const bad = layeringEffects({ top: knit, mid: chunky, bottom: trousers }, ctx('work', 'cool'));
    expect(bad[0].delta).toBeLessThan(0);
  });
  it('a waistcoat over a shirt dresses up a wedding look; over a tee it clashes', () => {
    const w = ctx('wedding', 'mild');
    expect(critique({ top: shirt, mid: waistcoat, bottom: trousers, shoes: loafers }, w).overall)
      .toBeGreaterThan(critique({ top: tee, mid: waistcoat, bottom: trousers, shoes: loafers }, w).overall);
  });
  it('a chunky knit under a fitted blazer bunches; a vest sits flat', () => {
    const c = ctx('work', 'cold');
    const prop = (mid) => critique({ top: shirt, mid, bottom: trousers, outer: blazer, shoes: loafers }, c).pillars.find((p) => p.id === 'proportions').score;
    expect(prop(vest)).toBeGreaterThan(prop(chunky));
  });
  it('a layer adds warmth, and is too warm in the heat', () => {
    expect(warmthOf({ top: shirt, mid: knit, bottom: trousers })).toBeGreaterThan(warmthOf({ top: shirt, bottom: trousers }));
    const hot = ctx('everyday', 'hot');
    expect(critique({ top: shirt, mid: knit, bottom: trousers }, hot).overall).toBeLessThan(critique({ top: shirt, bottom: trousers }, hot).overall);
  });
});

describe('outfits are suggested with layers when they help', () => {
  const pool = [shirt, tee, knit, vest, trousers, loafers, blazer];
  it('on a cold work day, some suggestions layer a sweater or vest over the shirt', () => {
    const list = candidates(pool, ctx('work', 'cold'), null, 40);
    expect(list.some(({ o }) => o.mid && canLayer(o.top, o.mid))).toBe(true);
    for (const { o } of list) if (o.mid) expect(canLayer(o.top, o.mid)).toBe(true);
  });
  it('styling around a vest always wears it over a suitable top', () => {
    const r = generateOutfits(pool, ctx('work', 'cool'), vest);
    expect(r.outfits.length).toBeGreaterThan(0);
    for (const x of r.outfits) { expect(x.outfit.mid?.id).toBe('v'); expect(canLayer(x.outfit.top, vest)).toBe(true); }
  });
});

describe('everywhere else', () => {
  it('the sleeves to roll are the sweater\'s when it is the layer showing', () => {
    const sl = stylingChoices({ top: shirt, mid: knit, bottom: trousers }).find((c) => c.id === 'sleeves');
    expect(sl.label).toMatch(/Navy Crewneck/);
    expect(stylingChoices({ top: shirt, mid: knit, bottom: trousers }).find((c) => c.id === 'tuck').label).toMatch(/under the navy crewneck/);
  });
  it('AI photos are told the layer goes over the shirt', () => {
    expect(describeStyling({}, [vest, shirt, trousers])).toMatch(/camel sweater vest layered over the white oxford shirt/);
  });
  it('the builder clears the layer when the top is removed', () => {
    let st = initialState();
    st = reducer(st, { type: 'SET_SLOT', slot: 'top', id: 's' });
    st = reducer(st, { type: 'SET_SLOT', slot: 'mid', id: 'v' });
    expect(st.draft.slots.mid).toBe('v');
    st = reducer(st, { type: 'SET_SLOT', slot: 'top', id: null });
    expect(st.draft.slots.mid).toBe(null);
  });
});
