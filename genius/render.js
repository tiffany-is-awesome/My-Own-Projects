/* Resume & Blog Genius: turns saved data into a finished page.
   The editor's live preview and the public live link both use this file, so what people
   see while editing is exactly what visitors get.

   Safety: everything a person types is escaped before it becomes HTML, and links/images
   only allow http(s) (plus mailto/tel for links). Nothing typed can run as code. */
(function (root) {
  "use strict";

  /* ---------- small helpers ---------- */
  const esc = (v) => String(v == null ? "" : v)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const unesc = (v) => String(v).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
  const has = (v) => v != null && String(v).trim() !== "";
  const list = (v) => Array.isArray(v) ? v : [];

  /** A web address that is safe to put in href/src, or "" if it isn't. */
  function safeUrl(raw, { allowMail = false } = {}) {
    let u = String(raw || "").trim();
    if (!u) return "";
    if (allowMail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(u)) u = "mailto:" + u;
    if (/^www\./i.test(u) || /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(u)) u = "https://" + u;
    const ok = allowMail ? /^(https?:|mailto:|tel:)/i : /^https?:/i;
    if (!ok.test(u)) return "";
    try { if (/^https?:/i.test(u)) new URL(u); } catch (e) { return ""; }
    return u;
  }
  /** "https://www.harper.dev/" → "harper.dev" for display. */
  const prettyUrl = (u) => String(u || "").replace(/^(https?:\/\/)?(www\.)?/i, "").replace(/\/$/, "");
  const safeColor = (c, fallback) => /^#[0-9a-f]{6}$/i.test(String(c || "")) ? c : fallback;

  function fmtDate(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (isNaN(d)) return "";
    return d.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
  }
  function readingTime(text) {
    const words = String(text || "").trim().split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.round(words / 220)) + " min read";
  }

  /* ---------- a small, safe Markdown ----------
     Supports: # headings, **bold**, *italic*, `code`, [links](https://…), ![images](https://…),
     - bullet lists, 1. numbered lists, > quotes, ``` code blocks ```, --- lines, and blank-line paragraphs. */
  /** Links that stay inside the site: home, top, next, prev, about, blog, page:slug, post:slug, #section. */
  /** A page can look different from the rest of the site: its own accent, background, text color and heading font. */
  function pageLook(d, view) {
    const v = String(view || "");
    if (!v.startsWith("page:")) return d;
    const pg = list(d.pages).find((x) => "page:" + x.slug === v), L = pg && pg.look;
    if (!L || typeof L !== "object") return d;
    const ok = (c) => /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(String(c || ""));
    const st = Object.assign({}, d.style || {});
    if (ok(L.bg)) { st.bg = L.bg; delete st.bgPattern; delete st.bgImage; }
    if (ok(L.text)) st.text = L.text;
    else if (ok(L.bg)) { const h = L.bg.length === 4 ? L.bg.replace(/#(.)(.)(.)/, "#$1$1$2$2$3$3") : L.bg, n = parseInt(h.slice(1), 16);
      st.text = ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 140 ? "#1c1917" : "#f5f5f4"; }   // keep words readable on the new background
    if (L.headFont) st.headFont = String(L.headFont);
    return Object.assign({}, d, { style: st }, ok(L.accent) ? { accent: L.accent } : {});
  }
  function innerTarget(raw) {
    const t = String(raw || "").trim();
    return /^(home|top|next|prev|about|blog|(page|post):[a-z0-9][a-z0-9-]*|#[A-Za-z0-9_-]+)$/.test(t) ? t : "";
  }
  /** Every link in a site, for the link map and the checker.
   *  Returns { nodes:[{key,title,kind,draft}], links:[{from,src,kind,label,to,broken,draft,i}] }.
   *  from = node key ("home", "page:x", "post:x", "about") or "all" (buttons and stickers show on every page). */
  const MD_LINK_RE = /(!?)\[((?:!\[[^\]]*\]\([^)]*\)|[^\]])*)\]\(([^)\s]*)\)/g;
  /** Points the i-th Markdown link (counting pictures too, the same way linkGraph counts) at a new address. */
  function setMdLink(text, i, to) {
    let n = 0;
    return String(text || "").replace(MD_LINK_RE, (m, bang, label) => (n++ === i && !bang ? `[${label}](${to})` : m));
  }
  function linkGraph(d, posts, kind) {
    d = d || {}; posts = list(posts);
    const nodes = [{ key: "home", title: d.homeLabel || "Home", kind: "home" }];
    if (kind === "blog") nodes.push({ key: "about", title: "About the blogger", kind: "about" });
    if (kind === "resume" && d.blogLink && d.blogLink.id) nodes.push({ key: "blog", title: "My blog", kind: "blog" });
    list(d.pages).forEach((p) => { if (has(p.slug)) nodes.push({ key: "page:" + p.slug, title: p.title || "Untitled page", kind: "page", hidden: !has(p.title) }); });
    posts.forEach((p) => { if (has(p.slug)) nodes.push({ key: "post:" + p.slug, title: p.title || "Untitled post", kind: "post", draft: !p.published }); });
    const has_ = (to) => nodes.some((n) => n.key === to);
    const links = [];
    const add = (from, src, k, label, to, i) => {
      to = String(to || "").trim();
      const inner = innerTarget(to);
      let broken = !to, draft = false, ext = false;
      if (inner && /^(page|post|about|blog)/.test(inner)) { broken = !has_(inner); draft = !broken && nodes.find((n) => n.key === inner).draft; }
      else if (inner) broken = false;
      else if (to) { ext = true; broken = !safeUrl(to, { allowMail: true }); }
      links.push({ from, src, kind: k, label: label || "", to, broken, draft, ext, i });
    };
    list(d.buttons).forEach((b, i) => add("all", "button", "Button", b.label || "Button " + (i + 1), b.to, i));
    list(d.stickers).forEach((k, i) => { if (has(k.to)) add("all", "sticker", k.w ? "Ad" : "Sticker", k.w ? (k.title || "Sponsor ad") : k.alt || (k.img ? "Picture " : "Sticker ") + (i + 1), k.to, i); });
    const scan = (from, src, text) => {
      let n = 0;
      String(text || "").replace(MD_LINK_RE, (m, bang, label, url) => {
        if (!bang) add(from, src, label.indexOf("![") === 0 ? "Picture link" : "Text link", label.replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1 (picture)") || url, url, n);
        n++; return m;
      });
    };
    if (kind === "blog") scan("about", "about", d.about);
    else { scan("home", "summary", d.summary); scan("home", "highlights", d.highlights); list(d.custom).forEach((c, i) => scan("home", "custom:" + i, c.body)); }
    list(d.pages).forEach((p, i) => scan("page:" + p.slug, "page:" + i, p.body));
    posts.forEach((p) => scan("post:" + p.slug, "post:" + p.id, p.body));
    return { nodes, links };
  }
  function inline(text) {
    let s = esc(text);
    const codes = [];
    s = s.replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return "\u0000" + (codes.length - 1) + "\u0000"; });
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, url) => {
      const u = safeUrl(unesc(url));
      return u ? `<img src="${esc(u)}" alt="${alt}" loading="lazy">` : m;
    });
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, url) => {
      const t = innerTarget(unesc(url));
      if (t) return t.charAt(0) === "#" ? `<a href="${esc(t)}">${label}</a>` : `<a href="#g:${esc(t)}">${label}</a>`;
      const u = safeUrl(unesc(url), { allowMail: true });
      return u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${label}</a>` : m;
    });
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/~~([^~]+)~~/g, "<s>$1</s>").replace(/==([^=]+)==/g, "<mark>$1</mark>").replace(/\+\+([^+]+)\+\+/g, "<u>$1</u>");
    s = s.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
    s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[+i]}</code>`);
    return s;
  }
  /** Notes to self never publish: %% anything %% (even across lines) and lines starting with "// ". */
  function stripNotes(src) {
    return String(src || "").replace(/\r\n?/g, "\n").replace(/%%[\s\S]*?%%/g, "").split("\n").filter((l) => !/^\s*\/\/\s/.test(l)).join("\n");
  }
  function plainText(t, n) { return plainText_(stripNotes(t), n); }
  function markdown(src) {
    src = stripNotes(src);
    // footnotes: [^1]: text lines become a list at the end; [^1] in text becomes a small linked number
    const notes = [];
    src = src.replace(/^\[\^([\w-]{1,20})\]:\s*(.+)$/gm, (m, k, t) => { notes.push([k, t]); return ""; });
    const lines = src.split("\n");
    const out = [], heads = [];
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (/^```/.test(line)) {
        const buf = []; i++;
        while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
        i++; out.push(`<pre><code>${esc(buf.join("\n"))}</code></pre>`); continue;
      }
      if (!line.trim()) { i++; continue; }
      let m;
      // One-time effects when the post opens (blogs only; resumes don't load their styles)
      if ((m = line.match(/^::(confetti|curtain)\s*(#[0-9a-fA-F]{6})?\s*$/))) { out.push(effect(m[1], m[2])); i++; continue; }
      // Surprise blocks: :::scroll #hex Title / :::note / :::book, then the message, then :::
      if ((m = line.match(/^:::(scroll|note|book|letter)\b\s*(#[0-9a-fA-F]{6})?\s*(.*)$/))) {
        const buf = []; i++;
        while (i < lines.length && !/^:::\s*$/.test(lines[i])) buf.push(lines[i++]);
        i++; out.push(fxBlock(m[1], m[2], m[3], buf.join("\n"))); continue;
      }
      if (/^\s*\[toc\]\s*$/i.test(line)) { out.push("\u0001TOC\u0001"); i++; continue; }
      if ((m = line.match(/^(#{1,3})\s+(.*)$/))) { const n = m[1].length + 1, id = "h-" + (slugify(m[2], 50) || heads.length); heads.push([n, id, m[2]]); out.push(`<h${n} id="${id}">${inline(m[2])}</h${n}>`); i++; continue; }
      if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { out.push("<hr>"); i++; continue; }
      if (/^\s*>/.test(line)) {
        const buf = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) buf.push(lines[i++].replace(/^\s*>\s?/, ""));
        out.push(`<blockquote>${inline(buf.join(" "))}</blockquote>`); continue;
      }
      if (/^\s*[-*]\s+/.test(line)) {
        const buf = [];
        while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) buf.push(`<li>${inline(lines[i++].replace(/^\s*[-*]\s+/, ""))}</li>`);
        out.push(`<ul>${buf.join("")}</ul>`); continue;
      }
      if (/^\s*\d+[.)]\s+/.test(line)) {
        const buf = [];
        while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) buf.push(`<li>${inline(lines[i++].replace(/^\s*\d+[.)]\s+/, ""))}</li>`);
        out.push(`<ol>${buf.join("")}</ol>`); continue;
      }
      const buf = [];
      while (i < lines.length && lines[i].trim() && !/^(#{1,3}\s|```|::|\s*>|\s*[-*]\s+|\s*\d+[.)]\s+|\s*(-{3,}|\*{3,})\s*$)/.test(lines[i])) buf.push(lines[i++]);
      out.push(`<p>${buf.map(inline).join("<br>")}</p>`);
    }
    let html = out.join("\n");
    const toc = heads.length ? `<nav class="g-toc"><b>In this post</b><ol>${heads.map(([n, id, t]) => `<li class="l${n}"><a href="#${id}">${inline(t)}</a></li>`).join("")}</ol></nav>` : "";
    html = html.replace("\u0001TOC\u0001", toc).replace(/\u0001TOC\u0001/g, "");
    if (notes.length) {
      const keys = notes.map((x) => x[0]);
      html = html.replace(/\[\^([\w-]{1,20})\]/g, (m, k) => keys.includes(k) ? `<sup class="g-fn"><a href="#fn-${esc(k)}" id="fr-${esc(k)}">${keys.indexOf(k) + 1}</a></sup>` : m);
      html += `<ol class="g-fns">${notes.map(([k, t]) => `<li id="fn-${esc(k)}">${inline(t)} <a href="#fr-${esc(k)}" aria-label="Back to the text">↩</a></li>`).join("")}</ol>`;
    }
    return html;
  }
  /** Tap-to-reveal blocks. Pure HTML + CSS (details/summary), so they work everywhere, even with scripts off, and with a keyboard. */
  const FX_HINT = { scroll: "Tap to unroll", note: "Tap to read", book: "Tap to open", letter: "Tap to open" };
  function fxBlock(kind, color, title, body) {
    const c = color && /^#[0-9a-f]{6}$/i.test(color) ? ` style="--fx:${color}"` : "";
    const t = inline(title || ({ scroll: "A message for you", note: "Psst…", book: "A little story", letter: "A letter for you" })[kind]);
    const msg = markdown(body);
    if (kind === "note") return `<details class="g-fx fx-note"${c}><summary><span class="fx-t">${t}</span><span class="fx-msg">${msg}</span><span class="fx-h">${FX_HINT.note}</span></summary></details>`;
    return `<details class="g-fx fx-${kind}"${c}><summary><span class="fx-t">${t}</span><span class="fx-h">${FX_HINT[kind]}</span></summary><div class="fx-body">${msg}</div></details>`;
  }
  function effect(kind, color) {
    const c = color && /^#[0-9a-f]{6}$/i.test(color) ? color : "";
    if (kind === "curtain") return `<div class="g-eff g-curtain" aria-hidden="true"${c ? ` style="--cur:${c}"` : ""}><i></i><i></i></div>`;
    const cols = c ? [c, "#ffffff", c, "#f4c542"] : ["#e4572e", "#f4c542", "#29a19c", "#6c5ce7", "#ff8fab", "#4dabf7"];
    let h = "";
    for (let k = 0; k < 46; k++) {
      const x = (k * 37) % 100, d = ((k * 53) % 90) / 100, r = (k * 71) % 360, dx = Math.round((r - 180) / 6), w = 6 + (k % 4) * 2, dur = 2.2 + ((k * 13) % 12) / 10;
      h += `<i style="--x:${x}%;--d:${d}s;--r:${r}deg;--dx:${dx}px;--w:${w}px;--t:${dur}s;--c:${cols[k % cols.length]}"></i>`;
    }
    return `<div class="g-eff g-confetti" aria-hidden="true">${h}</div>`;
  }
  const EFF_CSS = `.g-eff{position:fixed;inset:0;pointer-events:none;z-index:2147483600;overflow:hidden}
.g-confetti i{position:absolute;top:-20px;left:var(--x);width:var(--w);height:calc(var(--w)*1.6);background:var(--c);border-radius:2px;opacity:0;
  animation:eff-fall var(--t) cubic-bezier(.25,.6,.4,1) var(--d) 1 both}
.g-confetti i:nth-child(3n){border-radius:50%;height:var(--w)}
@keyframes eff-fall{0%{opacity:1;transform:translate3d(0,0,0) rotate(var(--r))}85%{opacity:1}100%{opacity:0;transform:translate3d(var(--dx),108vh,0) rotate(calc(var(--r) + 540deg))}}
.g-curtain{--cur:#7a1f2b;animation:eff-gone 0s linear 2.4s both}
.g-curtain i{position:absolute;top:0;bottom:0;width:51%;background:var(--cur);box-shadow:inset 18px 0 0 rgba(0,0,0,.12),inset 46px 0 0 rgba(255,255,255,.05),inset 70px 0 0 rgba(0,0,0,.1),inset 110px 0 0 rgba(255,255,255,.04),inset 150px 0 0 rgba(0,0,0,.08);
  animation:eff-open 1.6s cubic-bezier(.65,0,.2,1) .5s both}
.g-curtain i:first-child{left:0;transform-origin:left}.g-curtain i:last-child{right:0;--dir:1;transform-origin:right}
@keyframes eff-open{from{transform:translateX(0) scaleX(1)}to{transform:translateX(calc(var(--dir,-1) * 100%)) scaleX(.6)}}
@keyframes eff-gone{to{visibility:hidden}}
@media (prefers-reduced-motion:reduce){.g-eff{display:none}}
@media print{.g-eff{display:none}}`;
  const FX_CSS = `.g-toc{margin:18px 0 26px;padding:14px 18px;border-left:3px solid currentColor;background:rgba(127,127,127,.07);border-radius:0 10px 10px 0}.g-toc b{display:block;font-size:12px;letter-spacing:.12em;text-transform:uppercase;margin-bottom:6px;opacity:.75}.g-toc ol{margin:0;padding-left:18px}.g-toc li{margin:3px 0}.g-toc li.l4{margin-left:14px;font-size:.95em}.g-toc a{text-decoration:none}.g-toc a:hover{text-decoration:underline}
.g-fn a{text-decoration:none;font-weight:600;padding:0 1px}.g-fns{margin-top:34px;padding-top:14px;border-top:1px solid rgba(127,127,127,.3);font-size:.9em;opacity:.9}.g-fns a{text-decoration:none}
pre code{white-space:pre;tab-size:2}pre{overflow:auto}
.g-related{margin:40px 0 10px}.g-related h2{font-size:13px;letter-spacing:.14em;text-transform:uppercase;margin:0 0 12px;opacity:.8}.g-related ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}.g-related a{display:block;padding:12px 14px;border:1px solid rgba(127,127,127,.28);border-radius:10px;text-decoration:none;color:inherit}.g-related a:hover{border-color:currentColor}.g-related small{display:block;opacity:.6;margin-top:4px}
.g-fx{--fx:#d9b26a;margin:28px auto;max-width:560px;text-align:center}
.g-fx summary{list-style:none;cursor:pointer;position:relative;-webkit-tap-highlight-color:transparent}.g-fx summary::-webkit-details-marker{display:none}
.g-fx summary:focus-visible{outline:2px dashed currentColor;outline-offset:6px}
.g-fx .fx-t{font-weight:700;font-size:1.1em;display:block}.g-fx .fx-h{display:block;font-size:.78em;opacity:.65;margin-top:4px;letter-spacing:.03em}
.g-fx[open] .fx-h{display:none}
.g-fx .fx-body{text-align:left}
.fx-scroll summary{margin:0 auto;width:min(92%,460px);padding:16px 20px;border-radius:999px;color:#3b2a12;background:color-mix(in srgb,var(--fx) 55%,#fff7e6);
  box-shadow:inset 0 -6px 0 color-mix(in srgb,var(--fx) 70%,#000 0%),0 6px 14px rgba(0,0,0,.12);transition:transform .25s}
.fx-scroll summary:hover{transform:translateY(-2px)}
.fx-scroll .fx-body{width:min(86%,430px);margin:-6px auto 0;padding:22px 26px 26px;color:#3b2a12;background:#fdf6e4;border-left:3px solid color-mix(in srgb,var(--fx) 60%,#fff);border-right:3px solid color-mix(in srgb,var(--fx) 60%,#fff);
  border-bottom:12px solid color-mix(in srgb,var(--fx) 55%,#fff7e6);border-radius:0 0 18px 18px;transform-origin:top;animation:fx-unroll .9s cubic-bezier(.2,.8,.2,1) both;box-shadow:0 10px 24px rgba(0,0,0,.1)}
@keyframes fx-unroll{from{clip-path:inset(0 0 100% 0);transform:translateY(-6px)}to{clip-path:inset(0 0 0 0);transform:none}}
.fx-note summary{display:inline-block;width:200px;min-height:170px;padding:22px 18px;color:#2b2510;background:var(--fx);background:color-mix(in srgb,var(--fx) 45%,#fff3a8);
  transform:rotate(-3deg);box-shadow:0 12px 18px -8px rgba(0,0,0,.35);text-align:left;transition:transform .3s cubic-bezier(.2,.8,.2,1.2)}
.fx-note summary::before{content:"";position:absolute;top:-10px;left:50%;width:70px;height:20px;margin-left:-35px;background:rgba(255,255,255,.55);transform:rotate(2deg)}
.fx-note summary:hover{transform:rotate(0) scale(1.04)}
.fx-note .fx-msg{display:none}
.fx-note[open] summary{position:fixed;z-index:2147483000;left:50%;top:50%;width:min(86vw,440px);min-height:0;max-height:80vh;overflow:auto;padding:34px 30px;font-size:1.15em;
  transform:translate(-50%,-50%) rotate(-1deg);box-shadow:0 0 0 100vmax rgba(20,18,12,.45),0 30px 60px rgba(0,0,0,.35);animation:fx-pop .45s cubic-bezier(.2,.8,.2,1.25) both}
.fx-note[open] .fx-msg{display:block;margin-top:10px}.fx-note[open] .fx-msg p{margin:.4em 0}
.fx-note[open] summary::after{content:"Tap the note to close";display:block;font-size:.7em;opacity:.6;margin-top:14px}
@keyframes fx-pop{from{transform:translate(-50%,-50%) rotate(-6deg) scale(.4);opacity:0}to{transform:translate(-50%,-50%) rotate(-1deg) scale(1);opacity:1}}
.fx-book{perspective:1200px}
.fx-book summary{margin:0 auto;width:190px;height:250px;display:flex;flex-direction:column;justify-content:center;padding:18px;color:#fff;border-radius:4px 12px 12px 4px;
  background:var(--fx);background:color-mix(in srgb,var(--fx) 85%,#000);box-shadow:inset 10px 0 0 rgba(0,0,0,.18),inset 13px 0 0 rgba(255,255,255,.15),8px 10px 0 rgba(0,0,0,.12);
  transform-origin:left center;transition:transform .6s cubic-bezier(.3,.7,.2,1)}
.fx-book summary:hover{transform:rotateY(-14deg)}
.fx-book[open] summary{width:100%;max-width:560px;height:auto;padding:10px 16px;border-radius:8px;transform:none;flex-direction:row;justify-content:center;gap:8px}
.fx-book .fx-body{margin:12px auto 0;padding:26px 30px;background:#fffdf7;color:#2a261d;border-radius:4px 10px 10px 4px;box-shadow:inset 18px 0 22px -18px rgba(0,0,0,.35),0 12px 26px rgba(0,0,0,.12);
  font-family:Georgia,serif;line-height:1.7;transform-origin:left center;animation:fx-open .9s cubic-bezier(.2,.8,.2,1) both}
@keyframes fx-open{from{transform:perspective(1200px) rotateY(-80deg);opacity:0}to{transform:none;opacity:1}}
.fx-letter summary{margin:0 auto;width:250px;height:160px;display:flex;flex-direction:column;justify-content:flex-end;padding:16px;color:#3b2a12;border-radius:6px;
  background:color-mix(in srgb,var(--fx) 30%,#fbf3e3);box-shadow:0 8px 18px rgba(0,0,0,.14);overflow:hidden;transition:transform .25s}
.fx-letter summary::before{content:"";position:absolute;left:0;right:0;top:0;height:95px;background:color-mix(in srgb,var(--fx) 55%,#fbf3e3);clip-path:polygon(0 0,100% 0,50% 100%);transform-origin:top;transition:transform .5s}
.fx-letter summary:hover{transform:translateY(-3px)}
.fx-letter[open] summary::before{transform:scaleY(-1)}
.fx-letter .fx-body{width:min(90%,420px);margin:-30px auto 0;padding:24px 26px;background:#fff;color:#2a261d;border-radius:4px;box-shadow:0 10px 24px rgba(0,0,0,.12);animation:fx-slide .8s cubic-bezier(.2,.8,.2,1) .15s both}
@keyframes fx-slide{from{transform:translateY(40px);opacity:0}to{transform:none;opacity:1}}
.g-fx p::first-letter{float:none!important;font:inherit!important;color:inherit!important;margin:0!important;padding:0!important;initial-letter:normal!important}
@media (prefers-reduced-motion:reduce){.g-fx *{animation:none!important;transition:none!important}}
@media print{.g-fx .fx-h{display:none}.g-fx .fx-body,.fx-note .fx-msg{display:block!important}}`;
  /** Plain text from Markdown, for excerpts. */
  function plainText_(src, max = 180) {
    const t = String(src || "").replace(/^::.*$/gm, " ").replace(/```[\s\S]*?```/g, " ").replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/~~|==|\+\+/g, "").replace(/[#>*`_-]+/g, " ").replace(/\s+/g, " ").trim();
    return t.length > max ? t.slice(0, max).replace(/\s+\S*$/, "") + "…" : t;
  }

  /* ---------- fonts ---------- */
  const FONTS = "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Fraunces:opsz,wght@9..144,500;9..144,700&family=Lora:ital,wght@0,400;0,600;1,400&family=Space+Grotesk:wght@500;700&display=swap";
  /** Fonts people can pick. g = the Google Fonts name and weights; fb = fallback. Built-ins are already in FONTS. */
  const FONT_CHOICES = [
    { id: "inter", name: "Inter", g: "", fb: "system-ui,sans-serif", kind: "Clean" },
    { id: "poppins", name: "Poppins", g: "Poppins:wght@400;600;700", fb: "sans-serif", kind: "Clean" },
    { id: "montserrat", name: "Montserrat", g: "Montserrat:wght@400;600;700", fb: "sans-serif", kind: "Clean" },
    { id: "lato", name: "Lato", g: "Lato:wght@400;700", fb: "sans-serif", kind: "Clean" },
    { id: "open-sans", name: "Open Sans", g: "Open+Sans:wght@400;600;700", fb: "sans-serif", kind: "Clean" },
    { id: "nunito", name: "Nunito", g: "Nunito:wght@400;600;800", fb: "sans-serif", kind: "Friendly" },
    { id: "raleway", name: "Raleway", g: "Raleway:wght@400;600;700", fb: "sans-serif", kind: "Clean" },
    { id: "work-sans", name: "Work Sans", g: "Work+Sans:wght@400;600;700", fb: "sans-serif", kind: "Clean" },
    { id: "space-grotesk", name: "Space Grotesk", g: "", fb: "sans-serif", kind: "Modern" },
    { id: "josefin", name: "Josefin Sans", g: "Josefin+Sans:wght@400;600;700", fb: "sans-serif", kind: "Modern" },
    { id: "bebas", name: "Bebas Neue", g: "Bebas+Neue", fb: "Impact,sans-serif", kind: "Display" },
    { id: "abril", name: "Abril Fatface", g: "Abril+Fatface", fb: "Georgia,serif", kind: "Display" },
    { id: "playfair", name: "Playfair Display", g: "Playfair+Display:ital,wght@0,500;0,700;1,500", fb: "Georgia,serif", kind: "Elegant" },
    { id: "lora", name: "Lora", g: "", fb: "Georgia,serif", kind: "Elegant" },
    { id: "merriweather", name: "Merriweather", g: "Merriweather:wght@400;700", fb: "Georgia,serif", kind: "Elegant" },
    { id: "fraunces", name: "Fraunces", g: "", fb: "Georgia,serif", kind: "Elegant" },
    { id: "dm-serif", name: "DM Serif Display", g: "DM+Serif+Display", fb: "Georgia,serif", kind: "Elegant" },
    { id: "roboto-slab", name: "Roboto Slab", g: "Roboto+Slab:wght@400;700", fb: "Georgia,serif", kind: "Sturdy" },
    { id: "space-mono", name: "Space Mono", g: "Space+Mono:wght@400;700", fb: "monospace", kind: "Techy" },
    { id: "pacifico", name: "Pacifico", g: "Pacifico", fb: "cursive", kind: "Fun" },
    { id: "caveat", name: "Caveat", g: "Caveat:wght@500;700", fb: "cursive", kind: "Handwritten" },
    { id: "dancing", name: "Dancing Script", g: "Dancing+Script:wght@500;700", fb: "cursive", kind: "Handwritten" },
    { id: "fredoka", name: "Fredoka", g: "Fredoka:wght@400;600", fb: "sans-serif", kind: "Fun" },
  ];
  const fontById = (id) => FONT_CHOICES.find((f) => f.id === id);
  const fontStack = (id) => { const f = fontById(id); return f ? `'${f.name}',${f.fb}` : ""; };
  /** Google Fonts address with the built-ins plus any extra fonts this page uses. */
  function fontsUrl(ids) {
    const extra = [...new Set(ids.filter(Boolean))].map(fontById).filter((f) => f && f.g).map((f) => "&family=" + f.g);
    return extra.length ? FONTS.replace("&display=swap", extra.join("") + "&display=swap") : FONTS;
  }
  /** An image address that is safe: an http(s) link, or a small photo uploaded from the device (data: URL). */
  function safeImg(raw) {
    const s = String(raw || "").trim();
    if (/^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i.test(s) && s.length < 300000) return s;
    return safeUrl(s);
  }

  /* ---------- design options shared by every template ---------- */
  const PHOTO_SHAPES = [
    { id: "", name: "Template" }, { id: "circle", name: "Circle", css: "border-radius:50%" },
    { id: "rounded", name: "Rounded", css: "border-radius:18%" }, { id: "square", name: "Square", css: "border-radius:0" },
    { id: "arch", name: "Arch", css: "border-radius:999px 999px 14px 14px" },
    { id: "blob", name: "Blob", css: "border-radius:42% 58% 63% 37% / 41% 44% 56% 59%" },
    { id: "hexagon", name: "Hexagon", css: "border-radius:0;clip-path:polygon(25% 4%,75% 4%,100% 50%,75% 96%,25% 96%,0 50%)" },
  ];
  const PHOTO_FRAMES = [
    { id: "", name: "Template" }, { id: "none", name: "None", css: () => "border:0;box-shadow:none;padding:0" },
    { id: "thin", name: "Thin line", css: (a) => `border:2px solid ${a};padding:0` },
    { id: "thick", name: "Thick", css: (a) => `border:7px solid ${a};padding:0` },
    { id: "double", name: "Double", css: (a) => `border:7px double ${a};padding:0` },
    { id: "ring", name: "Halo", css: (a) => `border:4px solid #fff;box-shadow:0 0 0 4px ${a};padding:0` },
    { id: "shadow", name: "Shadow", css: () => "border:0;box-shadow:0 12px 30px rgba(0,0,0,.28);padding:0" },
    { id: "polaroid", name: "Polaroid", css: () => "border:0;background:#fff;padding:8px 8px 28px;box-shadow:0 6px 20px rgba(0,0,0,.22);transform:rotate(-3deg)" },
  ];
  const PHOTO_SIZES = { s: 88, m: 120, l: 160, xl: 200 };
  /** Ready-made looks: one click sets fonts and colors together. */
  const STYLE_KITS = [
    { id: "sunset", name: "Sunset", accent: "#e8590c", bg: "#fff8f0", text: "#3b2414", headFont: "playfair", bodyFont: "lato" },
    { id: "ocean", name: "Ocean", accent: "#0e7490", bg: "#f0fbfd", text: "#0b2a33", headFont: "montserrat", bodyFont: "open-sans" },
    { id: "forest", name: "Forest", accent: "#2f6f3e", bg: "#f5f8f1", text: "#1d2a1f", headFont: "merriweather", bodyFont: "lato" },
    { id: "midnight", name: "Midnight", accent: "#a78bfa", bg: "#111827", text: "#e5e7eb", headFont: "space-grotesk", bodyFont: "inter" },
    { id: "candy", name: "Candy", accent: "#db2777", bg: "#fff5fa", text: "#3a1730", headFont: "fredoka", bodyFont: "nunito" },
    { id: "mono", name: "Mono", accent: "#111111", bg: "#ffffff", text: "#111111", headFont: "space-mono", bodyFont: "work-sans" },
    { id: "royal", name: "Royal", accent: "#b08d3c", bg: "#fbf9f4", text: "#1b2340", headFont: "dm-serif", bodyFont: "raleway" },
    { id: "coffee", name: "Coffee", accent: "#7c4a2d", bg: "#f7f1ea", text: "#2d2018", headFont: "roboto-slab", bodyFont: "lora" },
    { id: "sky", name: "Sky", accent: "#2563eb", bg: "#f5f9ff", text: "#13213b", headFont: "poppins", bodyFont: "inter" },
    { id: "notebook", name: "Notebook", accent: "#1d4ed8", bg: "#fffef6", text: "#262626", headFont: "caveat", bodyFont: "nunito" },
  ];

  /** Extra CSS from the person's own choices (fonts, colors, photo, buttons, menu). Goes after the template's CSS. */
  function styleCss(d, kind, a, t) {
    const st = d.style || {};
    let c = `
${buttonCss(st, a)}
.g-nav{display:flex;flex-wrap:wrap;gap:4px 6px;align-items:center}
.g-nav a{padding:7px 14px;border-radius:99px;text-decoration:none;font-weight:600;font-size:14px;opacity:.8}
.g-nav a:hover{opacity:1;background:rgba(127,127,127,.12)}
.g-nav a.on{opacity:1;background:${a};color:#fff}
.g-page .content{font-size:16px;line-height:1.7}
.g-page .content img{max-width:100%;height:auto;border-radius:10px}
.g-page .content h2,.g-page .content h3{margin:1.4em 0 .4em}
.g-page .content blockquote{margin:1.2em 0;padding:2px 0 2px 16px;border-left:4px solid ${a};font-style:italic}
.g-custom .content p{margin:0 0 8px}.g-custom .content ul{margin:4px 0;padding-left:18px}
.g-page .content h4{font-size:19px;margin:1.3em 0 .3em}
.g-posts{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}
.g-post{display:flex;flex-direction:column;gap:4px;padding:14px;border-radius:12px;border:1px solid rgba(127,127,127,.22);text-decoration:none;color:inherit;transition:transform .12s,box-shadow .12s}
.g-post:hover{transform:translateY(-2px);box-shadow:0 8px 22px rgba(0,0,0,.08)}
.g-post img{width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:8px;margin-bottom:4px}
.g-post b{font-size:15.5px;line-height:1.3}.g-post span{font-size:13.5px;opacity:.75}.g-post .g-post-date{font-size:12px;opacity:.6}
.chips a.proof{padding:4px 10px;border-radius:99px;font-size:13px;background:${a}1f;color:${a};text-decoration:none;font-weight:600}
.chips a.proof:hover{background:${a};color:#fff}
.r-modern aside .chips a.proof{background:rgba(255,255,255,.28);color:#fff}
.g-profile{text-align:center;padding:10px 0 20px}.g-profile .photo{width:140px;height:140px;border-radius:50%;object-fit:cover;margin:0 auto 14px;display:block}
.g-profile h1{margin:0 0 4px}.g-profile .about-text{max-width:560px;margin:14px auto 0;font-size:17px}`;
    if (kind === "resume") c += `
.g-navbar{max-width:860px;margin:22px auto -14px;padding:0 6px}
.g-navbar .g-nav a{background:rgba(255,255,255,.7)}.g-navbar .g-nav a.on{background:${a}}
.r-modern aside .g-btn,.r-bold header .g-btn{background:#fff;color:${a};border-color:#fff}
.r-modern aside .g-btn.outline,.r-bold header .g-btn.outline{background:transparent;color:#fff}
.r-classic .g-btns{justify-content:center}
.g-page .g-page-in{padding:52px 60px}.g-page h1.g-title{font-size:36px;color:${a};margin:0 0 18px}
@media (max-width:640px){.g-page .g-page-in{padding:30px 22px}}`;
    else c += `
.site-head .g-nav{margin-top:16px}${t.layout !== "clean" ? ".site-head .g-nav,.site-head .g-btns{justify-content:center}" : ""}
.g-page h1.g-title{margin:0 0 10px}`;
    const hf = fontStack(st.headFont), bf = fontStack(st.bodyFont);
    if (bf) c += `body,.page,.content,.post-list p,.summary,.details,.tagline{font-family:${bf}!important}`;
    if (hf) c += `h1,h2,h3,.site-name,.post-list h2,.summary-quote,.r-bold .summary{font-family:${hf}!important}`;
    const okc = (x) => /^#[0-9a-f]{6}$/i.test(String(x || ""));
    if (okc(st.bg)) c += kind === "resume"
      ? `.page{background:${st.bg}!important}.chips span{background:rgba(127,127,127,.14)!important}`
      : `body{background:${st.bg}!important}.post-list li,.about{background:rgba(127,127,127,.08)!important;box-shadow:none!important}.post-list li{border-color:rgba(127,127,127,.2)!important}`;
    // Layout & spacing: one setting updates every section the same way.
    if (kind === "resume") {
      if (st.density === "compact") c += `.page section{margin-top:14px!important}.r-minimal section{padding:12px 0!important}.item{margin-bottom:10px!important}.item li{margin:1px 0!important}.r-classic,.r-minimal{padding-top:36px!important;padding-bottom:36px!important}.r-classic header{margin-bottom:14px!important;padding-bottom:12px!important}.r-minimal header{margin-bottom:22px!important}`;
      if (st.density === "airy") c += `.page section{margin-top:40px!important}.r-minimal section{padding:34px 0!important}.item{margin-bottom:28px!important}.item li{margin:6px 0!important}`;
      if (st.width === "narrow") c += `.page{max-width:720px!important}`;
      if (st.width === "wide") c += `.page{max-width:1040px!important}`;
      if (st.textSize === "s") c += `.page{font-size:13.5px}.page .item h3{font-size:15px}.page .summary{font-size:14.5px!important}.page li{font-size:13.5px}`;
      if (st.textSize === "l") c += `.page{font-size:16.5px}.page .item h3{font-size:17.5px}.page li{font-size:16px}`;
    } else {
      if (st.density === "compact") c += `.post-list li{padding-top:12px!important;padding-bottom:12px!important}.post-list{gap:14px!important}.site-head{padding-top:28px!important;padding-bottom:20px!important;margin-bottom:20px!important}`;
      if (st.density === "airy") c += `.post-list li{padding-top:36px!important;padding-bottom:36px!important}.post-list{gap:40px!important}.content p{margin:0 0 1.3em}`;
      if (st.width === "narrow") c += `.wrap{max-width:640px!important}`;
      if (st.width === "wide") c += `.wrap{max-width:1180px!important}`;
      if (st.textSize === "s") c += `.content{font-size:16px!important}.post-list p{font-size:14px!important}`;
      if (st.textSize === "l") c += `.content{font-size:20.5px!important;line-height:1.75!important}.post-list p{font-size:17px!important}`;
    }
    if (okc(st.text)) c += kind === "resume"
      ? `.page:not(.r-modern),.r-modern main{color:${st.text}!important}.page .at,.page .when,.page .where,.page .details,.r-classic .summary,.r-minimal .summary,.r-bold .summary{color:inherit!important}.page .when,.page .where{opacity:.75}`
      : `body{color:${st.text}!important}.post-list p,.post-list h2 a{color:inherit!important}`;
    const shape = PHOTO_SHAPES.find((x) => x.id === st.photoShape), frame = PHOTO_FRAMES.find((x) => x.id === st.photoFrame);
    let ph = "";
    if (shape && shape.css) ph += shape.css + ";";
    if (frame && frame.css) ph += frame.css(a) + ";";
    if (PHOTO_SIZES[st.photoSize]) ph += `width:${PHOTO_SIZES[st.photoSize]}px;height:${PHOTO_SIZES[st.photoSize]}px;`;
    if (Array.isArray(st.photoFocus) && st.photoFocus.length === 2) { const [fx, fy] = st.photoFocus.map((n) => Math.min(100, Math.max(0, +n || 0))); ph += `object-position:${fx}% ${fy}%;`; }
    if (ph) c += `.photo{${ph.replace(/;/g, "!important;")}}`;
    return c;
  }

  /* ---------- icons for buttons (simple line drawings, drawn for this app) ---------- */
  const ICONS = {
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5M5 21h14"/>',
    file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>',
    link: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1"/><path d="M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
    arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    home: '<path d="M3 11 12 4l9 7M5 10v10h14V10"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>',
    play: '<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4z"/>',
    music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
    code: '<path d="m8 7-5 5 5 5m8-10 5 5-5 5"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4"/>',
    pin: '<path d="M12 21s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>',
    star: '<path d="m12 3 2.8 5.8 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.3l1-6.2L3 9.7l6.2-.9z"/>',
    heart: '<path d="M12 20s-7-4.4-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.6-9 9-9 9z"/>',
    sparkle: '<path d="M12 3v4m0 10v4M3 12h4m10 0h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
    cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l3 12h11l2-8H6"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16 10"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 5 5"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="m21 16-5-5-9 9"/>',
    send: '<path d="M21 3 10 14M21 3l-7 18-4-7-7-4z"/>',
    quote: '<path d="M10 7H6.5A1.5 1.5 0 0 0 5 8.5V12h4v5H5M19 7h-3.5A1.5 1.5 0 0 0 14 8.5V12h4v5h-4"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    cap: '<path d="M2 9.5 12 5l10 4.5L12 14z"/><path d="M6 11.5v4c1.6 1.5 3.7 2 6 2s4.4-.5 6-2v-4M22 9.5v5"/>',
    laptop: '<rect x="5" y="5" width="14" height="10" rx="1.5"/><path d="M2 19h20l-2-4H4z"/>',
    award: '<circle cx="12" cy="9" r="5.5"/><path d="m8.5 13.5-1.5 7.5 5-2.5 5 2.5-1.5-7.5"/>',
    coffee: '<path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5V6M12 3.5V6"/>',
    plane: '<path d="M3 13.5 21 6l-4.5 14-4-5.5z"/><path d="m12.5 14.5 8.5-8.5"/>',
    leaf: '<path d="M5 19c0-8.5 5-14 15-14 0 10-5.5 15-14 15"/><path d="m5 19 7-7"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    bolt: '<path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12z"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    chart: '<path d="M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6"/>',
    users: '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20c.8-3.5 3.3-5.5 6.5-5.5s5.7 2 6.5 5.5"/><path d="M15.5 5.2a3.5 3.5 0 0 1 0 6.6M18 14.8c1.8.7 3 2.5 3.5 5.2"/>',
    building: '<path d="M5 21V4h9v17M14 9h5v12M3 21h18M8 8h3M8 12h3M8 16h3"/>',
    tool: '<path d="M14.5 4a4.5 4.5 0 0 0 5.5 5.5L10 19.5a2.1 2.1 0 0 1-3-3L17 6.5"/>',
    palette: '<path d="M12 3a9 9 0 0 0 0 18c1.2 0 1.8-.8 1.8-1.7 0-1.3-1-1.6-1-2.8 0-1 .8-1.6 1.8-1.6h2.1A4.3 4.3 0 0 0 21 10.6C21 6.4 17 3 12 3z"/><circle cx="7.8" cy="11" r="1"/><circle cx="10.5" cy="7.3" r="1"/><circle cx="15" cy="7.8" r="1"/>',
    bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.4.3.5.8.5 1.3V17h6v-1.8c0-.5.2-1 .5-1.3A6 6 0 0 0 12 3z"/>',
    map: '<path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20z"/><path d="M9 4v13.5M15 6.5V20"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
    bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
    tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/>',
    smile: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14c.9 1.3 2.1 2 3.5 2s2.6-.7 3.5-2M9 9.5h.01M15 9.5h.01"/>',
    thumb: '<path d="M7 11v9H4v-9zM7 11l4-8c1.5 0 2.5 1 2.5 2.5V9h5a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.3 20H7"/>',
    up: '<path d="M12 19V5m-6 6 6-6 6 6"/>',
    back: '<path d="M19 12H5m6-6-6 6 6 6"/>',
    down: '<path d="M12 5v14m-6-6 6 6 6-6"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    rocket: '<path d="M12 15c-1.5-1.5-3-1.8-3-1.8S9.5 8 15.5 4.5C18 3 21 3 21 3s0 3-1.5 5.5C16 14.5 10.8 15 10.8 15"/><path d="M9 13.2 5 12l3-3.5h4M10.8 15 12 19l3.5-3v-4M5 19c0-1.5 1-3 2.5-3"/>',
    paw: '<circle cx="7" cy="9" r="1.8"/><circle cx="11" cy="6" r="1.8"/><circle cx="15.5" cy="7.5" r="1.8"/><circle cx="18" cy="11.5" r="1.8"/><path d="M8 17.5c0-3 2.2-5.5 4.5-5.5s4 2 4 4.5c0 2-1.5 3-3.5 3s-2-1-3.5-1-1.5 1-2.5 1"/>',
    gift: '<rect x="3" y="8" width="18" height="5"/><path d="M5 13v8h14v-8M12 8v13M12 8S10 3 7.5 4.5 9 8 12 8zm0 0s2-5 4.5-3.5S15 8 12 8z"/>',
  };
  const iconSvg = (id) => ICONS[id] ? `<svg viewBox="0 0 24 24" width="1.15em" height="1.15em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[id]}</svg>` : "";
  /** Library groups for the icon picker. */
  const ICON_GROUPS = [
    ["Contact", ["mail", "phone", "chat", "send", "user", "users", "pin", "globe", "link", "external", "calendar"]],
    ["Arrows", ["arrow", "back", "up", "down", "download", "plus", "check", "home"]],
    ["Work", ["briefcase", "file", "building", "laptop", "code", "chart", "target", "award", "cap", "tool", "clock", "search", "lock", "bookmark", "tag", "flag"]],
    ["Creative", ["pen", "palette", "camera", "image", "music", "mic", "play", "quote", "bulb", "book", "sparkle", "star"]],
    ["Life", ["heart", "smile", "thumb", "coffee", "plane", "map", "compass", "leaf", "sun", "moon", "bolt", "rocket", "paw", "gift", "cart"]],
  ];
  /* ---------- your own icons: simple shapes on a 24-point grid. Stored as a recipe, drawn here, so nothing unsafe gets in. ---------- */
  const SHAPES = {
    circle: '<circle cx="0" cy="0" r="8"/>', square: '<rect x="-8" y="-8" width="16" height="16"/>', rounded: '<rect x="-8" y="-8" width="16" height="16" rx="4"/>',
    triangle: '<path d="M0-8 8 7H-8z"/>', diamond: '<path d="M0-9 9 0 0 9-9 0z"/>', star: '<path d="m0-8.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L0 4.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z"/>',
    heart: '<path d="M0 7S-8 2-8-3a4 4 0 0 1 8-1.5A4 4 0 0 1 8-3C8 2 0 7 0 7z"/>', plus: '<path d="M0-8V8M-8 0H8"/>', cross: '<path d="m-6-6 12 12M6-6-6 6"/>',
    check: '<path d="m-7 0 4.5 4.5L7-5"/>', arrow: '<path d="M-8 0H8M2-6l6 6-6 6"/>', line: '<path d="M-8 0H8"/>', vline: '<path d="M0-8V8"/>', slash: '<path d="M-7 7 7-7"/>',
    wave: '<path d="M-9 0c3-4 6-4 9 0s6 4 9 0"/>', dot: '<circle cx="0" cy="0" r="2.2" fill="currentColor"/>', ring: '<circle cx="0" cy="0" r="8"/><circle cx="0" cy="0" r="3.5"/>',
    arc: '<path d="M-8 4a8 8 0 0 1 16 0"/>', bars: '<path d="M-6 7V1M0 7V-7M6 7V-3"/>', drop: '<path d="M0-8C4-3 6 0 6 3a6 6 0 0 1-12 0c0-3 2-6 6-11z"/>',
  };
  const SHAPE_NAMES = { circle: "Circle", square: "Square", rounded: "Rounded square", triangle: "Triangle", diamond: "Diamond", star: "Star", heart: "Heart", plus: "Plus", cross: "Cross",
    check: "Tick", arrow: "Arrow", line: "Line", vline: "Upright line", slash: "Slash", wave: "Wave", dot: "Dot", ring: "Ring", arc: "Arc", bars: "Bars", drop: "Drop" };
  const SIZES = { s: 0.45, m: 0.7, l: 1 };
  const SPOTS = { c: [12, 12], t: [12, 6.5], b: [12, 17.5], l: [6.5, 12], r: [17.5, 12], tl: [7, 7], tr: [17, 7], bl: [7, 17], br: [17, 17] };
  function customInner(spec) {
    const layers = Array.isArray(spec && spec.layers) ? spec.layers.slice(0, 4) : [];
    return layers.map((L) => {
      const sh = SHAPES[L && L.shape]; if (!sh) return "";
      const k = SIZES[L.size] || SIZES.m, [x, y] = SPOTS[L.pos] || SPOTS.c, rot = [0, 45, 90, 135, 180, 225, 270, 315].includes(+L.rot) ? +L.rot : 0;
      return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${k})">${sh.replace(/\/>/g, ' vector-effect="non-scaling-stroke"/>')}</g>`;
    }).join("");
  }
  /** The svg for a button's icon: library id, or "my" with a recipe. Stroke weight and corners are the person's choice. */
  function iconSvgFor(b) {
    const inner = b.icon === "my" ? customInner(b.iconMy) : ICONS[b.icon];
    if (!inner) return "";
    const w = { thin: 1.3, bold: 2.6 }[b.iconStroke] || 2, sharp = b.iconCorners === "sharp";
    const fill = b.iconFill ? "currentColor" : "none";
    return `<svg viewBox="0 0 24 24" width="1.15em" height="1.15em" fill="${fill}" fill-opacity="${b.iconFill ? ".9" : "1"}" stroke="currentColor" stroke-width="${w}" stroke-linecap="${sharp ? "square" : "round"}" stroke-linejoin="${sharp ? "miter" : "round"}" aria-hidden="true">${inner}</svg>`;
  }
  /** A button's icon: one of ours or one the person made. (Old emoji icons still show, but aren't offered anymore.) */
  function iconHtml(b) {
    let inner = iconSvgFor(b);
    if (!inner && b.emoji) inner = `<span class="g-emo">${esc(String(b.emoji).slice(0, 4))}</span>`;
    if (!inner) return "";
    const col = /^#[0-9a-f]{6}$/i.test(b.iconColor || "") ? ` style="color:${b.iconColor}${b.iconBg && b.iconBg !== "none" ? "" : ""}"` : "";
    return `<span class="g-ico ${b.iconBg === "circle" || b.iconBg === "square" ? "bg-" + b.iconBg : ""}"${col}>${inner}</span>`;
  }
  /* ---------- buttons: looks, shapes, groups and where they go ---------- */
  const BTN_STYLES = [
    { id: "", name: "Solid" }, { id: "outline", name: "Outline" }, { id: "soft", name: "Soft" }, { id: "gradient", name: "Raised" },
    { id: "3d", name: "3D" }, { id: "glass", name: "Glass" }, { id: "link", name: "Text link" },
  ];
  const BTN_SHAPES = [{ id: "", name: "Pill" }, { id: "rounded", name: "Rounded" }, { id: "square", name: "Square" }, { id: "leaf", name: "Leaf" }, { id: "circle", name: "Circle (icon)" }];
  const BTN_GROUPS = [{ id: "", name: "Separate" }, { id: "connected", name: "Connected" }, { id: "stacked", name: "Stacked" }];
  const BTN_PLACES = [
    { id: "", name: "Under my name" }, { id: "top", name: "Top of page" }, { id: "bottom", name: "Bottom of page" },
    { id: "left", name: "Left side" }, { id: "right", name: "Right side" }, { id: "corner", name: "Floating corner" },
  ];
  function buttonCss(st, a) {
    const r = { "": "999px", rounded: "10px", square: "3px", leaf: "18px 3px 18px 3px", circle: "999px" }[st.btnShape || ""] || "999px";
    const pad = { s: "7px 13px", l: "14px 26px" }[st.btnSize] || "10px 18px";
    const fs = { s: "13px", l: "16.5px" }[st.btnSize] || "14.5px";
    const looks = {
      "": `background:${a};color:#fff;border-color:${a}`,
      outline: `background:transparent;color:${a};border-color:${a}`,
      soft: `background:${a}22;color:${a};border-color:transparent`,
      gradient: `background:${a};color:#fff;border-color:transparent;box-shadow:0 4px 0 rgba(0,0,0,.22)`,
      "3d": `background:${a};color:#fff;border-color:${a};box-shadow:0 5px 0 rgba(0,0,0,.28)`,
      glass: `background:rgba(255,255,255,.22);color:inherit;border-color:rgba(255,255,255,.55);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);box-shadow:0 4px 18px rgba(0,0,0,.12)`,
      link: `background:transparent;color:${a};border-color:transparent;text-decoration:underline;text-underline-offset:3px;padding-left:4px;padding-right:4px`,
    };
    const main = looks[st.btnStyle || ""] || looks[""];
    const alt = st.btnStyle === "outline" ? looks[""] : looks.outline;   // "alternate look" for individual buttons
    return `
.g-btns{display:flex;flex-wrap:wrap;gap:10px;margin-top:16px;align-items:center}
.g-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:${pad};font-weight:650;font-size:${fs};line-height:1.2;text-decoration:none;border:2px solid;border-radius:${r};transition:transform .12s,filter .12s;${main}}
.g-btn:hover{transform:translateY(-1px);filter:brightness(1.08)}
.g-btn.alt{${alt}}
.g-btn.icon-only{padding:0;width:2.9em;height:2.9em;${st.btnShape === "circle" ? "border-radius:50%" : ""}}
${st.btnShape === "circle" ? ".g-btn .g-lbl{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}.g-btn{padding:0;width:2.9em;height:2.9em;border-radius:50%}" : ""}
.g-ico{display:inline-flex;align-items:center;justify-content:center;line-height:1}
.g-ico.bg-circle,.g-ico.bg-square{width:1.9em;height:1.9em;margin:-4px 0 -4px -8px;background:rgba(255,255,255,.25)}
.g-btn.alt .g-ico.bg-circle,.g-btn.alt .g-ico.bg-square{background:${a}22}
.g-btn.ico-right .g-ico.bg-circle,.g-btn.ico-right .g-ico.bg-square{margin:-4px -8px -4px 0}
.g-ico.bg-circle{border-radius:50%}.g-ico.bg-square{border-radius:6px}
.g-emo{font-size:1.15em}
.g-btns.connected{gap:0}.g-btns.connected .g-btn{border-radius:0;margin-left:-2px}
.g-btns.connected .g-btn:first-child{border-radius:${r} 0 0 ${r};margin-left:0}.g-btns.connected .g-btn:last-child{border-radius:0 ${r} ${r} 0}
.g-btns.connected .g-btn:only-child{border-radius:${r}}
.g-btns.stacked{flex-direction:column;align-items:stretch;max-width:300px}
.g-place-top{display:flex;justify-content:center;padding:14px 10px 0}.g-place-top .g-btns{margin:0;justify-content:center}
.g-place-bottom{display:flex;justify-content:center;padding:10px 10px 40px}.g-place-bottom .g-btns{justify-content:center}
.g-place-left,.g-place-right{position:fixed;top:50%;transform:translateY(-50%);z-index:50}
.g-place-left{left:0}.g-place-right{right:0}
.g-place-left .g-btns,.g-place-right .g-btns{flex-direction:column;align-items:stretch;gap:6px;margin:0}
.g-place-left .g-btns.connected,.g-place-right .g-btns.connected{gap:0}
.g-place-left .g-btn{border-radius:0 ${r} ${r} 0!important;margin:0!important}.g-place-right .g-btn{border-radius:${r} 0 0 ${r}!important;margin:0!important}
.g-place-corner{position:fixed;right:18px;bottom:18px;z-index:50}
.g-place-corner .g-btns{flex-direction:column;align-items:flex-end;margin:0}
.g-place-corner .g-btn{box-shadow:0 8px 24px rgba(0,0,0,.22)}
@media (max-width:640px){.g-place-left,.g-place-right{top:auto;bottom:0;transform:none;left:0;right:0}.g-place-left .g-btns,.g-place-right .g-btns{flex-direction:row}.g-place-left .g-btn,.g-place-right .g-btn{flex:1;border-radius:0!important}}
@media print{.g-place-left,.g-place-right,.g-place-corner{display:none}}`;
  }
  /** Where the buttons go: "header" ones are drawn inside the template; the rest wrap the page. */

  /* ---------- backgrounds and stickers (all original, drawn here in code) ---------- */
  const enc = (svg) => "url(\"data:image/svg+xml," + encodeURIComponent(svg) + "\")";
  const BG_PATTERNS = [
    { id: "", name: "None" },
    { id: "dots", name: "Dots", css: (a) => `background-image:radial-gradient(${a}33 1.6px,transparent 1.8px);background-size:22px 22px` },
    { id: "grid", name: "Grid", css: (a) => `background-image:linear-gradient(${a}1c 1px,transparent 1px),linear-gradient(90deg,${a}1c 1px,transparent 1px);background-size:26px 26px` },
    { id: "notebook", name: "Notebook", css: (a) => `background-image:linear-gradient(90deg,transparent 46px,${a}40 46px,${a}40 48px,transparent 48px),repeating-linear-gradient(transparent 0 27px,${a}22 27px 28px)` },
    { id: "stripes", name: "Stripes", css: (a) => `background-image:repeating-linear-gradient(45deg,${a}14 0 14px,transparent 14px 28px)` },
    { id: "checks", name: "Gingham", css: (a) => `background-image:linear-gradient(90deg,${a}16 50%,transparent 50%),linear-gradient(${a}16 50%,transparent 50%);background-size:30px 30px` },
    { id: "waves", name: "Waves", css: (a) => `background-image:${enc(`<svg xmlns="http://www.w3.org/2000/svg" width="80" height="24"><path d="M0 12 Q20 0 40 12 T80 12" fill="none" stroke="${a}" stroke-opacity=".22" stroke-width="2"/></svg>`)};background-size:80px 24px` },
    { id: "confetti", name: "Confetti", css: (a) => `background-image:radial-gradient(circle at 20% 30%,${a}55 0 3px,transparent 4px),radial-gradient(circle at 70% 60%,#f59e0b66 0 3px,transparent 4px),radial-gradient(circle at 45% 85%,#10b98155 0 2.5px,transparent 3.5px),radial-gradient(circle at 85% 15%,#ec489966 0 2.5px,transparent 3.5px);background-size:90px 90px` },
    { id: "stars", name: "Stars", css: (a) => `background-image:${enc(`<svg xmlns="http://www.w3.org/2000/svg" width="70" height="70"><path d="M18 8l2.4 5 5.4.6-4 3.7 1.1 5.3L18 20l-4.9 2.6 1.1-5.3-4-3.7 5.4-.6z" fill="${a}" fill-opacity=".25"/><circle cx="52" cy="48" r="2" fill="${a}" fill-opacity=".3"/><circle cx="40" cy="20" r="1.3" fill="${a}" fill-opacity=".3"/></svg>`)};background-size:70px 70px` },
  ];
  const P = (d) => `<path d="${d}"/>`;
  const STICKERS = [
    { id: "star", name: "Star", svg: P("M50 6l13 27 30 4-22 21 5 30-26-14-26 14 5-30L7 37l30-4z") },
    { id: "sparkle", name: "Sparkle", svg: P("M50 4c4 26 20 42 46 46-26 4-42 20-46 46-4-26-20-42-46-46 26-4 42-20 46-46z") },
    { id: "heart", name: "Heart", svg: P("M50 88C20 66 6 50 6 32 6 18 17 8 30 8c9 0 16 5 20 12 4-7 11-12 20-12 13 0 24 10 24 24 0 18-14 34-44 56z") },
    { id: "flower", name: "Flower", svg: `<g><circle cx="50" cy="24" r="18"/><circle cx="76" cy="44" r="18"/><circle cx="66" cy="74" r="18"/><circle cx="34" cy="74" r="18"/><circle cx="24" cy="44" r="18"/></g><circle cx="50" cy="52" r="13" fill="#fff" fill-opacity=".85"/>` },
    { id: "sun", name: "Sun", svg: `<circle cx="50" cy="50" r="20"/><g stroke="currentColor" stroke-width="7" stroke-linecap="round">${[0, 45, 90, 135, 180, 225, 270, 315].map((r) => `<line x1="50" y1="8" x2="50" y2="20" transform="rotate(${r} 50 50)"/>`).join("")}</g>` },
    { id: "cloud", name: "Cloud", svg: P("M26 78C14 78 6 70 6 59c0-10 7-18 17-19 2-14 13-24 27-24 12 0 22 7 26 18 11 1 19 10 19 21 0 13-10 23-23 23z") },
    { id: "moon", name: "Moon", svg: P("M62 6C40 10 24 29 24 52s16 42 38 46C36 104 6 82 6 52S36 0 62 6z") },
    { id: "leaf", name: "Leaf", svg: `${P("M88 10C40 10 12 34 12 70c0 6 1 12 4 18 6-26 22-44 48-54-22 14-34 32-38 58 4 1 8 2 12 2 36 0 54-34 50-84z")}` },
    { id: "bolt", name: "Lightning", svg: P("M58 4L18 58h26l-8 38 42-56H52z") },
    { id: "note", name: "Music", svg: P("M36 70V18l50-10v50a12 12 0 1 1-8-11V26L44 33v41a12 12 0 1 1-8-4z") },
    { id: "coffee", name: "Coffee", svg: `${P("M12 34h60v26c0 18-13 30-30 30S12 78 12 60z")}${P("M72 40h6c8 0 14 6 14 13s-6 13-14 13h-7v-8h7c3 0 6-2 6-5s-3-5-6-5h-6z")}<g fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"><path d="M30 8c-4 6 4 10 0 18M46 8c-4 6 4 10 0 18"/></g>` },
    { id: "book", name: "Book", svg: P("M8 18c14-4 28-2 40 8v64C36 80 22 78 8 82zM92 18c-14-4-28-2-40 8v64c12-10 26-12 40-8z") },
    { id: "camera", name: "Camera", svg: `${P("M10 30h18l8-12h28l8 12h18v52H10z")}<circle cx="50" cy="55" r="17" fill="#fff" fill-opacity=".85"/><circle cx="50" cy="55" r="10"/>` },
    { id: "plane", name: "Paper plane", svg: P("M6 46L94 8 72 90 48 66 34 84V60l46-40-52 34z") },
    { id: "crown", name: "Crown", svg: P("M8 30l20 20 22-32 22 32 20-20-8 52H16z") },
    { id: "balloon", name: "Balloon", svg: `${P("M50 6c18 0 30 14 30 31 0 20-16 36-30 40-14-4-30-20-30-40C20 20 32 6 50 6z")}<path d="M46 76h8l-4 6zM50 82c-6 6 6 10 0 16" fill="none" stroke="currentColor" stroke-width="3"/>` },
    { id: "paw", name: "Paw", svg: `<ellipse cx="50" cy="68" rx="22" ry="18"/><ellipse cx="24" cy="40" rx="9" ry="12"/><ellipse cx="40" cy="24" rx="9" ry="12"/><ellipse cx="60" cy="24" rx="9" ry="12"/><ellipse cx="76" cy="40" rx="9" ry="12"/>` },
    { id: "rainbow", name: "Rainbow", svg: `<g fill="none" stroke-width="9" stroke-linecap="round"><path d="M10 80a40 40 0 0 1 80 0" stroke="#ef4444"/><path d="M21 80a29 29 0 0 1 58 0" stroke="#f59e0b"/><path d="M32 80a18 18 0 0 1 36 0" stroke="currentColor"/></g>` },
    { id: "squiggle", name: "Squiggle", svg: `<path d="M6 54c10-18 18-18 22 0s12 18 22 0 18-18 22 0 12 18 22 0" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round"/>` },
    { id: "arrow", name: "Loopy arrow", svg: `<g fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 78c20 4 34-6 30-20-3-10-16-8-14 2 3 14 30 16 58-18"/><path d="M70 40l14 2-2 14"/></g>` },
    { id: "burst", name: "Burst", svg: P("M50 2l9 18 19-9-3 21 21 3-15 15 15 15-21 3 3 21-19-9-9 18-9-18-19 9 3-21-21-3 15-15L5 35l21-3-3-21 19 9z") },
    { id: "blob", name: "Blob", svg: P("M54 8c18 2 36 14 38 34 2 22-12 44-36 48S10 82 8 60 18 14 54 8z") },
  ];
  const STICKER_COLORS = ["", "#f59e0b", "#ef4444", "#ec4899", "#8b5cf6", "#3b82f6", "#10b981", "#111827", "#ffffff"];

  function bgCss(d, kind, a) {
    const st = d.style || {}, pat = BG_PATTERNS.find((x) => x.id === st.bgPattern && x.css);
    const img = safeImg(st.bgImage);
    let c = "";
    const target = kind === "resume" ? "body" : "body";
    if (img) {
      const tile = st.bgFit === "tile";
      const dim = Math.max(0, Math.min(0.85, +st.bgDim || 0));
      const layers = (dim ? `linear-gradient(rgba(255,255,255,${dim}),rgba(255,255,255,${dim})),` : "") + `url("${img.replace(/"/g, "%22")}")`;
      c += `${target}{background-image:${layers}!important;background-size:${tile ? "auto,auto" : "cover,cover"}!important;background-repeat:${tile ? "repeat" : "no-repeat"}!important;background-position:center!important;background-attachment:${tile ? "scroll" : "fixed"}!important}`;
      c += `@media (max-width:820px){${target}{background-attachment:scroll!important}}`;
    } else if (pat) {
      c += `${target}{${pat.css(a).split(";").map((r) => r + "!important").join(";")}}`;
    }
    if (c) c += "@media print{body{background-image:none!important}}";
    // Stickers
    if (list(d.stickers).length) c += `body{position:relative;overflow-x:hidden}.g-stk{position:absolute;z-index:3;pointer-events:none;line-height:0;transform-origin:center}
.g-stk svg,.g-stk img{width:100%;height:auto;display:block;overflow:visible}.g-stk img{border-radius:10px}
.g-stk-a{pointer-events:auto;cursor:pointer;transition:transform .25s cubic-bezier(.16,1,.3,1)}.g-stk-a:hover{translate:0 -3px}.g-stk-a:focus-visible{outline:2px dashed currentColor;outline-offset:4px}
.g-stk.edit{pointer-events:auto;cursor:grab;touch-action:none}.g-stk.edit.locked{cursor:pointer}.g-stk.edit:hover,.g-stk.sel{outline:2px dashed #8b5cf6;outline-offset:4px}
@media (max-width:640px){.g-stk{scale:.7}}@media print{.g-stk{display:none}}`;
    // Phone spots: a sticker or box can sit somewhere else (or hide) on small screens.
    const ph = list(d.stickers).map((k, i) => {
      if (k.mh) return `[data-stk="${i}"]{display:none!important}`;
      if (!k.m) return "";
      const x = Math.max(0, Math.min(100, +k.m.x || 0)), y = Math.max(0, Math.min(6000, +k.m.y || 0));
      return `[data-stk="${i}"]{left:${x}%!important;top:${y}px!important}`;
    }).join("");
    if (ph) c += `@media (max-width:640px){${ph}}`;
    // Newsletter and ad boxes (movable like stickers, but real, clickable boxes)
    if (list(d.stickers).some((k) => k.w)) c += `.g-stk.g-w{pointer-events:auto;line-height:1.45;text-align:left;color:inherit}
.g-wbox{background:#fff;color:#1f1d1a;border:1.5px solid currentColor;border-color:rgba(31,29,26,.14);border-radius:14px;padding:16px 18px;box-shadow:0 10px 28px rgba(20,20,19,.08);font-size:14.5px}
.g-wbox b{display:block;font-size:16.5px;margin:0 0 4px}.g-wbox p{margin:0 0 10px;color:#5d5a53}
.g-sub-row{display:flex;gap:6px}.g-sub-row input{flex:1;min-width:0;font:inherit;padding:9px 11px;border:1.5px solid rgba(31,29,26,.2);border-radius:9px;background:#fff;color:#1f1d1a}
.g-sub-row button{font:inherit;font-weight:600;padding:9px 14px;border:0;border-radius:9px;background:var(--g-wa);color:#fff;cursor:pointer}
.g-sub-msg{display:block;margin-top:8px;font-size:13px;color:#5d5a53;min-height:1em}
.g-ad{position:relative}.g-ad-l{position:absolute;top:8px;right:10px;font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:#8a857c;background:rgba(255,255,255,.9);padding:2px 6px;border-radius:5px}
.g-ad a{color:inherit;text-decoration:none;display:block}.g-ad img{width:100%;height:auto;display:block;border-radius:9px;margin:0 0 10px}
.g-ad .g-ad-go{font-weight:600;color:var(--g-wa)}
.g-adcode{display:flex;align-items:center;justify-content:center;border:1.5px dashed rgba(31,29,26,.2);border-radius:9px;color:#8a857c;font-size:13px;text-align:center;padding:8px;box-sizing:border-box}
.g-adcode iframe{width:100%;height:100%;border:0;display:block}.g-adcode.on{border:0;padding:0}
.g-stk.g-w.edit .g-wbox *,.g-stk.g-w.edit .g-tip *{pointer-events:none}
.g-tip-b{display:inline-flex;align-items:center;gap:7px;font-weight:600;padding:10px 16px;border-radius:99px;background:var(--g-wa);color:#fff;text-decoration:none;transition:transform .2s cubic-bezier(.16,1,.3,1)}
.g-stk .g-tip-b svg{width:17px;height:17px;flex:none;display:inline}.g-tip-b{white-space:nowrap}a.g-tip-b:hover{transform:translateY(-2px)}.g-tip.only{text-align:center}
@media (max-width:640px){.g-stk.g-w{scale:1;left:50%!important;margin-left:0!important;translate:-50% 0;max-width:92vw}}`;
    return c;
  }
  /* ---------- pattern shapes: plain forms filled with stripes, dots, cloth and more (no gradients) ---------- */
  const SHAPE_FORMS = [
    { id: "circle", name: "Circle", d: "M50 4a46 46 0 1 0 .01 0z" },
    { id: "square", name: "Square", d: "M6 6h88v88H6z" },
    { id: "rounded", name: "Rounded", d: "M24 6h52a18 18 0 0 1 18 18v52a18 18 0 0 1-18 18H24A18 18 0 0 1 6 76V24A18 18 0 0 1 24 6z" },
    { id: "band", name: "Band", d: "M2 34h96v32H2z" },
    { id: "arch", name: "Arch", d: "M10 96V50a40 40 0 0 1 80 0v46z" },
    { id: "triangle", name: "Triangle", d: "M50 6l46 86H4z" },
    { id: "hexagon", name: "Hexagon", d: "M28 8h44l24 42-24 42H28L4 50z" },
    { id: "blob", name: "Blob", d: "M54 6c20 2 38 16 40 38s-10 44-34 48-46-4-52-26S14 22 30 12 40 5 54 6z" },
    { id: "heart", name: "Heart", d: "M50 88C22 68 6 52 6 32 6 18 17 8 30 8c9 0 16 5 20 12 4-7 11-12 20-12 13 0 24 10 24 24 0 20-16 36-44 56z" },
    { id: "flower", name: "Flower", d: "M50 4a16 16 0 0 1 16 22 16 16 0 0 1 22 16 16 16 0 0 1-8 28 16 16 0 0 1-12 26 16 16 0 0 1-36 0 16 16 0 0 1-12-26 16 16 0 0 1-8-28 16 16 0 0 1 22-16A16 16 0 0 1 50 4z" },
  ];
  const SHAPE_PATTERNS = [
    { id: "solid", name: "Solid" }, { id: "stripes", name: "Stripes" }, { id: "tri", name: "3 stripes" }, { id: "dots", name: "Dots" },
    { id: "grid", name: "Grid" }, { id: "gingham", name: "Gingham" }, { id: "cloth", name: "Cloth" }, { id: "checks", name: "Checks" },
    { id: "zigzag", name: "Zigzag" }, { id: "waves", name: "Waves" }, { id: "confetti", name: "Confetti" },
  ];
  const SHAPE_PALETTES = [
    ["#f6d7c3", "#e07a5f", "#3d405b"], ["#fefae0", "#606c38", "#dda15e"], ["#f1faee", "#457b9d", "#e63946"], ["#fff1e6", "#f28482", "#84a59d"],
    ["#ffffff", "#111827", "#f59e0b"], ["#e9f5db", "#52796f", "#cad2c5"], ["#fdf0d5", "#c1121f", "#003049"], ["#f3e8ff", "#7c3aed", "#f472b6"],
  ];
  function patternDefs(pid, k) {
    const ok = (c, f) => /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(String(c || "")) ? c : f;
    const c1 = ok(k.c1, "#f6d7c3"), c2 = ok(k.c2, "#e07a5f"), c3 = ok(k.c3, "#3d405b");
    const z = Math.max(4, Math.min(40, +k.ps || 12)), h = z / 2, rot = Math.max(-180, Math.min(180, +k.pr || 0));
    const base = `<rect width="${z}" height="${z}" fill="${c1}"/>`;
    const body = {
      solid: "",
      stripes: `<rect width="${h}" height="${z}" fill="${c2}"/>`,
      tri: `<rect width="${z / 3}" height="${z}" fill="${c2}"/><rect x="${z / 3}" width="${z / 3}" height="${z}" fill="${c3}"/>`,
      dots: `<circle cx="${h}" cy="${h}" r="${z / 4.2}" fill="${c2}"/><circle cx="0" cy="0" r="${z / 9}" fill="${c3}"/><circle cx="${z}" cy="${z}" r="${z / 9}" fill="${c3}"/><circle cx="${z}" cy="0" r="${z / 9}" fill="${c3}"/><circle cx="0" cy="${z}" r="${z / 9}" fill="${c3}"/>`,
      grid: `<path d="M0 0H${z}M0 0V${z}" stroke="${c2}" stroke-width="${Math.max(1, z / 10)}" fill="none"/><circle cx="0" cy="0" r="${z / 8}" fill="${c3}"/>`,
      gingham: `<rect width="${h}" height="${z}" fill="${c2}" opacity=".45"/><rect width="${z}" height="${h}" fill="${c2}" opacity=".45"/>`,
      cloth: `<path d="M0 ${z * .25}H${z}M0 ${z * .75}H${z}" stroke="${c2}" stroke-width="${z / 14}" opacity=".7"/><path d="M${z * .25} 0V${z}M${z * .75} 0V${z}" stroke="${c3}" stroke-width="${z / 14}" opacity=".55"/><path d="M0 ${h}H${z}" stroke="${c2}" stroke-width="${z / 30}" opacity=".4"/>`,
      checks: `<rect width="${h}" height="${h}" fill="${c2}"/><rect x="${h}" y="${h}" width="${h}" height="${h}" fill="${c3}"/>`,
      zigzag: `<path d="M0 ${z * .7}L${z / 4} ${z * .3}L${h} ${z * .7}L${z * .75} ${z * .3}L${z} ${z * .7}" stroke="${c2}" stroke-width="${z / 8}" fill="none" stroke-linejoin="round"/>`,
      waves: `<path d="M0 ${h}Q${z / 4} 0 ${h} ${h}T${z} ${h}" stroke="${c2}" stroke-width="${z / 9}" fill="none"/><path d="M0 ${z}Q${z / 4} ${h} ${h} ${z}T${z} ${z}" stroke="${c3}" stroke-width="${z / 14}" fill="none"/>`,
      confetti: `<rect x="${z * .1}" y="${z * .15}" width="${z * .22}" height="${z * .08}" fill="${c2}" transform="rotate(30 ${z * .2} ${z * .2})"/><circle cx="${z * .7}" cy="${z * .3}" r="${z * .07}" fill="${c3}"/><rect x="${z * .55}" y="${z * .7}" width="${z * .2}" height="${z * .08}" fill="${c3}" transform="rotate(-25 ${z * .65} ${z * .74})"/><circle cx="${z * .25}" cy="${z * .75}" r="${z * .06}" fill="${c2}"/>`,
    }[k.pat || "stripes"];
    if (body == null || k.pat === "solid") return { fill: c1, defs: "" };
    return { fill: `url(#${pid})`, defs: `<pattern id="${pid}" patternUnits="userSpaceOnUse" width="${z}" height="${z}"${rot ? ` patternTransform="rotate(${rot})"` : ""}>${base}${body}</pattern>` };
  }
  /** A pattern shape as SVG. pid must be unique on the page. */
  function shapeSvg(k, pid) {
    const f = SHAPE_FORMS.find((x) => x.id === k.shape) || SHAPE_FORMS[0], pd = patternDefs(pid, k);
    const edge = /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(String(k.edge || "")) ? ` stroke="${k.edge}" stroke-width="3"` : "";
    return `<svg viewBox="0 0 100 100" aria-hidden="true">${pd.defs ? `<defs>${pd.defs}</defs>` : ""}<path d="${f.d}" fill="${pd.fill}"${edge}/></svg>`;
  }
  function stickerSvg(id) { const s = STICKERS.find((x) => x.id === id); return s ? `<svg viewBox="0 0 100 100" fill="currentColor" aria-hidden="true">${s.svg}</svg>` : ""; }
  function stickersHtml(d, o, a) {
    return list(d.stickers).map((k, i) => {
      const x = Math.max(0, Math.min(100, +k.x || 0)), y = Math.max(0, Math.min(6000, +k.y || 0)), size = Math.max(16, Math.min(400, +k.size || 64));
      const color = okColor(k.color) ? k.color : a, rot = Math.max(-180, Math.min(180, +k.rot || 0)), op = Math.max(0.15, Math.min(1, k.op == null ? 1 : +k.op));
      if (k.w === "sub" || k.w === "ad" || k.w === "tip") return widgetHtml(k, i, o, a);
      let inner;
      if (k.img) { const u = safeImg(k.img); if (!u) return ""; inner = `<img src="${esc(u)}" alt="${esc(k.alt || "")}">`; }
      else if (k.shape) inner = shapeSvg(k, "gpat" + i);
      else { inner = stickerSvg(k.g); if (!inner) return ""; }
      const sty = `left:${x}%;top:${y}px;width:${size}px;margin-left:-${size / 2}px;color:${color};opacity:${op};transform:rotate(${rot}deg)`;
      const to = !o.editStickers && has(k.to) ? (innerTarget(k.to) ? { href: "#g:" + k.to, ext: false } : (safeUrl(k.to, { allowMail: true }) ? { href: safeUrl(k.to, { allowMail: true }), ext: true } : null)) : null;
      if (to) return `<a class="g-stk g-stk-a" data-stk="${i}" href="${esc(to.href)}"${to.ext ? ' target="_blank" rel="noopener noreferrer"' : ""} aria-label="${esc(k.alt || "Open link")}" style="${sty}">${inner}</a>`;
      return `<div class="g-stk${o.editStickers ? (k.lock ? " edit locked" : " edit") : ""}${o.editStickers && o.selSticker === i ? " sel" : ""}${has(k.to) ? " linked" : ""}" data-stk="${i}" style="${sty}">${inner}</div>`;
    }).join("");
  }
  /** Newsletter sign-up and ad boxes. They sit on the page like stickers (x / y / width) and can be dragged in the editor.
   *  Ad code from an ad network is never put in the page itself: the live site loads it in a locked box (see site.html). */
  const WIDGET_TEXT = { sub: { title: "Get new posts by email", text: "One email when something new is up. No spam, unsubscribe any time.", btn: "Subscribe" },
    ad: { title: "Your sponsor here", text: "A short line about what they offer.", btn: "Learn more" },
    tip: { title: "Enjoying my writing?", text: "A small tip helps me keep the posts coming.", btn: "Support me" } };
  function widgetHtml(k, i, o, a) {
    const x = Math.max(0, Math.min(100, +k.x || 0)), y = Math.max(0, Math.min(6000, +k.y || 0)), w = Math.max(200, Math.min(560, +k.size || 300));
    const t = WIDGET_TEXT[k.w], txt = (f) => esc(has(k[f]) ? k[f] : t[f]), wa = okColor(k.color) ? k.color : a;
    const sty = `left:${x}%;top:${y}px;width:${w}px;margin-left:-${w / 2}px;--g-wa:${wa}`;
    const edit = o.editStickers, cls = `g-stk g-w${edit ? " edit" : ""}${edit && o.selSticker === i ? " sel" : ""}`;
    let inner;
    if (k.w === "sub") {
      inner = `<form class="g-wbox g-sub" data-gsub="${i}" novalidate><b>${txt("title")}</b><p>${txt("text")}</p>
<div class="g-sub-row"><input type="email" name="email" required placeholder="you@email.com" aria-label="Your email" autocomplete="email"${edit ? " tabindex=\"-1\"" : ""}><button type="submit">${txt("btn")}</button></div>
<small class="g-sub-msg" role="status"></small></form>`;
    } else if (k.w === "tip") {
      const href = safeUrl(k.to), heart = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M12 19.5S3.5 14.6 3.5 9A4.5 4.5 0 0 1 12 6.6 4.5 4.5 0 0 1 20.5 9c0 5.6-8.5 10.5-8.5 10.5z"/></svg>`;
      const b = href && !edit ? `<a class="g-tip-b" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${heart}${txt("btn")}</a>` : `<span class="g-tip-b">${heart}${txt("btn")}</span>`;
      inner = k.compact ? `<div class="g-tip only">${b}</div>` : `<div class="g-wbox g-tip"><b>${txt("title")}</b><p>${txt("text")}</p>${b}</div>`;
    } else if (has(k.code)) {
      const h = Math.max(50, Math.min(700, +k.h || 250));
      inner = `<div class="g-wbox g-ad"><span class="g-ad-l">Ad</span><div class="g-adcode" data-adi="${i}" style="height:${h}px">Your ad shows here on the live site.</div></div>`;
    } else {
      const pic = safeImg(k.pic), href = safeUrl(k.to);
      const body = `${pic ? `<img src="${esc(pic)}" alt="${esc(k.alt || "")}">` : ""}<b>${txt("title")}</b><p>${txt("text")}</p><span class="g-ad-go">${txt("btn")} &rarr;</span>`;
      inner = `<div class="g-wbox g-ad"><span class="g-ad-l">Sponsored</span>${href && !edit ? `<a href="${esc(href)}" target="_blank" rel="sponsored noopener noreferrer">${body}</a>` : body}</div>`;
    }
    return `<div class="${cls}" data-stk="${i}" style="${sty}">${inner}</div>`;
  }
  function okColor(c) { return /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(String(c || "")); }

  function placeButtons(d, o, html) {
    const stk = list(d.stickers).length ? stickersHtml(d, o, o._a || "#7c3aed") : "";
    return (langSwitch(d, o) + placeButtonsOnly(d, o, html) + stk).replace(/href="#g:([^"]+)"/g, (m, t) => {
      const h = buttonHref(t.replace(/&amp;/g, "&"), d, o);
      return h ? `href="${esc(h.href)}"` : 'href="#top"';
    });
  }
  function placeButtonsOnly(d, o, html) {
    const place = (d.btnLayout || {}).place || "";
    if (!place) return html;
    const b = buttonsHtml(d, o, true);
    if (!b) return html;
    if (place === "top") return `<div class="g-place-top">${b}</div>` + html;
    if (place === "bottom") return html + `<div class="g-place-bottom">${b}</div>`;
    return html + `<div class="g-place-${place}">${b}</div>`;
  }
  /* ---------- ready-made animations (CSS only, so they work everywhere and respect "reduce motion") ---------- */
  const ANIM_ENTER = [
    { id: "", name: "None" }, { id: "fade", name: "Fade in" }, { id: "rise", name: "Rise up" }, { id: "zoom", name: "Zoom in" },
    { id: "slide", name: "Slide in" }, { id: "pop", name: "Pop" }, { id: "flip", name: "Flip up" }, { id: "blur", name: "Focus" },
  ];
  const ANIM_NAME = [
    { id: "", name: "None" }, { id: "type", name: "Typewriter" }, { id: "shimmer", name: "Underline" }, { id: "glow", name: "Glow" },
    { id: "bounce", name: "Bounce" }, { id: "rainbow", name: "Rainbow" },
  ];
  const ANIM_BTN = [
    { id: "", name: "None" }, { id: "lift", name: "Lift" }, { id: "grow", name: "Grow" }, { id: "pulse", name: "Pulse" },
    { id: "wiggle", name: "Wiggle" }, { id: "shine", name: "Shine" },
  ];
  const ANIM_BG = [
    { id: "", name: "Still" }, { id: "flow", name: "Breathing color" }, { id: "bubbles", name: "Bubbles" }, { id: "stars", name: "Twinkle" },
  ];
  const ANIM_SPEED = { slow: 1.6, "": 1, fast: 0.6 };
  function animCss(d, kind, a) {
    const an = d.anim || {}, k = ANIM_SPEED[an.speed || ""] || 1, dur = (x) => (x * k).toFixed(2) + "s";
    let c = "";
    const LIFT = "body>*:not(.g-place-left):not(.g-place-right):not(.g-place-corner){position:relative;z-index:1}";
    const from = {
      fade: "opacity:0", rise: "opacity:0;transform:translate3d(0,18px,0)", zoom: "opacity:0;transform:scale(.96)",
      slide: "opacity:0;transform:translate3d(-24px,0,0)", pop: "opacity:0;transform:scale(.86)",
      flip: "opacity:0;transform:perspective(900px) rotateX(-28deg);transform-origin:50% 0", blur: "opacity:0;filter:blur(4px);transform:translateY(8px)",
    }[an.enter];
    if (from) {
      const ease = an.enter === "pop" ? "cubic-bezier(.34,1.4,.64,1)" : "cubic-bezier(.16,1,.3,1)";
      const targets = kind === "resume"
        ? [".g-navbar", ".page>header", ".page>aside", ".r-bold .body>*", ".r-modern main>*", ".page>section,.page>.summary", ".g-page-in>*", ".g-place-top,.g-place-bottom"]
        : [".site-head", ".post-list>li", ".article>*", ".about", ".g-place-top,.g-place-bottom"];
      c += `@keyframes g-in{from{${from}}to{opacity:1;transform:none;filter:none}}`;
      c += targets.map((t) => t.split(",").map((x) => x + "").join(",") + `{animation:g-in ${dur(0.8)} ${ease} both;backface-visibility:hidden}`).join("");
      // stagger: each next block starts a little later
      for (let i = 2; i <= 14; i++) c += (kind === "resume"
        ? `.page>section:nth-of-type(${i}),.r-modern main>*:nth-child(${i}),.r-bold .body>*:nth-child(${i}),.g-page-in>*:nth-child(${i})`
        : `.post-list>li:nth-child(${i}),.article>*:nth-child(${i})`) + `{animation-delay:${(Math.min(0.06 * (i - 1), 0.42) * k).toFixed(2)}s}`;
    }
    const name = kind === "resume" ? ".page h1:not(.g-title)" : ".site-name a";
    if (an.name === "type") c += `@keyframes g-type{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0 0 0 0)}}${name}{display:inline-block;animation:g-type ${dur(1.4)} steps(24) .2s both}`;
    if (an.name === "shimmer") c += `@keyframes g-shim{from{text-decoration-color:transparent;text-underline-offset:22px}}${name}{text-decoration:underline;text-decoration-color:${a};text-decoration-thickness:.08em;text-underline-offset:.18em;animation:g-shim ${dur(1.4)} ease .3s both}`;
    if (an.name === "glow") c += `@keyframes g-glow{50%{text-shadow:0 0 18px ${a}aa,0 0 36px ${a}55}}${name}{animation:g-glow ${dur(2.6)} ease-in-out infinite}`;
    if (an.name === "bounce") c += `@keyframes g-bounce{0%{transform:translateY(-40px);opacity:0}55%{transform:translateY(6px);opacity:1}75%{transform:translateY(-3px)}100%{transform:none}}${name}{display:inline-block;animation:g-bounce ${dur(0.9)} .15s both}`;
    if (an.name === "rainbow") c += `@keyframes g-hue{to{filter:hue-rotate(360deg)}}${name}{display:inline-block;color:${a}!important;animation:g-hue ${dur(6)} linear infinite}`;
    const b = ".g-btn";
    if (an.btn) c += `${b}{transition:transform .25s cubic-bezier(.16,1,.3,1),box-shadow .25s ease,filter .25s ease;will-change:transform}`;
    if (an.btn === "lift") c += `${b}:hover{transform:translateY(-3px)!important;box-shadow:0 10px 22px rgba(0,0,0,.16)}${b}:active{transform:translateY(0)!important;transition-duration:.08s}`;
    if (an.btn === "grow") c += `${b}:hover{transform:scale(1.05)!important}${b}:active{transform:scale(.98)!important}`;
    if (an.btn === "pulse") c += `@keyframes g-pulse{0%{box-shadow:0 0 0 0 ${a}66}70%{box-shadow:0 0 0 14px ${a}00}100%{box-shadow:0 0 0 0 ${a}00}}${b}{animation:g-pulse ${dur(2)} infinite}`;
    if (an.btn === "wiggle") c += `@keyframes g-wig{0%,100%{transform:rotate(0)}25%{transform:rotate(-3deg)}75%{transform:rotate(3deg)}}${b}:hover{animation:g-wig .4s ease-in-out 2}`;
    if (an.btn === "shine") c += `@keyframes g-shine{0%,84%,100%{filter:none}92%{filter:brightness(1.2)}}${b}{animation:g-shine ${dur(3)} ease-in-out infinite}`;
    if (an.bg === "flow") c += `@keyframes g-flow{50%{opacity:.09}}body:before{content:"";position:fixed;inset:0;z-index:0;pointer-events:none;background:${a};opacity:.03;animation:g-flow ${dur(10)} ease-in-out infinite}${LIFT}`;
    if (an.bg === "bubbles") c += `@keyframes g-float{from{transform:translateY(0)}to{transform:translateY(-110vh)}}body:before{content:"";position:fixed;left:0;right:0;top:100vh;height:110vh;z-index:0;pointer-events:none;background:radial-gradient(circle at 10% 20%,${a}33 0 18px,transparent 19px),radial-gradient(circle at 30% 70%,${a}26 0 10px,transparent 11px),radial-gradient(circle at 55% 40%,${a}2e 0 26px,transparent 27px),radial-gradient(circle at 75% 85%,${a}22 0 14px,transparent 15px),radial-gradient(circle at 90% 30%,${a}30 0 8px,transparent 9px);animation:g-float ${dur(22)} linear infinite}${LIFT}`;
    if (an.bg === "stars") c += `@keyframes g-twinkle{50%{opacity:.25}}body:before{content:"";position:fixed;inset:0;z-index:0;pointer-events:none;background:radial-gradient(circle at 12% 18%,${a} 0 1.6px,transparent 2.4px),radial-gradient(circle at 34% 64%,${a} 0 1.2px,transparent 2px),radial-gradient(circle at 58% 22%,${a} 0 2px,transparent 2.8px),radial-gradient(circle at 81% 71%,${a} 0 1.4px,transparent 2.2px),radial-gradient(circle at 92% 12%,${a} 0 1.2px,transparent 2px),radial-gradient(circle at 6% 88%,${a} 0 1.8px,transparent 2.6px),radial-gradient(circle at 47% 92%,${a} 0 1.2px,transparent 2px);opacity:.8;animation:g-twinkle ${dur(3)} ease-in-out infinite}${LIFT}`;
    if (!c) return "";
    return `@media (prefers-reduced-motion:no-preference){${c}}@media print{*{animation:none!important}}`;
  }

  /* ---------- every single thing: its own look and its own animation ----------
   * d.els = { key: { v, color, fs, b, it, al, op, dx, dy, rot, sc, hide, in, loop, hov, dl, sp } }
   * key: "gp:<path>[#line]" (words you can type), "btn:<n>", "stk:<n>", or "css:body>tag:nth-child(n)>…" (anything else, on view v). */
  const EL_IN = [{ id: "", name: "None" }, { id: "fade", name: "Fade in" }, { id: "rise", name: "Rise up" }, { id: "drop", name: "Drop in" }, { id: "slide", name: "Slide from left" },
    { id: "slider", name: "Slide from right" }, { id: "zoom", name: "Zoom in" }, { id: "pop", name: "Pop" }, { id: "flip", name: "Flip up" }, { id: "blur", name: "Focus" }, { id: "spin", name: "Spin in" }, { id: "type", name: "Typewriter" }];
  const EL_LOOP = [{ id: "", name: "None" }, { id: "float", name: "Float" }, { id: "pulse", name: "Pulse" }, { id: "wiggle", name: "Wiggle" }, { id: "swing", name: "Swing" },
    { id: "bounce", name: "Bounce" }, { id: "spin", name: "Spin" }, { id: "glow", name: "Glow" }, { id: "blink", name: "Blink" }, { id: "rainbow", name: "Rainbow" }];
  const EL_HOV = [{ id: "", name: "None" }, { id: "grow", name: "Grow" }, { id: "shrink", name: "Shrink" }, { id: "tilt", name: "Tilt" }, { id: "glow", name: "Glow" }, { id: "fade", name: "Fade" }];
  const EL_KEYS = {
    fade: "from{opacity:0}", rise: "from{opacity:0;transform:translateY(24px)}", drop: "from{opacity:0;transform:translateY(-24px)}",
    slide: "from{opacity:0;transform:translateX(-40px)}", slider: "from{opacity:0;transform:translateX(40px)}", zoom: "from{opacity:0;transform:scale(.85)}",
    pop: "0%{opacity:0;transform:scale(.6)}70%{opacity:1;transform:scale(1.08)}100%{transform:none}", flip: "from{opacity:0;transform:perspective(700px) rotateX(-70deg)}",
    blur: "from{opacity:0;filter:blur(8px)}", spin: "from{opacity:0;transform:rotate(-200deg) scale(.5)}", type: "from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0 0 0 0)}",
  };
  const EL_LOOP_KEYS = {
    float: "50%{transform:translateY(-8px)}", pulse: "50%{transform:scale(1.07)}", wiggle: "0%,100%{transform:rotate(0)}25%{transform:rotate(-4deg)}75%{transform:rotate(4deg)}",
    swing: "0%,100%{transform:rotate(-6deg)}50%{transform:rotate(6deg)}", bounce: "0%,100%{transform:translateY(0)}40%{transform:translateY(-12px)}60%{transform:translateY(-4px)}",
    spin: "to{transform:rotate(360deg)}", glow: "50%{filter:drop-shadow(0 0 10px currentColor)}", blink: "50%{opacity:.35}", rainbow: "to{filter:hue-rotate(360deg)}",
  };
  const EL_LOOP_TIME = { float: 3, pulse: 1.8, wiggle: 1.2, swing: 2.4, bounce: 1.6, spin: 6, glow: 2.4, blink: 1.6, rainbow: 6 };
  const CSS_PATH_RE = /^body(>[a-z][a-z0-9]{0,15}:nth-child\(\d{1,4}\)){1,40}$/;
  function elSelector(key) {
    const m = /^(gp|btn|stk|css):(.+)$/.exec(String(key || "")); if (!m) return "";
    if (m[1] === "gp") return /^[\w.#-]{1,80}$/.test(m[2]) ? `[data-ge="${m[2]}"]` : "";
    if (m[1] === "btn") return /^\d{1,3}$/.test(m[2]) ? `.g-btn[data-btn="${m[2]}"]` : "";
    if (m[1] === "stk") return /^\d{1,3}$/.test(m[2]) ? `[data-stk="${m[2]}"]>*` : "";
    return CSS_PATH_RE.test(m[2]) ? m[2] : "";
  }
  const num = (v, lo, hi) => { const n = +v; return isFinite(n) ? Math.max(lo, Math.min(hi, n)) : null; };
  function elementsCss(d, kind, view, animate) {
    const els = d.els || {}, ids = Object.keys(els);
    if (!ids.length) return "";
    let look = "", motion = "", keys = new Set();
    ids.forEach((key, n) => {
      const e = els[key]; if (!e || typeof e !== "object") return;
      if (e.v && e.v !== view) return;
      const sel = elSelector(key); if (!sel) return;
      const r = [];
      if (okColor(e.color)) r.push(`color:${e.color}!important`);
      if (okColor(e.bg)) r.push(`background-color:${e.bg}!important`);
      const fs = num(e.fs, 8, 140); if (e.fs != null && fs) r.push(`font-size:${fs}px!important;line-height:1.25`);
      if (e.b != null) r.push(`font-weight:${e.b ? 700 : 400}!important`);
      if (e.it != null) r.push(`font-style:${e.it ? "italic" : "normal"}!important`);
      if (["left", "center", "right"].includes(e.al)) r.push(`text-align:${e.al}!important`);
      const ls = num(e.ls, -0.1, 0.6); if (e.ls != null && ls != null) r.push(`letter-spacing:${ls}em!important`);
      const lh = num(e.lh, 0.8, 3); if (e.lh != null && lh) r.push(`line-height:${lh}!important`);
      const z = num(e.z, -5, 50); if (e.z != null && z != null) r.push(`position:relative;z-index:${Math.round(z)}`);
      const op = num(e.op, 0.1, 1); if (e.op != null && op != null) r.push(`opacity:${op}`);
      const dx = num(e.dx, -800, 800) || 0, dy = num(e.dy, -800, 800) || 0; if (dx || dy) r.push(`translate:${dx}px ${dy}px;position:relative;z-index:2`);
      const rot = num(e.rot, -180, 180) || 0; if (rot) r.push(`rotate:${rot}deg`);
      const sc = num(e.sc, 0.3, 3); if (e.sc != null && sc && sc !== 1) r.push(`scale:${sc}`);
      if (e.hide) r.push("display:none!important");
      if (r.length) look += `${sel}{${r.join(";")}}`;
      if (e.mh) look += `@media (max-width:640px){${sel}{display:none!important}}`;
      if (!animate) return;
      const sp = { slow: 1.6, fast: 0.6 }[e.sp] || 1, dl = (num(e.dl, 0, 5) || 0), list_ = [];
      if (EL_KEYS[e.in]) { keys.add("in-" + e.in); list_.push(`g-ei-${e.in} ${(e.in === "type" ? 1.4 : 0.8) * sp}s ${e.in === "type" ? "steps(28)" : "cubic-bezier(.16,1,.3,1)"} ${dl}s both`); }
      if (EL_LOOP_KEYS[e.loop] && kind !== "resume") { keys.add("loop-" + e.loop); list_.push(`g-el-${e.loop} ${EL_LOOP_TIME[e.loop] * sp}s ${e.loop === "spin" || e.loop === "rainbow" ? "linear" : "ease-in-out"} ${(dl + (EL_KEYS[e.in] ? 0.8 * sp : 0)).toFixed(2)}s infinite`); }
      if (list_.length) motion += `${sel}{animation:${list_.join(",")}${e.in === "type" ? ";display:inline-block" : ""}}`;
      if (e.hov) {
        const base = sc && e.sc != null ? sc : 1;
        const h = { grow: `scale:${(base * 1.08).toFixed(3)}`, shrink: `scale:${(base * 0.94).toFixed(3)}`, tilt: `rotate:${rot + 4}deg`, glow: "filter:drop-shadow(0 0 8px currentColor)", fade: "opacity:.6" }[e.hov];
        if (h) motion += `${sel}{transition:scale .25s cubic-bezier(.16,1,.3,1),rotate .25s ease,filter .25s ease,opacity .25s ease}${sel}:hover{${h}}`;
      }
    });
    keys.forEach((k) => { const [t, id] = k.split("-"); motion += t === "in" ? `@keyframes g-ei-${id}{${EL_KEYS[id]}}` : `@keyframes g-el-${id}{${EL_LOOP_KEYS[id]}}`; });
    return look + (motion ? `@media (prefers-reduced-motion:no-preference){${motion}}@media print{[data-ge],[data-btn],[data-stk]>*{animation:none!important}}` : "");
  }

  /** The site's menu: Home, extra pages, and Blog (portfolio mode). Empty when there's only one page. */
  function menuItems(d, o) {
    const items = list(d.pages).filter((p) => has(p.title) && has(p.slug)).map((p) => ({ t: "page:" + p.slug, label: p.title }));
    if (o.blog && d.blogLink && d.blogLink.menu) items.push({ t: "blog", label: d.blogLink.label || "Blog" });
    return items;
  }
  function navHtml(d, o, cur) {
    const items = menuItems(d, o);
    if (!items.length) return "";
    return `<nav class="g-nav"><a href="${esc(o.link(null))}" class="${cur === "home" ? "on" : ""}">${esc(d.homeLabel || "Home")}</a>${items.map((x) =>
      `<a href="${esc(o.link(x.t))}" class="${cur === x.t ? "on" : ""}">${esc(x.label)}</a>`).join("")}</nav>`;
  }
  /** Turns a button's "goes to" into an address. Next/previous follow the menu (or the posts, on a post). */
  function buttonHref(to, d, o) {
    const view = normView(o.view);
    if (to === "home") return { href: o.link(null) };
    if (to === "top") return { href: "#top" };
    if (to === "about" || to === "blog" || to.startsWith("page:") || to.startsWith("post:")) return { href: o.link(to) };
    if (/^#[A-Za-z0-9_-]+$/.test(to)) return { href: to };
    if (to === "next" || to === "prev") {
      const step = to === "next" ? 1 : -1;
      let seq, cur;
      if (view.startsWith("post:") && o.posts && o.posts.length) { seq = o.posts.map((p) => "post:" + p.slug); cur = seq.indexOf(view); }
      else { seq = ["home"].concat(menuItems(d, o).map((x) => x.t)); cur = Math.max(0, seq.indexOf(view)); }
      const t = seq[cur + step];
      return t ? { href: o.link(t === "home" ? null : t) } : null;
    }
    const u = safeUrl(to, { allowMail: true });
    return u ? { href: u, ext: true } : null;
  }
  function buttonsHtml(d, o, force) {
    const lay = d.btnLayout || {};
    if (lay.place && !force) return "";
    const btns = list(d.buttons).map((b, bi) => [b, bi]).filter(([b]) => has(b.label) || b.icon || b.emoji).map(([b, bi]) => {
      const h = buttonHref(String(b.to || "").trim(), d, o);
      if (!h) return "";
      const ico = iconHtml(b), pos = b.iconPos || "left", only = pos === "only" && ico;
      const label = only ? `<span class="g-lbl" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">${esc(b.label)}</span>` : `<span class="g-lbl">${esc(b.label)}</span>`;
      const inner = pos === "right" ? label + ico : ico + label;
      return `<a data-btn="${bi}" class="g-btn${b.outline ? " alt" : ""}${only ? " icon-only" : ""}${pos === "right" ? " ico-right" : ""}" href="${esc(h.href)}"${h.ext ? ' target="_blank" rel="noopener noreferrer"' : ""}${only ? ` title="${esc(b.label)}"` : ""}>${inner}</a>`;
    }).join("");
    return btns ? `<div class="g-btns ${esc(lay.group || "")}">${btns}</div>` : "";
  }
  /** "post:x" / "page:x" / "blog" / "about" / "home". Older callers passed a bare post slug. */
  const normView = (v) => !v || v === "home" ? "home" : (v === "blog" || v === "about" || /^(post|page):/.test(v)) ? v : "post:" + v;

  /* ---------- portfolio mode: a resume that shows its owner's blog ----------
     o.blog = { name, posts: [{ title, slug, excerpt, body, cover_url, published_at }], url(postSlug) }  */
  function blogCards(o, max) {
    const posts = list(o.blog && o.blog.posts).slice(0, max || 99);
    if (!posts.length) return `<p class="details">No posts yet.</p>`;
    return `<div class="g-posts">${posts.map((p) => {
      const cover = safeImg(p.cover_url);
      return `<a class="g-post" href="${esc(o.blog.url(p.slug))}" target="_blank" rel="noopener">${cover ? `<img src="${esc(cover)}" alt="" loading="lazy">` : ""}
        <span class="g-post-date">${esc(fmtDate(p.published_at))}</span><b>${esc(p.title || "Untitled")}</b><span>${esc(p.excerpt || plainText(p.body, 110))}</span></a>`;
    }).join("")}</div>`;
  }
  /** Skills can point at a blog post that proves them. */
  function proofFor(d, o, skill) {
    const slug = d.skillProof && d.skillProof[skill];
    if (!slug || !o.blog) return "";
    const p = list(o.blog.posts).find((x) => x.slug === slug);
    return p ? o.blog.url(p.slug) : "";
  }

  /* ================================================================
     RESUMES
     ================================================================ */
  const RESUME_TEMPLATES = [
    { id: "classic", layout: "classic", name: "Classic", blurb: "Timeless, centered, recruiter-friendly", accent: "#1f3a5f", occasion: "Job hunting" },
    { id: "modern", layout: "modern", name: "Modern", blurb: "Colored sidebar with contact and skills", accent: "#0f766e", occasion: "Job hunting" },
    { id: "minimal", layout: "minimal", name: "Minimal", blurb: "Lots of white space, quietly confident", accent: "#111827", occasion: "Job hunting" },
    { id: "executive", layout: "classic", name: "Executive", blurb: "Polished serif and gold details for senior roles", accent: "#1b2a4a", occasion: "Senior & corporate", fonts: ["playfair"],
      extra: () => `.t-executive h1{font-family:'Playfair Display',Georgia,serif;letter-spacing:.02em}.t-executive header{border-bottom:3px double #b08d3c}.t-executive h2{color:#b08d3c;border-color:#e8dfc8}.t-executive .headline{font-family:'Playfair Display',Georgia,serif}` },
    { id: "bold", layout: "bold", name: "Bold", blurb: "Big header, made to be remembered", accent: "#c2410c", occasion: "Creative jobs" },
    { id: "creative", layout: "modern", name: "Creative", blurb: "Colorful sidebar and playful type for designers and artists", accent: "#7c3aed", occasion: "Creative jobs", fonts: ["poppins"],
      extra: (a) => `.t-creative aside{background:${a}}.t-creative,.t-creative h1,.t-creative main h2{font-family:Poppins,sans-serif}.t-creative main h2:after{background:${a};opacity:.5}.t-creative .item{background:#faf7ff;border-radius:12px;padding:12px 14px}` },
    { id: "student", layout: "minimal", name: "Fresh Start", blurb: "Friendly and light for students and first jobs", accent: "#0891b2", occasion: "Students & first job", fonts: ["nunito"],
      extra: (a) => `.t-student{font-family:Nunito,sans-serif;border-top:10px solid ${a}}.t-student h1{font-weight:800}.t-student h2{color:${a}}.t-student .chips span{background:${a}1a;padding:4px 10px;color:${a};border-radius:99px}.t-student .chips span:not(:last-child):after{content:""}` },
    { id: "tech", layout: "minimal", name: "Terminal", blurb: "Monospace headers for developers and engineers", accent: "#16a34a", occasion: "Tech & IT", fonts: ["space-mono"],
      extra: (a) => `.t-tech h1,.t-tech h2,.t-tech .when{font-family:'Space Mono',monospace}.t-tech h1:before{content:"> ";color:${a}}.t-tech h2{color:${a}}.t-tech h2:before{content:"# "}.t-tech section{border-top:1px dashed #d4d4d4}` },
    { id: "academic", layout: "classic", name: "Academic", blurb: "Formal and calm for scholarships, schools and research", accent: "#7f1d1d", occasion: "School & scholarships", fonts: ["merriweather"],
      extra: (a) => `.t-academic{font-family:Merriweather,Georgia,serif;font-size:14px}.t-academic h1{font-family:Merriweather,Georgia,serif;font-size:32px}.t-academic header{text-align:left;border-bottom:1px solid ${a}}.t-academic .contact{justify-content:flex-start}.t-academic .photo{margin:0 0 14px}.t-academic .summary{text-align:left}.t-academic .g-btns{justify-content:flex-start}` },
    { id: "editorial", layout: "minimal", name: "Editorial", blurb: "Big serif name and calm columns, like a magazine profile", accent: "#9a3412", occasion: "Job hunting", fonts: ["fraunces"],
      extra: (a) => `.t-editorial{padding:80px 84px}.t-editorial h1{font:600 56px/1 Fraunces,Georgia,serif;letter-spacing:-.035em;color:#141413}.t-editorial .headline{font:italic 400 20px Fraunces,Georgia,serif;color:${a};margin-top:10px}.t-editorial header{margin-bottom:36px;padding-bottom:30px;border-bottom:1px solid #141413}.t-editorial header+section,.t-editorial .g-navbar+section{border-top:0}.t-editorial .contact{color:#55524c}.t-editorial section{grid-template-columns:170px 1fr;border-top:1px solid #e7e2d9;padding:26px 0}.t-editorial h2{font:600 11.5px Inter,sans-serif;letter-spacing:.18em;color:#141413}.t-editorial .summary{font:400 19px/1.55 Fraunces,Georgia,serif;color:#2b2a27}.t-editorial .item h3{font-size:16.5px}.t-editorial .at{color:${a};font-weight:500}.t-editorial .when{font-variant-numeric:tabular-nums}@media (max-width:640px){.t-editorial{padding:40px 24px}.t-editorial h1{font-size:40px}}` },
    { id: "swiss", layout: "minimal", name: "Swiss", blurb: "Bold sans grid with one strong color, crisp and modern", accent: "#d9480f", occasion: "Creative jobs", fonts: ["inter"],
      extra: (a) => `.t-swiss{padding:0 0 64px;border-top:14px solid ${a}}.t-swiss header{padding:56px 72px 40px;margin:0;display:block}.t-swiss .photo{float:right;width:110px;height:110px;border-radius:0!important}.t-swiss h1{font:800 64px/.95 Inter,sans-serif;letter-spacing:-.05em;color:#111;text-transform:none}.t-swiss .headline{font-weight:600;font-size:19px;color:${a};margin-top:14px}.t-swiss .contact{margin-top:18px;font-weight:500;color:#111}.t-swiss section{margin:0 72px;grid-template-columns:180px 1fr;border-top:2px solid #111;padding:20px 0}.t-swiss h2{color:#111;font-weight:800;font-size:13px;letter-spacing:.06em}.t-swiss h2:before{content:"";display:inline-block;width:9px;height:9px;background:${a};margin-right:8px;vertical-align:1px}.t-swiss .summary{font-size:19px;line-height:1.5;font-weight:500;color:#111}.t-swiss .chips span{font-weight:600}@media (max-width:640px){.t-swiss header{padding:36px 24px 28px}.t-swiss section{margin:0 24px}.t-swiss h1{font-size:46px}}` },
    { id: "ledger", layout: "classic", name: "Ledger", blurb: "Black-and-white serif elegance for senior and formal roles", accent: "#141413", occasion: "Senior & corporate", fonts: ["lora"],
      extra: (a) => `.t-ledger{font-family:Lora,Georgia,serif;padding:72px 80px}.t-ledger header{border-bottom:0;padding-bottom:8px}.t-ledger h1{font:500 40px/1.1 Lora,Georgia,serif;letter-spacing:.14em;text-transform:uppercase;color:${a}}.t-ledger .headline{font-style:normal;letter-spacing:.08em;text-transform:uppercase;font-size:13px;color:#6b665e;margin-top:12px}.t-ledger .contact{font-family:Inter,sans-serif;font-size:13px;color:#444}.t-ledger h2{display:flex;align-items:center;gap:14px;border:0;font:500 12px Inter,sans-serif;letter-spacing:.24em;color:${a};padding:0}.t-ledger h2:before,.t-ledger h2:after{content:"";flex:1;height:1px;background:#cfc9be}.t-ledger .summary{font-style:italic;font-size:16px;color:#333;max-width:600px;margin:0 auto}.t-ledger .item h3{font-family:Lora,Georgia,serif;font-weight:600}.t-ledger .chips span{background:none;border:1px solid #d9d4ca;border-radius:2px}@media (max-width:640px){.t-ledger{padding:40px 22px}.t-ledger h1{font-size:28px}}` },
    { id: "spotlight", layout: "bold", name: "Spotlight", blurb: "Dark, dramatic header for performers, hosts and freelancers", accent: "#f59e0b", occasion: "Freelance & gigs", fonts: ["bebas"],
      extra: (a) => `.t-spotlight header{background:#111}.t-spotlight h1{font-family:'Bebas Neue',Impact,sans-serif;font-size:76px;font-weight:400;letter-spacing:.03em;color:${a}}.t-spotlight .photo{border-color:${a}}` },
    { id: "rail", layout: "rail", name: "Right Rail", blurb: "Story on the left, skills and contact in a slim right column", accent: "#2563eb", occasion: "Job hunting" },
    { id: "split", layout: "split", name: "Split Hero", blurb: "Half color block, half details, then two columns", accent: "#be123c", occasion: "Creative jobs" },
    { id: "timeline", layout: "timeline", name: "Timeline", blurb: "Your jobs and schools on a vertical timeline", accent: "#0f766e", occasion: "Senior & corporate" },
    { id: "cards", layout: "cards", name: "Card Grid", blurb: "Each section in its own card, tiled", accent: "#7c3aed", occasion: "Freelance & gigs" },
    { id: "columns", layout: "columns", name: "Newspaper", blurb: "Huge name, text flows in two columns", accent: "#111827", occasion: "Creative jobs" },
  ];

  const RESUME_SAMPLE = {
    name: "Harper Sorelia",
    headline: "Product Designer",
    highlights: "6+ years designing apps people love\nCut sign-up drop-off by 31%\nOrdering app used by 200,000 people a month",
    email: "harper@example.com",
    phone: "+63 917 555 0123",
    location: "Makati, Philippines",
    website: "harpersorelia.example.com",
    photo: "",
    summary: "Product designer with 6 years of experience turning messy problems into simple, friendly apps. I love research, tidy design systems and teams that ship.",
    experience: [
      { role: "Senior Product Designer", company: "Bayani Pay", location: "Taguig", start: "2022", end: "Present",
        bullets: "Redesigned the sign-up flow and cut drop-off by 31%\nBuilt the company's first design system, used by 4 product teams\nMentored 3 junior designers" },
      { role: "UX Designer", company: "Kalye Foods", location: "Quezon City", start: "2019", end: "2022",
        bullets: "Designed the ordering app used by 200,000 people every month\nRan weekly user interviews with riders and restaurant owners" },
    ],
    education: [
      { school: "University of the Philippines Diliman", degree: "BS Computer Science", start: "2015", end: "2019", details: "Cum laude" },
    ],
    skills: "Figma, User research, Prototyping, Design systems, HTML & CSS, Workshop facilitation",
    projects: [
      { name: "Jeepney Route Finder", link: "github.com/harpersorelia/jeepney", description: "Side project that helps commuters find the right jeepney. 12,000 users." },
    ],
    languages: "English, Filipino, basic Japanese",
  };

  /** Contact details marked private never reach the live site (they still print on your PDF). */
  const PRIVATE_KEYS = ["email", "phone", "location", "website", "linkedin", "portfolio", "photo"];
  function privateSet(d) { return new Set(list(d && d.private).filter((k) => PRIVATE_KEYS.includes(k))); }
  function resumeParts(d, ed) {
    const priv = privateSet(d);
    // In the editor (ed), text carries data-gp="path" so it can be tapped and edited right on the preview.
    const els = d.els || {};
    const g = (path, line) => (ed ? ` data-gp="${esc(path)}"${line != null ? ` data-gl="${line}"` : ""}` : "")
      + (els["gp:" + path + (line != null ? "#" + line : "")] ? ` data-ge="${esc(path + (line != null ? "#" + line : ""))}"` : "");
    const contact = [
      has(d.email) && { k: "email", label: d.email, href: safeUrl(d.email, { allowMail: true }), icon: "✉" },
      has(d.phone) && { k: "phone", label: d.phone, href: safeUrl("tel:" + String(d.phone).replace(/[^\d+]/g, ""), { allowMail: true }), icon: "☎" },
      has(d.location) && { k: "location", label: d.location, icon: "⌂" },
      has(d.website) && { k: "website", label: prettyUrl(d.website), href: safeUrl(d.website), icon: "↗" },
      has(d.linkedin) && { k: "linkedin", label: prettyUrl(d.linkedin), href: safeUrl(d.linkedin), icon: "in" },
      has(d.portfolio) && { k: "portfolio", label: prettyUrl(d.portfolio), href: safeUrl(d.portfolio), icon: "↗" },
    ].filter(Boolean).filter((c) => ed || !priv.has(c.k));
    const contactHtml = (sep) => contact.map((c) => {
      const inner = `<span class="ico" aria-hidden="true">${c.icon}</span><span${g(c.k)}>${esc(c.label)}</span>`, pc = ed && priv.has(c.k) ? ' class="g-priv" title="Private: only you see this. It stays off your live site."' : "";
      return c.href ? `<a href="${esc(c.href)}"${pc} target="_blank" rel="noopener noreferrer">${inner}</a>` : `<span${pc}>${inner}</span>`;
    }).join(sep || "");
    const skills = String(d.skills || "").split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
    const languages = String(d.languages || "").split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
    const dates = (a, b, base) => ed ? [has(a) && `<span${g(base + ".start")}>${esc(a)}</span>`, has(b) && `<span${g(base + ".end")}>${esc(b)}</span>`].filter(Boolean).join(" – ")
      : [a, b].filter(has).map(esc).join(" – ");
    const bullets = (t, path) => {
      // keep each line's original number so a tap edits exactly that line
      const items = String(t || "").split("\n").map((s, n) => [s.replace(/^\s*(?:[-–—•*·▪●◦‣➢>]|\d{1,2}[.)])\s+|^\s*[•▪●◦‣➢]\s*/, "").trim(), n]).filter((x) => x[0]);
      return items.length ? `<ul>${items.map(([b, n]) => `<li${g(path, n)}>${inline(b)}</li>`).join("")}</ul>` : "";
    };
    const idx = (arr, keep) => list(arr).map((x, i) => [x || {}, i]).filter(([x]) => keep(x));
    const item = (path) => ed ? ` data-gi="${path}"` : "";
    // Back-to-back roles at the same company read as a promotion: the company shows once, the next roles tuck under it.
    const expList = idx(d.experience, (x) => has(x.role) || has(x.company)), sameCo = (a, b) => a && b && has(a.company) && String(a.company).trim().toLowerCase() === String(b.company || "").trim().toLowerCase();
    const experience = expList.map(([x, i], n) => { const promo = n > 0 && sameCo(expList[n - 1][0], x); return `
      <div class="item${promo ? " g-promo" : ""}"${item("experience." + i)}>
        <div class="item-head"><h3><span${g(`experience.${i}.role`)}>${esc(x.role)}</span>${has(x.company) && !promo ? `<span class="at"> · <span${g(`experience.${i}.company`)}>${esc(x.company)}</span></span>` : ""}</h3>
          <div class="when">${dates(x.start, x.end, "experience." + i)}</div></div>
        ${has(x.location) ? `<div class="where"${g(`experience.${i}.location`)}>${esc(x.location)}</div>` : ""}
        ${bullets(x.bullets, `experience.${i}.bullets`)}
      </div>`; }).join("");
    const education = idx(d.education, (x) => has(x.school) || has(x.degree)).map(([x, i]) => `
      <div class="item"${item("education." + i)}>
        <div class="item-head"><h3><span${g(`education.${i}.${has(x.degree) ? "degree" : "school"}`)}>${esc(x.degree || x.school)}</span>${has(x.degree) && has(x.school) ? `<span class="at"> · <span${g(`education.${i}.school`)}>${esc(x.school)}</span></span>` : ""}</h3>
          <div class="when">${dates(x.start, x.end, "education." + i)}</div></div>
        ${has(x.details) ? `<p class="details"${g(`education.${i}.details`)}>${inline(x.details)}</p>` : ""}
      </div>`).join("");
    const projects = idx(d.projects, (x) => has(x.name)).map(([x, i]) => {
      const u = safeUrl(x.link);
      return `<div class="item"${item("projects." + i)}><div class="item-head"><h3${g(`projects.${i}.name`)}>${esc(x.name)}</h3>
        ${u ? `<a class="when" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(prettyUrl(x.link))} ↗</a>` : ""}</div>
        ${has(x.description) ? `<p class="details"${g(`projects.${i}.description`)}>${inline(x.description)}</p>` : ""}</div>`;
    }).join("");
    const section = (title, body, key) => body ? `<section${ed && key ? ` data-gsec="${esc(key)}"` : ""}><h2>${title}</h2>${body}</section>` : "";
    const chips = (arr, path) => arr.length ? `<div class="chips"${path ? g(path) : ""}>${arr.map((s) => `<span>${esc(s)}</span>`).join("")}</div>` : "";
    const photo = ed || !priv.has("photo") ? safeImg(d.photo) : null, phPriv = ed && priv.has("photo") ? " g-priv" : "";
    return { contact, contactHtml, skills, languages, experience, education, projects, section, chips,
      photoHtml: photo ? `<img class="photo${phPriv}" src="${esc(photo)}" alt="${esc(d.name || "Photo")}">` : "",
      g, summary: has(d.summary) ? `<p class="summary"${g("summary")}${ed ? ' data-gsec="summary"' : ""}>${inline(d.summary)}</p>` : "" };
  }

  const RESUME_BASE_CSS = `.g-priv{outline:1.5px dashed rgba(127,127,127,.6);outline-offset:2px;border-radius:4px;opacity:.75}@media print{.g-priv{outline:0;opacity:1}}

*{box-sizing:border-box}html,body{margin:0}
body{background:#e9e7e2;color:#1d1d1f;font:15px/1.55 Inter,system-ui,-apple-system,'Segoe UI',Arial,sans-serif;-webkit-font-smoothing:antialiased}
.page{max-width:860px;margin:32px auto;background:#fff;box-shadow:0 10px 40px rgba(0,0,0,.08);border-radius:6px;overflow:hidden}
a{color:inherit}h1,h2,h3{margin:0}
.item{margin:0 0 18px}.item:last-child{margin-bottom:0}
.item-head{display:flex;justify-content:space-between;gap:12px;align-items:baseline;flex-wrap:wrap}
.item h3{font-size:16px;font-weight:650}.at{font-weight:500;color:#555}
.g-hl{margin:0 0 26px;padding:14px 18px;border-left:3px solid #1f3a5f;background:rgba(127,127,127,.06);border-radius:0 8px 8px 0;break-inside:avoid}
.g-hl-k{display:block;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;opacity:.7;margin-bottom:6px}
.g-hl ul{margin:0;padding:0;list-style:none;display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:6px 22px}
.g-hl li{font-weight:600;font-size:14.5px;line-height:1.4}
.r-minimal .g-hl{grid-column:1/-1}
.when{color:#6b6b6b;font-size:13.5px;white-space:nowrap;text-decoration:none}
.where{color:#6b6b6b;font-size:13.5px;margin-top:1px}
.item ul{margin:6px 0 0;padding-left:18px}.item li{margin:3px 0}
.item.g-promo{margin-top:-8px;padding-left:14px;border-left:2px solid rgba(127,127,127,.28)}
.details{margin:4px 0 0;color:#3a3a3a}
.chips{display:flex;flex-wrap:wrap;gap:6px}.chips span{padding:4px 10px;border-radius:99px;font-size:13px;background:#f1f1f1}
.ico{display:inline-block;width:1.2em;opacity:.7}
.photo{width:120px;height:120px;border-radius:50%;object-fit:cover}
.empty{padding:80px 40px;text-align:center;color:#888}
@media (max-width:640px){.page{margin:0;border-radius:0}}
@page{size:auto;margin:0}@media print{body{background:#fff}.page{margin:0;box-shadow:none;max-width:none;border-radius:0;padding:12mm 0;-webkit-box-decoration-break:clone;box-decoration-break:clone}.no-print{display:none!important}a{text-decoration:none}h2,h3,.item-head{break-after:avoid;page-break-after:avoid}.item,li,.chips{break-inside:avoid;page-break-inside:avoid}}`;

  const RESUME_CSS = {
    rail: (a) => `
.r-rail .cols{display:grid;grid-template-columns:1fr 250px}
.r-rail main{padding:52px 44px 52px 56px}.r-rail aside{background:${a}0f;border-left:3px solid ${a};padding:52px 26px}
.r-rail header{display:flex;gap:18px;align-items:center;margin-bottom:28px}.r-rail .photo{width:84px;height:84px;border-radius:50%;object-fit:cover}
.r-rail h1{font-size:36px;letter-spacing:-.02em}.r-rail .headline{color:${a};font-weight:600;margin-top:4px}
.r-rail h2{font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:${a};margin:0 0 12px}
.r-rail main section{margin-bottom:26px}.r-rail aside section{margin-bottom:24px}
.r-rail .contact>a,.r-rail .contact>span{display:block;text-decoration:none;margin:5px 0;font-size:13.5px;word-break:break-word}.r-rail .ico{display:none}
.r-rail .chips{display:flex;flex-wrap:wrap;gap:6px}.r-rail .chips span,.r-rail .chips a{font-size:13px;padding:3px 9px;border-radius:6px;background:#fff;border:1px solid ${a}33;text-decoration:none}
@media (max-width:700px){.r-rail .cols{grid-template-columns:1fr}.r-rail main{padding:32px 24px}.r-rail aside{border-left:0;border-top:3px solid ${a}}}`,
    split: (a) => `
.r-split header{display:grid;grid-template-columns:1.1fr 1fr;min-height:220px}
.r-split .hero{background:${a};color:#fff;padding:48px 44px;display:flex;flex-direction:column;justify-content:flex-end}
.r-split .hero h1{font-size:42px;line-height:1.02;letter-spacing:-.03em}.r-split .hero .headline{opacity:.9;margin-top:8px;font-weight:500}
.r-split .photo{width:76px;height:76px;border-radius:12px;object-fit:cover;margin-bottom:18px;border:3px solid #fff}
.r-split .det{padding:48px 40px;display:flex;flex-direction:column;justify-content:flex-end;gap:12px}
.r-split .contact>a,.r-split .contact>span{display:block;text-decoration:none;margin:3px 0;font-size:14px}.r-split .ico{color:${a};margin-right:6px}
.r-split .cols{display:grid;grid-template-columns:1fr 240px;gap:40px;padding:40px 44px 52px}
.r-split h2{font-size:13px;letter-spacing:.12em;text-transform:uppercase;margin:0 0 12px;padding-bottom:6px;border-bottom:2px solid ${a}}
.r-split section{margin-bottom:26px}
.r-split .chips{display:flex;flex-wrap:wrap;gap:6px}.r-split .chips span,.r-split .chips a{font-size:13px;padding:3px 9px;border-radius:99px;background:${a}14;text-decoration:none}
@media (max-width:700px){.r-split header,.r-split .cols{grid-template-columns:1fr}.r-split .cols{padding:28px 24px}}`,
    timeline: (a) => `
.r-timeline{padding:52px 60px}
.r-timeline header{display:flex;gap:22px;align-items:center;margin-bottom:34px}.r-timeline .photo{width:92px;height:92px;border-radius:50%;object-fit:cover;border:3px solid ${a}}
.r-timeline h1{font-size:38px;letter-spacing:-.02em}.r-timeline .headline{color:${a};font-weight:600;margin:4px 0 8px}
.r-timeline .contact{display:flex;flex-wrap:wrap;gap:4px 16px;font-size:13.5px}.r-timeline .contact a{text-decoration:none}.r-timeline .ico{color:${a}}
.r-timeline section{margin-bottom:28px}.r-timeline h2{font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:${a};margin:0 0 16px}
.r-timeline [data-gsec=experience] .item,.r-timeline [data-gsec=education] .item,.r-timeline section:has(.item) .item{position:relative;padding:0 0 4px 26px;border-left:2px solid ${a}40;margin:0;padding-bottom:18px}
.r-timeline section .item:before{content:"";position:absolute;left:-7px;top:5px;width:12px;height:12px;border-radius:50%;background:#fff;border:2px solid ${a}}
.r-timeline .when{display:inline-block;font-size:12.5px;font-weight:600;color:${a}}
.r-timeline .chips{display:flex;flex-wrap:wrap;gap:6px}.r-timeline .chips span,.r-timeline .chips a{font-size:13px;padding:3px 10px;border:1px solid ${a}55;border-radius:99px;text-decoration:none}
@media (max-width:640px){.r-timeline{padding:32px 22px}}`,
    cards: (a) => `
.page.r-cards{background:transparent;box-shadow:none;max-width:900px}
.r-cards header{display:flex;gap:20px;align-items:center;background:${a};color:#fff;padding:34px 36px;border-radius:16px;margin-bottom:16px}
.r-cards .photo{width:88px;height:88px;border-radius:16px;object-fit:cover}.r-cards h1{font-size:36px;letter-spacing:-.02em}.r-cards .headline{opacity:.9;margin:2px 0 8px}
.r-cards .contact{display:flex;flex-wrap:wrap;gap:4px 16px;font-size:13.5px}.r-cards .contact a{text-decoration:none}
.r-cards .body{display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:start}
.r-cards .body>section,.r-cards .body>.summary,.r-cards .body>.g-hl{background:#fff;border-radius:14px;padding:22px 24px;box-shadow:0 1px 3px rgba(0,0,0,.06);margin:0;border:1px solid rgba(0,0,0,.05)}
.r-cards .body>.summary,.r-cards .body>.g-hl,.r-cards .body>[data-gsec=experience]{grid-column:1/-1}
.r-cards h2{font-size:12.5px;letter-spacing:.14em;text-transform:uppercase;color:${a};margin:0 0 12px}
.r-cards .chips{display:flex;flex-wrap:wrap;gap:6px}.r-cards .chips span,.r-cards .chips a{font-size:13px;padding:3px 10px;border-radius:8px;background:${a}12;text-decoration:none}
@media (max-width:700px){.r-cards .body{grid-template-columns:1fr}}@media print{.r-cards .body>section{box-shadow:none}}`,
    columns: (a) => `
.r-columns{padding:48px 56px}
.r-columns header{display:grid;grid-template-columns:1fr auto auto;gap:24px;align-items:end;border-bottom:6px solid #111;padding-bottom:18px;margin-bottom:24px}
.r-columns h1{font:800 64px/.9 Georgia,'Times New Roman',serif;letter-spacing:-.04em}
.r-columns .hside{font-size:13px;text-align:right}.r-columns .headline{font-weight:700;color:${a};text-transform:uppercase;letter-spacing:.08em;margin-bottom:6px}
.r-columns .contact>a,.r-columns .contact>span{display:block;text-decoration:none}.r-columns .ico{display:none}
.r-columns .photo{width:86px;height:86px;object-fit:cover;filter:grayscale(1)}
.r-columns .body{column-count:2;column-gap:40px;column-rule:1px solid #ddd}
.r-columns section,.r-columns .item,.r-columns .g-hl{break-inside:avoid}.r-columns section{margin-bottom:22px}
.r-columns h2{font:700 13px Georgia,serif;text-transform:uppercase;letter-spacing:.16em;border-top:2px solid #111;padding-top:6px;margin:0 0 10px}
.r-columns .summary{font:italic 17px/1.5 Georgia,serif}
.r-columns .chips span,.r-columns .chips a{display:inline-block;margin:0 10px 4px 0;font-size:13.5px;text-decoration:none}
@media (max-width:700px){.r-columns{padding:30px 22px}.r-columns .body{column-count:1}.r-columns header{grid-template-columns:1fr}.r-columns .hside{text-align:left}.r-columns h1{font-size:44px}}`,
    classic: (a) => `
.r-classic{padding:56px 64px}
.r-classic header{text-align:center;border-bottom:2px solid ${a};padding-bottom:20px;margin-bottom:24px}
.r-classic .photo{margin:0 auto 14px;display:block}
.r-classic h1{font:700 38px/1.1 Lora,Georgia,serif;color:${a}}
.r-classic .headline{font:italic 18px Lora,Georgia,serif;color:#555;margin-top:6px}
.r-classic .contact{display:flex;justify-content:center;flex-wrap:wrap;gap:6px 20px;margin-top:14px;font-size:14px}
.r-classic .contact a{text-decoration:none}
.r-classic section{margin-top:26px}
.r-classic h2{font:600 13px Inter,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:${a};border-bottom:1px solid #ddd;padding-bottom:6px;margin-bottom:14px}
.r-classic .summary{margin:0;font-size:15.5px;text-align:center;color:#333}
@media (max-width:640px){.r-classic{padding:32px 22px}}`,
    modern: (a) => `
.r-modern{display:grid;grid-template-columns:290px 1fr;min-height:1000px}
.r-modern aside{background:${a};color:#fff;padding:44px 30px}
.r-modern aside .photo{border:4px solid rgba(255,255,255,.35);margin-bottom:20px}
.r-modern aside h1{font:700 32px/1.1 'Space Grotesk',Inter,sans-serif}
.r-modern aside .headline{opacity:.85;margin-top:8px;font-size:16px}
.r-modern aside h2{font-size:12px;letter-spacing:.16em;text-transform:uppercase;opacity:.75;margin:30px 0 10px}
.r-modern aside .contact a,.r-modern aside .contact span{display:block;text-decoration:none;margin:6px 0;font-size:14px;word-break:break-word}
.r-modern aside .chips span{background:rgba(255,255,255,.16);color:#fff}
.r-modern main{padding:44px 42px}
.r-modern main section{margin-bottom:30px}
.r-modern main h2{font:700 20px 'Space Grotesk',Inter,sans-serif;color:${a};margin-bottom:14px;display:flex;align-items:center;gap:10px}
.r-modern main h2:after{content:"";flex:1;height:2px;background:${a};opacity:.18}
.r-modern .summary{margin:0 0 30px;font-size:16px;color:#333}
@media (max-width:720px){.r-modern{grid-template-columns:1fr;min-height:0}.r-modern aside,.r-modern main{padding:30px 22px}}
@media print{.r-modern{-webkit-print-color-adjust:exact;print-color-adjust:exact}}`,
    minimal: (a) => `
.r-minimal{padding:72px 80px}
.r-minimal header{display:flex;gap:28px;align-items:center;margin-bottom:44px}
.r-minimal .photo{width:96px;height:96px}
.r-minimal h1{font-size:34px;font-weight:600;letter-spacing:-.02em;color:${a}}
.r-minimal .headline{color:#777;font-size:17px;margin-top:4px}
.r-minimal .contact{display:flex;flex-wrap:wrap;gap:4px 18px;margin-top:10px;font-size:13.5px;color:#555}
.r-minimal .contact a{text-decoration:none}.r-minimal .ico{display:none}
.r-minimal section{display:grid;grid-template-columns:150px 1fr;gap:24px;padding:22px 0;border-top:1px solid #eee}
.r-minimal section>h2{grid-row:1/span 40}.r-minimal section>:not(h2){grid-column:2}.r-minimal section{row-gap:0}
.r-minimal h2{font-size:13px;font-weight:600;color:#999;text-transform:uppercase;letter-spacing:.1em;padding-top:2px}
.r-minimal .summary{margin:0 0 8px;font-size:17px;line-height:1.6;color:#333}
.r-minimal .chips span{background:none;padding:0;font-size:14.5px}.r-minimal .chips span:not(:last-child):after{content:" ·";color:#bbb}
@media (max-width:640px){.r-minimal{padding:36px 22px}.r-minimal section{grid-template-columns:1fr;gap:8px}.r-minimal section>h2{grid-row:auto}.r-minimal section>:not(h2){grid-column:auto}.r-minimal header{flex-direction:column;align-items:flex-start}}`,
    bold: (a) => `
.r-bold header{background:${a};color:#fff;padding:54px 60px 46px;position:relative}
.r-bold header .inner{display:flex;gap:30px;align-items:center}
.r-bold .photo{width:130px;height:130px;border:5px solid #fff}
.r-bold h1{font:700 54px/1 Fraunces,Georgia,serif;letter-spacing:-.02em}
.r-bold .headline{font-size:20px;opacity:.9;margin-top:10px}
.r-bold .contact{display:flex;flex-wrap:wrap;gap:8px;margin-top:20px}
.r-bold .contact a,.r-bold .contact span{background:rgba(255,255,255,.16);padding:6px 12px;border-radius:99px;text-decoration:none;font-size:13.5px}
.r-bold .body{padding:40px 60px 54px}
.r-bold .summary{font:500 20px/1.5 Fraunces,Georgia,serif;margin:0 0 30px;color:#222}
.r-bold section{margin-bottom:32px}
.r-bold h2{display:inline-block;font:800 13px Inter,sans-serif;letter-spacing:.14em;text-transform:uppercase;background:${a}1f;color:${a};padding:6px 12px;border-radius:6px;margin-bottom:16px}
.r-bold .item{border-left:3px solid ${a}33;padding-left:16px}
@media (max-width:640px){.r-bold header{padding:34px 22px}.r-bold header .inner{flex-direction:column;align-items:flex-start}.r-bold h1{font-size:38px}.r-bold .body{padding:28px 22px}}
@media print{.r-bold header{-webkit-print-color-adjust:exact;print-color-adjust:exact}}`,
  };

  function renderResume(data, templateId, opts) {
    const o = Object.assign({ view: "home", link: (s) => (s ? "#" + s : "#") }, opts || {});
    CUR_LANG = o.lang && siteLangs(data).more.includes(o.lang) ? o.lang : "";
    const d = pageLook(applyLang(data || {}, o.lang), o.view);
    const view = normView(o.view);
    const t = RESUME_TEMPLATES.find((x) => x.id === templateId) || RESUME_TEMPLATES[0];
    const L = t.layout || t.id;
    const a = safeColor(d.accent, t.accent); o._a = a;
    const ed = !!o.edit && view === "home";
    const p = resumeParts(d, ed), g = p.g;
    const name = ed || (d.els || {})["gp:name"] ? `<span${g("name")}>${esc(d.name || "Your Name")}</span>` : esc(d.name || "Your Name");
    const headline = has(d.headline) ? `<div class="headline"${g("headline")}>${esc(d.headline)}</div>` : "";
    const ttl = (k, def) => `<span${g("titles." + k)}>${esc(d.titles && d.titles[k] || def)}</span>`;
    const hidden = new Set(list(d.hidden));
    const nav = navHtml(d, o, view);
    const btns = buttonsHtml(d, o);
    const wrap = (h) => placeButtons(d, o, h);
    const css = RESUME_BASE_CSS + FX_CSS + LANG_CSS + `.g-hl{border-left-color:${a}}` + RESUME_CSS[L](a) + (t.extra ? t.extra(a) : "") + styleCss(d, "resume", a, t) + bgCss(d, "resume", a) + (o.animate === false ? "" : animCss(d, "resume", a)) + elementsCss(d, "resume", view, o.animate !== false);
    const fonts = fontsUrl([...(t.fonts || []), (d.style || {}).headFont, (d.style || {}).bodyFont]);

    // An extra page (Portfolio, About me, …)
    if (view.startsWith("page:")) {
      const pg = list(d.pages).find((x) => "page:" + x.slug === view);
      const html = `${nav ? `<div class="g-navbar">${nav}</div>` : ""}<div class="page g-page t-${t.id}"><div class="g-page-in">
        ${pg ? `<h1 class="g-title">${esc(pg.title)}</h1><div class="content">${markdown(pg.body) || ""}</div>` : `<p>That page isn't here anymore.</p>`}
        <p style="margin-top:28px"><a href="${esc(o.link(null))}">← Back to ${name}</a></p></div></div>`;
      return { title: (pg ? pg.title + " · " : "") + (d.name || "Resume"), description: plainText(pg ? pg.body : "", 160), css, html: wrap(html), fonts , lang: CUR_LANG || siteLangs(data).base };
    }
    // Portfolio mode: the owner's blog, inside the resume site
    if (view === "blog") {
      const html = `${nav ? `<div class="g-navbar">${nav}</div>` : ""}<div class="page g-page t-${t.id}"><div class="g-page-in">
        <h1 class="g-title">${esc((o.blog && o.blog.name) || "Blog")}</h1>${o.blog ? blogCards(o) : `<p>The blog isn't connected.</p>`}
        <p style="margin-top:28px"><a href="${esc(o.link(null))}">← Back to ${name}</a></p></div></div>`;
      return { title: ((o.blog && o.blog.name) || "Blog") + " · " + (d.name || "Resume"), description: "", css, html: wrap(html), fonts , lang: CUR_LANG || siteLangs(data).base };
    }
    const skillChips = (arr) => arr.length ? `<div class="chips">${arr.map((x) => { const u = proofFor(d, o, x);
      return u ? `<a class="proof" href="${esc(u)}" target="_blank" rel="noopener" title="Read the proof on my blog">${esc(x)} ✓</a>` : `<span>${esc(x)}</span>`; }).join("")}</div>`.replace('<div class="chips">', `<div class="chips"${g("skills")}>`) : "";

    // Sections in the order the person chose; skills/languages live in the sidebar for sidebar layouts.
    const sidebar = L === "modern" || L === "rail" || L === "split";
    const blocks = {
      summary: () => hidden.has("summary") ? "" : (L === "minimal" ? (p.summary ? `<section${ed ? ' data-gsec="summary"' : ""}><h2>About</h2><div>${p.summary.replace(' data-gsec="summary"', "")}</div></section>` : "") : p.summary),
      experience: () => p.section(ttl("experience", "Experience"), p.experience, "experience"),
      education: () => p.section(ttl("education", "Education"), p.education, "education"),
      projects: () => p.section(ttl("projects", "Projects"), p.projects, "projects"),
      skills: () => sidebar ? "" : p.section(ttl("skills", "Skills"), skillChips(p.skills), "skills"),
      blog: () => o.blog && d.blogLink && d.blogLink.latest ? p.section(ttl("blog", "From my blog"), blogCards(o, 3), "blog") : "",
      languages: () => sidebar ? "" : p.section(ttl("languages", "Languages"), p.chips(p.languages, "languages"), "languages"),
    };
    list(d.custom).forEach((c, ci) => { if (c && c.id) blocks["c:" + c.id] = () => has(c.title) || has(c.body)
      ? `<section class="g-custom"${ed ? ` data-gsec="c:${esc(c.id)}"` : ""}><h2${g(`custom.${ci}.title`)}>${esc(c.title || "")}</h2><div class="content"${g(`custom.${ci}.body`)}>${markdown(c.body)}</div></section>` : ""; });
    const order = resumeOrder(d);
    const hl = hidden.has("highlights") ? [] : highlightLines(d);
    const hlN = String(d.highlights || "").split("\n").map((x, n) => [x.trim(), n]).filter((x) => x[0].replace(/^\s*(?:[-*•●▪◦➢]|\d+[.)])\s*/, "")).map((x) => x[1]);
    const hlHtml = hl.length ? `<div class="g-hl"><span class="g-hl-k">At a glance</span><ul>${hl.map((x, k) => `<li${g("highlights", hlN[k])}>${inline(x)}</li>`).join("")}</ul></div>` : "";
    const body = hlHtml + order.filter((k) => !hidden.has(k) && blocks[k]).map((k) => blocks[k]()).join("");
    const contact = hidden.has("contact") ? "" : p.contactHtml();

    let html;
    const side = (withContact) => `${withContact && p.contact.length && contact ? `<section><h2>Contact</h2><div class="contact">${contact}</div></section>` : ""}
        ${p.skills.length && !hidden.has("skills") ? `<section><h2>${ttl("skills", "Skills")}</h2>${skillChips(p.skills)}</section>` : ""}
        ${p.languages.length && !hidden.has("languages") ? `<section><h2>${ttl("languages", "Languages")}</h2>${p.chips(p.languages, "languages")}</section>` : ""}`;
    if (L === "rail") {
      html = `<div class="page r-rail t-${t.id}"><div class="cols"><main><header>${p.photoHtml}<div><h1>${name}</h1>${headline}${btns}</div></header>${body}</main>
        <aside>${side(true)}</aside></div></div>`;
    } else if (L === "split") {
      html = `<div class="page r-split t-${t.id}"><header><div class="hero">${p.photoHtml}<h1>${name}</h1>${headline}</div>
        <div class="det"><div class="contact">${contact}</div>${btns}</div></header><div class="cols"><main>${body}</main><aside>${side(false)}</aside></div></div>`;
    } else if (L === "timeline" || L === "cards" || L === "columns") {
      const hdr = L === "columns"
        ? `<header><h1>${name}</h1><div class="hside">${headline}<div class="contact">${contact}</div>${btns}</div>${p.photoHtml}</header>`
        : `<header>${p.photoHtml}<div><h1>${name}</h1>${headline}<div class="contact">${contact}</div>${btns}</div></header>`;
      html = `<div class="page r-${L} t-${t.id}">${hdr}<div class="body">${body}</div></div>`;
    } else if (L === "modern") {
      html = `<div class="page r-modern t-${t.id}"><aside>${p.photoHtml}<h1>${name}</h1>${headline}${btns}
        ${p.contact.length && contact ? `<h2>Contact</h2><div class="contact">${contact}</div>` : ""}
        ${p.skills.length && !hidden.has("skills") ? `<h2>${ttl("skills", "Skills")}</h2>${skillChips(p.skills)}` : ""}
        ${p.languages.length && !hidden.has("languages") ? `<h2>${ttl("languages", "Languages")}</h2>${p.chips(p.languages, "languages")}` : ""}</aside>
        <main>${body}</main></div>`;
    } else if (L === "bold") {
      html = `<div class="page r-bold t-${t.id}"><header><div class="inner">${p.photoHtml}<div><h1>${name}</h1>${headline}
        <div class="contact">${contact}</div>${btns}</div></div></header><div class="body">${body}</div></div>`;
    } else {
      const hdr = L === "minimal"
        ? `<header>${p.photoHtml}<div><h1>${name}</h1>${headline}<div class="contact">${contact}</div>${btns}</div></header>`
        : `<header>${p.photoHtml}<h1>${name}</h1>${headline}<div class="contact">${contact}</div>${btns}</header>`;
      html = `<div class="page r-${L} t-${t.id}">${hdr}${body}</div>`;
    }
    if (nav) html = `<div class="g-navbar">${nav}</div>` + html;
    return { title: (d.name || "Resume") + (d.headline ? " · " + d.headline : ""), description: plainText(d.summary || d.headline || "", 160), css, html: `<a id="top"></a>` + wrap(html), fonts , lang: CUR_LANG || siteLangs(data).base };
  }
  /** Up to 3 "at a glance" lines: what a reader should know in 10 seconds. */
  function highlightLines(d) { return String((d && d.highlights) || "").split("\n").map((x) => x.replace(/^\s*(?:[-*•●▪◦➢]|\d+[.)])\s*/, "").trim()).filter(Boolean).slice(0, 3); }
  /** Suggest highlights from the resume itself: years of experience, then the strongest numbers. */
  function suggestHighlights(d) {
    d = d || {}; const out = [];
    const years = list(d.experience).map((x) => +(String(x.start || "").match(/(19|20)\d\d/) || [0])[0]).filter(Boolean);
    if (years.length) { const n = new Date().getFullYear() - Math.min(...years); if (n >= 2) out.push(`${n}+ years${has(d.headline) ? " as a " + String(d.headline).trim().replace(/^an? /i, "") : " of experience"}`); }
    const bullets = list(d.experience).flatMap((x) => String(x.bullets || "").split("\n")).map((x) => x.replace(/^\s*(?:[-*•●▪◦➢]|\d+[.)])\s*/, "").trim()).filter(Boolean);
    const score = (b) => (/\d/.test(b) ? 2 : 0) + (/%|\$|₱|users|people|customers|clients|team/i.test(b) ? 1 : 0) - b.length / 200;
    bullets.filter((b) => /\d/.test(b)).sort((a, b) => score(b) - score(a)).slice(0, 3 - out.length).forEach((b) => out.push(b.replace(/[.;]\s*$/, "")));
    if (out.length < 3) { const top = list(d.education)[0]; if (top && has(top.degree)) out.push([top.degree, top.school].filter(has).join(", ")); }
    if (out.length < 3) { const sk = splitList(d.skills).slice(0, 3); if (sk.length) out.push("Skilled in " + sk.join(", ")); }
    return out.slice(0, 3);
  }
  const RESUME_SECTIONS = [["summary", "Summary"], ["experience", "Experience"], ["education", "Education"], ["projects", "Projects"], ["skills", "Skills"], ["languages", "Languages"]];
  /** Every section key in display order: the saved order first, then anything new at the end. */
  function resumeOrder(d) {
    const all = RESUME_SECTIONS.map((x) => x[0]).concat(d.blogLink && d.blogLink.id && d.blogLink.latest ? ["blog"] : []).concat(list(d.custom).filter((c) => c && c.id).map((c) => "c:" + c.id));
    const saved = list(d.order).filter((k) => all.includes(k));
    return saved.concat(all.filter((k) => !saved.includes(k)));
  }


  /* ---------- ATS-friendly version: one column, standard headings, no pictures or icons ---------- */
  const ATS_TITLES = { summary: "Summary", experience: "Experience", education: "Education", projects: "Projects", skills: "Skills", languages: "Languages" };
  const splitList = (v) => String(v || "").split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
  const bulletLines = (t) => String(t || "").split("\n").map((s) => s.replace(/^\s*(?:[-–—•*·▪●◦‣➢>]|\d{1,2}[.)])\s+|^\s*[•▪●◦‣➢]\s*/, "").trim()).filter(Boolean);
  const mdLines = (t) => String(t || "").split("\n").map((l) => l.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]+)\]\(([^)]*)\)/g, "$1 ($2)")
    .replace(/^\s*#+\s*/, "").replace(/^\s*[-*+]\s+/, "• ").replace(/[*_`]+/g, "").trim());
  const dash = (a, b) => [a, b].filter(has).join(" – ");

  /** The resume as plain sections: [{ key, title, lines: [...] }]. Shared by the ATS page and the plain-text copy. */
  function atsSections(data) {
    const d = data || {}, hidden = new Set(list(d.hidden)), out = [];
    const contact = [d.email, d.phone, d.location, d.website, d.linkedin, d.portfolio].filter(has).map((x) => String(x).trim());
    out.push({ key: "header", title: d.name || "Your Name", lines: [d.headline, contact.join(" | ")].filter(has) });
    const hl = hidden.has("highlights") ? [] : highlightLines(d); if (hl.length) out.push({ key: "highlights", title: "Highlights", lines: hl.map((x) => "• " + x.replace(/[*_`]+/g, "")) });
    for (const k of resumeOrder(d)) {
      if (hidden.has(k)) continue;
      let lines = [];
      if (k === "summary" && has(d.summary)) lines = [String(d.summary).trim()];
      else if (k === "experience") list(d.experience).filter((x) => has(x.role) || has(x.company)).forEach((x) => {
        lines.push([x.role, x.company].filter(has).join(", ") + (has(x.location) ? " — " + x.location : ""));
        if (has(x.start) || has(x.end)) lines.push(dash(x.start, x.end));
        bulletLines(x.bullets).forEach((b) => lines.push("• " + b)); lines.push("");
      });
      else if (k === "education") list(d.education).filter((x) => has(x.school) || has(x.degree)).forEach((x) => {
        lines.push([x.degree, x.school].filter(has).join(", "));
        if (has(x.start) || has(x.end)) lines.push(dash(x.start, x.end));
        if (has(x.details)) lines.push(x.details); lines.push("");
      });
      else if (k === "projects") list(d.projects).filter((x) => has(x.name)).forEach((x) => {
        lines.push(x.name + (has(x.link) ? " (" + x.link + ")" : "")); if (has(x.description)) lines.push(x.description); lines.push("");
      });
      else if (k === "skills" && splitList(d.skills).length) lines = [splitList(d.skills).join(", ")];
      else if (k === "languages" && splitList(d.languages).length) lines = [splitList(d.languages).join(", ")];
      else if (k.startsWith("c:")) { const c = list(d.custom).find((x) => "c:" + x.id === k); if (c && (has(c.title) || has(c.body))) { lines = mdLines(c.body); out.push({ key: k, title: c.title || "More", lines: trimEnds(lines) }); } continue; }
      if (lines.length) out.push({ key: k, title: ATS_TITLES[k] || k, lines: trimEnds(lines) });
    }
    return out;
  }
  function trimEnds(a) { while (a.length && !has(a[a.length - 1])) a.pop(); return a; }
  function atsText(data) {
    return atsSections(data).map((s, i) => (i === 0 ? s.title + "\n" : s.title.toUpperCase() + "\n") + s.lines.join("\n")).join("\n\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
  }
  function renderAts(data) {
    const d = data || {}, secs = atsSections(d);
    const link = (t) => { const u = safeUrl(t, { allowMail: true }); return u ? `<a href="${esc(u)}">${esc(t)}</a>` : esc(t); };
    const head = secs[0];
    const contact = [d.email, d.phone, d.location, d.website, d.linkedin, d.portfolio].filter(has).map((x) => /@|\./.test(x) && !/^\+?[\d\s()-]+$/.test(x) ? link(String(x).trim()) : esc(x)).join(" | ");
    const body = secs.slice(1).map((s) => {
      let html = "", ul = [];
      const flush = () => { if (ul.length) { html += `<ul>${ul.join("")}</ul>`; ul = []; } };
      s.lines.forEach((l, i) => {
        if (l.startsWith("• ")) return ul.push(`<li>${esc(l.slice(2))}</li>`);
        flush(); if (!has(l)) return;
        const strong = (s.key === "experience" || s.key === "education" || s.key === "projects") && (i === 0 || !has(s.lines[i - 1]));
        html += strong ? `<p class="t">${esc(l)}</p>` : `<p>${esc(l)}</p>`;
      });
      flush();
      return `<h2>${esc(s.title)}</h2>${html}`;
    }).join("");
    const css = `body{margin:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#111;font-size:11pt;line-height:1.4}
.ats{max-width:780px;margin:24px auto;background:#fff;padding:44px 52px;box-shadow:0 2px 14px rgba(0,0,0,.08)}
h1{font-size:20pt;margin:0 0 2px}.hl{font-size:12pt;margin:0 0 4px}.ct{margin:0 0 10px}
h2{font-size:12pt;text-transform:uppercase;letter-spacing:.04em;border-bottom:1px solid #111;margin:16px 0 6px;padding-bottom:2px}
p{margin:0 0 3px}p.t{font-weight:bold;margin-top:8px}ul{margin:2px 0 6px;padding-left:20px}li{margin:0 0 2px}a{color:#111}
@media print{body{background:#fff}.ats{margin:0;box-shadow:none;padding:0;max-width:none}h2,p.t{break-after:avoid;page-break-after:avoid}li{break-inside:avoid}}
@media (max-width:640px){.ats{margin:0;padding:24px 18px}}`;
    const html = `<div class="ats"><h1>${esc(head.title)}</h1>${has(d.headline) ? `<p class="hl">${esc(d.headline)}</p>` : ""}${contact ? `<p class="ct">${contact}</p>` : ""}${body}</div>`;
    return { title: (d.name || "Resume") + " (ATS)", description: plainText(d.summary || "", 160), css, html, fonts: "" };
  }

  /* ================================================================
     BLOGS
     ================================================================ */
  const BLOG_TEMPLATES = [
    { id: "clean", layout: "clean", name: "Clean", blurb: "Simple and readable, like a good notebook", accent: "#2563eb", occasion: "Everyday blogging" },
    { id: "magazine", layout: "magazine", name: "Magazine", blurb: "Big cover photos in a grid", accent: "#be123c", occasion: "News & lifestyle" },
    { id: "cozy", layout: "cozy", name: "Cozy", blurb: "Warm paper colors and a serif font", accent: "#9a3412", occasion: "Personal stories" },
    { id: "travel", layout: "magazine", name: "Wanderlust", blurb: "Photo cards for trips and adventures", accent: "#0d9488", occasion: "Travel", fonts: ["poppins"],
      extra: () => `body{background:#f0fdfa}.site-name{font:700 44px/1.1 Poppins,sans-serif;text-transform:uppercase;letter-spacing:.06em}.post-list h2,.article h1{font-family:Poppins,sans-serif}.post-list .thumb{aspect-ratio:4/3}` },
    { id: "kitchen", layout: "cozy", name: "Kitchen", blurb: "Cheerful and warm for food and recipes", accent: "#dc2626", occasion: "Food & recipes", fonts: ["pacifico", "nunito"],
      extra: () => `body{background:#fffaf5;font-family:Nunito,sans-serif;color:#3f2a1d}.site-name{font-family:Pacifico,cursive;font-style:normal;font-weight:400}.post-list h2,.article h1{font-family:Nunito,sans-serif;font-weight:800}.post-list li{border-bottom:2px dotted #fca5a5}.about{background:#fee2e2}.site-head{background:repeating-linear-gradient(45deg,#fff 0 14px,#fef2f2 14px 28px)}` },
    { id: "night", layout: "clean", name: "Night Owl", blurb: "Dark mode for tech, games and late thoughts", accent: "#a78bfa", occasion: "Tech & gaming", fonts: ["space-grotesk"],
      extra: () => `body{background:#0b1020;color:#e2e8f0}.site-name{font-family:'Space Grotesk',sans-serif}.site-head,.post-list li{border-color:#1e293b}.post-list p{color:#94a3b8}.about{background:#111a33}.content code{background:#1e293b}` },
    { id: "confetti", layout: "magazine", name: "Confetti", blurb: "Bright and bouncy for hobbies, kids and clubs", accent: "#f97316", occasion: "Hobbies & fun", fonts: ["fredoka"],
      extra: () => `body{background:#fffbeb;font-family:Fredoka,sans-serif}.site-name,.post-list h2,.article h1{font-family:Fredoka,sans-serif;font-weight:600}.post-list li{border-radius:24px;border:3px solid #fde68a;box-shadow:6px 6px 0 #fde68a}.post-list li:nth-child(3n+2) .thumb{background:#06b6d4}.post-list li:nth-child(3n) .thumb{background:#a855f7}.site-head:after{height:8px;width:120px;background:repeating-linear-gradient(90deg,#f97316 0 12px,#06b6d4 12px 24px,#a855f7 24px 36px)}` },
    { id: "journal", layout: "clean", name: "Journal", blurb: "Big serif headlines and a narrow column, made for reading", accent: "#9a3412", occasion: "Personal stories", fonts: ["fraunces", "lora"],
      extra: (a) => `body{background:#faf8f3;color:#24221f;font-family:Lora,Georgia,serif}.wrap{max-width:680px}.site-head{text-align:center;border-bottom:1px solid #24221f;padding:56px 0 26px}.site-name{font:600 56px/1 Fraunces,Georgia,serif;letter-spacing:-.035em}.post-list li{border-bottom:1px solid #e4ddd0;padding:30px 0}.post-list h2{font:600 28px/1.2 Fraunces,Georgia,serif;letter-spacing:-.015em}.post-list p{font-size:17px;color:#4a4640}.article h1{font:600 48px/1.08 Fraunces,Georgia,serif;letter-spacing:-.03em}.content{font-size:19px;line-height:1.75}.content>p:first-of-type:first-letter{float:left;font:600 4.2em/.8 Fraunces,Georgia,serif;margin:.06em .08em 0 0;color:${a}}.about{background:#f1ece2}.content a,.back,.site-name a:hover{color:${a}}` },
    { id: "gallery", layout: "magazine", name: "Gallery", blurb: "Quiet white space that lets photos and projects shine", accent: "#141413", occasion: "Portfolio & photos", fonts: ["inter"],
      extra: (a) => `body{background:#fff;color:#141413}.site-head{text-align:left;padding:64px 0 36px;border-bottom:1px solid #141413;margin-bottom:36px}.site-head:after{display:none}.site-name{font:700 44px/1 Inter,sans-serif;letter-spacing:-.045em}.post-list{gap:36px 28px}.post-list li{box-shadow:none;border-radius:0;background:none}.post-list li:hover{transform:none}.post-list li:hover h2{text-decoration:underline}.post-list .thumb{border-radius:4px;background:#f1f0ec;color:#141413}.post-list .txt{padding:14px 0 0}.post-list h2{font:600 19px/1.3 Inter,sans-serif;letter-spacing:-.01em}.post-list p{font-size:14.5px;color:#66625b}.article h1{font:700 46px/1.05 Inter,sans-serif;letter-spacing:-.04em}.about{box-shadow:none;background:#f6f5f2;border-radius:4px;max-width:none;margin-left:0;margin-right:0}.site-foot{text-align:left}` },
    { id: "showcase", layout: "magazine", name: "Showcase", blurb: "Square tiles for portfolios and photography", accent: "#111827", occasion: "Portfolio & photos", fonts: ["montserrat"],
      extra: () => `body{background:#fff}.site-name{font-family:Montserrat,sans-serif;font-weight:700;letter-spacing:-.03em}.post-list{grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:8px}.post-list li{border-radius:0;box-shadow:none}.post-list .thumb{aspect-ratio:1}.post-list .txt{padding:12px 4px}.post-list h2{font-family:Montserrat,sans-serif;font-size:17px}` },
    { id: "diary", layout: "cozy", name: "Dear Diary", blurb: "Soft pink and handwriting for journals and poems", accent: "#be185d", occasion: "Journals & poetry", fonts: ["dancing"],
      extra: () => `body{background:#fdf2f8}.site-name{font-family:'Dancing Script',cursive;font-style:normal;font-size:56px}.post-list li{border-bottom:1px solid #fbcfe8}.about{background:#fce7f3}` },
    { id: "celebration", layout: "cozy", name: "Celebration", blurb: "Gold script for weddings, birthdays and events", accent: "#b08d3c", occasion: "Weddings & events", fonts: ["playfair", "dancing"],
      extra: () => `body{background:#fffdf8}.site-name{font-family:'Dancing Script',cursive;font-style:normal;font-size:60px}.tagline{font-family:'Playfair Display',serif;letter-spacing:.2em;text-transform:uppercase;font-size:13px;font-style:normal}.post-list h2,.article h1{font-family:'Playfair Display',serif}.post-list li{border-bottom:1px solid #eadfc4}.about{background:#f7f0e1}.site-head:before{content:"♡";display:block;color:#b08d3c;font-size:26px}` },
    { id: "grid", layout: "grid", name: "Photo Grid", blurb: "Three neat columns of square covers", accent: "#0f766e", occasion: "Portfolio & photos" },
    { id: "spotlight-blog", layout: "photo", name: "Cover Story", blurb: "Your newest post as a giant cover, the rest below", accent: "#c2410c", occasion: "News & lifestyle" },
    { id: "scrapbook", layout: "scrapbook", name: "Scrapbook", blurb: "Tilted paper cards with tape, like a journal wall", accent: "#db2777", occasion: "Hobbies & fun" },
    { id: "single", layout: "single", name: "Single Column", blurb: "Narrow, quiet, dates in the margin", accent: "#111827", occasion: "Journals & poetry" },
  ];

  const BLOG_SAMPLE = {
    blogName: "Kape & Code",
    tagline: "Notes on coffee, side projects and learning in public",
    author: "Maria Santos",
    about: "Hi! I'm Maria, a developer from Cebu. I write about the things I build and the coffee that fuels them.",
    accent: "",
  };
  const BLOG_SAMPLE_POSTS = [
    { title: "Why I started this blog", slug: "why-i-started", excerpt: "", cover_url: "",
      published: true, published_at: "2026-12-01T08:00:00Z",
      body: "Every developer I admire **writes things down**. So here I am.\n\n## What to expect\n\n- Short posts about side projects\n- Coffee reviews (strong opinions incoming)\n- Mistakes I made so you don't have to\n\n> The best time to start a blog was ten years ago. The second best time is now.\n\nThanks for reading!" },
    { title: "The perfect pour-over, in 5 steps", slug: "perfect-pour-over", excerpt: "", cover_url: "",
      published: true, published_at: "2026-12-08T08:00:00Z",
      body: "1. Heat water to 93°C\n2. Rinse the filter\n3. Bloom for 30 seconds\n4. Pour slowly in circles\n5. Wait, sip, smile" },
  ];

  const BLOG_BASE_CSS = `
*{box-sizing:border-box}html,body{margin:0}
body{font:17px/1.7 Inter,system-ui,-apple-system,'Segoe UI',Arial,sans-serif;-webkit-font-smoothing:antialiased}
a{color:inherit}img{max-width:100%;height:auto;border-radius:10px}
.wrap{max-width:720px;margin:0 auto;padding:0 22px}
.site-head{padding:44px 0 30px}.site-head a{text-decoration:none}
.site-name{margin:0;line-height:1.1}.tagline{margin:8px 0 0;opacity:.75}
.post-list{list-style:none;margin:0;padding:0}
.meta{font-size:14px;opacity:.65}
.article h1{line-height:1.15;margin:0 0 10px}
.article .content{margin-top:28px}
.content h2,.content h3,.content h4{line-height:1.25;margin:1.8em 0 .5em}
.content blockquote{margin:1.4em 0;padding:4px 0 4px 18px;border-left:4px solid currentColor;opacity:.85;font-style:italic}
.content pre{background:#0f172a;color:#e2e8f0;padding:16px;border-radius:10px;overflow:auto;font-size:14px}
.content code{font:.9em ui-monospace,SFMono-Regular,Menlo,monospace;background:rgba(0,0,0,.06);padding:2px 5px;border-radius:4px}
.content pre code{background:none;padding:0}
.content hr{border:0;border-top:1px solid rgba(0,0,0,.15);margin:2em 0}
.cover{width:100%;aspect-ratio:16/8;object-fit:cover;border-radius:14px;margin:18px 0 0}
.back{display:inline-block;margin-bottom:26px;text-decoration:none;font-weight:600;font-size:15px}
.about{margin:48px 0 0;padding:24px;border-radius:14px}
.about h2{margin:0 0 6px;font-size:18px}.about p{margin:0}.about:after{content:"";display:block;clear:both}
.about .photo{width:76px;height:76px;border-radius:50%;object-fit:cover;float:left;margin:0 16px 8px 0}
.site-foot{padding:40px 0 60px;font-size:14px;opacity:.6}
.empty{padding:40px 0;opacity:.7}
.btn-row{margin-top:30px}
@media print{body{background:#fff!important;color:#111!important}.g-navbar,.g-nav,.g-find,.g-related,.g-sub,.g-tip,.g-wbox,.back,.btn-row,.site-foot,.g-by-more,.g-start{display:none!important}.article h1,.content h2,.content h3{break-after:avoid}.content img,.content pre,.content blockquote,.cover{break-inside:avoid}a{text-decoration:none}}`;

  const BLOG_CSS = {
    grid: (a) => `
body{background:#fff;color:#1a1a1a}.wrap{max-width:1080px}
.site-head{display:block;padding:40px 0 28px;border-bottom:2px solid #1a1a1a;margin-bottom:28px}.site-name{font-size:34px;font-weight:800;letter-spacing:-.03em}
.post-list{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}
.post-list a.card{display:block;text-decoration:none;color:inherit}
.post-list .thumb{aspect-ratio:1/1;background:${a};display:flex;align-items:center;justify-content:center;color:#fff;font:800 48px sans-serif;overflow:hidden}
.post-list .thumb img{width:100%;height:100%;object-fit:cover;transition:transform .5s cubic-bezier(.16,1,.3,1)}.post-list li:hover .thumb img{transform:scale(1.04)}
.post-list .txt{padding:10px 2px}.post-list h2{font-size:16px;margin:2px 0}.post-list p{display:none}.post-list .meta{font-size:12px;opacity:.6}
.content a,.back{color:${a}}
@media (max-width:760px){.post-list{grid-template-columns:repeat(2,1fr)}}@media (max-width:460px){.post-list{grid-template-columns:1fr}}`,
    photo: (a) => `
body{background:#f7f5f0;color:#1b1b1b}.wrap{max-width:1000px}
.site-head{padding:34px 0 24px;display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 18px}.site-name{font:700 28px Georgia,serif}.tagline{opacity:.7}
.post-list{display:grid;grid-template-columns:1fr 1fr;gap:22px}
.post-list a.card{display:block;text-decoration:none;color:inherit}
.post-list .thumb{aspect-ratio:4/3;background:${a};display:flex;align-items:center;justify-content:center;color:#fff;font:700 40px Georgia,serif;overflow:hidden;border-radius:4px}
.post-list .thumb img{width:100%;height:100%;object-fit:cover}
.post-list .txt{padding:12px 0}.post-list h2{font:700 21px/1.25 Georgia,serif;margin:4px 0}.post-list p{opacity:.75;margin:4px 0 0}.post-list .meta{font-size:12.5px;color:${a};font-weight:600;text-transform:uppercase;letter-spacing:.08em}
.post-list li.lead{grid-column:1/-1}.post-list li.lead .thumb{aspect-ratio:21/9;font-size:72px}.post-list li.lead h2{font-size:38px;letter-spacing:-.02em}
.content a,.back{color:${a}}
@media (max-width:640px){.post-list{grid-template-columns:1fr}.post-list li.lead h2{font-size:28px}}`,
    scrapbook: (a) => `
body{background:#f3ece0;color:#2b2420}.wrap{max-width:1000px}
.site-head{text-align:center;padding:44px 0 30px}.site-name{font:700 46px Caveat,'Comic Sans MS',cursive;color:${a}}
.post-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:34px 26px;padding:10px}
.post-list li{position:relative;background:#fffdf8;padding:12px 12px 16px;box-shadow:0 6px 16px rgba(60,40,20,.14);transform:rotate(-1.6deg);transition:transform .35s cubic-bezier(.16,1,.3,1)}
.post-list li:nth-child(2n){transform:rotate(1.4deg)}.post-list li:nth-child(3n){transform:rotate(-.6deg)}
.post-list li:hover{transform:rotate(0) translateY(-4px)}
.post-list li:before{content:"";position:absolute;top:-11px;left:50%;width:84px;height:22px;margin-left:-42px;background:${a}55;transform:rotate(-3deg)}
.post-list a.card{display:block;text-decoration:none;color:inherit}
.post-list .thumb{aspect-ratio:4/3;background:${a}22;display:flex;align-items:center;justify-content:center;color:${a};font:700 46px Caveat,cursive;overflow:hidden}
.post-list .thumb img{width:100%;height:100%;object-fit:cover}
.post-list h2{font:700 25px/1.1 Caveat,cursive;margin:10px 0 2px}.post-list p{font-size:14px;opacity:.8;margin:0}.post-list .meta{font-size:12px;opacity:.6;margin-top:8px}
.content a,.back{color:${a}}`,
    single: (a) => `
body{background:#fff;color:#222}.wrap{max-width:640px}
.site-head{padding:64px 0 30px}.site-name{font:500 22px Georgia,serif;letter-spacing:.02em}.tagline{font-style:italic;opacity:.7}
.post-list li{display:grid;grid-template-columns:110px 1fr;gap:18px;padding:18px 0;border-top:1px solid #eee}
.post-list .when{font-size:12.5px;opacity:.55;padding-top:5px;font-variant-numeric:tabular-nums}
.post-list h2{font:500 20px/1.35 Georgia,serif;margin:0}.post-list h2 a{text-decoration:none}.post-list h2 a:hover{color:${a}}.post-list p{margin:4px 0 0;opacity:.7;font-size:15px}
.content a,.back{color:${a}}
@media (max-width:520px){.post-list li{grid-template-columns:1fr;gap:2px}}`,
    clean: (a) => `
body{background:#fff;color:#1f2328}
.site-head{border-bottom:1px solid #eee;margin-bottom:34px}
.site-name{font-size:30px;font-weight:800;letter-spacing:-.02em}.site-name a:hover{color:${a}}
.post-list li{padding:22px 0;border-bottom:1px solid #f0f0f0}
.post-list h2{margin:0 0 4px;font-size:22px;line-height:1.3}.post-list h2 a{text-decoration:none}.post-list h2 a:hover{color:${a}}
.post-list p{margin:6px 0 0;color:#555}
.article h1{font-size:38px;letter-spacing:-.02em}
.content a,.back{color:${a}}
.about{background:#f6f8fa}`,
    magazine: (a) => `
body{background:#fafafa;color:#111}
.wrap{max-width:1040px}
.site-head{text-align:center;padding:56px 0 40px}
.site-name{font:700 52px/1 Fraunces,Georgia,serif;letter-spacing:-.02em}
.site-head:after{content:"";display:block;width:60px;height:4px;background:${a};margin:22px auto 0;border-radius:4px}
.post-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:26px}
.post-list li{background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 2px 14px rgba(0,0,0,.06);transition:transform .15s}
.post-list li:hover{transform:translateY(-3px)}
.post-list a.card{display:block;text-decoration:none}
.post-list .thumb{aspect-ratio:16/10;background:${a};display:flex;align-items:center;justify-content:center;color:#fff;font:700 42px Fraunces,Georgia,serif}
.post-list .thumb img{width:100%;height:100%;object-fit:cover;border-radius:0}
.post-list .txt{padding:18px 20px 22px}
.post-list h2{font:700 22px/1.25 Fraunces,Georgia,serif;margin:0 0 6px}
.post-list p{margin:6px 0 0;font-size:15px;color:#555}
.article{max-width:720px;margin:0 auto}
.article h1{font:700 46px/1.1 Fraunces,Georgia,serif}
.content a,.back{color:${a}}
.about{background:#fff;box-shadow:0 2px 14px rgba(0,0,0,.05);max-width:720px;margin-left:auto;margin-right:auto}
.site-foot{text-align:center}
@media(max-width:600px){.site-name{font-size:38px}.article h1{font-size:34px}}`,
    cozy: (a) => `
body{background:#fbf6ee;color:#3b2f25;font-family:Lora,Georgia,serif;font-size:18.5px}
.site-head{text-align:center}
.site-name{font:italic 600 40px Lora,Georgia,serif;color:${a}}
.tagline{font-style:italic}
.post-list li{padding:26px 0;border-bottom:1px dashed #d9c8b2;text-align:center}
.post-list h2{margin:0;font:600 26px/1.3 Lora,Georgia,serif}.post-list h2 a{text-decoration:none}.post-list h2 a:hover{color:${a}}
.post-list p{margin:8px 0 0;font-style:italic;opacity:.85}
.article h1{font:600 40px/1.2 Lora,Georgia,serif;text-align:center}.article .meta{text-align:center}
.content a,.back{color:${a}}
.content p:first-of-type:first-letter{float:left;font-size:3.4em;line-height:.9;padding:6px 8px 0 0;color:${a}}
.about{background:#f3e9d8;text-align:center}
.site-foot{text-align:center}`,
  };

  /**
   * data: { blogName, tagline, author, about, photo, accent, style, pages, buttons }   posts: newest first, already filtered by the caller
   * opts.view: "home" | "post:slug" | "page:slug".  opts.link(target) builds an address (null = home).
   */
  function renderBlog(data, templateId, posts, opts) {
    const o = Object.assign({ view: "home", link: (s) => (s ? "#" + s : "#") }, opts || {});
    CUR_LANG = o.lang && siteLangs(data).more.includes(o.lang) ? o.lang : "";
    if (CUR_LANG) posts = list(posts).map((p) => postInLang(p, data, CUR_LANG));
    const d = pageLook(applyLang(data || {}, o.lang), o.view);
    const view = normView(o.view);
    const t = BLOG_TEMPLATES.find((x) => x.id === templateId) || BLOG_TEMPLATES[0];
    const L = t.layout || t.id;
    const a = safeColor(d.accent, t.accent); o._a = a;
    const name = esc(d.blogName || "My Blog");
    const all = list(posts);
    o.posts = all;
    const head = `<a id="top"></a><header class="site-head"><div class="wrap"><h1 class="site-name"><a href="${esc(o.link(null))}"${o.edit ? ' data-gp="blogName"' : ""}${(d.els || {})["gp:blogName"] ? ' data-ge="blogName"' : ""}>${name}</a></h1>
      ${has(d.tagline) ? `<p class="tagline"${o.edit ? ' data-gp="tagline"' : ""}${(d.els || {})["gp:tagline"] ? ' data-ge="tagline"' : ""}>${esc(d.tagline)}</p>` : ""}${navHtml(d, o, view)}${buttonsHtml(d, o)}</div></header>`;
    const foot = `<footer class="site-foot"><div class="wrap">© ${new Date().getFullYear()} ${esc(d.author || d.blogName || "")}</div></footer>`;
    const photo = safeImg(d.photo);
    const about = has(d.about) ? `<div class="about">${photo ? `<img class="photo" src="${esc(photo)}" alt="">` : ""}<h2>About${has(d.author) ? " " + esc(d.author) : ""}</h2><p>${inline(d.about)}</p>${view.startsWith("post:") && has(d.author) ? `<a class="g-by-more" href="${esc(o.link("about"))}">${W("More about me")} &rarr;</a>` : ""}</div>` : "";
    const updated = (p) => { const pub = Date.parse(p.published_at || p.created_at || ""), up = Date.parse(p.edited_at || p.updated_at || ""); return pub && up && up - pub > 2 * 864e5 ? "Updated " + fmtDate(new Date(up).toISOString()) : ""; };
    const metaLine = (p) => [fmtDate(p.published_at || p.updated_at || p.created_at), updated(p), readingTime(p.body)].filter(Boolean).join(" · ");
    let main, title = d.blogName || "My Blog", description = d.tagline || "";

    if (view === "about") {
      title = (d.author || "About") + " · " + (d.blogName || "Blog"); description = plainText(d.about, 160);
      main = `<article class="article g-profile">${photo ? `<img class="photo" src="${esc(photo)}" alt="">` : ""}<h1>${esc(d.author || "About me")}</h1>
        ${has(d.tagline) ? `<div class="meta">${esc(d.tagline)}</div>` : ""}<div class="about-text">${inline(d.about || "")}</div>
        <p style="margin-top:22px"><a class="back" href="${esc(o.link(null))}">${W("← All posts")}</a></p></article>`;
    } else if (view.startsWith("page:")) {
      const pg = list(d.pages).find((x) => "page:" + x.slug === view);
      title = (pg ? pg.title + " · " : "") + (d.blogName || "Blog"); description = pg ? plainText(pg.body, 160) : "";
      main = pg ? `<article class="article g-page"><h1 class="g-title">${esc(pg.title)}</h1><div class="content">${markdown(pg.body)}</div></article>`
        : `<p class="empty">That page isn't here anymore.</p><a class="back" href="${esc(o.link(null))}">← Home</a>`;
    } else if (view.startsWith("post:")) {
      const post = all.find((p) => "post:" + p.slug === view);
      if (post) {
        const cover = safeImg(post.cover_url);
        title = (post.title || "Untitled") + " · " + (d.blogName || "Blog");
        description = post.excerpt || plainText(post.body, 160);
        main = `<article class="article">
          <a class="back" href="${esc(o.link(null))}">${W("← All posts")}</a>
          <h1>${esc(post.title || "Untitled")}</h1><div class="meta g-byline">${has(d.author) ? `${photo ? `<img class="g-by-ph" src="${esc(photo)}" alt="">` : ""}<span>${W("By")} <a href="${esc(o.link("about"))}" rel="author">${esc(d.author)}</a></span><span class="g-by-dot">·</span>` : ""}<span>${esc(metaLine(post))}</span></div>
          ${postTagsHtml(d, post, o)}${cover ? `<img class="cover" src="${esc(cover)}" alt="">` : ""}
          <div class="content">${markdown(post.body) || "<p class=\"empty\">This post is empty so far.</p>"}</div>${relatedHtml(post, all, o)}</article>${about}`;
      } else main = `<p class="empty">That post isn't here. It may have been unpublished.</p><a class="back" href="${esc(o.link(null))}">${W("← All posts")}</a>`;
    } else if (!all.length) {
      main = `<p class="empty">No posts yet. Good things are brewing.</p>${about}`;
    } else {
      const items = all.map((p, n) => {
        const href = esc(o.link("post:" + p.slug));
        const ex = esc(p.excerpt || plainText(p.body));
        if (L === "single") return `<li><span class="when">${esc(fmtDate(p.published_at || p.updated_at || p.created_at))}</span><div><h2><a href="${href}">${esc(p.title || "Untitled")}</a></h2><p>${ex}</p></div></li>`;
        if (L === "magazine" || L === "grid" || L === "photo" || L === "scrapbook") {
          const cover = safeImg(p.cover_url);
          const initial = esc((p.title || "?").trim().charAt(0).toUpperCase());
          return `<li${L === "photo" && n === 0 ? ' class="lead"' : ""}><a class="card" href="${href}"><div class="thumb">${cover ? `<img src="${esc(cover)}" alt="" loading="lazy">` : initial}</div>
            <div class="txt"><div class="meta">${esc(metaLine(p))}</div><h2>${esc(p.title || "Untitled")}</h2><p>${ex}</p></div></a></li>`;
        }
        return `<li><div class="meta">${esc(metaLine(p))}</div><h2><a href="${href}">${esc(p.title || "Untitled")}</a></h2><p>${ex}</p></li>`;
      }).map((h, n) => h.replace(/^<li/, `<li data-q="${esc((all[n].title + " " + (all[n].excerpt || "") + " " + plainText(all[n].body, 600) + " " + tagsOf(d, all[n]).join(" ")).toLowerCase())}" data-t="${esc(tagsOf(d, all[n]).join("|").toLowerCase())}"`)).join("");
      // "Start here": the 1-3 posts the writer wants a first-time visitor to read
      const pins = list(d.startHere).map((id) => all.find((p) => p.id === id)).filter(Boolean).slice(0, 3);
      const start = pins.length ? `<section class="g-start"><h2>${W(pins.length === 1 ? "New here? Start with this" : "New here? Start with these")}</h2><div class="g-start-grid">${pins.map((p) =>
        `<a class="g-start-card" href="${esc(o.link("post:" + p.slug))}"><b>${esc(p.title || "Untitled")}</b><span>${esc(plainText(p.excerpt || p.body, 110))}</span><i>${W("Read →")}</i></a>`).join("")}</div></section>` : "";
      main = `${start}${findBarHtml(d, all)}<ul class="post-list">${items}</ul>${all.length ? "" : `<p class="empty">${W("The first post is on its way. Check back soon.")}</p>`}<p class="g-none" hidden>${W("No posts match. Try another word.")}</p>${about}`;
    }
    return { title, description: plainText(description, 160),
      css: BLOG_BASE_CSS + FX_CSS + FIND_CSS + LANG_CSS + `:root{--g-acc:${a}}` + `.g-byline{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.g-byline a{color:inherit;font-weight:600;text-decoration:none;border-bottom:1px solid currentColor}.g-by-ph{width:30px;height:30px;border-radius:50%;object-fit:cover;margin:0!important}.g-by-dot{opacity:.5}.g-by-more{display:inline-block;margin-top:8px;font-weight:600;color:${a};text-decoration:none}` + (o.animate === false ? "" : EFF_CSS) + `.g-start{margin:6px 0 40px}.g-start h2{font-size:13px;letter-spacing:.14em;text-transform:uppercase;margin:0 0 14px;color:${a}}.g-start-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:14px}.g-start-card{display:flex;flex-direction:column;gap:6px;padding:16px 18px;border:1px solid rgba(127,127,127,.25);border-top:3px solid ${a};border-radius:10px;text-decoration:none;color:inherit;background:rgba(255,255,255,.5)}.g-start-card b{font-size:17px;line-height:1.3}.g-start-card span{font-size:14px;opacity:.75;line-height:1.5}.g-start-card i{font-style:normal;font-weight:600;color:${a};font-size:14px;margin-top:auto}.g-start-card:hover{border-color:${a}}` + BLOG_CSS[L](a) + (t.extra ? t.extra(a) : "") + styleCss(d, "blog", a, t) + bgCss(d, "blog", a) + (o.animate === false ? "" : animCss(d, "blog", a)) + elementsCss(d, "blog", view, o.animate !== false),
      fonts: fontsUrl([...(t.fonts || []), (d.style || {}).headFont, (d.style || {}).bodyFont]), lang: CUR_LANG ? (CUR_LANG === "fil" ? "fil" : CUR_LANG) : siteLangs(data).base,
      html: placeButtons(d, o, `${head}<main class="wrap">${main}</main>${foot}`) };
  }


  /* ---------- languages: one site, many languages ----------
   * d.langs = { base: "en", more: ["fil", "es"] }   d.tr = { fil: { "<original text>": "<translation>" } }
   * Translations are keyed by the original words, so reordering or moving things never mixes them up. */
  const LANGS = [["en", "English"], ["fil", "Filipino"], ["es", "Español"], ["fr", "Français"], ["pt", "Português"], ["de", "Deutsch"], ["id", "Bahasa Indonesia"],
    ["it", "Italiano"], ["ja", "日本語"], ["ko", "한국어"], ["zh", "中文"], ["hi", "हिन्दी"], ["vi", "Tiếng Việt"], ["th", "ไทย"]];
  const SITE_WORDS = {
    fil: { Summary: "Buod", Experience: "Karanasan", Education: "Edukasyon", Projects: "Mga Proyekto", Skills: "Mga Kasanayan", Languages: "Mga Wika", Home: "Home", Present: "Kasalukuyan",
      "← All posts": "← Lahat ng post", "Keep reading": "Basahin pa", "New here? Start with these": "Bago ka rito? Simulan dito", "New here? Start with this": "Bago ka rito? Simulan dito", "Read →": "Basahin →",
      "Search posts": "Maghanap ng post", "More about me": "Higit pa tungkol sa akin", By: "Ni", All: "Lahat", "No posts match. Try another word.": "Walang tugma. Subukan ang ibang salita.", About: "Tungkol" },
    es: { Summary: "Resumen", Experience: "Experiencia", Education: "Educación", Projects: "Proyectos", Skills: "Habilidades", Languages: "Idiomas", Home: "Inicio", Present: "Actualidad",
      "← All posts": "← Todas las entradas", "Keep reading": "Sigue leyendo", "New here? Start with these": "¿Eres nuevo? Empieza por aquí", "New here? Start with this": "¿Eres nuevo? Empieza por aquí", "Read →": "Leer →",
      "Search posts": "Buscar entradas", "More about me": "Más sobre mí", By: "Por", All: "Todo", "No posts match. Try another word.": "Nada coincide. Prueba otra palabra.", About: "Sobre mí" },
    fr: { Summary: "Résumé", Experience: "Expérience", Education: "Formation", Projects: "Projets", Skills: "Compétences", Languages: "Langues", Home: "Accueil", Present: "Aujourd'hui",
      "← All posts": "← Tous les articles", "Keep reading": "À lire aussi", "New here? Start with these": "Nouveau ici ? Commencez par ceux-ci", "New here? Start with this": "Nouveau ici ? Commencez par celui-ci", "Read →": "Lire →",
      "Search posts": "Rechercher", "More about me": "En savoir plus sur moi", By: "Par", All: "Tout", "No posts match. Try another word.": "Aucun résultat. Essayez un autre mot.", About: "À propos" },
    pt: { Summary: "Resumo", Experience: "Experiência", Education: "Formação", Projects: "Projetos", Skills: "Competências", Languages: "Idiomas", Home: "Início", Present: "Atual",
      "← All posts": "← Todos os posts", "Keep reading": "Continue lendo", "New here? Start with these": "Novo por aqui? Comece por estes", "New here? Start with this": "Novo por aqui? Comece por este", "Read →": "Ler →",
      "Search posts": "Pesquisar posts", "More about me": "Mais sobre mim", By: "Por", All: "Todos", "No posts match. Try another word.": "Nada encontrado. Tente outra palavra.", About: "Sobre" },
    de: { Summary: "Profil", Experience: "Berufserfahrung", Education: "Ausbildung", Projects: "Projekte", Skills: "Kenntnisse", Languages: "Sprachen", Home: "Start", Present: "heute",
      "← All posts": "← Alle Beiträge", "Keep reading": "Weiterlesen", "New here? Start with these": "Neu hier? Fang hier an", "New here? Start with this": "Neu hier? Fang hier an", "Read →": "Lesen →",
      "Search posts": "Beiträge suchen", "More about me": "Mehr über mich", By: "Von", All: "Alle", "No posts match. Try another word.": "Nichts gefunden. Versuch ein anderes Wort.", About: "Über mich" },
    id: { Summary: "Ringkasan", Experience: "Pengalaman", Education: "Pendidikan", Projects: "Proyek", Skills: "Keahlian", Languages: "Bahasa", Home: "Beranda", Present: "Sekarang",
      "← All posts": "← Semua tulisan", "Keep reading": "Baca juga", "New here? Start with these": "Baru di sini? Mulai dari sini", "New here? Start with this": "Baru di sini? Mulai dari sini", "Read →": "Baca →",
      "Search posts": "Cari tulisan", "More about me": "Lebih lanjut tentang saya", By: "Oleh", All: "Semua", "No posts match. Try another word.": "Tidak ada yang cocok. Coba kata lain.", About: "Tentang" },
  };
  let CUR_LANG = "";
  const W = (en) => (SITE_WORDS[CUR_LANG] && SITE_WORDS[CUR_LANG][en]) || en;
  const TEXT_SKIP = /^(id|slug|to|img|pic|photo|url|cover_url|code|template|g|shape|pat|w|v|n|accent|color|c1|c2|c3|bg|text|edge|icon|iconSvg|iconMy|bgImage|headFont|bodyFont|font|place|group|style|layout|anim|private|syncGroup|startHere|blogLink|sound|commentMode|commentsOff|adMode|look|els|kind|_own|moved|postTags|tr|langs|email|phone|website|linkedin|portfolio|start|end|order|btnLayout|hasApps|iconPos|iconBg|iconColor|outline|m|mh|lock|x|y|size|rot|op|h|ps|pr|alt_|emoji)$/;
  const isWords = (t) => /\p{L}/u.test(t) && !/^(https?:|mailto:|tel:|#|data:)/i.test(t.trim()) && t.trim().length > 0;
  /** Every piece of words in the site data, for the translation list. */
  function siteTexts(d) {
    const out = new Set();
    const walk = (v, key) => {
      if (typeof v === "string") { if (key != null && !TEXT_SKIP.test(key) && isWords(v)) out.add(v); return; }
      if (Array.isArray(v)) return v.forEach((x) => walk(x, key));
      if (v && typeof v === "object") Object.keys(v).forEach((k) => { if (!TEXT_SKIP.test(k)) walk(v[k], k); });
    };
    walk(d || {}, "");
    return [...out];
  }
  function siteLangs(d) {
    const L = (d && d.langs) || {}, base = L.base || "en";
    return { base, more: list(L.more).filter((x) => x !== base && LANGS.some((l) => l[0] === x)) };
  }
  /** The site data with words swapped for one language (falls back to the original where nothing is translated yet). */
  function applyLang(d, lang) {
    const ls = siteLangs(d);
    if (!lang || lang === ls.base || !ls.more.includes(lang)) return d;
    const tr = (d.tr && d.tr[lang]) || {}, c = JSON.parse(JSON.stringify(d));
    const swap = (v, key) => {
      if (typeof v === "string") return key != null && !TEXT_SKIP.test(key) && has(tr[v]) ? tr[v] : v;
      if (Array.isArray(v)) return v.map((x) => swap(x, key));
      if (v && typeof v === "object") { Object.keys(v).forEach((k) => { if (!TEXT_SKIP.test(k)) v[k] = swap(v[k], k); }); return v; }
      return v;
    };
    swap(c, "");
    const sw = SITE_WORDS[lang] || {};
    c.titles = Object.assign({}, c.titles || {});
    RESUME_SECTIONS.forEach(([k, en]) => { if (!has((d.titles || {})[k]) && sw[en]) c.titles[k] = sw[en]; });
    if (!has(d.homeLabel) && sw.Home) c.homeLabel = sw.Home;
    [c.experience, c.education].forEach((arr) => list(arr).forEach((it) => { if (/^present$/i.test(String(it.end || "").trim()) && sw.Present) it.end = sw.Present; }));
    return c;
  }
  function postInLang(p, d, lang) {
    const ls = siteLangs(d); if (!lang || lang === ls.base || !ls.more.includes(lang)) return p;
    const tr = (d.tr && d.tr[lang]) || {}, q = Object.assign({}, p);
    ["title", "excerpt", "body"].forEach((k) => { if (has(p[k]) && has(tr[p[k]])) q[k] = tr[p[k]]; });
    return q;
  }
  /** A small language switcher for readers (only when the site has more than one language). */
  function langSwitch(d, o) {
    const ls = siteLangs(d); if (!ls.more.length) return "";
    const cur = o.lang && ls.more.includes(o.lang) ? o.lang : ls.base, name = (c) => (LANGS.find((l) => l[0] === c) || [c, c])[1];
    const href = (c) => (o.langLink ? o.langLink(c) : "#lang:" + c);
    return `<nav class="g-langs" aria-label="Language">${[ls.base, ...ls.more].map((c) => `<a href="${esc(href(c))}" hreflang="${c}" lang="${c}"${c === cur ? ' class="on" aria-current="true"' : ""}>${esc(name(c))}</a>`).join("")}</nav>`;
  }
  const LANG_CSS = `.g-langs{position:relative;z-index:6;display:flex;justify-content:flex-end;padding:8px 12px 0;gap:4px;flex-wrap:wrap;font:600 12.5px/1 system-ui,sans-serif}
.g-langs a{padding:6px 10px;border-radius:99px;text-decoration:none;color:inherit;background:rgba(255,255,255,.78);border:1px solid rgba(127,127,127,.3)}.g-langs a.on{background:#141413;color:#fff;border-color:#141413}@media print{.g-langs{display:none}}`;
  /* ---------- topics (tags) and search for readers. Tags live in site data: d.postTags = { postId: ["travel", "food"] } ---------- */
  function tagsOf(d, p) { return list((d.postTags || {})[p.id]).map((t) => String(t).trim()).filter(Boolean).slice(0, 8); }
  function postTagsHtml(d, p, o) {
    const tg = tagsOf(d, p); if (!tg.length) return "";
    const home = o.link(null), live = !/^#/.test(home);
    return `<div class="g-ptags">${tg.map((t) => live ? `<a href="${esc(home + (home.includes("?") ? "&" : "?") + "t=" + encodeURIComponent(t.toLowerCase()))}">${esc(t)}</a>` : `<span>${esc(t)}</span>`).join("")}</div>`;
  }
  function findBarHtml(d, all) {
    const tg = [...new Set(all.flatMap((p) => tagsOf(d, p).map((t) => t.toLowerCase())))].sort();
    if (all.length < 4 && !tg.length) return "";
    return `<div class="g-find" role="search"><input type="search" class="g-q" placeholder="${W("Search posts")}" aria-label="${W("Search posts")}">${tg.length ? `<div class="g-tags"><button type="button" class="on" data-tag="">${W("All")}</button>${tg.map((t) => `<button type="button" data-tag="${esc(t)}">${esc(t)}</button>`).join("")}</div>` : ""}</div>`;
  }
  const FIND_CSS = `.g-find{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:0 0 22px}.g-q{flex:1 1 220px;font:inherit;padding:10px 14px;border:1.5px solid rgba(127,127,127,.35);border-radius:99px;background:transparent;color:inherit}
.g-tags{display:flex;flex-wrap:wrap;gap:6px}.g-tags button,.g-ptags a,.g-ptags span{font:inherit;font-size:13px;padding:5px 12px;border:1.5px solid rgba(127,127,127,.35);border-radius:99px;background:transparent;color:inherit;cursor:pointer;text-decoration:none}
.g-tags button.on{background:var(--g-acc,#333);border-color:var(--g-acc,#333);color:#fff}.g-ptags{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 14px}.g-none{opacity:.7}@media print{.g-find{display:none}}`;
  /** Up to 3 posts that share the most title/body words with this one (newest break ties). */
  function relatedHtml(post, all, o) {
    const words = (p) => new Set(plainText((p.title || "") + " " + (p.title || "") + " " + (p.body || ""), 4000).toLowerCase().match(/[a-z]{4,}/g) || []);
    const mine = words(post);
    const scored = all.filter((p) => p !== post && p.slug).map((p, n) => { let sc = 0; words(p).forEach((w) => { if (mine.has(w)) sc++; }); return [sc, -n, p]; })
      .sort((a, b) => b[0] - a[0] || b[1] - a[1]).slice(0, 3).map((x) => x[2]);
    return scored.length ? `<section class="g-related"><h2>${W("Keep reading")}</h2><ul>${scored.map((p) => `<li><a href="${esc(o.link("post:" + p.slug))}"><b>${esc(p.title || "Untitled")}</b><small>${esc(readingTime(p.body))}</small></a></li>`).join("")}</ul></section>` : "";
  }
  /** A complete, stand-alone HTML file (for the live preview and for "Download"). */
  function toDocument(r, extraHead) {
    return `<!DOCTYPE html><html lang="${esc(r.lang || "en")}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(r.title)}</title>${r.description ? `<meta name="description" content="${esc(r.description)}">` : ""}
<link rel="stylesheet" href="${esc(r.fonts || FONTS)}">${extraHead || ""}
<style>${r.css}</style></head><body>${r.html}</body></html>`;
  }

  /* ---------- addresses ---------- */
  function slugify(s, max = 40) {
    return String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, max).replace(/-+$/g, "");
  }

  const api = { LANGS, SITE_WORDS, siteTexts, siteLangs, applyLang, postInLang, EL_IN, EL_LOOP, EL_HOV, elSelector, elementsCss, WIDGET_TEXT, stripNotes, SHAPE_FORMS, SHAPE_PATTERNS, SHAPE_PALETTES, shapeSvg, PRIVATE_KEYS, privateSet, pageLook, innerTarget, linkGraph, setMdLink, ICON_GROUPS, SHAPES, SHAPE_NAMES, iconSvgFor, customInner, esc, safeUrl, safeImg, markdown, plainText, slugify, fmtDate, FONTS, FONT_CHOICES, fontsUrl, ICONS, iconSvg, ANIM_ENTER, ANIM_NAME, ANIM_BTN, ANIM_BG, BTN_STYLES, BTN_SHAPES, BTN_GROUPS, BTN_PLACES, PHOTO_SHAPES, PHOTO_FRAMES, STYLE_KITS, RESUME_SECTIONS, resumeOrder, normView, BG_PATTERNS, STICKERS, STICKER_COLORS, stickerSvg, renderAts, atsText, atsSections, highlightLines, suggestHighlights,
    RESUME_TEMPLATES, RESUME_SAMPLE, renderResume,
    BLOG_TEMPLATES, BLOG_SAMPLE, BLOG_SAMPLE_POSTS, renderBlog, toDocument };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.GeniusRender = api;
})(typeof window !== "undefined" ? window : globalThis);
