// Goyu's rulebook: how it judges an outfit, written down. Free, on the device, no AI service.
//
// Two kinds of entries:
//  • rules with a `check`: added here, each with its effect on one of the five categories of the rating
//    (proportions, fabric, color, occasion, finish);
//  • rules marked `builtIn`: already part of the critic's five categories (critic.js), listed here so the whole
//    rulebook can be read in one place (Settings → How Goyu styles).
// Every check only uses what is known about a piece; a field marked "not checked" is never treated as fact.

import { isNeutral, hexToHsl, hueDistance } from './color.js';

const known = (i, f) => i && i[f] != null && i[f] !== '' && !(i.unverified || []).includes(f);
const col = (i) => i?.colors?.[0]?.name || '';
const hex = (i) => i?.colors?.[0]?.hex || '#888888';
const mat = (i) => (known(i, 'material') ? String(i.material).toLowerCase() : '');
const nm = (i) => `${i?.art || ''} ${i?.name || ''}`.toLowerCase();
const isDress = (i) => i?.category === 'dress';
const short = (i) => (i?.name || i?.art || 'piece').toLowerCase();
const worn = (o) => ['top', 'mid', 'bottom', 'outer', 'shoes'].map((k) => o[k]).filter(Boolean);
const all = (o) => ['top', 'mid', 'bottom', 'outer', 'shoes', 'bag', 'accessory'].map((k) => o[k]).filter(Boolean);
const PALE = new Set(['white', 'off-white', 'cream', 'light gray', 'beige', 'light blue', 'pink', 'lavender']);
const LEATHER_BROWN = new Set(['brown', 'camel', 'rust', 'khaki']);
const eff = (pillar, delta, text) => ({ pillar, delta, text });

// Classic color pairs stylists reach for.
const CLASSIC_PAIRS = [
  ['navy', 'camel'], ['navy', 'white'], ['black', 'white'], ['olive', 'cream'], ['olive', 'white'], ['burgundy', 'gray'],
  ['burgundy', 'navy'], ['red', 'navy'], ['pink', 'gray'], ['pink', 'navy'], ['rust', 'cream'], ['rust', 'denim blue'],
  ['mustard', 'navy'], ['mustard', 'gray'], ['green', 'camel'], ['lavender', 'gray'], ['brown', 'light blue'], ['camel', 'white'],
];

export const CHAPTERS = [
  { id: 'color', title: 'Color', intro: 'Which colors work together, and how many is too many.' },
  { id: 'shape', title: 'Shape & proportion', intro: 'Balancing loose and fitted, long and short.' },
  { id: 'weather', title: 'Fabric & weather', intro: 'Warm enough, cool enough, and ready for rain.' },
  { id: 'occasion', title: 'Occasion', intro: 'Dressing right for where you are going.' },
  { id: 'finish', title: 'Finishing touches', intro: 'Shoes, bags, belts and the small things that pull a look together.' },
  { id: 'wear', title: 'Layering & how it’s worn', intro: 'Tucking, rolling, buttoning and wearing layers.' },
  { id: 'family', title: 'Family & kids', intro: 'Dressing several people at once, and what children need.' },
  { id: 'taste', title: 'Your taste', intro: 'What Goyu learns from the outfits you wear, like and skip.' },
];

