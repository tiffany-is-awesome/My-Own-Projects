import { Avatar, colorOf } from '../components/Members.jsx';
import { NewHereLink } from '../components/Tour.jsx';
// Home: an honest start (empty closet → add clothes or try the demo), then quick actions.
import { useMemo, useState } from 'react';
import { HeroShowcase } from '../components/Motion.jsx';
import { ScoreBadge, PieceList, HeartButton, Verdict, WhyDetails } from '../components/common.jsx';
import { contextOf, toSlots, DEFAULT_CHOICE, startChoice, LiveWeather, freshen } from '../components/Choose.jsx';
import { findSavedOutfit, wornToday } from '../store.jsx';
import { generateOutfits } from '../ai/generator.js';
import { WEATHER_CHOICES } from '../ai/context.js';
import { useStore } from '../store.jsx';
import Stage from '../components/Stage.jsx';
import TipJar from '../components/TipJar.jsx';
import UploadModal from '../components/UploadModal.jsx';
import { OutfitThumb, useToast } from '../components/common.jsx';

/** Today's outfit: a real suggestion from their own available clothes, one tap away. Calm: picture, name, verdict, three actions. */
function TodayCard() {
  const { state, owned, dispatch, personal, profile } = useStore();
  const toast = useToast();
  const [choice, setChoice] = useState(() => startChoice());
  const [changing, setChanging] = useState(false);
  const [n, setN] = useState(0);
  const ctx = useMemo(() => ({ ...contextOf(freshen(choice)), personal: personal.rated ? personal : null }), [choice, personal]);
  const list = useMemo(() => generateOutfits(owned, ctx).outfits, [owned, ctx]);
  if (!list.length) return null;
  const r = list[n % list.length];
  const slots = toSlots(r.outfit);
  const savedId = findSavedOutfit(state.outfits, slots, state.activeProfile)?.id;
  const worn = wornToday(state.history, slots, state.activeProfile);
  const weatherText = choice.weather === 'live' && choice.live ? `${choice.live.tempC}°C in ${choice.live.place}` : `${ctx.weather.toLowerCase()} weather, about ${ctx.tempC}°C`;
  return (
    <section className="today-card" aria-label="Today's outfit">
      <div className="today-stage"><Stage key={`${choice.weather}${n % list.length}`} outfit={r.outfit} mode="flatlay" child={profile.kind === 'child'} /></div>
      <div className="today-body">
        <div className="label">Today's outfit</div>
        <h2 className="h2">{r.name}</h2>
        <Verdict critique={r.critique} />
        <div className="today-weather small muted">
          For {weatherText}. <button className="link-btn" onClick={() => setChanging(!changing)} aria-expanded={changing}>{changing ? 'Done' : 'Change weather'}</button>
        </div>
        {changing && (
          <div className="chips" role="group" aria-label="Today's weather">
            <LiveWeather value={choice} onChange={(c) => { setChoice(c); setN(0); }} />
            {WEATHER_CHOICES.map((w) => <button key={w.id} className={'chip sm' + (choice.weather === w.id ? ' on' : '')} onClick={() => { setChoice({ ...choice, weather: w.id, live: null }); setN(0); }}>{w.label}</button>)}
          </div>
        )}
        <div className="outfit-card-actions">
          <HeartButton saved={!!savedId} onSave={() => { dispatch({ type: 'SAVE_OUTFIT', outfit: { name: r.name, slots, context: ctx, stage: { mode: 'flatlay' }, why: r.why, source: 'rules' } }); toast('Saved'); }} />
          <button className="btn sm" onClick={() => setN(n + 1)}>Another idea</button>
          <button className="btn sm ghost" disabled={worn} onClick={() => { dispatch({ type: 'LOG_WEAR', entry: { slots, context: ctx } }); toast('Logged in Outfit History'); }}>{worn ? '✓ Wearing it today' : "I'll wear this"}</button>
        </div>
        <details className="today-more">
          <summary className="small">What's in it, and why</summary>
          <PieceList outfit={r.outfit} />
          <WhyDetails why={r.why} critique={r.critique} />
        </details>
      </div>
    </section>
  );
}

const greeting = () => { const h = new Date().getHours(); return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };

const QUICK = [['work', 'Work'], ['date', 'Date night'], ['church', 'Church'], ['party', 'Party'], ['vacation', 'Vacation']];
import { usePhotos } from '../data/photos.js';
import { missingForOutfit } from '../ai/generator.js';
import { DemoPreviewButton } from '../components/DemoPreview.jsx';


