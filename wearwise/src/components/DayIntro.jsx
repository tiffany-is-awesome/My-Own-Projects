// The first time Goyu opens each day: a clothes rail draws across, four hangers drop onto it and sway into place,
// then the day's greeting and date appear and the screen lifts like a curtain. Once a day, about 2.5 s, any tap or key skips it.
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
      const t = setTimeout(() => setPhase('out'), 2700);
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
  const date = now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  return createPortal(
    <div className={`day-intro${phase === 'out' ? ' out' : ''}`} onClick={() => setPhase('out')} role="presentation">
      <div className="day-rack" aria-hidden="true">
        <div className="day-rail" />
        {GARMENTS.map((g, i) => (
          <svg key={g.id} className="day-hanger" style={{ '--i': i, '--sw': i % 2 ? '-9deg' : '9deg' }} viewBox="0 0 120 190" width="120" height="190">
            <path d="M60 4 a8 8 0 1 1 8 8 q0 6 -8 10" fill="none" stroke="#1B1B1B" strokeWidth="3" strokeLinecap="round" />
            <path d="M60 22 L14 48 h92 Z" fill="none" stroke="#1B1B1B" strokeWidth="3" strokeLinejoin="round" />
            <path d={g.d} fill={g.fill} stroke={g.line} strokeWidth="2" strokeLinejoin="round" />
            {g.extra && <path d={g.extra} fill="none" stroke={g.line} strokeWidth="2" strokeLinecap="round" />}
          </svg>
        ))}
      </div>
      <div className="day-words">
        <div className="day-greet">Good {part}</div>
        <div className="day-date">{date}</div>
        <div className="day-line">{part === 'evening' ? 'Let\'s plan tomorrow\'s outfit.' : 'Let\'s find today\'s outfit.'}</div>
      </div>
      <span className="day-skip">Tap to skip</span>
    </div>,
    document.body,
  );
}

// Garments hanging from the hanger's bar (y ≈ 48): a tee, a dress, a coat and a shirt.
const GARMENTS = [
  { id: 'tee', fill: '#FFFFFF', line: '#1B1B1B', d: 'M26 50 L44 46 Q60 56 76 46 L94 50 L112 74 L96 84 L92 76 L92 150 L28 150 L28 76 L24 84 L8 74 Z' },
  { id: 'dress', fill: '#D3121B', line: '#9E0D14', d: 'M42 48 Q60 58 78 48 L82 52 L76 92 L102 178 L18 178 L44 92 L38 52 Z', extra: 'M44 92 Q60 98 76 92' },
  { id: 'coat', fill: '#C8A27A', line: '#8E6E4C', d: 'M24 50 L46 46 L60 74 L74 46 L96 50 L110 66 L104 160 L88 160 L86 96 L84 178 L36 178 L34 96 L32 160 L16 160 L10 66 Z', extra: 'M60 74 L60 178 M52 110 h0 M52 132 h0' },
  { id: 'shirt', fill: '#4A6A95', line: '#2F4A6E', d: 'M26 50 L48 46 L60 58 L72 46 L94 50 L110 72 L104 132 L94 132 L92 84 L92 156 L28 156 L28 84 L26 132 L16 132 L10 72 Z', extra: 'M60 58 L60 156 M48 46 L56 64 M72 46 L64 64' },
];
