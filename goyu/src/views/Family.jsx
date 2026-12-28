// Family Looks: coordinated (not identical) outfits, each from that person's own closet.
// See everyone together (mannequins sized by height, or an AI photo), read one review of how the family looks
// together, tap a person to change just their outfit or how they wear it, then come back to the whole family.
import { useEffect, useMemo, useState } from 'react';
import { useStore, slotSig } from '../store.jsx';
import GarmentArt from '../components/GarmentArt.jsx';
import { ConfirmButton, Modal, Verdict, useToast, useUndoableDelete, useFeedback } from '../components/common.jsx';
import { ContextPicker, DEFAULT_CHOICE, contextOf, toSlots, freshen, startChoice } from '../components/Choose.jsx';
import { familyLook, reworkMember, familyVerdict, coordination, memberContext, isAvailable, coreKey, missingForOutfit } from '../ai/generator.js';
import { critique, verdictOf } from '../ai/critic.js';
import { FamilyStrip } from '../components/Members.jsx';
import { stylingChoices, cleanStyling } from '../data/styling.js';
import { ProfileCard } from '../components/ProfileCard.jsx';
import HowWorn from '../components/HowWorn.jsx';
import FamilyLineup, { GhostFigure } from '../components/FamilyLineup.jsx';
import UploadModal from '../components/UploadModal.jsx';
import { useAiMaker } from '../components/AiPhoto.jsx';
import { makeImage, familyPrompt, describeStyling, AI_PHOTOS } from '../ai/imagine.js';
import { describePerson } from '../data/body.js';
import { familyReviewWithAI } from '../ai/stylist.js';
import { useClaudeStatus } from '../ai/claude.js';
import { canLayer, BAG_ARTS } from '../data/closet.js';

const SLOT_ORDER = ['outer', 'mid', 'top', 'bottom', 'shoes', 'bag', 'accessory'];
const piecesOf = (o) => SLOT_ORDER.map((k) => o?.[k]).filter(Boolean);
const lookKey = (members) => JSON.stringify(members.map((m) => [m.profile.id, toSlots(m.outfit), m.styling || {}]));

// What can go in each slot, from that person's own available clothes.
const SLOTS = [
  { id: 'top', label: 'Top or dress', fits: (g) => (g.category === 'top' && g.art !== 'vest') || g.category === 'dress' },
  { id: 'mid', label: 'Over the top (vest, sweater)', fits: (g, o) => canLayer(o.top, g) && g.id !== o.outer?.id, optional: true },
  { id: 'bottom', label: 'Bottom', fits: (g) => g.category === 'bottom' },
  { id: 'outer', label: 'Jacket or coat', fits: (g, o) => g.category === 'outer' && g.id !== o.mid?.id, optional: true },
  { id: 'shoes', label: 'Shoes', fits: (g) => g.category === 'shoes', optional: true },
  { id: 'bag', label: 'Bag', fits: (g) => g.category === 'accessory' && BAG_ARTS.includes(g.art), optional: true },
  { id: 'accessory', label: 'Accessory', fits: (g) => g.category === 'accessory' && !BAG_ARTS.includes(g.art), optional: true },
];

// How each person wears it. Drawn on the mannequins (for drawn pieces) and described to the AI for photos.
const isMe = (p) => p.id === 'p-me' || p.name === 'Me';
const possessive = (p) => (isMe(p) ? 'Your' : `${p.name}'s`);

