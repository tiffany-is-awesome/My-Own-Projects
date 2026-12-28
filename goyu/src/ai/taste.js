// Goyu's little brain: a tiny model that learns one person's taste, entirely on the device.
//
// It is not a chatbot and it writes no words. It is logistic regression, one of the oldest and
// most dependable kinds of machine learning: each outfit becomes a list of plain features
// ("navy top", "relaxed fit", "two colors", "has a jacket"), and the brain learns a weight for
// each one from what this person actually did:
//   + outfits she wore (more if she rated them well or tagged "Loved it")
//   + outfits she saved
//   − outfits she rated badly or tagged "Didn't feel like me"
//   − outfits she was shown and passed over when she picked another one
//   − (very lightly) pieces in her closet she never reaches for
// It then gives every new outfit a small nudge, at most ±4 points in the ranking, so it can choose
// between good outfits but never overrule the weather, the occasion or the rulebook.
// Nothing is sent anywhere, and "Reset" in Settings makes it forget.

const PIECES = ['top', 'mid', 'bottom', 'outer', 'shoes', 'bag', 'accessory'];
const MIN_EXAMPLES = 4;        // below this it stays quiet
const MAX_NUDGE = 4;

const lum = (hex) => {
  const h = (hex || '').replace('#', '');
  if (h.length !== 6) return 0.5;
  const n = parseInt(h, 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
};
const tone = (hex) => { const l = lum(hex); return l < 0.3 ? 'dark' : l > 0.72 ? 'light' : 'mid'; };

/** Plain features of an outfit (or a single piece), each worth 1. */
export function features(o) {
  const f = {};
  const add = (k, v = 1) => { f[k] = (f[k] || 0) + v; };
  const pieces = PIECES.map((k) => [k, o?.[k]]).filter(([, g]) => g);
  const colors = new Set();
  for (const [k, g] of pieces) {
    const c = g.colors?.[0];
    if (c?.name) { add(`color:${c.name}`); colors.add(c.name); }
    if (c?.hex) add(`tone:${tone(c.hex)}`, 0.5);
    if (g.style) add(`style:${g.style}`);
    if (g.fit) add(`fit:${g.fit}`);
    if (g.pattern && g.pattern !== 'solid') add(`pattern:${g.pattern}`);
    if (g.art) add(`kind:${g.art}`, 0.5);
    if (k === 'outer' || k === 'mid' || k === 'bag' || k === 'accessory') add(`has:${k}`);
  }
  if (pieces.length > 1) {
    add(`colors:${Math.min(colors.size, 4)}`);
    const forms = pieces.map(([, g]) => g.formality).filter((x) => x != null);
    if (forms.length) add(`dressy:${Math.round(forms.reduce((a, b) => a + b, 0) / forms.length)}`);
  }
  return f;
}

const sigmoid = (z) => 1 / (1 + Math.exp(-z));

/** The examples the brain learns from, for one person. `get` turns an id into a garment. */
export function examplesFrom({ history = [], outfits = [], skips = [], closet = [], since = null }, get) {
  const after = (t) => !since || (t || 0) >= since; // since: a time (ms) from Reset
  const toOutfit = (slots) => Object.fromEntries(PIECES.map((k) => [k, slots?.[k] ? get(slots[k]) : null]));
  // sample (demo) clothes and outfits are not her taste: never learn from them
  const sample = (slots) => Object.values(slots || {}).some((id) => id && get(id)?.demo);
  const ex = [];
  const used = new Set();
  for (const h of history) {
    if (!after(h.createdAt) || sample(h.slots)) continue;
    const tags = h.tags || [];
    const bad = (h.rating && h.rating <= 2) || tags.includes('not-me') || tags.includes('uncomfortable');
    const good = (h.rating && h.rating >= 4) || tags.includes('loved') || tags.includes('compliments');
    const o = toOutfit(h.slots);
    if (!bad) for (const id of Object.values(h.slots || {})) if (id) used.add(id);
    ex.push({ x: features(o), y: bad ? 0 : 1, w: bad ? 1.5 : good ? 1.5 : 0.7 });
  }
  for (const s of outfits) {
    if (!after(s.createdAt) || s.demo || sample(s.slots)) continue;
    for (const id of Object.values(s.slots || {})) if (id) used.add(id);
    ex.push({ x: features(toOutfit(s.slots)), y: 1, w: s.favorite ? 1.2 : 0.8 });
  }
  for (const s of skips) {
    if (!after(s.at) || sample(s.slots)) continue;
    ex.push({ x: features(toOutfit(s.slots)), y: 0, w: 0.4 });
  }
  const real = ex.length;
  // pieces she owns but never reaches for: a very light "probably less her"
  if (real) for (const g of closet) if (!used.has(g.id) && !g.demo) ex.push({ x: features({ top: g }), y: 0, w: 0.1 });
  return { examples: ex, real };
}

/** Learns the weights (a few hundred quick passes; well under a millisecond per example). */
export function train(examples, { epochs = 80, rate = 0.25, l2 = 0.02 } = {}) {
  const w = {};
  let b = 0;
  if (!examples.length) return { w, b };
  for (let e = 0; e < epochs; e++) {
    const lr = rate / (1 + e * 0.02);
    for (const { x, y, w: sw } of examples) {
      let z = b;
      for (const k in x) z += (w[k] || 0) * x[k];
      const g = (sigmoid(z) - y) * sw;
      b -= lr * g * 0.5;
      for (const k in x) w[k] = (w[k] || 0) - lr * (g * x[k] + l2 * (w[k] || 0));
    }
  }
  return { w, b };
}

/** Builds the brain for one person. Returns null if there is too little to learn from yet. */
export function buildBrain(data, get) {
  const { examples, real } = examplesFrom(data, get);
  if (real < MIN_EXAMPLES) return { ready: false, real, needed: MIN_EXAMPLES };
  const model = train(examples);
  const like = (o) => {
    let z = 0; // ignore the bias: only what's different about this outfit matters
    const x = features(o);
    for (const k in x) z += (model.w[k] || 0) * x[k];
    return z;
  };
  return {
    ready: true,
    real,
    model,
    like,
    /** ranking nudge: ±MAX_NUDGE points at most */
    nudge: (o) => Math.max(-MAX_NUDGE, Math.min(MAX_NUDGE, Math.round(like(o) * 2 * 10) / 10)),
  };
}

const LABEL = (k) => {
  const [kind, v] = k.split(':');
  return ({
    color: `${v}`, tone: `${v} colors`, style: `${v} style`, fit: `${v} fits`, pattern: `${v}`, kind: `${v}s`,
    has: v === 'outer' ? 'wearing a jacket or coat' : v === 'mid' ? 'layering' : v === 'bag' ? 'carrying a bag' : 'an accessory',
    colors: v === '1' ? 'one-color outfits' : `${v}-color outfits`,
    dressy: ['', 'very casual looks', 'casual looks', 'smart-casual looks', 'dressy looks', 'very dressy looks'][+v] || 'dressy looks',
  })[kind] || v;
};

/** What the brain has noticed, in plain words, for Settings. */
export function describeBrain(brain, n = 4) {
  if (!brain?.ready) return { likes: [], less: [] };
  const entries = Object.entries(brain.model.w).filter(([k]) => !k.startsWith('kind:'));
  const likes = entries.filter(([, v]) => v > 0.25).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => LABEL(k));
  const less = entries.filter(([, v]) => v < -0.25).sort((a, b) => a[1] - b[1]).slice(0, n).map(([k]) => LABEL(k));
  return { likes, less };
}
