// Family Looks: coordinated (not identical) outfits, each from that person's own closet.
// See everyone together (mannequins sized by height, or an AI photo), read one review of how the family looks
// together, tap a person to change just their outfit or how they wear it, then come back to the whole family.
import { useMemo, useState } from 'react';
import { useStore } from '../store.jsx';
import GarmentArt from '../components/GarmentArt.jsx';
import { ConfirmButton, Modal, Verdict, useToast, useUndoableDelete, useFeedback } from '../components/common.jsx';
import { ContextPicker, DEFAULT_CHOICE, contextOf, toSlots } from '../components/Choose.jsx';
import { familyLook, reworkMember, familyVerdict, coordination, memberContext, isAvailable, coreKey } from '../ai/generator.js';
import { critique, verdictOf } from '../ai/critic.js';
import { FamilyStrip } from '../components/Members.jsx';
import FamilyLineup from '../components/FamilyLineup.jsx';
import { useAiMaker } from '../components/AiPhoto.jsx';
import { makeImage, familyPrompt } from '../ai/imagine.js';
import { describePerson } from '../data/body.js';
import { BAG_ARTS } from '../data/closet.js';

const SLOT_ORDER = ['outer', 'top', 'bottom', 'shoes', 'bag', 'accessory'];
const piecesOf = (o) => SLOT_ORDER.map((k) => o?.[k]).filter(Boolean);
const lookKey = (members) => JSON.stringify(members.map((m) => [m.profile.id, toSlots(m.outfit), m.styling || {}]));

// What can go in each slot, from that person's own available clothes.
const SLOTS = [
  { id: 'top', label: 'Top or dress', fits: (g) => g.category === 'top' || g.category === 'dress' },
  { id: 'bottom', label: 'Bottom', fits: (g) => g.category === 'bottom' },
  { id: 'outer', label: 'Layer', fits: (g) => g.category === 'outer', optional: true },
  { id: 'shoes', label: 'Shoes', fits: (g) => g.category === 'shoes', optional: true },
  { id: 'bag', label: 'Bag', fits: (g) => g.category === 'accessory' && BAG_ARTS.includes(g.art), optional: true },
  { id: 'accessory', label: 'Accessory', fits: (g) => g.category === 'accessory' && !BAG_ARTS.includes(g.art), optional: true },
];

// How each person wears it. Drawn on the mannequins (for drawn pieces) and described to the AI for photos.
function stylingChoices(o = {}) {
  const longSleeves = (it) => it && (it.category === 'outer' || (it.category === 'top' && it.art !== 'tee'));
  const out = [];
  if (longSleeves(o.outer) || longSleeves(o.top)) {
    out.push({ id: 'sleeves', label: 'Sleeves', options: [['down', 'Down'], ['rolled', 'Both rolled up'], ['left', 'Left rolled'], ['right', 'Right rolled']] });
  }
  if (o.top && o.top.category !== 'dress' && o.bottom) out.push({ id: 'tuck', label: 'Top', options: [['out', 'Untucked'], ['in', 'Tucked in'], ['half', 'Front tuck']] });
  if (o.outer) out.push({ id: 'jacket', label: o.outer.name || 'Layer', options: [['open', 'Worn open'], ['closed', 'Buttoned up'], ['waist', 'Tied around the waist']] });
  return out;
}

const isMe = (p) => p.id === 'p-me' || p.name === 'Me';
const possessive = (p) => (isMe(p) ? 'Your' : `${p.name}'s`);