export default function Welcome({ go }) {
  const { state, dispatch, owned, profile, outfitsOf, hasDemo, resolve, historyOf } = useStore();
  const toast = useToast();
  const [uploading, setUploading] = useState(false);
  const photos = usePhotos();
  const empty = owned.length === 0;
  const missing = missingForOutfit(owned);
  const recent = outfitsOf(profile.id).slice(0, 3);
  const who = profile.name === 'Me' ? 'your' : `${profile.name}'s`;

  function added(items) {
    dispatch({ type: 'ADD_GARMENTS', garments: items });
    dispatch({ type: 'ONBOARDED' });
    setUploading(false);
    toast(`${items.length} piece${items.length > 1 ? 's' : ''} added to ${who} closet`);
    go('#/closet');
  }

  if (!empty) {
    const goOccasion = (id) => { const choice = startChoice({ occasion: id }); dispatch({ type: 'SET_CONTEXT', context: contextOf(choice), choice }); go('#/create/go'); };
    return (
      <div className="page home calm">
        <header className="calm-head">
          <span className="calm-hello">{greeting()}{profile.name !== 'Me' ? `, ${profile.name}` : ''}</span>
          <h1 className="h1">{profile.name === 'Me' ? 'What are you dressing for?' : `What is ${profile.name} dressing for?`}</h1>
          <div className="calm-occasions" role="group" aria-label="Quick outfit for">
            {QUICK.map(([id, l]) => <button key={id} className="chip" onClick={() => goOccasion(id)}>{l}</button>)}
            <button className="chip accent-chip" onClick={() => go('#/create')}>Something else…</button>
          </div>
        </header>
        {missing.length === 0 ? <TodayCard /> : (
          <div className="empty calm-empty"><p className="small">Add {missing.join(', ')} and Goyu can suggest complete outfits from {who} closet.</p><button className="btn accent" onClick={() => setUploading(true)}>Add clothes</button></div>
        )}
        <button className="family-banner" onClick={() => go('#/family')}>
          <span className="family-faces" aria-hidden="true">
            {state.profiles.slice(0, 4).map((p) => <Avatar key={p.id} profile={p} size={40} color={colorOf(state.profiles, p.id)} />)}
            {state.profiles.length < 2 && <span className="avatar-badge plus" style={{ width: 40, height: 40, fontSize: 20 }}>+</span>}
          </span>
          <span className="family-banner-text">
            <b>Dress the whole family</b>
            <span className="tiny">{state.profiles.length > 1 ? `Looks that go together for ${state.profiles.map((p) => p.name).slice(0, 4).join(', ')}` : 'Add family members and dress everyone at once'}</span>
          </span>
          <span className="family-banner-go" aria-hidden="true">→</span>
        </button>
        <nav className="calm-links" aria-label="More">
          <button className="link-btn" onClick={() => setUploading(true)}>Add clothes</button>
          <button className="link-btn" onClick={() => go('#/insights')}>Rediscover my closet</button>
          <button className="link-btn" onClick={() => go('#/calendar')}>Plan the week</button>
          <button className="link-btn" onClick={() => go('#/history')}>Outfit history</button>
        </nav>
        {recent.length > 0 && (
          <section className="calm-recent">
            <div className="results-head" style={{ marginTop: 0 }}><h2 className="h3">Recently saved</h2><a className="small" href="#/saved">See all</a></div>
            <div className="recent-row">
              {recent.map((o) => <button key={o.id} className="card" title={o.name} onClick={() => go('#/saved')}><OutfitThumb outfit={o} resolve={resolve} child={profile.kind === 'child'} /><span className="tiny recent-name">{o.name}</span></button>)}
            </div>
          </section>
        )}
        <p className="tiny muted calm-count">{owned.length} pieces in {who} closet</p>
        <div className="calm-count"><NewHereLink /></div>
        <div className="calm-tip"><TipJar /></div>
        {uploading && <UploadModal onClose={() => setUploading(false)} onSaved={added} ownerName={profile.name} />}
      </div>
    );
  }

  return (
    <div className="welcome">
      <div className="welcome-art">
        <div style={{ width: 'min(440px, 100%)' }}>
          {photos.hero
            ? <img src={photos.hero} alt="Goyu look" style={{ width: '100%', aspectRatio: '4 / 5', objectFit: 'cover', display: 'block' }} />
            : <HeroShowcase />}
        </div>
      </div>
      <div className="welcome-copy">
        <span className="ai-badge">Your personal stylist</span>
        <h1 className="h1 hero-title"><span>Look your best with</span><span>what you already own.</span></h1>
        <p className="muted calm-lede">Add photos of {who} clothes, however messy. Goyu turns them into outfits for the day, the weather and the whole family.</p>
        <div className="calm-cta">
          <button className="btn accent" onClick={() => setUploading(true)}>Add {who} clothes</button>
          {!hasDemo && <DemoPreviewButton />}
        </div>
        <p className="tiny muted calm-steps">Add clothes <span aria-hidden="true">→</span> pick the occasion <span aria-hidden="true">→</span> get outfits that work</p>
        <NewHereLink />
      </div>
      {uploading && <UploadModal onClose={() => setUploading(false)} onSaved={added} ownerName={profile.name} />}
    </div>
  );
}
