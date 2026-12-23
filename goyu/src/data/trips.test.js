// Trip packing lists follow the outfits actually planned for the trip's days, and a piece worn on several days
// (like your one trench coat) is packed once.
import { describe, it, expect } from 'vitest';
import { reducer, tripPlans } from '../store.jsx';
import { countPieces } from '../components/PackingList.jsx';

const base = () => ({
  activeProfile: 'me', profiles: [{ id: 'me', name: 'Me', kind: 'adult' }], garments: [], outfits: [], catalogs: [], ensembles: [],
  history: [], plans: [], trips: [], wardrobes: [],
});
const items = { trench: { id: 'trench', name: 'Trench coat' }, tee: { id: 'tee', name: 'White tee' }, stripe: { id: 'stripe', name: 'Striped tee' }, jeans: { id: 'jeans', name: 'Jeans' }, dress: { id: 'dress', name: 'Navy dress' } };
const get = (id) => items[id];
const listOf = (s, t) => Object.fromEntries(countPieces(tripPlans(s.plans, t).map((p) => p.slots), get).map((x) => [x.g.id, x.n]));

describe('trip packing list', () => {
  const trip = { name: 'Baguio', start: '2027-01-10', end: '2027-01-12', profileId: 'me' };
  const days = [
    { date: '2027-01-10', slots: { top: 'tee', bottom: 'jeans', outer: 'trench' } },
    { date: '2027-01-11', slots: { top: 'stripe', bottom: 'jeans', outer: 'trench' } },
    { date: '2027-01-12', slots: { top: 'tee', bottom: 'jeans', outer: 'trench' } },   // the same outfit as day 1, on purpose
  ];
  let s = reducer(base(), { type: 'SAVE_TRIP', trip, days });
  const t = s.trips[0];

  it('lists each piece once, with how many days it is worn', () => {
    expect(listOf(s, t)).toEqual({ tee: 2, jeans: 3, trench: 3, stripe: 1 });   // one trench coat, packed once, worn 3 days
  });

  it('changing a trip day from the calendar keeps it in the trip and updates the list', () => {
    s = reducer(s, { type: 'UNPLAN_DAY', date: '2027-01-11' });                       // "Change" on that day
    s = reducer(s, { type: 'PLAN_DAY', plan: { date: '2027-01-11', slots: { top: 'dress', outer: 'trench' }, name: 'Dinner' } });
    expect(s.plans.find((p) => p.date === '2027-01-11').tripId).toBe(t.id);
    expect(listOf(s, t)).toEqual({ tee: 2, jeans: 2, trench: 3, dress: 1 });           // the striped tee is gone, the dress is in
  });

  it('a day outside the trip is not packed, and deleting the trip removes its days', () => {
    s = reducer(s, { type: 'PLAN_DAY', plan: { date: '2027-01-20', slots: { top: 'stripe' } } });
    expect(listOf(s, t).stripe).toBeUndefined();
    s = reducer(s, { type: 'DELETE_TRIP', id: t.id });
    expect(s.plans.map((p) => p.date)).toEqual(['2027-01-20']);
  });
});
