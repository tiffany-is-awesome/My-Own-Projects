// One form for every way an item is described: after an upload, when adding by hand, and when editing later.
import { ConfirmButton, useUndoableDelete } from './common.jsx';
import { useState } from 'react';
import { NAMED_COLORS } from '../ai/color.js';
import { useStore } from '../store.jsx';
import { CATEGORIES, ARTS, STYLES, SLEEVES, OCCASIONS } from '../data/closet.js';
import { autofill, setByHand, suggestedFor } from '../data/autofill.js';

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
const PATTERNS = ['solid', 'stripe', 'check', 'floral', 'dots', 'graphic', 'other'];
export const STATUSES = [
  { id: 'available', label: 'Available' },
  { id: 'repair', label: 'Needs repair' },
  { id: 'stored', label: 'Stored away' },
];
const toggle = (list = [], v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

/** A new piece added by hand (no photo): everything but the type and color is filled in from what's typical. */
export function blankItem(category = 'top') {
  const c = NAMED_COLORS.find((x) => x.name === 'black') || NAMED_COLORS[0];
  return autofill({
    id: 'm-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    category, art: ARTS[category][0], colors: [{ name: c.name, hex: c.hex }], status: 'available', manual: true,
  });
}

export const LOCATION_IDEAS = ['Bedroom closet', 'Dresser', 'Under-bed box', 'Shoe rack', 'Storage room'];

/** Pick where a piece is kept, or add a new place on the spot. */
export function LocationPicker({ value, onChange }) {
  const { state, dispatch } = useStore();
  const undoDelete = useUndoableDelete();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  function add(n) {
    const clean = (n || '').trim();
    if (!clean) return;
    const existing = state.locations.find((l) => l.name.toLowerCase() === clean.toLowerCase());
    const id = existing?.id || 'loc-' + Date.now().toString(36);
    if (!existing) dispatch({ type: 'ADD_LOCATION', location: { id, name: clean } });
    onChange(id); setAdding(false); setName('');
  }
  if (adding) {
    return (
      <div>
        <div className="anchor-row">
          <input className="input" autoFocus value={name} placeholder="e.g. Hallway cabinet" aria-label="New place" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(name); } }} />
          <button type="button" className="btn sm primary" onClick={() => add(name)}>Add</button>
          <button type="button" className="btn sm ghost" onClick={() => setAdding(false)}>Cancel</button>
        </div>
        {state.locations.length === 0 && <div className="chips" style={{ marginTop: 6 }}>{LOCATION_IDEAS.map((l) => <button type="button" key={l} className="chip" onClick={() => add(l)}>{l}</button>)}</div>}
      </div>
    );
  }
  return (
    <div>
      <select className="select" value={value || ''} aria-label="Where it's kept" onChange={(e) => (e.target.value === '__new' ? setAdding(true) : onChange(e.target.value || null))}>
        <option value="">Not set</option>
        {state.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        <option value="__new">+ Add a place…</option>
      </select>
      {state.locations.length > 0 && (
        <details className="places-edit">
          <summary className="tiny">Rename or remove places</summary>
          <ul>
            {state.locations.map((l) => (
              <li key={l.id}>
                <input className="input" value={l.name} aria-label={`Rename ${l.name}`} onChange={(e) => dispatch({ type: 'RENAME_LOCATION', id: l.id, name: e.target.value })} />
                <span className="tiny">{state.garments.filter((g) => g.location === l.id).length} pieces</span>
                <ConfirmButton className="btn sm ghost" label="Remove" confirmLabel="Remove?" onConfirm={() => { if (value === l.id) onChange(null); undoDelete({ type: 'DELETE_LOCATION', id: l.id }, 'Place removed'); }} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

export const FIELD_LABEL = { category: 'category', art: 'type', pattern: 'pattern', material: 'fabric', fit: 'fit', warmth: 'warmth', formality: 'formality', water: 'rain-readiness', style: 'style' };

/** A small "not checked" marker for details that are still a guess. */
const Q = ({ on }) => (on ? <span className="unchecked" title="A guess, not checked yet">not checked</span> : null);

// A short line describing the optional details, shown while they're folded away.
function detailSummary(item) {
  const bits = [];
  if (item.material) bits.push(item.material);
  if (item.fit && item.fit !== 'regular') bits.push(item.fit);
  bits.push(`warmth ${item.warmth ?? 0}/5`);
  const seasons = item.seasons || [];
  bits.push(seasons.length === 4 ? 'all year' : seasons.map((x) => x.charAt(0).toUpperCase() + x.slice(1)).join(', ') || 'no season');
  if ((item.status || 'available') !== 'available') bits.push(STATUSES.find((x) => x.id === item.status)?.label.toLowerCase());
  return bits.join(' · ');
}

export default function ItemForm({ item, onChange, startOpen = false }) {
  const uv = item.unverified || [];
  const u = (k) => uv.includes(k);
  // Editing a detail means she has looked at it: it stops being a guess, and it stops being filled in automatically.
  const clear = (keys, next) => setByHand({ ...next, unverified: (next.unverified || uv).filter((x) => !keys.includes(x)) }, keys);
  const set = (k, v) => onChange(clear([k], { ...item, [k]: v }));
  // Type, category and color drive the automatic details: refresh the ones still filled in automatically.
  const reshape = (keys, patch) => onChange(autofill({ ...item, ...patch, unverified: uv.filter((x) => !keys.includes(x)) }));
  const setColor = (i, name) => {
    const c = NAMED_COLORS.find((x) => x.name === name);
    const colors = [...item.colors];
    // Keep the measured hex of a photographed item when only the name is corrected; manual items take the named color.
    if (name === '') colors.splice(i, 1);
    else colors[i] = { name, hex: item.image && i === 0 && colors[0] ? colors[0].hex : c.hex };
    reshape([], { colors: colors.length ? colors : item.colors });
  };
  const hasSleeve = ['top', 'dress', 'outer'].includes(item.category);
  const autoName = suggestedFor(item).name;
  const guesses = uv.filter((k) => !['category', 'art'].includes(k)).length;
  const [open, setOpen] = useState(startOpen);
  return (
    <div className="item-form">
      {uv.length > 0 && (
        <div className="check-banner">
          <span className="small">{item.tagSource === 'ai' ? 'Filled in by Gemini from the photo.' : item.tagSource === 'device' ? 'Filled in automatically: the color was measured, the rest is what\'s typical for this type.' : 'Filled in automatically.'} Checking the details marked <b>not checked</b> is optional, but makes suggestions more accurate.</span>
          <button type="button" className="btn sm" onClick={() => onChange({ ...item, unverified: [] })}>Looks right</button>
        </div>
      )}
      <div className="field-row">
        <div className="field"><label className="label">Category <Q on={u('category')} /></label>
          <select className="select" value={item.category} onChange={(e) => reshape(['category', 'art'], { category: e.target.value, art: ARTS[e.target.value][0] })}>
            {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select></div>
        <div className="field"><label className="label">Type <Q on={u('art')} /></label>
          <select className="select" value={item.art} onChange={(e) => reshape(['art'], { art: e.target.value })}>
            {ARTS[item.category].map((a) => <option key={a} value={a}>{a}</option>)}
          </select></div>
      </div>
      <div className="field-row">
        <div className="field"><label className="label">Main color</label>
          <select className="select" value={item.colors[0]?.name} onChange={(e) => setColor(0, e.target.value)}>
            {NAMED_COLORS.map((c) => <option key={c.name}>{c.name}</option>)}
          </select></div>
        <div className="field"><label className="label">Name <span className="optional">optional</span></label>
          <input className="input" value={item.name || ''} placeholder={autoName} aria-label="Name"
            onChange={(e) => onChange(clear(['name'], { ...item, name: e.target.value }))}
            onBlur={() => { if (!(item.name || '').trim()) onChange(autofill({ ...item, name: '' })); }} /></div>
      </div>

      <details className="more-details" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>
          <span className="more-title">More details <span className="optional">optional</span></span>
          {!open && <span className="tiny more-sum">{detailSummary(item)}{guesses ? ` · ${guesses} not checked` : ''}</span>}
        </summary>
        {(item.autoFields || []).length > 2 && <p className="tiny" style={{ marginTop: 0 }}>Filled in from the type. Change anything that's different; the rest updates if you change the type.</p>}
        <div className="field-row">
          <div className="field"><label className="label">Second color</label>
            <select className="select" value={item.colors[1]?.name || ''} onChange={(e) => setColor(1, e.target.value)}>
              <option value="">none</option>
              {NAMED_COLORS.map((c) => <option key={c.name}>{c.name}</option>)}
            </select></div>
          <div className="field"><label className="label">Pattern <Q on={u('pattern')} /></label>
            <select className="select" value={item.pattern || 'solid'} onChange={(e) => set('pattern', e.target.value)}>{PATTERNS.map((p) => <option key={p}>{p}</option>)}</select></div>
        </div>
        <div className="field-row">
          <div className="field"><label className="label">Material <Q on={u('material')} /></label>
            <input className="input" value={item.material || ''} placeholder="cotton, wool, denim…" onChange={(e) => set('material', e.target.value)} /></div>
          <div className="field"><label className="label">Style <Q on={u('style')} /></label>
            <select className="select" value={item.style || 'casual'} onChange={(e) => set('style', e.target.value)}>{STYLES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></div>
        </div>
        <div className="field-row">
          <div className="field"><label className="label">Fit <Q on={u('fit')} /></label>
            <select className="select" value={item.fit || 'regular'} onChange={(e) => set('fit', e.target.value)}>{['fitted', 'regular', 'relaxed', 'oversized'].map((f) => <option key={f}>{f}</option>)}</select></div>
          <div className="field"><label className="label">Weight</label>
            <select className="select" value={item.weight || 'mid'} onChange={(e) => set('weight', e.target.value)}>{['light', 'mid', 'heavy'].map((f) => <option key={f}>{f}</option>)}</select></div>
        </div>
        {hasSleeve && (
          <div className="field-row">
            <div className="field"><label className="label">Sleeve</label>
              <select className="select" value={item.sleeve || ''} onChange={(e) => set('sleeve', e.target.value || null)}><option value="">not sure</option>{SLEEVES.map((x) => <option key={x}>{x}</option>)}</select></div>
            <div className="field" />
          </div>
        )}
        <div className="field-row three">
          <div className="field"><label className="label">Warmth · {item.warmth}/5 <Q on={u('warmth')} /></label><input type="range" min="0" max="5" value={item.warmth} onChange={(e) => set('warmth', +e.target.value)} /></div>
          <div className="field"><label className="label">Rain-ready · {item.water || 1}/5 <Q on={u('water')} /></label><input type="range" min="1" max="5" value={item.water || 1} onChange={(e) => set('water', +e.target.value)} /></div>
          <div className="field"><label className="label">Formality · {item.formality}/5 <Q on={u('formality')} /></label><input type="range" min="1" max="5" value={item.formality} onChange={(e) => set('formality', +e.target.value)} /></div>
        </div>
        <div className="field"><label className="label">Seasons</label>
          <div className="chips">{SEASONS.map((x) => <button type="button" key={x} className={'chip' + ((item.seasons || []).includes(x) ? ' on' : '')} onClick={() => set('seasons', toggle(item.seasons, x))}>{x}</button>)}</div></div>
        <div className="field"><label className="label">Good for</label>
          <div className="chips">{OCCASIONS.map((o) => <button type="button" key={o.id} className={'chip' + ((item.occasions || []).includes(o.id) ? ' on' : '')} onClick={() => set('occasions', toggle(item.occasions, o.id))}>{o.label}</button>)}</div></div>
        <div className="field"><label className="label">Where it's kept</label>
          <LocationPicker value={item.location} onChange={(v) => set('location', v)} /></div>
        <div className="field"><label className="label">Status</label>
          <div className="chips">{STATUSES.map((x) => <button type="button" key={x.id} className={'chip' + ((item.status || 'available') === x.id ? ' on' : '')} onClick={() => set('status', x.id)}>{x.label}</button>)}</div>
          <span className="tiny">Only available pieces are used in outfit suggestions.</span></div>
      </details>
    </div>
  );
}
