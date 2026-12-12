// The first time Goyu opens each day: a sun (or, in the evening, a moon) rises over a horizon with the day's
// greeting and date, then the screen lifts like a curtain. Once a day, about 2.5 s, any tap or key skips it.
// Not on shared lookbooks or sign-in links, and not when the device asks for reduced motion.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

const KEY = 'wearwise.dayIntro';
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

function shouldPlay() {
  try {
    const h = window.location.hash;
    if (/^#\/share\//.test(h) || /access_token=|error=|type=recovery/.test(h)) return false;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
    if (navigator.webdriver) return false; // automated test browsers (never a real visitor)
    if (localStorage.getItem(KEY) === today()) return false;
    localStorage.setItem(KEY, today());
    return true;
  } catch { return false; }
}

export default function DayIntro() {
  const [phase, setPhase] = useState(() => (shouldPlay() ? 'in' : 'done')); // in → out → done
  useEffect(() => {
    if (phase === 'done') return;
    if (phase === 'in') {
      const t = setTimeout(() => setPhase('out'), 2100);
      const skip = () => setPhase('out');
      window.addEventListener('keydown', skip);
      return () => { clearTimeout(t); window.removeEventListener('keydown', skip); };
    }
    const t = setTimeout(() => setPhase('done'), 650);
    return () => clearTimeout(t);
  }, [phase]);
  if (phase === 'done') return null;

  const now = new Date();
  const hr = now.getHours();
  const part = hr < 5 ? 'evening' : hr < 12 ? 'morning' : hr < 18 ? 'afternoon' : 'evening';
  const night = part === 'evening';
  const date = now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  return createPortal(
    <div className={`day-intro ${night ? 'night' : 'day'}${phase === 'out' ? ' out' : ''}`} onClick={() => setPhase('out')} role="presentation">
      <div className="day-sky" aria-hidden="true">
        <div className="day-sun">{!night && <i className="day-rays" />}</div>
        {night && <div className="day-stars">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ '--x': `${(i * 37) % 100}%`, '--y': `${(i * 53) % 55}%`, '--d': `${(i % 5) * 0.15}s` }} />)}</div>}
        <div className="day-horizon" />
      </div>
      <div className="day-words">
        <div className="day-greet">Good {part}</div>
        <div className="day-date">{date}</div>
        <div className="day-line">{night ? 'Let\'s plan tomorrow\'s outfit.' : 'Let\'s find today\'s outfit.'}</div>
      </div>
      <span className="day-skip">Tap to skip</span>
    </div>,
    document.body,
  );
}
