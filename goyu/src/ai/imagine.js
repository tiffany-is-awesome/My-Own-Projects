// Realistic AI photos, made with the user's own Puter account (Puter's image models; the user covers the cost,
// usually from Puter's free monthly allowance). Every image made here is labelled as AI wherever it is shown, and it
// NEVER replaces a photo the user took: it is stored separately (garment.aiImage, outfit.aiLook).
import { cleanStyling, fastening, armPiece, rollWord } from '../data/styling.js';
import { loadPuter, puterError } from './claude.js';

/** AI photos need an image model. Goyu's AI is now Claude, which reads photos but doesn't make them, so making
 *  new AI photos is switched off. AI photos made earlier stay where they are, labelled as AI. */
export const AI_PHOTOS = false;
import { CATEGORY_LABEL, canLayer } from '../data/closet.js';

// Tried in order; only a missing/unsupported model moves on to the next one.
const MODELS = ['google/gemini-2.5-flash-image', 'black-forest-labs/flux-1.1-pro', 'black-forest-labs/flux-schnell'];

const colorWords = (item) => (item.colors || []).map((c) => c.name).filter(Boolean).join(' and ') || '';
const kindOf = (item) => item.art || item.subtype || CATEGORY_LABEL?.[item.category] || item.category || 'garment';

/** Words that describe one piece, from its saved details only. */
export function describePiece(item) {
  const bits = [colorWords(item), item.pattern && item.pattern !== 'solid' ? `${item.pattern} pattern` : '', item.material, kindOf(item)];
  return `${bits.filter(Boolean).join(' ')} ("${item.name}")`;
}

/** Product photo of a single piece, matching the look of the demo closet photos. */
export function piecePrompt(item) {
  const hex = (item.colors || []).map((c) => `${c.name}${c.hex ? ` (${c.hex})` : ''}`).join(' and ');
  return `${item.name}: ${hex || 'neutral'}${item.material ? `, ${item.material.toLowerCase()}` : ''}${item.fit ? `, ${item.fit} fit` : ''}`
    + `${item.pattern && item.pattern !== 'solid' ? `, ${item.pattern} pattern` : ''}, ${kindOf(item)}. `
    + 'Neatly laid flat, front view (or invisible ghost-mannequin style). Professional e-commerce product photograph, centered, '
    + 'seamless light gray (#F4F4F4) studio background, soft diffused lighting from the upper left, subtle natural contact shadow, '
    + 'true-to-life fabric texture and color, no person, no props, no text, no logos, portrait 4:5.';
}

/** A styled photo of a whole outfit. Neck-down, so it never pretends to be the user. */
export function outfitPrompt(pieces, { withReference } = {}) {
  const list = pieces.map(describePiece).join('; ');
  return 'Photorealistic full-length fashion photograph of an outfit worn by a model, framed from the neck down (no face), '
    + `standing naturally, plain warm light-gray studio background, soft daylight. The outfit is exactly: ${list}. `
    + (withReference ? 'The reference image shows these exact pieces: keep their colors, patterns and details as shown. ' : '')
    + 'Do not add other garments, bags or jewelry. No text, no logos.';
}

const loadImg = (src) => new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = src; });

/** Shrink to a sensible size and save as WebP (a few dozen KB), so it syncs quickly. */
async function compress(src, max = 900) {
  let img;
  try { const b = await (await fetch(src)).blob(); img = await loadImg(URL.createObjectURL(b)); }
  catch { img = await loadImg(src); }
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/webp', 0.86);
}

/** One reference image with the pieces' own photos side by side (so the AI sees the real clothes). */
export async function referenceSheet(photos) {
  const list = photos.filter(Boolean).slice(0, 6);
  if (!list.length) return null;
  const cols = Math.min(3, list.length), rows = Math.ceil(list.length / cols), cw = 320, ch = 400;
  const c = document.createElement('canvas'); c.width = cols * cw; c.height = rows * ch;
  const x = c.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < list.length; i++) {
    try {
      const im = await loadImg(list[i]);
      const k = Math.min((cw - 20) / im.naturalWidth, (ch - 20) / im.naturalHeight);
      const w = im.naturalWidth * k, h = im.naturalHeight * k;
      x.drawImage(im, (i % cols) * cw + (cw - w) / 2, Math.floor(i / cols) * ch + (ch - h) / 2, w, h);
    } catch { /* skip a photo that won't load */ }
  }
  return c.toDataURL('image/jpeg', 0.85);
}

/**
 * Make an image. Returns { image (WebP data URL), model, usedReference }.
 * Errors carry .code: not_signed_in | rate_limited | upstream_error (see claude.js).
 */