function MemberEditor({ member, pool, onChange, onSuggest, canSuggest, onClose }) {
  const o = member.outfit;
  const them = isMe(member.profile) ? 'you' : member.profile.name;
  const avail = pool.filter(isAvailable);
  const styling = member.styling || {};
  const choices = stylingChoices(o);
  const isDress = o.top?.category === 'dress';
  function pick(slot, item) {
    const next = { ...o, [slot]: item };
    if (slot === 'top' && item?.category === 'dress') next.bottom = null;
    if (slot === 'top' && item && item.category !== 'dress' && !o.bottom) next.bottom = avail.find((g) => g.category === 'bottom') || null;
    onChange({ outfit: next });
  }
  return (
    <Modal title={`${possessive(member.profile)} outfit`} onClose={onClose} wide>
      <div className="member-editor">
        <div className="member-editor-look">
          <FamilyLineup members={[member]} compact />
          <Verdict critique={member.critique} />
          <button className="btn sm" disabled={!canSuggest} onClick={onSuggest}>✦ Suggest something else for {them}</button>
          {!canSuggest && <p className="tiny">No other outfit from {possessive(member.profile).toLowerCase()} closet suits this occasion.</p>}
        </div>
        <div className="member-editor-pick">
          {SLOTS.map((s) => {
            if (s.id === 'bottom' && isDress) return <div key={s.id} className="slot-row"><span className="label">{s.label}</span><span className="tiny">Not needed with a dress.</span></div>;
            const opts = avail.filter(s.fits);
            if (!opts.length && !o[s.id]) return null;
            return (
              <div key={s.id} className="slot-row">
                <span className="label">{s.label}</span>
                <div className="slot-options" role="group" aria-label={`${possessive(member.profile)} ${s.label.toLowerCase()}`}>
                  {s.optional && <button type="button" className={'slot-opt none' + (!o[s.id] ? ' on' : '')} aria-pressed={!o[s.id]} onClick={() => pick(s.id, null)}>None</button>}
                  {opts.map((g) => (
                    <button key={g.id} type="button" className={'slot-opt' + (o[s.id]?.id === g.id ? ' on' : '')} aria-pressed={o[s.id]?.id === g.id} title={g.name} aria-label={g.name} onClick={() => pick(s.id, g)}>
                      <GarmentArt item={g} />
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
          {choices.length > 0 && (
            <div className="styling-box">
              <span className="label">How it's worn</span>
              {choices.map((c) => (
                <div key={c.id} className="styling-row">
                  <span className="small">{c.label}</span>
                  <div className="chips">
                    {c.options.map(([v, l]) => {
                      const on = (styling[c.id] || c.options[0][0]) === v;
                      return <button key={v} type="button" className={'chip' + (on ? ' on' : '')} aria-pressed={on} onClick={() => onChange({ styling: { ...styling, [c.id]: v } })}>{l}</button>;
                    })}
                  </div>
                </div>
              ))}
              <p className="tiny">Shown on the mannequin for drawn pieces (photos are placed as taken) and followed in AI photos.</p>
            </div>
          )}
        </div>
      </div>
      <div className="member-editor-foot">
        <button className="btn accent" onClick={onClose}>← Back to the family</button>
      </div>
    </Modal>
  );
}

function FamilyAiPhoto({ members, look, onMade }) {
  const { busy, run } = useAiMaker();
  const key = lookKey(members);
  const current = look?.key === key ? look : null;
  const make = () => run(async () => {
    const people = members.map((m) => ({ who: describePerson(m.profile), pieces: piecesOf(m.outfit), styling: m.styling || {} }));
    const r = await makeImage(familyPrompt(people));
    onMade({ key, image: r.image, model: r.model, at: Date.now() });
  });
  return (
    <div className="family-ai">
      {busy && <div className="ai-making">Making a photo of the family… (about 10–30 seconds)</div>}
      {!busy && (current || look) && (
        <figure className="ai-look">
          <img src={(current || look).image} alt="AI-made photo of the family in these outfits" />
          <span className="ai-tag">✦ AI impression</span>
          <figcaption className="ai-look-note">
            {current ? 'Made by AI from the details of everyone\'s clothes, ages and heights. Colors and fit can differ from the real clothes, and these aren\'t your family.' : 'Outfits have changed since this photo was made. Make a new one to see the current looks.'}
          </figcaption>
        </figure>
      )}
      {!busy && !look && <div className="family-ai-empty small">An AI-made photo of everyone together in these outfits, framed from the shoulders down (no faces). Uses your Puter account.</div>}
      <button className="btn sm" disabled={busy} onClick={make}>✦ {look ? 'Make a new AI photo' : 'Make an AI photo of the family'}</button>
    </div>
  );
}

function FamilyReview({ members, onPick }) {
  const feedback = useFeedback();
  const co = coordination(members.map((m) => m.outfit));
  const v = familyVerdict(members, co);
  return (
    <section className={'family-review verdict ' + v.tone} aria-label="How the family looks together">
      <span className="label">How you look together</span>
      <div className="family-review-head"><span className="verdict-label">{v.label}</span><span className="verdict-line">{v.line}</span></div>
      {v.tip && <p className="small family-review-tip"><b>One thing to watch:</b> {v.tip}</p>}
      <div className="family-review-people">
        {members.map((m) => <button key={m.profile.id} type="button" className={'chip person-chip ' + verdictOf(m.critique).tone} onClick={() => onPick(m.profile.id)}><b>{m.profile.name}</b> · {verdictOf(m.critique).label}</button>)}
      </div>
      {feedback && (
        <details className="score-details">
          <summary><span className="more-title">Why &amp; scores</span><span className="tiny more-sum">Outfits {v.avg}/100 · together {v.together >= 0 ? '+' : ''}{v.together}</span></summary>
          {v.pros.map((p) => <p key={p} className="small">✓ {p}</p>)}
          {v.cons.map((p) => <p key={p} className="small">• {p}</p>)}
        </details>
      )}
    </section>
  );
}

export default function Family({ go }) {
  const undoDelete = useUndoableDelete();
  const { state, dispatch, closetOf, resolve } = useStore();
  const toast = useToast();
  const [ids, setIds] = useState(() => state.profiles.map((p) => p.id));
  const [choice, setChoice] = useState({ ...DEFAULT_CHOICE, occasion: 'church' });
  const [res, setRes] = useState(null); // { members: [{ profile, outfit, ctx, critique, styling }], ctx, savedId, aiLook, missing }
  const [view, setView] = useState('mannequins');
  const [editing, setEditing] = useState(null);
  const [tried, setTried] = useState({});
  const [savedKey, setSavedKey] = useState(null);
  const chosen = state.profiles.filter((p) => ids.includes(p.id));

  function run() {
    const ctx = contextOf(choice);
    const r = familyLook(chosen.map((p) => ({ profile: p, pool: closetOf(p.id) })), ctx);
    setRes({ ...r, members: r.members.map((m) => ({ ...m, styling: {} })), ctx, savedId: null, aiLook: null });
    setSavedKey(null); setTried({}); setEditing(null);
  }
  function openSaved(e) {
    const members = e.members.map((m) => {
      const profile = state.profiles.find((p) => p.id === m.profileId);
      if (!profile) return null;
      const outfit = resolve(m.slots);
      const ctx = memberContext(profile, e.context);
      return { profile, outfit, ctx, critique: critique(outfit, ctx), styling: m.styling || {} };
    }).filter(Boolean);
    setRes({ members, ctx: e.context, savedId: e.id, aiLook: e.aiLook || null, missing: [] });
    setSavedKey(lookKey(members)); setTried({}); setEditing(null);
    setTimeout(() => document.querySelector('.family-result')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }
  function update(id, patch) {
    setRes((r) => ({
      ...r,
      members: r.members.map((m) => {
        if (m.profile.id !== id) return m;
        const next = { ...m, ...patch };
        if (patch.outfit) next.critique = critique(next.outfit, next.ctx);
        // drop styling that no longer applies (e.g. no jacket any more)
        const valid = new Set(stylingChoices(next.outfit).map((c) => c.id));
        next.styling = Object.fromEntries(Object.entries(next.styling || {}).filter(([k]) => valid.has(k)));
        return next;
      }),
    }));
  }
  function suggest(id) {
    const i = res.members.findIndex((m) => m.profile.id === id);
    const r = reworkMember(res.members, i, closetOf(id), res.ctx, tried[id] || []);
    if (!r) { toast(`No other outfit from ${res.members[i].profile.name}'s closet suits this.`); return; }
    // remember everything already shown for this person, so each tap brings something new
    setTried((t) => ({ ...t, [id]: [...(t[id] || []), coreKey(res.members[i].outfit), r.key] }));
    update(id, { outfit: r.outfit });
  }
  function save() {
    const v = familyVerdict(res.members);
    const ensemble = {
      name: `${res.ctx.occasionLabel} · ${res.members.map((m) => m.profile.name).join(', ')}`,
      context: res.ctx, why: v.line,
      members: res.members.map((m) => ({ profileId: m.profile.id, slots: toSlots(m.outfit), styling: m.styling || {} })),
      ...(res.aiLook?.key === lookKey(res.members) ? { aiLook: res.aiLook } : {}),
    };
    if (res.savedId) dispatch({ type: 'UPDATE_ENSEMBLE', id: res.savedId, ensemble });
    else dispatch({ type: 'SAVE_ENSEMBLE', ensemble });
    setSavedKey(lookKey(res.members));
    toast(res.savedId ? 'Family look updated' : 'Family look saved');
  }
  // Opening someone's outfit: remember it, so "Suggest something else" never just brings it back.
  function openEditor(id) {
    const m = res?.members?.find((x) => x.profile.id === id);
    if (m) setTried((t) => ({ ...t, [id]: [...new Set([...(t[id] || []), coreKey(m.outfit)])] }));
    setEditing(id);
  }
  const current = res?.members?.length ? lookKey(res.members) : null;
  const editingMember = res?.members?.find((m) => m.profile.id === editing);
  const canSuggest = useMemo(() => {
    if (!editingMember) return false;
    const i = res.members.indexOf(editingMember);
    return !!reworkMember(res.members, i, closetOf(editingMember.profile.id), res.ctx, tried[editingMember.profile.id] || []);
  }, [editingMember, res, tried, closetOf]);
  const ensembles = state.ensembles;

  return (
    <div className="page">
      <div className="family-hero">
        <div className="label">Family Looks</div>
        <h1 className="h1">Dress the whole family</h1>
        <p className="small" style={{ margin: '4px 0 0', maxWidth: 620 }}>Pick who's going and where. Everyone is dressed from <b>their own closet</b>, and the looks go together in color and formality without being matchy. Tap anyone to change their outfit.</p>
      </div>

      <div className="create-form family-form">
        <div className="family-step"><span className="step-n">1</span><span className="label">Who's going?</span>
          {state.profiles.length < 2 && <span className="tiny">Each family member gets their own closet. Tap <b>+ Family</b> to add someone.</span>}
        </div>
        <FamilyStrip mode="pick" picked={ids} onPick={(id) => setIds(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id])} size={60} />
        <div className="family-step"><span className="step-n">2</span><span className="label">Where to?</span></div>
        <ContextPicker value={choice} onChange={setChoice} compact />
        <div className="create-go">
          <button className="btn accent family-go" disabled={chosen.length < 2} onClick={run}>{res ? 'Try again' : `Dress ${chosen.length >= 2 ? `all ${chosen.length}` : 'the family'}`}</button>
          {chosen.length < 2 && <span className="tiny">Choose at least two people.</span>}
        </div>
      </div>

      {res?.missing?.length > 0 && (
        <div className="notice">
          {res.missing.map((m) => <div key={m.name}><b>{m.name}</b> needs {m.missing.join(', ')} before a full outfit can be made.</div>)}
          <div className="tiny" style={{ marginTop: 6 }}>Open <a href="#/closet">Closet</a>, tap their name, and add their clothes.</div>
        </div>
      )}
      {res?.members?.length > 0 && (
        <section className="family-result">
          <div className="results-head">
            <div className="seg" role="tablist" aria-label="Show the family as">
              <button role="tab" aria-selected={view === 'mannequins'} className={view === 'mannequins' ? 'on' : ''} onClick={() => setView('mannequins')}>Mannequins</button>
              <button role="tab" aria-selected={view === 'ai'} className={view === 'ai' ? 'on' : ''} onClick={() => setView('ai')}>✦ AI photo</button>
            </div>
            <button className="btn sm accent" onClick={save} disabled={savedKey === current}>{res.savedId ? (savedKey === current ? '✓ Saved' : 'Save changes') : (savedKey === current ? '✓ Saved' : '♡ Save family look')}</button>
          </div>
          {view === 'mannequins'
            ? <FamilyLineup members={res.members} onPick={openEditor} picked={editing} />
            : <FamilyAiPhoto members={res.members} look={res.aiLook} onMade={(look) => setRes((r) => ({ ...r, aiLook: look }))} />}
          <p className="tiny family-hint">Tap a person to change their outfit or how they wear it (rolled sleeves, tucked in, jacket tied around the waist…).</p>
          <FamilyReview members={res.members} onPick={openEditor} />
        </section>
      )}
      {editingMember && (
        <MemberEditor member={editingMember} pool={closetOf(editingMember.profile.id)} canSuggest={canSuggest}
          onChange={(patch) => update(editingMember.profile.id, patch)} onSuggest={() => suggest(editingMember.profile.id)}
          onClose={() => { setEditing(null); setTimeout(() => document.querySelector('.family-result')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30); }} />
      )}

      {ensembles.length > 0 && (
        <section style={{ marginTop: 36 }}>
          <h2 className="h2">Saved family looks</h2>
          <div className="ensemble-list">
            {ensembles.map((e) => {
              const members = e.members.map((m) => {
                const profile = state.profiles.find((x) => x.id === m.profileId);
                return profile ? { profile, outfit: resolve(m.slots), styling: m.styling || {} } : null;
              }).filter(Boolean);
              return (
                <div key={e.id} className="ensemble">
                  <div className="ensemble-head"><div><b>{e.name}</b><div className="tiny">{e.why}</div></div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button className="btn sm" onClick={() => openSaved(e)}>Open</button>
                      <ConfirmButton label="Delete" confirmLabel="Click to delete" onConfirm={() => undoDelete({ type: 'DELETE_ENSEMBLE', id: e.id }, 'Family look deleted')} />
                    </div></div>
                  <div className="ensemble-pics">
                    <FamilyLineup members={members} compact />
                    {e.aiLook && <img className="ensemble-ai" src={e.aiLook.image} alt="AI-made photo of this family look" />}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
