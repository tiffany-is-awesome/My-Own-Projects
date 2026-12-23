// How a piece can be worn depends on the piece: only long sleeves roll, zip-ups zip, trenches belt,
// and only light layers tie around the waist.
import { describe, it, expect } from 'vitest';
import { stylingChoices, cleanStyling, fastening, canRoll } from './styling.js';
import { describeStyling } from '../ai/imagine.js';

const tee = { category: 'top', art: 'tee', name: 'White tee', sleeve: 'short' };
const tank = { category: 'top', art: 'tee', name: 'Tank top', sleeve: 'sleeveless' };
const shirt = { category: 'top', art: 'shirt', name: 'Oxford shirt', sleeve: 'long' };
const knit = { category: 'top', art: 'knit', name: 'Chunky knit', sleeve: 'long' };
const jeans = { category: 'bottom', art: 'jeans', name: 'Jeans' };
const skirt = { category: 'bottom', art: 'skirt', name: 'Midi skirt' };
const bomber = { category: 'outer', art: 'jacket', name: 'Olive bomber jacket', weight: 'mid' };
const denim = { category: 'outer', art: 'jacket', name: 'Denim trucker jacket', weight: 'mid' };
const puffer = { category: 'outer', art: 'puffer', name: 'Puffer', weight: 'heavy' };
const trench = { category: 'outer', art: 'trench', name: 'Trench coat', weight: 'mid' };
const coat = { category: 'outer', art: 'coat', name: 'Wool coat', weight: 'heavy' };
const ids = (o, st) => Object.fromEntries(stylingChoices(o, st).map((c) => [c.id, c.options.map((x) => x[1])]));

describe('styling depends on the piece', () => {
  it('t-shirts and tank tops have no sleeve rolling; long sleeves do', () => {
    expect(ids({ top: tee, bottom: jeans }).sleeves).toBeUndefined();
    expect(ids({ top: tank, bottom: jeans }).sleeves).toBeUndefined();
    expect(ids({ top: shirt, bottom: jeans }).sleeves).toContain('Both rolled up');
    expect(ids({ top: knit, bottom: jeans }).sleeves).toContain('Both pushed up');   // knits push up
  });
  it('zip-ups zip, trenches belt, the rest button', () => {
    expect(fastening(bomber)).toBe('zip');
    expect(fastening(puffer)).toBe('zip');
    expect(fastening(trench)).toBe('belt');
    expect(fastening(denim)).toBe('button');
    expect(ids({ top: tee, bottom: jeans, outer: bomber }).jacket).toEqual(['Unzipped', 'Zipped up', 'Tied around the waist']);
    expect(ids({ top: tee, bottom: jeans, outer: trench }).jacket).toEqual(['Worn open', 'Belted']);
  });
  it('only light layers tie around the waist; puffers and coats never roll', () => {
    expect(ids({ top: tee, bottom: jeans, outer: coat }).jacket).not.toContain('Tied around the waist');
    expect(ids({ top: tee, bottom: jeans, outer: puffer }).jacket).not.toContain('Tied around the waist');
    expect(canRoll(puffer)).toBe(false);
    expect(canRoll(coat)).toBe(false);
  });
  it('sleeves follow what is on the arms: the jacket, or the top when the jacket is tied at the waist', () => {
    expect(ids({ top: tee, bottom: jeans, outer: denim }).sleeves).toBeTruthy();                       // denim jacket sleeves
    expect(ids({ top: tee, bottom: jeans, outer: denim }, { jacket: 'waist' }).sleeves).toBeUndefined(); // tied: the tee shows
  });
  it('skirts have no trouser choices; leftover choices that no longer fit are dropped', () => {
    expect(ids({ top: shirt, bottom: skirt }).legs).toBeUndefined();
    expect(cleanStyling({ top: tee, bottom: jeans }, { sleeves: 'rolled', tuck: 'in' })).toEqual({ tuck: 'in' });
    expect(cleanStyling({ top: tee, bottom: jeans, outer: coat }, { jacket: 'waist' })).toEqual({ jacket: 'open' });
  });
  it('the AI photo is told the same thing', () => {
    expect(describeStyling({ jacket: 'closed' }, [tee, jeans, bomber])).toContain('zipped up');
    expect(describeStyling({ sleeves: 'rolled' }, [tee, jeans])).not.toContain('rolled');
    expect(describeStyling({ sleeves: 'rolled' }, [knit, jeans])).toContain('pushed up');
  });
});
