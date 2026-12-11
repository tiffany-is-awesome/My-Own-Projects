// The closet doors swing open when My Closet opens: stars whirl out of the gap and the clothes sway into place.
// Plays once per visit (not on every page switch), never blocks clicks, and is skipped when the device asks
// for reduced motion.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

const KEY = 'wearwise.doorsPlayed';
const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** true while the opening is playing (the closet grid uses it to sway the clothes in). */
export function useClosetDoors() {
  const [playing, setPlaying] = useState(() => {
    try { if (reduced() || sessionStorage.getItem(KEY)) return false; sessionStorage.setItem(KEY, '1'); return true; } catch { return false; }
  });
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => setPlaying(false), 2200);
    return () => clearTimeout(t);
  }, [playing]);
  return playing;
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
