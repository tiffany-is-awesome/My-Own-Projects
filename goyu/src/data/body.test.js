import { describe, it, expect } from 'vitest';
import { heightOf, sizeOf, kindForAge, describePerson, typicalHeight } from './body.js';
import { describeStyling, familyPrompt } from '../ai/imagine.js';

describe('age and height', () => {
  it('uses the height entered, else typical for the age, else a default', () => {
    expect(heightOf({ height: 162 })).toBe(162);
    expect(heightOf({ age: 7 })).toBe(typicalHeight(7));
    expect(typicalHeight(7)).toBeGreaterThan(110);
    expect(typicalHeight(7)).toBeLessThan(135);
    expect(heightOf({ kind: 'child' })).toBe(125);
    expect(heightOf({})).toBe(175);
  });
  it('sizes mannequins by height, within sensible limits', () => {
    expect(sizeOf({ height: 175 })).toBe(1);
    expect(sizeOf({ height: 120 })).toBeCloseTo(120 / 175);
    expect(sizeOf({ height: 60 })).toBe(0.42);
    expect(sizeOf({ height: 210 })).toBe(1.1);
  });
  it('under 13 counts as a child', () => {
    expect(kindForAge(12)).toBe('child');
    expect(kindForAge(13)).toBe('adult');
    expect(kindForAge('')).toBe('adult');
  });
  it('describes people only from what was entered', () => {
    expect(describePerson({ age: 7, height: 122 })).toBe('a child about 7 years old, about 122 cm tall');
    expect(describePerson({ age: 15 })).toBe('a teenager about 15 years old');
    expect(describePerson({ kind: 'adult' })).toBe('an adult');
  });
});

describe('AI family photo description', () => {
  const shirt = { id: 's', name: 'Blue Oxford Shirt', category: 'top', art: 'shirt', colors: [{ name: 'light blue' }] };
  const jeans = { id: 'j', name: 'Jeans', category: 'bottom', art: 'jeans', colors: [{ name: 'indigo' }] };
  const coat = { id: 'c', name: 'Camel Coat', category: 'outer', art: 'coat', colors: [{ name: 'camel' }] };
  it('puts styling choices into words', () => {
    expect(describeStyling({ sleeves: 'left', tuck: 'in' }, [shirt, jeans])).toMatch(/only the left top sleeve.*rolled up.*top fully tucked in/);
    const denim = { id: 'dj', name: 'Denim Jacket', category: 'outer', art: 'jacket', weight: 'mid', colors: [{ name: 'blue' }] };
    expect(describeStyling({ jacket: 'waist', sleeves: 'rolled' }, [shirt, jeans, denim])).toMatch(/tied around the waist.*both top sleeves rolled/);
    expect(describeStyling({ jacket: 'waist' }, [shirt, jeans, coat])).not.toMatch(/tied around the waist/);   // a heavy coat isn't tied at the waist
    expect(describeStyling({ jacket: 'closed' }, [shirt, coat])).toMatch(/buttoned up/);
  });
  it('describes how trousers are worn', () => {
    const boot = { id: 'b', name: 'Chelsea Boots', category: 'shoes', art: 'boot', colors: [{ name: 'brown' }] };
    expect(describeStyling({ legs: 'cuffed' }, [shirt, jeans])).toMatch(/jeans cuffed/);
    expect(describeStyling({ legs: 'rolled' }, [shirt, jeans])).toMatch(/rolled up to mid-calf/);
    expect(describeStyling({ legs: 'boots' }, [shirt, jeans, boot])).toMatch(/tucked into the boots/);
    expect(describeStyling({ legs: 'boots' }, [shirt, jeans])).not.toMatch(/boots/);
  });
  it('lists everyone in order, with no faces', () => {
    const p = familyPrompt([{ who: 'an adult about 40', pieces: [shirt, jeans], styling: {} }, { who: 'a child about 6 years old', pieces: [shirt], styling: { sleeves: 'rolled' } }]);
    expect(p).toMatch(/no faces/);
    expect(p).toMatch(/1\) an adult about 40.*2\) a child about 6 years old/);
    expect(p).toMatch(/both top sleeves rolled up/);
  });
});
