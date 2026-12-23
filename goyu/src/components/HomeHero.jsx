// The Home page's hero: a calm, solid color block with a friendly headline on the left and a clothing rail on the
// right: drawn pieces on hangers swaying gently from a wooden rod, shoes and a bag on the shelf below, a few stars.
// On a usual Home the rail holds drawings of the person's own clothes; with an empty closet it holds drawn sample
// pieces as decoration (never added to the closet). Everything holds still when the device asks for less motion.
import GarmentArt from './GarmentArt.jsx';
import { DEMO_CLOSET } from '../data/closet.js';
import { STAR } from './DayIntro.jsx';

const HANG = ['top', 'outer', 'dress'];
const drawn = (g, i) => ({ ...g, id: `rail-${i}-${g.id}`, image: null, aiImage: null }); // always the drawing, never a photo

/** Up to five hanging pieces (tops, jackets, dresses) and up to two for the shelf (shoes, a bag). */
export function railPieces(closet = []) {
  const avail = closet.filter((g) => !g.status || g.status === 'available');
  const hang = [];
  for (const cat of ['outer', 'dress', 'top', 'top', 'outer', 'top']) {
    const g = avail.find((x) => x.category === cat && x.art !== 'vest' && !hang.includes(x));
    if (g && hang.length < 5) hang.push(g);
  }
  const shelf = [avail.find((g) => g.category === 'shoes'), avail.find((g) => g.category === 'accessory' && ['tote', 'crossbody'].includes(g.art))].filter(Boolean);
  return { hang, shelf };
}
const SAMPLE = (() => {
  const by = (art) => DEMO_CLOSET.find((g) => g.art === art);
  return { hang: ['trench', 'shirt', 'dress', 'knit', 'blazer'].map(by).filter(Boolean), shelf: ['loafer', 'tote'].map(by).filter(Boolean) };
})();

// [left %, garment height px, how far below the rod]
const SPOTS = [[9, 230, 0], [27, 200, 6], [46, 250, 0], [65, 190, 8], [83, 215, 2]];

export function Rail({ closet }) {
  const own = railPieces(closet);
  const { hang, shelf } = own.hang.length ? own : SAMPLE;
  return (
    <div className="rail" aria-hidden="true">
      <div className="rail-rod"><span className="rail-end l" /><span className="rail-end r" /></div>
      {SPOTS.map(([x, h, dy], i) => {
        const g = hang[i];
        return (
          <div key={i} className="rail-hang" style={{ left: `${x}%`, '--t': `${6.5 + (i % 3) * 1.3}s`, '--d': `${-i * 1.1}s`, top: 34 + dy }}>
            <svg className="rail-hanger" viewBox="0 0 120 70"><path d="M60 22 C60 16 66 14 66 9 C66 4 62 1 58 1 C54 1 51 4 51 7 M60 22 L8 56 C4 59 6 63 10 63 L110 63 C114 63 116 59 112 56 Z" /></svg>
            {g && <div className="rail-piece" style={{ height: h, width: h * 0.8 }}><GarmentArt item={drawn(g, i)} /></div>}
          </div>
        );
      })}
      <div className="rail-shelf" />
      <div className="rail-on-shelf">
        {shelf.map((g, i) => <span key={i} className={'shelf-item ' + (g.category === 'shoes' ? 'shoes' : 'bag')}><GarmentArt item={drawn(g, 9 + i)} /></span>)}
      </div>
      {[[4, 18, 14], [95, 10, 10], [60, 4, 9], [99, 62, 12], [36, 2, 7]].map(([x, y, s], i) => (
        <svg key={'s' + i} className="rail-star" viewBox="0 0 24 24" width={s} height={s} style={{ left: `${x}%`, top: `${y}%`, '--t': `${3 + i * 0.7}s` }}><path d={STAR} /></svg>
      ))}
    </div>
  );
}

/** The hero block: kicker, headline (one warm word), a line of text, then whatever actions the page passes in. */
export default function HomeHero({ kicker, title, lede, children, closet }) {
  return (
    <section className="home-hero">
      <div className="home-hero-inner">
        <div className="home-hero-copy">
          <span className="hero-kicker"><span aria-hidden="true">✦</span> {kicker}</span>
          <h1 className="hero-title">{title}</h1>
          {lede && <p className="hero-lede">{lede}</p>}
          {children}
        </div>
        <Rail closet={closet} />
      </div>
    </section>
  );
}
