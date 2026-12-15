/* Resume & Blog Genius: bring in an existing resume (PDF, Word .docx, plain text, or pasted text).
   Everything happens in the browser: the file never leaves the person's device.
   extractText(file) -> plain text.  parse(text) -> { data, found, warn } for the review screen.
   Rule: never invent anything. If we can't tell what a line is, it is kept for the person to place, and we say so. */
(function (root) {
  "use strict";

  /* ---------- getting the text out ---------- */
  async function extractText(file) {
    const name = (file && file.name || "").toLowerCase();
    if (/\.docx$/.test(name)) return docxText(await file.arrayBuffer());
    if (/\.pdf$/.test(name) || file.type === "application/pdf") return pdfText(await file.arrayBuffer());
    if (/\.doc$/.test(name)) throw new Error("Old Word files (.doc) can't be read here. In Word, use Save As and pick .docx or PDF, then try again.");
    return (await file.text()).replace(/\r\n?/g, "\n");
  }

  /** A .docx is a zip. Read word/document.xml with the browser's own unzipper, no library needed. */
  async function docxText(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(buf);
    let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error("That file doesn't look like a Word document.");
    let p = dv.getUint32(eocd + 16, true); const n = dv.getUint16(eocd + 10, true);
    for (let k = 0; k < n; k++) {
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
      const fl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      const fname = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + fl));
      if (fname === "word/document.xml") {
        const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
        const raw = u8.subarray(start, start + csize);
        let xml;
        if (method === 0) xml = new TextDecoder().decode(raw);
        else if (method === 8 && typeof DecompressionStream !== "undefined") {
          const s = new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
          xml = await new Response(s).text();
        } else throw new Error("This browser can't open Word files. Save it as PDF, or paste the text instead.");
        return xmlText(xml);
      }
      p += 46 + fl + xl + cl;
    }
    throw new Error("That Word file has no text we can read.");
  }
  function xmlText(xml) {
    const ent = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
    return xml.replace(/<w:tab\/>/g, "\t").replace(/<w:br[^>]*\/>/g, "\n").replace(/<\/w:p>/g, "\n")
      .replace(/<w:numPr>/g, "• ").replace(/<[^>]+>/g, "")
      .replace(/&(amp|lt|gt|quot|apos);/g, (_, e) => ent[e]).replace(/&#(\d+);/g, (_, c) => String.fromCodePoint(+c))
      .replace(/[ \t]+\n/g, "\n");
  }

  /** PDF text with Mozilla's PDF.js, loaded only when someone actually picks a PDF. */
  async function pdfText(buf) {
    const base = new URL("vendor/pdfjs/", document.baseURI).href;
    const pdfjs = await import(base + "pdf.min.mjs");
    pdfjs.GlobalWorkerOptions.workerSrc = base + "pdf.worker.min.mjs";
    const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise;
    const out = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const tc = await (await doc.getPage(i)).getTextContent();
      let line = "", lastY = null;
      for (const it of tc.items) {
        const y = it.transform ? Math.round(it.transform[5]) : lastY;
        if (lastY != null && y != null && Math.abs(y - lastY) > 2 && line.trim()) { out.push(line); line = ""; }
        line += it.str; if (it.hasEOL) { out.push(line); line = ""; }
        lastY = y;
      }
      if (line.trim()) out.push(line);
      out.push("");
    }
    return out.join("\n");
  }

  /* ---------- sorting the text into resume sections ---------- */
  const HEADS = [
    ["summary", /^(professional\s+)?(summary|profile|about( me)?|objective|career objective|personal statement)$/i],
    ["experience", /^((work|professional|relevant)\s+)?(experience|employment( history)?|work history|career history)$/i],
    ["education", /^(education|academic background|qualifications|education (and|&) training)$/i],
    ["skills", /^((key|core|technical)\s+)?(skills|competencies|expertise|tools)( (and|&) (tools|abilities|languages))?$/i],
    ["projects", /^((selected|personal|key)\s+)?projects$/i],
    ["languages", /^languages?$/i],
    ["custom", /^(certifications?|licen[cs]es( (and|&) certifications)?|awards( (and|&) (honors|achievements))?|achievements|honors|volunteer(ing)?( experience| work)?|activities|interests|publications|references|additional information|training|courses)$/i],
  ];
  const MON = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
  const DATE = `(?:${MON}\\s*\\d{4}|\\d{1,2}[/.-]\\d{4}|\\d{4})`;
  const RANGE = new RegExp(`(${DATE})\\s*(?:-|–|—|to|until)\\s*(${DATE}|present|current|now|today|ongoing)`, "i");
  const SINGLE = new RegExp(`(?:^|\\s|\\()(${MON}\\s*\\d{4}|(?:19|20)\\d{2})(?:\\)|\\s*$)`, "i");
  const BULLET = /^\s*(?:[-–—•*·▪●◦‣➢>]|\d{1,2}[.)])\s+/;
  const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/;
  const PHONE = /(\+?\d[\d\s().-]{7,}\d)/;
  const URL_RE = /((?:https?:\/\/)?(?:www\.)?[\w-]+(?:\.[\w-]+)+(?:\/[\w\-./?=&%#]*)?)/i;

  const tidyDate = (s) => {
    s = String(s || "").trim();
    if (/^(present|current|now|today|ongoing)$/i.test(s)) return "Present";
    const m = s.match(/^(\d{1,2})[/.-](\d{4})$/);
    if (m && +m[1] >= 1 && +m[1] <= 12) return ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+m[1] - 1] + " " + m[2];
    const w = s.match(new RegExp(`^(${MON})\\s*(\\d{4})$`, "i"));
    if (w) return w[1].slice(0, 3).replace(/^./, (c) => c.toUpperCase()) + " " + w[2];
    return s;
  };
  /** "Designer at Acme", "Designer | Acme", "Acme — Designer"… -> [role, company] (best guess, flagged for review). */
  function splitRoleCompany(t) {
    t = t.replace(/[,|·–—-]\s*$/, "").trim();
    let m = t.match(/^(.+?)\s+(?:at|@)\s+(.+)$/i); if (m) return [m[1], m[2]];
    m = t.split(/\s+[|·–—]\s+|\s+-\s+|,\s+/); if (m.length >= 2) return [m[0], m.slice(1).join(", ")];
    return [t, ""];
  }

  function parse(text) {
    const warn = [], found = [];
    const lines = String(text || "").replace(/\r\n?/g, "\n").replace(/ /g, " ").replace(/\t+/g, "  ").split("\n").map((x) => x.replace(/\s+$/, ""));
    const d = { name: "", headline: "", summary: "", email: "", phone: "", location: "", website: "", linkedin: "", portfolio: "",
      experience: [], education: [], projects: [], skills: "", languages: "", custom: [] };
    if (!lines.some((x) => x.trim())) return { data: d, found, warn: ["We couldn't find any text. If this is a scanned PDF (a picture of a page), paste the text instead."] };

    // contact details anywhere in the first lines
    const top = lines.slice(0, 15).join("\n");
    const em = top.match(EMAIL); if (em) d.email = em[0];
    const li = text.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[\w-]+\/?/i); if (li) d.linkedin = li[0].replace(/^https?:\/\/(www\.)?/i, "");
    for (const l of lines.slice(0, 15)) {
      if (!d.phone) { const ph = l.replace(EMAIL, "").match(PHONE); if (ph && ph[1].replace(/\D/g, "").length >= 8 && !RANGE.test(l)) d.phone = ph[1].trim(); }
      for (const part of l.split(/\s*[|·•,]\s*|\s{2,}/)) {
        const u = part.replace(EMAIL, "").match(URL_RE);
        if (u && /\.[a-z]{2,}/i.test(u[1]) && !/linkedin\.com/i.test(u[1]) && !/^\d/.test(u[1]) && !d.website) d.website = u[1].replace(/^https?:\/\/(www\.)?/i, "");
      }
    }

    // split into blocks by headings
    let sec = "head", cur = null; const blocks = { head: [] }, customs = [];
    for (const raw of lines) {
      const l = raw.trim(); const bare = l.replace(/[:\s]+$/, "").replace(/\s+/g, " ");
      const h = bare.length <= 45 && HEADS.find(([, re]) => re.test(bare));
      if (h) {
        sec = h[0];
        if (sec === "custom") { cur = { title: bare.replace(/^\w/, (c) => c.toUpperCase()), lines: [] }; customs.push(cur); }
        else blocks[sec] = blocks[sec] || [];
        continue;
      }
      if (sec === "custom") cur.lines.push(l); else blocks[sec].push(l);
    }

    // header: name, headline, location
    const headLines = blocks.head.filter(Boolean);
    const isContact = (l) => EMAIL.test(l) || (PHONE.test(l) && l.replace(/\D/g, "").length >= 8) || /linkedin|https?:|www\./i.test(l);
    const nameLine = headLines.find((l) => !isContact(l) && l.split(/\s+/).length <= 6 && /\p{L}/u.test(l) && !RANGE.test(l));
    if (nameLine) d.name = nameLine.replace(/\s+/g, " ").trim(); else warn.push("We couldn't spot your name. Add it at the top.");
    const after = headLines.slice(headLines.indexOf(nameLine) + 1).filter((l) => !isContact(l));
    if (after[0] && after[0].length <= 80) d.headline = after.shift().trim();
    const loc = headLines.find((l) => isContact(l) && /[A-Za-z]+,\s*[A-Za-z]+/.test(l.replace(EMAIL, "")));
    if (loc) { const m = loc.replace(EMAIL, "").split(/\s*[|·•]\s*|\s{2,}/).find((x) => /^[\p{L} .'-]+,\s*[\p{L} .'-]+$/u.test(x.trim())); if (m) d.location = m.trim(); }
    if (!blocks.summary && after.length && after.join(" ").length > 60) blocks.summary = after;

    if (blocks.summary) d.summary = blocks.summary.filter(Boolean).join(" ").replace(/\s+/g, " ").trim();

    // entries: an entry starts at a line with dates, plus the title line(s) right above it
    const entries = (ls) => {
      const out = []; let e = null, pending = [];
      for (const l of ls) {
        if (!l) continue;
        const r = l.match(RANGE) || (!BULLET.test(l) && l.length < 90 ? l.match(SINGLE) : null);
        if (r) {
          const rest = l.replace(r[0], "").replace(/[\s,|·–—()-]+$/, "").replace(/^[\s,|·–—()-]+/, "").trim();
          e = { head: [...pending, rest].filter(Boolean), start: tidyDate(r[1]), end: r[2] ? tidyDate(r[2]) : "", body: [] };
          if (!r[2]) { e.end = e.start; e.start = ""; }
          out.push(e); pending = [];
        } else if (BULLET.test(l) || (e && l.length > 70)) { (e ? e.body : pending).push(l.replace(BULLET, "").trim()); }
        else if (e && e.head.length < 3 && !e.body.length) e.head.push(l);
        else { pending.push(l); if (pending.length > 2 && e) { e.body.push(pending.shift()); } }
      }
      if (pending.length && e) e.body.push(...pending);
      return out;
    };
    for (const e of entries(blocks.experience || [])) {
      const [role, company] = splitRoleCompany(e.head[0] || "");
      const x = { role, company: company || e.head[1] || "", location: "", start: e.start, end: e.end, bullets: e.body.join("\n") };
      if (company && e.head[1]) x.location = e.head[1];
      d.experience.push(x);
    }
    if (blocks.experience && !d.experience.length && blocks.experience.some(Boolean)) {
      d.experience.push({ role: "", company: "", bullets: blocks.experience.filter(Boolean).join("\n") });
      warn.push("Your work experience had no dates we could read, so it's all in one entry. Split it up and add the dates.");
    }
    for (const e of entries(blocks.education || [])) {
      const h = e.head.join(" · ");
      const deg = e.head.find((x) => /\b(bachelor|master|b\.?s\.?c?|b\.?a\.?|m\.?s\.?c?|m\.?b\.?a|ph\.?d|diploma|degree|certificate|associate|high school|bs|ba|ms|ma)\b/i.test(x)) || "";
      const school = e.head.find((x) => x !== deg) || (deg ? "" : h);
      d.education.push({ school: school || "", degree: deg, start: e.start, end: e.end, details: e.body.join("; ") });
    }
    if (blocks.education && !d.education.length && blocks.education.some(Boolean)) {
      const ls = blocks.education.filter(Boolean); d.education.push({ school: ls[0], degree: ls[1] || "", details: ls.slice(2).join("; ") });
    }
    for (const e of entries(blocks.projects || [])) d.projects.push({ name: e.head[0] || "", description: e.body.join(" "), link: "" });
    if (blocks.projects && !d.projects.length) {
      let p = null;
      for (const l of blocks.projects) { if (!l) continue; if (!BULLET.test(l) && l.length < 60) { p = { name: l, description: "", link: "" }; d.projects.push(p); } else if (p) p.description = (p.description + " " + l.replace(BULLET, "")).trim(); }
    }
    const listOf = (ls) => (ls || []).join(",").split(/\s*[,;|•·]\s*|\n/).map((x) => x.replace(BULLET, "").replace(/^[\p{L} ]{2,25}:\s*/u, (m) => m.length < 20 ? "" : m).trim()).filter((x) => x && x.length <= 40);
    d.skills = [...new Set(listOf(blocks.skills))].join(", ");
    d.languages = [...new Set(listOf(blocks.languages))].join(", ");
    for (const c of customs) if (c.lines.some(Boolean)) d.custom.push({ id: Math.random().toString(36).slice(2, 8), title: c.title, body: c.lines.filter(Boolean).map((l) => "- " + l.replace(BULLET, "")).join("\n") });

    // what we found, for the review screen
    if (d.name) found.push(["Name", d.name]);
    if (d.headline) found.push(["Headline", d.headline]);
    const ct = [d.email, d.phone, d.location, d.website, d.linkedin].filter(Boolean); if (ct.length) found.push(["Contact", ct.join(" · ")]);
    if (d.summary) found.push(["Summary", d.summary.length > 140 ? d.summary.slice(0, 140) + "…" : d.summary]);
    d.experience.forEach((x) => found.push(["Job", [x.role, x.company].filter(Boolean).join(" · ") + (x.start || x.end ? ` (${[x.start, x.end].filter(Boolean).join(" – ")})` : "")]));
    d.education.forEach((x) => found.push(["School", [x.degree, x.school].filter(Boolean).join(" · ") + (x.end ? ` (${x.end})` : "")]));
    d.projects.forEach((x) => found.push(["Project", x.name]));
    if (d.skills) found.push(["Skills", d.skills]);
    if (d.languages) found.push(["Languages", d.languages]);
    d.custom.forEach((c) => found.push(["Section", c.title]));

    if (!d.email && !d.phone) warn.push("No email or phone found. Add one so people can reach you.");
    if (!blocks.experience) warn.push("We didn't find a work experience heading. If you have jobs, check they landed in the right place.");
    if (d.experience.some((x) => !x.company)) warn.push("Some job titles and company names were on one line. Check they're split correctly.");
    if (text.length > 400 && found.length < 4) warn.push("Most of the layout couldn't be read reliably. Look through each section before you share it.");
    warn.push("Formatting (fonts, columns, colors) isn't copied. Your new design takes over.");
    if (!d.experience.length) d.experience.push({});
    if (!d.education.length) d.education.push({});
    return { data: d, found, warn };
  }

  const api = { extractText, parse, docxText, xmlText };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.GeniusImport = api;
})(typeof window !== "undefined" ? window : globalThis);
