// Fills in as much about a piece as can reasonably be assumed from its type and color, so adding clothes takes
// a tap or two. These are typical values, not measurements: when they come from a guess they stay marked
// "not checked" (item.unverified), and every one can be changed. Fields filled this way are listed in
// item.autoFields; changing the type refreshes them, and a field stops being automatic as soon as it's edited.
import { CATEGORIES } from './closet.js';

// Typical values per type. warmth / formality / water: 0–5 like the rest of the app.
export const TYPE_DEFAULTS = {
  tee: { material: 'Cotton jersey', weight: 'light', warmth: 1, formality: 1, water: 1, sleeve: 'short', style: 'casual', fit: 'regular' },
  shirt: { material: 'Cotton', weight: 'light', warmth: 2, formality: 3, water: 1, sleeve: 'long', style: 'classic', fit: 'regular' },
  turtleneck: { material: 'Fine knit', weight: 'mid', warmth: 3, formality: 3, water: 1, sleeve: 'long', style: 'minimalist', fit: 'fitted' },
  knit: { material: 'Knit', weight: 'mid', warmth: 3, formality: 2, water: 1, sleeve: 'long', style: 'casual', fit: 'relaxed' },
  stripe: { material: 'Cotton jersey', weight: 'light', warmth: 2, formality: 2, water: 1, sleeve: 'long', style: 'classic', fit: 'regular', pattern: 'stripe' },
  trousers: { material: 'Cotton twill', weight: 'mid', warmth: 2, formality: 3, water: 1, style: 'classic', fit: 'regular' },
  jeans: { material: 'Denim', weight: 'mid', warmth: 2, formality: 2, water: 1, style: 'casual', fit: 'regular' },
  shorts: { material: 'Cotton', weight: 'light', warmth: 1, formality: 1, water: 1, style: 'casual', fit: 'regular' },
  skirt: { material: 'Woven fabric', weight: 'light', warmth: 1, formality: 3, water: 1, style: 'feminine', fit: 'regular' },
  dress: { material: 'Woven fabric', weight: 'light', warmth: 1, formality: 3, water: 1, sleeve: 'short', style: 'feminine', fit: 'regular' },
  coat: { material: 'Wool blend', weight: 'heavy', warmth: 4, formality: 4, water: 2, sleeve: 'long', style: 'classic', fit: 'regular' },
  trench: { material: 'Cotton gabardine', weight: 'mid', warmth: 2, formality: 4, water: 4, sleeve: 'long', style: 'classic', fit: 'regular' },
  blazer: { material: 'Wool blend', weight: 'mid', warmth: 2, formality: 4, water: 1, sleeve: 'long', style: 'business', fit: 'fitted' },
  jacket: { material: 'Cotton', weight: 'mid', warmth: 3, formality: 2, water: 2, sleeve: 'long', style: 'casual', fit: 'regular' },
  puffer: { material: 'Nylon, padded', weight: 'heavy', warmth: 5, formality: 1, water: 3, sleeve: 'long', style: 'sporty', fit: 'relaxed' },
  vest: { material: 'Knit', weight: 'light', warmth: 2, formality: 3, water: 1, sleeve: 'sleeveless', style: 'preppy', fit: 'regular' },
  cardigan: { material: 'Knit', weight: 'mid', warmth: 3, formality: 2, water: 1, sleeve: 'long', style: 'casual', fit: 'relaxed' },
  sneaker: { material: 'Leather', weight: 'mid', warmth: 2, formality: 2, water: 1, style: 'casual', fit: 'regular' },
  loafer: { material: 'Leather', weight: 'mid', warmth: 2, formality: 4, water: 1, style: 'classic', fit: 'regular' },
  boot: { material: 'Leather', weight: 'heavy', warmth: 3, formality: 3, water: 4, style: 'classic', fit: 'regular' },
  sandal: { material: 'Leather', weight: 'light', warmth: 1, formality: 1, water: 1, style: 'casual', fit: 'regular' },
  tote: { material: 'Canvas', weight: 'mid', warmth: 0, formality: 2, water: 1, style: 'casual', fit: 'regular' },
  crossbody: { material: 'Leather', weight: 'light', warmth: 0, formality: 3, water: 1, style: 'classic', fit: 'regular' },
  scarf: { material: 'Knit', weight: 'mid', warmth: 2, formality: 2, water: 1, style: 'classic', fit: 'regular' },
  hat: { material: 'Cotton', weight: 'light', warmth: 1, formality: 2, water: 1, style: 'casual', fit: 'regular' },
  necklace: { material: 'Metal', weight: 'light', warmth: 0, formality: 3, water: 1, style: 'elegant', fit: 'regular' },
  belt: { material: 'Leather', weight: 'light', warmth: 0, formality: 3, water: 1, style: 'classic', fit: 'regular' },
};

