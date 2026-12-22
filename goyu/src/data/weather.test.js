// Today's weather: parsing, place lookup and how it feeds outfits. The service itself is replaced by a fake here,
// so these tests check Goyu's side only, not that Open-Meteo is reachable.
import { describe, it, expect, beforeEach } from 'vitest';
import { summarize, findPlace, fetchToday, cachedToday, liveLabel } from './weather.js';
import { buildContext } from '../ai/context.js';
import { OCCASIONS } from './closet.js';
import { forgottenPieces } from '../ai/insights.js';

const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
const ok = (body) => Promise.resolve({ ok: true, json: () => Promise.resolve(body) });

describe("today's weather", () => {
  beforeEach(() => { for (const k of Object.keys(mem)) delete mem[k]; });

  it('turns a forecast into a daytime temperature and a chance of rain', () => {
    const t = summarize({ current: { temperature_2m: 27 }, daily: { temperature_2m_max: [32], temperature_2m_min: [25], precipitation_probability_max: [70] } }, { name: 'Manila, PH' });
    expect(t.tempC).toBe(30); // 0.7 × 32 + 0.3 × 25
    expect(t.rain).toBe(0.7);
    expect(t.place).toBe('Manila, PH');
    expect(liveLabel(t)).toBe('Today · 30°C, rain likely');
  });

  it('rounds the place to about 10 km and asks only for the city name', async () => {
    let asked = '';
    const pl = await findPlace('Quezon City', (u) => { asked = u; return ok({ results: [{ name: 'Quezon City', country_code: 'PH', latitude: 14.6760413, longitude: 121.0437003 }] }); });
    expect(asked).toContain('name=Quezon%20City');
    expect(pl).toEqual({ name: 'Quezon City, PH', lat: 14.7, lon: 121 });
    expect(await findPlace('Nowhereville', () => ok({}))).toBeNull();
  });

  it('saves the place and today on this device, then reuses it', async () => {
    const t = await fetchToday({ name: 'Baguio, PH', lat: 16.4, lon: 120.6 }, () => ok({ daily: { temperature_2m_max: [21], temperature_2m_min: [14], precipitation_probability_max: [10] } }));
    expect(t.tempC).toBe(19);
    expect(cachedToday()).toMatchObject({ place: 'Baguio, PH', tempC: 19 });
  });

  it('a failing service is reported as an error, not as weather', async () => {
    await expect(fetchToday({ name: 'X', lat: 0, lon: 0 }, () => Promise.resolve({ ok: false }))).rejects.toThrow();
    expect(cachedToday()).toBeNull();
  });

  it('outfits use the real temperature and rain when "Today" is picked', () => {
    const ctx = buildContext({ occasion: 'work', weather: 'live', live: { tempC: 12, rain: 0.8, place: 'Seoul, KR', date: '2026-12-22' } }, OCCASIONS);
    expect(ctx.tempC).toBe(12);
    expect(ctx.weather).toBe('Rainy');
    expect(ctx.liveWeather.place).toBe('Seoul, KR');
    // without the data it falls back to the usual default instead of breaking
    expect(buildContext({ occasion: 'work', weather: 'live' }, OCCASIONS).tempC).toBe(25);
  });
});

describe("haven't worn in a while", () => {
  const g = (id, category, extra = {}) => ({ id, name: id, category, art: category === 'shoes' ? 'sneaker' : category === 'bottom' ? 'jeans' : 'tee', color: '#333', ...extra });
  it('lists main pieces not worn in 30+ days, longest first, and skips brand-new ones', () => {
    const pool = [g('old-top', 'top'), g('recent-top', 'top'), g('never-jeans', 'bottom'), g('new-shoes', 'shoes', { addedAt: '2026-12-20' })];
    const history = [{ date: '2026-10-01', slots: { top: 'old-top' } }, { date: '2026-12-15', slots: { top: 'recent-top' } }];
    const list = forgottenPieces(pool, history, { now: '2026-12-22' });
    expect(list.map((x) => x.item.id)).toEqual(['never-jeans', 'old-top']);
    expect(list[1].daysSince).toBe(82);
  });
});
