// Little tap animations (slow and small, so they feel calm), all in one place: tab-bar icons hop, the + spins, the settings gear turns, the logo flips,
// buttons squish, chips and tabs pop, avatars jump, clothes cards hop, home tiles bounce.
// One listener for the whole app (nothing to add to each button). Skipped when the device asks for reduced motion.
// Uses the Web Animations API, so nothing is left behind on the page and a quick double tap just restarts the move.
import { useEffect } from 'react';

const ease = 'cubic-bezier(.33, 1.2, .5, 1)'; // a soft, small overshoot

// [selector, which part moves (null = the element itself), keyframes, duration ms, name, stagger ms]
// Kept slow and small on purpose: a gentle nudge, not a jolt.
export const MOVES = [
  ['.tabbar a.create', 'svg', [{ transform: 'rotate(0) scale(1)' }, { transform: 'rotate(72deg) scale(1.1)', offset: 0.6 }, { transform: 'rotate(72deg) scale(1)' }], 800, 'spin'],
  ['.tabbar a', 'svg', [{ transform: 'translateY(0)' }, { transform: 'translateY(-5px)', offset: 0.4 }, { transform: 'translateY(0)', offset: 0.8 }, { transform: 'translateY(0)' }], 700, 'hop'],
  ['.icon-link', 'svg', [{ transform: 'rotate(0)' }, { transform: 'rotate(90deg)' }], 800, 'turn'],
  ['.logo', '.logo-mark', [{ transform: 'rotateY(0)' }, { transform: 'rotateY(360deg)' }], 900, 'flip'],
  ['.member', '.avatar-badge', [{ transform: 'translateY(0)' }, { transform: 'translateY(-5px) rotate(-3deg)', offset: 0.45 }, { transform: 'translateY(0) rotate(0)' }], 700, 'jump'],
  ['.card', '.card-stage > *:first-child', [{ transform: 'translateY(0) rotate(0)' }, { transform: 'translateY(-6px) rotate(-1.5deg)', offset: 0.45 }, { transform: 'translateY(0) rotate(0)' }], 700, 'hop'],
  ['.family-banner', '.family-faces > *', [{ transform: 'translateY(0)' }, { transform: 'translateY(-5px)', offset: 0.45 }, { transform: 'translateY(0)' }], 650, 'jump', 90],
  ['.home-tile', null, [{ transform: 'scale(1)' }, { transform: 'scale(.98)', offset: 0.35 }, { transform: 'scale(1)' }], 600, 'bounce'],
  ['.chip, .hub-tab, .nav a', null, [{ transform: 'scale(1)' }, { transform: 'scale(.96)', offset: 0.35 }, { transform: 'scale(1)' }], 550, 'pop'],
  ['.btn:not(.heart-btn)', null, [{ transform: 'scale(1)' }, { transform: 'scale(.97)', offset: 0.35 }, { transform: 'scale(1)' }], 550, 'squish'],
];

function play(el, part, frames, ms, name, stagger) {
  const parts = part ? [...el.querySelectorAll(part)] : [el];
  parts.forEach((p, i) => {
    p.getAnimations?.().forEach((a) => a.id === 'wiggle' && a.cancel());
    const a = p.animate(frames, { duration: ms, easing: frames.length > 2 ? 'cubic-bezier(.45, 0, .25, 1)' : ease, delay: i * stagger }); // multi-step moves set their own rhythm
    a.id = 'wiggle';
    p.dataset.wiggled = name; // lets the tests see which move played
  });
}

export function wiggle(target) {
  for (const [sel, part, frames, ms, name, stagger = 0] of MOVES) {
    const el = target.closest(sel);
    if (!el || el.disabled) continue;
    play(el, part, frames, ms, name, stagger);
    // A link that changes the page can get redrawn as a new element; play the move on that one instead.
    const href = el.getAttribute('href');
    if (href) {
      let tries = 0;
      const check = () => {
        if (el.isConnected) { if (++tries < 10) requestAnimationFrame(check); return; } // the page may take a few frames to redraw
        const again = [...document.querySelectorAll(`a[href="${CSS.escape(href)}"]`)].find((x) => x.matches(sel));
        if (again) play(again, part, frames, ms, name, stagger);
      };
      requestAnimationFrame(check);
    }
    return name;
  }
  return null;
}

export default function Wiggles() {
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const onClick = (e) => { if (e.target instanceof Element) wiggle(e.target); };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);
  return null;
}
