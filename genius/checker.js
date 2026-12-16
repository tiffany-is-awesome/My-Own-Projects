/* Resume & Blog Genius: the checker.
   Looks at a site's content and design and lists what to fix, small tips, and what is already good.
   Pure function, no network: it never visits outside links, it only checks that they are well formed
   and that links inside the site point at pages and posts that exist. */
(function () {
  const R = window.GeniusRender;
  const has = (v) => v != null && String(v).trim() !== "";
  const list = (v) => (Array.isArray(v) ? v : []);
  const words = (t) => (String(t || "").match(/[\p{L}\p{N}'’-]+/gu) || []).length;
  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const PRESENT = /^(present|current|now|today|ongoing)$/i;
  const MONTHS = "jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec";
  // Lines that describe a duty instead of a result, and phrases every other resume (or AI) uses.
  const DUTY = /^(responsible for|duties (included|include)|tasked with|in charge of|worked on|helped (with|to)|assisted (with|in)|handled|involved in|participated in)\b/i;
  const RESULT = /\d|%|\b(increas|reduc|grew|grow|sav|cut|improv|launch|won|award|built|creat|led|doubl|tripl|boost|lower|raised|rais|achiev|deliver|record|first|top|rank)/i;
  const CLICHES = ["team player", "hard-working", "hardworking", "hard worker", "detail-oriented", "detail oriented", "results-driven", "results driven", "go-getter", "self-starter", "think outside the box",
    "synergy", "proven track record", "fast-paced environment", "excellent communication skills", "dynamic professional", "passionate about", "highly motivated", "wears many hats", "go above and beyond"];
  const AI_TELLS = ["delve", "tapestry", "ever-evolving", "ever evolving", "in today's fast-paced", "in today’s fast-paced", "it's important to note", "it is important to note", "seamlessly", "unlock the power",
    "embark on a journey", "navigating the complexities", "a testament to", "leverage synergies", "in the realm of", "game-changer", "cutting-edge", "spearheaded", "elevate your", "look no further"];
  const found = (text, arr) => { const t = String(text || "").toLowerCase(); return arr.filter((p) => t.includes(p)); };

  /* ---------- colors ---------- */
  function rgb(hex) {
    const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex || "").trim()); if (!m) return null;
    let h = m[1]; if (h.length === 3) h = h.split("").map((c) => c + c).join("");
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  }
  function lum(c) { return c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0); }
  function contrast(a, b) { const x = rgb(a), y = rgb(b); if (!x || !y) return null; const l1 = lum(x), l2 = lum(y); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); }

  /* ---------- dates ---------- */
  function dateKind(s) {
    s = String(s || "").trim();
    if (!s) return null;
    if (PRESENT.test(s)) return "present";
    if (/^\d{4}$/.test(s)) return "year (2022)";
    if (new RegExp("^(" + MONTHS + ")[a-z]*\\.?,? \\d{4}$", "i").test(s)) return /^[a-z]{3,4}\.? /i.test(s) && !/^(may|june|july) /i.test(s) ? "short month (Jan 2022)" : "month (January 2022)";
    if (/^\d{1,2}\/\d{4}$/.test(s)) return "number (01/2022)";
    if (/^\d{4}-\d{1,2}$/.test(s)) return "number (2022-01)";
    return "other";
  }
  const yearOf = (s) => { const m = /(\d{4})/.exec(String(s || "")); return m ? +m[1] : null; };
  function monthOf(s) {
    s = String(s || "").toLowerCase(); let m;
    if ((m = /^(\d{1,2})\/\d{4}$/.exec(s))) return +m[1];
    if ((m = /^\d{4}-(\d{1,2})$/.exec(s))) return +m[1];
    const i = MONTHS.split("|").findIndex((x) => s.startsWith(x)); return i < 0 ? 0 : i > 8 ? i : i + 1;
  }

  /* ---------- markdown bits ---------- */
  function mdIssues(text) {
    const out = { noAlt: 0, badLinks: 0, httpImgs: 0, emptyLinks: 0 };
    String(text || "").replace(/!\[([^\]]*)\]\(([^)\s]*)[^)]*\)/g, (_, alt, url) => {
      if (!has(alt) || /^(describe the picture|description|image|photo|picture)$/i.test(alt.trim())) out.noAlt++;
      if (/^http:\/\//i.test(url)) out.httpImgs++;
      return "";
    }).replace(/\[([^\]]*)\]\(([^)\s]*)[^)]*\)/g, (_, txt, url) => {
      if (!has(url)) out.emptyLinks++;
      else if (!/^#/.test(url) && !R.innerTarget(url) && !R.safeUrl(url, { allowMail: true })) out.badLinks++;
      return "";
    });
    return out;
  }

  /**
   * check(site, posts, extra) → { score, label, fix: [], tips: [], good: [] }
   * Every item: { msg, why?, go?: { tab, path?, page?, post? } }. `go` tells the editor where to fix it.
   */
  function check(site, posts, extra) {
    const d = site.data || {}, kind = site.kind, X = extra || {};
    const fix = [], tips = [], good = [];
    const F = (msg, why, go) => fix.push({ msg, why, go }), T = (msg, why, go) => tips.push({ msg, why, go }), G = (msg) => good.push({ msg });
    posts = list(posts);
    const pages = list(d.pages), postSlugs = new Set(posts.map((p) => p.slug));
    const content = { tab: "content" };

    /* ===== resume content ===== */
    if (kind === "resume") {
      if (!has(d.name)) F("Add your name.", "It's the first thing anyone looks for.", { tab: "content", path: "name" });
      if (!has(d.headline)) T("Add a job title or headline under your name.", "It tells people what you do in two seconds.", { tab: "content", path: "headline" });
      if (!has(d.email) && !has(d.phone)) F("Add an email or phone number.", "Otherwise nobody can contact you.", { tab: "content", path: "email" });
      else if (has(d.email) && has(d.phone) && has(d.location)) G("Your contact details are complete.");
      if (has(d.email) && !EMAIL.test(String(d.email).trim())) F(`"${d.email}" doesn't look like an email address.`, "It must look like name@example.com to be clickable.", { tab: "content", path: "email" });
      if (/example\.(com|org)/i.test(String(d.email || "") + String(d.website || ""))) F("Your contact details still have example text.", "Swap in your real email and links so people can reach you.", { tab: "content", path: /example/i.test(d.email || "") ? "email" : "website" });
      if (/555[ -]?0\d{3}/.test(String(d.phone || ""))) F("Your phone number is still the example one.", "", { tab: "content", path: "phone" });
      if (has(d.phone)) { const n = String(d.phone).replace(/\D/g, "").length; if (n < 7 || n > 15) F("Your phone number looks too " + (n < 7 ? "short" : "long") + ".", "Double-check the digits.", { tab: "content", path: "phone" }); }
      if (has(d.website) && !R.safeUrl(d.website)) F("Your website link doesn't look like a web address.", "Try something like linkedin.com/in/you.", { tab: "content", path: "website" });

      const sumW = words(d.summary);
      if (!sumW) T("Write a short summary.", "Two or three sentences help people get you fast.", { tab: "content", path: "summary" });
      else if (sumW < 12) T("Your summary is very short.", "Aim for two or three sentences.", { tab: "content", path: "summary" });
      else if (sumW > 90) T(`Your summary is long (${sumW} words).`, "Readers skim. Around 30 to 60 words works best.", { tab: "content", path: "summary" });
      else G("Your summary is a nice, skimmable length.");
      if (!String(d.highlights || "").trim()) T("Add 10-second highlights.", "Most people skim a resume in seconds. Three bold lines at the top (press Suggest) show your best work first.", { tab: "content", path: "highlights" });
      else G("Your 10-second highlights put your best work first.");

      const jobs = list(d.experience), schools = list(d.education);
      if (!jobs.length && !schools.length && !list(d.projects).length) F("Add some experience, school or projects.", "A resume needs at least one of these.", content);

      // bullets
      let withNumbers = 0, allBullets = [];
      jobs.forEach((j, i) => {
        const b = String(j.bullets || "").split("\n").map((x) => x.replace(/^\s*(?:[-–—•*·▪●◦‣➢>]|\d{1,2}[.)])\s+|^\s*[•▪●◦‣➢]\s*/, "").trim()).filter(Boolean);
        const name = j.role || j.company || "job " + (i + 1);
        if (!has(j.role) && !has(j.company)) F(`Job ${i + 1} has no title or company.`, "", { tab: "content", path: `experience.${i}.role` });
        if (!b.length) T(`Add what you did at "${name}".`, "One line per achievement.", { tab: "content", path: `experience.${i}.bullets` });
        if (b.length > 6) T(`"${name}" has ${b.length} bullet points.`, "Keep the best 3 to 5 so the strong ones stand out.", { tab: "content", path: `experience.${i}.bullets` });
        if (b.some((x) => words(x) > 35)) T(`Some lines in "${name}" are very long.`, "Short lines are easier to skim.", { tab: "content", path: `experience.${i}.bullets` });
        if (b.some((x) => /\d/.test(x))) withNumbers++;
        allBullets = allBullets.concat(b.map((x) => ({ x, i })));
      });
      // bullet coach: duty lines and lines with no result
      const duty = allBullets.filter(({ x }) => DUTY.test(x));
      if (duty.length) T(`${duty.length} line${duty.length > 1 ? "s say" : " says"} what your job was, not what you achieved.`, `Like "${duty[0].x.slice(0, 50)}${duty[0].x.length > 50 ? "…" : ""}". Start with an action word and end with a result: "Cut wait times by 20%" beats "Responsible for customer service".`, { tab: "content", path: `experience.${duty[0].i}.bullets` });
      const flat = allBullets.filter(({ x }) => !RESULT.test(x));
      if (allBullets.length >= 4 && flat.length / allBullets.length > 0.6) T("Most of your lines don't show a result.", "Recruiters skim for what changed because of you. Add what grew, shrank, sped up or got built, even a rough number.", { tab: "content", path: `experience.${flat[0].i}.bullets` });
      else if (allBullets.length >= 3 && !duty.length) G("Your lines show results, not just duties.");
      // cliches and AI-sounding words
      const all = [d.summary, d.highlights, ...jobs.map((j) => j.bullets)].join("\n"), cl = found(all, CLICHES), ai = found(all, AI_TELLS);
      if (cl.length) T(`Some phrases sound like every other resume: "${cl.slice(0, 3).join("\", \"")}".`, "Recruiters see them all day. Swap one for a real example of you doing it.", { tab: "content", path: "summary" });
      if (ai.length) T(`Some words sound AI-written: "${ai.slice(0, 3).join("\", \"")}".`, "Most hiring managers now spot these. Say it the way you'd say it out loud.", { tab: "content", path: "summary" });
      if (!cl.length && !ai.length && allBullets.length >= 3) G("Your words sound like you, not like a template.");
      // two columns: robots read one column best
      const tpl = (R.RESUME_TEMPLATES || []).find((t) => t.id === site.template) || {};
      if (["modern", "rail", "split", "columns", "cards"].includes(tpl.layout)) T("Your design has two columns.", "People love it, but hiring robots (ATS) read one column best, and skills in a side column often get lost. When you apply online, also send your ATS version (Check tab), where skills are a plain list.", { tab: "check" });
      if (withNumbers) G("You show results with numbers. Recruiters love that.");
      else if (jobs.length) T("Add a number to at least one achievement.", "Like \"grew sign-ups by 30%\" or \"served 200 customers a day\".", { tab: "content", path: "experience.0.bullets" });
      const seenB = new Map(); let dupB = 0;
      allBullets.forEach(({ x, i }) => { const k = x.toLowerCase().replace(/\W+/g, " ").trim(); if (seenB.has(k)) dupB++; else seenB.set(k, i); });
      if (dupB) F(`The same achievement appears ${dupB + 1} times.`, "Remove the repeats so each line counts.", content);

      // skills
      const skills = String(d.skills || "").split(",").map((x) => x.trim()).filter(Boolean);
      const dupS = skills.filter((x, i) => skills.findIndex((y) => y.toLowerCase() === x.toLowerCase()) !== i);
      if (dupS.length) F(`Repeated skill${dupS.length > 1 ? "s" : ""}: ${[...new Set(dupS)].join(", ")}.`, "Each skill only needs to appear once.", { tab: "content", path: "skills" });
      if (!skills.length) T("Add a few skills.", "They're quick to scan and help you match job posts.", { tab: "content", path: "skills" });
      else if (skills.length > 20) T(`You list ${skills.length} skills.`, "Pick the 8 to 15 that matter most for the job you want.", { tab: "content", path: "skills" });

      // dates
      const dates = [], kinds = new Set(), now = new Date().getFullYear();
      [["experience", jobs], ["education", schools]].forEach(([key, arr]) => arr.forEach((it, i) => {
        const label = key === "experience" ? (it.role || it.company || "job " + (i + 1)) : (it.school || it.degree || "school " + (i + 1));
        ["start", "end"].forEach((f) => { const k = dateKind(it[f]); if (k && k !== "present") kinds.add(k); });
        const ys = yearOf(it.start), ye = PRESENT.test(String(it.end || "").trim()) ? now : yearOf(it.end);
        if (ys && ye && (ye < ys || (ye === ys && monthOf(it.end) && monthOf(it.start) > monthOf(it.end))))
          F(`"${label}" ends before it starts.`, "Check the start and end dates.", { tab: "content", path: `${key}.${i}.start` });
        if (ys && ys > now + 1) T(`"${label}" starts in ${ys}.`, "Is that a typo?", { tab: "content", path: `${key}.${i}.start` });
        if (key === "experience" && has(it.start) && !has(it.end)) T(`"${label}" has no end date.`, "Type \"Present\" if you still work there.", { tab: "content", path: `${key}.${i}.end` });
        dates.push(ys);
      }));
      if (kinds.has("other")) T("Some dates are written in an unusual way.", "Stick to one style, like \"2022\" or \"Jan 2022\".", content);
      const real = [...kinds].filter((k) => k !== "other");
      if (real.length > 1) F("Your dates use different styles: " + real.join(", ") + ".", "Pick one style everywhere so it looks tidy.", content);
      else if (real.length === 1 && dates.length > 1) G("Your dates all use the same style.");

      // length (one page is roughly 450 to 600 words)
      const total = words([d.name, d.headline, d.summary, d.skills, d.languages].join(" ")) +
        jobs.reduce((s, j) => s + words([j.role, j.company, j.location, j.bullets].join(" ")) + 4, 0) +
        schools.reduce((s, j) => s + words([j.school, j.degree, j.details].join(" ")) + 4, 0) +
        list(d.projects).reduce((s, j) => s + words([j.name, j.description].join(" ")), 0) +
        list(d.custom).reduce((s, c) => s + words(c.body), 0);
      if (total > 650) T(`About ${total} words: this will probably print on 2 pages.`, "One page fits roughly 450 to 600 words. Trim older jobs or long lines, or tap Squeeze onto one page in Design > Layout & spacing.", { tab: "design" });
      else if (total >= 120) G(`About ${total} words, so it should fit on one page.`);

      // skill proofs pointing at deleted posts
      if (d.skillProof && X.blogPosts) Object.entries(d.skillProof).forEach(([sk, slug]) => {
        if (!X.blogPosts.some((p) => p.slug === slug)) F(`The proof link for "${sk}" points to a post that's gone or unpublished.`, "", { tab: "content" });
      });
      if (d.skillProof && Object.keys(d.skillProof).length) G("Your skills link to real proof in your blog.");
    }

    /* ===== blog content ===== */
    if (kind === "blog") {
      if (!has(d.blogName)) F("Give your blog a name.", "", { tab: "content", path: "blogName" });
      if (!has(d.tagline)) T("Add a tagline.", "One line that tells visitors what your blog is about.", { tab: "content", path: "tagline" });
      if (!has(d.about)) T("Write a few lines about yourself.", "Readers like to know who's writing.", { tab: "content", path: "about" });
      const pub = posts.filter((p) => p.published);
      if (!posts.length) F("Write your first post.", "A blog without posts looks empty.", { tab: "posts" });
      else if (!pub.length) F("None of your posts are published yet.", "Switch on \"Published\" in a post when it's ready.", { tab: "posts" });
      const drafts = posts.length - pub.length;
      const pins = (d.startHere || []).filter((id) => pub.some((p) => p.id === id));
      if (pub.length >= 3 && !pins.length) T("Pick posts for \"Start here\".", "New visitors don't know where to begin. Pin your 1 to 3 best posts (in each post) and they appear at the top.", { tab: "posts" });
      else if (pins.length) G("New visitors get a \"Start here\" shortlist.");
      if (drafts && pub.length) T(drafts > 1 ? `${drafts} posts are still drafts.` : "1 post is still a draft.", "They stay private until you publish them. That's fine if they aren't ready.", { tab: "posts" });
      const titles = new Map();
      posts.forEach((p) => {
        const name = p.title || "Untitled post", go = { tab: "posts", post: p.id };
        const k = String(p.title || "").trim().toLowerCase();
        if (k && titles.has(k)) F(`Two posts are called "${p.title}".`, "Rename or delete the copy so readers don't see it twice.", go); else titles.set(k, 1);
        if (!p.published) return;
        if (!has(p.title)) F("A published post has no title.", "", go);
        const w = words(p.body);
        if (!w) F(`"${name}" is published but empty.`, "", go);
        else if (w < 60) T(`"${name}" is very short (${w} words).`, "That's okay for a quick note, but most posts are 300 words or more.", go);
        if (!has(p.excerpt)) T(`"${name}" has no short description.`, "It shows on post cards and in search results.", go);
        const m = mdIssues(p.body);
        if (m.noAlt) F(`${m.noAlt} picture${m.noAlt > 1 ? "s" : ""} in "${name}" ${m.noAlt > 1 ? "have" : "has"} no description (alt text).`, "Write it inside the brackets: ![a dog on the beach](link). It helps blind readers and search engines.", go);
        if (m.badLinks || m.emptyLinks) F(`"${name}" has ${m.badLinks + m.emptyLinks} broken link${m.badLinks + m.emptyLinks > 1 ? "s" : ""}.`, "Each link needs a full address like https://example.com.", go);
        if (m.httpImgs) T(`"${name}" has pictures from http:// links.`, "Use https:// so browsers don't block them.", go);
        if (has(p.cover_url) && !R.safeImg(p.cover_url)) F(`The cover picture link for "${name}" doesn't work.`, "", go);
        if (w >= 300) {
          const body = String(p.body || ""), links = (body.match(/(^|[^!])\[[^\]]*\]\(https?:\/\//gm) || []).length, pics = (body.match(/!\[[^\]]*\]\(/g) || []).length + (has(p.cover_url) ? 1 : 0);
          if (!links) T(`"${name}" doesn't link to any source.`, "One link to where a fact came from makes readers (and Google) trust you more.", go);
          if (!/\b(I|I'm|I’m|I've|I’ve|my|me|we|our)\b/.test(body)) T(`"${name}" doesn't mention your own experience.`, "Add one line about what happened when you tried it. First-hand stories are what readers can't get anywhere else.", go);
          if (w >= 500 && pics < 2) T(`"${name}" is a long wall of words.`, "Add 2 or 3 pictures, a chart or a screenshot. Posts with a few visuals get read further.", go);
          const ai = found(body, AI_TELLS);
          if (ai.length) T(`"${name}" has words that sound AI-written: "${ai.slice(0, 3).join("\", \"")}".`, "Readers notice. Say it the way you'd tell a friend.", go);
        }
      });
      if (pub.length >= 3) G(`${pub.length} published posts. Readers have plenty to explore.`);
      if (pub.length && !has(d.author)) T("Add your name.", "Each post then shows who wrote it. Readers trust posts with a real person behind them.", { tab: "content", path: "author" });
      else if (pub.length && !has(d.about)) T("Add a short bio.", "It shows under every post, so readers know why to listen to you.", { tab: "content", path: "about" });
      else if (pub.length) G("Every post shows who wrote it, with a short bio.");
      if (pub.length && pub.every((p) => has(p.excerpt))) G("Every published post has a short description.");
    }

    /* ===== pages ===== */
    const slugs = new Set();
    pages.forEach((p, i) => {
      const name = p.title || "page " + (i + 1), go = { tab: "pages", page: i };
      if (!has(p.title)) F(`Page ${i + 1} has no name, so it won't show in the menu.`, "", go);
      if (!has(p.body) || words(p.body) < 3) F(`The "${name}" page is empty.`, "Write something or delete it.", go);
      if (/you@example\.com|\+63 900 000 0000|Service one/.test(p.body || "")) F(`The "${name}" page still has example text.`, "Swap in your own details.", go);
      if (p.slug && slugs.has(p.slug)) F(`Two pages share the address "${p.slug}".`, "Rename one of them.", go); slugs.add(p.slug);
      const m = mdIssues(p.body);
      if (m.noAlt) F(`A picture on the "${name}" page has no description (alt text).`, "Write it inside the brackets: ![what it shows](link).", go);
      if (m.badLinks || m.emptyLinks) F(`The "${name}" page has a broken link.`, "Each link needs a full address like https://example.com.", go);
    });

    /* ===== buttons and internal links ===== */
    let btnOk = 0;
    list(d.buttons).forEach((b, i) => {
      const name = b.label || "button " + (i + 1), go = { tab: "buttons" }, to = String(b.to || "").trim();
      if (!to) return F(`The "${name}" button doesn't lead anywhere.`, "Pick where it goes, or remove it.", go);
      if (to.startsWith("page:") && !pages.some((p) => "page:" + p.slug === to)) return F(`The "${name}" button points to a page that no longer exists.`, "", go);
      if (to === "about" && kind !== "blog") return F(`The "${name}" button points to an About page that resumes don't have.`, "", go);
      if (to === "blog" && kind === "resume" && !(d.blogLink && d.blogLink.id)) return F(`The "${name}" button goes to your blog, but no blog is connected.`, "Connect one in Pages, or change the button.", go);
      if (to.startsWith("post:") && !postSlugs.has(to.slice(5))) return F(`The "${name}" button points to a post that no longer exists.`, "", go);
      if (!["home", "top", "next", "prev", "about", "blog"].includes(to) && !/^(page|post):/.test(to) && !R.safeUrl(to, { allowMail: true }))
        return F(`The "${name}" button has a link that doesn't work.`, "Use a full address like https://example.com or an email.", go);
      if (/example\.com/.test(to)) return F(`The "${name}" button still points to an example address.`, "", go);
      btnOk++;
    });
    // links between pages (text, pictures and stickers): point at pages and posts that exist, and are live
    const G2 = R.linkGraph(d, posts, kind);
    G2.links.filter((l) => l.src !== "button").forEach((l) => {
      const at = (G2.nodes.find((n) => n.key === l.from) || {}).title || "every page", go = { tab: "pages", linkmap: true };
      if (l.broken && !l.ext) F(`"${l.label}" on ${l.from === "all" ? "every page" : "\u201c" + at + "\u201d"} points to a page or post that's gone.`, "Open the link map to point it somewhere else.", go);
      else if (l.draft) T(`"${l.label}" points to a post that isn't published yet.`, "Visitors will land on an empty page until you publish it.", go);
    });
    if (btnOk && btnOk === list(d.buttons).length) G(`All ${btnOk} button${btnOk > 1 ? "s" : ""} lead somewhere real.`);

    /* ===== writing: headings help long posts ===== */
    posts.forEach((p) => {
      const body = R.stripNotes(p.body || ""), words = (body.match(/\S+/g) || []).length, hs = (body.match(/^#{1,3}\s/gm) || []).map((h) => h.trim().length);
      const name = p.title || "Untitled", go = { post: p.id };
      if (words > 700 && !hs.length) T(`"${name}" is long with no headings.`, "Add a few ## headings so readers can skim, and [toc] for a table of contents.", go);
      for (let i = 1; i < hs.length; i++) if (hs[i] - hs[i - 1] > 1) { T(`"${name}" jumps from a big heading to a tiny one.`, "Go from ## to ### in order. It helps screen readers and skimmers.", go); break; }
      if (/\b(TODO|TK|lorem ipsum)\b/.test(body)) F(`"${name}" still has a placeholder (TODO, TK or lorem ipsum).`, "Notes to yourself belong in %% double percent signs %%, which never show on your site.", go);
    });
    /* ===== upkeep: things that quietly go stale ===== */
    const DAY = 864e5, now = X.now || Date.now(), age = (t) => (now - Date.parse(t || "")) / DAY;
    if (kind === "blog") {
      const old = posts.filter((p) => p.published && age(p.updated_at || p.published_at) > 365);
      if (old.length) T(`${old.length} published post${old.length > 1 ? "s haven't" : " hasn't"} been touched in over a year.`, "Give them a quick look: fix old facts and dead links. Visitors see an \u201cUpdated\u201d date when you do.", { tab: "posts" });
      const due = posts.filter((p) => p.published && /review by:?\s*(\d{4}-\d{2}-\d{2})/i.test(p.body || "") && Date.parse(RegExp.$1) < now);
      if (due.length) F(`${due.length} post${due.length > 1 ? "s are" : " is"} past the review date you set.`, "Update it, then change or remove the \u201creview by\u201d note.", { tab: "posts" });
    } else if (site.updated_at && age(site.updated_at) > 180) {
      T(`Your resume hasn't changed in ${Math.round(age(site.updated_at) / 30)} months.`, "Add your latest wins while you still remember the numbers.", content);
    }
    const exp = String(JSON.stringify(d.custom || []) + " " + (d.skills || "")).match(/(?:expires?|valid until|until)\s*:?\s*([A-Z][a-z]{2,8}\.? \d{4}|\d{4}(?:-\d{2})?)/g) || [];
    exp.forEach((m) => { const t = Date.parse(m.replace(/^\D+/, "")); if (t && t < now) F(`A certification looks expired (${m.trim()}).`, "Renew it, or show it as past so nobody is misled.", content); });

    /* ===== design ===== */
    const st = d.style || {};
    const bg = st.bg || "#ffffff", text = st.text, accent = d.accent || X.accent;
    const tc = text ? contrast(text, bg) : null;
    if (tc != null) {
      if (tc < 4.5) F("Your text color is hard to read on that background.", `Contrast is ${tc.toFixed(1)}:1; it should be at least 4.5:1. Pick a darker text or lighter background in Design.`, { tab: "design" });
      else if (tc >= 7) G("Your text is easy to read (strong contrast).");
    }
    const ac = accent ? contrast(accent, bg) : null;
    if (ac != null && ac < 3) T("Your main color is faint against the background.", `Headings and buttons in it may be hard to see (contrast ${ac.toFixed(1)}:1). Try a stronger color.`, { tab: "design" });
    const fancy = ["caveat", "fredoka", "pacifico", "dancing", "bebas", "abril"];
    if (st.bodyFont && fancy.some((f) => String(st.bodyFont).startsWith(f))) T("Your body text uses a decorative font.", "Fancy fonts are great for headings but tiring for long text. Try a plain one for the body.", { tab: "design" });
    if (st.headFont && st.bodyFont && st.headFont !== st.bodyFont) G("You pair a heading font with a different body font. Classy.");
    const an = d.anim || {};
    const moving = ["enter", "name", "btn", "bg"].filter((k) => an[k] && an[k] !== "none").length;
    if (moving >= 4 && an.speed === "fast") T("Lots of fast animation.", "A calmer speed feels more professional. Change it in Animate.", { tab: "animate" });
    else if (moving && moving <= 3) G("Your animations are lively without being too much.");
    if (has(d.photo) && kind === "resume") {
      if (!R.safeImg(d.photo)) F("Your photo link doesn't work.", "Upload the picture instead of pasting a link.", { tab: "content", path: "photo" });
    }

    /* ===== pasted-in junk characters (from Word, PDFs, other builders) ===== */
    const allText = JSON.stringify(d) + posts.map((p) => (p.title || "") + (p.body || "") + (p.excerpt || "")).join("");
    if (/\uFFFD/.test(allText)) F("Some characters didn't paste correctly (you'll see a � symbol).", "Retype the letters around it, often accents or quotes.", content);
    if (/[\u200B-\u200D\u2060\uFEFF]/.test(allText)) T("There are invisible characters from copy and paste.", "They can break words in odd places. Retyping the line fixes it.", content);

    const score = Math.max(0, Math.min(100, 100 - fix.length * 12 - tips.length * 4));
    const label = !fix.length && score >= 85 ? "Ready to shine" : fix.length <= 1 && score >= 65 ? "Almost there" : "Needs a little love";
    return { score, label, fix, tips, good };
  }

  /* ---------- proofreading: simple, honest checks that need no server ---------- */
  const FILLERS = ["very", "really", "just", "actually", "basically", "literally", "totally", "quite", "somewhat", "kind of", "sort of", "a lot"];
  function sentencesOf(text) {
    const plain = String(text || "").replace(/```[\s\S]*?```/g, " ").replace(/!\[[^\]]*\]\([^)]*\)/g, " ").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/^\s*(#+|>|[-*+]|\d+[.)])\s*/gm, "").replace(/[*_`]/g, "");
    return { plain, list: (plain.match(/[^.!?\n]+[.!?]*/g) || []).map((x) => x.trim()).filter((x) => x.length > 1) };
  }
  function syllables(w) { w = w.toLowerCase().replace(/[^a-z]/g, ""); if (w.length <= 3) return 1; return Math.max(1, (w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "").match(/[aeiouy]{1,2}/g) || []).length); }
  /** proof(markdown) → { stats: { words, sentences, minutes, ease, level }, issues: [{ kind, msg, find }] } */
  function proof(text) {
    const src = String(text || ""), { plain, list: sents } = sentencesOf(src), issues = [];
    const wordsArr = plain.match(/[\p{L}\p{N}'’-]+/gu) || [];
    const add = (kind, msg, find) => { if (issues.length < 60) issues.push({ kind, msg, find }); };
    let m; const rep = /\b([\p{L}']+)\s+\1\b/giu;
    while ((m = rep.exec(plain))) if (!/^(that|had|is)$/i.test(m[1])) add("fix", `Repeated word: “${m[0]}”`, m[0]);
    sents.forEach((x) => {
      const n = (x.match(/[\p{L}\p{N}'’-]+/gu) || []).length;
      if (n > 35) add("tip", `Long sentence (${n} words). Try splitting it.`, x.slice(0, 40));
      if (/^[a-z]/.test(x) && !/^(i\.e|e\.g|etc)/i.test(x)) add("fix", `Sentence starts with a small letter: “${x.slice(0, 30)}…”`, x.slice(0, 30));
    });
    if (/ {2,}\S/.test(src.replace(/ {2}\n/g, "\n"))) add("tip", "Double spaces between words.", "  ");
    if (/\bi\b/.test(plain)) add("fix", "“i” should be a capital “I”.", " i ");
    if (/\s[,.!?;:]/.test(plain)) add("tip", "A space before punctuation (like “word ,”).", (plain.match(/\s[,.!?;:]/) || [""])[0]);
    if (/[!?]{3,}/.test(plain)) add("tip", "Lots of !!! or ???. One is usually enough.", (plain.match(/[!?]{3,}/) || [""])[0]);
    const lower = " " + plain.toLowerCase() + " ";
    const fill = FILLERS.map((f) => [f, (lower.match(new RegExp("[^a-z]" + f.replace(" ", "\\s+") + "[^a-z]", "g")) || []).length]).filter(([, c]) => c >= 2);
    if (fill.length) add("tip", "Filler words you could cut: " + fill.map(([f, c]) => `“${f}” ×${c}`).join(", "), fill[0][0]);
    const paras = src.split(/\n\s*\n/).filter((x) => (x.match(/\S+/g) || []).length > 150);
    if (paras.length) add("tip", `${paras.length} very long paragraph${paras.length > 1 ? "s" : ""}. Short paragraphs are easier to read on phones.`, paras[0].slice(0, 30));
    if (/[​-‍﻿]|�/.test(src)) add("fix", "Invisible or broken characters from copy and paste.", "");
    const words = wordsArr.length, sc = Math.max(1, sents.length), syl = wordsArr.reduce((n, w) => n + syllables(w), 0);
    const ease = words ? Math.round(206.835 - 1.015 * (words / sc) - 84.6 * (syl / words)) : 0;
    const level = !words ? "" : ease >= 80 ? "Very easy to read" : ease >= 65 ? "Easy to read" : ease >= 50 ? "A bit dense" : "Hard to read";
    return { stats: { words, sentences: sents.length, minutes: Math.max(1, Math.round(words / 220)), ease, level }, issues };
  }
  /** Tidies text pasted from Word, PDFs or other apps. */
  function cleanPaste(t) {
    return String(t || "").replace(/\r\n?/g, "\n").replace(/[​-‍⁠﻿]/g, "").replace(/ /g, " ")
      .replace(/^[ \t]*[•●▪◦‣➢·][ \t]*/gm, "- ").replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n");
  }


  /* ---------- ideas → paragraph: a small, private, offline writing helper ---------- */
  const TONES = {
    friendly: { open: [""], links: ["", "Also, ", "On top of that, ", "And honestly, "], last: "In the end, " },
    pro: { open: [""], links: ["", "In addition, ", "Furthermore, ", "Beyond that, "], last: "Overall, " },
    excited: { open: ["", "Okay, this is exciting!"], links: ["", "Plus, ", "Even better, ", "And guess what? "], last: "Best of all, " },
  };
  const DOING = new Set("went tried made built learned got saw found met ate had took gave wrote love loved like liked want wanted need think thought feel felt know knew am was can could will would should started finished visited won led helped created designed taught spent bought cooked baked read watched played ran moved decided realized hope plan believe enjoy enjoyed".split(" "));
  function tidyIdea(x) {
    let t = String(x).replace(/^\s*(?:[-*•●▪◦➢>]|\d+[.)])\s*/, "").replace(/\s+/g, " ").trim();
    if (!t) return "";
    t = t.replace(/\bi\b/g, "I").replace(/\bim\b/gi, "I'm").replace(/\bdont\b/gi, "don't").replace(/\bcant\b/gi, "can't").replace(/\bive\b/gi, "I've");
    t = t.replace(/[.!?…]*$/, (m) => m || ".");
    // "went to the market" has no subject: notes are usually about the writer, so add "I"
    const w = t.split(" ")[0].toLowerCase();
    if (/^[a-z]/.test(t) && (DOING.has(w) || (/ed$/.test(w) && w.length > 4))) t = "I " + t;
    return t;
  }
  function lowerFirst(t) { return /^(I\b|I'|[A-Z]{2})/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1); }
  /** Turn rough notes (one idea per line) into a paragraph. Deterministic, no network. */
  function ideasToParagraph(text, tone, seed) {
    const T = TONES[tone] || TONES.friendly;
    const ideas = String(text || "").split(/\n|;\s*/).map(tidyIdea).filter(Boolean);
    if (!ideas.length) return "";
    const n = seed || 0;
    const out = [];
    const open = T.open[n % T.open.length]; if (open && ideas.length > 1) out.push(open);
    ideas.forEach((t, i) => {
      let link = i === 0 ? "" : i === ideas.length - 1 && ideas.length > 2 ? T.last : T.links[(i + n) % T.links.length];
      const s = link && !/[?!]\s$/.test(link) ? link + lowerFirst(t) : link + t.charAt(0).toUpperCase() + t.slice(1);
      out.push(s);
    });
    return out.join(" ");
  }
  window.GeniusCheck = { check, contrast, dateKind, proof, cleanPaste, ideasToParagraph };
})();
