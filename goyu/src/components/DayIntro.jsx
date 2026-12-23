// The first time Goyu opens each day: a burst from the centre. Big demo-closet clothes, drawn with their fabric, folds and stitching (packed over the whole screen, leaving only
// a white middle), style words ("possibilities") and stars of different sizes explode outward, then the day's greeting appears in the middle and everything flies off.
// Which clothes, their colours, angles, sizes and the words are picked from the date, so the burst is rearranged
// every day (and stays the same all day). Once a day, about 3 s, any tap or key skips it.
// Not on shared lookbooks or sign-in links, and not when the device asks for reduced motion.
import { welcoming } from './FirstWelcome.jsx';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import GarmentArt from './GarmentArt.jsx';
import { DEMO_CLOSET } from '../data/closet.js';
import { carry } from '../carry.js';

const KEY = carry('goyu.dayIntro', 'wearwise.dayIntro');
const dayKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

function shouldPlay() {
  try {
    const h = window.location.hash;
    if (/^#\/share\//.test(h) || /access_token=|error=|type=recovery/.test(h)) return false;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
    if (navigator.webdriver) return false; // automated test browsers (never a real visitor)
    if (welcoming()) return false;          // a first visit gets the quiet welcome instead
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

// Builds the day's burst for a screen of w × h: big clothes packed edge to edge over the whole screen, leaving only
// a white space in the middle for the greeting. Pieces nearest the centre fly out first.
export function buildBurst(seedText, w, h) {
  const r = rng(seedText);
  const phone = w < 600;
  const cell = phone ? Math.max(78, w / 4.6) : Math.max(115, Math.min(200, Math.min(w, h) / 4.2));
  const clear = { w: Math.min(400, w - 24) / 2 + 6, h: phone ? 72 : 88 }; // half-size of the white middle
  const pieces = shuffle(DEMO_CLOSET, r);
  const cols = Math.ceil(w / (cell * 0.8)) + 1, rows = Math.ceil(h / (cell * 0.86)) + 1;
  const maxD = Math.hypot(w, h) / 2;
  const clothes = [];
  let n = 0;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = (col + (row % 2 ? 0.5 : 0)) * cell * 0.8 - cell * 0.3 + (r() - 0.5) * cell * 0.25;
      const y = row * cell * 0.86 - cell * 0.2 + (r() - 0.5) * cell * 0.25;
      const size = Math.round(cell * (1.6 + r() * 0.35)); // height of the 200×250 render box
      const bw = size * 0.8;
      const dx = Math.round(x - w / 2), dy = Math.round(y - h / 2);
      const rot = Math.round((r() - 0.5) * 50), t = (rot * Math.PI) / 180;
      // how far the drawn garment reaches from its centre, once turned (it fills about 66% × 90% of its box)
      const hx = bw * 0.33, hy = size * 0.45;
      const ex = Math.abs(Math.cos(t)) * hx + Math.abs(Math.sin(t)) * hy, ey = Math.abs(Math.sin(t)) * hx + Math.abs(Math.cos(t)) * hy;
      if (Math.abs(dx) < clear.w + ex && Math.abs(dy) < clear.h + ey) continue; // keep the middle white
      if (x + ex < 0 || x - ex > w || y + ey < 0 || y - ey > h) continue; // fully off-screen
      const g = pieces[n % pieces.length];
      // the drawn render of the demo piece (never a photo, so no photo backgrounds), under its own id
      const item = { ...g, id: `burst-${g.id}`, image: null, aiImage: null };
      clothes.push({ id: g.id, key: `${g.id}-${n}`, item, size, bw: Math.round(bw), dx, dy, rot, delay: Math.round((Math.hypot(dx, dy) / maxD) * 380 + r() * 90) });
      n++;
    }
  }
  const words = shuffle(WORDS, r).slice(0, phone ? 4 : 7).map((t, i, all) => {
    const a = r() * 0.6 + (i / all.length) * Math.PI * 2;
    const k = 0.35 + r() * 0.5;
    let dx = Math.cos(a) * (w / 2) * k, dy = Math.sin(a) * (h / 2) * k;
    if (Math.abs(dx) < clear.w + 50 && Math.abs(dy) < clear.h + 20) dy = Math.sign(dy || 1) * (clear.h + 24 + r() * 40);
    return { t, dx: Math.round(dx), dy: Math.round(dy), rot: Math.round((r() - 0.5) * 16), delay: 200 + Math.round(r() * 250) };
  });
  const stars = Array.from({ length: phone ? 22 : 34 }, (_, i) => {
    const a = r() * Math.PI * 2, k = 0.3 + r() * 0.8;
    const size = [6, 9, 12, 16, 22, 30, 40][Math.floor(r() * 7)];
    return { i, size, dx: Math.round(Math.cos(a) * (w / 2) * k), dy: Math.round(Math.sin(a) * (h / 2) * k), rot: Math.round(r() * 90),
      color: STAR_COLORS[Math.floor(r() * STAR_COLORS.length)], delay: Math.round(r() * 350), tw: (1 + r() * 1.4).toFixed(2) };
  });
  return { clothes, words, stars, signature: clothes.map((c) => c.id).join(',') };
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
        {burst.clothes.map((g) => (
          <span key={g.key} className="day-piece day-cloth" data-kind={g.id} style={{ ...pos(g), width: g.bw, height: g.size }}>
            <span className="day-float"><GarmentArt item={g.item} /></span>
          </span>
        ))}
        {burst.stars.map((s) => (
          <span key={`s${s.i}`} className="day-piece day-star" style={{ ...pos(s), width: s.size, height: s.size, '--tw': `${s.tw}s` }}>
            <svg viewBox="0 0 24 24" width={s.size} height={s.size}><path d={STAR} fill={s.color} /></svg>
          </span>
        ))}
        {burst.words.map((w) => (
          <span key={w.t} className="day-piece day-word" style={pos(w)}>{w.t}</span>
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

export const STAR = 'M12 0 L14.6 9.4 L24 12 L14.6 14.6 L12 24 L9.4 14.6 L0 12 L9.4 9.4 Z';
export const STAR_COLORS = ['#E6C76A', '#C9A13A', '#D3121B', '#1B1B1B', '#F3C7C9'];
const WORDS = ['Bold', 'Cozy', 'Chic', 'Classic', 'Sporty', 'Romantic', 'Edgy', 'Minimal', 'Playful', 'Polished', 'Boho', 'Smart', 'Breezy', 'Sharp'];
