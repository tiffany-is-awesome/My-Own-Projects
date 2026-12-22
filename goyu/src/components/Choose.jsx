import { OutfitAiLook, outfitPieces } from './AiPhoto.jsx';
import { useStore } from '../store.jsx';
// Building blocks for "choose → get outfits → compare → save".
import { useEffect, useRef, useState } from 'react';
import Stage from './Stage.jsx';
import { PieceList, ScoreBadge, HeartButton, Verdict, WardrobePicker, useFeedback } from './common.jsx';
import { OCCASIONS, STYLES, SLOTS } from '../data/closet.js';
import { WEATHER_CHOICES, PREF_CHOICES, buildContext } from '../ai/context.js';
import { cachedToday, readWeather, findPlace, myLocation, fetchToday, liveLabel, forgetPlace } from '../data/weather.js';
import { alternatives } from '../ai/generator.js';
import { critique } from '../ai/critic.js';
import { explain, describe, vibeOf } from '../ai/generator.js';

export const DEFAULT_CHOICE = { occasion: 'everyday', style: null, weather: 'warm', prefs: [], text: '' };
export const contextOf = (choice) => buildContext(choice, OCCASIONS);
/** A choice whose "today's weather" is from today; otherwise today's (if known) or the usual default. */
export function freshen(choice) {
  if (!choice || choice.weather !== 'live') return choice;
  const t = cachedToday();
  if (t) return { ...choice, live: t };
  return { ...choice, weather: DEFAULT_CHOICE.weather, live: null };
}
/** Where a page starts: today's real weather when it's known on this device, else the usual default. */
export function startChoice(extra = {}) {
  const t = cachedToday();
  return { ...DEFAULT_CHOICE, ...(t ? { weather: 'live', live: t } : {}), ...extra };
}