function MemberEditor({ member, pool, onChange, onSuggest, canSuggest, onClose }) {
  const o = member.outfit;
  const them = isMe(member.profile) ? 'you' : member.profile.name;
  const avail = pool.filter(isAvailable);
  const styling = member.styling || {};
  const choices = stylingChoices(o, styling);
  const isDress = o.top?.category === 'dress';
  const [cardOpen, setCardOpen] = useState(false);
  function pick(slot, item) {
    const next = { ...o, [slot]: item };
    if (slot === 'top' && item?.category === 'dress') next.bottom = null;
    if (slot === 'top' && next.mid && !canLayer(item, next.mid)) next.mid = null; // a sweater can't go over a sweater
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
          <button className="btn ghost sm" onClick={() => setCardOpen(true)}>{isMe(member.profile) ? 'Your profile' : `${member.profile.name}'s profile`} (age, height)</button>
          {!canSuggest && <p className="tiny">No other outfit from {possessive(member.profile).toLowerCase()} closet suits this occasion.</p>}
        </div>
        <div className="member-editor-pick">
          {SLOTS.map((s) => {
            if (s.id === 'bottom' && isDress) return <div key={s.id} className="slot-row"><span className="label">{s.label}</span><span className="tiny">Not needed with a dress.</span></div>;
            const opts = avail.filter((g) => s.fits(g, o));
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
            <HowWorn outfit={o} styling={styling} ctx={member.ctx} onChange={(st) => onChange({ styling: st })} note="Shown on the mannequin, followed in AI photos, and part of the verdict. A piece with a photo switches to a drawing of it while restyled, so you can see the change." />
          )}
        </div>
      </div>
      <div className="member-editor-foot">
        <button className="btn accent" onClick={onClose}>← Back to the family</button>
      </div>
      {cardOpen && <ProfileCard id={member.profile.id} onClose={() => setCardOpen(false)} />}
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
      {AI_PHOTOS && !busy && !look && <div className="family-ai-empty small">An AI-made photo of everyone together in these outfits, framed from the shoulders down (no faces).</div>}
      {AI_PHOTOS && <button className="btn sm" disabled={busy} onClick={make}>✦ {look ? 'Make a new AI photo' : 'Make an AI photo of the family'}</button>}
    </div>
  );
}

function FamilyReview({ members, onPick, ctx }) {
  const feedback = useFeedback();
  const ai = useClaudeStatus();
  const co = coordination(members.map((m) => m.outfit));
  const v = familyVerdict(members, co);
  const key = lookKey(members);
  const [aiRev, setAiRev] = useState(null); // { key, review, provider } | { key, error }
  const [asking, setAsking] = useState(false);
  const current = aiRev?.key === key ? aiRev : null;
  async function askAI() {
    setAsking(true);
    const people = members.map((m) => ({ name: m.profile.name, who: describePerson(m.profile), outfit: m.outfit,
      styling: describeStyling(m.styling || {}, piecesOf(m.outfit)) ? [describeStyling(m.styling || {}, piecesOf(m.outfit))] : [], verdict: verdictOf(m.critique).label }));
    try {
      const r = await familyReviewWithAI(people, ctx, co);
      setAiRev(r.review ? { key, review: r.review, provider: r.provider } : { key, error: r.error || 'The AI stylist could not answer just now.' });
    } catch { setAiRev({ key, error: 'The AI stylist could not answer just now.' }); }
    setAsking(false);
  }
  return (
    <section className={'family-review verdict ' + v.tone} aria-label="How the family looks together">
      <span className="label">How you look together</span>
      <div className="family-review-head"><span className="verdict-label">{v.label}</span><span className="verdict-line">{v.line}</span></div>
      {v.tip && <p className="small family-review-tip"><b>One thing to watch:</b> {v.tip}</p>}
      <div className="family-review-people">
        {members.map((m) => <button key={m.profile.id} type="button" className={'chip person-chip ' + verdictOf(m.critique).tone} onClick={() => onPick(m.profile.id)}><b>{m.profile.name}</b> · {verdictOf(m.critique).label}</button>)}
      </div>
      <div className="family-ai-review">
        {current?.review ? (
          <>
            <span className="ai-badge">✦ AI stylist{current.provider ? ` · ${current.provider}` : ''}</span>
            {current.review.verdict && <p className="small" style={{ margin: '6px 0 0' }}><b>{current.review.verdict}</b></p>}
            {current.review.together && <p className="small" style={{ margin: '4px 0 0' }}>{current.review.together}</p>}
            {current.review.tips.map((t) => <p key={t.person + t.tip} className="small" style={{ margin: '4px 0 0' }}><b>{t.person}:</b> {t.tip}</p>)}
          </>
        ) : ai.status === 'ready' ? (
          <button className="btn sm" disabled={asking} onClick={askAI}>{asking ? 'Asking the AI stylist…' : '✦ Ask the AI stylist for a family review'}</button>
        ) : ai.status === 'off' ? null : (
          <span className="tiny">{ai.status === 'signin' ? 'Sign in (top right) for the AI stylist\'s review of the family. The review above comes from Goyu\'s built-in rules.' : 'The review above comes from Goyu\'s built-in rules. The AI stylist isn\'t available right now.'}</span>
        )}
        {current?.error && <p className="tiny" style={{ color: 'var(--warn)' }}>{current.error}</p>}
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

export default function Family({ go, tab = '' }) {
  const undoDelete = useUndoableDelete();
  const { state, dispatch, closetOf, resolve } = useStore();
  const toast = useToast();
  const [left, setLeft] = useState([]); // people left out of this look (everyone else, including new members, is in)
  const [choice, setChoice] = useState(() => startChoice({ occasion: 'church' }));
  const [res, setRes] = useState(null); // { members: [{ profile, outfit, ctx, critique, styling }], ctx, savedId, aiLook, missing }
  const [view, setView] = useState('mannequins');
  const [editing, setEditing] = useState(null);
  const [tried, setTried] = useState({});
  const [savedKey, setSavedKey] = useState(null);
  const [addingFor, setAddingFor] = useState(null); // a family member to add clothes for, right here
  const chosen = state.profiles.filter((p) => !left.includes(p.id));
  const [showForm, setShowForm] = useState(false);
  const summaryCtx = contextOf(choice);

  function run() {
    const ctx = contextOf(choice);
    const r = familyLook(chosen.map((p) => ({ profile: p, pool: closetOf(p.id) })), ctx);
    setRes({ ...r, members: r.members.map((m) => ({ ...m, styling: {} })), ctx, savedId: null, aiLook: null });
    setSavedKey(null); setTried({}); setEditing(null);
  }
  // No "go" button: the family is dressed as soon as the page opens, and again whenever who's going, the occasion,
  // or someone's closet (enough clothes or not) changes.
  const readyKey = chosen.map((p) => `${p.id}:${missingForOutfit(closetOf(p.id)).length ? 0 : 1}:${p.height || ''}:${p.age ?? ''}`).join('|');
  const choiceKey = JSON.stringify(choice);
  useEffect(() => { run(); }, [readyKey, choiceKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // a family look opened from Lookbooks
  useEffect(() => {
    const id = window.__goyuOpenEnsemble; if (!id) return;
    window.__goyuOpenEnsemble = null;
    const e = state.ensembles.find((x) => x.id === id);
    if (e) openSaved(e);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  function openSaved(e) {
    const ectx = e.context || contextOf(choice); // (a look saved without its occasion: use today's choice)
    const members = e.members.map((m) => {
      const profile = state.profiles.find((p) => p.id === m.profileId);
      if (!profile) return null;
      const outfit = resolve(m.slots);
      const ctx = memberContext(profile, ectx);
      return { profile, outfit, ctx, critique: critique(outfit, ctx, m.styling), styling: m.styling || {} };
    }).filter(Boolean);
    setRes({ members, ctx: ectx, savedId: e.id, aiLook: e.aiLook || null, missing: [] });
    setSavedKey(lookKey(members)); setTried({}); setEditing(null);
    setTimeout(() => document.querySelector('.family-result')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }
  function update(id, patch) {
    setRes((r) => ({
      ...r,
      members: r.members.map((m) => {
        if (m.profile.id !== id) return m;
        const next = { ...m, ...patch };
        // drop styling that no longer applies (e.g. no jacket any more, or a t-shirt's sleeves), then re-rate:
        // how it's worn (tucked, rolled, buttoned…) changes the verdict
        next.styling = cleanStyling(next.outfit, next.styling || {});
        if (patch.outfit || patch.styling) next.critique = critique(next.outfit, next.ctx, next.styling);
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
    const sig = (e) => e.members.map((m) => m.profileId + ':' + slotSig(m.slots)).join(' ');
    const already = !res.savedId && state.ensembles.some((e) => sig(e) === sig(ensemble));
    if (res.savedId) dispatch({ type: 'UPDATE_ENSEMBLE', id: res.savedId, ensemble });
    else dispatch({ type: 'SAVE_ENSEMBLE', ensemble });
    setSavedKey(lookKey(res.members));
    toast(res.savedId ? 'Family look updated' : already ? 'Already in saved family looks' : 'Family look saved');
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
      <div className="family-hero compact">
        <div className="label">Family Looks</div>
        <h1 className="h1">Dress the whole family</h1>
      </div>
      <div className="hub-sub chips family-tabs" role="tablist" aria-label="Family Looks">
        <a href="#/family" role="tab" aria-selected={tab !== 'saved'} className={'chip' + (tab !== 'saved' ? ' on' : '')}>Make a family look</a>
        <a href="#/family/saved" role="tab" aria-selected={tab === 'saved'} className={'chip' + (tab === 'saved' ? ' on' : '')}>Saved family looks {ensembles.length}</a>
      </div>
      {tab !== 'saved' && (<>
      <div className="family-summary">
        <span className="small"><b>{summaryCtx.occasionLabel}</b> · {summaryCtx.weather} {summaryCtx.tempC}°C · {chosen.length ? chosen.map((p) => p.name).join(', ') : 'nobody yet'}</span>
        <button className="btn sm" onClick={() => setShowForm(!showForm)} aria-expanded={showForm}>{showForm ? 'Done' : 'Change who & where'}</button>
      </div>
      {showForm && (
        <div className="create-form family-form">
          <div className="family-step"><span className="step-n">1</span><span className="label">Who's going?</span></div>
          <FamilyStrip mode="pick" picked={chosen.map((p) => p.id)} onPick={(id) => setLeft(left.includes(id) ? left.filter((x) => x !== id) : [...left, id])} size={60} />
          <p className="tiny muted">Add or change family members in <a href="#/settings">Settings</a>.</p>
          <div className="family-step"><span className="step-n">2</span><span className="label">Where to?</span></div>
          <ContextPicker value={choice} onChange={setChoice} compact />
        </div>
      )}
      {chosen.length === 0 && <p className="small muted" style={{ marginTop: 18 }}>Tap the people who are going.</p>}
      {res && chosen.length > 0 && (
        <section className="family-result">
          <div className="results-head">
            {(AI_PHOTOS || res.aiLook) ? (
              <div className="seg" role="tablist" aria-label="Show the family as">
                <button role="tab" aria-selected={view === 'mannequins'} className={view === 'mannequins' ? 'on' : ''} onClick={() => setView('mannequins')}>Mannequins</button>
                <button role="tab" aria-selected={view === 'ai'} className={view === 'ai' ? 'on' : ''} onClick={() => setView('ai')}>✦ AI photo</button>
              </div>
            ) : <span />}
            <button className="btn sm accent" onClick={save} disabled={savedKey === current || res.members.length < 2}>{res.savedId ? (savedKey === current ? '✓ Saved' : 'Save changes') : (savedKey === current ? '✓ Saved' : '♡ Save family look')}</button>
          </div>
          {view === 'mannequins' || res.members.length === 0
            ? <FamilyLineup members={res.members} onPick={openEditor} picked={editing} extra={<>
                {(res.missing || []).map((m) => {
                  const p = state.profiles.find((x) => x.id === m.id);
                  return <GhostFigure key={m.id} name={m.name} action={`Add ${p && (p.id === 'p-me' || p.name === 'Me') ? 'your' : `${m.name}'s`} clothes`} onClick={() => setAddingFor(p)} />;
                })}
              </>} />
            : <FamilyAiPhoto members={res.members} look={res.aiLook} onMade={(look) => setRes((r) => ({ ...r, aiLook: look }))} />}
          {(res.missing || []).length > 0 && <p className="tiny family-hint">{res.missing.map((m) => `${m.name} needs ${m.missing.join(', ')}`).join(' · ')} before they can be dressed.</p>}
          {res.members.length > 0 && <p className="tiny family-hint">Tap a person to change their outfit or how they wear it (rolled sleeves, tucked in, jacket tied around the waist…).</p>}
          {res.members.length >= 2 && <FamilyReview members={res.members} onPick={openEditor} ctx={res.ctx} />}
          {res.members.length < 2 && <p className="small muted">Add someone (or their clothes) to see how you look together.</p>}
        </section>
      )}
      {addingFor && (
        <UploadModal ownerName={addingFor.name} ownerId={addingFor.id} onClose={() => setAddingFor(null)}
          onSaved={(items) => { dispatch({ type: 'ADD_GARMENTS', garments: items.map((g) => ({ ...g, ownerId: addingFor.id })) }); toast(`Added to ${addingFor.name === 'Me' ? 'your' : `${addingFor.name}'s`} closet`); setAddingFor(null); }} />
      )}
      {editingMember && (
        <MemberEditor member={editingMember} pool={closetOf(editingMember.profile.id)} canSuggest={canSuggest}
          onChange={(patch) => update(editingMember.profile.id, patch)} onSuggest={() => suggest(editingMember.profile.id)}
          onClose={() => { setEditing(null); setTimeout(() => document.querySelector('.family-result')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30); }} />
      )}

      </>)}
      {tab === 'saved' && (ensembles.length === 0
        ? <div className="empty"><p className="small">No saved family looks yet. Make one, then tap Save: it will be kept here.</p><a className="btn sm" href="#/family">Make a family look</a></div>
        : (
        <section style={{ marginTop: 8 }}>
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
                      <button className="btn sm" onClick={() => { openSaved(e); go('#/family'); }}>Open</button>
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
        ))}
    </div>
  );
}
