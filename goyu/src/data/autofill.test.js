import { describe, it, expect } from 'vitest';
import { autofill, setByHand, nameFor, seasonsFor, occasionsFor, TYPE_DEFAULTS } from './autofill.js';
import { ARTS } from './closet.js';

const base = (art, category, color = 'navy') => ({ category, art, colors: [{ name: color, hex: '#123' }] });

describe('autofill', () => {
  it('has typical values for every type the app can draw', () => {
    for (const arts of Object.values(ARTS)) for (const a of arts) expect(TYPE_DEFAULTS[a], a).toBeTruthy();
  });

  it('fills a bare piece from its type and color', () => {
    const it = autofill(base('jeans', 'bottom'));
    expect(it.name).toBe('Navy Jeans');
    expect(it.material).toBe('Denim');
    expect(it.formality).toBe(2);
    expect(it.seasons).toEqual(['spring', 'summer', 'autumn', 'winter']);
    expect(it.occasions).toContain('everyday');
    expect(it.sleeve).toBeNull(); // bottoms have no sleeves
  });

  it('refreshes automatic details when the type changes', () => {
    const tee = autofill(base('tee', 'top'));
    const coat = autofill({ ...tee, category: 'outer', art: 'coat' });
    expect(coat.name).toBe('Navy Coat');
    expect(coat.warmth).toBe(4);
    expect(coat.seasons).toEqual(['autumn', 'winter']);
    expect(coat.occasions).toContain('wedding');
  });

  it('never overwrites something set by hand', () => {
    const tee = autofill(base('tee', 'top'));
    const mine = setByHand({ ...tee, material: 'Linen', name: 'Holiday tee' }, ['material', 'name']);
    const knit = autofill({ ...mine, art: 'knit' });
    expect(knit.material).toBe('Linen');
    expect(knit.name).toBe('Holiday tee');
    expect(knit.warmth).toBe(3); // still automatic, so it follows the new type
  });

  it('keeps what the AI set and only fills the gaps', () => {
    const ai = { ...base('shirt', 'top'), name: 'Oxford Shirt', material: 'Oxford cotton', warmth: 2, formality: 3, occasions: [], autoFields: [] };
    const it = autofill(ai);
    expect(it.name).toBe('Oxford Shirt');
    expect(it.material).toBe('Oxford cotton');
    expect(it.occasions.length).toBeGreaterThan(0);
    expect(it.autoFields).toContain('occasions');
    expect(it.autoFields).not.toContain('material');
  });

  it('can force-replace rough placeholders', () => {
    const rough = { ...base('boot', 'shoes'), material: '', fit: 'regular', warmth: 2, water: 1 };
    const it = autofill(rough, { force: ['warmth', 'water'] });
    expect(it.water).toBe(4);
    expect(it.warmth).toBe(3);
  });

  it('names, seasons and occasions follow simple rules', () => {
    expect(nameFor(base('knit', 'top', 'forest green'))).toBe('Forest Green Sweater');
    expect(seasonsFor(1, 'top')).toEqual(['spring', 'summer']);
    expect(seasonsFor(5, 'outer')).toEqual(['autumn', 'winter']);
    expect(seasonsFor(0, 'accessory')).toHaveLength(4);
    expect(occasionsFor(1, 'sporty')).toEqual(expect.arrayContaining(['sports', 'vacation', 'everyday']));
    expect(occasionsFor(4.5, 'elegant')).toEqual(expect.arrayContaining(['wedding', 'work']));
  });
});
