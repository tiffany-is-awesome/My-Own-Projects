// Today's weather from Open-Meteo (free, no key, called from the visitor's own browser).
// The place is saved on this device only (name + coordinates rounded to ~10 km). Nothing else is sent.
// If the service can't be reached, the app says so and the usual weather chips still work.

const KEY = 'goyu.weather';
const todayStr = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const round1 = (n) => Math.round(n * 10) / 10;

export function readWeather() {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch { return {}; }
}
function writeWeather(v) {
  try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private mode: kept for this visit only */ }
}
export function forgetPlace() {
  try { localStorage.removeItem(KEY); } catch { /* nothing saved */ }
}

/** Today's weather if it was fetched today (and less than 3 hours ago), else null. */
export function cachedToday() {
  const t = readWeather().today;
  return t && t.date === todayStr() && Date.now() - (t.fetchedAt || 0) < 3 * 3600 * 1000 ? t : null;
}

/** "Manila" → { name, lat, lon } or null. */
export async function findPlace(name, fetcher = fetch) {
  const q = name.trim();
  if (!q) return null;
  const r = await fetcher(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name=${encodeURIComponent(q)}`);
  if (!r.ok) throw new Error('place lookup failed');
  const hit = (await r.json()).results?.[0];
  return hit ? { name: hit.name + (hit.country_code ? `, ${hit.country_code}` : ''), lat: round1(hit.latitude), lon: round1(hit.longitude) } : null;
}

/** The browser's location, rounded to ~10 km. Asks the visitor first (the browser shows its own prompt). */
export function myLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('no location on this device'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ name: 'My location', lat: round1(p.coords.latitude), lon: round1(p.coords.longitude) }),
      () => reject(new Error('location not allowed')),
      { maximumAge: 3600000, timeout: 10000 },
    );
  });
}

/** Turn a forecast into what outfits use: a daytime temperature and a chance of rain (0–1). */
export function summarize(json, place) {
  const d = json.daily || {};
  const hi = d.temperature_2m_max?.[0], lo = d.temperature_2m_min?.[0];
  const now = json.current?.temperature_2m;
  if (hi == null && now == null) throw new Error('no forecast');
  const tempC = Math.round(hi != null && lo != null ? 0.7 * hi + 0.3 * lo : hi ?? now);
  const rain = Math.min(1, Math.max(0, (d.precipitation_probability_max?.[0] ?? 0) / 100));
  return { date: todayStr(), place: place.name, tempC, highC: hi != null ? Math.round(hi) : null, lowC: lo != null ? Math.round(lo) : null, rain, fetchedAt: Date.now() };
}

/** Fetch today's weather for a place, save place + result on this device, and return the result. */
export async function fetchToday(place, fetcher = fetch) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}`
    + '&current=temperature_2m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=1';
  const r = await fetcher(url);
  if (!r.ok) throw new Error('weather service error');
  const today = summarize(await r.json(), place);
  writeWeather({ place, today });
  return today;
}

/** Short label for the chip, e.g. "Today · 29°C, rain likely". */
export function liveLabel(t) {
  return `Today · ${t.tempC}°C${t.rain >= 0.6 ? ', rain likely' : t.rain >= 0.3 ? ', maybe rain' : ''}`;
}
