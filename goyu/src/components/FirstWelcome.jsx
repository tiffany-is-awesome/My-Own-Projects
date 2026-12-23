// The very first visit: a quiet welcome before anything else, so nobody is dropped straight into the app.
// Shown once, only to someone new (empty closet, never seen the tour). No clothes are shown or added.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useStore } from '../store.jsx';
import { carry } from '../carry.js';
import { startTour, tourSeen } from './Tour.jsx';

const KEY = carry('goyu.welcomed', 'wearwise.welcomed');
const DAY = 'goyu.dayIntro';
const today = () => new Date().toISOString().slice(0, 10);

export function shouldWelcome(owned) {
  try {
    if (localStorage.getItem(KEY) === '1' || tourSeen()) return false;
    const h = window.location.hash;
    if (/^#\/share\//.test(h) || /access_token=|error=|type=recovery/.test(h)) return false;
    return owned.length === 0;
  } catch { return false; }
}
/** True on the visit that shows the welcome: the morning clothes burst waits for another day. */
let showing = false;
export const welcoming = () => showing;

/** A hanger that draws itself: clothes-related, without showing any clothes. */
export function Hanger({ className = '' }) {
  return (
    <svg className={'hanger ' + className} viewBox="0 0 120 70" aria-hidden="true">
      <path pathLength="1" d="M60 22 C60 16 66 14 66 9 C66 4 62 1 58 1 C54 1 51 4 51 7 M60 22 L6 56 C2 59 4 64 9 64 L111 64 C116 64 118 59 114 56 Z" />
    </svg>
  );
}

const STEPS = [
  ['Add your clothes', 'Take photos of what you already own, however messy. Goyu cuts each piece out and notes its details.'],
  ['Tell it about your day', 'Where you are going and what the weather is like.'],
  ['Get outfits that work', 'Honest ratings with the reasons, for you and the whole family.'],
];

export default function FirstWelcome() {
  const { owned } = useStore();
  const [phase, setPhase] = useState(() => { showing = shouldWelcome(owned); return showing ? 'in' : 'done'; }); // in → out → done
  const btn = useRef(null);
  const finish = (tour) => {
    try { localStorage.setItem(KEY, '1'); localStorage.setItem(DAY, today()); } catch { /* private mode */ }
    setPhase('out');
    setTimeout(() => { setPhase('done'); if (tour) startTour(); }, 600);
  };
  useEffect(() => {
    if (phase !== 'in') return;
    const t = setTimeout(() => btn.current?.focus({ preventScroll: true }), 900);
    const onKey = (e) => { if (e.key === 'Escape') finish(false); };
    window.addEventListener('keydown', onKey);
    return () => { clearTimeout(t); window.removeEventListener('keydown', onKey); };
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps
  if (phase === 'done') return null;
  return createPortal(
    <div className={'first-welcome' + (phase === 'out' ? ' out' : '')} role="dialog" aria-modal="true" aria-labelledby="fw-title">
      <CalmSky />
      <div className="fw-inner">
        <Hanger className="fw-hanger" />
        <p className="fw-name"><b>Goyu</b> <span lang="ko">고유</span></p>
        <h1 id="fw-title" className="fw-title">Welcome</h1>
        <p className="fw-lede">Goyu is Korean for “uniquely yours.” It's a personal stylist for the clothes you already own.</p>
        <ol className="fw-steps">
          {STEPS.map(([t, d], i) => (
            <li key={t} style={{ '--d': `${700 + i * 160}ms` }}><span className="fw-num">{i + 1}</span><span><b>{t}</b><span className="fw-step-text">{d}</span></span></li>
          ))}
        </ol>
        <p className="fw-note">Your closet starts empty. Only your own clothes go in it. It's saved in this browser, and you can sign in to keep it on all your devices.</p>
        <div className="fw-actions">
          <button ref={btn} type="button" className="btn accent fw-go" onClick={() => finish(false)}>Let's begin</button>
          <button type="button" className="linklike fw-tour" onClick={() => finish(true)}>Show me around first</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** A soft, slowly drifting backdrop for the calm pages. Still when the visitor prefers less motion. */
export function CalmSky() {
  return (
    <div className="calm-sky" aria-hidden="true">
      <span className="sky-blob b1" /><span className="sky-blob b2" /><span className="sky-blob b3" />
    </div>
  );
}
