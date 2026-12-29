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
  const out = [], ad = t => /author of|creator of|autor(a)? de|best ?sell/i.test(t); let first = null; /* a big fancy first letter often gets read on its own: "D" + "RAGON'S" */
  lines.forEach(l => { const ws = wordsIn(l.text); if (ws.length === 1 && /^\p{L}$/u.test(ws[0])) { first = { w: ws[0], size: l.size }; return; }
    ws.forEach((w, n) => { if (!n && first && first.size >= l.size * .8) out.push({ w: first.w + w, size: l.size, ok: l.conf > .8, ad: ad(l.text) }); else if (w.length > 1 || /\d/.test(w)) out.push({ w, size: l.size, ok: l.conf > .8, ad: ad(l.text) }); }); first = null; });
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
    if (!best || score > best.score) best = { score, cover, told, by, strong, name, hit, whole, main: !most || seenIn(most.w, full, tg), at: Math.max(0, ...cw.filter(c => !c.ad && hit.some(w => alike(w, c.w))).map(c => c.size)) };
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
  const art = /illus|lustrat|pictures|guhit/i, extra = lines.filter((l, n) => l.size >= top * .2 && l.conf > .8 && !/author of|creator of|autor(a)? de|best ?sell|edition|anniversary|translat|edited|read by|published|publish(ing|er)|imprint|\bpress\b|\bbooks$|www\.|\.com\b|unabridged|drama|award|winner|recommend|^[\"“'‘*-]/i.test(l.text) && !art.test(l.text) && !(n && art.test(lines[n - 1].text))).flatMap(l => wordsIn(l.text).map(w => ({ w, size: l.size }))).filter(e => useful(e.w) && e.w.length > 3);
  const left = b => { const full = [...wordsIn(b.title), ...wordsIn(b.subtitle), ...(b.author_name || []).flatMap(wordsIn)], tg = full.join(""); const over = extra.filter(({ w }) => !seenIn(w, full, tg) && full.filter(x => x.length > 2).reduce((t, x) => t.replace(x, ""), w).length > 3);
    return new Set(over.map(e => e.w)).size > 2 || new Set(over.filter(e => e.size >= b.m.at * .5).map(e => e.w)).size > 1; };
  const loose = w => w.length >= 5 ? `(${w} OR ${w}~1)` : w, seen = new Map(), key = b => wordsIn(b.title).join("").replace(/^the/, "");
  const add = docs => (docs || []).forEach(b => { if (!b.title || seen.has(b.key) || /box(ed)? set|books? set|collection set|sparknotes|study guide|lit link|puzzle book/i.test(b.title)) return; const m = scoreBook(b, cw), name = m.name || b.title, t1 = wordsIn(name)[0], the = cw.some((c, n) => c.w === "the" && cw[n + 1] && cw[n + 1].w === t1); seen.set(b.key, { ...b, title: the ? "The " + name : name, m }); });
  const rank = () => [...seen.values()].sort((a, b) => b.m.score - a.m.score);
  const isSure = r => { const a = r[0]; if (!a) return false; const m = a.m, next = r.find(b => key(b) !== key(a)), gap = next ? m.score - next.m.score : 1; 
    /* a series name like "Goosebumps" can hide the real title: is there another title on this cover too? */
    const own = b => b.m.hit.filter(w => !(b.author_name || []).flatMap(wordsIn).some(x => alike(w, x)));
    if (r.some(b => b !== a && b.m.by && b.m.cover >= .6 && own(b).join("").length >= 5 && b.m.at >= top * .15 && !b.m.hit.some(w => m.hit.some(x => alike(w, x))))) return false;
    /* "Ondine" when there is also "Ondine: The Autumn Palace", or "Lego Ninjago" when "Way of the Ninja (Lego Ninjago)" fits too: it could be any book of that series */
    const same = (x, y) => x.some(n => y.some(z => alike(n, z))), who = b => (b.author_name || []).flatMap(wordsIn).filter(w => w.length > 2), start = a.title.toLowerCase().replace(/^the /, "").trim();
    if (r.some(b => b !== a && same(who(a), who(b)) && (t => t.startsWith(start) && /^\s*[:(\-\u2013\u2014]/.test(t.slice(start.length)) && wordsIn(t.slice(start.length)).filter(useful).length > 1)(b.title.toLowerCase().replace(/^the /, "").trim()))) return false;
    if (r.some(b => b !== a && b.m.cover >= .8 && b.m.hit.length > m.hit.length && m.hit.every(w => b.m.hit.some(x => alike(w, x))))) return false;
    const names1 = (a.author_name || []).flatMap(wordsIn);
    if (r.some(b => b !== a && b.m.main && b.m.cover >= .95 && own(b).length > 1 && own(b).join("").length >= 8 && b.m.at > m.at && !b.m.hit.some(w => m.hit.some(x => alike(w, x))))) return false;
    /* "Februari" must not win from "February" when the cover says exactly "February" */
    const exact = b => b.m.hit.every(w => cw.some(c => c.w === w)); if (!exact(a) && r.some(b => b !== a && b.m.by && b.m.cover >= .95 && own(b).length && exact(b) && same(who(a), who(b)))) return false;
    if (who(a).length && who(a).every(w => wordsIn(a.title).includes(w))) return false; /* a brand as the author: "LEGO Ninjago" by LEGO */
    return m.main && !left(a) && !m.hit.every(w => names1.includes(w)) && !/\s\/\s/.test(a.title) && m.cover >= .9 && m.strong >= 4 && gap >= .03 && (m.by ? m.told >= .5 : m.strong >= 9 && gap >= .1 && (m.told >= .85 || m.strong >= 12)); };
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
  let answers = 0, oops;
  for (const [q, n, how] of tries) { try { add((await ask(q, n, how)).docs); answers++; } catch (e) { oops = e; if (!answers) throw e; } if (isSure(rank())) break; }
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

const napFor = ms => new Promise(r => setTimeout(r, ms));
/* Open Library asks for about one request a second, so requests wait their turn */
let olTurn = Promise.resolve();
function bookFetch(url) {
  const go = olTurn.then(async () => {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 25000);
    try { const r = await fetch(url, { signal: ctl.signal }).catch(e => { if (ctl.signal.aborted) throw e; return napFor(2500).then(() => fetch(url, { signal: ctl.signal })); }); /* one more try after a hiccup */ if (!r.ok) throw new Error("The book list is busy"); return await r.json(); } finally { clearTimeout(t); }
  });
  olTurn = go.catch(() => {}).then(() => napFor(1100)); return go;
}
function tidyTitle(t) {
  t = String(t || "").replace(/\s*[([][^)\]]*philippine[^)\]]*[)\]]/ig, "").replace(/\s*-\s*philippine (children'?s )?book$/i, "").replace(/\s+/g, " ").replace(/\s*[=/:;,]+\s*$/, "").trim();
  if (t && (t === t.toUpperCase() || t === t.toLowerCase())) t = t.toLowerCase().replace(/(^|[\s(\-"“])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
  return (t.charAt(0).toUpperCase() + t.slice(1)).slice(0, 300);
}
/* the lists describe books with loose subject words; these turn them into her own categories */
const CAT_WORDS = { "Kids": /juvenile|child|\bkids?\b|board book|picture book|nursery/i, "Picture book": /picture book|board book|toy and movable/i, "Middle grade": /middle grade|middle school|chapter book/i, "Young adult": /young adult|teen/i, "Fantasy": /fantasy|magic|wizard|dragon|fairy|fairies|mytholog/i, "Sci-fi": /science fiction|sci-fi|dystopia|time travel|space opera/i, "Adventure": /adventure|quest|survival/i, "Mystery": /mystery|detective|crime/i, "Thriller": /thriller|suspense/i, "Horror": /horror|ghost stor|vampire|zombie/i, "Romance": /romance|love stor/i, "Humor": /humor|humour|jokes|comic stories/i, "Historical": /historical|world war|history, fiction|fiction, history/i, "Classics": /classic/i, "Christian": /christian|bible|jesus/i, "Animals": /animals|\bdogs?\b|\bcats?\b|\bpigs?\b|bears|rabbits|horses|insects|dinosaurs/i, "Friendship & family": /friendship|famil|brothers and sisters|mothers|fathers|grandparent/i, "Graphic novel": /graphic novel|comic book|comics|manga/i, "Poetry": /poetry|poems|nursery rhymes/i, "Biography": /^biograph|autobiograph|memoir/i, "Science & nature": /^science$|natural history|astronomy|biology|physics|^nature|environment/i, "Nonfiction": /nonfiction|non-fiction|self-help|biograph|cooking|reference|handbooks/i };
const settings={},norm=s=>String(s).toLowerCase();const CATS=["Kids","Picture book","Middle grade","Young adult","Adult","Fantasy","Sci-fi","Adventure","Mystery","Thriller","Horror","Romance","Humor","Historical","Classics","Christian","Animals","Friendship & family","Graphic novel","Poetry","Nonfiction","Biography","Science & nature"];
const CATS_DEF=CATS;
function guessCats(subjects) {
  const subs = subjects.map(String).filter(s => !/^nyt:|new york times|reading level|staff pick/i.test(s)).slice(0, 80), n = {};
  const story = subs.some(s => /\bfiction\b/i.test(s) && !/non-?fiction/i.test(s));
  CATS.forEach(c => { const re = CAT_WORDS[c]; if (!re || (c === "Nonfiction" && story)) return; const k = subs.filter(s => re.test(s)).length; if (k) n[c] = k; });
  const need = subs.length > 12 ? 2 : 1;
  return Object.keys(n).filter(c => n[c] >= need).sort((a, b) => n[b] - n[a]).slice(0, 4);
}
const guessThick = n => !n ? "" : n < 100 ? "Thin" : n <= 300 ? "Medium" : "Thick";
const askList = (q, n = 20, how = "") => bookFetch(`https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&fields=${LIST_FIELDS}&limit=${n}${how}`);
/* --- the rest of the card: categories, ages, illustrator, edition and summary ---
   Facts come from Open Library and Apple Books (both free, no key, no AI). Anything she typed or tapped stays. */
let appleTurn = Promise.resolve();
function appleFetch(term) { /* Apple allows about 20 questions a minute */
  const go = appleTurn.then(async () => {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15000);
    try { const r = await fetch(`https://itunes.apple.com/search?media=ebook&country=us&limit=15&term=${encodeURIComponent(term)}`, { signal: ctl.signal }); if (!r.ok) throw new Error("Apple Books is busy"); return ((await r.json()).results || []).filter(b => b.trackName && !/^(summary|analysis|study guide|a guide|conversations|quicklet)\b|sparknotes|study guide|box(ed)? set|collection set|unofficial/i.test(b.trackName)); } finally { clearTimeout(t); }
  });
  appleTurn = go.catch(() => {}).then(() => napFor(3200)); return go;
}
const bareTitle = t => wordsIn(String(t || "").replace(/\([^)]*\)/g, " ")).join(" ").replace(/^(the|a|an) /, "");
const headTitle = t => bareTitle(String(t || "").split(/:| - | \u2013 /)[0]);
function sameWriter(a, b) { /* one last name in common */
  const w = s => [].concat(s || []).join(", ").split(/,|&|\band\b/i).map(n => wordsIn(n).filter(x => x.length > 2).pop()).filter(Boolean), x = w(a), y = w(b); return x.some(n => y.includes(n)) || (x.length > 0 && y.length > 0 && x.some(n => wordsIn(String(b)).includes(n)));
}
/* 2 = the very same title, 1 = the same without its subtitle, 0 = another book */
const titleFit = (a, b) => { const x = bareTitle(a), y = bareTitle(b); return !x || !y ? 0 : x === y ? 2 : headTitle(a) === headTitle(b) && (x === headTitle(a) || y === headTitle(b)) ? 1 : 0; };
function pickSame(list, title, author, t, a) {
  const ok = list.map(b => ({ b, f: titleFit(title, t(b)) })).filter(o => o.f && (author ? sameWriter(author, a(o.b)) : o.f === 2)).sort((p, q) => q.f - p.f);
  if (!author && new Set(ok.map(o => wordsIn(String(a(o.b))).join(" "))).size > 1) return null; /* two writers, one title: could be either */
  return ok.length ? ok[0].b : null;
}
const plainText = s => String((s && s.value) || s || "").replace(/<br\s*\/?>|<\/p>|<\/li>/gi, "\n").replace(/<[^>]*>/g, "").replace(/&nbsp;|\u00a0/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#?39;|&rsquo;|&lsquo;/g, "'").replace(/&[lr]dquo;/g, '"').replace(/&mdash;/g, "\u2014").replace(/&[a-z]+;/gi, " ");
const AD_WORDS = /best-?\s?sell|new york times|usa today|\baward|\bwinn(er|ing)\b|\bmedal|\bprize|look for (more|the|all)|don['\u2019]t miss|also (available|by|from|contained)|praise for|now a (major|netflix|hit)|major motion|from the (author|creator)s?|million copies|publishers weekly|kirkus|booklist|school library|starred review|\bisbn|this (e-?book|edition|book) (features|includes|contains|has)|read the (first|second|third|fourth|fifth|next)|coming (soon|spring|summer|fall|winter)|copyright|\bebook\b|perfect for (fans|readers)|--?\s*(from|back cover|publisher|amazon|goodreads)|^contains?:|^source|for ages|fans of|\u2022|\b(is|was) (an?|the)\b.*\b(book|novel|story)\b.*\b(by|written|author)\b|(first )?published (on|in|by)\b|illustrated by|\bwrote\b.*\b(book|after)\b|https?:|website|leveled text|streaming|about the author/i;
/* a short, readable piece of the description: whole sentences, no adverts, no reviews */
function shortStory(raw) {
  const text = plainText(raw).split(/\n\s*-{3,}|\n\s*\*{3,}|\[source\]|\(\[|\n\s*contains:|\n\s*also contained|about the (author|illustrator)/i)[0].replace(/\[([^\]]*)\](\([^)]*\)|\[\d+\])/g, "$1").replace(/\[\d+\]|\*\*|__|^#+/gm, "").replace(/\b(Dr|Mrs?|Ms|St|Jr|Sr|vs|[A-Z])\.(?=\s)/g, "$1\u0001"); /* the dot in "Dr." does not end a sentence */
  const paras = text.split(/\n+/).map(p => p.replace(/\s+/g, " ").trim()).filter(p => p.length > 1 && !/^["\u201c].*["\u201d]?\s*[\u2014\u2013-]{1,2}\s*\S/.test(p) && !/[\u2014\u2013]\s*[A-Z][\w. ]{2,40}$/.test(p));
  const whole = t => { t = t.replace(/\u0001/g, "."); return t.length >= 60 ? t : ""; }; let out = "";
  for (const p of paras) for (const s of p.match(/[^.!?\u2026]+(?:[.!?\u2026]+["\u201d'\u2019)]*(?=\s|$)|$)|[^\s]+/g) || []) {
    const t = s.trim(); if (!t || (AD_WORDS.test(t) && !/^(when|after|as|in a)\b/i.test(t)) || (t.length > 12 && t === t.toUpperCase())) continue;
    if (!/[.!?\u2026]["\u201d'\u2019)]*$/.test(t)) continue; /* a heading, not a sentence */
    if (out && out.length + t.length > 420) return whole(out); out += (out ? " " : "") + t; if (out.length > 420) return out.length > 700 ? "" : whole(out);
  }
  return whole(out);
}
const isEnglish = s => (String(s).match(/\b(the|and|of|to|is|in|her|his|with|for|a)\b/gi) || []).length >= String(s).split(/\s+/).length * .12;
/* people named as the illustrator, in the many ways the lists and covers write it */
const DREW = /(?:illustrat(?:ed|ions?|or)|pictures|drawings|artwork|art)\s*(?:and\s+\w+\s*)?(?:by|:)\s*/i;
function personName(s) {
  s = String(s || "").replace(/\(.*?\)|\[.*?\]/g, " ").replace(/\b(ill(us)?\.?|illustrator|artist)\b\.?/ig, " ").replace(/,?\s*\d{4}\s*-\s*(\d{4})?\.?/g, "").split(/[;/|]|\band\b|\bwith\b|\bfrom\b|\bis\b|[.!?]\s+(?=[A-Z][a-z]{3})/)[0].replace(/\s+/g, " ").replace(/^[\s,.:]+|[\s,:]+$/g, "");
  const c = s.split(","); if (c.length === 2 && c[1].trim()) s = c[1].trim() + " " + c[0].trim(); else s = c[0].trim(); s = s.replace(/([a-z]{2})\.$/, "$1");
  if (s === s.toUpperCase()) s = s.toLowerCase().replace(/(^|[\s.\-'])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
  const w = s.split(" "); return w.length >= 2 && w.length <= 4 && s.length <= 45 && w.every(x => /^(\p{Lu}[\p{L}.'\u2019-]*|de|van|von|der|la|le|del|da|di)$/u.test(x)) && !/^(The|A|An|This|His|Her|New)$/.test(w[0]) ? s : "";
}
function whoDrew(lines, eds, blurb) {
  const L = (lines || []).filter(l => l.conf > .85);
  for (let i = 0; i < L.length; i++) { const m = L[i].text.match(DREW); if (m) { const n = personName(L[i].text.slice(m.index + m[0].length)) || (L[i].text.slice(m.index + m[0].length).trim().length < 2 && L[i + 1] ? personName(L[i + 1].text) : ""); if (n) return n; } }
  const n = new Map(), add = (s, w = 1) => { const p = personName(s); if (!p) return; const k = wordsIn(p).filter(x => x.length > 1).join(" "), o = n.get(k) || { p, c: 0 }; o.c += w; n.set(k, o); };
  eds.forEach(e => {
    const seen = new Set(), once = s => { const p = personName(s), k = wordsIn(p).join(" "); if (p && !seen.has(k)) { seen.add(k); add(s); } };
    (e.contributors || []).forEach(c => /illustrat|artist/i.test(c.role || "") && once(c.name));
    (e.contributions || []).forEach(c => /\bill(us|\.|\b)|illustrat/i.test(c) && once(c));
    const by = String(e.by_statement || ""), m = by.match(DREW); if (m) once(by.slice(m.index + m[0].length));
  });
  const t = plainText(blurb), m = t.match(/\b(?:illustrat(?:ed|ions?)|pictures|artwork) by\s+/i); if (m) add(t.slice(m.index + m[0].length, m.index + m[0].length + 40).split(/[.,!?](\s|$)/)[0]);
  const all = [...n.values()].sort((a, b) => b.c - a.c), sum = all.reduce((s, o) => s + o.c, 0); /* a classic drawn by many people: better empty than the wrong name */
  return all.length && all[0].c > sum / 2 ? all[0].p : "";
}
const KID_WORDS = /juvenile|child|\bkids?\b|picture book|board book|nursery/i, TEEN_WORDS = /young adult|\bteens?\b|\bya\b/i;
function whoReads(subs, pages, texts) { /* kids, teens or grown-ups, and which ages */
  const clean = subs.filter(s => !/^nyt:|staff pick|parent|child (rearing|development|psychology)|history of child/i.test(s)), kid = clean.filter(s => KID_WORDS.test(s)).length, teen = clean.filter(s => TEEN_WORDS.test(s)).length;
  const who = teen && teen >= kid && !(pages && pages <= 60) ? "teen" : kid || teen ? "kid" : clean.length ? "adult" : "";
  const said = texts.map(t => plainText(t).match(/\bages? (\d{1,2})\s*(?:-|\u2013|to|through|and)\s*(\d{1,2}|up)\b/i)).find(Boolean);
  if (said && Number(said[1]) <= 18 && (said[2] === "up" || (Number(said[2]) > Number(said[1]) && Number(said[2]) <= 18))) return { who: who || (Number(said[1]) >= 12 ? "teen" : "kid"), ages: said[2] === "up" ? said[1] + "+" : `${said[1]}\u2013${said[2]}` };
  const board = clean.some(s => /board book/i.test(s));
  return { who, ages: who === "teen" ? "12+" : who === "adult" ? "Adults" : who !== "kid" ? "" : board ? "0\u20133" : !pages ? "" : pages <= 48 ? "3\u20137" : pages < 100 ? "6\u20139" : "8\u201312" };
}
/* categories the reader may add by itself when hers don't cover a book. Tidy names only, so the list never fills up with odd library labels. * = only for true books */
const NEW_CATS = { "Sports": /\bsports?\b|soccer|basketball|baseball|football|volleyball|swimming|gymnast|athlet|olympic/i, "Art & crafts": /handicraft|\bcrafts?\b|drawing|painting|origami|\bart\b/i, "Music & dance": /\bmusic|musician|\bsongs?\b|\bdanc(e|ing|ers?)\b|ballet/i, "Fairy tales": /fairy ?tale|folklore|folk ?tale|\bmyths?\b|mytholog|legends|fables/i, "Superheroes": /super-?hero/i, "School life": /\bschools?\b/i, "Things that go": /\btrucks?\b|\btrains?\b|airplanes|\bcars\b|vehicles|railroad/i, "Holidays": /christmas|halloween|easter|thanksgiving|holidays/i, "Dinosaurs": /dinosaur/i, "Filipino stories": /philippine|filipino|tagalog/i, "Activity books": /activity book|colou?ring book|puzzles?\b|\bgames\b|sticker/i, "Learning to read": /beginning reader|early reader|readers? \(primary\)|\breaders\b|alphabet|phonics/i, "Plays": /\bdrama\b|\bplays\b|theater/i, "Short stories": /short stories/i,
  "Cooking*": /cook(ing|ery|book)|recipes|baking|\bfood\b/i, "Travel*": /\btravel|voyages|guidebooks/i, "Self-help*": /self-?help|self-?improvement|self-actualization|motivation|habit|personal growth|success/i, "Business & money*": /business|econom|finance|money|entrepreneur|management|investing/i, "Health*": /health|medicine|diet|fitness|exercise|wellness/i, "Parenting*": /parenting|child rearing|motherhood/i, "History*": /\bhistory\b|civilization/i, "Languages*": /language and languages|grammar|dictionar|vocabulary/i, "Philosophy*": /philosoph|ethics/i, "Technology*": /computers?|programming|technology|robots/i };
const newCat = k => k.replace("*", "");
const FOR_KIDS = /^(School life|Learning to read|Things that go|Dinosaurs|Superheroes|Activity books)$/;
function extraCats(subs, have, who) {
  const clean = subs.filter(s => !/^nyt:|new york times|reading level|staff pick|accelerated|large type|open library/i.test(s)), story = clean.some(s => /\bfiction\b/i.test(s) && !/non-?fiction/i.test(s)), out = [];
  const fits = k => clean.filter(s => NEW_CATS[k].test(s)).length, no = Array.isArray(settings.cats_no) ? settings.cats_no : [];
  /* categories she made herself come first */
  CATS.filter(c => !CAT_WORDS[c] && !CATS_DEF.includes(c)).forEach(c => {
    const k = Object.keys(NEW_CATS).find(k => newCat(k) === c || NEW_CATS[k].test(c)), w = wordsIn(c).filter(x => x.length > 3).map(x => x.replace(/s$/, ""));
    if (k ? !(story && k.endsWith("*")) && fits(k) : w.length && clean.some(s => w.every(x => wordsIn(s).some(y => y.replace(/s$/, "") === x)))) out.push(c);
  });
  if (out.length) return out.slice(0, 2);
  const best = Object.keys(NEW_CATS).filter(k => !(story && k.endsWith("*")) && !(who === "adult" && FOR_KIDS.test(k)) && !no.includes(newCat(k)) && !CATS.some(c => norm(c) === norm(newCat(k)) || (!CAT_WORDS[c] && NEW_CATS[k].test(c)))).map(k => [newCat(k), fits(k)]).filter(e => e[1] >= (have ? 3 : 1)).sort((a, b) => b[1] - a[1])[0];
  return best ? [best[0]] : [];
}
/* once a book with a new category is saved, the category joins her list */
function joinCats(list) { const add = (list || []).filter(c => !CATS.includes(c) && Object.keys(NEW_CATS).some(k => newCat(k) === c)); if (add.length) { saveCats([...CATS, ...add]); toast(`New category added: ${add.join(", ")}`); } }
function bookCats(subs, pages, who) {
  const c = guessCats(subs).filter(x => !["Kids", "Picture book", "Middle grade", "Young adult", "Adult"].includes(x)), true1 = c.includes("Nonfiction") || c.includes("Biography"), has = x => CATS.includes(x);
  const base = who === "teen" ? ["Young adult"] : who === "adult" ? ["Adult"] : who === "kid" ? ["Kids", ...(pages && pages <= 48 && !true1 || subs.some(s => /picture book|board book/i.test(s)) ? ["Picture book"] : pages >= 100 && !true1 ? ["Middle grade"] : [])] : [];
  const x = extraCats(subs, c.filter(y => y !== "Nonfiction").length, who); return [...new Set([...base.filter(has), ...c.slice(0, x.length ? 3 : 4), ...x])].slice(0, 6);
}
function coverEdition(lines) {
  for (const l of lines || []) { if (l.conf < .85) continue; const m = l.text.match(/(\d{1,3}(?:st|nd|rd|th)? ?anniversary|large print|collector'?s|deluxe|special|limited|bilingual|movie tie-?in|unabridged|abridged|signed|gift|full[- ]colou?r|colou?r)(?: ?(edition))?/i);
    if (m && (m[2] || /anniversary|large print|bilingual|tie-?in|abridged/i.test(m[1]))) { const t = (m[1] + (/large print|abridged/i.test(m[1]) ? "" : " edition")).toLowerCase(); return t.charAt(0).toUpperCase() + t.slice(1); } }
  return "";
}
/* asks both lists about one book. Either may be offline: the other one still helps */
async function bookDetails(book, lines) {
  const title = book.title, author = [].concat(book.author || []).join(", "), got = { asked: 0 };
  const apple = appleFetch(`${title} ${String(author).split(",")[0]}`).then(r => { got.asked++; return pickSame(r, title, author, b => b.trackName, b => b.artistName); }).catch(() => null);
  let key = book.key, eds = [], work = {}, found = null;
  try {
    if (!/^\/works\/OL\d+W$/.test(key || "")) { const r = await askList(`title:(${bareTitle(title)})${author ? ` AND author:(${wordsIn(author).filter(w => w.length > 2).pop() || wordsIn(author).join(" ")})` : ""}`, 10); got.asked++; found = pickSame((r.docs || []).sort((a, b) => (b.edition_count || 0) - (a.edition_count || 0)), title, author, b => b.title, b => (b.author_name || []).join(", ")); key = found && found.key; }
    if (/^\/works\/OL\d+W$/.test(key || "")) { eds = (await bookFetch(`https://openlibrary.org${key}/editions.json?limit=60`)).entries || []; got.asked++; work = await bookFetch(`https://openlibrary.org${key}.json`); }
  } catch (e) { /* use what did arrive */ }
  const ap = await apple, subs = [...(found && found.subject || book.subjects || []), ...(work.subjects || []), ...((ap && ap.genres) || []).filter(g => g !== "Books")].map(String), all = [...new Set(subs)];
  const nums = eds.map(e => Number(e.number_of_pages) || 0).filter(n => n > 5).sort((a, b) => a - b), pages = Number(book.pages) || Number(found && found.number_of_pages_median) || nums[nums.length >> 1] || 0;
  const texts = [work.description, ...eds.map(e => e.description).filter(Boolean), ap && ap.description].filter(Boolean), reads = whoReads(all, pages, texts), forms = eds.map(e => String(e.physical_format || "").trim()).filter(Boolean);
  let summary = "", from = "";
  const ol = work.description ? [[work.description, "Open Library"]] : [], dry = /\[\d+\]|\b(is|was) (an?|the) [^.]*\b(novel|book)\b/i.test(plainText(work.description)), apl = ap ? [[ap.description, "Apple Books"]] : []; /* encyclopedia style goes last */
  for (const [t, n] of [...(dry ? [...apl, ...ol] : [...ol, ...apl]), ...eds.filter(e => e.description).map(e => [e.description, "Open Library"])]) { const s = shortStory(t); if (s && isEnglish(s)) { summary = s; from = n; break; } }
  return { ...got, title: ap && !book.title ? ap.trackName : title, author: author || (ap && ap.artistName) || (found && (found.author_name || []).join(", ")) || "", pages, categories: bookCats(all, pages, reads.who), age_group: reads.ages, illustrator: whoDrew(lines, reads.who === "kid" ? eds : [], ap && ap.description), edition: coverEdition(lines), format: forms.length && forms.every(f => /board/i.test(f)) ? "Board book" : "", summary, from };
}
/* when Open Library isn't sure, Apple Books may still know the book. These only become choices to tap */
async function appleGuess(lines) {
  const t = titleFromCover(lines); if (wordsIn(t).join("").length < 4) return [];
  const cw = coverWords(lines), top = lines.filter(l => l.conf > .7).sort((a, b) => b.size - a.size).slice(0, 4).map(l => l.text).join(" ");
  let r = await appleFetch(top); if (!r.length) r = await appleFetch(t);
  return r.map(b => { const o = { title: b.trackName, author_name: [b.artistName], subject: (b.genres || []).filter(g => g !== "Books"), pic: /^https:\/\/[\w-]+\.mzstatic\.com\//.test(b.artworkUrl60 || "") ? b.artworkUrl60 : "" }; return { ...o, m: scoreBook(o, cw) }; })
    .filter(b => b.m.cover >= .6 && b.m.strong >= 4).sort((a, b) => b.m.score - a.m.score).slice(0, 3);
}
/* fills the empty boxes of cards that are already matched, one by one in the background */
let filling = false;
async function fillOne(d) {
  const x = d.data, r = await bookDetails({ key: d.key, title: x.title, author: x.author, pages: x.pages, subjects: d.subjects }, d.lines);
  const put = (k, v) => { if (v && !String(x[k] ?? "").trim()) { x[k] = v; (d.auto ||= {})[k] = v; } };
  put("author", r.author); put("pages", r.pages); put("thickness", guessThick(Number(x.pages) || 0)); put("format", r.format);
  put("illustrator", r.illustrator); put("age_group", r.age_group); put("edition", r.edition); put("summary", r.summary);
  if (r.categories.length && (!(x.categories || []).length || (d.auto && JSON.stringify(x.categories) === JSON.stringify(d.auto.categories)))) { x.categories = r.categories; (d.auto ||= {}).categories = r.categories; }
  d.from = r.from; reprice(d); return r;
}
async function runFills() {
  if (filling) return; filling = true; let d;
  try {
    while ((d = drafts.find(x => x.fill === 2 && x.state === "ready") || drafts.find(x => x.fill && x.state === "ready"))) {
      const k = d.key, t = d.data.title; let r = null; try { r = await fillOne(d); } catch (err) { /* she can still save it as it is */ }
      if (d.key === k && d.data.title === t) { d.fill = 0; if (r && r.asked) d.filled = 1; }
      drawCard(d);
    }
  } finally { filling = false; }
}
/* "Fill in the empty boxes", for a title she typed herself or a book already on the shelf */
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-fillin]"); if (!b) return; const [d, root] = draftOf(b); if (!d) return;
  if (!String(d.data.title || "").trim()) return toast("Type the title first");
  const say = root.querySelector("[data-fillsay]"); b.disabled = true; if (say) say.textContent = "Looking it up...";
  const boxes = ["author", "illustrator", "age_group", "edition", "summary", "thickness", "format"], full = () => boxes.filter(k => String(d.data[k] ?? "").trim()).length + (d.data.categories || []).length, before = full();
  let r = null; try { r = await fillOne(d); } catch (err) { /* told below */ }
  d.more = true; const n = full() - before, msg = !r || !r.asked ? "Couldn't reach the free book lists. Please try again in a bit." : n ? "Filled in what I found. Please give it a quick look." : "The free book lists don't know more about this one.";
  if (d === window.__editDraft) { if (!document.contains(b)) return; d.redraw(); } else { if (document.activeElement) document.activeElement.blur(); drawCard(d); }
  const again = d === window.__editDraft ? $("edForm") : $("cardList") && $("cardList").querySelector(`.draft[data-id="${d.id}"]`), s2 = again && again.querySelector("[data-fillsay]"); if (s2) s2.textContent = msg; b.disabled = false;
});

/* --- hardcover or softcover? ---
   Every edition in Open Library has its own little cover picture, and many say what kind of book it is.
   The edition whose picture looks most like her photo decides; without a clear look-alike, the most common kind does. No AI: plain comparing of colors. */
const coverKind = f => { f = String(f || "").toLowerCase(); return /board/.test(f) ? "Board book" : /hard|library binding|cloth|tapa dura|gebunden/.test(f) ? "Hardcover" : /paper|soft|mass market|perfect|broch/.test(f) ? "Paperback" : ""; };
const LOOK_W = 20, LOOK_H = 30;
function lookOf(g, img, x, y, w, h) { /* a tiny version of the picture, evened out so light and shadow matter less */
  g.imageSmoothingQuality = "high"; g.drawImage(img, x, y, w, h, 0, 0, LOOK_W, LOOK_H); const p = g.getImageData(0, 0, LOOK_W, LOOK_H).data, n = LOOK_W * LOOK_H, o = new Float32Array(n * 3);
  for (let c = 0; c < 3; c++) { let m = 0, v = 0; for (let i = 0; i < n; i++) m += p[i * 4 + c]; m /= n; for (let i = 0; i < n; i++) { const d = p[i * 4 + c] - m; o[i * 3 + c] = d; v += d * d; } v = Math.sqrt(v) || 1; for (let i = 0; i < n; i++) o[i * 3 + c] /= v; }
  return o;
}
const alikeness = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s / 3; };
async function lookAlikes(blob, eds) {
  const list = eds.map(e => ({ c: (e.covers || []).find(n => n > 0), k: coverKind(e.physical_format), en: /eng/.test(JSON.stringify(e.languages || "")), y: Number((String(e.publish_date || "").match(/\d{4}/) || [0])[0]) })).filter(e => e.c && e.k).sort((a, b) => b.en - a.en || b.y - a.y).slice(0, 24);
  if (!list.length) return [];
  const sheet = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c.getContext("2d", { willReadFrequently: true }); }, g = sheet(LOOK_W, LOOK_H);
  const m = await createImageBitmap(blob), s = 400 / Math.max(m.width, m.height), W = Math.max(1, Math.round(m.width * s)), H = Math.max(1, Math.round(m.height * s)), ph = sheet(W, H); ph.drawImage(m, 0, 0, W, H); m.close();
  const cuts = []; /* the book can be a bit bigger, smaller or off the middle of the photo */
  for (const z of [.62, .7, .78, .86, .94, 1]) for (const ar of [.62, .68, .76, .88, 1.02, 1.25]) {
    const h = H * z; let w = h * ar; if (w > W * 1.08) continue; w = Math.min(w, W);
    for (const dx of [-.06, 0, .06]) for (const dy of [-.05, 0, .05]) { const x = (W - w) / 2 + dx * W, y = (H - h) / 2 + dy * H; if (x >= -2 && y >= -2 && x + w <= W + 2 && y + h <= H + 2) cuts.push(lookOf(g, ph.canvas, Math.max(0, x), Math.max(0, y), w, h)); }
  }
  if (!cuts.length) return [];
  return (await Promise.all(list.map(async e => {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 12000);
    try { const b = await createImageBitmap(await (await fetch(`https://covers.openlibrary.org/b/id/${Number(e.c)}-S.jpg`, { signal: ctl.signal })).blob()); return b.width < 20 ? null : { b, k: e.k }; } catch (err) { return null; } finally { clearTimeout(t); }
  }))).filter(Boolean).map(o => { const l = lookOf(g, o.b, 0, 0, o.b.width, o.b.height); return { k: o.k, s: Math.max(...cuts.map(c => alikeness(c, l))) }; });
}
async function guessCover(d, eds, board) {
  const said = (d.lines || []).filter(l => l.conf > .8).map(l => l.text).join(" ");
  if (/\bpaperbacks?\b|mass market|softcover/i.test(said)) return "Paperback"; if (/\bboard book\b/i.test(said)) return "Board book";
  const kinds = eds.map(e => coverKind(e.physical_format)).filter(Boolean), n = k => kinds.filter(x => x === k).length, all = { "Paperback": n("Paperback") * 1.5 + 1, "Hardcover": n("Hardcover"), "Board book": n("Board book") + (board ? 2 : 0) }, top = o => Object.keys(o).sort((a, b) => o[b] - o[a])[0];
  if (d.blob && kinds.length) try {
    const near = await lookAlikes(d.blob, eds), best = Math.max(0, ...near.map(x => x.s));
    if (best >= .6) { const sum = all["Paperback"] + all["Hardcover"] + all["Board book"], o = {}; Object.keys(all).forEach(k => o[k] = .4 * all[k] / sum); near.forEach(x => o[x.k] += Math.exp((x.s - best) * 40)); return top(o); }
  } catch (err) { /* no picture to compare: use the most common kind */ }
  return top(all);
}
/* boxes only show when her price guide uses them, or when they already hold something */
const guideUses = on => priceRules().some(r => r.on === on);
const showBox = (d, k) => String(d.data[k] ?? "").trim() !== "" || guideUses(k === "store_price" ? "store" : k);
/* a card nobody could look up still gets a sensible start */
function startGuess(d) { if (!String(d.data.format || "").trim()) { d.data.format = "Paperback"; d.data.format_guess = true; (d.auto ||= {}).format = "Paperback"; } if (guideUses("condition") && !d.data.condition) d.data.condition = "Good"; reprice(d); }
/* saving a title she typed: look the rest up first */
async function fillFirst(d) {
  if (d.fill) { d.fill = 2; runFills(); for (let n = 0; d.fill && n < 200; n++) await napFor(200); d.fill = 0; }
  else if (!d.filled && !d.tried) { d.tried = 1; try { const r = await fillOne(d); if (r && r.asked) d.filled = 1; } catch (err) { /* saved as it is */ } }
  startGuess(d);
}

function draftOf(){}

window.BD=bookDetails;window.SET=[{"title": "The Dragon's Apprentice", "author": "James Riley", "key": "", "lines": []}, {"title": "Sapiens", "author": "Yuval Noah Harari", "key": "", "lines": []}, {"title": "Wonder", "author": "R. J. Palacio", "key": "", "lines": []}, {"title": "Union Atlantic", "author": "Adam Haslett", "key": "", "lines": []}, {"title": "If I Were The Easter Bunny", "author": "Louise Gardner", "key": "", "lines": []}, {"title": "Charlotte's Web", "author": "E. B. White", "key": "", "lines": []}, {"title": "Dog Man", "author": "Dav Pilkey", "key": "", "lines": []}];window.AG=appleGuess;
window.LA=lookAlikes;window.GC=guessCover;window.CK=coverKind;