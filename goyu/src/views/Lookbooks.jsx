import PackingList from '../components/PackingList.jsx';
import { useState } from 'react';
import FamilyLineup from '../components/FamilyLineup.jsx';
import { useStore } from '../store.jsx';
import { ConfirmButton, Modal, OutfitThumb, ScoreBadge, useUndoableDelete, useFeedback } from '../components/common.jsx';
import GarmentArt from '../components/GarmentArt.jsx';
import { SLOTS, slotOf } from '../data/closet.js';

/** Versatility = 1 − unique items / total item slots (docs/ARCHITECTURE.md §5). */
export function versatility(outfits) {
  const all = outfits.flatMap((o) => SLOTS.map((k) => o.slots[k]).filter(Boolean));
  const unique = new Set(all);
  const pct = all.length ? Math.round((1 - unique.size / all.length) * 100) : 0;
  const counts = {};
  all.forEach((id) => { counts[id] = (counts[id] || 0) + 1; });
  return { pct, unique: unique.size, slots: all.length, counts };
}

function NewLookbook({ onClose }) {
  const { dispatch } = useStore();
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState('collection');
  const [city, setCity] = useState('');
  const [days, setDays] = useState(3);
  return (
    <Modal title="New lookbook" onClose={onClose}>
      <div className="field"><label className="label">Title</label><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Autumn Office Rotation" autoFocus /></div>
      <div className="field"><label className="label">Type</label>
        <div className="chips">
          <button className={'chip' + (kind === 'collection' ? ' on' : '')} onClick={() => setKind('collection')}>Collection</button>
          <button className={'chip' + (kind === 'trip' ? ' on' : '')} onClick={() => setKind('trip')}>Trip</button>
        </div></div>
      {kind === 'trip' && (
        <div className="field-row">
          <div className="field"><label className="label">City</label><input className="input" value={city} onChange={(e) => setCity(e.target.value)} /></div>
          <div className="field"><label className="label">Days</label><input className="input" type="number" min="1" max="21" value={days} onChange={(e) => setDays(e.target.value)} /></div>
        </div>
      )}
      <button className="btn primary block" onClick={() => { dispatch({ type: 'CREATE_CATALOG', catalog: { title: title || 'Untitled lookbook', kind, ...(kind === 'trip' ? { trip: { city, days: +days } } : {}) } }); onClose(); }}>Create</button>
    </Modal>
  );
}

function Cover({ outfits, resolve }) {
  const three = outfits.slice(0, 3);
  return (
    <div className="lb-cover">
      {three.map((o) => <OutfitThumb key={o.id} outfit={o} resolve={resolve} />)}
      {Array.from({ length: Math.max(0, 3 - three.length) }, (_, i) => <div key={i} className="filler" />)}
    </div>
  );
}

export function LookbookList({ go, embedded = false }) {
  const { state, resolve, profile } = useStore();
  const [creating, setCreating] = useState(false);
  return (
    <div className={embedded ? 'hub-body' : 'page'}>
      <div className={embedded ? 'hub-actions' : 'page-head'}>
        {embedded ? <p className="tiny muted" style={{ margin: 0 }}>Collections and trips, with packing lists.</p> : <div><div className="label">Saved looks</div><h1 className="h1">Lookbooks</h1></div>}
        <button className="btn primary" onClick={() => setCreating(true)}>+ New lookbook</button>
      </div>
      <div className="grid three">
        {state.catalogs.filter((c) => !c.profileId || c.profileId === profile.id).map((c) => {
          const outfits = c.outfitIds.map((id) => state.outfits.find((o) => o.id === id)).filter(Boolean);
          const v = versatility(outfits);
          return (
            <button key={c.id} className="lb-card" onClick={() => go('#/lookbooks/' + c.id)}>
              <Cover outfits={outfits} resolve={resolve} />
              <div className="card-body">
                <div className="tiny">{c.kind === 'trip' ? `TRIP · ${c.trip?.city || ''} · ${c.trip?.days || '?'} DAYS` : 'COLLECTION'}</div>
                <div className="card-name" style={{ fontSize: 16 }}>{c.title}</div>
                <div className="card-meta">{outfits.length} look{outfits.length === 1 ? '' : 's'}{c.kind === 'trip' && outfits.length ? ` · ${v.pct}% versatile` : ''}</div>
              </div>
            </button>
          );
        })}
      </div>
      <FamilyLooksShelf go={go} />
      {creating && <NewLookbook onClose={() => setCreating(false)} />}
    </div>
  );
}

