/* Resume & Blog Genius: the builder (landing page, sign-in, my sites, editor with live preview, publishing).
   Plain JavaScript, no build step. Needs config.js, render.js and supabase-js (loaded in index.html).
   Pages are addressed with the hash: #/  ·  #/sites  ·  #/edit/<site id>  ·  #/edit/<site id>/post/<post id> */
(function () {
  "use strict";
  const R = window.GeniusRender, CFG = window.GENIUS_CONFIG;
  const esc = R.esc;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const debounce = (fn, ms) => { let t; const d = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; d.flush = () => { clearTimeout(t); fn(); }; return d; };

  /* ---------- Supabase ---------- */
  const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY, {
    auth: { storageKey: "genius.auth", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  const SITE_COLS = "id,kind,slug,title,template,data,published,created_at,updated_at";
  const POST_COLS = "id,site_id,title,slug,excerpt,body,cover_url,published,published_at,created_at,updated_at";

  /** Friendly words for database errors. */
  function why(e) {
    const m = (e && (e.message || e.error_description)) || String(e || "");
    if (e && e.code === "23505") return "That address is already taken. Try another one.";
    if (/reserved/i.test(m)) return "That address is reserved. Please pick another.";
    if (/slug_check/.test(m)) return "Addresses can use lowercase letters, numbers and dashes (3 to 40 characters).";
    if (/Invalid login/i.test(m)) return "That email and password don't match.";
    if (/already registered/i.test(m)) return "There's already an account with that email. Try signing in.";
    if (/Password should be/i.test(m)) return "Your password needs at least 6 characters.";
    if (/Failed to fetch|NetworkError|network/i.test(m)) return "Can't reach the server. Check your internet connection.";
    return m || "Something went wrong.";
  }

  /* ---------- state ---------- */
  const S = {
    user: null,
    sites: null,          // my sites (dashboard)
    site: null,           // the site open in the editor
    posts: [],            // its posts (blogs)
    postId: null,         // the post open in the editor, if any
    tab: "content",
    device: "desktop",
    previewView: "home",  // blog preview: "home" or a post slug
    save: "",             // "saving" | "saved" | "error: …"
  };

  /* ---------- small UI helpers ---------- */
  let toastTimer;
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("on");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("on"), 2600);
  }
  function modal(html, { wide = false, onClose } = {}) {
    const root = $("#modalRoot");
    root.innerHTML = `<div class="modal-bg"><div class="modal${wide ? " wide" : ""}" role="dialog" aria-modal="true">${html}</div></div>`;
    const close = () => { root.innerHTML = ""; document.removeEventListener("keydown", onKey); onClose && onClose(); };
    const onKey = (e) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    $(".modal-bg", root).addEventListener("mousedown", (e) => { if (e.target.classList.contains("modal-bg")) close(); });
    $$("[data-close]", root).forEach((b) => b.addEventListener("click", close));
    const first = $("input,button.primary", root); first && setTimeout(() => first.focus(), 30);
    return { el: $(".modal", root), close };
  }
  function confirmBox(title, text, okLabel = "Delete") {
    return new Promise((res) => {
      let answered = false;
      const m = modal(`<h2>${esc(title)}</h2><p class="sub">${esc(text)}</p>
        <div class="foot"><button class="btn" data-close>Cancel</button><button class="btn danger" id="cOk">${esc(okLabel)}</button></div>`,
        { onClose: () => { if (!answered) res(false); } });
      $("#cOk", m.el).onclick = () => { answered = true; m.close(); res(true); };
    });
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast("Link copied!"); }
    catch (e) { window.prompt("Copy this link:", text); }
  }
  /** Where a live site can be seen. */
  function liveUrl(slug, post) {
    const base = new URL("site.html", location.href.split("#")[0]);
    base.search = ""; base.searchParams.set("s", slug); if (post) base.searchParams.set("p", post);
    return base.toString();
  }

  /* ---------- rendering a site into a full HTML document ---------- */
  function siteDoc(site, posts, view) {
    const r = site.kind === "resume"
      ? R.renderResume(site.data, site.template)
      : R.renderBlog(site.data, site.template, posts, { view: view || "home", link: (s) => (s ? "#" + s : "#") });
    return R.toDocument(r);
  }
  /** Posts a visitor would see, newest first. In the editor, drafts show too (marked by the badge in the list). */
  function sortPosts(posts) {
    return [...posts].sort((a, b) => new Date(b.published_at || b.created_at || 0) - new Date(a.published_at || a.created_at || 0));
  }
  function thumb(doc) {
    return `<div class="thumb"><iframe tabindex="-1" aria-hidden="true" loading="lazy" sandbox="" srcdoc="${esc(doc)}"></iframe></div>`;
  }

  /* ================================================================
     ROUTER
     ================================================================ */
  async function route() {
    const h = location.hash.replace(/^#\/?/, "");
    const parts = h.split("/").filter(Boolean);
    renderNav();
    if (parts[0] === "sites") return needUser(() => viewSites());
    if (parts[0] === "edit" && parts[1]) return needUser(() => viewEditor(parts[1], parts[2] === "post" ? parts[3] : null));
    return viewLanding();
  }
  function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }
  function needUser(fn) {
    if (S.user) return fn();
    viewLanding();
    authModal("signin", () => fn());
  }

  function renderNav() {
    const nav = $("#topnav");
    if (S.user) {
      nav.innerHTML = `<span class="who" title="${esc(S.user.email)}">${esc(S.user.email)}</span>
        <a class="btn sm" href="#/sites">My sites</a><button class="btn sm ghost" id="signOut">Sign out</button>`;
      $("#signOut").onclick = async () => { await flushSaves(); await sb.auth.signOut(); toast("Signed out. See you soon!"); go("#/"); };
    } else {
      nav.innerHTML = `<button class="btn sm ghost" id="navIn">Sign in</button><button class="btn sm primary" id="navUp">Get started</button>`;
      $("#navIn").onclick = () => authModal("signin", () => go("#/sites"));
      $("#navUp").onclick = () => authModal("signup", () => go("#/sites"));
    }
  }

  /* ================================================================
     LANDING
     ================================================================ */
  function viewLanding() {
    leaveEditor();
    const resumeT = R.RESUME_TEMPLATES.map((t) => tplCard("resume", t)).join("");
    const blogT = R.BLOG_TEMPLATES.map((t) => tplCard("blog", t)).join("");
    $("#app").innerHTML = `
      <section class="hero">
        <h1>Your resume and blog,<br><em>live in minutes.</em></h1>
        <p>Pick a template, fill in a simple form, watch it come to life as you type, then share one link. No coding, no design degree, no fuss.</p>
        <div class="cta">
          <button class="btn primary lg" data-start="resume">📄 Make my resume</button>
          <button class="btn lg" data-start="blog">✍️ Start my blog</button>
        </div>
      </section>
      <div class="steps">
        <div class="step"><b>1 · Pick</b><span>Choose from ${R.RESUME_TEMPLATES.length} resume and ${R.BLOG_TEMPLATES.length} blog designs.</span></div>
        <div class="step"><b>2 · Fill in</b><span>Type into friendly boxes. We handle the layout.</span></div>
        <div class="step"><b>3 · Preview</b><span>See every change instantly, on a laptop or a phone.</span></div>
        <div class="step"><b>4 · Go live</b><span>Flip one switch and get a link to share anywhere.</span></div>
      </div>
      <div class="gallery-wrap">
        <h2>Resume templates</h2><p>Clean, readable and ready to print as a PDF.</p>
        <div class="gallery">${resumeT}</div>
        <h2 style="margin-top:46px">Blog templates</h2><p>Write in plain words. Add headings, lists, links and photos with one click.</p>
        <div class="gallery">${blogT}</div>
      </div>
      <div class="footer">${esc(CFG.APP_NAME)} · Made with care (and a little genius)</div>`;
    $$("[data-start]").forEach((b) => b.onclick = () => startNew(b.dataset.start));
    $$(".gallery .tpl").forEach((b) => b.onclick = () => startNew(b.dataset.kind, b.dataset.tpl));
  }
  function tplCard(kind, t, on) {
    const doc = kind === "resume"
      ? R.toDocument(R.renderResume(R.RESUME_SAMPLE, t.id))
      : R.toDocument(R.renderBlog(R.BLOG_SAMPLE, t.id, R.BLOG_SAMPLE_POSTS));
    return `<button class="tpl${on ? " on" : ""}" data-kind="${kind}" data-tpl="${esc(t.id)}" type="button">${thumb(doc)}
      <div class="cap"><b>${esc(t.name)}</b><span>${esc(t.blurb)}</span></div></button>`;
  }
  function startNew(kind, tpl) {
    if (!S.user) return authModal("signup", () => newSiteModal(kind, tpl));
    newSiteModal(kind, tpl);
  }

  /* ================================================================
     SIGN IN / SIGN UP
     ================================================================ */
  function authModal(mode, after) {
    const isUp = mode === "signup";
    const m = modal(`
      <h2>${isUp ? "Create your free account" : "Welcome back"}</h2>
      <p class="sub">${isUp ? "So your resume and blog are saved and can go live." : "Sign in to edit your sites."}</p>
      <form id="authForm" novalidate>
        <label class="field"><span>Email</span><input class="input" type="email" name="email" autocomplete="email" required></label>
        <label class="field"><span>Password</span><input class="input" type="password" name="password" autocomplete="${isUp ? "new-password" : "current-password"}" minlength="6" required>
          ${isUp ? "<small>At least 6 characters.</small>" : ""}</label>
        <p class="err" id="authErr" hidden></p>
        <div class="foot"><button class="btn" type="button" data-close>Cancel</button>
          <button class="btn primary" type="submit">${isUp ? "Create account" : "Sign in"}</button></div>
      </form>
      <div class="switch-mode">${isUp ? "Already have an account?" : "New here?"}
        <button class="linkish" id="authSwitch" type="button">${isUp ? "Sign in" : "Create an account"}</button>
        ${isUp ? "" : `<br><button class="linkish" id="authForgot" type="button" style="margin-top:8px">Forgot password?</button>`}</div>`);
    const form = $("#authForm", m.el), err = $("#authErr", m.el);
    const fail = (t) => { err.textContent = t; err.hidden = false; };
    $("#authSwitch", m.el).onclick = () => { m.close(); authModal(isUp ? "signin" : "signup", after); };
    const forgot = $("#authForgot", m.el);
    if (forgot) forgot.onclick = async () => {
      const email = form.email.value.trim();
      if (!/^\S+@\S+\.\S+$/.test(email)) return fail("Type your email above first, then press Forgot password.");
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.href.split("#")[0] });
      if (error) return fail(why(error));
      err.hidden = true; toast("Check your email for a reset link.");
    };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const email = form.email.value.trim(), password = form.password.value;
      if (!/^\S+@\S+\.\S+$/.test(email)) return fail("Please type a valid email address.");
      if (password.length < 6) return fail("Your password needs at least 6 characters.");
      const btn = $("button[type=submit]", form); btn.disabled = true; btn.textContent = "One moment…";
      try {
        const { data, error } = isUp ? await sb.auth.signUp({ email, password }) : await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
        if (!data.session) { m.close(); return modal(`<h2>Check your email</h2><p class="sub">We sent a link to ${esc(email)}. Open it, then come back and sign in.</p><div class="foot"><button class="btn primary" data-close>OK</button></div>`); }
        S.user = data.session.user; renderNav();
        m.close(); toast(isUp ? "Account created. Let's build something great!" : "Signed in.");
        after && after();
      } catch (ex) { fail(why(ex)); btn.disabled = false; btn.textContent = isUp ? "Create account" : "Sign in"; }
    };
  }
  function newPasswordModal() {
    const m = modal(`<h2>Choose a new password</h2><form id="pwForm"><label class="field"><span>New password</span>
      <input class="input" type="password" name="pw" minlength="6" autocomplete="new-password" required></label>
      <p class="err" id="pwErr" hidden></p><div class="foot"><button class="btn primary" type="submit">Save password</button></div></form>`);
    $("#pwForm", m.el).onsubmit = async (e) => {
      e.preventDefault();
      const { error } = await sb.auth.updateUser({ password: e.target.pw.value });
      if (error) { const x = $("#pwErr", m.el); x.textContent = why(error); x.hidden = false; return; }
      m.close(); toast("Password updated."); go("#/sites");
    };
  }

  /* ================================================================
     MY SITES
     ================================================================ */
  async function viewSites() {
    leaveEditor();
    $("#app").innerHTML = `<div class="loading">Fetching your sites…</div>`;
    const { data, error } = await sb.from("genius_sites").select(SITE_COLS).eq("user_id", S.user.id).order("updated_at", { ascending: false });
    if (error) { $("#app").innerHTML = `<div class="page"><p class="err">${esc(why(error))}</p><button class="btn" onclick="location.reload()">Try again</button></div>`; return; }
    S.sites = data;
    const blogs = data.filter((s) => s.kind === "blog").map((s) => s.id);
    let posts = [];
    if (blogs.length) {
      const r = await sb.from("genius_posts").select("id,site_id,title,slug,excerpt,body,cover_url,published,published_at,created_at").in("site_id", blogs);
      posts = r.data || [];
    }
    const card = (s) => {
      const doc = siteDoc(s, sortPosts(posts.filter((p) => p.site_id === s.id)));
      const url = liveUrl(s.slug);
      return `<div class="card">${thumb(doc)}<div class="body">
        <div style="display:flex;gap:6px;align-items:center"><span class="badge kind">${s.kind === "resume" ? "Resume" : "Blog"}</span>
          <span class="badge ${s.published ? "live" : "draft"}">${s.published ? "Live" : "Draft"}</span></div>
        <h3>${esc(s.title || (s.kind === "resume" ? "Untitled resume" : "Untitled blog"))}</h3>
        <div class="link">${s.published ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(url.replace(/^https?:\/\//, ""))}</a>` : "Not live yet"}</div>
        <div class="actions"><a class="btn sm primary" href="#/edit/${s.id}">Edit</a>
          ${s.published ? `<button class="btn sm" data-copy="${esc(url)}">Copy link</button>` : ""}
          <button class="btn sm danger" data-del="${s.id}">Delete</button></div></div></div>`;
    };
    const newCard = `<div class="new-card"><b style="color:var(--ink);font-size:17px">Make something new</b>
      <button class="btn primary" data-start="resume">📄 New resume</button><button class="btn" data-start="blog">✍️ New blog</button></div>`;
    $("#app").innerHTML = `<div class="page">
      <div class="page-head"><div><h1>My sites</h1><p>Everything you've made. Live ones have a link anyone can open.</p></div></div>
      ${data.length ? `<div class="cards">${data.map(card).join("")}${newCard}</div>` : `
      <div class="empty-state"><div class="big">🪄</div><h2>A blank canvas. How poetic.</h2>
        <p class="muted">Start with a resume, a blog, or both. Each one takes a few minutes.</p>
        <div class="cta"><button class="btn primary lg" data-start="resume">📄 Make my resume</button><button class="btn lg" data-start="blog">✍️ Start my blog</button></div></div>`}
    </div>`;
    $$("[data-start]").forEach((b) => b.onclick = () => newSiteModal(b.dataset.start));
    $$("[data-copy]").forEach((b) => b.onclick = () => copy(b.dataset.copy));
    $$("[data-del]").forEach((b) => b.onclick = async () => {
      const s = data.find((x) => x.id === b.dataset.del);
      if (!(await confirmBox("Delete this " + s.kind + "?", `"${s.title || "Untitled"}" and its live link will be gone for good${s.kind === "blog" ? ", along with all its posts" : ""}.`))) return;
      const { error } = await sb.from("genius_sites").delete().eq("id", s.id);
      if (error) return toast(why(error));
      toast("Deleted."); viewSites();
    });
  }

  /* ---------- creating a site ---------- */
  function newSiteModal(kind, tpl) {
    let k = kind === "blog" ? "blog" : "resume";
    let t = tpl;
    const draw = () => {
      const tpls = k === "resume" ? R.RESUME_TEMPLATES : R.BLOG_TEMPLATES;
      if (!tpls.some((x) => x.id === t)) t = tpls[0].id;
      return `<h2>What are we making?</h2><p class="sub">You can change the template any time.</p>
        <div class="kind-pick">
          <button type="button" data-k="resume" class="${k === "resume" ? "on" : ""}"><div class="e">📄</div><b>Resume</b><span>A one-page summary of you, ready to share or print.</span></button>
          <button type="button" data-k="blog" class="${k === "blog" ? "on" : ""}"><div class="e">✍️</div><b>Blog</b><span>A home for your posts, with a page for each one.</span></button>
        </div>
        <div class="gallery">${tpls.map((x) => tplCard(k, x, x.id === t)).join("")}</div>
        <label class="switch" style="font-weight:500"><input type="checkbox" id="useSample" checked> Start with example text I can replace</label>
        <p class="err" id="newErr" hidden></p>
        <div class="foot"><button class="btn" data-close>Cancel</button><button class="btn primary" id="create">Create ${k}</button></div>`;
    };
    const m = modal(draw(), { wide: true });
    const wire = () => {
      $$("[data-k]", m.el).forEach((b) => b.onclick = () => { k = b.dataset.k; m.el.innerHTML = draw(); wire(); });
      $$(".tpl", m.el).forEach((b) => b.onclick = () => { t = b.dataset.tpl; $$(".tpl", m.el).forEach((x) => x.classList.toggle("on", x === b)); });
      $$("[data-close]", m.el).forEach((b) => b.onclick = m.close);
      $("#create", m.el).onclick = async (e) => {
        e.target.disabled = true; e.target.textContent = "Creating…";
        try { const id = await createSite(k, t, $("#useSample", m.el).checked); m.close(); go("#/edit/" + id); }
        catch (ex) { const x = $("#newErr", m.el); x.textContent = why(ex); x.hidden = false; e.target.disabled = false; e.target.textContent = "Create " + k; }
      };
    };
    wire();
  }
  function randomSlug(base) {
    const b = R.slugify(base, 30) || "my-site";
    return (b.length < 3 ? b + "-site" : b) + "-" + Math.random().toString(36).slice(2, 6);
  }
  async function createSite(kind, template, sample) {
    const data = kind === "resume"
      ? (sample ? clone(R.RESUME_SAMPLE) : { name: "", headline: "", experience: [{}], education: [{}], projects: [] })
      : (sample ? clone(R.BLOG_SAMPLE) : { blogName: "", tagline: "", author: "", about: "" });
    const title = kind === "resume" ? (data.name || "") : (data.blogName || "");
    let row, error;
    for (let i = 0; i < 4; i++) {   // a random address could (rarely) be taken: just try another
      ({ data: row, error } = await sb.from("genius_sites").insert({ kind, template, data, title, slug: randomSlug(kind === "resume" ? "resume" : "my-blog") }).select("id").single());
      if (!error || error.code !== "23505") break;
    }
    if (error) throw error;
    if (kind === "blog") {
      const posts = sample
        ? R.BLOG_SAMPLE_POSTS.map((p) => ({ site_id: row.id, title: p.title, slug: p.slug, body: p.body, excerpt: "", cover_url: "", published: false }))
        : [{ site_id: row.id, title: "My first post", slug: "my-first-post", body: "Write something wonderful here.", published: false }];
      const r = await sb.from("genius_posts").insert(posts);
      if (r.error) console.warn("Couldn't add starter posts", r.error);
    }
    return row.id;
  }

  /* ================================================================
     EDITOR
     ================================================================ */
  const RESUME_FIELDS = [
    { sec: "About you", open: true, fields: [
      ["name", "Full name", "text", "Juan dela Cruz"], ["headline", "Job title or headline", "text", "Product Designer"],
      ["summary", "Short summary", "textarea", "Two or three sentences about what you do and what you're great at."],
      ["photo", "Photo address (optional)", "url", "https://…/me.jpg", "Paste a link to a photo that's already online."]] },
    { sec: "Contact", fields: [
      ["email", "Email", "email", "you@example.com"], ["phone", "Phone", "tel", "+63 917 555 0123"],
      ["location", "City / Country", "text", "Makati, Philippines"], ["website", "Website or LinkedIn", "url", "linkedin.com/in/you"]] },
    { sec: "Experience", list: "experience", item: "job", label: (x) => [x.role, x.company].filter(Boolean).join(" · ") || "New job", fields: [
      ["role", "Job title", "text", "Senior Designer"], ["company", "Company", "text", "Acme Inc."], ["location", "Location", "text", "Taguig"],
      ["start", "Start", "text", "2022", null, "half"], ["end", "End", "text", "Present", null, "half"],
      ["bullets", "What you did (one per line)", "textarea", "Led the redesign of…\nGrew sign-ups by 30%…"]] },
    { sec: "Education", list: "education", item: "school", label: (x) => x.degree || x.school || "New school", fields: [
      ["school", "School", "text", "University of the Philippines"], ["degree", "Degree or course", "text", "BS Computer Science"],
      ["start", "Start", "text", "2015", null, "half"], ["end", "End", "text", "2019", null, "half"], ["details", "Details (optional)", "text", "Cum laude, Dean's lister"]] },
    { sec: "Projects", list: "projects", item: "project", label: (x) => x.name || "New project", fields: [
      ["name", "Project name", "text", "Jeepney Route Finder"], ["link", "Link (optional)", "url", "github.com/you/project"],
      ["description", "What it is", "textarea", "One or two lines about it."]] },
    { sec: "Skills & languages", fields: [
      ["skills", "Skills (separate with commas)", "textarea", "Figma, Research, Excel"], ["languages", "Languages (separate with commas)", "text", "English, Filipino"]] },
  ];
  const BLOG_FIELDS = [
    { sec: "Blog details", open: true, fields: [
      ["blogName", "Blog name", "text", "Kape & Code"], ["tagline", "Tagline", "text", "What your blog is about, in one line"],
      ["author", "Your name", "text", "Maria Santos"], ["about", "About you (shown under posts)", "textarea", "A few friendly lines about who's writing."]] },
  ];
  const ACCENTS = ["#1f3a5f", "#0f766e", "#6d28d9", "#be123c", "#c2410c", "#2563eb", "#111827", "#9a3412"];

  const saveSite = debounce(() => doSaveSite(), 700);
  const savePost = debounce(() => doSavePost(), 700);
  const refreshPreview = debounce(() => drawPreview(), 120);
  let pendingPostIds = new Set();

  function leaveEditor() { if (S.site) { flushSaves(); } S.site = null; S.postId = null; document.body.classList.remove("editing"); }
  async function flushSaves() { saveSite.flush && S.site && S._dirtySite && await doSaveSite(); if (pendingPostIds.size) await doSavePost(); }

  function setSave(state) {
    S.save = state;
    const el = $("#saveState"); if (!el) return;
    el.className = "save-state" + (state.startsWith("error") ? " bad" : "");
    el.textContent = state === "saving" ? "Saving…" : state === "saved" ? "All changes saved ✓" : state.startsWith("error") ? "⚠ Not saved: " + state.slice(7) : "";
  }
  async function doSaveSite() {
    if (!S.site || !S._dirtySite) return;
    const s = S.site; S._dirtySite = false; setSave("saving");
    const title = (s.kind === "resume" ? s.data.name : s.data.blogName) || "";
    s.title = title.slice(0, 120);
    const { error } = await sb.from("genius_sites").update({ data: s.data, template: s.template, title: s.title }).eq("id", s.id);
    if (error) { S._dirtySite = true; setSave("error: " + why(error)); setTimeout(() => saveSite(), 5000); return; }
    setSave("saved");
  }
  async function doSavePost() {
    const ids = [...pendingPostIds]; pendingPostIds = new Set();
    for (const id of ids) {
      const p = S.posts.find((x) => x.id === id); if (!p) continue;
      setSave("saving");
      const { data, error } = await sb.from("genius_posts").update({ title: p.title, slug: p.slug, excerpt: p.excerpt, body: p.body, cover_url: p.cover_url, published: p.published })
        .eq("id", id).select("published_at").single();
      if (error) {
        if (error.code === "23505") { setSave("error: another post already uses that address"); markSlugErr(true); }
        else { pendingPostIds.add(id); setSave("error: " + why(error)); setTimeout(() => savePost(), 5000); }
        return;
      }
      markSlugErr(false);
      p.published_at = data.published_at;
    }
    setSave("saved");
  }
  function markSlugErr(on) { const e = $("#postSlugErr"); if (e) e.hidden = !on; }
  function siteChanged() { S._dirtySite = true; setSave("saving"); saveSite(); refreshPreview(); }
  function postChanged(p) { pendingPostIds.add(p.id); setSave("saving"); savePost(); refreshPreview(); }

  async function viewEditor(siteId, postId) {
    if (!S.site || S.site.id !== siteId) {
      await flushSaves();
      $("#app").innerHTML = `<div class="loading">Opening your workspace…</div>`;
      const { data, error } = await sb.from("genius_sites").select(SITE_COLS).eq("id", siteId).maybeSingle();
      if (error || !data) { $("#app").innerHTML = `<div class="page"><div class="empty-state"><div class="big">🔍</div><h2>We couldn't find that one</h2><p class="muted">${esc(error ? why(error) : "It may have been deleted.")}</p><div class="cta"><a class="btn primary" href="#/sites">Back to my sites</a></div></div></div>`; return; }
      S.site = data; S.site.data = S.site.data || {}; S._dirtySite = false; S.posts = [];
      if (data.kind === "blog") {
        const r = await sb.from("genius_posts").select(POST_COLS).eq("site_id", siteId);
        S.posts = r.data || [];
      }
      S.tab = data.kind === "blog" ? "posts" : "content"; S.previewView = "home";
    }
    S.postId = postId && S.posts.some((p) => p.id === postId) ? postId : null;
    if (S.postId) { S.tab = "posts"; S.previewView = S.posts.find((p) => p.id === S.postId).slug; }
    else if (S.site.kind === "blog" && S.tab === "posts") S.previewView = "home";
    document.body.classList.add("editing");
    drawEditor();
  }

  function drawEditor() {
    const s = S.site;
    const tabs = s.kind === "resume"
      ? [["content", "Content"], ["design", "Design"], ["publish", "Go live"]]
      : [["posts", "Posts"], ["content", "Blog info"], ["design", "Design"], ["publish", "Go live"]];
    $("#app").innerHTML = `<div class="editor" id="editor">
      <div class="panel">
        <div class="panel-head">
          <div class="top"><a class="btn sm ghost" href="#/sites" title="Back to my sites">←</a>
            <h1 style="flex:1">${esc(s.title || (s.kind === "resume" ? "Untitled resume" : "Untitled blog"))}</h1>
            <span class="badge ${s.published ? "live" : "draft"}" id="liveBadge">${s.published ? "Live" : "Draft"}</span></div>
          <div class="top" style="margin-top:6px"><span class="save-state" id="saveState"></span></div>
          <div class="tabs" role="tablist">${tabs.map(([id, label]) => `<button role="tab" data-tab="${id}" class="${S.tab === id ? "on" : ""}">${label}</button>`).join("")}</div>
        </div>
        <div class="panel-body" id="panelBody"></div>
      </div>
      <div class="preview">
        <div class="preview-bar">
          <div class="seg device"><button data-dev="desktop" class="${S.device === "desktop" ? "on" : ""}">🖥 Desktop</button><button data-dev="phone" class="${S.device === "phone" ? "on" : ""}">📱 Phone</button></div>
          <div style="display:flex;gap:6px">
            ${s.kind === "resume" ? `<button class="btn sm" id="printBtn" title="Save as PDF from the print window">🖨 Print / PDF</button>` : ""}
            <button class="btn sm" id="dlBtn" title="Download this page as an HTML file">⬇ HTML</button>
            <button class="btn sm mobile-only" id="closePrev" style="display:none">✕ Back to editing</button>
          </div>
        </div>
        <div class="preview-stage ${S.device}" id="stage"><iframe id="pv" title="Live preview" sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-modals"></iframe></div>
      </div>
      <div class="mobile-switch"><button class="btn primary" id="showPrev">👀 Preview</button></div>
    </div>`;
    setSave(S.save === "saving" ? "saving" : S.save);
    $$("[data-tab]").forEach((b) => b.onclick = () => {
      S.tab = b.dataset.tab;
      if (S.postId && S.tab !== "posts") { S.postId = null; history.replaceState(null, "", "#/edit/" + s.id); }
      if (S.tab !== "posts" || !S.postId) S.previewView = "home";
      drawEditor();
    });
    $$("[data-dev]").forEach((b) => b.onclick = () => { S.device = b.dataset.dev; $("#stage").className = "preview-stage " + S.device; $$("[data-dev]").forEach((x) => x.classList.toggle("on", x === b)); });
    const ed = $("#editor");
    $("#showPrev").onclick = () => { ed.classList.add("show-preview"); $("#closePrev").style.display = ""; };
    $("#closePrev").onclick = () => { ed.classList.remove("show-preview"); $("#closePrev").style.display = "none"; };
    $("#dlBtn").onclick = () => {
      const blob = new Blob([siteDoc(s, sortPosts(S.posts), S.previewView)], { type: "text/html" });
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
      a.download = (R.slugify(s.title) || s.kind) + ".html"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
    const pb = $("#printBtn"); if (pb) pb.onclick = () => { const w = $("#pv").contentWindow; w.focus(); w.print(); };
    drawPanel();
    drawPreview();
  }

  /* ---------- preview ---------- */
  function drawPreview() {
    const f = $("#pv"); if (!f || !S.site) return;
    let y = 0; try { y = f.contentWindow.scrollY; } catch (e) {}
    f.onload = () => {
      try {
        f.contentWindow.scrollTo(0, y);
        // Blog links inside the preview switch the preview's page instead of navigating away.
        f.contentDocument.addEventListener("click", (e) => {
          const a = e.target.closest("a"); if (!a) return;
          const href = a.getAttribute("href") || "";
          if (href.startsWith("#")) { e.preventDefault(); S.previewView = href.slice(1) || "home"; y = 0; drawPreview(); }
          else if (!a.target) { e.preventDefault(); window.open(a.href, "_blank", "noopener"); }
        });
      } catch (e) {}
    };
    f.srcdoc = siteDoc(S.site, sortPosts(S.posts), S.previewView);
  }

  /* ---------- the form panel ---------- */
  function drawPanel() {
    const body = $("#panelBody"), s = S.site;
    if (S.tab === "design") body.innerHTML = designPanel();
    else if (S.tab === "publish") body.innerHTML = publishPanel();
    else if (S.tab === "posts") body.innerHTML = S.postId ? postPanel() : postsPanel();
    else body.innerHTML = formSections(s.kind === "resume" ? RESUME_FIELDS : BLOG_FIELDS, s.data);
    wirePanel();
  }

  function fieldHtml(path, [key, label, type, ph, help], value) {
    const id = "f_" + path.replace(/\W/g, "_");
    const v = esc(value == null ? "" : value);
    const input = type === "textarea"
      ? `<textarea class="input" id="${id}" data-path="${esc(path)}" placeholder="${esc(ph || "")}" rows="3">${v}</textarea>`
      : `<input class="input" id="${id}" data-path="${esc(path)}" type="${type === "url" ? "text" : type}" ${type === "url" ? 'inputmode="url"' : ""} placeholder="${esc(ph || "")}" value="${v}">`;
    return `<label class="field" for="${id}"><span>${esc(label)}</span>${input}${help ? `<small>${esc(help)}</small>` : ""}</label>`;
  }
  function fieldsHtml(prefix, fields, obj) {
    let out = "", halves = [];
    const flush = () => { if (halves.length) { out += `<div class="row">${halves.join("")}</div>`; halves = []; } };
    for (const f of fields) {
      const h = fieldHtml(prefix + f[0], f, obj ? obj[f[0]] : "");
      if (f[5] === "half") halves.push(h); else { flush(); out += h; }
    }
    flush(); return out;
  }
  function formSections(sections, data) {
    return sections.map((sec, i) => {
      let inner;
      if (sec.list) {
        const items = Array.isArray(data[sec.list]) ? data[sec.list] : [];
        inner = items.map((it, n) => `<div class="repeat"><div class="repeat-head"><b>${esc(sec.label(it || {}))}</b><div class="tools">
            <button class="icon-btn" data-move="${sec.list}:${n}:-1" title="Move up" ${n === 0 ? "disabled" : ""}>↑</button>
            <button class="icon-btn" data-move="${sec.list}:${n}:1" title="Move down" ${n === items.length - 1 ? "disabled" : ""}>↓</button>
            <button class="icon-btn" data-remove="${sec.list}:${n}" title="Remove">✕</button></div></div>
            ${fieldsHtml(`${sec.list}.${n}.`, sec.fields, it || {})}</div>`).join("")
          + `<button class="btn sm" data-add="${sec.list}">+ Add ${sec.item}</button>`;
      } else inner = fieldsHtml("", sec.fields, data);
      return `<details class="sec" ${sec.open || i === 0 ? "open" : ""}><summary>${esc(sec.sec)}</summary><div class="sec-body">${inner}</div></details>`;
    }).join("");
  }
  function setPath(obj, path, value) {
    const keys = path.split("."); let o = obj;
    for (let i = 0; i < keys.length - 1; i++) {
      const k = keys[i], nextIsIndex = /^\d+$/.test(keys[i + 1]);
      if (o[k] == null || typeof o[k] !== "object") o[k] = nextIsIndex ? [] : {};
      o = o[k];
    }
    o[keys[keys.length - 1]] = value;
  }

  function designPanel() {
    const s = S.site, tpls = s.kind === "resume" ? R.RESUME_TEMPLATES : R.BLOG_TEMPLATES;
    const cur = tpls.find((t) => t.id === s.template) || tpls[0];
    const accent = s.data.accent || "";
    return `<details class="sec" open><summary>Template</summary><div class="sec-body"><div class="tpl-pick">
        ${tpls.map((t) => `<button data-tpl="${t.id}" class="${t.id === cur.id ? "on" : ""}"><b>${esc(t.name)}</b><span>${esc(t.blurb)}</span></button>`).join("")}
      </div></div></details>
      <details class="sec" open><summary>Accent color</summary><div class="sec-body"><div class="colors">
        <button data-color="" title="Template default" class="${!accent ? "on" : ""}" style="background:${cur.accent}"></button>
        ${ACCENTS.filter((c) => c !== cur.accent).map((c) => `<button data-color="${c}" class="${accent === c ? "on" : ""}" style="background:${c}" title="${c}"></button>`).join("")}
        <input type="color" id="customColor" value="${/^#[0-9a-f]{6}$/i.test(accent) ? accent : cur.accent}" title="Pick any color">
      </div><small class="muted" style="display:block;margin-top:8px">Used for headings, links and highlights.</small></div></details>`;
  }

  function publishPanel() {
    const s = S.site, url = liveUrl(s.slug);
    return `<div class="publish-box">
        <label class="switch"><input type="checkbox" id="pubToggle" ${s.published ? "checked" : ""}> <span id="pubLabel">${s.published ? "Your " + s.kind + " is live" : "Not live yet"}</span></label>
        <p class="muted" style="margin:8px 0 0;font-size:13.5px">${s.published ? "Anyone with the link can see it. Changes you make show up right away." : "Switch this on to get a link you can share. Only you can see drafts."}</p>
        ${s.kind === "blog" ? `<p class="muted" style="margin:6px 0 0;font-size:13.5px">Each post also has its own switch, so unfinished posts stay private.</p>` : ""}
        ${s.published ? `<div class="live-link"><a href="${esc(url)}" target="_blank" rel="noopener" id="liveA">${esc(url)}</a>
          <button class="btn sm" id="copyLive">Copy link</button><a class="btn sm" href="${esc(url)}" target="_blank" rel="noopener">Open ↗</a></div>` : ""}
      </div>
      <details class="sec" open><summary>Your address</summary><div class="sec-body">
        <div class="addr" style="display:flex;align-items:center;border:1px solid var(--line);border-radius:9px;overflow:hidden;background:#fff">
          <span style="padding:9px 0 9px 10px;color:var(--muted);font-size:13px;white-space:nowrap">…site.html?s=</span>
          <input id="slugIn" style="border:0;outline:none;padding:9px 10px 9px 2px;flex:1;min-width:60px" value="${esc(s.slug)}" maxlength="40" autocomplete="off" spellcheck="false">
        </div>
        <small class="muted" style="display:block;margin-top:6px">Lowercase letters, numbers and dashes. For example: <b>juan-dela-cruz</b></small>
        <p class="err" id="slugErr" hidden></p>
        <div style="display:flex;gap:8px;margin-top:10px"><button class="btn sm primary" id="slugSave">Save address</button>
          <button class="btn sm" id="slugSuggest">Suggest one from my name</button></div>
      </div></details>`;
  }

  function postsPanel() {
    const posts = sortPosts(S.posts);
    return `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
        <b>${posts.length} post${posts.length === 1 ? "" : "s"}</b><button class="btn sm primary" id="newPost">+ New post</button></div>
      ${posts.length ? posts.map((p) => `<div class="post-row" data-post="${p.id}" tabindex="0" role="button">
          <div class="t"><b>${esc(p.title || "Untitled")}</b><span>${p.published ? "Published " + esc(R.fmtDate(p.published_at)) : "Draft · only you can see it"}</span></div>
          <span class="badge ${p.published ? "live" : "draft"}">${p.published ? "Live" : "Draft"}</span></div>`).join("")
        : `<p class="muted">No posts yet. Your first one is a click away.</p>`}
      ${!S.site.published && posts.some((p) => p.published) ? `<p class="muted" style="font-size:13px">Tip: your blog itself isn't live yet. Turn it on in <b>Go live</b>.</p>` : ""}`;
  }

  function postPanel() {
    const p = S.posts.find((x) => x.id === S.postId);
    const url = liveUrl(S.site.slug, p.slug);
    return `<button class="btn sm ghost" id="backPosts" style="margin-bottom:10px">← All posts</button>
      <div class="publish-box">
        <label class="switch"><input type="checkbox" id="postPub" ${p.published ? "checked" : ""}> <span>${p.published ? "Published" : "Draft"}</span></label>
        ${p.published && S.site.published ? `<div class="live-link"><a href="${esc(url)}" target="_blank" rel="noopener">${esc(url)}</a><button class="btn sm" id="copyPost">Copy</button></div>` : ""}
        ${p.published && !S.site.published ? `<p class="muted" style="margin:8px 0 0;font-size:13px">Visitors will see it once your blog is live (in <b>Go live</b>).</p>` : ""}
      </div>
      <label class="field"><span>Title</span><input class="input" id="pTitle" value="${esc(p.title)}" maxlength="200" placeholder="A catchy title"></label>
      <label class="field"><span>Post address</span><input class="input" id="pSlug" value="${esc(p.slug)}" maxlength="80" spellcheck="false">
        <small>Part of the link to this post. Lowercase letters, numbers and dashes.</small><p class="err" id="postSlugErr" hidden>Another post already uses that address.</p></label>
      <label class="field"><span>Cover photo address (optional)</span><input class="input" id="pCover" value="${esc(p.cover_url)}" maxlength="500" placeholder="https://…/photo.jpg"></label>
      <label class="field"><span>Your post</span>
        <div class="md-bar">
          <button type="button" data-md="h">Heading</button><button type="button" data-md="b"><b>B</b></button><button type="button" data-md="i"><i>I</i></button>
          <button type="button" data-md="ul">• List</button><button type="button" data-md="ol">1. List</button><button type="button" data-md="q">❝ Quote</button>
          <button type="button" data-md="a">🔗 Link</button><button type="button" data-md="img">🖼 Photo</button>
        </div>
        <textarea class="input tall" id="pBody" maxlength="100000" placeholder="Start writing…">${esc(p.body)}</textarea></label>
      <div class="md-help">Tips: <code>## Heading</code> · <code>**bold**</code> · <code>*italic*</code> · <code>- list item</code> · <code>&gt; quote</code> · <code>[text](https://link)</code></div>
      <label class="field"><span>Short summary (optional)</span><textarea class="input" id="pExcerpt" maxlength="400" placeholder="Shown in the post list. Leave empty to use the first lines.">${esc(p.excerpt)}</textarea></label>
      <button class="btn sm danger" id="delPost">Delete this post</button>`;
  }

  function wirePanel() {
    const s = S.site, body = $("#panelBody");
    // plain fields
    $$("[data-path]", body).forEach((el) => el.addEventListener("input", () => {
      setPath(s.data, el.dataset.path, el.value);
      const head = el.closest(".repeat"); // refresh the little label on repeated items
      if (head) { const sec = RESUME_FIELDS.find((x) => x.list === el.dataset.path.split(".")[0]); const n = +el.dataset.path.split(".")[1];
        if (sec) $(".repeat-head b", head).textContent = sec.label(s.data[sec.list][n] || {}); }
      if (el.dataset.path === "name" || el.dataset.path === "blogName") $(".panel-head h1").textContent = el.value || "Untitled";
      siteChanged();
    }));
    $$("[data-add]", body).forEach((b) => b.onclick = () => { const k = b.dataset.add; if (!Array.isArray(s.data[k])) s.data[k] = []; s.data[k].push({}); siteChanged(); redrawKeepOpen(); });
    $$("[data-remove]", body).forEach((b) => b.onclick = () => { const [k, n] = b.dataset.remove.split(":"); s.data[k].splice(+n, 1); siteChanged(); redrawKeepOpen(); });
    $$("[data-move]", body).forEach((b) => b.onclick = () => {
      const [k, n, d] = b.dataset.move.split(":"), i = +n, j = i + +d, a = s.data[k];
      if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; siteChanged(); redrawKeepOpen();
    });
    // design
    $$("[data-tpl]", body).forEach((b) => b.onclick = () => { s.template = b.dataset.tpl; siteChanged(); drawPanel(); });
    $$("[data-color]", body).forEach((b) => b.onclick = () => { s.data.accent = b.dataset.color; siteChanged(); drawPanel(); });
    const cc = $("#customColor", body); if (cc) cc.oninput = () => { s.data.accent = cc.value; siteChanged(); $$("[data-color]", body).forEach((x) => x.classList.remove("on")); };
    // publish
    const pt = $("#pubToggle", body);
    if (pt) pt.onchange = async () => {
      pt.disabled = true; await flushSaves();
      const { error } = await sb.from("genius_sites").update({ published: pt.checked }).eq("id", s.id);
      pt.disabled = false;
      if (error) { pt.checked = !pt.checked; return toast(why(error)); }
      s.published = pt.checked; toast(s.published ? "🎉 You're live!" : "Taken offline. Only you can see it now.");
      const badge = $("#liveBadge"); badge.className = "badge " + (s.published ? "live" : "draft"); badge.textContent = s.published ? "Live" : "Draft";
      drawPanel();
    };
    const cl = $("#copyLive", body); if (cl) cl.onclick = () => copy(liveUrl(s.slug));
    const slugIn = $("#slugIn", body);
    if (slugIn) {
      const err = $("#slugErr", body);
      slugIn.oninput = () => { const c = slugIn.selectionStart; slugIn.value = slugIn.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"); slugIn.setSelectionRange(c, c); err.hidden = true; };
      $("#slugSuggest", body).onclick = () => { slugIn.value = R.slugify((s.kind === "resume" ? s.data.name : s.data.blogName) || s.title || "", 40) || slugIn.value; slugIn.focus(); };
      $("#slugSave", body).onclick = async () => {
        const v = slugIn.value.replace(/^-+|-+$/g, "");
        if (!/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(v)) { err.textContent = "Use 3 to 40 lowercase letters, numbers or dashes (not starting or ending with a dash)."; err.hidden = false; return; }
        if (v === s.slug) return toast("That's already your address.");
        const { error } = await sb.from("genius_sites").update({ slug: v }).eq("id", s.id);
        if (error) { err.textContent = why(error); err.hidden = false; return; }
        s.slug = v; toast(s.published ? "Address updated. Your old link no longer works." : "Address saved."); drawPanel();
      };
    }
    // posts list
    const np = $("#newPost", body);
    if (np) np.onclick = async () => {
      np.disabled = true;
      let n = 1, slug = "new-post"; while (S.posts.some((p) => p.slug === slug)) slug = "new-post-" + ++n;
      const { data, error } = await sb.from("genius_posts").insert({ site_id: s.id, title: "", slug, body: "", published: false }).select(POST_COLS).single();
      np.disabled = false;
      if (error) return toast(why(error));
      S.posts.push(data); go(`#/edit/${s.id}/post/${data.id}`);
    };
    $$("[data-post]", body).forEach((r) => {
      const open = () => go(`#/edit/${s.id}/post/${r.dataset.post}`);
      r.onclick = open; r.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } };
    });
    // one post
    if (S.postId) wirePost(body);
  }
  function redrawKeepOpen() {
    const open = $$("details.sec", $("#panelBody")).map((d) => d.open), y = $(".panel").scrollTop;
    drawPanel();
    $$("details.sec", $("#panelBody")).forEach((d, i) => { if (open[i] !== undefined) d.open = open[i]; });
    $(".panel").scrollTop = y;
  }

  function wirePost(body) {
    const s = S.site, p = S.posts.find((x) => x.id === S.postId);
    let slugTouched = !(p.slug === R.slugify(p.title, 80) || /^new-post(-\d+)?$/.test(p.slug) || p.slug === "my-first-post");
    if (p.published) slugTouched = true;   // never change a live post's link by surprise
    $("#backPosts", body).onclick = () => go("#/edit/" + s.id);
    $("#pTitle", body).oninput = (e) => {
      p.title = e.target.value;
      if (!slugTouched) { const auto = R.slugify(p.title, 80); if (auto) { p.slug = auto; $("#pSlug", body).value = auto; } }
      S.previewView = p.slug; postChanged(p);
    };
    $("#pSlug", body).oninput = (e) => {
      slugTouched = true;
      const v = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-");
      if (v !== e.target.value) e.target.value = v;
      const clean = v.replace(/^-+|-+$/g, "");
      if (!clean) return;
      p.slug = clean; S.previewView = p.slug; postChanged(p);
    };
    $("#pCover", body).oninput = (e) => { p.cover_url = e.target.value.trim(); postChanged(p); };
    $("#pExcerpt", body).oninput = (e) => { p.excerpt = e.target.value; postChanged(p); };
    const ta = $("#pBody", body);
    ta.oninput = () => { p.body = ta.value; postChanged(p); };
    $$("[data-md]", body).forEach((b) => b.onclick = () => { mdInsert(ta, b.dataset.md); p.body = ta.value; postChanged(p); });
    $("#postPub", body).onchange = async (e) => { p.published = e.target.checked; slugTouched = true; postChanged(p); await savePost.flush(); drawPanel(); toast(p.published ? "Post published." : "Post moved back to drafts."); };
    const cp = $("#copyPost", body); if (cp) cp.onclick = () => copy(liveUrl(s.slug, p.slug));
    $("#delPost", body).onclick = async () => {
      if (!(await confirmBox("Delete this post?", `"${p.title || "Untitled"}" will be gone for good.`))) return;
      pendingPostIds.delete(p.id);
      const { error } = await sb.from("genius_posts").delete().eq("id", p.id);
      if (error) return toast(why(error));
      S.posts = S.posts.filter((x) => x.id !== p.id); toast("Post deleted."); go("#/edit/" + s.id);
    };
  }
  function mdInsert(ta, kind) {
    const a = ta.selectionStart, b = ta.selectionEnd, sel = ta.value.slice(a, b);
    const lineStart = ta.value.lastIndexOf("\n", a - 1) + 1;
    let before = ta.value.slice(0, a), after = ta.value.slice(b), ins, cursor;
    const wrap = (l, r, ph) => { ins = l + (sel || ph) + r; cursor = [a + l.length, a + l.length + (sel || ph).length]; };
    const prefix = (pre, ph) => {
      before = ta.value.slice(0, lineStart); const mid = ta.value.slice(lineStart, b) || ph;
      ins = mid.split("\n").map((l, i) => (typeof pre === "function" ? pre(i) : pre) + l).join("\n");
      cursor = [lineStart + ins.length, lineStart + ins.length];
    };
    if (kind === "b") wrap("**", "**", "bold text");
    else if (kind === "i") wrap("*", "*", "italic text");
    else if (kind === "a") wrap("[", "](https://)", "link text");
    else if (kind === "img") { ins = `![${sel || "description"}](https://)`; cursor = [a + ins.length - 9, a + ins.length - 1]; }
    else if (kind === "h") prefix("## ", "Heading");
    else if (kind === "ul") prefix("- ", "List item");
    else if (kind === "ol") prefix((i) => i + 1 + ". ", "List item");
    else if (kind === "q") prefix("> ", "Quote");
    ta.value = before + ins + after; ta.focus(); ta.setSelectionRange(cursor[0], cursor[1]);
  }

  /* ================================================================
     START
     ================================================================ */
  async function start() {
    $("#brandName").textContent = CFG.APP_NAME;
    sb.auth.onAuthStateChange((event, session) => {
      const was = S.user && S.user.id;
      S.user = session ? session.user : null;
      if (event === "PASSWORD_RECOVERY") newPasswordModal();
      if (event === "SIGNED_OUT" || (was && !S.user)) { S.site = null; S.sites = null; renderNav(); if (/^#\/(sites|edit)/.test(location.hash)) go("#/"); }
    });
    const { data } = await sb.auth.getSession();
    S.user = data.session ? data.session.user : null;
    window.addEventListener("hashchange", route);
    window.addEventListener("beforeunload", (e) => { if (S._dirtySite || pendingPostIds.size) { flushSaves(); e.preventDefault(); e.returnValue = ""; } });
    if (!location.hash && S.user) location.replace("#/sites"); else route();
  }
  start().catch((e) => { console.error(e); $("#app").innerHTML = `<div class="loading">${esc(why(e))}</div>`; });
})();
