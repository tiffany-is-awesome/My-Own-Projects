// The things people do most, one tap away from anywhere: a round "+" button in the corner opens a short menu.
// "Add clothes" opens right where you are (no trip to the closet first); the others jump straight to the page.
import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store.jsx';
import { useToast } from './common.jsx';
import UploadModal from './UploadModal.jsx';

const ACTIONS = [
  { id: 'today', label: 'Outfit for today', hint: 'Three ideas for today', href: '#/create/go' },
  { id: 'add', label: 'Add clothes', hint: 'Photos or by hand' },
  { id: 'build', label: 'Build my own outfit', hint: 'Pick piece by piece', href: '#/builder' },
  { id: 'plan', label: 'Plan a day', hint: 'Put an outfit on the calendar', href: '#/calendar' },
];

// Pages that already show these actions, or where a floating button would get in the way.
const HIDE_ON = new Set(['share', 'create', 'mix']);

export default function QuickActions({ route, go }) {
  const { dispatch, profile } = useStore();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const wrap = useRef(null);
  const who = profile.name === 'Me' ? 'your' : `${profile.name}'s`;

  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (wrap.current && !wrap.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    window.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); window.removeEventListener('keydown', esc); };
  }, [open]);
  useEffect(() => setOpen(false), [route]);

  if (HIDE_ON.has(route)) return null;

  function pick(a) {
    setOpen(false);
    if (a.id === 'add') setUploading(true);
    else go(a.href);
  }
  function added(items) {
    dispatch({ type: 'ADD_GARMENTS', garments: items });
    dispatch({ type: 'ONBOARDED' });
    setUploading(false);
    toast(`${items.length} piece${items.length > 1 ? 's' : ''} added to ${who} closet`);
  }

  return (
    <>
      <div className={'quick' + (open ? ' open' : '')} ref={wrap}>
        {open && (
          <div className="quick-menu" role="menu" aria-label="Quick actions">
            {ACTIONS.map((a) => (
              <button key={a.id} role="menuitem" className="quick-item" onClick={() => pick(a)}>
                <b>{a.label}</b><span className="tiny">{a.hint}</span>
              </button>
            ))}
          </div>
        )}
        <button className="quick-btn" aria-label="Quick actions" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
        </button>
      </div>
      {uploading && <UploadModal onClose={() => setUploading(false)} onSaved={added} ownerName={profile.name} />}
    </>
  );
}
