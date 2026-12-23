// The Home page's relaxing backdrop: a few drawn clothes floating slowly in the margins and small stars twinkling.
// Decoration only. These are drawings of demo pieces, never added to anyone's closet. They stay out of the middle
// (where the words are), change with the day, and stay still when the device asks for less motion.
import { useMemo } from 'react';
import GarmentArt from './GarmentArt.jsx';
import { DEMO_CLOSET } from '../data/closet.js';
import { STAR, STAR_COLORS } from './DayIntro.jsx';

// [left %, top %, size px, tilt°] spots around the edges, clear of the centre column
// [left %, top %, size px, tilt°, where it sits on phones (or 0 = hidden there), on the full page?]
const SPOTS = [
  [5, 24, 200, -12, 0, 1], [13, 52, 170, 8, 0, 0], [5, 80, 190, -6, [13, 80], 1], [21, 90, 150, 14, [50, 84], 0], [22, 26, 130, 6, 0, 0],
  [90, 22, 180, 10, 0, 1], [95, 50, 160, -9, 0, 1], [87, 76, 200, 6, [87, 79], 1], [80, 93, 150, -14, 0, 0], [78, 32, 130, -5, 0, 0],
  [31, 92, 140, 10, 0, 0], [69, 90, 140, -8, 0, 0],
];
const STAR_SPOTS = [[24, 16], [30, 74], [9, 36], [18, 66], [74, 15], [80, 52], [64, 80], [97, 64], [50, 11], [42, 96], [58, 95], [27, 44], [91, 33], [8, 94], [36, 22], [66, 24], [12, 14], [85, 88], [47, 84], [97, 14]];
const ARTS = ['knit', 'shirt', 'stripe', 'trench', 'dress', 'jeans', 'loafer', 'tote', 'skirt', 'blazer', 'boot', 'turtleneck', 'tee', 'trousers', 'crossbody', 'coat'];

function pick(seed) {
  // one of each kind where possible, rotated by the date
  const byArt = ARTS.map((a) => DEMO_CLOSET.find((g) => g.art === a)).filter(Boolean);
  const start = seed % byArt.length;
  return Array.from({ length: SPOTS.length }, (_, i) => byArt[(start + i * 3) % byArt.length]);
}

export default function HomeDrift({ full = false }) {
  const d = new Date();
  const seed = d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate();
  const clothes = useMemo(() => pick(seed), [seed]);
  return (
    <div className={'home-drift' + (full ? ' full' : '')} aria-hidden="true">
      {SPOTS.map(([x, y, size, rot, ph, fu], i) => {
        const g = clothes[i];
        if (!g) return null;
        const item = { ...g, id: `drift-${g.id}`, image: null, aiImage: null }; // always the drawing, never a photo
        return (
          <span key={i} className="drift-cloth" data-phone={ph ? 1 : 0} data-full={fu} style={{ left: `${x}%`, top: `${y}%`, '--px': `${ph ? ph[0] : x}%`, '--py': `${ph ? ph[1] : y}%`, width: size * 0.8, height: size, '--r': `${rot}deg`, '--t': `${11 + (i % 4) * 2.5}s`, '--d': `${-i * 1.7}s` }}>
            <GarmentArt item={item} />
          </span>
        );
      })}
      {STAR_SPOTS.map(([x, y], i) => {
        const size = [10, 14, 20, 12, 26, 9, 17][i % 7];
        return (
          <svg key={'s' + i} data-mid={x > 4 && x < 96 && y > 18 && y < 62 ? 1 : 0} className="drift-star" viewBox="0 0 24 24" width={size} height={size} style={{ left: `${x}%`, top: `${y}%`, '--t': `${3 + (i % 5) * 0.9}s`, '--d': `${-i * 0.6}s` }}>
            <path d={STAR} fill={STAR_COLORS[i % STAR_COLORS.length]} />
          </svg>
        );
      })}
    </div>
  );
}
