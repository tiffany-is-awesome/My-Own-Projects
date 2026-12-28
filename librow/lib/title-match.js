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
/* the reader sometimes glues or splits words, so "THECIVER" still counts as "the giver" */
function seenIn(w, ws, glued) {
  if (ws.some(x => alike(w, x)) || (w.length >= 5 && glued.includes(w))) return true;
  return ws.some(x => { if (x.length <= w.length || x.length < 4) return false; if (w.length < 4) return x.startsWith(w) || x.endsWith(w); if (x.includes(w) || (w.length >= 6 && x.startsWith(w.slice(1)))) return true; /* a fancy first letter is often lost */
    return w.length >= 5 && alike(w, x.slice(-w.length)); });
}
function coverWords(lines) {
  const out = []; let first = null; /* a big fancy first letter often gets read on its own: "D" + "RAGON'S" */
  lines.forEach(l => { const ws = wordsIn(l.text); if (ws.length === 1 && /^\p{L}$/u.test(ws[0])) { first = { w: ws[0], size: l.size }; return; }
    ws.forEach((w, n) => { if (!n && first && first.size >= l.size * .8) out.push({ w: first.w + w, size: l.size, ok: l.conf > .8 }); else if (w.length > 1 || /\d/.test(w)) out.push({ w, size: l.size, ok: l.conf > .8 }); }); first = null; });
  return out;
}
/* how well does one book from the list explain what is printed on the cover? 0 to 1 */
function scoreBook(b, cw) {
  const all = cw.map(c => c.w), glued = all.join(""); if (!all.length) return { score: 0, cover: 0 };
  const wt = w => SMALL_WORDS.has(w) ? .15 : 1, sum = a => a.reduce((t, n) => t + n, 0), share = ws => sum(ws.filter(w => seenIn(w, all, glued)).map(wt)) / sum(ws.map(wt));
  const people = (b.author_name || []).flatMap(wordsIn), whole = (b.author_name || []).some(n => { const ws = wordsIn(n).filter(w => w.length > 1); return ws.length > 1 && ws.every(w => all.includes(w) || (w.length > 4 && glued.includes(w))); }), by = (b.author_name || []).some(n => { const last = wordsIn(n).filter(w => w.length > 2).pop(); return last && (last.length < 6 ? all.some(x => x === last || (x.length >= last.length + 2 && (x.endsWith(last) || (last.length >= 4 && x.startsWith(last))))) : seenIn(last, all, glued)); }) ? 1 : 0;
  const top = Math.max(...cw.map(c => c.size)), plain = cw.filter(c => !COVER_NOISE.test(c.w)), big = plain.filter(c => c.size >= top * .5), most = plain.filter(c => c.w.length > 3).sort((a, b) => b.size - a.size)[0];
  /* the list files translated books under their first title, so its other titles count too */
  let best = null;
  [b.title, ...(b.alternative_title || []).slice(0, 60)].forEach((name, n) => {
    const entire = wordsIn(name), main = wordsIn(String(name).split(/\s*[:(=]\s*/)[0]), ws = main.length ? main : entire; if (!ws.length) return;
    /* the biggest words should be the title or the author; if they're neither, it's probably another book */
    const cover = share(ws), full = [...entire, ...people, ...wordsIn(b.subtitle)], tg = full.join(""), explain = cs => cs.length ? sum(cs.filter(c => seenIn(c.w, full, tg)).map(c => wt(c.w) * c.size)) / sum(cs.map(c => wt(c.w) * c.size)) : 0, told = explain(big);
    const hit = ws.filter(w => !SMALL_WORDS.has(w) && !COVER_NOISE.test(w) && seenIn(w, all, glued)), strong = hit.join("").length;
    const score = .33 * cover + .12 * share(entire) + .25 * told + .1 * explain(plain) + .2 * by + Math.min(16, strong) * .005 + Math.min(.04, Math.log10(1 + (b.edition_count || 0)) * .02) - (n ? .02 : 0) - (strong ? 0 : .2);
    if (!best || score > best.score) best = { score, cover, told, by, strong, name, hit, whole, main: !most || seenIn(most.w, full, tg), at: Math.max(0, ...cw.filter(c => hit.some(w => alike(w, c.w))).map(c => c.size)) };
  });
  return best || { score: 0, cover: 0 };
}
const LIST_FIELDS = "key,title,subtitle,alternative_title,author_name,number_of_pages_median,subject,edition_count,cover_i";
/* asks the list for books sharing words with the cover, then ranks them. sure = safe to fill in without asking */
async function findByCover(lines, ask) {
  lines = lines.map(l => ({ ...l, text: l.text.replace(/(\p{Ll}{2})(\p{Lu}\p{Ll})/gu, "$1 $2") })); /* "BeanyGoes" is two words */
  const cw = coverWords(lines), top = cw.length ? Math.max(...cw.map(c => c.size)) : 0, useful = w => !SMALL_WORDS.has(w) && !COVER_NOISE.test(w) && w.length > 2;
  /* "THEALCHEMIST" is also searched as "alchemist" */
  const bare = w => { const m = w.match(/^(the|ang|mga)(.{4,})$/); return m ? m[2] : w; }, good = cw.filter(c => useful(c.w)).sort((a, b) => b.size - a.size), uniq = [...new Set(good.map(c => bare(c.w)))];
  if (!uniq.length) uniq.push(...new Set(cw.map(c => c.w))); if (!uniq.length) return { list: [], sure: false };
  /* readable words the match doesn't explain, leaving out the illustrator: several of them mean a series name was mistaken for the title */
  const art = /illus|lustrat|pictures|guhit/i, extra = lines.filter((l, n) => l.size >= top * .3 && l.conf > .8 && !art.test(l.text) && !(n && art.test(lines[n - 1].text))).flatMap(l => wordsIn(l.text)).filter(w => useful(w) && w.length > 3);
  const left = b => { const full = [...wordsIn(b.title), ...wordsIn(b.subtitle), ...(b.author_name || []).flatMap(wordsIn)], tg = full.join(""); return new Set(extra.filter(w => !seenIn(w, full, tg) && !full.some(x => x.length > 3 && w.includes(x)))).size; };
  const loose = w => w.length >= 5 ? `(${w} OR ${w}~1)` : w, seen = new Map(), key = b => wordsIn(b.title).join("").replace(/^the/, "");
  const add = docs => (docs || []).forEach(b => { if (!b.title || seen.has(b.key) || /box(ed)? set|books? set|collection set|sparknotes|study guide|lit link|puzzle book/i.test(b.title)) return; const m = scoreBook(b, cw), name = m.name || b.title, t1 = wordsIn(name)[0], the = cw.some((c, n) => c.w === "the" && cw[n + 1] && cw[n + 1].w === t1); seen.set(b.key, { ...b, title: the ? "The " + name : name, m }); });
  const rank = () => [...seen.values()].sort((a, b) => b.m.score - a.m.score);
  const isSure = r => { const a = r[0]; if (!a) return false; const m = a.m, next = r.find(b => key(b) !== key(a)), gap = next ? m.score - next.m.score : 1; 
    /* a series name like "Goosebumps" can hide the real title: is there another title on this cover too? */
    const own = b => b.m.hit.filter(w => !(b.author_name || []).flatMap(wordsIn).some(x => alike(w, x)));
    if (r.some(b => b !== a && b.m.by && b.m.cover >= .6 && own(b).join("").length >= 5 && b.m.at >= top * .3 && !b.m.hit.some(w => m.hit.some(x => alike(w, x))))) return false;
    return m.main && left(a) < 3 && m.cover >= .9 && m.strong >= 4 && gap >= .03 && (m.by ? m.told >= .5 : m.strong >= 9 && gap >= .1 && (m.told >= .85 || m.strong >= 12)); };
  /* two or three words in a row could be the author's name, and an author's own list of books is short enough to check one by one */
  const parts = lines.map(l => wordsIn(l.text.replace(/^.*\b(by|ni|nina)\b/i, "")).filter(w => w.length > 1 && !COVER_NOISE.test(w))), duos = lines.flatMap(l => l.text.replace(/^.*\b(by|ni|nina)\b/i, "").split(/\s*(?:&|,|\/|\band\b|\bat\b)\s*/i).map(t => wordsIn(t).filter(w => w.length > 1 && !COVER_NOISE.test(w))));
  const close = n => n + 1 < lines.length && Math.min(lines[n].size, lines[n + 1].size) > .6 * Math.max(lines[n].size, lines[n + 1].size);
  const pairs = parts.flatMap((w, n) => close(n) && w.length + parts[n + 1].length <= 3 ? [[...w, ...parts[n + 1]]] : []);
  const names = [...new Set([...parts, ...duos, ...pairs].filter(w => w.length >= 2 && w.length <= 3 && !w.some(x => SMALL_WORDS.has(x) || /\d/.test(x))).map(w => `"${w.join(" ")}"`))].slice(0, 10);
  /* a title can be one line, two lines together, or all the big words */
  const said = lines.map(l => l.conf > .6 ? [...new Set(wordsIn(l.text).filter(useful).map(bare))].slice(0, 5) : []), bigs = [...new Set(good.filter(c => c.size >= top * .5).map(c => bare(c.w)))].slice(0, 6);
  const groups = [bigs, ...said.map((w, n) => [w, lines[n].size]).sort((a, b) => b[1] - a[1]).map(x => x[0]), ...said.flatMap((w, n) => n + 1 < said.length && w.length && said[n + 1].length && w.length + said[n + 1].length <= 5 ? [[...w, ...said[n + 1]]] : [])];
  const asking = gs => [...new Set(gs.map(g => `(${g.map(loose).join(" AND ")})`))].slice(0, 10).join(" OR "), pairsOf = groups.filter(g => g.length > 1), ones = groups.filter(g => g.length === 1 && g[0].length >= 4), tries = [];
  if (names.length) tries.push([`author:(${names.join(" OR ")})`, 100, "&sort=editions"]);
  if (pairsOf.length) tries.push([`title:(${asking(pairsOf)})`, 60]);
  if (ones.length) tries.push([`title:(${asking(ones)})`, 40, "&sort=editions"]);
  if (!pairsOf.length && !ones.length) tries.push([`title:(${uniq.slice(0, 7).map(loose).join(" OR ")})`, 30]);
  /* one readable word of the title plus one of the author is enough to go on, even when the rest is a swirly mess */
  const plainWords = [...new Set(good.filter(c => c.w.length > 3 && c.ok).map(c => bare(c.w)))].slice(0, 14);
  if (plainWords.length > 1) tries.push([`author:(${plainWords.join(" OR ")}) AND title:(${plainWords.join(" OR ")})`, 60]);
  const people = [...new Set([...parts, ...duos].filter(w => w.length >= 2 && w.length <= 3 && !w.some(x => SMALL_WORDS.has(x) || /\d/.test(x))).flat().filter(w => w.length > 3))].slice(0, 12);
  if (people.length) tries.push([`author:(${people.join(" OR ")})`, 80]);
  for (const [q, n, how] of tries) { add((await ask(q, n, how)).docs); if (isSure(rank())) break; }
  /* when only the author was readable, offer that author's books, the ones that look most like the cover first */
  const r = rank(), who = new Set(r.filter(b => b.m.whole).flatMap(b => (b.author_name || []).flatMap(wordsIn)));
  const near = r.filter(b => b.m.score > .4 && b.m.cover >= .6 && b.m.strong >= (b.m.by ? 3 : 4) && !(who.size && !b.m.whole && b.m.hit.every(w => who.has(w))));
  const words = [...new Set(cw.map(c => c.w))].filter(w => !who.has(w)), looks = b => { const ws = wordsIn(b.title).filter(w => !SMALL_WORDS.has(w)); return ws.length ? ws.reduce((t, w) => t + Math.max(0, ...words.map(x => { const n = Math.max(w.length, x.length); return 1 - apart(w, x, n) / n; })), 0) / ws.length : 0; };
  const known = r.filter(b => b.m.whole || (b.m.by && b.m.cover > 0)).map(b => [b, looks(b) + (b.m.whole ? .5 : 0) + Math.min(.2, Math.log10(1 + (b.edition_count || 0)) * .1)]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  const list = []; [...near.slice(0, 3), ...known.slice(0, 6), ...near.slice(3)].forEach(b => { if (list.length < 6 && !list.some(x => key(x) === key(b) && (x.author_name || [])[0] === (b.author_name || [])[0])) list.push(b); });
  return { list, sure: isSure(rank()) };
}
/* nothing in the list: the biggest words on the cover are nearly always the title */
function titleFromCover(lines) {
  const ok = lines.filter(l => l.conf > .7 && !wordsIn(l.text).every(w => COVER_NOISE.test(w))); if (!ok.length) return "";
  const top = Math.max(...ok.map(l => l.size)); return ok.filter(l => l.size >= top * .55).map(l => l.text).join(" ").slice(0, 150);
}
