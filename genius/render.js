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
  /** "https://www.juan.dev/" → "juan.dev" for display. */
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
  function inline(text) {
    let s = esc(text);
    const codes = [];
    s = s.replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return "\u0000" + (codes.length - 1) + "\u0000"; });
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, url) => {
      const u = safeUrl(unesc(url));
      return u ? `<img src="${esc(u)}" alt="${alt}" loading="lazy">` : m;
    });
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, url) => {
      const u = safeUrl(unesc(url), { allowMail: true });
      return u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${label}</a>` : m;
    });
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
    s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[+i]}</code>`);
    return s;
  }
  function markdown(src) {
    const lines = String(src || "").replace(/\r\n?/g, "\n").split("\n");
    const out = [];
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
      if ((m = line.match(/^(#{1,3})\s+(.*)$/))) { const n = m[1].length + 1; out.push(`<h${n}>${inline(m[2])}</h${n}>`); i++; continue; }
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
      while (i < lines.length && lines[i].trim() && !/^(#{1,3}\s|```|\s*>|\s*[-*]\s+|\s*\d+[.)]\s+|\s*(-{3,}|\*{3,})\s*$)/.test(lines[i])) buf.push(lines[i++]);
      out.push(`<p>${buf.map(inline).join("<br>")}</p>`);
    }
    return out.join("\n");
  }
  /** Plain text from Markdown, for excerpts. */
  function plainText(src, max = 180) {
    const t = String(src || "").replace(/```[\s\S]*?```/g, " ").replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[#>*`_-]+/g, " ").replace(/\s+/g, " ").trim();
    return t.length > max ? t.slice(0, max).replace(/\s+\S*$/, "") + "…" : t;
  }

  /* ---------- fonts ---------- */
  const FONTS = "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Fraunces:opsz,wght@9..144,500;9..144,700&family=Lora:ital,wght@0,400;0,600;1,400&family=Space+Grotesk:wght@500;700&display=swap";

  /* ================================================================
     RESUMES
     ================================================================ */
  const RESUME_TEMPLATES = [
    { id: "classic", name: "Classic", blurb: "Timeless, centered, recruiter-friendly", accent: "#1f3a5f" },
    { id: "modern", name: "Modern", blurb: "Colored sidebar with contact and skills", accent: "#0f766e" },
    { id: "minimal", name: "Minimal", blurb: "Lots of white space, quietly confident", accent: "#111827" },
    { id: "bold", name: "Bold", blurb: "Big header, made to be remembered", accent: "#c2410c" },
  ];

  const RESUME_SAMPLE = {
    name: "Juan dela Cruz",
    headline: "Product Designer",
    email: "juan@example.com",
    phone: "+63 917 555 0123",
    location: "Makati, Philippines",
    website: "juandesigns.example.com",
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
      { name: "Jeepney Route Finder", link: "github.com/juan/jeepney", description: "Side project that helps commuters find the right jeepney. 12,000 users." },
    ],
    languages: "English, Filipino, basic Japanese",
  };

  function resumeParts(d) {
    const contact = [
      has(d.email) && { label: d.email, href: safeUrl(d.email, { allowMail: true }), icon: "✉" },
      has(d.phone) && { label: d.phone, href: safeUrl("tel:" + String(d.phone).replace(/[^\d+]/g, ""), { allowMail: true }), icon: "☎" },
      has(d.location) && { label: d.location, icon: "⌂" },
      has(d.website) && { label: prettyUrl(d.website), href: safeUrl(d.website), icon: "↗" },
    ].filter(Boolean);
    const contactHtml = (sep) => contact.map((c) => {
      const inner = `<span class="ico" aria-hidden="true">${c.icon}</span>${esc(c.label)}`;
      return c.href ? `<a href="${esc(c.href)}" target="_blank" rel="noopener noreferrer">${inner}</a>` : `<span>${inner}</span>`;
    }).join(sep || "");
    const skills = String(d.skills || "").split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
    const languages = String(d.languages || "").split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
    const dates = (a, b) => [a, b].filter(has).map(esc).join(" – ");
    const bullets = (t) => {
      const items = String(t || "").split("\n").map((s) => s.replace(/^\s*[-•*]\s*/, "").trim()).filter(Boolean);
      return items.length ? `<ul>${items.map((b) => `<li>${inline(b)}</li>`).join("")}</ul>` : "";
    };
    const experience = list(d.experience).filter((x) => has(x.role) || has(x.company)).map((x) => `
      <div class="item">
        <div class="item-head"><h3>${esc(x.role)}${has(x.company) ? `<span class="at"> · ${esc(x.company)}</span>` : ""}</h3>
          <div class="when">${dates(x.start, x.end)}</div></div>
        ${has(x.location) ? `<div class="where">${esc(x.location)}</div>` : ""}
        ${bullets(x.bullets)}
      </div>`).join("");
    const education = list(d.education).filter((x) => has(x.school) || has(x.degree)).map((x) => `
      <div class="item">
        <div class="item-head"><h3>${esc(x.degree || x.school)}${has(x.degree) && has(x.school) ? `<span class="at"> · ${esc(x.school)}</span>` : ""}</h3>
          <div class="when">${dates(x.start, x.end)}</div></div>
        ${has(x.details) ? `<p class="details">${inline(x.details)}</p>` : ""}
      </div>`).join("");
    const projects = list(d.projects).filter((x) => has(x.name)).map((x) => {
      const u = safeUrl(x.link);
      return `<div class="item"><div class="item-head"><h3>${esc(x.name)}</h3>
        ${u ? `<a class="when" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(prettyUrl(x.link))} ↗</a>` : ""}</div>
        ${has(x.description) ? `<p class="details">${inline(x.description)}</p>` : ""}</div>`;
    }).join("");
    const section = (title, body) => body ? `<section><h2>${title}</h2>${body}</section>` : "";
    const chips = (arr) => arr.length ? `<div class="chips">${arr.map((s) => `<span>${esc(s)}</span>`).join("")}</div>` : "";
    const photo = safeUrl(d.photo);
    return { contact, contactHtml, skills, languages, experience, education, projects, section, chips,
      photoHtml: photo ? `<img class="photo" src="${esc(photo)}" alt="${esc(d.name || "Photo")}">` : "",
      summary: has(d.summary) ? `<p class="summary">${inline(d.summary)}</p>` : "" };
  }

  const RESUME_BASE_CSS = `
*{box-sizing:border-box}html,body{margin:0}
body{background:#e9e7e2;color:#1d1d1f;font:15px/1.55 Inter,system-ui,-apple-system,'Segoe UI',Arial,sans-serif;-webkit-font-smoothing:antialiased}
.page{max-width:860px;margin:32px auto;background:#fff;box-shadow:0 10px 40px rgba(0,0,0,.08);border-radius:6px;overflow:hidden}
a{color:inherit}h1,h2,h3{margin:0}
.item{margin:0 0 18px}.item:last-child{margin-bottom:0}
.item-head{display:flex;justify-content:space-between;gap:12px;align-items:baseline;flex-wrap:wrap}
.item h3{font-size:16px;font-weight:650}.at{font-weight:500;color:#555}
.when{color:#6b6b6b;font-size:13.5px;white-space:nowrap;text-decoration:none}
.where{color:#6b6b6b;font-size:13.5px;margin-top:1px}
.item ul{margin:6px 0 0;padding-left:18px}.item li{margin:3px 0}
.details{margin:4px 0 0;color:#3a3a3a}
.chips{display:flex;flex-wrap:wrap;gap:6px}.chips span{padding:4px 10px;border-radius:99px;font-size:13px;background:#f1f1f1}
.ico{display:inline-block;width:1.2em;opacity:.7}
.photo{width:120px;height:120px;border-radius:50%;object-fit:cover}
.empty{padding:80px 40px;text-align:center;color:#888}
@media (max-width:640px){.page{margin:0;border-radius:0}}
@media print{body{background:#fff}.page{margin:0;box-shadow:none;max-width:none}.no-print{display:none!important}a{text-decoration:none}}`;

  const RESUME_CSS = {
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
.r-minimal h2{font-size:13px;font-weight:600;color:#999;text-transform:uppercase;letter-spacing:.1em;padding-top:2px}
.r-minimal .summary{margin:0 0 8px;font-size:17px;line-height:1.6;color:#333}
.r-minimal .chips span{background:none;padding:0;font-size:14.5px}.r-minimal .chips span:not(:last-child):after{content:" ·";color:#bbb}
@media (max-width:640px){.r-minimal{padding:36px 22px}.r-minimal section{grid-template-columns:1fr;gap:8px}.r-minimal header{flex-direction:column;align-items:flex-start}}`,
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

  function renderResume(data, templateId) {
    const d = data || {};
    const t = RESUME_TEMPLATES.find((x) => x.id === templateId) || RESUME_TEMPLATES[0];
    const a = safeColor(d.accent, t.accent);
    const p = resumeParts(d);
    const name = esc(d.name || "Your Name");
    const headline = has(d.headline) ? `<div class="headline">${esc(d.headline)}</div>` : "";
    const sk = p.section("Skills", p.chips(p.skills));
    const lang = p.section("Languages", p.chips(p.languages));
    let html;
    if (t.id === "modern") {
      html = `<div class="page r-modern"><aside>${p.photoHtml}<h1>${name}</h1>${headline}
        ${p.contact.length ? `<h2>Contact</h2><div class="contact">${p.contactHtml()}</div>` : ""}
        ${p.skills.length ? `<h2>Skills</h2>${p.chips(p.skills)}` : ""}
        ${p.languages.length ? `<h2>Languages</h2>${p.chips(p.languages)}` : ""}</aside>
        <main>${p.summary}${p.section("Experience", p.experience)}${p.section("Education", p.education)}${p.section("Projects", p.projects)}</main></div>`;
    } else if (t.id === "bold") {
      html = `<div class="page r-bold"><header><div class="inner">${p.photoHtml}<div><h1>${name}</h1>${headline}
        <div class="contact">${p.contactHtml()}</div></div></div></header>
        <div class="body">${p.summary}${p.section("Experience", p.experience)}${p.section("Education", p.education)}${p.section("Projects", p.projects)}${sk}${lang}</div></div>`;
    } else {
      const sum = t.id === "minimal" ? (p.summary ? `<section><h2>About</h2><div>${p.summary}</div></section>` : "") : p.summary;
      const hdr = t.id === "minimal"
        ? `<header>${p.photoHtml}<div><h1>${name}</h1>${headline}<div class="contact">${p.contactHtml()}</div></div></header>`
        : `<header>${p.photoHtml}<h1>${name}</h1>${headline}<div class="contact">${p.contactHtml()}</div></header>`;
      html = `<div class="page r-${t.id}">${hdr}${sum}${p.section("Experience", p.experience)}${p.section("Education", p.education)}${p.section("Projects", p.projects)}${sk}${lang}</div>`;
    }
    return {
      title: (d.name || "Resume") + (d.headline ? " · " + d.headline : ""),
      description: plainText(d.summary || d.headline || "", 160),
      css: RESUME_BASE_CSS + RESUME_CSS[t.id](a),
      html,
    };
  }

  /* ================================================================
     BLOGS
     ================================================================ */
  const BLOG_TEMPLATES = [
    { id: "clean", name: "Clean", blurb: "Simple and readable, like a good notebook", accent: "#2563eb" },
    { id: "magazine", name: "Magazine", blurb: "Big cover photos in a grid", accent: "#be123c" },
    { id: "cozy", name: "Cozy", blurb: "Warm paper colors and a serif font", accent: "#9a3412" },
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
.about h2{margin:0 0 6px;font-size:18px}.about p{margin:0}
.site-foot{padding:40px 0 60px;font-size:14px;opacity:.6}
.empty{padding:40px 0;opacity:.7}
.btn-row{margin-top:30px}`;

  const BLOG_CSS = {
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
.post-list .thumb{aspect-ratio:16/10;background:linear-gradient(135deg,${a},${a}66);display:flex;align-items:center;justify-content:center;color:#fff;font:700 42px Fraunces,Georgia,serif}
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
   * site: { blogName, tagline, author, about, accent }   posts: newest first, already filtered by the caller
   * opts.view: "home" | post slug.  opts.link(slug|null) builds the address for a post (or the home page).
   */
  function renderBlog(data, templateId, posts, opts) {
    const d = data || {};
    const o = Object.assign({ view: "home", link: (s) => (s ? "#" + s : "#") }, opts || {});
    const t = BLOG_TEMPLATES.find((x) => x.id === templateId) || BLOG_TEMPLATES[0];
    const a = safeColor(d.accent, t.accent);
    const name = esc(d.blogName || "My Blog");
    const all = list(posts);
    const head = `<header class="site-head"><div class="wrap"><h1 class="site-name"><a href="${esc(o.link(null))}">${name}</a></h1>
      ${has(d.tagline) ? `<p class="tagline">${esc(d.tagline)}</p>` : ""}</div></header>`;
    const foot = `<footer class="site-foot"><div class="wrap">© ${new Date().getFullYear()} ${esc(d.author || d.blogName || "")}</div></footer>`;
    const about = has(d.about) ? `<div class="about"><h2>About${has(d.author) ? " " + esc(d.author) : ""}</h2><p>${inline(d.about)}</p></div>` : "";
    const metaLine = (p) => [fmtDate(p.published_at || p.updated_at || p.created_at), readingTime(p.body)].filter(Boolean).join(" · ");
    let main, title = d.blogName || "My Blog", description = d.tagline || "";

    const post = o.view !== "home" && all.find((p) => p.slug === o.view);
    if (post) {
      const cover = safeUrl(post.cover_url);
      title = (post.title || "Untitled") + " · " + (d.blogName || "Blog");
      description = post.excerpt || plainText(post.body, 160);
      main = `<article class="article ${t.id === "magazine" ? "" : ""}">
        <a class="back" href="${esc(o.link(null))}">← All posts</a>
        <h1>${esc(post.title || "Untitled")}</h1><div class="meta">${esc(metaLine(post))}${has(d.author) ? " · " + esc(d.author) : ""}</div>
        ${cover ? `<img class="cover" src="${esc(cover)}" alt="">` : ""}
        <div class="content">${markdown(post.body) || "<p class=\"empty\">This post is empty so far.</p>"}</div></article>${about}`;
    } else if (o.view !== "home") {
      main = `<p class="empty">That post isn't here. It may have been unpublished.</p><a class="back" href="${esc(o.link(null))}">← All posts</a>`;
    } else if (!all.length) {
      main = `<p class="empty">No posts yet. Good things are brewing.</p>${about}`;
    } else {
      const items = all.map((p) => {
        const href = esc(o.link(p.slug));
        const ex = esc(p.excerpt || plainText(p.body));
        if (t.id === "magazine") {
          const cover = safeUrl(p.cover_url);
          const initial = esc((p.title || "?").trim().charAt(0).toUpperCase());
          return `<li><a class="card" href="${href}"><div class="thumb">${cover ? `<img src="${esc(cover)}" alt="" loading="lazy">` : initial}</div>
            <div class="txt"><div class="meta">${esc(metaLine(p))}</div><h2>${esc(p.title || "Untitled")}</h2><p>${ex}</p></div></a></li>`;
        }
        return `<li><div class="meta">${esc(metaLine(p))}</div><h2><a href="${href}">${esc(p.title || "Untitled")}</a></h2><p>${ex}</p></li>`;
      }).join("");
      main = `<ul class="post-list">${items}</ul>${about}`;
    }
    return { title, description: plainText(description, 160), css: BLOG_BASE_CSS + BLOG_CSS[t.id](a),
      html: `${head}<main class="wrap">${main}</main>${foot}` };
  }

  /** A complete, stand-alone HTML file (for the live preview and for "Download"). */
  function toDocument(r, extraHead) {
    return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(r.title)}</title>${r.description ? `<meta name="description" content="${esc(r.description)}">` : ""}
<link rel="stylesheet" href="${FONTS}">${extraHead || ""}
<style>${r.css}</style></head><body>${r.html}</body></html>`;
  }

  /* ---------- addresses ---------- */
  function slugify(s, max = 40) {
    return String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, max).replace(/-+$/g, "");
  }

  const api = { esc, safeUrl, markdown, plainText, slugify, fmtDate, FONTS,
    RESUME_TEMPLATES, RESUME_SAMPLE, renderResume,
    BLOG_TEMPLATES, BLOG_SAMPLE, BLOG_SAMPLE_POSTS, renderBlog, toDocument };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.GeniusRender = api;
})(typeof window !== "undefined" ? window : globalThis);
