// Family members as round name badges. Each member is a "mini account" with their own closet, saved outfits and
// lookbooks; tapping a badge switches whose closet you see (everywhere in Goyu).
import { useState } from 'react';
import { useStore } from '../store.jsx';
import { Modal } from './common.jsx';
import { FamilyList, ProfileCard } from './ProfileCard.jsx';

const COLORS = ['#1B1B1B', '#D3121B', '#2F5D8A', '#2F7D4F', '#B5621B', '#6B3FA0', '#8A6D1E', '#3D7F86'];
export const colorOf = (profiles, id) => COLORS[Math.max(0, profiles.findIndex((p) => p.id === id)) % COLORS.length];
export const closetTitle = (p) => (p.id === 'p-me' || p.name === 'Me' ? 'My Closet' : `${p.name}'s Closet`);

export function Avatar({ profile, size = 44, color }) {
  const letter = (profile.name || '?').trim().charAt(0).toUpperCase();
  return (
    <span className="avatar-badge" style={{ width: size, height: size, fontSize: size * 0.42, background: color }} aria-hidden="true">
      {letter}{profile.kind === 'child' && <i className="kid-dot" title="Child" />}
    </span>
  );
}

/** Badges for every family member + "+" to add someone. mode "switch" (closet) or "pick" (family looks). */
export function FamilyStrip({ mode = 'switch', picked = [], onPick, size = 52, showCounts = true }) {
  const { state, dispatch, profile, closetOf } = useStore();
  const [managing, setManaging] = useState(false);
  const [card, setCard] = useState(null);   // whose profile is open
  return (
    <>
      <div className="family-strip" role={mode === 'switch' ? 'tablist' : 'group'} aria-label={mode === 'switch' ? 'Whose closet' : "Who's going"}>
        {state.profiles.map((p) => {
          const on = mode === 'switch' ? p.id === profile.id : picked.includes(p.id);
          return (
            <button key={p.id} type="button" className={'member' + (on ? ' on' : '')} role={mode === 'switch' ? 'tab' : undefined}
              aria-selected={mode === 'switch' ? on : undefined} aria-pressed={mode === 'pick' ? on : undefined}
              title={mode === 'switch' && on ? `Tap again for ${p.name === 'Me' ? 'your' : `${p.name}'s`} profile` : undefined}
              aria-label={mode === 'switch' && on ? `${p.name}, open profile` : undefined}
              onClick={() => (mode === 'switch' ? (on ? setCard(p.id) : dispatch({ type: 'SWITCH_PROFILE', id: p.id })) : onPick(p.id))}>
              <Avatar profile={p} size={size} color={colorOf(state.profiles, p.id)} />
              <span className="member-name">{p.name}</span>
              {showCounts && <span className="member-count">{closetOf(p.id).length} pieces</span>}
              {mode === 'pick' && <span className="member-check" aria-hidden="true">{on ? '✓' : ''}</span>}
              {mode === 'switch' && on && <span className="member-edit" aria-hidden="true">✎</span>}
            </button>
          );
        })}
        <button type="button" className="member add" onClick={() => setManaging(true)} aria-label="Add or edit family members">
          <span className="avatar-badge plus" style={{ width: size, height: size, fontSize: size * 0.5 }} aria-hidden="true">+</span>
          <span className="member-name">{state.profiles.length > 1 ? 'Edit family' : 'Add family'}</span>
          {showCounts && <span className="member-count">{state.profiles.length > 1 ? 'profiles' : 'own closets'}</span>}
        </button>
      </div>
      {managing && <Modal title="Family members" onClose={() => setManaging(false)}><FamilyList /></Modal>}
      {card && <ProfileCard id={card} onClose={() => setCard(null)} />}
    </>
  );
}
