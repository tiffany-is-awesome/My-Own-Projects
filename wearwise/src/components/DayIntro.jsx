// The first time Goyu opens each day: a burst from the centre. Clothes, style words ("possibilities") and stars of
// different sizes explode outward, then the day's greeting appears in the middle and everything flies off.
// Which clothes, their colours, angles, sizes and the words are picked from the date, so the burst is rearranged
// every day (and stays the same all day). Once a day, about 3 s, any tap or key skips it.
// Not on shared lookbooks or sign-in links, and not when the device asks for reduced motion.
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';

const KEY = 'wearwise.dayIntro';
const dayKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

function shouldPlay() {
  try {
    const h = window.location.hash;
    if (/^#\/share\//.test(h) || /access_token=|error=|type=recovery/.test(h)) return false;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
    if (navigator.webdriver) return false; // automated test browsers (never a real visitor)
    if (localStorage.getItem(KEY) === dayKey()) return false;
    localStorage.setItem(KEY, dayKey());
    return true;
  } catch { return false; }
}

// Small seeded random generator: the same date always gives the same burst.
function rng(seedText) {
  let h = 1779033703 ^ seedText.length;
  for (let i = 0; i < seedText.length; i++) { h = Math.imul(h ^ seedText.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const shuffle = (arr, r) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Builds the day's burst for a screen of w × h. Clothes sit on an oval around the centre, kept clear of the greeting.
export function buildBurst(seedText, w, h) {
  const r = rng(seedText);
  const phone = w < 600;
  const count = phone ? 7 : 9;
  const kinds = shuffle(GARMENTS, r).slice(0, count);
  const colors = shuffle(COLORS, r);
  const base = Math.max(58, Math.min(130, Math.min(w, h) * 0.16));
  const text = { w: Math.min(380, w - 40) / 2, h: 90 }; // half-size of the greeting box
  const start = r() * Math.PI * 2;
  const clothes = kinds.map((g, i) => {
    const size = Math.round(base * (0.8 + r() * 0.45));
    const a = start + (i / count) * Math.PI * 2 + (r() - 0.5) * (Math.PI / count);
    const rx = w / 2 - size / 2 - 12, ry = h / 2 - size / 2 - 40;
    let k = 0.72 + r() * 0.26;
    const at = (kk) => [Math.cos(a) * rx * kk, Math.sin(a) * ry * kk];
    let [dx, dy] = at(k);
    // push outward until it clears the greeting in the middle
    while (k < 1 && Math.abs(dx) < text.w + size / 2 && Math.abs(dy) < text.h + size / 2) { k += 0.04; [dx, dy] = at(k); }
    // narrow screens: still touching the greeting → move it above or below instead
    if (Math.abs(dx) < text.w + size / 2 && Math.abs(dy) < text.h + size / 2) dy = Math.sign(dy || 1) * (text.h + size / 2 + 8);
    const fill = colors[i % colors.length];
    return { ...g, size, dx: Math.round(dx), dy: Math.round(dy), rot: Math.round((r() - 0.5) * 50), fill, line: fill === '#FFFFFF' ? '#1B1B1B' : darken(fill), delay: Math.round(r() * 160) };
  });
  const words = shuffle(WORDS, r).slice(0, phone ? 3 : 5).map((t, i, all) => {
    const a = start + Math.PI / count + (i / all.length) * Math.PI * 2 + (r() - 0.5) * 0.4;
    const k = 0.42 + r() * 0.2;
    let dx = Math.cos(a) * (w / 2) * k, dy = Math.sin(a) * (h / 2) * k;
    if (Math.abs(dy) < text.h + 18) dy = Math.sign(dy || 1) * (text.h + 18 + r() * 30);
    return { t, dx: Math.round(dx), dy: Math.round(dy), rot: Math.round((r() - 0.5) * 16), delay: 120 + Math.round(r() * 200) };
  });
  const stars = Array.from({ length: phone ? 18 : 26 }, (_, i) => {
    const a = r() * Math.PI * 2, k = 0.25 + r() * 0.85;
    const size = [6, 9, 12, 16, 22, 30][Math.floor(r() * 6)];
    return { i, size, dx: Math.round(Math.cos(a) * (w / 2) * k), dy: Math.round(Math.sin(a) * (h / 2) * k), rot: Math.round(r() * 90),
      color: STAR_COLORS[Math.floor(r() * STAR_COLORS.length)], delay: Math.round(r() * 300), tw: (1 + r() * 1.4).toFixed(2) };
  });
  return { clothes, words, stars, signature: clothes.map((c) => `${c.id}:${c.fill}`).join(',') };
}

export default function DayIntro() {
  const [phase, setPhase] = useState(() => (shouldPlay() ? 'in' : 'done')); // in → out → done
  useEffect(() => {
    if (phase === 'done') return;
    if (phase === 'in') {
      const t = setTimeout(() => setPhase('out'), 2900);
      const skip = () => setPhase('out');
      window.addEventListener('keydown', skip);
      return () => { clearTimeout(t); window.removeEventListener('keydown', skip); };
    }
    const t = setTimeout(() => setPhase('done'), 650);
    return () => clearTimeout(t);
  }, [phase]);
  const burst = useMemo(() => (phase === 'done' ? null : buildBurst(dayKey(), window.innerWidth, window.innerHeight)), [phase === 'done']); // eslint-disable-line react-hooks/exhaustive-deps
  if (phase === 'done' || !burst) return null;

  const now = new Date();
  const hr = now.getHours();
  const part = hr < 5 ? 'evening' : hr < 12 ? 'morning' : hr < 18 ? 'afternoon' : 'evening';
  const date = now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  const pos = (p) => ({ '--dx': `${p.dx}px`, '--dy': `${p.dy}px`, '--r': `${p.rot}deg`, '--d': `${p.delay}ms` });
  return createPortal(
    <div className={`day-intro${phase === 'out' ? ' out' : ''}`} onClick={() => setPhase('out')} role="presentation" data-mix={burst.signature}>
      <div className="day-burst" aria-hidden="true">
        <span className="day-flash" />
        {burst.stars.map((s) => (
          <span key={`s${s.i}`} className="day-piece day-star" style={{ ...pos(s), width: s.size, height: s.size, '--tw': `${s.tw}s` }}>
            <svg viewBox="0 0 24 24" width={s.size} height={s.size}><path d={STAR} fill={s.color} /></svg>
          </span>
        ))}
        {burst.words.map((w) => (
          <span key={w.t} className="day-piece day-word" style={pos(w)}>{w.t}</span>
        ))}
        {burst.clothes.map((g) => (
          <span key={g.id} className="day-piece day-cloth" data-kind={g.id} style={{ ...pos(g), width: g.size, height: g.size }}>
            <svg viewBox="0 0 100 100" width={g.size} height={g.size}>
              <path d={g.d} fill={g.fill} stroke={g.line} strokeWidth="2.5" strokeLinejoin="round" />
              {g.extra && <path d={g.extra} fill="none" stroke={g.line} strokeWidth="2.5" strokeLinecap="round" />}
            </svg>
          </span>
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

function darken(hex) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.round(v * 0.68).toString(16).padStart(2, '0');
  return `#${f(n >> 16)}${f((n >> 8) & 255)}${f(n & 255)}`;
}

const STAR = 'M12 0 L14.6 9.4 L24 12 L14.6 14.6 L12 24 L9.4 14.6 L0 12 L9.4 9.4 Z';
const STAR_COLORS = ['#E6C76A', '#C9A13A', '#D3121B', '#1B1B1B', '#F3C7C9'];
const COLORS = ['#D3121B', '#1B1B1B', '#FFFFFF', '#C8A27A', '#4A6A95', '#E9B949', '#2E7D5B', '#F3C7C9', '#7A4E9E', '#E87A2F'];
const WORDS = ['Bold', 'Cozy', 'Chic', 'Classic', 'Sporty', 'Romantic', 'Edgy', 'Minimal', 'Playful', 'Polished', 'Boho', 'Smart', 'Breezy', 'Sharp'];
// Clothes drawn in a 100 × 100 box.
const GARMENTS = [
  { id: 'tee', d: 'M22 18 L38 12 Q50 22 62 12 L78 18 L94 38 L80 46 L76 40 L76 90 L24 90 L24 40 L20 46 L6 38 Z' },
  { id: 'dress', d: 'M38 6 Q50 14 62 6 L66 10 L61 38 L84 96 L16 96 L39 38 L34 10 Z', extra: 'M39 38 Q50 43 61 38' },
  { id: 'coat', d: 'M22 8 L40 4 L50 28 L60 4 L78 8 L92 22 L88 94 L76 94 L73 42 L72 98 L28 98 L27 42 L24 94 L12 94 L8 22 Z', extra: 'M50 28 L50 98' },
  { id: 'shirt', d: 'M24 12 L42 8 L50 18 L58 8 L76 12 L92 32 L86 80 L77 80 L75 40 L75 94 L25 94 L25 40 L23 80 L14 80 L8 32 Z', extra: 'M50 18 L50 94 M42 8 L47 24 M58 8 L53 24' },
  { id: 'skirt', d: 'M30 18 L70 18 L88 86 L12 86 Z', extra: 'M30 27 L70 27 M42 27 L36 86 M58 27 L64 86' },
  { id: 'pants', d: 'M28 6 L72 6 L78 96 L57 96 L50 34 L43 96 L22 96 Z', extra: 'M28 14 L72 14' },
  { id: 'hat', d: 'M8 70 Q50 82 92 70 Q88 61 70 59 Q68 28 50 26 Q32 28 30 59 Q12 61 8 70 Z', extra: 'M31 54 Q50 61 69 54' },
  { id: 'bag', d: 'M18 42 L82 42 L88 90 L12 90 Z', extra: 'M35 42 Q35 16 50 16 Q65 16 65 42' },
  { id: 'shoe', d: 'M8 66 L8 42 Q24 44 36 32 L50 38 Q62 54 86 58 Q95 62 93 74 L8 74 Z', extra: 'M8 68 L93 68' },
  { id: 'scarf', d: 'M18 14 Q50 32 82 14 L82 30 Q66 40 63 48 L72 94 L55 94 L50 52 Q36 42 18 30 Z' },
  { id: 'glasses', d: 'M8 40 L44 40 Q44 64 26 64 Q8 64 8 40 Z M56 40 L92 40 Q92 64 74 64 Q56 64 56 40 Z', extra: 'M44 44 Q50 37 56 44' },
];