const TYPE_LABEL = {
  tee: 'T-Shirt', shirt: 'Shirt', turtleneck: 'Turtleneck', knit: 'Sweater', stripe: 'Striped Top', trousers: 'Trousers',
  jeans: 'Jeans', shorts: 'Shorts', skirt: 'Skirt', dress: 'Dress', coat: 'Coat', trench: 'Trench Coat', blazer: 'Blazer',
  jacket: 'Jacket', puffer: 'Puffer Jacket', cardigan: 'Cardigan', vest: 'Vest', sneaker: 'Sneakers', loafer: 'Loafers', boot: 'Boots',
  sandal: 'Sandals', tote: 'Tote Bag', crossbody: 'Crossbody Bag', scarf: 'Scarf', hat: 'Hat', necklace: 'Necklace', belt: 'Belt',
};
export const typeLabel = (art) => TYPE_LABEL[art] || (art ? art.charAt(0).toUpperCase() + art.slice(1) : 'Piece');

/** "Navy Linen Shirt"-style name from the main color and type. */
export function nameFor(item) {
  const c = item.colors?.[0]?.name || '';
  const color = c.replace(/\b\w/g, (x) => x.toUpperCase());
  return [color, typeLabel(item.art)].filter(Boolean).join(' ');
}

/** Seasons that suit how warm a piece is (accessories with no warmth suit all year). */
export function seasonsFor(warmth = 2, category) {
  if (warmth === 0 || category === 'accessory') return ['spring', 'summer', 'autumn', 'winter'];
  if (warmth <= 1) return ['spring', 'summer'];
  if (warmth === 2) return ['spring', 'summer', 'autumn', 'winter'];
  if (warmth === 3) return ['spring', 'autumn', 'winter'];
  return ['autumn', 'winter'];
}

/** Occasions a piece usually suits, from how dressy it is and its style. */
export function occasionsFor(formality = 2, style = 'casual') {
  const f = formality, o = [];
  if (f <= 3) o.push('everyday', 'school');
  if (f >= 3 || style === 'business') o.push('work');
  if (f >= 3) o.push('church');
  if (f >= 2.5 && f <= 4.5) o.push('date');
  if (f >= 2 && f <= 4) o.push('party');
  if (f >= 4) o.push('wedding', 'special');
  if (f <= 2) o.push('vacation');
  if (style === 'sporty' || f <= 1) o.push('sports');
  return [...new Set(o)];
}

// The fields this module can fill. (Category, type and colors come from the photo or the person.)
export const AUTO_FIELDS = ['name', 'material', 'weight', 'warmth', 'formality', 'water', 'sleeve', 'style', 'fit', 'pattern', 'seasons', 'occasions'];
const HAS_SLEEVE = ['top', 'dress', 'outer'];

/** Everything this module would fill in for the piece's current type and color. */
export function suggestedFor(item) {
  const d = TYPE_DEFAULTS[item.art] || {};
  const warmth = d.warmth ?? 2, formality = d.formality ?? 2, style = d.style || 'casual';
  return {
    name: nameFor(item),
    material: d.material || '',
    weight: d.weight || 'mid',
    warmth, formality, style,
    water: d.water ?? 1,
    sleeve: HAS_SLEEVE.includes(item.category) ? d.sleeve || null : null,
    fit: d.fit || 'regular',
    pattern: d.pattern || 'solid',
    seasons: seasonsFor(warmth, item.category),
    occasions: occasionsFor(formality, style),
  };
}

const isEmpty = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);

/**
 * Fills the piece in.
 *  - fields listed in `item.autoFields` (filled automatically before and never edited) are refreshed;
 *  - empty fields are filled;
 *  - `force` lists fields to fill even if they already have a value (e.g. placeholders from a rough guess).
 * Anything the person (or the AI) set stays as it is.
 */
export function autofill(item, { force = [] } = {}) {
  const want = suggestedFor(item);
  const auto = new Set(item.autoFields || []);
  const next = { ...item };
  for (const k of AUTO_FIELDS) {
    if (auto.has(k) || force.includes(k) || isEmpty(item[k])) { next[k] = want[k]; auto.add(k); }
  }
  // the AI may leave sleeve unset on pieces without sleeves: keep that empty rather than "filled"
  if (!HAS_SLEEVE.includes(next.category)) { next.sleeve = null; auto.delete('sleeve'); }
  next.autoFields = [...auto];
  return next;
}

/** Marks fields as set by hand: they stop being refreshed automatically. */
export function setByHand(item, keys) {
  return { ...item, autoFields: (item.autoFields || []).filter((k) => !keys.includes(k)) };
}

export const categoryLabel = (id) => CATEGORIES.find((c) => c.id === id)?.label || id;
