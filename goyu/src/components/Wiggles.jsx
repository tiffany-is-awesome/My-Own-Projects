// Little tap animations (slow and small, so they feel calm), all in one place: tab-bar icons hop, the + spins, the settings gear turns, the logo flips,
// buttons squish, chips and tabs pop, avatars jump, clothes cards hop, home tiles bounce.
// One listener for the whole app (nothing to add to each button). Skipped when the device asks for reduced motion.
// Uses the Web Animations API, so nothing is left behind on the page and a quick double tap just restarts the move.
import { useEffect } from 'react';

const ease = 'cubic-bezier(.33, 1.2, .5, 1)'; // a soft, small overshoot

// [selector, which part moves (null = the element itself), keyframes, duration ms, name, stagger ms]
// Kept slow and small on purpose: a gentle nudge, not a jolt.
export const MOVES = [
  ['.tabbar a.create', 'svg', [{ transform: 'rotate(0) scale(1)' }, { transform: 'rotate(72deg) scale(1.1)', offset: 0.4 }, { transform: 'rotate(72deg) scale(1)' }], 950, 'spin'],
  ['.tabbar a', 'svg', [{ transform: 'translateY(0)' }, { transform: 'translateY(-6px)', offset: 0.3 }, { transform: 'translateY(0)' }], 1000, 'hop'],
  ['.icon-link', 'svg', [{ transform: 'rotate(0)' }, { transform: 'rotate(90deg)' }], 800, 'turn'],
  ['.logo', '.logo-word', [{ transform: 'rotateY(0)' }, { transform: 'rotateY(360deg)' }], 900, 'flip'],
  ['.member', '.avatar-badge', [{ transform: 'translateY(0)' }, { transform: 'translateY(-6px) rotate(-3deg)', offset: 0.3 }, { transform: 'translateY(0) rotate(0)' }], 1000, 'jump'],
  ['.card', '.card-stage > *:first-child', [{ transform: 'translateY(0) rotate(0)' }, { transform: 'translateY(-7px) rotate(-1.5deg)', offset: 0.3 }, { transform: 'translateY(0) rotate(0)' }], 1000, 'hop'],
  ['.family-banner', '.family-faces > *', [{ transform: 'translateY(0)' }, { transform: 'translateY(-6px)', offset: 0.3 }, { transform: 'translateY(0)' }], 950, 'jump', 90],
  ['.home-tile', null, [{ transform: 'scale(1)' }, { transform: 'scale(.98)', offset: 0.25 }, { transform: 'scale(1)' }], 800, 'bounce'],
  ['.chip, .hub-tab, .nav a', null, [{ transform: 'scale(1)' }, { transform: 'scale(.96)', offset: 0.25 }, { transform: 'scale(1)' }], 750, 'pop'],
  ['.btn:not(.heart-btn):not(.ghost-action)', null, [{ transform: 'scale(1)' }, { transform: 'scale(.97)', offset: 0.25 }, { transform: 'scale(1)' }], 750, 'squish'],
];

// Multi-step moves: the first step (the lift) starts fast so it answers your touch straight away; the rest
// (the float back down) is slow and smooth.
const LIFT = 'cubic-bezier(.15, .85, .3, 1)', SETTLE = 'cubic-bezier(.45, 0, .3, 1)';
const shaped = (frames) => (frames.length > 2 ? frames.map((f, i) => ({ ...f, easing: i === 0 ? LIFT : SETTLE })) : frames);

function play(el, part, frames, ms, name, stagger, from = 0) {
  const parts = part ? [...el.querySelectorAll(part)] : [el];
  parts.forEach((p, i) => {
    p.getAnimations?.().forEach((a) => a.id === 'wiggle' && a.cancel());
    const a = p.animate(shaped(frames), { duration: ms, easing: frames.length > 2 ? 'linear' : ease, delay: i * stagger });
    a.id = 'wiggle';
    if (from) a.currentTime = from; // carrying on a move that already started
    p.dataset.wiggled = name; // lets the tests see which move played
  });
}

const find = (target) => {
  for (const m of MOVES) { const el = target.closest(m[0]); if (el && !el.disabled) return [el, m]; }
  return [null, null];
};

// A link that changes the page can get redrawn as a new element; carry the move on over there.
function follow(el, move, started) {
  const href = el.getAttribute('href');
  if (!href) return;
  const [sel, part, frames, ms, name, stagger = 0] = move;
  let tries = 0;
  const check = () => {
    if (el.isConnected) { if (++tries < 12) requestAnimationFrame(check); return; } // the page may take a few frames to redraw
    const again = [...document.querySelectorAll(`a[href="${CSS.escape(href)}"]`)].find((x) => x.matches(sel));
    const t = performance.now() - started;
    if (again && t < ms) play(again, part, frames, ms, name, stagger, t);
  };
  requestAnimationFrame(check);
}

let last = { el: null, at: 0 }; // the element the finger/mouse last pressed, and when

/** Plays the move for whatever was tapped. Returns its name (or null). */
export function wiggle(target) {
  const [el, move] = find(target);
  if (!el) return null;
  const [, part, frames, ms, name, stagger = 0] = move;
  play(el, part, frames, ms, name, stagger);
  last = { el, at: performance.now() };
  return name;
}

export default function Wiggles() {
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    // Start on the press itself (no waiting for the finger to lift)…
    const onDown = (e) => { if (e.button === 0 && e.target instanceof Element) wiggle(e.target); };
    // …and on the click that follows only follow the move if the page redraws. Keyboard presses (no press first) start it here.
    const onClick = (e) => {
      if (!(e.target instanceof Element)) return;
      const [el, move] = find(e.target);
      if (!el) return;
      if (last.el === el && performance.now() - last.at < 1500) follow(el, move, last.at);
      else { wiggle(e.target); follow(el, move, last.at); }
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('click', onClick, true);
    return () => { document.removeEventListener('pointerdown', onDown, true); document.removeEventListener('click', onClick, true); };
  }, []);
  return null;
}
