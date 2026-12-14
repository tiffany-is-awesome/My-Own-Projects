// The closet doors swing open whenever you come into My Closet from another part of Goyu: stars whirl out of the
// gap and the clothes sway into place. Not when you move between Clothes, Outfits and their sub-tabs (you're
// already inside the closet), and it waits for the start-of-day greeting to finish so it isn't hidden behind it.
// Never blocks clicks, and is skipped when the device asks for reduced motion.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

// Pages that are inside the closet (switching between these doesn't reopen the doors).
const INSIDE = new Set(['closet', 'insights', 'organize', 'saved', 'builder', 'dressing', 'inspiration', 'history', 'style']);
const placeOf = (hash) => (hash || '').replace(/^#\/?/, '').split(/[/?]/)[0] || 'home';
let cameFrom = null; // the page before the current one
if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', (e) => { cameFrom = placeOf(new URL(e.oldURL).hash); });
}
const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** true while the opening is playing (the closet grid uses it to sway the clothes in). */
export function useClosetDoors() {
  const [phase, setPhase] = useState(() => {
    if (reduced() || navigator.webdriver) return 'off'; // automated test browsers skip it unless a test asks
    if (cameFrom && INSIDE.has(cameFrom)) return 'off';
    return 'wait';
  });
  useEffect(() => {
    if (phase === 'wait') {
      // hold until the start-of-day greeting is gone
      const tick = () => { if (!document.querySelector('.day-intro')) setPhase('play'); };
      tick();
      const t = setInterval(tick, 150);
      return () => clearInterval(t);
    }
    if (phase === 'play') {
      const t = setTimeout(() => setPhase('off'), 2200);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [phase]);
  return phase === 'play';
}

// Stars: angle, distance, size, delay and color, fixed so the burst looks the same every time.
const STARS = Array.from({ length: 22 }, (_, i) => ({
  a: (i * 137.5) % 360, r: 110 + ((i * 53) % 220), s: 16 + ((i * 7) % 18), d: (i % 6) * 0.05, c: i % 3 === 0 ? 'var(--accent)' : i % 3 === 1 ? '#C9A227' : '#1B1B1B',
}));

export default function ClosetDoors() {
  // Rendered straight into <body>, so the page's own fade-in doesn't make the doors see-through.
  return createPortal(
    <div className="closet-doors" aria-hidden="true">
      <div className="door left"><i className="panel top" /><i className="panel bottom" /><i className="handle" /></div>
      <div className="door right"><i className="panel top" /><i className="panel bottom" /><i className="handle" /></div>
      <div className="door-stars">
        {STARS.map((st, i) => (
          <span key={i} style={{ '--a': `${st.a}deg`, '--r': `${st.r}px`, '--s': `${st.s}px`, '--d': `${st.d}s`, color: st.c }}>✦</span>
        ))}
      </div>
    </div>,
    document.body,
  );
}
