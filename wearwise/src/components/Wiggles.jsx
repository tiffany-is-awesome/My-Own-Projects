// Little tap animations, all in one place: tab-bar icons hop, the + spins, the settings gear turns, the logo flips,
// buttons squish, chips and tabs pop, avatars jump, clothes cards hop, home tiles bounce.
// One listener for the whole app (nothing to add to each button). Skipped when the device asks for reduced motion.
// Uses the Web Animations API, so nothing is left behind on the page and a quick double tap just restarts the move.
import { useEffect } from 'react';

const ease = 'cubic-bezier(.3, 1.6, .5, 1)'; // springy overshoot

// [selector, which part moves (null = the element itself), keyframes, duration ms]
export const MOVES = [
  ['.tabbar a.create', 'svg', [{ transform: 'rotate(0) scale(1)' }, { transform: 'rotate(72deg) scale(1.25)', offset: 0.6 }, { transform: 'rotate(72deg) scale(1)' }], 500, 'spin'],
  ['.tabbar a', 'svg', [{ transform: 'translateY(0) scale(1, 1)' }, { transform: 'translateY(2px) scale(1.15, .85)', offset: 0.15 }, { transform: 'translateY(-10px) scale(.92, 1.1)', offset: 0.45 },
    { transform: 'translateY(0) scale(1.08, .92)', offset: 0.75 }, { transform: 'translateY(0) scale(1, 1)' }], 520, 'hop'],
  ['.icon-link', 'svg', [{ transform: 'rotate(0)' }, { transform: 'rotate(120deg)' }], 600, 'turn'],
  ['.logo', '.logo-mark', [{ transform: 'rotateY(0)' }, { transform: 'rotateY(360deg)' }], 650, 'flip'],
  ['.member', '.avatar-badge', [{ transform: 'translateY(0)' }, { transform: 'translateY(-9px) rotate(-6deg)', offset: 0.4 }, { transform: 'translateY(0) rotate(0)' }], 480, 'jump'],
  ['.card', '.card-stage > *:first-child', [{ transform: 'translateY(0) rotate(0)' }, { transform: 'translateY(-12px) rotate(-3deg)', offset: 0.4 }, { transform: 'translateY(0) rotate(0)' }], 480, 'hop'],
  ['.family-banner', '.family-faces > *', [{ transform: 'translateY(0)' }, { transform: 'translateY(-8px)', offset: 0.4 }, { transform: 'translateY(0)' }], 460, 'jump', 70],
  ['.home-tile', null, [{ transform: 'scale(1)' }, { transform: 'scale(.95)', offset: 0.3 }, { transform: 'scale(1.03)', offset: 0.65 }, { transform: 'scale(1)' }], 420, 'bounce'],
  ['.chip, .hub-tab, .nav a', null, [{ transform: 'scale(1)' }, { transform: 'scale(.9)', offset: 0.3 }, { transform: 'scale(1.08)', offset: 0.65 }, { transform: 'scale(1)' }], 380, 'pop'],
  ['.btn:not(.heart-btn)', null, [{ transform: 'scale(1)' }, { transform: 'scale(.93)', offset: 0.3 }, { transform: 'scale(1.03)', offset: 0.7 }, { transform: 'scale(1)' }], 360, 'squish'],
];

function play(el, part, frames, ms, name, stagger) {
  const parts = part ? [...el.querySelectorAll(part)] : [el];
  parts.forEach((p, i) => {
    p.getAnimations?.().forEach((a) => a.id === 'wiggle' && a.cancel());
    const a = p.animate(frames, { duration: ms, easing: frames.length > 2 ? 'ease-out' : ease, delay: i * stagger }); // multi-step moves set their own rhythm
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
