/* ====== Title reader: words on the cover -> the right book in a free book list ======
   lib/title-reader.js reads the words on this device. Only those words go to Open Library, never the photo. */
const SMALL_WORDS = new Set("the a an and of in on to for with by at is it its my your from or ang ng mga si sa na ni kay ay para san and".split(" "));
const COVER_NOISE = /^(new|york|times|best|bestseller|bestselling|seller|selling|author|authors|winner|winning|award|awards|national|international|edition|illustrated|illustrations|illustrator|pictures|picture|story|stories|written|introduction|foreword|translated|novel|book|books|million|copies|sold|over|now|major|motion|classic|classics|series|press|publishing|scholastic|penguin|puffin|random|house|harper|collins|from|kuwento|guhit|isinulat|iginuhit|salin|nina)$/;
const wordsIn = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/['’`]/g, "").match(/[\p{L}\p{N}]+/gu) || [];
function apart(a, b, max) { /* how many letters differ, giving up past max */
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(p[j] + 1, n[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = n; }
  return p[b.length];
}
const alike = (a, b) => { const n = Math.max(a.length, b.length), max = n >= 8 ? 2 : n >= 4 ? 1 : 0; return a === b || (max > 0 && apart(a, b, max) <= max); };
/* the reader sometimes glues or splits words, so a word also counts when its letters appear in a row */
const seenIn = (w, ws, glued) => ws.some(x => alike(w, x)) || (w.length >= 5 && glued.includes(w));
function coverWords(lines) {
  const out = []; lines.forEach(l => wordsIn(l.text).forEach(w => { if (w.length > 1 || /\d/.test(w)) out.push({ w, size: l.size }); })); return out;
}
/* how well does one book from the list explain what is printed on the cover? 0 to 1 */
function scoreBook(b, cw) {
  const all = cw.map(c => c.w), glued = all.join(""), main = wordsIn(String(b.title).split(/\s*[:(=\/]\s*/)[0]), title = main.length ? main : wordsIn(b.title); if (!title.length || !cw.length) return { score: 0 };
  const wt = w => SMALL_WORDS.has(w) ? .3 : 1, sum = a => a.reduce((t, n) => t + n, 0), have = title.filter(w => seenIn(w, all, glued));
  const cover = sum(have.map(wt)) / sum(title.map(wt));
  const names = (b.author_name || []).flatMap(n => wordsIn(n).slice(-1)).filter(w => w.length > 2), by = names.some(w => seenIn(w, all, glued)) ? 1 : 0;
  /* the biggest words should be the title or the author; if they're neither, it's probably another book */
  const top = Math.max(...cw.map(c => c.size)), big = cw.filter(c => c.size >= top * .5 && !COVER_NOISE.test(c.w)), full = [...wordsIn(b.title), ...(b.author_name || []).flatMap(wordsIn), ...wordsIn(b.subtitle)], tg = full.join("");
  const told = big.length ? sum(big.filter(c => seenIn(c.w, full, tg)).map(c => wt(c.w) * c.size)) / sum(big.map(c => wt(c.w) * c.size)) : 0;
  const strong = have.filter(w => !SMALL_WORDS.has(w)).join("").length;
  return { score: .45 * cover + .35 * told + .2 * by, cover, told, by, strong };
}
const LIST_FIELDS = "key,title,subtitle,author_name,number_of_pages_median,subject,cover_i,edition_count";
/* asks the list for books sharing words with the cover, then ranks them. sure = safe to fill in without asking */
async function findByCover(lines, ask) {
  const cw = coverWords(lines), good = cw.filter(c => !SMALL_WORDS.has(c.w) && !COVER_NOISE.test(c.w) && c.w.length > 2).sort((a, b) => b.size - a.size), uniq = [...new Set(good.map(c => c.w))];
  let use = uniq.slice(0, 9); if (!use.length) use = [...new Set(cw.map(c => c.w))].slice(0, 6); if (!use.length) return { list: [], sure: false };
  const loose = w => w.length >= 5 ? w + "~1" : w, seen = new Map();
  const add = docs => (docs || []).forEach(b => { if (b.title && !/box(ed)? set|books? set|collection set/i.test(b.title) && !seen.has(b.key)) seen.set(b.key, { ...b, m: scoreBook(b, cw) }); });
  const rank = () => [...seen.values()].sort((a, b) => b.m.score - a.m.score || (b.edition_count || 0) - (a.edition_count || 0));
  const isSure = r => { const a = r[0]; if (!a) return false; const t = wordsIn(a.title).join(" "), next = r.find(b => wordsIn(b.title).join(" ") !== t); return a.m.cover >= .9 && a.m.strong >= 4 && (a.m.by ? a.m.told >= .5 : a.m.told >= .85 && a.m.strong >= 9) && (!next || a.m.score - next.m.score >= .04); };
  const top = cw.length ? Math.max(...cw.map(c => c.size)) : 0, bigs = [...new Set(good.filter(c => c.size >= top * .5).map(c => c.w))].slice(0, 6);
  const tries = [`title:(${use.map(loose).join(" OR ")}) AND author:(${use.map(loose).join(" OR ")})`];
  if (bigs.length) tries.push(`title:(${bigs.map(loose).join(" AND ")})`);
  tries.push(`title:(${use.slice(0, 6).map(loose).join(" OR ")})`);
  for (const q of tries) { add((await ask(q)).docs); if (isSure(rank())) break; }
  const list = rank().filter(b => b.m.cover > .3).slice(0, 5);
  return { list, sure: isSure(rank()) };
}
/* nothing in the list: the biggest words on the cover are nearly always the title */
function titleFromCover(lines) {
  const ok = lines.filter(l => l.conf > .7 && !wordsIn(l.text).every(w => COVER_NOISE.test(w))); if (!ok.length) return "";
  const top = Math.max(...ok.map(l => l.size)); return ok.filter(l => l.size >= top * .55).map(l => l.text).join(" ").slice(0, 150);
}
