import { describe, it, expect } from 'vitest';
import { migrate, initialState } from '../store.jsx';
import { STATUSES } from '../components/ItemForm.jsx';

describe('"In the laundry" was removed', () => {
  it('is no longer offered', () => { expect(STATUSES.map((s) => s.id)).not.toContain('laundry'); });
  it('pieces saved as in the laundry come back as available', () => {
    const st = migrate({ ...initialState(), garments: [{ id: 'a', status: 'laundry' }, { id: 'b', status: 'repair' }] });
    expect(st.garments.map((g) => g.status)).toEqual(['available', 'repair']);
  });
});