/** Saved family looks (everyone's outfits together), kept apart from one person's own lookbooks. */
function FamilyLooksShelf({ go }) {
  const { state, resolve } = useStore();
  if (!state.ensembles?.length) return null;
  return (
    <section className="lb-family">
      <div className="results-head"><h2 className="h2">Family looks</h2><a className="small" href="#/family/saved">See all</a></div>
      <p className="tiny muted" style={{ marginTop: 0 }}>Outfits for the whole family, saved from Family Looks.</p>
      <div className="grid three">
        {state.ensembles.slice(0, 6).map((e) => {
          const members = (e.members || []).map((m) => {
            const profile = state.profiles.find((x) => x.id === m.profileId);
            return profile ? { profile, outfit: resolve(m.slots), styling: m.styling || {} } : null;
          }).filter(Boolean);
          return (
            <button key={e.id} className="lb-card lb-family-card" onClick={() => { window.__goyuOpenEnsemble = e.id; go('#/family'); }} aria-label={`Open ${e.name}`}>
              <div className="lb-family-lineup"><FamilyLineup members={members} compact /></div>
              <div className="card-body">
                <div className="tiny">FAMILY · {members.map((m) => m.profile.name).join(', ')}</div>
                <div className="card-name" style={{ fontSize: 16 }}>{e.name}</div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function LookbookDetail({ id, go }) {
  const undoDelete = useUndoableDelete();
  const feedback = useFeedback();
  const { state, dispatch, resolve, get, scoreOf } = useStore();
  const c = state.catalogs.find((x) => x.id === id);
  if (!c) return <div className="page"><div className="empty">This lookbook no longer exists. <button className="btn sm" onClick={() => go('#/lookbooks')}>Back</button></div></div>;
  const outfits = c.outfitIds.map((oid) => state.outfits.find((o) => o.id === oid)).filter(Boolean);
  const v = versatility(outfits);
  const isTrip = c.kind === 'trip';

  const packing = Object.entries(v.counts).map(([gid, n]) => ({ g: get(gid), n })).filter((x) => x.g)
    .sort((a, b) => SLOTS.indexOf(slotOf(a.g)) - SLOTS.indexOf(slotOf(b.g)) || b.n - a.n);

  function edit(o) {
    dispatch({ type: 'LOAD_DRAFT', draft: { slots: o.slots, context: o.context, name: o.name, styling: o.styling || {}, stage: { mode: o.stage?.mode || 'flatlay', scene: o.stage?.scene || 'studio', customBg: null } } });
    go('#/lookbook-look/' + c.id);
  }

  return (
    <div className="page">
      <button className="btn ghost sm" onClick={() => go('#/lookbooks')}>← All lookbooks</button>
      <div className="page-head" style={{ marginTop: 12 }}>
        <div>
          <div className="label">{isTrip ? `Trip · ${c.trip?.city} · ${c.trip?.days} days` : 'Collection'}</div>
          <h1 className="h1">{c.title}</h1>
        </div>
      </div>

      <div className="stats">
        <div className="stat"><span className="label">Looks</span><b>{outfits.length}</b></div>
        <div className="stat"><span className="label">Unique pieces</span><b>{v.unique}</b></div>
        <div className="stat"><span className="label">Versatility score</span><b>{v.pct}%</b><span className="tiny">{v.slots} slots filled by {v.unique} pieces</span></div>
        {feedback && <div className="stat"><span className="label">Avg. critique</span><b>{outfits.length ? Math.round(outfits.reduce((s, o) => s + scoreOf(o), 0) / outfits.length) : '—'}</b></div>}
      </div>

      {outfits.length === 0 ? (
        <div className="empty">No looks yet. Build one in the outfit builder and save it here.<div style={{ marginTop: 12 }}><button className="btn primary sm" onClick={() => go('#/builder')}>Open the outfit builder</button></div></div>
      ) : (
        <div className="grid">
          {outfits.map((o, i) => (
            <div key={o.id}>
              <button className="card" onClick={() => edit(o)} aria-label={`Edit ${o.name}`}><OutfitThumb outfit={o} resolve={resolve} compactStage={false} /></button>
              <div className="card-body" style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                <div>
                  <div className="tiny">{isTrip ? `DAY ${i + 1}` : `LOOK ${String(i + 1).padStart(2, '0')}`}</div>
                  <div className="card-name outfit-name">{o.name}</div>
                  <div className="card-meta">{o.context?.weather} · {o.context?.tempC}°C</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <ScoreBadge score={scoreOf(o)} />
                  <div><button className="btn ghost sm" style={{ padding: 0, height: 24 }} onClick={() => dispatch({ type: 'REMOVE_FROM_CATALOG', catalogId: c.id, outfitId: o.id })}>Remove</button></div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {isTrip && packing.length > 0 && (
        <div style={{ marginTop: 40 }}>
          <div className="page-head" style={{ marginBottom: 8 }}><h2 className="h2">Packing list</h2><span className="small muted">{packing.length} pieces for {c.trip?.days} days</span></div>
          <PackingList unit="look" groups={[{ key: c.id, items: packing, packed: c.packed || [], onToggle: (itemId) => dispatch({ type: 'TOGGLE_PACKED', kind: 'catalog', id: c.id, itemId }) }]}
            onClear={() => dispatch({ type: 'CLEAR_PACKED', kind: 'catalog', ids: [c.id] })} />
          {(() => {
            const once = packing.filter((p) => p.n === 1);
            if (!once.length) return null;
            return <p className="small muted" style={{ marginTop: 12 }}>{once.length <= 3 ? `Worn once: ${once.map((p) => p.g.name).join(', ')}.` : `${once.length} of ${packing.length} pieces are worn only once.`} Re-wearing them would lighten your bag and raise the versatility score.</p>;
          })()}
        </div>
      )}

      <div style={{ marginTop: 48, borderTop: '1px solid var(--line)', paddingTop: 16 }}>
        <ConfirmButton label="Delete lookbook" confirmLabel={`Delete “${c.title}”? Click again`} onConfirm={() => { undoDelete({ type: 'DELETE_CATALOG', id: c.id }, 'Lookbook deleted'); go('#/lookbooks'); }} />
      </div>
    </div>
  );
}