export async function makeImage(prompt, { reference } = {}) {
  const puter = await loadPuter();
  if (!puter) throw Object.assign(new Error('Could not load Puter'), { code: 'upstream_error', serverMessage: 'The AI service (Puter) could not be reached.' });
  let signedIn = false;
  try { signedIn = await puter.auth.isSignedIn(); } catch { /* treat as signed out */ }
  if (!signedIn) throw Object.assign(new Error('Not signed in to Puter'), { code: 'not_signed_in' });
  let lastErr = null;
  for (const model of MODELS) {
    for (const ref of reference ? [reference, null] : [null]) { // if a model won't take the reference, try without it
      try {
        const el = await puter.ai.txt2img(prompt, { model, ...(ref ? { input_image: ref } : {}) });
        const src = el?.src || (typeof el === 'string' ? el : null);
        if (!src) throw Object.assign(new Error('No image came back'), { code: 'upstream_error' });
        return { image: await compress(src), model, usedReference: !!ref };
      } catch (e) {
        lastErr = puterError(e);
        if (lastErr.code === 'not_signed_in' || lastErr.code === 'rate_limited') throw lastErr;
        if (lastErr.code === 'bad_model') break; // next model
      }
    }
  }
  throw lastErr;
}

/** Words for one person's styling choices (rolled sleeves, tuck, jacket). */
export function describeStyling(asked = {}, pieces = []) {
  const has = (cat) => pieces.some((p) => p.category === cat);
  const slot = (c) => pieces.find((p) => p.category === c);
  // a vest or a sweater worn over a shirt is also a "top": tell the base top from the layer over it
  const tops = pieces.filter((p) => p.category === 'top' || p.category === 'dress');
  const base = tops.find((t) => tops.some((m) => m !== t && canLayer(t, m))) || tops.find((t) => t.art !== 'vest') || tops[0];
  const mid = tops.find((m) => m !== base && canLayer(base, m)) || null;
  const o = { top: base, mid, bottom: slot('bottom'), outer: slot('outer'), shoes: slot('shoes') };
  const st = cleanStyling(o, asked);   // only what fits these pieces
  const outer = o.outer;
  const bits = [];
  if (mid) bits.push(`the ${mid.name.toLowerCase()} layered over the ${base.name.toLowerCase()}${base.art === 'shirt' ? ' (shirt collar showing)' : ''}`);
  const f = fastening(outer);
  if (st.jacket === 'waist' && outer) bits.push(`the ${outer.name.toLowerCase()} tied around the waist by its sleeves (not worn)`);
  else if (st.jacket === 'closed' && outer) bits.push(`the ${outer.name.toLowerCase()} ${f === 'zip' ? 'zipped up' : f === 'belt' ? 'closed with its belt tied' : 'buttoned up'}`);
  else if (outer) bits.push(`the ${outer.name.toLowerCase()} worn open${f === 'zip' ? ' (unzipped)' : ''}`);
  const arm = armPiece(o, st);
  const how = rollWord(arm) === 'pushed up' ? 'pushed up to the forearm' : 'rolled up to the elbow';
  const sleeveOf = arm === outer ? 'jacket' : arm === mid ? 'sweater' : 'top';
  if (st.sleeves === 'rolled') bits.push(`both ${sleeveOf} sleeves ${how}`);
  if (st.sleeves === 'left') bits.push(`only the left ${sleeveOf} sleeve (on the person's own left) ${how}, the right one down`);
  if (st.sleeves === 'right') bits.push(`only the right ${sleeveOf} sleeve (on the person's own right) ${how}, the left one down`);
  if (base?.category === 'top' && has('bottom')) {
    if (st.tuck === 'in') bits.push('top fully tucked in');
    else if (st.tuck === 'half') bits.push('top loosely tucked in at the front only (a front tuck)');
  }
  const bottom = pieces.find((p) => p.category === 'bottom');
  if (bottom) {
    const b = bottom.name.toLowerCase();
    if (st.legs === 'cuffed') bits.push(`the ${b} cuffed with a neat turn-up at the ankle`);
    if (st.legs === 'rolled') bits.push(`the ${b} rolled up to mid-calf`);
    if (st.legs === 'boots' && pieces.some((p) => p.art === 'boot')) bits.push(`the ${b} tucked into the boots`);
  }
  return bits.join('; ');
}

/**
 * A photo of the whole family in their outfits, standing side by side. Framed from the shoulders down so no faces
 * are made up, like Goyu's other AI photos.
 * @param people [{ who: 'an adult about 38, about 175 cm tall', pieces: [...items], styling }]
 */
export function familyPrompt(people) {
  const list = people.map((p, i) => {
    const st = describeStyling(p.styling, p.pieces);
    return `${i + 1}) ${p.who}, wearing exactly: ${p.pieces.map(describePiece).join('; ')}${st ? `. Styled with ${st}` : ''}`;
  }).join('. ');
  return `Photorealistic full-length photograph of ${people.length} people standing side by side as a family group, framed from the shoulders down so no faces are shown, `
    + 'each person\'s height true to their description (children noticeably shorter), relaxed natural poses, plain warm light-gray studio background, soft daylight. '
    + `From left to right: ${list}. Keep every outfit exactly as listed; do not add other garments, bags or jewelry. No text, no logos.`;
}