/** The "Today" weather chip: real weather for a saved place, or a small finder the first time. */
export function LiveWeather({ value, onChange }) {
  const [live, setLive] = useState(() => cachedToday());
  const [finding, setFinding] = useState(false);
  const [city, setCity] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const place = readWeather().place;
  // a saved place whose weather is from an earlier day: refresh quietly
  useEffect(() => {
    if (live || !place) return;
    let off = false;
    fetchToday(place).then((t) => { if (!off) { setLive(t); if (value.weather === 'live') onChange({ ...value, live: t }); } }).catch(() => {});
    return () => { off = true; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const use = (t) => { setLive(t); setFinding(false); setErr(''); onChange({ ...value, weather: 'live', live: t }); };
  async function lookup(getPlace) {
    setBusy(true); setErr('');
    try {
      const pl = await getPlace();
      if (!pl) { setErr("Couldn't find that place. Try a nearby city."); return; }
      use(await fetchToday(pl));
    } catch (e) {
      setErr(/location/.test(e.message) ? 'Location is off for this site. Type a city instead.' : "Couldn't reach the weather service right now. Pick one of the other options.");
    } finally { setBusy(false); }
  }
  if (live) {
    return (
      <span className="live-wrap">
        <button className={'chip live-chip' + (value.weather === 'live' ? ' on' : '')} onClick={() => use(live)} title={`${live.place}: high ${live.highC}°C, low ${live.lowC}°C, ${Math.round(live.rain * 100)}% chance of rain`}>📍 {liveLabel(live)}</button>
        <a className="tiny live-credit" href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Weather data by Open-Meteo.com</a>
      </span>
    );
  }
  if (!finding) return <button className="chip live-chip" onClick={() => setFinding(true)}>📍 Use today's weather</button>;
  return (
    <div className="live-find" role="group" aria-label="Today's weather">
      <input className="input sm" value={city} onChange={(e) => setCity(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && city.trim() && lookup(() => findPlace(city))} placeholder="Your city, e.g. Manila" aria-label="Your city" autoFocus />
      <button className="btn sm accent" disabled={busy || !city.trim()} onClick={() => lookup(() => findPlace(city))}>{busy ? 'Checking…' : 'Get weather'}</button>
      <button className="btn sm ghost" disabled={busy} onClick={() => lookup(myLocation)}>Use my location</button>
      <button className="btn sm ghost" onClick={() => { setFinding(false); setErr(''); }}>Cancel</button>
      {err && <span className="tiny live-err" role="alert">{err}</span>}
      <span className="tiny muted live-note">Only the city (or a rough location) is sent to Open-Meteo, a free weather service. It's saved on this device.</span>
    </div>
  );
}
export { forgetPlace };
export const toSlots = (o) => Object.fromEntries(SLOTS.map((k) => [k, o[k]?.id || null]));

/** Occasion, style, weather, preferences, optional note. Every choice has a sensible default. */
export function ContextPicker({ value, onChange, compact = false, showText = true }) {
  const set = (k, v) => onChange({ ...value, [k]: v });
  const togglePref = (id) => set('prefs', value.prefs.includes(id) ? value.prefs.filter((p) => p !== id) : [...value.prefs, id]);
  return (
    <div className={'ctx-picker' + (compact ? ' compact' : '')}>
      <div className="ctx-row"><span className="label">Occasion</span>
        <div className="chips" role="group" aria-label="Occasion">
          {OCCASIONS.map((o) => <button key={o.id} className={'chip' + (value.occasion === o.id ? ' on' : '')} onClick={() => set('occasion', o.id)}>{o.label}</button>)}
        </div></div>
      <div className="ctx-row"><span className="label">Weather</span>
        <div className="chips" role="group" aria-label="Weather">
          <LiveWeather value={value} onChange={onChange} />
          {WEATHER_CHOICES.map((w) => <button key={w.id} className={'chip' + (value.weather === w.id ? ' on' : '')} onClick={() => onChange({ ...value, weather: w.id, live: null })}>{w.label}</button>)}
        </div></div>
      <div className="ctx-row"><span className="label">Style</span>
        <div className="chips" role="group" aria-label="Style">
          <button className={'chip' + (!value.style ? ' on' : '')} onClick={() => set('style', null)}>Any</button>
          {STYLES.map((s) => <button key={s.id} className={'chip' + (value.style === s.id ? ' on' : '')} onClick={() => set('style', s.id)}>{s.label}</button>)}
        </div></div>
      {!compact && (
        <div className="ctx-row"><span className="label">Preferences</span>
          <div className="chips" role="group" aria-label="Preferences">
            {PREF_CHOICES.map((p) => <button key={p.id} className={'chip' + (value.prefs.includes(p.id) ? ' on' : '')} onClick={() => togglePref(p.id)}>{p.label}</button>)}
          </div></div>
      )}
      {showText && !compact && (
        <div className="ctx-row"><span className="label">Anything else? <span className="muted">(optional)</span></span>
          <input className="input" value={value.text} onChange={(e) => set('text', e.target.value)} placeholder="e.g. outdoor garden wedding, 18°C · lots of walking" aria-label="Extra details" />
        </div>
      )}
    </div>
  );
}

/** Strengths and weaknesses pulled from the critique, for cards and comparison. */
export function strengthsOf(c, n = 3) {
  return c.pillars.slice().sort((a, b) => b.score - a.score).flatMap((p) => p.pros).slice(0, n);
}
export function weaknessesOf(c, n = 3) {
  return c.pillars.slice().sort((a, b) => a.score - b.score).flatMap((p) => p.cons).slice(0, n);
}
export function suitability(c, ctx) {
  const occ = c.pillars.find((p) => p.id === 'occasion')?.score ?? c.overall;
  const weather = c.pillars.find((p) => p.id === 'fabric')?.score ?? c.overall;
  const word = (s) => (s >= 85 ? 'Excellent' : s >= 72 ? 'Good' : s >= 60 ? 'Fair' : 'Weak');
  return { occasion: `${word(occ)} for ${ctx.occasionLabel.toLowerCase()}`, weather: `${word(weather)} for ${ctx.weather.toLowerCase()} weather (${ctx.tempC}°C)` };
}

const SOURCE = { ai: 'Picked by Gemini · checked by the rules engine', rules: 'Picked by the rules engine' };

/** One suggested outfit with explanation, alternatives and save. */
export function OutfitCard({ result, ctx, pool, index, child = false, onReplace, onSave, onOpen, onWore, woreToday = false, saved, savedId }) {
  const savedLook = useStore().state.outfits.find((o) => o.id === savedId)?.aiLook || null;
  const [wore, setWore] = useState(false);
  const [mode, setMode] = useState('flatlay');
  const [showAlts, setShowAlts] = useState(false);
  const alts = showAlts ? alternatives(result.outfit, ctx, pool) : [];
  const c = result.critique;
  const feedback = useFeedback();
  const uncertain = Object.values(result.outfit).some((g) => g?.unverified?.some((k) => ['category', 'art', 'warmth', 'formality', 'material', 'water'].includes(k)));
  // After a swap: bring the picture back into view and say what changed (with Undo).
  const [swap, setSwap] = useState(null); // { prev, text }
  const stageRef = useRef(null);
  useEffect(() => {
    if (!swap) return;
    const el = stageRef.current, r = el?.getBoundingClientRect();
    if (r && (r.top < 60 || r.bottom > window.innerHeight)) el.scrollIntoView({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
    const t = setTimeout(() => setSwap(null), 7000);
    return () => clearTimeout(t);
  }, [swap]);
  const doSwap = (next) => {
    const changed = SLOTS.filter((k) => (next.outfit[k]?.id || null) !== (result.outfit[k]?.id || null));
    const added = changed.map((k) => next.outfit[k]).filter(Boolean);
    const removed = changed.map((k) => result.outfit[k]).filter(Boolean);
    const what = added.length ? `Swapped in: ${added.map((g) => g.name).join(', ')}` : `Removed: ${removed.map((g) => g.name).join(', ')}`;
    setSwap({ prev: result, text: `${what} · ${result.critique.overall} → ${next.critique.overall}` });
    onReplace(next);
  };
  return (
    <article className="outfit-card" aria-label={`Outfit ${index + 1}`}>
      <div className="outfit-card-stage" ref={stageRef}>
        <Stage outfit={result.outfit} mode={mode} compact child={child} />
        {swap && (
          <div className="swap-note" role="status">
            <span>{swap.text}</span>
            <button onClick={() => { onReplace(swap.prev); setSwap(null); }}>Undo</button>
          </div>
        )}
        <div className="seg mini-seg">
          <button className={mode === 'flatlay' ? 'on' : ''} onClick={() => setMode('flatlay')}>Flat-lay</button>
          <button className={mode === 'mannequin' ? 'on' : ''} onClick={() => setMode('mannequin')}>Mannequin</button>
        </div>
      </div>
      <div className="outfit-card-body">
        <div className="outfit-card-head">
          <div>
            <div className="tiny">Outfit {index + 1}{result.label ? ` · ${result.label}` : ''}{result.vibe || result.outfit ? ` · ${result.vibe || vibeOf(result.outfit)}` : ''}</div>
            <h3 className="h3">{result.name}</h3>
          </div>
        </div>
        {/* Most important first: the verdict, the pieces, and what you can do. The reasoning and scores fold away. */}
        <Verdict critique={c} />
        <PieceList outfit={result.outfit} />
        <div className="outfit-card-actions">
          <HeartButton saved={saved} onSave={onSave} />
          <button className="btn sm" onClick={() => setShowAlts(!showAlts)} aria-expanded={showAlts}>{showAlts ? 'Hide changes' : 'Improve or change'}</button>
          {onWore && <button className="btn sm ghost" disabled={wore || woreToday} onClick={() => { onWore(); setWore(true); }}>{wore || woreToday ? '✓ Logged today' : 'I wore this'}</button>}
          {onOpen && <button className="btn sm ghost" onClick={onOpen}>Open in builder</button>}
        </div>
        {uncertain && !feedback && <p className="tiny unchecked-note">Less certain: uses pieces whose details you haven't checked yet.</p>}
        {feedback && <details className="score-details">
          <summary><span className="more-title">Why &amp; scores</span><span className="tiny more-sum">Score {c.overall}/100{uncertain ? ' · less certain' : ''}</span></summary>
          <p className="small why">{result.why}</p>
          {uncertain && <p className="tiny unchecked-note">Uses pieces whose details you haven't checked yet, so this verdict is less certain. Check them in My Closet.</p>}
          {result.source && <span className={'source-tag ' + result.source}>{SOURCE[result.source] || 'Edited by you'}</span>}
          <div className="score-details-head"><ScoreBadge score={c.overall} /></div>
          {c.pillars.map((p) => (
            <div key={p.id} className="mini-bar"><span className="tiny">{p.label}</span><span className={'bar' + (p.score < 65 ? ' low' : '')}><i style={{ width: p.score + '%' }} /></span><span className="tiny">{p.score}</span></div>
          ))}
        </details>}
        {savedId && <WardrobePicker outfitId={savedId} compact />}
        <OutfitAiLook pieces={outfitPieces(result.outfit)} outfitId={savedId} saved={savedId ? savedLook : null} />
        {showAlts && (
          <div className="alts">
            {alts.length === 0 && <p className="tiny">No other combinations from your available clothes improve or vary this one.</p>}
            {alts.map((a) => (
              <button key={a.id} className="alt" onClick={() => { doSwap(withCritique(a.outfit, ctx, result)); setShowAlts(false); }}>
                <span>{a.label}</span>
                <span className={'tiny ' + (a.delta >= 0 ? 'up' : 'down')}>{a.score} ({a.delta >= 0 ? '+' : ''}{a.delta})</span>
              </button>
            ))}
            <p className="tiny">Only clothes in this closet that are available are used.</p>
          </div>
        )}
      </div>
    </article>
  );
}

export function withCritique(outfit, ctx, prev = {}) {
  const c = critique(outfit, ctx);
  return { ...prev, name: describe(outfit), outfit, critique: c, why: explain(outfit, c, ctx), source: prev.source === 'ai' ? 'edited' : prev.source };
}

/** Side by side: previews, items, explanation, strengths, weaknesses, occasion suitability. */
export function Compare({ results, ctx, child = false, onPick, onClose, savedIdx = [] }) {
  const best = results.reduce((b, r, i) => (r.critique.overall > results[b].critique.overall ? i : b), 0);
  const feedback = useFeedback();
  return (
    <section className="compare" aria-label="Compare outfits">
      <div className="compare-head">
        <h2 className="h2">Compare side by side</h2>
        <button className="btn sm" onClick={onClose}>Back to cards</button>
      </div>
      <div className="compare-grid" style={{ gridTemplateColumns: `repeat(${results.length}, minmax(0, 1fr))` }}>
        {results.map((r, i) => {
          const s = suitability(r.critique, ctx);
          return (
            <div key={i} className={'compare-col' + (i === best ? ' best' : '')}>
              <div className="tiny">Outfit {i + 1}{i === best ? ' · highest score' : ''}</div>
              <h3 className="h3">{r.name}</h3>
              <Stage outfit={r.outfit} mode="flatlay" compact child={child} />
              <div className="compare-score"><ScoreBadge score={r.critique.overall} /></div>
              <Verdict critique={r.critique} />
              <div className="compare-sec"><span className="label">Pieces</span><PieceList outfit={r.outfit} /></div>
              <div className="compare-sec"><span className="label">Why it works</span><p className="small">{r.why}</p></div>
              <div className="compare-sec"><span className="label">Strengths</span>
                <ul className="mini-list pro">{strengthsOf(r.critique).map((t, k) => <li key={k}>{t}</li>)}</ul></div>
              <div className="compare-sec"><span className="label">Weaknesses</span>
                {weaknessesOf(r.critique).length ? <ul className="mini-list con">{weaknessesOf(r.critique).map((t, k) => <li key={k}>{t}</li>)}</ul> : <p className="tiny">Nothing significant.</p>}</div>
              <div className="compare-sec"><span className="label">Suitability</span><p className="small">{s.occasion}<br />{s.weather}</p></div>
              {feedback && <details className="compare-sec score-details"><summary><span className="more-title">Detailed scores</span></summary>
                {r.critique.pillars.map((p) => (
                  <div key={p.id} className="mini-bar"><span className="tiny">{p.label}</span><span className={'bar' + (p.score < 65 ? ' low' : '')}><i style={{ width: p.score + '%' }} /></span><span className="tiny">{p.score}</span></div>
                ))}</details>}
              <button className={'btn block ' + (savedIdx.includes(i) ? '' : 'accent')} disabled={savedIdx.includes(i)} onClick={() => onPick(i)}>{savedIdx.includes(i) ? '♥ Saved as favorite' : '♥ This one'}</button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
