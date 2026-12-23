// How each piece can be worn depends on the piece itself: only long sleeves roll up (knits "push up"), zip-ups zip,
// trenches belt, coats button, and only light layers can be tied around the waist. One place decides this, so the
// choices offered, the mannequin drawing and the AI photo wording always agree.

const ZIP_WORDS = /\b(zip|zipped|zipper|bomber|track|windbreaker|anorak|hood(ie|ed)?|fleece|shell|rain|softshell|parka)\b/i;

/** 'zip' | 'button' | 'belt' : how this layer closes. */
export function fastening(outer) {
  if (!outer) return null;
  const words = `${outer.name || ''} ${outer.material || ''}`;
  if (outer.art === 'puffer' || ZIP_WORDS.test(words)) return 'zip';
  if (outer.art === 'trench') return 'belt';
  return 'button';
}

/** Can this piece's sleeves be rolled (or pushed) up? Only long sleeves; never puffers or heavy coats. */
export function canRoll(item) {
  if (!item) return false;
  if (item.category === 'outer') return !['puffer', 'coat'].includes(item.art) && (item.sleeve || 'long') === 'long';
  if (item.category === 'top') return (item.sleeve || (item.art === 'tee' ? 'short' : 'long')) === 'long';
  return false;
}

/** "pushed up" for knits, "rolled up" for everything else. */
export const rollWord = (item) => (['knit', 'turtleneck', 'cardigan'].includes(item?.art) ? 'pushed up' : 'rolled up');

/** Only light layers can be tied around the waist by their sleeves. */
export const canTie = (outer) => !!outer && ['cardigan', 'jacket'].includes(outer.art) && outer.weight !== 'heavy';

/** The piece whose sleeves show on the arms: the jacket when it's worn, else a sweater layer, else the top. */
export const armPiece = (o = {}, st = {}) => (o.outer && st.jacket !== 'waist' ? o.outer : o.mid && o.mid.art !== 'vest' ? o.mid : o.top);

/** The styling choices that fit this outfit, with words that fit each piece. */
export function stylingChoices(o = {}, st = {}) {
  const out = [];
  const arm = armPiece(o, st);
  if (canRoll(arm)) {
    const w = rollWord(arm), W = w[0].toUpperCase() + w.slice(1);
    out.push({ id: 'sleeves', label: `Sleeves (${arm.name || 'sleeves'})`, options: [['down', 'Down'], ['rolled', `Both ${w}`], ['left', `Left ${w}`], ['right', `Right ${w}`]], hint: W });
  }
  if (o.top && o.top.category !== 'dress' && o.bottom) out.push({ id: 'tuck', label: o.mid ? `${o.top.name || 'Top'} (under the ${(o.mid.name || 'layer').toLowerCase()})` : 'Top', options: [['out', 'Untucked'], ['in', 'Tucked in'], ['half', 'Front tuck']] });
  if (o.outer) {
    const f = fastening(o.outer);
    const closed = f === 'zip' ? ['closed', 'Zipped up'] : f === 'belt' ? ['closed', 'Belted'] : ['closed', 'Buttoned up'];
    const open = f === 'zip' ? ['open', 'Unzipped'] : ['open', 'Worn open'];
    out.push({ id: 'jacket', label: o.outer.name || 'Layer', options: [open, closed, ...(canTie(o.outer) ? [['waist', 'Tied around the waist']] : [])] });
  }
  if (o.bottom && o.top?.category !== 'dress' && !['skirt', 'shorts'].includes(o.bottom.art)) {
    out.push({ id: 'legs', label: o.bottom.name || 'Trousers', options: [['full', 'Full length'], ['cuffed', 'Cuffed'], ['rolled', 'Rolled to mid-calf'], ...(o.shoes?.art === 'boot' ? [['boots', 'Tucked into boots']] : [])] });
  }
  return out;
}

/** Drop any styling that no longer fits (e.g. rolled sleeves after switching to a t-shirt). */
export function cleanStyling(o = {}, st = {}) {
  const ok = {};
  const tied = st.jacket === 'waist' && canTie(o.outer);
  const base = { ...st, jacket: tied ? 'waist' : st.jacket === 'waist' ? 'open' : st.jacket };
  for (const c of stylingChoices(o, base)) {
    const v = base[c.id];
    if (v && c.options.some(([id]) => id === v)) ok[c.id] = v;
  }
  return ok;
}
