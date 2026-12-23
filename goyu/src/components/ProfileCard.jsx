// One profile per family member: name, adult/child, age and height (with a live mannequin that resizes as you type),
// what's in their closet, and the actions: open their closet, remove them. Opened from the family list (Edit family,
// Closet → Organize) and from Family Looks.
import { useState } from 'react';
import { useStore } from '../store.jsx';
import { Modal, ConfirmButton, useToast } from './common.jsx';
import { Avatar } from './Members.jsx';
import Worn from './Worn.jsx';
import { kindForAge, sizeOf, typicalHeight, heightOf } from '../data/body.js';

const isMain = (p) => p.id === 'p-me';
const titleOf = (p) => (p.name === 'Me' ? 'Your profile' : `${p.name}'s profile`);

export function ProfileCard({ id, onClose, go }) {
  const { state, dispatch, closetOf, outfitsOf, historyOf, resolve } = useStore();
  const toast = useToast();
  const p = state.profiles.find((x) => x.id === id);
  if (!p) return null;
  const set = (patch) => dispatch({ type: 'UPDATE_PROFILE', profile: { id: p.id, ...patch } });
  const pieces = closetOf(p.id).length, outfits = outfitsOf(p.id).length, worn = historyOf(p.id);
  const last = worn[0] ? resolve(worn[0].slots) : null;
  const typical = typicalHeight(p.age);
  const child = p.kind === 'child';
  return (
    <Modal title={titleOf(p)} onClose={onClose} wide className="profile-modal">
      <div className="profile-card">
        <div className="profile-figure" aria-label={`${p.name}'s mannequin, sized by height`}>
          <div className="pf-stage"><Worn outfit={last || {}} child={child} size={sizeOf(p)} /></div>
          <span className="tiny">{heightOf(p)} cm{p.height ? '' : ' (typical)'}</span>
        </div>
        <div className="profile-fields">
          <div className="field"><label className="label" htmlFor="pf-name">Name</label>
            <input id="pf-name" className="input" value={p.name} onChange={(e) => set({ name: e.target.value })} aria-label={`Name of ${p.name}`} /></div>
          <div className="field"><span className="label">Age group</span>
            <div className="chips" role="group" aria-label={`Age group of ${p.name}`}>
              {[['adult', 'Adult'], ['child', 'Child']].map(([k, l]) => <button key={k} type="button" className={'chip' + (p.kind === k ? ' on' : '')} aria-pressed={p.kind === k} onClick={() => set({ kind: k })}>{l}</button>)}
            </div></div>
          <div className="field-row">
            <div className="field"><label className="label" htmlFor="pf-age">Age <span className="tiny" style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 400 }}>optional</span></label>
              <input id="pf-age" className="input" type="number" min="0" max="110" inputMode="numeric" value={p.age ?? ''} placeholder="e.g. 7" aria-label={`Age of ${p.name} (optional)`}
                onChange={(e) => { const age = e.target.value === '' ? null : Math.max(0, Math.min(110, Math.round(+e.target.value))); set({ age, ...(age != null ? { kind: kindForAge(age) } : {}) }); }} /></div>
            <div className="field"><label className="label" htmlFor="pf-height">Height <span className="tiny" style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 400 }}>optional</span></label>
              <span className="with-unit"><input id="pf-height" className="input" type="number" min="50" max="230" inputMode="numeric" value={p.height ?? ''} placeholder={typical ? String(typical) : 'cm'} aria-label={`Height of ${p.name} in cm (optional)`}
                onChange={(e) => set({ height: e.target.value === '' ? null : Math.round(+e.target.value) })} /><span className="tiny">cm</span></span></div>
          </div>
          <p className="tiny" style={{ margin: 0 }}>Age and height size {p.name === 'Me' ? 'your' : `${p.name}'s`} mannequin and describe {p.name === 'Me' ? 'you' : 'them'} in AI family photos{typical && !p.height ? ` (typical for ${p.age}: about ${typical} cm)` : ''}.</p>
          <div className="profile-stats">
            <span><b>{pieces}</b> pieces</span><span><b>{outfits}</b> saved outfits</span><span><b>{worn.length}</b> outfits worn</span>
          </div>
          <div className="profile-actions">
            <button type="button" className="btn accent sm" onClick={() => { dispatch({ type: 'SWITCH_PROFILE', id: p.id }); onClose(); if (go) go('#/closet'); else location.hash = '#/closet'; }}>Open {p.name === 'Me' ? 'my' : `${p.name}'s`} closet</button>
            {isMain(p)
              ? <span className="tiny muted">Main profile (can't be removed)</span>
              : <ConfirmButton label={`Remove ${p.name}`} confirmLabel={`Delete ${p.name} and their clothes?`} onConfirm={() => { dispatch({ type: 'DELETE_PROFILE', id: p.id }); toast(`${p.name} removed`); onClose(); }} />}
          </div>
        </div>
      </div>
    </Modal>
  );
}

/** The family list: everyone at a glance; tap a person for their profile; add someone. */
export function FamilyList() {
  const { state, dispatch, closetOf } = useStore();
  const toast = useToast();
  const [open, setOpen] = useState(null);
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const color = (pid) => state.profiles.findIndex((x) => x.id === pid);
  function add(e) {
    e.preventDefault();
    if (!name.trim()) return;
    dispatch({ type: 'ADD_PROFILE', name: name.trim(), kind: age !== '' ? kindForAge(age) : 'adult', age: age === '' ? null : Math.round(+age) });
    toast(`${name.trim()} added`);
    setName(''); setAge('');
  }
  return (
    <div className="profile-manager">
      <span className="label">Family members</span>
      <p className="tiny" style={{ marginTop: 2 }}>Each person has their own closet, outfits and profile. Tap someone to change their name, age or height, or to remove them.</p>
      <ul className="family-list">
        {state.profiles.map((p) => (
          <li key={p.id}>
            <button type="button" className="family-row" onClick={() => setOpen(p.id)} aria-label={`Open ${p.name}'s profile`}>
              <Avatar profile={p} size={40} color={color(p.id)} />
              <span className="family-row-text"><b>{p.name}</b>
                <span className="tiny">{[p.kind === 'child' ? 'Child' : 'Adult', p.age != null ? `${p.age} yrs` : null, p.height ? `${p.height} cm` : null, `${closetOf(p.id).length} pieces`].filter(Boolean).join(' · ')}{p.demo ? ' · demo' : ''}</span></span>
              <span className="family-row-go" aria-hidden="true">Edit ›</span>
            </button>
          </li>
        ))}
      </ul>
      <form className="profile-add" onSubmit={add}>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name, e.g. Dad or Mia" aria-label="New member name" />
        <input className="input" type="number" min="0" max="110" inputMode="numeric" value={age} placeholder="Age (optional)" aria-label="New member age (optional)" onChange={(e) => setAge(e.target.value)} />
        <button className="btn primary" type="submit">Add member</button>
      </form>
      {open && <ProfileCard id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