export const RULES = [
  // ── Color
  { id: 'color-one-pop', chapter: 'color', builtIn: true, title: 'One pop of color', why: 'One bright piece against calm neutrals almost always works; two brights need to be related (neighbouring hues or opposites).' },
  { id: 'color-too-many', chapter: 'color', builtIn: true, title: 'Let one color lead', why: 'Three or more strong colors compete for attention.' },
  { id: 'color-pattern-mix', chapter: 'color', builtIn: true, title: 'Mixing patterns', why: 'Two patterns can work if they share a color and differ in kind; two of the same pattern fight.' },
  { id: 'color-depth', chapter: 'color', builtIn: true, title: 'Different depths', why: 'Two different colors at the same depth meeting at the waist look muddy; one lighter and one darker looks sharper.' },
  { id: 'color-black-navy', chapter: 'color', builtIn: true, title: 'Black next to navy', why: 'They read as a near-miss unless the contrast is clearly on purpose.' },
  {
    id: 'color-classic-pair', chapter: 'color', title: 'Classic color pairs', why: 'Some pairs are reliably good: navy and camel, olive and cream, burgundy and gray, pink and navy, rust and denim…',
    check(o) {
      const names = new Set(all(o).map(col));
      const p = CLASSIC_PAIRS.find(([a, b]) => names.has(a) && names.has(b));
      return p && eff('color', 4, `${p[0][0].toUpperCase() + p[0].slice(1)} with ${p[1]} is a classic pairing.`);
    },
  },
  {
    id: 'color-echo', chapter: 'color', title: 'Repeat a color', why: 'A color that appears twice (say the bag picks up the top) ties a look together.',
    check(o) {
      const accents = all(o).filter((i) => col(i) && !isNeutral(col(i)));
      for (let a = 0; a < accents.length; a++) for (let b = a + 1; b < accents.length; b++) {
        if (col(accents[a]) === col(accents[b])) return eff('color', 4, `The ${col(accents[a])} in the ${short(accents[a])} is picked up again by the ${short(accents[b])}, which ties the look together.`);
      }
      return null;
    },
  },
  {
    id: 'color-tonal', chapter: 'color', title: 'Tonal dressing', why: 'Several shades of one color (navy, denim and light blue, say) look calm and deliberate.',
    check(o) {
      const it = worn(o).filter((i) => col(i) && !['white', 'off-white', 'black'].includes(col(i)));
      if (it.length < 3) return null;
      const hsl = it.map((i) => hexToHsl(hex(i)));
      if (hsl.some(([, s]) => s < 0.12)) return null;
      const spread = Math.max(...hsl.map((a) => Math.max(...hsl.map((b) => hueDistance(a[0], b[0])))));
      const depth = Math.max(...hsl.map((x) => x[2])) - Math.min(...hsl.map((x) => x[2]));
      return spread <= 25 && depth >= 0.15 && eff('color', 5, 'Different shades of one color from top to toe: tonal dressing, calm and deliberate.');
    },
  },
  {
    id: 'color-too-many-colors', chapter: 'color', title: 'Five colors is a lot', why: 'Counting every color, neutrals included, more than four starts to look busy.',
    check(o) {
      const names = new Set(all(o).flatMap((i) => (i.colors || []).slice(0, 2).map((c) => c.name)));
      return names.size >= 5 && eff('color', -4, `${names.size} different colors in one look starts to feel busy. Repeating one of them would calm it down.`);
    },
  },
  {
    id: 'color-dark-heat', chapter: 'color', title: 'Light colors in the heat', why: 'Dark clothes soak up the sun; pale ones stay cooler and look fresher on a hot day.',
    check(o, ctx) {
      if (ctx.tempC < 29) return null;
      const big = worn(o).filter((i) => i.category !== 'shoes');
      if (big.length < 2) return null;
      const dark = big.filter((i) => hexToHsl(hex(i))[2] < 0.25).length / big.length;
      const pale = big.filter((i) => PALE.has(col(i))).length / big.length;
      if (dark >= 0.66) return eff('fabric', -4, `Mostly dark colors at ${ctx.tempC}°C will soak up the sun. A lighter top would feel cooler.`);
      if (pale >= 0.66) return eff('fabric', 3, `Light colors keep you cooler at ${ctx.tempC}°C.`);
      return null;
    },
  },

  // ── Shape & proportion
  { id: 'shape-balance', chapter: 'shape', builtIn: true, title: 'Loose with fitted', why: 'A loose piece looks best with a neater one; volume on volume swallows the frame.' },
  { id: 'shape-long-coat', chapter: 'shape', builtIn: true, title: 'Coat length', why: 'A long coat over wide trousers makes one long line; over shorts it cuts the leg at an awkward point.' },
  { id: 'shape-shoes-anchor', chapter: 'shape', builtIn: true, title: 'Shoes that anchor', why: 'Chunky shoes anchor a wide trouser leg; sleek shoes continue a slim one.' },
  {
    id: 'shape-belt-dress', chapter: 'shape', title: 'A belt on a dress', why: 'A belt over a dress marks the waist and gives the dress shape.',
    check(o) { return isDress(o.top) && o.accessory?.art === 'belt' && eff('proportions', 4, `The ${short(o.accessory)} marks the waist of the ${short(o.top)}.`); },
  },
  {
    id: 'shape-belt-hidden', chapter: 'shape', title: 'Show the belt', why: 'A belt under an untucked top can’t be seen; tuck the top in (or half-tuck it) to show it.',
    check(o, ctx, st) { return o.accessory?.art === 'belt' && o.top && !isDress(o.top) && o.bottom && (!st?.tuck || st.tuck === 'out') && eff('finish', -3, `The ${short(o.accessory)} is hidden under the untucked ${short(o.top)}. Tuck it in, or half-tuck it, to show the belt.`); },
  },
  {
    id: 'shape-boots-short', chapter: 'shape', title: 'Tall boots with short hems', why: 'Boots with shorts or a short skirt leave little leg showing and look heavy in warm weather.',
    check(o, ctx) { return o.shoes?.art === 'boot' && o.bottom?.art === 'shorts' && ctx.tempC >= 22 && eff('proportions', -4, `Boots with ${short(o.bottom)} look heavy on a warm day. Sneakers or sandals would be lighter.`); },
  },
  {
    id: 'shape-skirt-knit', chapter: 'shape', title: 'Chunky knit with a skirt', why: 'A bulky knit over a skirt hides the waist; a front tuck brings the shape back.',
    check(o, ctx, st) {
      const knit = o.top?.art === 'knit' && (o.top.weight === 'heavy' || o.top.fit === 'oversized' || o.top.fit === 'relaxed');
      return knit && o.bottom?.art === 'skirt' && (!st?.tuck || st.tuck === 'out') && eff('proportions', -3, `The roomy ${short(o.top)} hides the waist over the ${short(o.bottom)}. A front tuck brings the shape back.`);
    },
  },

  // ── Fabric & weather
  { id: 'weather-warmth', chapter: 'weather', builtIn: true, title: 'Warm enough, not too warm', why: 'Each piece has a warmth score; together they are compared with what the temperature needs.' },
  { id: 'weather-rain', chapter: 'weather', builtIn: true, title: 'Ready for rain', why: 'In the rain: closed, water-resistant shoes and a water-repellent layer. No sandals.' },
  { id: 'weather-season', chapter: 'weather', builtIn: true, title: 'In season', why: 'A piece meant for another season looks out of place; airy linen next to a heavy piece reads confused.' },
  {
    id: 'weather-suede-rain', chapter: 'weather', title: 'Suede hates water', why: 'Suede and nubuck stain in the rain.',
    check(o, ctx) { const s = all(o).find((i) => /suede|nubuck/.test(mat(i))); return ctx.rain >= 0.6 && s && eff('fabric', -6, `The suede ${short(s)} will stain in the rain.`); },
  },
  {
    id: 'weather-pale-rain', chapter: 'weather', title: 'Pale hems in the rain', why: 'White or pale trousers and shoes show every splash on a wet day.',
    check(o, ctx) {
      if (ctx.rain < 0.6) return null;
      const p = [isDress(o.top) ? null : o.bottom, o.shoes].filter(Boolean).find((i) => PALE.has(col(i)));
      return p && eff('fabric', -3, `The ${col(p)} ${short(p)} will show every splash on a wet day.`);
    },
  },
  {
    id: 'weather-linen-cold', chapter: 'weather', title: 'Linen is for warm days', why: 'Linen lets the air through: lovely in the heat, chilly below about 16°C.',
    check(o, ctx) { const l = worn(o).find((i) => /linen/.test(mat(i)) && i.category !== 'shoes'); return ctx.tempC < 16 && l && eff('fabric', -4, `The linen ${short(l)} lets the cold through at ${ctx.tempC}°C.`); },
  },
  {
    id: 'weather-bare-cold', chapter: 'weather', title: 'Bare arms and legs in the cold', why: 'Sleeveless tops and shorts need warm weather (or a layer).',
    check(o, ctx) {
      if (ctx.tempC >= 17) return null;
      if (o.bottom?.art === 'shorts') return eff('fabric', -8, `Shorts at ${ctx.tempC}°C will be cold. Trousers or jeans would be warmer.`);
      if (o.top?.sleeve === 'sleeveless' && !o.outer && !(o.mid && o.mid.art !== 'vest')) return eff('fabric', -6, `Bare arms at ${ctx.tempC}°C: add a cardigan or jacket.`);
      return null;
    },
  },
  {
    id: 'weather-scarf-cold', chapter: 'weather', title: 'A scarf when it’s cold', why: 'A scarf keeps a lot of warmth in for its size.',
    check(o, ctx) { return o.accessory?.art === 'scarf' && ctx.tempC <= 12 && eff('fabric', 4, `The ${short(o.accessory)} keeps the cold out at ${ctx.tempC}°C.`); },
  },
  {
    id: 'weather-hat-sun', chapter: 'weather', title: 'A hat for strong sun', why: 'On a hot, dry day a hat gives shade.',
    check(o, ctx) { return o.accessory?.art === 'hat' && ctx.tempC >= 28 && ctx.rain < 0.6 && eff('fabric', 3, `The ${short(o.accessory)} gives shade in the ${ctx.tempC}°C sun.`); },
  },

  // ── Occasion
  { id: 'occasion-formality', chapter: 'occasion', builtIn: true, title: 'As dressy as the occasion', why: 'Every piece has a formality level; the outfit is compared with what the occasion needs.' },
  { id: 'occasion-character', chapter: 'occasion', builtIn: true, title: 'The mood of the occasion', why: 'Work wants polish, a party wants one standout piece, church wants calm and covered, a holiday wants easy fabrics.' },
  {
    id: 'occasion-wedding-white', chapter: 'occasion', title: 'Don’t wear white to a wedding', why: 'White (and ivory or cream) dresses are traditionally the bride’s color.',
    check(o, ctx) { return ctx.occasion === 'wedding' && isDress(o.top) && ['white', 'off-white', 'cream'].includes(col(o.top)) && eff('occasion', -14, `A ${col(o.top)} dress at a wedding can look like it competes with the bride. Choose another color.`); },
  },
  {
    id: 'occasion-sports-gear', chapter: 'occasion', title: 'Clothes you can move in', why: 'For sports: stretchy, breathable pieces and sneakers; no jeans, no stiff fabrics.',
    check(o, ctx) {
      if (ctx.occasion !== 'sports') return null;
      const stiff = worn(o).find((i) => /jeans/.test(nm(i)) || /denim|leather|wool suiting|tweed/.test(mat(i)) || i.art === 'blazer');
      return stiff && eff('occasion', -10, `The ${short(stiff)} ${/s$/.test(short(stiff)) ? 'are' : 'is'} hard to move in for sports.`);
    },
  },
  {
    id: 'occasion-work-shoulders', chapter: 'occasion', title: 'Covered shoulders at work', why: 'Many workplaces expect sleeves or a layer over a sleeveless top.',
    check(o, ctx) { return ctx.occasion === 'work' && o.top?.sleeve === 'sleeveless' && !o.outer && !(o.mid && o.mid.art !== 'vest') && eff('occasion', -4, `A sleeveless ${short(o.top)} at work: a cardigan or blazer over it is safer.`); },
  },
  {
    id: 'occasion-school-practical', chapter: 'occasion', title: 'School is for moving around', why: 'At school, comfortable shoes and easy-care fabrics beat delicate ones.',
    check(o, ctx) { const d = worn(o).find((i) => /silk|satin|velvet|sequin|chiffon/.test(mat(i))); return ctx.occasion === 'school' && d && eff('occasion', -4, `The ${mat(d)} ${short(d)} is delicate for a school day.`); },
  },

  // ── Finishing touches
  { id: 'finish-style', chapter: 'finish', builtIn: true, title: 'One style story', why: 'Pieces from the same style family look intentional; very different ones send mixed messages.' },
  { id: 'finish-shoes', chapter: 'finish', builtIn: true, title: 'Shoes that suit the rest', why: 'Shoes should be about as dressy as the outfit; clean sneakers can relax a smart look on purpose.' },
  { id: 'finish-accessories', chapter: 'finish', builtIn: true, title: 'Accessories add, not clutter', why: 'One bold accessory adds interest; two compete.' },
  {
    id: 'finish-bag-shoes', chapter: 'finish', title: 'Bag and shoes agree', why: 'Shoes and bag in the same color family look put together.',
    check(o) {
      if (!o.bag || !o.shoes) return null;
      const a = col(o.bag), b = col(o.shoes);
      if (a === b || (LEATHER_BROWN.has(a) && LEATHER_BROWN.has(b))) return eff('finish', 3, `The ${short(o.bag)} and ${short(o.shoes)} are in the same color family.`);
      return null;
    },
  },
  {
    id: 'finish-brown-black', chapter: 'finish', title: 'Brown and black leather', why: 'Black shoes with a brown bag (or the other way round) can look like an accident, especially for formal outfits.',
    check(o, ctx) {
      if (!o.bag || !o.shoes || ctx.formality < 3) return null;
      const a = col(o.bag), b = col(o.shoes);
      return ((a === 'black' && LEATHER_BROWN.has(b)) || (b === 'black' && LEATHER_BROWN.has(a))) && eff('finish', -3, `A ${a} ${short(o.bag)} with ${b} ${short(o.shoes)} can look accidental at a dressy occasion. Match the leathers.`);
    },
  },
  {
    id: 'finish-sandals-socks', chapter: 'finish', title: 'Seasons that agree', why: 'Summer shoes with a winter coat (or winter boots with a summer dress) mix two seasons.',
    check(o, ctx) {
      const summery = isDress(o.top) && (o.top.warmth || 2) <= 1 && o.top.sleeve === 'sleeveless';
      return o.shoes?.art === 'boot' && summery && ctx.tempC >= 24 && eff('finish', -4, `Heavy boots with the light ${short(o.top)} mix two seasons.`);
    },
  },
  {
    id: 'finish-statement-one', chapter: 'finish', title: 'One statement at a time', why: 'A patterned piece plus a bold accessory plus a bright color is a lot at once.',
    check(o) {
      const pattern = all(o).filter((i) => i.pattern && !['solid', 'plain'].includes(i.pattern)).length;
      const loud = [o.bag, o.accessory].filter((i) => i && !isNeutral(col(i))).length;
      const bright = worn(o).filter((i) => !isNeutral(col(i))).length;
      return pattern >= 1 && loud >= 1 && bright >= 2 && eff('finish', -4, 'A pattern, a bold accessory and bright colors all at once: let one of them be the statement.');
    },
  },

  // ── Layering & how it's worn (the effects themselves are in critic.js: layeringEffects, stylingEffects)
  { id: 'wear-collar-vest', chapter: 'wear', builtIn: true, title: 'A collar over a vest', why: 'A shirt collar over a sweater vest or waistcoat is a classic, put-together layer.' },
  { id: 'wear-no-sweater-on-sweater', chapter: 'wear', builtIn: true, title: 'No sweater over a sweater', why: 'A vest or sweater goes over a shirt, tee or turtleneck; two knits on top of each other bunch up.' },
  { id: 'wear-bulk-blazer', chapter: 'wear', builtIn: true, title: 'Thin layers under a fitted jacket', why: 'A chunky knit under a fitted blazer bunches at the arms; a vest or thin knit fits better.' },
  { id: 'wear-tuck', chapter: 'wear', builtIn: true, title: 'Tucked for dressy, untucked for easy', why: 'A tucked shirt looks neat for church or work; untucked looks casual. A front tuck gives a loose top shape.' },
  { id: 'wear-sleeves', chapter: 'wear', builtIn: true, title: 'Rolled sleeves', why: 'Rolled sleeves help in the heat and look relaxed; not at a wedding, not in the cold.' },
  { id: 'wear-jacket', chapter: 'wear', builtIn: true, title: 'Jacket open or closed', why: 'Closed in rain and cold, open in mild weather, tied at the waist only when it’s warm and casual.' },

  // ── Family & kids
  {
    id: 'kids-easy', chapter: 'family', title: 'Easy clothes for kids', why: 'Children play and move: delicate fabrics and stiff pieces get in the way.',
    check(o, ctx) { if (!ctx.child) return null; const d = worn(o).find((i) => /silk|satin|velvet|sequin|leather|wool suiting/.test(mat(i)) || i.art === 'blazer'); return d && ctx.occasion !== 'wedding' && ctx.occasion !== 'special' && eff('occasion', -4, `The ${short(d)} is stiff or delicate for a child on the move.`); },
  },
  {
    id: 'kids-shoes', chapter: 'family', title: 'Shoes kids can run in', why: 'Sneakers or sturdy sandals beat dress shoes for children, except at dressy events.',
    check(o, ctx) { return ctx.child && o.shoes && ['loafer'].includes(o.shoes.art) && ['everyday', 'school', 'vacation'].includes(ctx.occasion) && eff('finish', -3, `The ${short(o.shoes)} are hard to run around in; sneakers would suit a child better today.`); },
  },
  { id: 'family-together', chapter: 'family', builtIn: true, title: 'Coordinated, not matching', why: 'A family looks good when colors relate (a shared color or palette) and everyone is equally dressy; identical outfits are optional.' },

  // ── Your taste (learned on the device: taste.js)
  { id: 'taste-learn', chapter: 'taste', builtIn: true, title: 'What you wear and like', why: 'Goyu’s little brain notices which colors, fits and styles you wear, save and pick, and which you skip, and leans suggestions that way. It only nudges: it never overrules the weather or the occasion.' },
];

/** All rule effects that apply to this outfit. `styling` = how it's worn ({ tuck, sleeves, … }). */
export function rulebookEffects(o, ctx, styling = null) {
  const out = [];
  for (const r of RULES) {
    if (!r.check) continue;
    let e = null;
    try { e = r.check(o, ctx, styling); } catch { e = null; }
    if (e) out.push({ ...e, rule: r.id });
  }
  return out;
}
