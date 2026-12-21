import { describe, it, expect } from 'vitest';
import { familyLook, reworkMember, familyVerdict } from './generator.js';
import { DEMO_CLOSET } from '../data/closet.js';

const ctx = { occasion: 'everyday', occasionLabel: 'Everyday', formality: 2, temp: 24, weather: 'mild', season: 'spring', style: 'any' };
const pool = DEMO_CLOSET.map((g) => ({ ...g, status: 'available' }));

describe('family looks', () => {
  const members = [{ profile: { id: 'a', name: 'Ana', kind: 'adult' }, pool }, { profile: { id: 'b', name: 'Ben', kind: 'adult' }, pool }];
  const look = familyLook(members, ctx);
  it('dresses everyone and gives one verdict for the group', () => {
    expect(look.members).toHaveLength(2);
    const v = familyVerdict(look.members);
    expect(['Great together', 'Goes well together', 'Could go together better']).toContain(v.label);
    expect(typeof v.line).toBe('string');
  });
  it('suggests a different outfit for one person, never repeating', () => {
    const first = reworkMember(look.members, 1, pool, ctx, []);
    expect(first).toBeTruthy();
    const core = (o) => ['top', 'bottom', 'outer', 'shoes'].map((k) => o[k]?.id || '-').join('|');
    expect(core(first.outfit)).not.toBe(core(look.members[1].outfit));
    const second = reworkMember(look.members, 1, pool, ctx, [first.key]);
    expect(second.key).not.toBe(first.key);
  });
});
