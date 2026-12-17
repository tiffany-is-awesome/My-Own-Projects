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
  /* ---------- line icons (hand-drawn set, 24px grid, stroke = currentColor). No emojis in the app's own UI. ---------- */
  const ICONS = {
    layout: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M3.5 9h17M9.5 9v11.5"/>',
    pen: '<path d="M15.5 4.5l4 4L9 19H5v-4z"/><path d="M13.5 6.5l4 4"/>',
    list: '<path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="4.75" cy="6.5" r="1"/><circle cx="4.75" cy="12" r="1"/><circle cx="4.75" cy="17.5" r="1"/>',
    brush: '<path d="M19.5 4.5c-3 1.5-7 5.5-8.5 8l1.5 1.5c2.5-1.5 6.5-5.5 7-9.5z"/><path d="M10 14.5c-2 0-3.5 1.4-3.5 3.3 0 1-.7 1.7-2 1.7 1 1 2.5 1.5 4 1.5 2.4 0 4-1.6 4-3.6"/>',
    image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M20.5 15.5l-4.5-4.5-8.5 8.5"/>',
    play: '<circle cx="12" cy="12" r="8.5"/><path d="M10 8.8v6.4l5.2-3.2z"/>',
    volume: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>',
    files: '<path d="M8 3.5h7.5l4 4V17a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 17V5A1.5 1.5 0 0 1 8 3.5z"/><path d="M15.5 3.5v4h4M3.5 7.5V19a1.5 1.5 0 0 0 1.5 1.5h9"/>',
    pointer: '<path d="M6 4l12 6.5-5.2 1.6L10.5 17.5z"/><path d="M12.8 12.1l4.7 4.7"/>',
    check: '<circle cx="12" cy="12" r="8.5"/><path d="M8.3 12.3l2.6 2.6 5-5.4"/>',
    globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.6 3.5 5.4 3.5 8.5s-1.1 5.9-3.5 8.5c-2.4-2.6-3.5-5.4-3.5-8.5S9.6 6.1 12 3.5z"/>',
    doc: '<path d="M6.5 3.5h8l4 4v12a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z"/><path d="M14.5 3.5v4h4M9 12.5h6M9 16h6"/>',
    search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>',
    sparkle: '<path d="M12 3.5l1.8 5.2 5.2 1.8-5.2 1.8L12 17.5l-1.8-5.2L5 10.5l5.2-1.8z"/><path d="M18.5 16.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
    save: '<path d="M5 3.5h11.5l3 3V19a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V5A1.5 1.5 0 0 1 5 3.5z"/><path d="M7.5 3.5v5h8v-5M7.5 20.5v-6h9v6"/>',
    star: '<path d="M12 3.8l2.5 5.2 5.6.7-4.1 3.9 1 5.6L12 16.5l-5 2.7 1-5.6-4.1-3.9 5.6-.7z"/>',
    shuffle: '<path d="M3.5 7h3.5c4.5 0 5.5 10 10 10h3.5M3.5 17h3.5c1.6 0 2.7-1.2 3.6-2.8M13.4 9.8C14.3 8.2 15.4 7 17 7h3.5"/><path d="M18 4.5L20.5 7 18 9.5M18 14.5l2.5 2.5-2.5 2.5"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    monitor: '<rect x="3" y="4.5" width="18" height="12" rx="1.5"/><path d="M9 20h6M12 16.5V20"/>',
    tablet: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M11 18h2"/>',
    phone: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>',
    printer: '<path d="M7 8.5V3.5h10v5"/><rect x="3.5" y="8.5" width="17" height="8" rx="1.5"/><path d="M7 14h10v6.5H7z"/>',
    send: '<path d="M20.5 3.5L10 14M20.5 3.5L14 20.5l-4-6.5-6.5-4z"/>',
    scan: '<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M8 10h8M8 14h5"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    eyeoff: '<path d="M4 4l16 16M9.9 5.8A9.7 9.7 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.6 3.4M6.6 6.9C4 8.6 2.5 12 2.5 12S6 18.5 12 18.5c1.6 0 3-.4 4.3-1.1M10 10a2.8 2.8 0 0 0 4 4"/>',
    user: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c1-3.7 4-5.5 7.5-5.5s6.5 1.8 7.5 5.5"/>',
    quote: '<path d="M10 7.5H6.5A1.5 1.5 0 0 0 5 9v3h4v4.5H5M19 7.5h-3.5A1.5 1.5 0 0 0 14 9v3h4v4.5h-4"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    pause: '<circle cx="12" cy="12" r="8.5"/><path d="M10 9v6M14 9v6"/>',
    box: '<path d="M3.5 7.5L12 3.5l8.5 4v9L12 20.5l-8.5-4z"/><path d="M3.5 7.5L12 11.5l8.5-4M12 11.5v9"/>',
    pin: '<path d="M12 20.5s6.5-5.6 6.5-11a6.5 6.5 0 0 0-13 0c0 5.4 6.5 11 6.5 11z"/><circle cx="12" cy="9.5" r="2.3"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8"/>',
    blocks: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="17" height="7" rx="1.5"/>',
    bulb: '<path d="M9 17.5h6M10 20.5h4M12 3.5a6 6 0 0 0-3.5 10.9c.4.3.5.8.5 1.3v1.8h6v-1.8c0-.5.2-1 .5-1.3A6 6 0 0 0 12 3.5z"/>',
    trash: '<path d="M4.5 6.5h15M9.5 6.5V4.5h5v2M6.5 6.5l1 13a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1l1-13M10.5 10.5v6M13.5 10.5v6"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M4 7l8 6 8-6"/>',
    megaphone: '<path d="M4 10v4h3l8 4.5v-13L7 10z"/><path d="M7 14l1.5 5h2.5L10 14.8M18 9.5a3 3 0 0 1 0 5"/>',
    copy: '<rect x="8.5" y="8.5" width="12" height="12" rx="1.5"/><path d="M15.5 8.5V5A1.5 1.5 0 0 0 14 3.5H5A1.5 1.5 0 0 0 3.5 5v9A1.5 1.5 0 0 0 5 15.5h3.5"/>',
    wrench: '<path d="M14.5 4a4.5 4.5 0 0 0 5.5 5.5L10 19.5a2.1 2.1 0 0 1-3-3L17 6.5"/>',
    zap: '<path d="M13 3L5 13.5h6L10.5 21 19 10.5h-6z"/>',
    music: '<path d="M9 17.5V5.5l10-2v12"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="16.5" cy="15.5" r="2.5"/>',
    briefcase: '<rect x="3.5" y="7" width="17" height="12.5" rx="2"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3.5 12.5h17"/>',
    building: '<path d="M5 20.5v-16h9v16M14 9.5h5v11M3 20.5h18M8 8h3M8 11.5h3M8 15h3"/>',
    palette: '<path d="M12 3.5a8.5 8.5 0 0 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.3-1-1.6-1-2.8 0-1 .8-1.6 1.8-1.6h2.1a3.8 3.8 0 0 0 3.8-3.8C20.5 6.6 16.7 3.5 12 3.5z"/><circle cx="7.8" cy="11" r="1"/><circle cx="10.5" cy="7.3" r="1"/><circle cx="15" cy="7.8" r="1"/>',
    cap: '<path d="M2.5 9.5L12 5l9.5 4.5L12 14z"/><path d="M6.5 11.5v4c1.5 1.5 3.5 2 5.5 2s4-.5 5.5-2v-4M21.5 9.5v5"/>',
    laptop: '<rect x="5" y="5" width="14" height="10" rx="1.5"/><path d="M2.5 19h19l-2-4h-15z"/>',
    book: '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v15.5H5.5A1.5 1.5 0 0 0 4 21zM20 5.5A1.5 1.5 0 0 0 18.5 4H13v15.5h5.5A1.5 1.5 0 0 1 20 21z"/>',
    mic: '<rect x="9" y="3.5" width="6" height="10.5" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5v3"/>',
    news: '<path d="M4 5.5h13v13a2 2 0 0 0 2 2H6a2 2 0 0 1-2-2z"/><path d="M17 9.5h3v9a2 2 0 0 1-2 2M7.5 9h6M7.5 12.5h6M7.5 16h4"/>',
    chat: '<path d="M4 5.5h16v10.5H10l-4.5 4v-4H4z"/>',
    plane: '<path d="M10.5 13.5L3.5 11l1.5-1.5 7.5.5 4.5-4.5c1-1 2.5-1 3 0s0 2-1 3l-4.5 4.5.5 7.5-1.5 1.5-2.5-7-3 3v2.5L7 20.5l-1.5-3L2.5 16 4 14.5h2.5z"/>',
    cup: '<path d="M4.5 9h12v5.5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5z"/><path d="M16.5 10.5h1.5a2.5 2.5 0 0 1 0 5h-1.5M8.5 3.5v2.5M12.5 3.5v2.5"/>',
    game: '<path d="M7 8h10a4 4 0 0 1 4 4v1.5a3 3 0 0 1-5.2 2L14.5 14h-5l-1.3 1.5A3 3 0 0 1 3 13.5V12a4 4 0 0 1 4-4z"/><path d="M7.5 10.5v3M6 12h3M15.5 11.5h.01M17.5 12.5h.01"/>',
    smile: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14c.9 1.3 2.1 2 3.5 2s2.6-.7 3.5-2M9 9.5h.01M15 9.5h.01"/>',
    camera: '<path d="M4 7.5h3l1.5-2.5h7L17 7.5h3a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8.5a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>',
    feather: '<path d="M19.5 4.5c-6 0-11 4.5-11 11v4M8.5 15.5h6.5M19.5 4.5c0 7-4 11-11 11"/><path d="M4.5 19.5l4-4"/>',
    heart: '<path d="M12 19.5S3.5 14.6 3.5 9A4.5 4.5 0 0 1 12 6.6 4.5 4.5 0 0 1 20.5 9c0 5.6-8.5 10.5-8.5 10.5z"/>',
    leaf: '<path d="M5 19c0-8.5 5-14 15-14 0 10-5.5 15-14 15"/><path d="M5 19l7-7"/>',
    moon: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',
    home: '<path d="M4 10.5L12 4l8 6.5V20h-5.5v-5.5h-5V20H4z"/>',
    arrowr: '<path d="M4.5 12h15M14 6.5l5.5 5.5-5.5 5.5"/>',
    arrowl: '<path d="M19.5 12h-15M10 6.5L4.5 12l5.5 5.5"/>',
    arrowu: '<path d="M12 19.5v-15M6.5 10L12 4.5l5.5 5.5"/>',
    upload: '<path d="M12 15.5v-11M7.5 9L12 4.5 16.5 9M4.5 15v3.5a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V15"/>',
    download: '<path d="M12 4.5v11M7.5 11l4.5 4.5 4.5-4.5M4.5 15v3.5a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V15"/>',
    qr: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2"/>',
    help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.7M12 16.8h.01"/>',
    undo: '<path d="M9 14L4.5 9.5 9 5"/><path d="M4.5 9.5H15a4.5 4.5 0 0 1 0 9h-3"/>',
    redo: '<path d="M15 14l4.5-4.5L15 5"/><path d="M19.5 9.5H9a4.5 4.5 0 0 0 0 9h3"/>',
    front: '<rect x="8.5" y="8.5" width="11" height="11" rx="1.5"/><path d="M15.5 8.5V5A1.5 1.5 0 0 0 14 3.5H5A1.5 1.5 0 0 0 3.5 5v9A1.5 1.5 0 0 0 5 15.5h3.5"/>',
    gift: '<rect x="3.5" y="8.5" width="17" height="4.5" rx="1"/><path d="M5.5 13v7.5h13V13M12 8.5v12M12 8.5S10.5 4 8 4.6 8.4 8.5 12 8.5zm0 0s1.5-4.5 4-3.9-.4 3.9-4 3.9z"/>',
    party: '<path d="M4 20l4.5-12.5 8 8z"/><path d="M13.5 4.5c.5 1 .5 2 0 3M17 7l2.5-1M16.5 11c1-.5 2-.5 3 0"/>',
  };
  const ic = (n, cls) => ICONS[n] ? `<svg class="ic${cls ? " " + cls : ""}" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>` : "";

  /* ---------- Supabase ---------- */
  const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY, {
    auth: { storageKey: "genius.auth", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  const SITE_COLS = "id,user_id,kind,slug,title,template,data,published,created_at,updated_at";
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
  let modalHist = false, modalClose = null, backPending = false, afterBack = null;
  window.addEventListener("popstate", () => {
    if (backPending) { backPending = false; const f = afterBack; afterBack = null; f && f(); return; }
    if (modalHist) { modalHist = false; const fn = modalClose; modalClose = null; fn && fn(); }
  });
  function modal(html, { wide = false, onClose } = {}) {
    const root = $("#modalRoot");
    const tt = $("#toast"); if (tt) tt.classList.remove("on");   // a popup never hides under an old message
    root.innerHTML = `<div class="modal-bg"><div class="modal${wide ? " wide" : ""}" role="dialog" aria-modal="true">${html}</div></div>`;
    // The phone's Back button closes the popup instead of leaving the page.
    if (!modalHist) { modalHist = true; history.pushState({ gModal: 1 }, ""); }
    modalClose = () => { root.innerHTML = ""; document.removeEventListener("keydown", onKey); onClose && onClose(); };
    const close = () => { const fn = modalClose; modalClose = null; if (!fn) return; fn(); if (modalHist) { modalHist = false; backPending = true;
      // Step back over the popup's history entry, unless a link already moved the page on.
      setTimeout(() => { if (history.state && history.state.gModal) history.back(); else { backPending = false; const f = afterBack; afterBack = null; f && f(); } }, 0); } };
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
  function siteDoc(site, posts, view, forExport, edit) {
    const o = { view: view || "home", link: (t) => (t ? "#" + t : "#") };   // preview links: #post:slug, #page:slug, #blog
    if (!forExport && S.previewLang && S.site && S.site.id === site.id) o.lang = S.previewLang;
    if (edit && S.site && S.site.id === site.id && !S.replay) o.edit = true;   // tap-to-edit marks on the text
    if (site.kind === "resume" && S.site && S.site.id === site.id && site.data.blogLink && S.linkedBlog) o.blog = blogOpts();
    if (S.site && S.site.id === site.id && S.tab !== "animate" && S.tab !== "element" && !S.replay) o.animate = false;
    if (S.site && S.site.id === site.id && S.tab === "graphics" && !S.replay && !S.peek) { o.editStickers = true; o.selSticker = S.stkSel; }
    const r = site.kind === "resume" ? R.renderResume(site.data, site.template, o) : R.renderBlog(site.data, site.template, posts, o);
    return R.toDocument(r, forExport ? ogHead(r, site.published ? liveUrl(site.slug) : "", siteImage(site, posts)) : "");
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
  function go(hash) {
    if (backPending) { afterBack = () => go(hash); return; }   // a popup is still stepping back in history
    if (location.hash === hash) route(); else location.hash = hash;
  }
  const goHash = (h) => go(h);
  function needUser(fn) {
    if (S.user) return fn();
    viewLanding();
    authModal("signin", () => fn());
  }

  /* Genius's own language (menus, tour, helper). The words come from i18n.js. */
  function uiLangSelect(id) {
    const U = window.GeniusUI; if (!U) return "";
    return `<label class="ui-lang" title="Genius language">${ic("globe")}<select id="${id}" aria-label="Genius language">${U.LANGS.map(([c, n]) => `<option value="${c}"${c === U.lang ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></label>`;
  }
  function wireUiLang(root) {
    $$(".ui-lang select", root).forEach((x) => (x.onchange = async () => { await flushSaves(); window.GeniusUI.set(x.value); }));
  }
  function renderNav() {
    const nav = $("#topnav");
    if (S.user) {
      nav.innerHTML = `<span class="who" title="${esc(S.user.email)}">${esc(S.user.email)}</span>
        <a class="btn sm" href="#/sites">My projects</a><button class="btn sm ghost" id="signOut">Sign out</button>${uiLangSelect("navLang")}`;
      $("#signOut").onclick = async () => { await flushSaves(); await sb.auth.signOut(); toast("Signed out. See you soon!"); go("#/"); };
    } else {
      nav.innerHTML = `${uiLangSelect("navLang")}<button class="btn sm ghost" id="navIn">Sign in</button><button class="btn sm primary" id="navUp">Get started</button>`;
      $("#navIn").onclick = () => authModal("signin", () => go("#/sites"));
      $("#navUp").onclick = () => { if (location.hash && location.hash !== "#/") go("#/"); guidedStart(); };
    }
    wireUiLang(nav);
  }

  /* ================================================================
     LANDING
     ================================================================ */
  function viewLanding() {
    leaveEditor();
    $("#app").innerHTML = `
      <section class="hero">
        <div><span class="kicker">Resumes and blogs, almost effortless</span>
          <h1>A real website for your work. <em>Almost no effort.</em></h1>
          <p>Two clicks and your name, and your resume or blog is designed, filled in and ready to edit. It saves itself, checks itself, and goes live with one switch. A clean PDF is one more click.</p>
          <div class="cta">
            <button class="btn primary lg" data-start="resume">Make my resume</button>
            <button class="btn lg" data-start="blog">Start my blog</button>
          </div><p class="hand hero-note">No sign-up until you like what you see.</p></div>
        <div class="show" aria-hidden="true">
          <div class="sheet s1">${thumb(R.toDocument(Object.assign(R.renderResume(R.RESUME_SAMPLE, "classic", { animate: false }), {}, { css: R.renderResume(R.RESUME_SAMPLE, "classic", { animate: false }).css + "body{background:#fff!important}.page{margin:0!important;box-shadow:none!important;max-width:none!important;border-radius:0!important}" })))}</div>
          <div class="sheet s2">${thumb(R.toDocument(R.renderBlog(R.BLOG_SAMPLE, "clean", R.BLOG_SAMPLE_POSTS, { animate: false })))}</div>
          <span class="tag t1">a resume, done</span><span class="tag t2">and a blog</span>
        </div>
      </section>
      <div class="steps">
        <div class="step"><b>No blank page</b><span>Say what it's for and get a finished design with example text to swap.</span></div>
        <div class="step"><b>Saves itself</b><span>Every change is kept, with a version history to undo anything.</span></div>
        <div class="step"><b>Checks itself</b><span>Catches typos, missing details, broken links and pages that run long.</span></div>
        <div class="step"><b>Live in one switch</b><span>A link, a QR code and a PDF. Update a job or a post in seconds.</span></div>
      </div>
      <div class="gallery-wrap">
        <h2>Resume templates</h2><p>Websites that also print beautifully as a PDF.</p>
        ${galleryHtml("resume", "lr")}
        <h2 style="margin-top:46px">Blog templates</h2><p>Write in plain words. Add headings, lists, links and photos with one click.</p>
        ${galleryHtml("blog", "lb")}
      </div>
      <div class="footer">${esc(CFG.APP_NAME)} · Made with care (and a little genius)</div>`;
    $$("[data-start]").forEach((b) => b.onclick = () => startNew(b.dataset.start));
    wireGallery($("#app"), (kind, tpl) => startNew(kind, tpl));
  }
  /** A template gallery with occasion filters. */
  function galleryHtml(kind, key, selected) {
    const tpls = kind === "resume" ? R.RESUME_TEMPLATES : R.BLOG_TEMPLATES;
    const occ = ["All", ...new Set(tpls.map((t) => t.occasion))];
    return `<div class="chips-row center" data-gal="${key}">${occ.map((o, i) => `<button class="chip${i === 0 ? " on" : ""}" data-gocc="${esc(o)}">${esc(o)}</button>`).join("")}</div>
      <div class="gallery" data-galgrid="${key}">${tpls.map((t) => tplCard(kind, t, t.id === selected)).join("")}</div>`;
  }
  function wireGallery(root, pick) {
    $$("[data-gocc]", root).forEach((b) => b.onclick = () => {
      const row = b.closest("[data-gal]"), grid = $(`[data-galgrid="${row.dataset.gal}"]`, root);
      $$(".chip", row).forEach((x) => x.classList.toggle("on", x === b));
      $$(".tpl", grid).forEach((t) => { t.hidden = b.dataset.gocc !== "All" && t.dataset.occ !== b.dataset.gocc; });
    });
    $$(".gallery .tpl", root).forEach((b) => b.onclick = () => pick(b.dataset.kind, b.dataset.tpl, b));
  }
  /** A few strong picks, so nobody has to compare 20 looks to get started. */
  const RECOMMENDED = { resume: ["classic", "editorial", "swiss"], blog: ["journal", "clean", "gallery"] };
  const recBadge = (kind, id) => RECOMMENDED[kind].includes(id) ? `<span class="rec" title="A safe, polished choice">${ic("star")} Top pick</span>` : "";
  function tplCard(kind, t, on) {
    const doc = kind === "resume"
      ? R.toDocument(R.renderResume(R.RESUME_SAMPLE, t.id))
      : R.toDocument(R.renderBlog(R.BLOG_SAMPLE, t.id, R.BLOG_SAMPLE_POSTS));
    return `<button class="tpl${on ? " on" : ""}" data-kind="${kind}" data-tpl="${esc(t.id)}" data-occ="${esc(t.occasion)}" type="button">${thumb(doc)}
      <div class="cap"><b>${esc(t.name)}</b>${recBadge(kind, t.id)}<span class="occ">${esc(t.occasion)}</span><span>${esc(t.blurb)}</span></div></button>`;
  }
  function startNew(kind, tpl) {
    if (tpl && !S.user) return authModal("signup", () => newSiteModal(kind, tpl));
    tpl ? newSiteModal(kind, tpl) : guidedStart(kind);   // the guided start asks for an account only at the very end
  }

  /* ================================================================
     SIGN IN / SIGN UP
     ================================================================ */
  function authModal(mode, after, lastStep) {
    const isUp = mode === "signup";
    const m = modal(`
      <h2>${lastStep ? "Last step: save it to your account" : isUp ? "Create your free account" : "Welcome back"}</h2>
      <p class="sub">${lastStep ? "Your site is ready to build. An account keeps it safe so you can edit it any day and put it online." : isUp ? "So your resume and blog are saved and can go live." : "Sign in to edit your sites."}</p>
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
    $("#authSwitch", m.el).onclick = () => { m.close(); authModal(isUp ? "signin" : "signup", after, lastStep); };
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
        const { data, error } = isUp ? await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.href.split("#")[0] } }) : await sb.auth.signInWithPassword({ email, password });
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
    $("#app").innerHTML = `<div class="loading">Fetching your projects…</div>`;
    const { data, error } = await sb.from("genius_sites").select(SITE_COLS).eq("user_id", S.user.id).order("updated_at", { ascending: false });
    if (error) { $("#app").innerHTML = `<div class="page"><p class="err">${esc(why(error))}</p><button class="btn" onclick="location.reload()">Try again</button></div>`; return; }
    // projects other people shared with me (team editing)
    const inv = await sb.from("genius_members").select("site_id,role").eq("email", String(S.user.email || "").toLowerCase());
    if (!inv.error && inv.data && inv.data.length) {
      const sh = await sb.from("genius_sites").select(SITE_COLS).in("id", inv.data.map((x) => x.site_id));
      (sh.data || []).forEach((x) => { if (x.user_id !== S.user.id) { x._shared = (inv.data.find((y) => y.site_id === x.id) || {}).role || "editor"; data.push(x); } });
    }
    S.sites = data;
    const blogs = data.filter((s) => s.kind === "blog").map((s) => s.id);
    S.sitePosts = [];
    if (blogs.length) {
      const r = await sb.from("genius_posts").select("id,site_id,title,slug,excerpt,body,cover_url,published,published_at,created_at").in("site_id", blogs);
      S.sitePosts = r.data || [];
    }
    S.projFilter = S.projFilter || "all"; S.projSort = S.projSort || "edited"; S.projQuery = S.projQuery || "";
    $("#app").innerHTML = `<div class="page">
      <div class="page-head"><div><h1>My projects</h1><p>All your resumes and blogs, saved. Come back and edit them any day.</p></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" data-start="resume">${ic("doc")} New resume</button><button class="btn" data-start="blog">${ic("pen")} New blog</button>
          <label class="btn ghost" title="Open a .json backup you saved earlier">${ic("upload")} Open a backup<input type="file" accept=".json,application/json" hidden id="importFile"></label></div></div>
      ${data.length ? `<div class="proj-bar">
        <input class="input" id="projSearch" placeholder="Search projects" value="${esc(S.projQuery)}">
        <div class="chips-row">${[["all", "All"], ["resume", "Resumes"], ["blog", "Blogs"], ["live", "Live"], ["draft", "Drafts"]].map(([id, l]) => `<button class="chip${S.projFilter === id ? " on" : ""}" data-pf="${id}">${l}</button>`).join("")}</div>
        <select class="input" id="projSort" style="width:auto"><option value="edited">Last edited</option><option value="name" ${S.projSort === "name" ? "selected" : ""}>Name</option><option value="created" ${S.projSort === "created" ? "selected" : ""}>Newest</option></select>
      </div><div class="cards" id="projCards"></div>` : `
      <div class="empty-state"><div class="big">${ic("sparkle")}</div><h2>A blank canvas. How poetic.</h2>
        <p class="muted">Start with a resume, a blog, or both. Each one takes a few minutes, and it stays here for you.</p>
        <div class="cta"><button class="btn primary lg" data-start="resume">${ic("doc")} Make my resume</button><button class="btn lg" data-start="blog">${ic("pen")} Start my blog</button></div></div>`}
    </div>`;
    $$("[data-start]").forEach((b) => b.onclick = () => guidedStart(b.dataset.start));
    $("#importFile").onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try { const id = await importBackup(await f.text()); toast("Backup opened as a new private draft."); go("#/edit/" + id); }
      catch (err) { toast("Couldn't open that backup: " + why(err)); }
    };
    if (!data.length) return;
    $("#projSearch").oninput = (e) => { S.projQuery = e.target.value; drawProjects(); };
    $("#projSort").onchange = (e) => { S.projSort = e.target.value; drawProjects(); };
    $$("[data-pf]").forEach((b) => b.onclick = () => { S.projFilter = b.dataset.pf; $$("[data-pf]").forEach((x) => x.classList.toggle("on", x === b)); drawProjects(); });
    drawProjects();
  }
  function ago(iso) {
    const s = (Date.now() - new Date(iso)) / 1000;
    if (s < 60) return "just now";
    const steps = [[60, "minute"], [3600, "hour"], [86400, "day"], [604800, "week"], [2592000, "month"], [31536000, "year"]];
    let i = 0; while (i < steps.length - 1 && s >= steps[i + 1][0]) i++;
    const n = Math.floor(s / steps[i][0]); return `${n} ${steps[i][1]}${n === 1 ? "" : "s"} ago`;
  }
  function drawProjects() {
    const q = S.projQuery.trim().toLowerCase(), f = S.projFilter;
    let list = S.sites.filter((s) => (f === "all" || s.kind === f || (f === "live" && s.published) || (f === "draft" && !s.published))
      && (!q || (s.title || "").toLowerCase().includes(q) || s.slug.includes(q)));
    list = list.sort(S.projSort === "name" ? (a, b) => (a.title || "").localeCompare(b.title || "")
      : S.projSort === "created" ? (a, b) => new Date(b.created_at) - new Date(a.created_at) : (a, b) => new Date(b.updated_at) - new Date(a.updated_at));
    const card = (s) => {
      const doc = siteDoc(s, sortPosts(S.sitePosts.filter((p) => p.site_id === s.id)));
      const url = liveUrl(s.slug), posts = S.sitePosts.filter((p) => p.site_id === s.id).length;
      return `<div class="card"><a href="#/edit/${s.id}" class="card-thumb" aria-label="Edit">${thumb(doc)}</a><div class="body">
        <div style="display:flex;gap:6px;align-items:center"><span class="badge kind">${s.kind === "resume" ? "Resume" : "Blog"}</span>
          <span class="badge ${s.published ? "live" : "draft"}">${s.published ? "Live" : "Draft"}</span></div>
        <h3>${esc(s.title || (s.kind === "resume" ? "Untitled resume" : "Untitled blog"))}</h3>
        <div class="link">Edited ${esc(ago(s.updated_at))}${s.kind === "blog" ? ` · ${posts} post${posts === 1 ? "" : "s"}` : ""}${s.published && (Date.now() - Date.parse(s.updated_at)) / 864e5 > 90 ? ` · <a class="due" href="#/edit/${s.id}" data-checkup="${s.id}">${ic("clock")} Checkup due</a>` : ""}</div>
        <div class="link">${s.published ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(url.replace(/^https?:\/\//, ""))}</a>` : "Not live yet"}</div>
        <div class="actions"><a class="btn sm primary" href="#/edit/${s.id}">Edit</a>
          ${s.published ? `<button class="btn sm" data-copy="${esc(url)}">Copy link</button><button class="btn sm" data-qr="${s.id}" title="Show QR code">${ic("qr")} QR</button>` : ""}
          ${s._shared ? `<span class="badge shared">${ic("user")} Shared with you${s._shared === "viewer" ? " (view only)" : ""}</span>` : `<button class="btn sm" data-dup="${s.id}">Duplicate</button><button class="btn sm" data-backup="${s.id}" title="Save a backup file you can open again later">${ic("save")} Backup</button>
          <button class="btn sm danger" data-del="${s.id}">Delete</button>`}</div></div></div>`;
    };
    const el = $("#projCards");
    el.innerHTML = list.length ? list.map(card).join("") : `<p class="muted">Nothing matches. Try another search or filter.</p>`;
    $$("[data-copy]", el).forEach((b) => b.onclick = () => copy(b.dataset.copy));
    $$("[data-qr]", el).forEach((b) => b.onclick = () => {
      const s = S.sites.find((x) => x.id === b.dataset.qr), q = (s.data && s.data.qr) || {};
      const c = /^#[0-9a-f]{6}$/i.test(q.color || "") ? q.color : "#111111";
      modal(`<h2>Scan to open</h2><p class="sub">${esc(s.title || "Your site")}</p><div class="qr-wrap big">${qrSvg(liveUrl(s.slug), { color: c, style: q.style || "square", size: 300 })}</div>
        <p class="muted" style="text-align:center;font-size:13px;word-break:break-all">${esc(liveUrl(s.slug))}</p>
        <div class="foot"><a class="btn" href="#/edit/${s.id}" data-close>Style it in Go live</a><button class="btn primary" data-close>Done</button></div>`);
    });
    $$("[data-backup]", el).forEach((b) => b.onclick = () => { const x = S.sites.find((y) => y.id === b.dataset.backup); downloadBackup(x, S.sitePosts.filter((q) => q.site_id === x.id)); });
    $$("[data-dup]", el).forEach((b) => b.onclick = async () => {
      b.disabled = true; b.textContent = "Copying…";
      try { await duplicateSite(S.sites.find((x) => x.id === b.dataset.dup)); toast("Duplicated! The copy is a private draft."); viewSites(); }
      catch (e) { toast(why(e)); b.disabled = false; b.textContent = "Duplicate"; }
    });
    $$("[data-del]", el).forEach((b) => b.onclick = async () => {
      const s = S.sites.find((x) => x.id === b.dataset.del);
      if (!(await confirmBox("Delete this " + s.kind + "?", `"${s.title || "Untitled"}" and its live link will be gone for good${s.kind === "blog" ? ", along with all its posts" : ""}.`))) return;
      const { error } = await sb.from("genius_sites").delete().eq("id", s.id);
      if (error) return toast(why(error));
      toast("Deleted."); viewSites();
    });
  }
  async function duplicateSite(src) {
    const data = clone(src.data || {});
    let row, error;
    for (let i = 0; i < 4; i++) {
      ({ data: row, error } = await sb.from("genius_sites").insert({ kind: src.kind, template: src.template, data, title: ((src.title || "Untitled") + " (copy)").slice(0, 120), slug: randomSlug(src.slug.replace(/-[a-z0-9]{4}$/, "")) }).select("id").single());
      if (!error || error.code !== "23505") break;
    }
    if (error) throw error;
    if (R.privateSet(data).size) {   // the copy keeps your private details too (still owner-only)
      const pr = await sb.from("genius_private").select("data").eq("site_id", src.id).maybeSingle();
      if (pr.data && pr.data.data) await sb.from("genius_private").upsert({ site_id: row.id, data: pr.data.data }, { onConflict: "site_id" });
    }
    if (src.kind === "blog") {
      const { data: posts } = await sb.from("genius_posts").select("title,slug,excerpt,body,cover_url").eq("site_id", src.id);
      if (posts && posts.length) {
        const r = await sb.from("genius_posts").insert(posts.map((p) => Object.assign({}, p, { site_id: row.id, published: false })));
        if (r.error) console.warn("Couldn't copy posts", r.error);
      }
    }
    return row.id;
  }

  /* ---------- guided start: a few big, friendly questions instead of a wall of options ---------- */
  const OCC_EMOJI = {
    "Job hunting": "briefcase", "Senior & corporate": "building", "Creative jobs": "palette", "Students & first job": "cap", "Tech & IT": "laptop",
    "School & scholarships": "book", "Freelance & gigs": "mic", "Everyday blogging": "pen", "News & lifestyle": "news", "Personal stories": "chat",
    "Travel": "plane", "Food & recipes": "cup", "Tech & gaming": "game", "Hobbies & fun": "smile", "Portfolio & photos": "camera",
    "Journals & poetry": "feather", "Weddings & events": "heart",
  };
  /** Extra starting pieces that fit the occasion, so the site feels ready on day one. */
  const OCC_EXTRAS = {
    "Creative jobs": { pages: ["Portfolio"], buttons: [["See my work", "page:portfolio", "briefcase"]] },
    "Freelance & gigs": { pages: ["Services", "Contact"], buttons: [["Hire me", "mailto", "mail"]] },
    "Students & first job": { order: ["summary", "education", "projects", "experience", "skills", "languages"] },
    "School & scholarships": { order: ["summary", "education", "experience", "projects", "skills", "languages"], custom: ["Awards"] },
    "Tech & IT": { buttons: [["GitHub", "https://github.com/", "code"]] },
    "Portfolio & photos": { pages: ["Gallery"] },
    "Weddings & events": { pages: ["About me"] },
    "Travel": { pages: ["About me"] },
  };
  function guidedStart(kind) {
    const W = { step: kind ? 1 : 0, kind: kind || "", occ: "", kit: "", name: "", sub: "" };
    const m = modal("", { wide: true });
    m.el.classList.add("wizard");
    const tplsFor = () => (W.kind === "blog" ? R.BLOG_TEMPLATES : R.RESUME_TEMPLATES);
    const dots = () => `<div class="wz-dots">${[0, 1, 2].map((i) => `<i class="${i <= W.step ? "on" : ""}"></i>`).join("")}</div>`;
    const back = () => W.step > 0 ? `<button class="btn ghost" data-wback>← Back</button>` : `<button class="btn ghost" data-close>Cancel</button>`;
    const draw = () => {
      let h;
      if (W.step === 0) h = `<h2>What do you want to make?</h2><p class="sub">Pick one. You can always make the other later.</p>
        <div class="wz-big"><button data-wk="resume"><span>${ic("doc")}</span><b>A resume</b><small>Show who you are and what you can do</small></button>
        <button data-wk="blog"><span>${ic("pen")}</span><b>A blog</b><small>Share stories, tips, trips or recipes</small></button></div>`;
      else if (W.step === 1 && W.kind === "resume" && !W.mode) {
        const recent = (S.sites || []).find((x) => x.kind === "resume");
        h = `<h2>Let's create your resume.</h2><p class="sub">Pick how you'd like to start. Nothing is final.</p>
        ${recent ? `<button class="wz-cont" data-wcont="${esc(recent.id)}">${ic("pen")}<span><b>Continue editing</b><small>${esc(recent.title || "My resume")}</small></span>${ic("arrowr")}</button>` : ""}
        <div class="wz-big three"><button data-wm="template"><span>${ic("layout")}</span><b>Start with a template</b><small>Pick a design for your field. Example text shows the way.</small></button>
        <button data-wm="scratch"><span>${ic("pen")}</span><b>Start from scratch</b><small>A clean, professional layout with prompts. No sample text.</small></button>
        <button data-wm="import"><span>${ic("upload")}</span><b>Import my resume</b><small>PDF, Word or text. You check everything before it's used.</small></button></div>`;
      }
      else if (W.step === 1) h = `<h2>What's it for?</h2><p class="sub">We'll pick a design that fits.</p>
        <div class="wz-grid">${[...new Set(tplsFor().map((t) => t.occasion))].map((o) => `<button data-wo="${esc(o)}"><span>${ic(OCC_EMOJI[o] || "star")}</span><b>${esc(o)}</b></button>`).join("")}</div>`;
      else h = `<h2>${W.kind === "blog" ? "What's your blog called?" : "What's your name?"}</h2><p class="sub">That's all we need. We design it and fill in example text you can change.</p>
        <label class="field big"><span>${W.kind === "blog" ? "Blog name" : "Your name"}</span><input class="input" id="wzName" maxlength="80" placeholder="${W.kind === "blog" ? "Kape & Code" : "Harper Sorelia"}" value="${esc(W.name)}"></label>
        <label class="field big"><span>${W.kind === "blog" ? "Your name (optional)" : "What do you do? (optional)"}</span><input class="input" id="wzSub" maxlength="80" placeholder="${W.kind === "blog" ? "Maria Santos" : "Student, Designer, Baker…"}" value="${esc(W.sub)}"></label>
        <div class="wz-vibe"><span>Colors <small>(optional)</small></span><div class="wz-sw">
          <button type="button" data-wv="" class="${W.kit ? "" : "on"}" title="The design's own look">Simple</button>
          ${R.STYLE_KITS.map((k) => `<button type="button" data-wv="${k.id}" class="dot${W.kit === k.id ? " on" : ""}" title="${esc(k.name)}" aria-label="${esc(k.name)}" style="background:${k.bg};border-color:${k.accent}"><i style="background:${k.accent}"></i></button>`).join("")}
          <button type="button" data-wv="surprise" title="Surprise me">${ic("shuffle")}</button></div></div>
        <p class="err" id="wzErr" hidden></p>
        <div class="wz-go"><button class="btn primary lg" id="wzMake">${ic("sparkle")} Make it!</button></div>`;
      m.el.innerHTML = `${dots()}${h}<div class="foot">${back()}<button class="linkish" data-wadv>I'd rather choose everything myself</button></div>`;
      $$("[data-close]", m.el).forEach((b) => b.onclick = m.close);
      const bk = $("[data-wback]", m.el); if (bk) bk.onclick = () => {
        if (W.kind === "resume" && W.mode && (W.step === 1 || W.mode === "scratch")) { W.mode = ""; W.step = 1; } else W.step--;
        draw();
      };
      $$("[data-wm]", m.el).forEach((b) => b.onclick = () => {
        const md = b.dataset.wm;
        if (md === "import") { m.close(); return importModal(); }
        W.mode = md; if (md === "scratch") { W.occ = ""; W.step = 2; } draw();
      });
      $$("[data-wcont]", m.el).forEach((b) => b.onclick = () => { m.close(); go("#/edit/" + b.dataset.wcont); });
      $("[data-wadv]", m.el).onclick = () => { m.close(); newSiteModal(W.kind || "resume"); };
      $$("[data-wk]", m.el).forEach((b) => b.onclick = () => { W.kind = b.dataset.wk; W.step = 1; draw(); });
      $$("[data-wo]", m.el).forEach((b) => b.onclick = () => { W.occ = b.dataset.wo; W.step = 2; draw(); });
      $$("[data-wv]", m.el).forEach((b) => b.onclick = () => {
        W.kit = b.dataset.wv === "surprise" ? R.STYLE_KITS[Math.floor(Math.random() * R.STYLE_KITS.length)].id : b.dataset.wv;
        draw();
      });
      const nm = $("#wzName", m.el);
      if (nm) {
        setTimeout(() => nm.focus(), 30);
        nm.oninput = () => { W.name = nm.value; }; $("#wzSub", m.el).oninput = (e) => { W.sub = e.target.value; };
        const make = async () => {
          const btn = $("#wzMake", m.el);
          if (!W.name.trim()) { const e = $("#wzErr", m.el); e.textContent = W.kind === "blog" ? "Give your blog a name first." : "Type your name first."; e.hidden = false; nm.focus(); return; }
          if (!S.user) { m.close(); return authModal("signup", async () => {
            // a brand-new session can take a moment to settle, so try twice before giving up
            for (let i = 0; i < 3; i++) {
              try { const id = await createGuided(W); toast(phone() ? "Here it is! Tap Preview to see it, or change anything below." : "Here it is! Click anything on the left to change it."); return go("#/edit/" + id); }
              catch (ex) { console.warn("create after sign-up", ex); if (i === 2) return toast(why(ex) + " Please try once more."); await new Promise((r) => setTimeout(r, 700)); }
            }
          }, true); }
          btn.disabled = true; btn.textContent = "Making your site…";
          try { const id = await createGuided(W); m.close(); toast(phone() ? "Here it is! Tap Preview to see it, or change anything below." : "Here it is! Click anything on the left to change it."); go("#/edit/" + id); }
          catch (ex) { const e = $("#wzErr", m.el); e.textContent = why(ex); e.hidden = false; btn.disabled = false; btn.textContent = "Make it!"; }
        };
        $("#wzMake", m.el).onclick = make;
        [nm, $("#wzSub", m.el)].forEach((x) => x.onkeydown = (e) => { if (e.key === "Enter") make(); });
      }
    };
    draw();
  }
  /* ---------- import an existing resume: extract, show for review, then use ---------- */
  function importModal() {
    const I = window.GeniusImport;
    const m = modal(`<h2>Import your resume</h2><p class="sub">Upload a PDF, Word (.docx) or text file, or paste the text. We sort it into sections and show you everything first. Your file stays on your device, untouched.</p>
      <label class="im-drop" id="imDrop">${ic("upload", "lg")}<b>Choose a file</b><small>PDF, DOCX or TXT</small><input type="file" id="imFile" accept=".pdf,.docx,.txt,.md,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden></label>
      <label class="field"><span>…or paste your resume text</span><textarea class="input" id="imText" rows="6" placeholder="Paste everything here, from your name to your last line."></textarea></label>
      <p class="err" id="imErr" hidden></p>
      <div class="foot"><button class="btn" data-close>Cancel</button><button class="btn primary" id="imGo">Sort it into sections</button></div>`, { wide: true });
    const err = (t) => { const e = $("#imErr", m.el); e.textContent = t; e.hidden = !t; };
    $$("[data-close]", m.el).forEach((b) => b.onclick = m.close);
    const review = (text, fileName) => {
      const r = I.parse(text);
      if (!r.found.length) return err(r.warn[0] || "We couldn't read that. Try pasting the text instead.");
      m.el.innerHTML = `<h2>Here's what we found</h2><p class="sub">${fileName ? esc(fileName) + ". " : ""}Nothing has been added yet. Look it over, then use it. You can change anything afterwards.</p>
        <ul class="im-found">${r.found.map(([k, v]) => `<li><span>${esc(k)}</span><b>${esc(v)}</b></li>`).join("")}</ul>
        ${r.warn.length ? `<div class="im-warn"><b>Please check</b><ul>${r.warn.map((w) => `<li>${esc(w)}</li>`).join("")}</ul></div>` : ""}
        <p class="err" id="imErr" hidden></p>
        <div class="foot"><button class="btn" id="imBack">Back</button><button class="btn primary" id="imUse">Use this</button></div>`;
      $("#imBack", m.el).onclick = () => { m.close(); importModal(); };
      $("#imUse", m.el).onclick = async (e) => {
        const data = r.data; data.anim = { enter: "fade", btn: "lift" };
        const make = async () => { const id = await createSite("resume", "classic", false, data); toast("Imported. Tap any text on the preview to fix it."); go("#/edit/" + id); };
        if (!S.user) { m.close(); return authModal("signup", async () => { for (let i = 0; i < 3; i++) { try { return await make(); } catch (ex) { if (i === 2) toast(why(ex)); await new Promise((r2) => setTimeout(r2, 700)); } } }, true); }
        e.target.disabled = true; e.target.textContent = "Setting it up…";
        try { await make(); m.close(); } catch (ex) { err(why(ex)); e.target.disabled = false; e.target.textContent = "Use this"; }
      };
    };
    $("#imFile", m.el).onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return; err("");
      const drop = $("#imDrop", m.el); drop.classList.add("busy"); $("b", drop).textContent = "Reading " + f.name + "…";
      try { review(await I.extractText(f), f.name); }
      catch (ex) { console.warn(ex); err(ex.message && !/^[A-Z]\w+Error/.test(ex.message) ? ex.message : "We couldn't read that file. Try pasting the text instead."); drop.classList.remove("busy"); $("b", drop).textContent = "Choose a file"; }
    };
    $("#imGo", m.el).onclick = () => { const t = $("#imText", m.el).value; if (!t.trim()) return err("Pick a file or paste your resume text first."); review(t); };
  }

  async function createGuided(W) {
    const tpl = (W.kind === "blog" ? R.BLOG_TEMPLATES : R.RESUME_TEMPLATES).find((t) => t.occasion === W.occ) || (W.kind === "blog" ? R.BLOG_TEMPLATES : R.RESUME_TEMPLATES)[0];
    const kit = R.STYLE_KITS.find((k) => k.id === W.kit);
    if (W.mode === "scratch") {   // a clean page: real structure, no made-up content
      const d = { name: W.name.trim(), headline: W.sub.trim(), summary: "", email: "", phone: "", location: "", experience: [{}], education: [{}], projects: [], skills: "", languages: "" };
      if (kit) { d.accent = kit.accent; d.style = { bg: kit.bg, text: kit.text, headFont: kit.headFont, bodyFont: kit.bodyFont }; }
      return createSite("resume", "classic", false, d);
    }
    const d = clone(W.kind === "blog" ? R.BLOG_SAMPLE : R.RESUME_SAMPLE);
    if (W.kind === "blog") { d.blogName = W.name.trim(); if (W.sub.trim()) d.author = W.sub.trim(); }
    else { d.name = W.name.trim(); d.headline = W.sub.trim() || d.headline; d.email = "you@example.com"; d.website = ""; }
    if (kit) { d.accent = kit.accent; d.style = { bg: kit.bg, text: kit.text, headFont: kit.headFont, bodyFont: kit.bodyFont }; }
    d.anim = { enter: "fade", btn: "lift" };   // a gentle touch of motion by default
    const ex = OCC_EXTRAS[W.occ] || {};
    if (ex.pages) d.pages = ex.pages.map((t) => ({ title: t, slug: R.slugify(t), body: PAGE_STARTERS[t] || "" }));
    if (ex.buttons) d.buttons = ex.buttons.map(([label, to, icon]) => ({ label, to: to === "mailto" ? d.email || "" : to, icon }));
    if (ex.order && W.kind === "resume") d.order = ex.order;
    if (ex.custom && W.kind === "resume") d.custom = ex.custom.map((t) => ({ id: Math.random().toString(36).slice(2, 8), title: t, body: "- **Award name**, Who gave it · 2025" }));
    return createSite(W.kind, tpl.id, true, d);
  }

  /* ---------- creating a site ---------- */
  function newSiteModal(kind, tpl) {
    let k = kind === "blog" ? "blog" : "resume";
    let t = tpl;
    const draw = () => {
      const tpls = k === "resume" ? R.RESUME_TEMPLATES : R.BLOG_TEMPLATES;
      if (!tpls.some((x) => x.id === t)) t = tpls[0].id;
      return `<h2>What are we making?</h2><p class="sub">Pick a template for the occasion. You can switch any time.</p>
        <div class="kind-pick">
          <button type="button" data-k="resume" class="${k === "resume" ? "on" : ""}"><div class="e">${ic("doc")}</div><b>Resume website</b><span>Your story on one page, plus extra pages if you like. Prints as a PDF too.</span></button>
          <button type="button" data-k="blog" class="${k === "blog" ? "on" : ""}"><div class="e">${ic("pen")}</div><b>Blog</b><span>A home for your posts, with a page for each one.</span></button>
        </div>
        ${galleryHtml(k, "nm", t)}
        <label class="switch" style="font-weight:500"><input type="checkbox" id="useSample" checked> Start with example text I can replace</label>
        <p class="err" id="newErr" hidden></p>
        <div class="foot"><button class="btn" data-close>Cancel</button><button class="btn primary" id="create">Create ${k}</button></div>`;
    };
    const m = modal(draw(), { wide: true });
    const wire = () => {
      $$("[data-k]", m.el).forEach((b) => b.onclick = () => { k = b.dataset.k; m.el.innerHTML = draw(); wire(); });
      wireGallery(m.el, (kk, tt, b) => { t = tt; $$(".tpl", m.el).forEach((x) => x.classList.toggle("on", x === b)); });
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
  async function createSite(kind, template, sample, preset) {
    const data = preset || (kind === "resume"
      ? (sample ? clone(R.RESUME_SAMPLE) : { name: "", headline: "", experience: [{}], education: [{}], projects: [] })
      : (sample ? clone(R.BLOG_SAMPLE) : { blogName: "", tagline: "", author: "", about: "" }));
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
     EDITOR  (full screen: tool rail · collapsible panel · big live preview)
     ================================================================ */
  const RESUME_FIELDS = [
    { sec: "About you", open: true, fields: [
      ["name", "Full name", "text", "Harper Sorelia"], ["headline", "Job title or headline", "text", "Product Designer"],
      ["summary", "Short summary", "textarea", "Two or three sentences about what you do and what you're great at."],
      ["highlights", "10-second highlights (up to 3 lines)", "textarea", "6+ years as a product designer\nGrew sign-ups by 31%\nLed a team of 4", "What should someone remember after a 10-second look? Shown at the top, in bold."],
      ["photo", "Photo", "photo"]] },
    { sec: "Contact", fields: [
      ["email", "Email", "email", "you@example.com"], ["phone", "Phone", "tel", "+63 917 555 0123"],
      ["location", "City / Country", "text", "Makati, Philippines"], ["website", "Website (optional)", "url", "harper.dev"],
      ["linkedin", "LinkedIn (optional)", "url", "linkedin.com/in/you"], ["portfolio", "Portfolio (optional)", "url", "behance.net/you"]] },
    { sec: "Experience", list: "experience", item: "job", label: (x) => [x.role, x.company].filter(Boolean).join(" · ") || "New job", fields: [
      ["role", "Job title", "text", "Senior Designer"], ["company", "Company", "text", "Acme Inc."], ["location", "Location", "text", "Taguig"],
      ["start", "Start", "month", "2022", null, "half"], ["end", "End", "month", "Present", null, "half"], ["current", "I work here now", "current"],
      ["bullets", "What you did (one per line)", "textarea", "Led the redesign of…\nGrew sign-ups by 30%…"]] },
    { sec: "Education", list: "education", item: "school", label: (x) => x.degree || x.school || "New school", fields: [
      ["school", "School", "text", "University of the Philippines"], ["degree", "Degree or course", "text", "BS Computer Science"],
      ["start", "Start", "month", "2015", null, "half"], ["end", "End", "month", "2019", null, "half"], ["details", "Details (optional)", "text", "Cum laude, Dean's lister"]] },
    { sec: "Projects", list: "projects", item: "project", label: (x) => x.name || "New project", fields: [
      ["name", "Project name", "text", "Jeepney Route Finder"], ["link", "Link (optional)", "url", "github.com/you/project"],
      ["description", "What it is", "textarea", "One or two lines about it."]] },
    { sec: "Skills & languages", fields: [
      ["skills", "Skills (separate with commas)", "textarea", "Figma, Research, Excel"], ["languages", "Languages (separate with commas)", "text", "English, Filipino"]] },
  ];
  const BLOG_FIELDS = [
    { sec: "Blog details", open: true, fields: [
      ["blogName", "Blog name", "text", "Kape & Code"], ["tagline", "Tagline", "text", "What your blog is about, in one line"],
      ["author", "Your name", "text", "Maria Santos"], ["about", "About you (shown under posts)", "textarea", "A few friendly lines about who's writing."],
      ["photo", "Your photo (shown in the About box)", "photo"]] },
  ];
  const ACCENTS = ["#1f3a5f", "#0f766e", "#6d28d9", "#be123c", "#c2410c", "#2563eb", "#111827", "#9a3412", "#db2777", "#0891b2", "#ca8a04", "#16a34a"];
  const BGS = ["#ffffff", "#fafaf9", "#fff8f0", "#fdf2f8", "#f0fdfa", "#eff6ff", "#f5f3ff", "#fefce8", "#111827", "#0b1020"];
  const TEXTS = ["#111827", "#1f2937", "#3b2414", "#0b2a33", "#ffffff", "#e5e7eb"];
  const RAIL = {
    resume: [["templates", "layout", "Templates"], ["content", "pen", "Content"], ["sections", "list", "Sections"], ["design", "brush", "Design"], ["graphics", "sparkle", "Graphics"], ["element", "target", "Any part"], ["animate", "play", "Animate"], ["sound", "volume", "Sound"], ["pages", "files", "Pages"], ["buttons", "pointer", "Buttons"], ["check", "check", "Check"], ["publish", "globe", "Go live"]],
    blog: [["templates", "layout", "Templates"], ["posts", "doc", "Posts"], ["content", "pen", "Blog info"], ["design", "brush", "Design"], ["graphics", "sparkle", "Graphics"], ["element", "target", "Any part"], ["animate", "play", "Animate"], ["sound", "volume", "Sound"], ["pages", "files", "Pages"], ["buttons", "pointer", "Buttons"], ["check", "check", "Check"], ["publish", "globe", "Go live"]],
  };

  const saveSite = debounce(() => doSaveSite(), 700);
  const savePost = debounce(() => doSavePost(), 700);
  const refreshPreview = debounce(() => drawPreview(), 120);
  const commitHistory = debounce(() => histCommit(), 450);
  let pendingPostIds = new Set();
  const H = { past: [], future: [] };   // undo / redo for the site's design and content

  function leaveEditor() { if (window.GeniusSound) GeniusSound.stopMusic(); if (S.site) { saveVersion("", true); flushSaves(); } S.site = null; S.postId = null; S.pageIdx = null; document.body.classList.remove("editing"); }
  async function flushSaves() { if (S.site && S._dirtySite) await doSaveSite(); if (pendingPostIds.size) await doSavePost(); }

  function setSave(state) {
    S.save = state;
    const el = $("#saveState"); if (!el) return;
    el.className = "save-state" + (state.startsWith("error") ? " bad" : "");
    el.textContent = state === "saving" ? "Saving…" : state === "saved" ? "Saved ✓" : state.startsWith("error") ? "⚠ Not saved: " + state.slice(7) : "";
  }
  async function doSaveSite() {
    if (!S.site || !S._dirtySite) return;
    if (navigator.onLine === false) return setSave("error: you're offline. Your changes stay on this device until you're back");
    const s = S.site; S._dirtySite = false; setSave("saving");
    s.title = ((s.kind === "resume" ? s.data.docName || s.data.name : s.data.blogName) || "").slice(0, 120);
    if (s.data.applications && s.data.applications.length) s.data.hasApps = 1; else delete s.data.hasApps;
    const { pub, priv } = splitPrivate(s.data);
    if ((Object.keys(priv).length || s._hadPrivate) && isOwner()) {
      const r = await sb.from("genius_private").upsert({ site_id: s.id, data: priv }, { onConflict: "site_id" });
      if (r.error) { S._dirtySite = true; setSave("error: " + why(r.error)); setTimeout(() => saveSite(), 5000); return; }
      s._hadPrivate = true;
    }
    const { error } = await sb.from("genius_sites").update({ data: pub, template: s.template, title: s.title }).eq("id", s.id);
    if (error) { S._dirtySite = true; setSave("error: " + why(error)); setTimeout(() => saveSite(), 5000); return; }
    if (!S._dirtySite) dropDraft(s.id);
    if (s.data.syncGroup) pushShared(s).catch(() => {});
    setSave("saved");
  }
  async function doSavePost() {
    if (navigator.onLine === false) return setSave("error: you're offline. Your changes stay on this device until you're back");
    const ids = [...pendingPostIds]; pendingPostIds = new Set();
    for (const id of ids) {
      const p = S.posts.find((x) => x.id === id); if (!p) continue;
      setSave("saving");
      const { data, error } = await sb.from("genius_posts").update(Object.assign({ title: p.title, slug: p.slug, excerpt: p.excerpt, body: p.body, cover_url: p.cover_url, published: p.published }, p._when ? { published_at: p.published_at } : {}))
        .eq("id", id).select("published_at").single();
      if (error) {
        if (error.code === "23505") { setSave("error: another post already uses that address"); markSlugErr(true); }
        else { pendingPostIds.add(id); setSave("error: " + why(error)); setTimeout(() => savePost(), 5000); }
        return;
      }
      markSlugErr(false); if (!pendingPostIds.has(id)) dropDraft("p" + id);
      p.published_at = data.published_at; delete p._when;
    }
    setSave("saved");
  }
  function markSlugErr(on) { const e = $("#postSlugErr"); if (e) e.hidden = !on; }
  // A copy of unsaved work stays on this device until the cloud has it, so a dead battery, closed tab or lost signal loses nothing.
  const draftKey = (id) => "genius.draft." + id;
  function keepDraft() { if (!S.site) return; try { localStorage.setItem(draftKey(S.site.id), JSON.stringify({ at: Date.now(), t: S.site.template, d: S.site.data })); } catch (e) {} }
  function dropDraft(id) { try { localStorage.removeItem(draftKey(id)); } catch (e) {} }
  async function offerDraft(site) {
    const posts = [];
    for (const p of S.posts || []) { let x = null; try { x = JSON.parse(localStorage.getItem(draftKey("p" + p.id)) || "null"); } catch (e) {}
      if (x && x.at >= (S._openedAt || 0)) continue;
      if (x && x.at > Date.parse(p.updated_at || 0) && (x.body !== p.body || x.title !== p.title)) posts.push([p, x]); else if (x) dropDraft("p" + p.id); }
    if (posts.length && await confirmBox("Bring back unsaved post changes?", `${posts.length === 1 ? "A post" : posts.length + " posts"} had changes on this device that never reached the cloud: ${posts.map(([p]) => "“" + (p.title || "Untitled") + "”").join(", ")}.`, "Bring them back")) {
      posts.forEach(([p, x]) => { p.title = x.title; p.body = x.body; p.excerpt = x.excerpt; postChanged(p); }); drawEditor(); toast("Your post changes are back.");
    } else posts.forEach(([p]) => dropDraft("p" + p.id));
    let dr = null; try { dr = JSON.parse(localStorage.getItem(draftKey(site.id)) || "null"); } catch (e) {}
    if (!dr || !dr.d || dr.at >= (S._openedAt || 0)) return;   // only work left from before this visit
    if (dr.at <= Date.parse(site.updated_at || 0)) return dropDraft(site.id);
    const when = new Date(dr.at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    if (await confirmBox("Bring back your unsaved changes?", `You made changes on this device (${when}) that never reached the cloud. Want them back?`, "Bring them back")) {
      if (S.site !== site) return;
      site.template = dr.t || site.template; site.data = dr.d; siteChanged(); drawEditor(); toast("Your changes are back.");
    } else dropDraft(site.id);
  }
  window.addEventListener("offline", () => { if (S.site) setSave("error: you're offline. Your changes stay on this device until you're back"); });
  window.addEventListener("online", () => { if (S.site && (S._dirtySite || pendingPostIds.size)) { toast("Back online. Saving your changes."); flushSaves(); } else if (S.site) setSave("saved"); });
  function siteChanged(opts) {
    S._dirtySite = true; keepDraft(); setSave(navigator.onLine === false ? "error: you're offline. Your changes stay on this device until you're back" : "saving"); saveSite(); refreshPreview();
    if (opts && opts.fromHistory) return;
    if (opts === "type") commitHistory();          // typing: one undo step per pause
    else commitHistory.flush();                    // clicks: one undo step each
  }
  function postChanged(p) { try { localStorage.setItem(draftKey("p" + p.id), JSON.stringify({ at: Date.now(), title: p.title, body: p.body, excerpt: p.excerpt })); } catch (e) {} pendingPostIds.add(p.id); setSave("saving"); savePost(); refreshPreview(); }

  /* ---------- undo / redo ---------- */
  const snap = () => JSON.stringify({ t: S.site.template, d: S.site.data });
  function histReset() { H.past = [snap()]; H.future = []; histButtons(); }
  function histCommit() {
    if (!S.site) return;
    const s = snap(); if (s === H.past[H.past.length - 1]) return;
    H.past.push(s); if (H.past.length > 80) H.past.shift(); H.future = []; histButtons();
  }
  function histApply(s) {
    const o = JSON.parse(s); S.site.template = o.t; S.site.data = o.d;
    siteChanged({ fromHistory: true }); drawPanel(); histButtons();
  }
  function undo() { commitHistory.flush(); if (H.past.length < 2) return toast("Nothing to undo."); H.future.push(H.past.pop()); histApply(H.past[H.past.length - 1]); }
  function redo() { if (!H.future.length) return toast("Nothing to redo."); const s = H.future.pop(); H.past.push(s); histApply(s); }
  function histButtons() { const u = $("#undoBtn"), r = $("#redoBtn"); if (u) u.disabled = H.past.length < 2; if (r) r.disabled = !H.future.length; }

  document.addEventListener("click", (e) => { const a = e.target.closest && e.target.closest("[data-checkup]"); if (a) S.openCheck = a.dataset.checkup; }, true);
  async function viewEditor(siteId, postId) {
    if (!S.site || S.site.id !== siteId) {
      await flushSaves();
      $("#app").innerHTML = `<div class="loading">Opening your workspace…</div>`; S._openedAt = Date.now(); S._draftChecked = null;
      const { data, error } = await sb.from("genius_sites").select(SITE_COLS).eq("id", siteId).maybeSingle();
      if (error || !data) { $("#app").innerHTML = `<div class="page"><div class="empty-state"><div class="big">${ic("search")}</div><h2>We couldn't find that one</h2><p class="muted">${esc(error ? why(error) : "It may have been deleted.")}</p><div class="cta"><a class="btn primary" href="#/sites">Back to my projects</a></div></div></div>`; return; }
      S.site = data; S.site.data = S.site.data || {}; S._dirtySite = false; S.posts = []; S.pageIdx = null;
      S.members = undefined; S.subs = undefined; S.subsFor = null; S.elSel = null;
      if ((R.privateSet(data.data).size || data.data.hasApps) && (!data.user_id || data.user_id === S.user.id)) {
        const pr = await sb.from("genius_private").select("data").eq("site_id", siteId).maybeSingle();
        if (pr.data && pr.data.data) { Object.assign(S.site.data, pr.data.data); S.site._hadPrivate = true; }
      }
      if (data.kind === "blog") {
        const r = await sb.from("genius_posts").select(POST_COLS).eq("site_id", siteId);
        S.posts = r.data || [];
      }
      S.site._syncSnap = sharedOf(S.site); S.site._syncReady = true;
      S.tab = S.openCheck === siteId ? "check" : data.kind === "blog" ? "posts" : "content"; S.openCheck = null; S.previewView = "home"; S.panelOpen = S.tab !== "content";   // resumes open on the page itself: edit right there
      await loadLinkedBlog();
      histReset();
      S.peek = null; S.comments = undefined; startVersions();
    }
    S.postId = postId && S.posts.some((p) => p.id === postId) ? postId : null;
    if (S.postId) { S.tab = "posts"; S.previewView = "post:" + S.posts.find((p) => p.id === S.postId).slug; }
    else if (S.site.kind === "blog" && S.tab === "posts") S.previewView = "home";
    document.body.classList.add("editing");
    drawEditor();
    if (!S._draftChecked || S._draftChecked !== S.site.id) { S._draftChecked = S.site.id; offerDraft(S.site); }
  }

  function drawEditor() {
    const s = S.site;
    S.allTools = localStorage.getItem("genius.allTools") === "1";
    const SIMPLE = ["templates", "content", "posts", "design", "graphics", "element", "check", "publish", "history"];
    if (!S.allTools && !SIMPLE.includes(S.tab)) S.allTools = true;   // never hide the tool you're using
    const rail = RAIL[s.kind].filter(([id]) => S.allTools || SIMPLE.includes(id));
    $("#app").innerHTML = `<div class="studio${S.panelOpen ? "" : " closed"}" id="editor">
      <div class="st-top">
        <a class="btn sm ghost" href="#/sites" title="Back to my projects">← Projects</a>
        <div class="st-title"><b id="stTitle">${esc(s.title || (s.kind === "resume" ? "Untitled resume" : "Untitled blog"))}</b>
          <span class="badge ${s.published ? "live" : "draft"}" id="liveBadge">${s.published ? "Live" : "Draft"}</span>
          <span class="save-state" id="saveState"></span></div>
        <div class="st-tools">
          <button class="icon-btn" id="undoBtn" title="Undo (Ctrl+Z)">${ic("undo")}</button><button class="icon-btn" id="redoBtn" title="Redo (Ctrl+Y)">${ic("redo")}</button><button class="btn sm" id="tourBtn" title="Helper: what to do next, tips and answers">${ic("help")}<span> Help</span></button><button class="icon-btn" id="findBtn" title="Find and replace (Ctrl+F)">${ic("search")}</button><button class="btn sm${S.tab === "history" && S.panelOpen ? " on" : ""}" id="histBtn" title="Version history: see and restore earlier versions">${ic("clock")}<span> History</span></button>
          <div class="seg device">${[["desktop", "monitor", "Desktop"], ["tablet", "tablet", "Tablet"], ["phone", "phone", "Phone"]].map(([id, i, l]) => `<button data-dev="${id}" class="${S.device === id ? "on" : ""}" title="${l}">${ic(i)}<span> ${l}</span></button>`).join("")}</div>
          ${s.kind === "resume" ? `<button class="btn sm" id="printBtn" title="Save as PDF from the print window">${ic("printer")} PDF</button>` : ""}
          <button class="btn sm" id="dlBtn" title="Download this page as an HTML file">${ic("download")} HTML</button>
          ${s.published ? `<a class="btn sm" href="${esc(liveUrl(s.slug))}" target="_blank" rel="noopener" title="Open your live site">↗ View live</a>` : ""}
          <button class="btn sm primary" id="goLive">${ic("send")} ${s.published ? "Share" : "Go live"}</button>
        </div>
      </div>
      <div class="st-body">
        <nav class="st-rail" aria-label="Tools">${rail.map(([id, ico, label]) => `<button data-tab="${id}" class="${S.tab === id && S.panelOpen ? "on" : ""}"><span class="ri">${ic(ico)}</span><span class="rl">${label}</span></button>`).join("")}
          <button id="moreTools" class="rail-more" title="${S.allTools ? "Show fewer tools" : "Show all tools: sections, animations, pages, buttons"}"><span class="ri">${S.allTools ? "−" : "＋"}</span><span class="rl">${S.allTools ? "Fewer" : "More tools"}</span></button>
          <button id="togglePanel" class="rail-toggle" title="${S.panelOpen ? "Hide panel for a bigger preview" : "Show panel"}"><span class="ri">${S.panelOpen ? "⟨" : "⟩"}</span><span class="rl">${S.panelOpen ? "Hide" : "Show"}</span></button></nav>
        <div class="st-panel"><div class="panel-body" id="panelBody"></div></div>
        <div class="st-stage ${S.device}" id="stage">${museHtml()}${s.kind === "resume" && !S.atsView && !S.peek && !S.panelOpen ? `<div class="ed-hint"><span>${ic("pointer")} Click any words to change them. Hover between sections for <b>+ Add text</b>.</span><button class="btn sm ghost" id="edForm">Use the form instead</button></div>` : ""}${S.atsView && !S.peek ? `<div class="peek-bar"><span>${ic("scan")} This is your ATS version: plain on purpose, so hiring robots can read every word.</span><button class="btn sm" id="atsExit">Back to my design</button></div>` : ""}${S.peek ? `<div class="peek-bar"><span>${ic("eye")} Looking at <b>${esc(verName(S.peek))}</b> from ${esc(ago(S.peek.created_at))}. Nothing has changed yet.</span><button class="btn sm primary" id="peekRestore">↩ Restore this</button><button class="btn sm" id="peekExit">Back to now</button></div>` : ""}<div class="frame-wrap"><iframe id="pv" title="Live preview" sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-modals"></iframe></div></div>
      </div>
      <div class="mobile-switch"><button class="btn primary" id="showPrev">${ic("eye")} Preview</button></div>
    </div>`;
    setSave(S.save === "saving" ? "saving" : S.save); histButtons();
    $$("[data-tab]").forEach((b) => b.onclick = () => {
      if (S.tab === b.dataset.tab && S.panelOpen && !S.postId && S.pageIdx == null) { S.panelOpen = false; return drawEditor(); }
      S.tab = b.dataset.tab; S.panelOpen = true; S.pageIdx = null; S.peek = null; S.atsView = false;
      if (S.tab !== "sound" && window.GeniusSound) GeniusSound.stopMusic();
      if (S.postId && S.tab !== "posts") { S.postId = null; history.replaceState(null, "", "#/edit/" + s.id); }
      if (S.tab !== "posts" && S.tab !== "pages") S.previewView = "home";
      if (S.tab === "posts" && !S.postId) S.previewView = "home";
      drawEditor();
    });
    $("#togglePanel").onclick = () => { S.panelOpen = !S.panelOpen; drawEditor(); };
    const edf = $("#edForm"); if (edf) edf.onclick = () => { S.tab = "content"; S.panelOpen = true; drawEditor(); };
    $("#moreTools").onclick = () => {
      const all = !S.allTools; localStorage.setItem("genius.allTools", all ? "1" : "0");
      if (!all && !["templates", "content", "posts", "design", "graphics", "element", "check", "publish", "history"].includes(S.tab)) { S.tab = s.kind === "blog" ? "posts" : "content"; S.pageIdx = null; }
      drawEditor(); if (all) toast("More tools: Sections, Animate, Pages and Buttons.");
    };
    $("#undoBtn").onclick = undo; $("#redoBtn").onclick = redo;
    const tt = $("#stTitle");
    if (tt && s.kind === "resume") {   // click the name in the toolbar to rename this resume (saves by itself)
      tt.title = "Click to rename"; tt.classList.add("renamable");
      tt.onclick = () => {
        if (tt.isContentEditable) return;
        tt.contentEditable = "plaintext-only"; if (tt.contentEditable !== "plaintext-only") tt.contentEditable = "true";
        tt.focus(); const r = document.createRange(); r.selectNodeContents(tt); const sl = getSelection(); sl.removeAllRanges(); sl.addRange(r);
        const done = () => { tt.removeAttribute("contenteditable"); const v = tt.textContent.replace(/\s+/g, " ").trim().slice(0, 120);
          if (!v || v === s.data.name) delete s.data.docName; else s.data.docName = v;
          tt.textContent = s.data.docName || s.data.name || "My Resume"; siteChanged(); };
        tt.onblur = done; tt.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); tt.blur(); } if (e.key === "Escape") { tt.textContent = s.data.docName || s.data.name || "My Resume"; tt.blur(); } };
      };
    }
    $("#findBtn").onclick = () => findReplace();
    $("#tourBtn").onclick = () => helper();
    if (!localStorage.getItem("genius.tour") && !S.tourShown) { S.tourShown = true; setTimeout(() => { if ($("#editor") && !$(".modal")) startTour(); }, 900); }
    $("#histBtn").onclick = () => { S.tab = "history"; S.panelOpen = true; S.pageIdx = null; if (S.postId) { S.postId = null; history.replaceState(null, "", "#/edit/" + s.id); } S.previewView = "home"; drawEditor(); };
    wireMuse();
    if (S.atsView && $("#atsExit")) $("#atsExit").onclick = () => { S.atsView = false; drawEditor(); };
    if (S.peek) { $("#peekExit").onclick = () => { S.peek = null; drawEditor(); }; $("#peekRestore").onclick = () => restoreVersion(S.peek); }
    $("#goLive").onclick = () => { S.tab = "publish"; S.panelOpen = true; S.postId = null; S.pageIdx = null; drawEditor(); };
    $$("[data-dev]").forEach((b) => b.onclick = () => { S.device = b.dataset.dev; $("#stage").className = "st-stage " + S.device; $$("[data-dev]").forEach((x) => x.classList.toggle("on", x === b)); });
    const ed = $("#editor");
    $("#showPrev").onclick = () => { const on = ed.classList.toggle("show-preview"); $("#showPrev").innerHTML = on ? "Back to editing" : ic("eye") + " Preview"; };
    $("#dlBtn").onclick = () => {
      S.replay = true; const html = siteDoc(s, sortPosts(S.posts), S.previewView, true); S.replay = false;   // downloads keep their animations and get link-preview tags
      const blob = new Blob([html], { type: "text/html" });
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
      a.download = (R.slugify(s.title) || s.kind) + ".html"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
    const pb = $("#printBtn"); if (pb) pb.onclick = () => { const w = $("#pv").contentWindow; const t = R.RESUME_TEMPLATES.find((x) => x.id === s.template) || {}; if (["modern", "rail", "split", "columns", "cards"].includes(t.layout)) toast("Tip: two-column designs look great to people, but job-site robots read one column best. Applying online? Send your ATS version too (Check tab)."); const d = w.document, t0 = d.title; d.title = fileBase(); w.focus(); w.print(); setTimeout(() => { d.title = t0; }, 1000); };
    drawPanel();
    drawPreview();
  }

  /* ---------- preview ---------- */
  function drawPreview() {
    const f = $("#pv"); if (!f || !S.site) return;
    if (S.inlineEdit) { S.previewStale = true; return; }      // never rebuild under someone's caret
    const pk = S.peek, ats = S.atsView && S.site.kind === "resume" && !pk;
    const html = ats ? R.toDocument(R.renderAts(S.site.data))
      : pk ? siteDoc({ ...S.site, template: pk.template, data: pk.data }, sortPosts(S.site.kind === "blog" ? (pk.posts || []) : S.posts), S.previewView)
      : siteDoc(S.site, sortPosts(S.posts), S.previewView, false, true);
    const key = [pk ? pk.id || 1 : 0, ats, S.previewView].join("|");
    // Same page as before: swap the styles and the body in place. No reload, no white flash, scroll stays put.
    let doc = null; try { doc = f.contentDocument; } catch (e) {}
    if (f._key === key && doc && doc.body && S.tab !== "animate" && !S.replay) {
      const nd = new DOMParser().parseFromString(html, "text/html");
      const fl = (x) => { const l = x.querySelector('link[rel="stylesheet"]'); return l ? l.getAttribute("href") : ""; };
      if (fl(nd) === fl(doc)) {
        const st = doc.head.querySelector("style:not(#g-ed)"), ns = nd.head.querySelector("style");
        if (st && ns && st.textContent !== ns.textContent) st.textContent = ns.textContent;
        doc.title = nd.title; doc.body.innerHTML = nd.body.innerHTML;
        previewReady(f);
        return;
      }
    }
    let y = 0; try { y = f.contentWindow.scrollY; } catch (e) {}
    if (f._key !== key) y = 0;
    f._key = key;
    f.onload = () => { try { f.contentWindow.scrollTo(0, y); } catch (e) {} previewReady(f); };
    f.srcdoc = html;
  }
  /** Wires the preview after it loads or after an in-place swap. */
  function previewReady(f) {
    let doc; try { doc = f.contentDocument; } catch (e) { return; }
    if (!doc || !doc.body) return;
    if (!doc._gLinks) {
      doc._gLinks = true;
      // Links inside the preview switch the preview's page instead of navigating away.
      doc.addEventListener("click", (e) => {
        const a = e.target.closest("a"); if (!a || e.defaultPrevented) return;
        const href = a.getAttribute("href") || "";
        const follow = () => { if (href.startsWith("#lang:")) { const c = href.slice(6); S.previewLang = c === R.siteLangs(S.site.data).base ? "" : c; drawPreview(); if (S.tab === "publish") drawPanel(); } else if (href.startsWith("#")) { S.previewView = href.slice(1) || "home"; drawPreview(); } else window.open(a.href, "_blank", "noopener"); };
        if (!href.startsWith("#") && a.target) { if (!a.closest(".g-btn,.g-stk")) return; }
        e.preventDefault();
        // Buttons and stickers wait a moment, so a double-click can open their editor instead of following the link.
        if (a.closest(".g-btn,.g-stk,.g-nav")) { clearTimeout(doc._gTap); doc._gTap = setTimeout(follow, 280); } else follow();
      });
      doc.addEventListener("dblclick", (e) => {
        const el = e.target.closest(".g-btn[data-btn],[data-stk],.g-nav a"); if (!el || S.tab === "element") return;
        e.preventDefault(); clearTimeout(doc._gTap); openEditorFor(el);
      });
    }
    wirePicker(f);
    if (S.tab === "element") return;
    if (S.tab === "graphics") wireStickerDrag(f);
    else if (!S.peek && !(S.atsView && S.site.kind === "resume")) wireInlineEdit(f);
  }

  /* ---------- the panel ---------- */
  function drawPanel() {
    const body = $("#panelBody"); if (!body) return;
    const s = S.site, T = S.tab;
    const head = (title, sub) => `<div class="pn-head"><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ""}</div>`;
    let html;
    if (T === "templates") html = head("Templates", "Pick a look for the occasion. Your words stay the same.") + templatesPanel();
    else if (T === "design") html = head("Design", "Tap a style kit for an instant makeover. Open the boxes below for more.") + designPanel();
    else if (T === "graphics") html = head("Graphics", "Backgrounds, stickers and your own pictures. Drag stickers right on the preview.") + graphicsPanel();
    else if (T === "sound") html = head("Sound", s.kind === "blog" ? "Click sounds for your buttons and background music for readers. Nothing plays until a visitor taps." : "Little click sounds for your buttons. Nothing plays until a visitor taps.") + soundPanel();
    else if (T === "element") html = head("Any part", "Tap anything on the preview, then change its look and give it its own animation.") + elementPanel();
    else if (T === "animate") html = head("Animate", "Pick a ready-made combo, or mix your own.") + animatePanel();
    else if (T === "sections") html = head("Sections", "Drag order with the arrows, hide what you don't need, add your own.") + sectionsPanel();
    else if (T === "pages") html = S.pageIdx != null ? pagePanel() : head("Pages", "Add more pages to your site, like a portfolio or an About me. They appear in a menu.") + pagesPanel();
    else if (T === "buttons") html = head("Buttons", "Make buttons with icons, pick their look, and drag them where you want.") + buttonsPanel();
    else if (T === "history") html = head("Version history", `Every saved version of this ${s.kind}. Peek at any of them and bring one back with one click.`) + historyPanel();
    else if (T === "check") html = head("Check", "A friendly second pair of eyes. It looks for mistakes and tells you what already works.") + checkPanel();
    else if (T === "publish") html = head(s.published ? "You're live" : "Go live", "Your site gets its own link that anyone can open.") + publishPanel();
    else if (T === "posts") html = S.postId ? postPanel() : head("Posts", "Write, edit and publish your blog posts.") + postsPanel();
    else html = head(s.kind === "resume" ? "Content" : "Blog info", "Type here, or tap any words on the preview to edit them right there. Drag the dots beside a section to move it.") + guideCard() + syncBox() + formSections(s.kind === "resume" ? RESUME_FIELDS : BLOG_FIELDS, s.data) + (s.kind === "resume" ? proofHtml() : "");
    body.innerHTML = html;
    wirePanel();
  }

  const MONTHS = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function fieldHtml(path, [key, label, type, ph, help], value) {
    const id = "f_" + path.replace(/\W/g, "_");
    const v = esc(value == null ? "" : value);
    if (type === "photo") {
      const img = R.safeImg(value);
      return `<div class="field"><span class="flabel">${esc(label)}</span><div class="photo-field">
        <div class="ph-prev">${img ? `<img src="${esc(img)}" alt="" style="object-position:${phFocus(S.site && S.site.data)}">` : ic("user", "lg")}</div>
        <div class="ph-act"><label class="btn sm">${ic("upload")} Upload photo<input type="file" accept="image/*" data-photo="${esc(path)}" hidden></label>
          ${img ? `<button class="btn sm" data-photo-frame="${esc(path)}">${ic("target")} Center my face</button><button class="btn sm ghost" data-photo-clear="${esc(path)}">Remove</button>` : ""}
          <input class="input sm" data-path="${esc(path)}" placeholder="…or paste a photo link" value="${/^data:/.test(String(value || "")) ? "" : v}"></div></div>
        <small class="muted">Shape and frame are in Design.</small></div>`;
    }
    if (type === "current") {     // "I work here now": the end date becomes Present
      const on = /^(present|now|current|ongoing)$/i.test(String(value || "").trim());
      return `<label class="switch cur-sw"><input type="checkbox" data-cur="${esc(path.replace(/current$/, "end"))}" ${on ? "checked" : ""}> ${esc(label)}</label>`;
    }
    if (type === "month") {       // month (optional) + year pickers; odd values like "Summer 2020" keep a text box
      const raw = String(value || "").trim(), present = /^(present|now|current|ongoing)$/i.test(raw);
      const m = raw.match(/^(?:([A-Za-z]{3,9})\.?\s+)?(\d{4})$/);
      if (!raw || m || present) {
        const mi = m && m[1] ? MONTHS.findIndex((x) => x && x.toLowerCase() === m[1].slice(0, 3).toLowerCase()) : 0;
        const now = new Date().getFullYear(), years = []; for (let y = now + 4; y >= 1960; y--) years.push(y);
        return `<div class="field"><span class="flabel">${esc(label)}</span><div class="mo-yr${present ? " is-now" : ""}">
          <select class="input" data-mo="${esc(path)}" aria-label="${esc(label)} month" ${present ? "disabled" : ""}>${MONTHS.map((x, i) => `<option value="${x}" ${i === Math.max(0, mi) ? "selected" : ""}>${x || "Month"}</option>`).join("")}</select>
          <select class="input" data-yr="${esc(path)}" aria-label="${esc(label)} year" ${present ? "disabled" : ""}>${present ? `<option selected>Present</option>` : `<option value="">Year</option>`}${years.map((y) => `<option ${m && +m[2] === y ? "selected" : ""}>${y}</option>`).join("")}</select></div></div>`;
      }
    }
    const input = type === "textarea"
      ? `<textarea class="input" id="${id}" data-path="${esc(path)}" placeholder="${esc(ph || "")}" rows="3">${v}</textarea>`
      : `<input class="input" id="${id}" data-path="${esc(path)}" type="${type === "url" || type === "month" ? "text" : type}" ${type === "url" ? 'inputmode="url"' : ""} placeholder="${esc(ph || "")}" value="${v}">`;
    const extra = key === "highlights" ? `<button type="button" class="btn sm hl-suggest" id="hlSuggest">${ic("sparkle")} Suggest from my resume</button>` : "";
    return `<label class="field" for="${id}"><span>${esc(label)}</span>${input}${help ? `<small>${esc(help)}</small>` : ""}</label>${extra}`;
  }
  function fieldsHtml(prefix, fields, obj) {
    let out = "", halves = [];
    const flush = () => { if (halves.length) { out += `<div class="row">${halves.join("")}</div>`; halves = []; } };
    for (const f of fields) {
      const h = fieldHtml(prefix + f[0], f, obj ? obj[f[2] === "current" ? "end" : f[0]] : "");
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
            <button class="icon-btn" data-dupe="${sec.list}:${n}" title="Duplicate">${ic("copy")}</button>
            <button class="icon-btn" data-remove="${sec.list}:${n}" title="Remove">✕</button></div></div>
            ${fieldsHtml(`${sec.list}.${n}.`, sec.fields, it || {})}</div>`).join("")
          + `<button class="btn sm" data-add="${sec.list}">+ Add ${sec.item}</button>`;
      } else inner = fieldsHtml("", sec.fields, data) + (sec.sec === "Contact" && S.site && S.site.kind === "resume" ? privacyBox(data) : "");
      return `<details class="sec" ${sec.open || i === 0 ? "open" : ""}><summary>${esc(sec.sec)}</summary><div class="sec-body">${inner}</div></details>`;
    }).join("");
  }
  const PRIV_NAMES = { email: "Email", phone: "Phone", location: "City", website: "Website", linkedin: "LinkedIn", portfolio: "Portfolio", photo: "Photo" };
  function privacyBox(d) {
    const on = R.privateSet(d);
    return `<div class="priv-box"><div class="flabel">${ic("lock")} Keep private</div>
      <p class="muted">Private details stay off your live website and out of its public data. They still print on your PDF, so employers get them.</p>
      <div class="chips-row">${R.PRIVATE_KEYS.map((k) => `<button class="chip priv-chip${on.has(k) ? " on" : ""}" data-priv="${k}" aria-pressed="${on.has(k)}">${on.has(k) ? ic("lock") : ""}${PRIV_NAMES[k]}</button>`).join("")}</div></div>`;
  }
  const phone = () => window.matchMedia("(max-width: 860px)").matches;
  const isOwner = () => !!(S.site && S.user && (!S.site.user_id || S.site.user_id === S.user.id));
  /* ---------- team editing: invite helpers by email ---------- */
  function teamCard() {
    if (!isOwner()) return `<div class="lives"><b>${ic("user")} You're a helper here</b><p>You can edit the words, design and posts. Only the owner can put it live, change its link or delete it.</p></div>`;
    const ms = S.members || [];
    return `<div class="lives team"><b>${ic("user")} Team</b><p>Invite someone to help. They sign in with that email and see this project in My projects. Private details stay hidden from them.</p>
      ${S.members === undefined ? `<p class="muted">Loading…</p>` : ms.map((m) => `<div class="tm-row"><span>${esc(m.email)}</span><select class="input sm" data-tmrole="${esc(m.email)}">${[["editor", "Can edit"], ["viewer", "Can view"]].map(([v, l]) => `<option value="${v}" ${m.role === v ? "selected" : ""}>${l}</option>`).join("")}</select><button class="icon-btn" data-tmdel="${esc(m.email)}" title="Remove">${ic("trash")}</button></div>`).join("")}
      <div class="tm-add"><input class="input sm" id="tmEmail" type="email" placeholder="helper@email.com"><select class="input sm" id="tmRole"><option value="editor">Can edit</option><option value="viewer">Can view</option></select><button class="btn sm" id="tmAdd">${ic("plus")} Invite</button></div>
      <p class="muted" style="font-size:12px;margin:6px 0 0">Every save is in Version history, with who made it, so nothing is lost.</p></div>`;
  }
  async function loadMembers() {
    const r = await sb.from("genius_members").select("email,role,created_at").eq("site_id", S.site.id).order("created_at");
    S.members = r.error ? [] : r.data || []; if (S.tab === "publish") drawPanel();
  }
  function wireTeam(body) {
    if (S.members === undefined && isOwner()) loadMembers();
    const add = $("#tmAdd", body); if (add) add.onclick = async () => {
      const email = $("#tmEmail", body).value.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) return toast("That doesn't look like an email.");
      if (email === String(S.user.email || "").toLowerCase()) return toast("That's you! You already own this one.");
      const { error } = await sb.from("genius_members").upsert({ site_id: S.site.id, email, role: $("#tmRole", body).value }, { onConflict: "site_id,email" });
      if (error) return toast(why(error));
      toast(`Invited ${email}. Tell them to sign in to Genius with that email.`); loadMembers();
    };
    $$("[data-tmrole]", body).forEach((x) => x.onchange = async () => { await sb.from("genius_members").update({ role: x.value }).eq("site_id", S.site.id).eq("email", x.dataset.tmrole); loadMembers(); });
    $$("[data-tmdel]", body).forEach((b) => b.onclick = async () => { await sb.from("genius_members").delete().eq("site_id", S.site.id).eq("email", b.dataset.tmdel); toast("Removed. They can't open it anymore."); loadMembers(); });
  }
  /* ---------- one source of truth: shared details across projects ---------- */
  const SHARED = { name: ["name", "author"], headline: ["headline", null], summary: ["summary", "about"], photo: ["photo", "photo"],
    email: ["email", null], location: ["location", null], website: ["website", null], linkedin: ["linkedin", null] };
  const sharedKey = (kind, k) => SHARED[k][kind === "blog" ? 1 : 0];
  function sharedOf(site) {
    const out = {}, priv = R.privateSet(site.data);
    Object.keys(SHARED).forEach((k) => { const f = sharedKey(site.kind, k); if (f && !priv.has(f)) out[k] = site.data[f] == null ? "" : site.data[f]; });
    return out;
  }
  /** After a save: copy changed shared details into every project in the same sync group. */
  async function pushShared(s) {
    if (!s.data.syncGroup) return;
    const now = sharedOf(s), before = s._syncSnap || {};
    const changed = Object.keys(now).filter((k) => now[k] !== before[k]);
    s._syncSnap = now;
    if (!changed.length || !s._syncReady) { s._syncReady = true; return; }
    const { data: others } = await sb.from("genius_sites").select("id,kind,data").neq("id", s.id);
    let n = 0;
    for (const o of (others || []).filter((x) => x.data && x.data.syncGroup === s.data.syncGroup)) {
      const od = o.data, priv = R.privateSet(od); let touched = false;
      changed.forEach((k) => { const f = sharedKey(o.kind, k); if (f && !priv.has(f) && od[f] !== now[k]) { od[f] = now[k]; touched = true; } });
      if (touched) { const r = await sb.from("genius_sites").update({ data: od }).eq("id", o.id); if (!r.error) n++; }
    }
    if (n) toast(`Also updated in ${n} other project${n > 1 ? "s" : ""}.`);
  }
  /* ---------- step-by-step guides for first-timers ---------- */
  function guideProgress() { const G = window.GeniusGuides; return G ? G.progress(S.site.kind, S.site.data, S.posts || [], S.site) : null; }
  function guideCard() {
    const g = guideProgress(); if (!g) return "";
    if (g.count === g.total && !S.site.data.guideOpen) return `<button class="linkish gd-mini" id="gdOpen">${ic("book")} Guide and thinking questions</button>`;
    const nx = g.guide.steps[g.next];
    return `<div class="gd-card"><div class="gd-top"><b>${ic("book")} ${esc(g.guide.title)}</b><span>${g.count} of ${g.total}</span></div>
      <div class="gd-bar"><i style="width:${Math.round((g.count / g.total) * 100)}%"></i></div>
      ${nx ? `<p>Next: <b>${esc(nx.title)}</b></p>` : ""}<div class="gd-btns"><button class="btn sm primary" id="gdOpen">${g.count ? "Continue" : "Start the guide"}</button><button class="btn sm ghost" id="gdThink">Help me think</button></div></div>`;
  }
  function guideModal(startThink) {
    const G = window.GeniusGuides; if (!G) return;
    let think = !!startThink, open = null;
    const m = modal("", { wide: true });
    const draw = () => {
      const g = guideProgress(), T = G.THINK[S.site.kind] || [];
      if (open == null) open = g.next >= 0 ? g.next : 0;
      m.el.innerHTML = `<div class="seg gd-seg"><button data-gt="0" class="${think ? "" : "on"}">Step by step</button><button data-gt="1" class="${think ? "on" : ""}">Help me think</button></div>
        ${think ? `<h2>Questions that dig up your own material</h2><p class="sub">Not topics to copy. Pick one, answer it out loud or on paper, and you'll find something only you can write.</p>
          <div class="gd-think">${T.map(([k, qs]) => `<div><b>${esc(k)}</b><ul>${qs.map((q) => `<li>${esc(q)}</li>`).join("")}</ul></div>`).join("")}</div>`
        : `<h2>${esc(g.guide.title)}</h2><p class="sub">${esc(g.guide.intro)}</p>
          <ol class="gd-steps">${g.guide.steps.map((st, i) => `<li class="${g.done[i] ? "done" : ""}${open === i ? " open" : ""}"><button class="gd-h" data-gs="${i}"><span class="gd-dot">${g.done[i] ? ic("check") : i + 1}</span>${esc(st.title)}</button>
            ${open === i ? `<div class="gd-b">${String(st.body || "").split("\n\n").map((x) => `<p>${esc(x)}</p>`).join("")}
              ${st.example ? `<div class="gd-ex"><small>Example</small>${esc(st.example)}</div>` : ""}
              ${st.think && st.think.length ? `<div class="gd-q"><small>Think about it</small><ul>${st.think.map((q) => `<li>${esc(q)}</li>`).join("")}</ul></div>` : ""}
              ${st.go ? `<button class="btn sm primary" data-gg="${i}">Take me there</button>` : ""}</div>` : ""}</li>`).join("")}</ol>`}
        <div class="foot"><button class="btn" data-close>Close</button></div>`;
      $$("[data-close]", m.el).forEach((b) => b.onclick = () => m.close());
      $$("[data-gt]", m.el).forEach((b) => b.onclick = () => { think = b.dataset.gt === "1"; draw(); });
      $$("[data-gs]", m.el).forEach((b) => b.onclick = () => { open = open === +b.dataset.gs ? -1 : +b.dataset.gs; draw(); });
      $$("[data-gg]", m.el).forEach((b) => b.onclick = () => { const st = guideProgress().guide.steps[+b.dataset.gg]; m.close(); checkGo(st.go); });
    };
    draw();
  }
  function syncBox() {
    const d = S.site.data;
    return `<div class="sync-box"><div class="flabel">${ic("link")} Same details everywhere</div>
      <p class="muted">${d.syncGroup ? "Your name, title, bio, photo and contact details stay the same in your linked projects. Change them here and they update there too." : "Link your projects and change your name, title, bio or photo once. It updates everywhere."}</p>
      <button class="btn sm" id="syncPick">${d.syncGroup ? "Linked projects…" : "Link my projects"}</button></div>`;
  }
  async function syncPicker() {
    const s = S.site, d = s.data;
    const { data: others, error } = await sb.from("genius_sites").select("id,kind,title,data").neq("id", s.id);
    if (error) return toast(why(error));
    if (!others || !others.length) return toast("Make another resume or blog first, then link them here.");
    const m = modal(`<h2>Same details everywhere</h2><p class="sub">Pick the projects that should share your name, title, bio, photo and contact details with this one.</p>
      <div class="xf-list">${others.map((x) => `<label class="xf-site"><input type="checkbox" data-sy="${x.id}" ${d.syncGroup && x.data && x.data.syncGroup === d.syncGroup ? "checked" : ""}><span><b>${esc(x.title || "Untitled")}</b><small> ${x.kind === "blog" ? "Blog" : "Resume"}</small></span></label>`).join("")}</div>
      <p class="muted" style="font-size:12.5px">Linking copies this project's details into the ones you pick. Private details are never copied into a project where they would show.</p>
      <div class="foot"><button class="btn" data-close>Cancel</button><button class="btn primary" id="syGo">Save</button></div>`);
    $("#syGo", m.el).onclick = async () => {
      const want = new Set($$("[data-sy]", m.el).filter((c) => c.checked).map((c) => c.dataset.sy));
      const g = d.syncGroup || (want.size ? "g" + Math.random().toString(36).slice(2, 10) : "");
      const now = sharedOf(s);
      for (const o of others) {
        const od = o.data || {}, inG = g && od.syncGroup === g;
        if (want.has(o.id)) {
          od.syncGroup = g; const priv = R.privateSet(od);
          Object.keys(now).forEach((k) => { const f = sharedKey(o.kind, k); if (f && !priv.has(f)) od[f] = now[k]; });
        } else if (inG) delete od.syncGroup; else continue;
        await sb.from("genius_sites").update({ data: od }).eq("id", o.id);
      }
      if (want.size) d.syncGroup = g; else delete d.syncGroup;
      s._syncSnap = now; s._syncReady = true; siteChanged(); m.close(); drawPanel();
      toast(want.size ? `Linked with ${want.size} project${want.size > 1 ? "s" : ""}. Your details now match.` : "Unlinked. Each project keeps its own details.");
    };
  }
  /** Splits a site's data into what the world may read and what only its owner keeps. */
  function splitPrivate(data) {
    const pub = Object.assign({}, data), priv = {};
    R.privateSet(data).forEach((k) => { if (pub[k] != null && pub[k] !== "") priv[k] = pub[k]; delete pub[k]; });
    if (pub.applications) { priv.applications = pub.applications; delete pub.applications; }
    return { pub, priv };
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
  const style = () => (S.site.data.style = S.site.data.style || {});

  /* Templates */
  function templatesPanel() {
    const s = S.site, tpls = s.kind === "resume" ? R.RESUME_TEMPLATES : R.BLOG_TEMPLATES;
    const occ = ["All", ...new Set(tpls.map((t) => t.occasion))];
    const f = S.tplFilter && occ.includes(S.tplFilter) ? S.tplFilter : "All";
    return `<div class="chips-row">${occ.map((o) => `<button class="chip${o === f ? " on" : ""}" data-occ="${esc(o)}">${esc(o)}</button>`).join("")}</div>
      <div class="tpl-grid">${tpls.filter((t) => f === "All" || t.occasion === f).map((t) => {
        const doc = siteDoc(Object.assign({}, s, { template: t.id }), sortPosts(S.posts));
        return `<button class="tpl${t.id === s.template ? " on" : ""}" data-tpl="${esc(t.id)}" type="button">${thumb(doc)}<div class="cap"><b>${esc(t.name)}</b>${recBadge(s.kind, t.id)}<span>${esc(t.occasion)}</span></div></button>`;
      }).join("")}</div>`;
  }

  /* Design */
  function swatches(attr, list, cur, deflt) {
    return `<div class="colors"><button ${attr}="" title="Template default" class="def${!cur ? " on" : ""}" style="background:${deflt || "#fff"}">↺</button>
      ${list.map((c) => `<button ${attr}="${c}" class="${cur === c ? "on" : ""}" style="background:${c}" title="${c}"></button>`).join("")}
      <input type="color" ${attr}-pick value="${/^#[0-9a-f]{6}$/i.test(cur || "") ? cur : (deflt || "#ffffff")}" title="Pick any color"></div>`;
  }
  function fontSelect(id, cur) {
    const groups = {};
    R.FONT_CHOICES.forEach((f) => (groups[f.kind] = groups[f.kind] || []).push(f));
    return `<select class="input font-sel" id="${id}"><option value="">Template default</option>${Object.entries(groups).map(([g, fs]) =>
      `<optgroup label="${esc(g)}">${fs.map((f) => `<option value="${f.id}" ${cur === f.id ? "selected" : ""} style="font-family:'${esc(f.name)}'">${esc(f.name)}</option>`).join("")}</optgroup>`).join("")}</select>`;
  }
  function designPanel() {
    const s = S.site, st = s.data.style || {}, tpls = s.kind === "resume" ? R.RESUME_TEMPLATES : R.BLOG_TEMPLATES;
    const cur = tpls.find((t) => t.id === s.template) || tpls[0];
    const opt = (list, key, cls) => `<div class="opt-grid ${cls || ""}">${list.map((x) => `<button data-st="${key}" data-v="${x.id}" class="${(st[key] || "") === x.id ? "on" : ""}">${x.id && key === "photoShape" ? `<i class="shape-ico sh-${x.id}"></i>` : ""}${esc(x.name)}</button>`).join("")}</div>`;
    return `<details class="sec" open><summary>Style kits</summary><div class="sec-body"><div class="kits">
        ${R.STYLE_KITS.map((k) => `<button data-kit="${k.id}" style="background:${k.bg};color:${k.text}"><b style="font-family:'${esc((R.FONT_CHOICES.find((f) => f.id === k.headFont) || {}).name || "")}'">${esc(k.name)}</b><i style="background:${k.accent}"></i></button>`).join("")}
        <button data-kit="" class="kit-reset">↺ Reset to template</button></div></div></details>
      <details class="sec"><summary>Colors</summary><div class="sec-body">
        <div class="flabel">Accent (headings, links, buttons)</div>${swatches("data-accent", ACCENTS.filter((c) => c !== cur.accent), s.data.accent || "", cur.accent)}
        <div class="flabel" style="margin-top:12px">${s.kind === "resume" ? "Page" : "Background"}</div>${swatches("data-bg", BGS, st.bg || "", "#ffffff")}
        <div class="flabel" style="margin-top:12px">Text</div>${swatches("data-text", TEXTS, st.text || "", "#111827")}
      </div></details>
      <details class="sec"><summary>Fonts</summary><div class="sec-body">
        <label class="field"><span>Headings</span>${fontSelect("headFont", st.headFont)}</label>
        <label class="field"><span>Body text</span>${fontSelect("bodyFont", st.bodyFont)}</label></div></details>
      <details class="sec"><summary>Layout & spacing</summary><div class="sec-body">
        <div class="flabel">Spacing</div>${opt([{ id: "compact", name: "Snug" }, { id: "", name: "Normal" }, { id: "airy", name: "Airy" }], "density", "three")}
        <div class="flabel" style="margin-top:10px">Page width</div>${opt([{ id: "narrow", name: "Narrow" }, { id: "", name: "Standard" }, { id: "wide", name: "Wide" }], "width", "three")}
        <div class="flabel" style="margin-top:10px">Text size</div>${opt([{ id: "s", name: "Small" }, { id: "", name: "Normal" }, { id: "l", name: "Large" }], "textSize", "three")}
        ${s.kind === "resume" ? `<button class="btn sm" id="fitOne" style="margin-top:12px">${ic("sparkle")} Squeeze onto one page</button><small class="muted" style="display:block;margin-top:4px;font-size:12px">Snug spacing and smaller text, in one tap. Undo brings it back.</small>` : ""}
      </div></details>
      <details class="sec"><summary>Photo frame</summary><div class="sec-body">
        ${R.safeImg(s.data.photo) ? "" : `<p class="muted" style="margin:0 0 10px;font-size:13px">Add a photo in ${s.kind === "resume" ? "Content" : "Blog info"} to see these.</p>`}
        <div class="flabel">Shape</div>${opt(R.PHOTO_SHAPES, "photoShape")}
        <div class="flabel" style="margin-top:10px">Frame</div>${opt(R.PHOTO_FRAMES, "photoFrame")}
        <div class="flabel" style="margin-top:10px">Size</div>${opt([{ id: "", name: "Auto" }, { id: "s", name: "S" }, { id: "m", name: "M" }, { id: "l", name: "L" }, { id: "xl", name: "XL" }], "photoSize", "five")}
      </div></details>
      <label class="switch" style="margin-top:12px;font-weight:500"><input type="checkbox" id="museToggle" ${localStorage.getItem("genius.muse") === "off" ? "" : "checked"}> Show encouraging prompts above the preview</label>`;
  }

  /* Sections (resumes) */
  function sectionsPanel() {
    const d = S.site.data, order = R.resumeOrder(d), hidden = new Set(d.hidden || []);
    const names = Object.assign(Object.fromEntries(R.RESUME_SECTIONS), { blog: "From my blog" });
    const titles = d.titles || {};
    const rows = order.map((k, i) => {
      const custom = k.startsWith("c:") && (d.custom || []).find((c) => "c:" + c.id === k);
      const label = custom ? (custom.title || "Untitled section") : (titles[k] || names[k]);
      return `<div class="sec-row${hidden.has(k) ? " off" : ""}" data-sort="${i}">
        <div class="sec-row-head"><span class="grip" title="Drag to reorder">⠿</span><button class="icon-btn" data-eye="${esc(k)}" title="${hidden.has(k) ? "Show" : "Hide"}">${hidden.has(k) ? ic("eyeoff") : ic("eye")}</button>
          <b>${esc(label)}</b>${custom ? `<span class="badge kind">Yours</span>` : ""}
          <div class="tools"><button class="icon-btn" data-order="${i}:-1" ${i === 0 ? "disabled" : ""} title="Move up">↑</button>
          <button class="icon-btn" data-order="${i}:1" ${i === order.length - 1 ? "disabled" : ""} title="Move down">↓</button>
          ${custom ? `<button class="icon-btn" data-delsec="${esc(custom.id)}" title="Delete section">✕</button>` : ""}</div></div>
        ${custom ? `<div class="sec-row-body"><input class="input" data-cs="${esc(custom.id)}:title" value="${esc(custom.title)}" placeholder="Section title, e.g. Awards">
          <textarea class="input" data-cs="${esc(custom.id)}:body" rows="3" placeholder="- One item per line&#10;- **Bold** and [links](https://…) work">${esc(custom.body)}</textarea></div>`
        : (k !== "summary" ? `<div class="sec-row-body"><input class="input sm" data-rename="${esc(k)}" value="${esc(titles[k] || "")}" placeholder="Rename heading (now: ${esc(names[k])})"></div>` : "")}
      </div>`;
    }).join("");
    return `<div id="secList">${rows}</div><div class="add-sec"><b>Add a section</b><div class="chips-row">${["Awards", "Certifications", "Volunteering", "Interests", "References", "Publications", "Custom"].map((x) => `<button class="chip" data-newsec="${x}">+ ${x}</button>`).join("")}</div></div>
      <label class="switch" style="margin-top:12px;font-weight:500"><input type="checkbox" id="hideContact" ${hidden.has("contact") ? "" : "checked"}> Show contact details</label>`;
  }

  /* Pages */
  function pagesPanel() {
    const pages = S.site.data.pages || [];
    return `${siteOverview()}<button class="btn sm lk-open" id="linkMapBtn">${ic("link")} Link map <small>see what leads where</small></button>${S.site.kind === "resume" ? portfolioCard() : ""}<div class="flabel" style="margin-top:4px">Menu order</div><div id="pageList">${pages.map((p, i) => `<div class="post-row" data-page="${i}" data-sort="${i}" tabindex="0" role="button"><span class="grip" title="Drag to reorder">⠿</span><div class="t"><b>${esc(p.title || "Untitled page")}</b><span>…&amp;pg=${esc(p.slug)}</span></div>
        <div class="tools"><button class="icon-btn" data-pmove="${i}:-1" ${i === 0 ? "disabled" : ""}>↑</button><button class="icon-btn" data-pmove="${i}:1" ${i === pages.length - 1 ? "disabled" : ""}>↓</button></div></div>`).join("")}</div>
      ${pages.length ? "" : `<p class="muted">No extra pages yet. Your site has just its home page.</p>`}
      <div class="add-sec"><b>Add a page</b><div class="chips-row">${["About me", "Portfolio", "Services", "Contact", "Gallery", "Blank page"].map((x) => `<button class="chip" data-newpage="${x}">+ ${x}</button>`).join("")}</div></div>
      ${pages.length ? `<label class="field" style="margin-top:14px"><span>Menu name for your home page</span><input class="input" id="homeLabel" value="${esc(S.site.data.homeLabel || "")}" placeholder="Home"></label>` : ""}`;
  }
  /** Every page of the site at a glance: tap one to edit it on its own. */
  function siteOverview() {
    const s = S.site, d = s.data, pages = d.pages || [];
    const cards = [["home", d.homeLabel || "Home", "Front page"]];
    if (s.kind === "blog") cards.push(["about", "About", "Your profile"]);
    pages.forEach((p, i) => cards.push(["page:" + p.slug, p.title || "Untitled page", p.look && Object.keys(p.look).length ? "Own look" : "Site look", i]));
    const posts = sortPosts(S.posts || []);
    const doc = (v) => siteDoc(Object.assign({}, s, { data: Object.assign({}, d, { buttons: d.buttons }) }), posts, v, false, false).replace("<head>", "<head><style>*{animation:none!important;transition:none!important}</style>");
    return `<div class="ov"><div class="ov-h"><b>Your site</b><span class="muted">${cards.length} page${cards.length > 1 ? "s" : ""}${s.kind === "blog" ? ` · ${posts.length} post${posts.length === 1 ? "" : "s"}` : ""}</span></div>
      <div class="ov-grid">${cards.map(([v, t, sub, i]) => `<button class="ov-card${S.previewView === v ? " on" : ""}" data-ov="${esc(v)}"${i != null ? ` data-ovi="${i}"` : ""}>${thumb(doc(v))}<span class="ov-t"><b>${esc(t)}</b><small>${esc(sub)}</small></span></button>`).join("")}
        <button class="ov-card ov-add" data-ovadd>${ic("plus")}<b>Add a page</b></button></div>
      <div class="ov-style">${ic("brush")}<span>Colors and fonts in <b>Design</b> change every page at once. A page can still have its own look in its settings.</span><button class="btn sm" id="ovStyle">Style every page</button></div></div>`;
  }
  const PAGE_STARTERS = {
    "About me": "## Hi, I'm glad you're here\n\nWrite a few lines about who you are, what you love and what you're looking for.\n\n![A photo of me](https://)",
    "Portfolio": "Here are a few things I'm proud of.\n\n### Project one\nWhat it was, what you did, and how it turned out.\n\n### Project two\nAnother great piece of work.",
    "Services": "## What I can do for you\n\n- **Service one**: a short description\n- **Service two**: a short description\n\n[Get in touch](mailto:you@example.com)",
    "Contact": "I'd love to hear from you!\n\n- Email: [you@example.com](mailto:you@example.com)\n- Phone: +63 900 000 0000",
    "Gallery": "![Photo 1](https://)\n\n![Photo 2](https://)",
    "Blank page": "",
  };
  function pagePanel() {
    const p = S.site.data.pages[S.pageIdx];
    return `<button class="btn sm ghost" id="backPages" style="margin-bottom:10px">← All pages</button>
      <label class="field"><span>Page name (shown in the menu)</span><input class="input" id="pgTitle" value="${esc(p.title)}" maxlength="60"></label>
      <label class="field"><span>Page address</span><input class="input" id="pgSlug" value="${esc(p.slug)}" maxlength="60" spellcheck="false"><small>Lowercase letters, numbers and dashes.</small></label>
      <label class="field"><span>Page content</span>${mdBar()}<textarea class="input tall" id="pgBody" placeholder="Write anything…">${esc(p.body)}</textarea></label>
      ${mdHelp()}${pageLookBox(p)}<div class="pg-acts"><button class="btn sm" id="xferPage">${ic("send")} Copy or move to another project</button><button class="btn sm danger" id="delPage">Delete this page</button></div>`;
  }
  /** Copies (or moves) a page into another of your projects. Links that would break there point home instead. */
  async function transferPage(p, onMoved) {
    const { data: sites, error } = await sb.from("genius_sites").select("id,kind,title,data").neq("id", S.site.id).order("updated_at", { ascending: false });
    if (error) return toast(why(error));
    if (!sites || !sites.length) return toast("Make another resume or blog first, then you can send pages to it.");
    let pick = sites[0].id;
    const m = modal(`<h2>Send "${esc(p.title || "this page")}" to…</h2><p class="sub">It shows up in that project's menu, ready to edit.</p>
      <div class="xf-list">${sites.map((x) => `<button class="xf-site${x.id === pick ? " on" : ""}" data-xf="${x.id}">${ic(x.kind === "blog" ? "blog" : "resume")}<b>${esc(x.title || "Untitled")}</b><small>${x.kind === "blog" ? "Blog" : "Resume"} · ${(x.data && x.data.pages || []).length} page${(x.data && x.data.pages || []).length === 1 ? "" : "s"}</small></button>`).join("")}</div>
      <label class="switch" style="margin:12px 0 4px"><input type="checkbox" id="xfLook" ${p.look ? "" : "disabled"}> Keep this page's own colors (otherwise it takes on the new project's style)</label>
      <div class="foot"><button class="btn" data-close>Cancel</button><button class="btn" id="xfMove">Move</button><button class="btn primary" id="xfCopy">Copy</button></div>`);
    $$("[data-xf]", m.el).forEach((b) => b.onclick = () => { pick = b.dataset.xf; $$("[data-xf]", m.el).forEach((x) => x.classList.toggle("on", x === b)); });
    const go = async (move) => {
      const dest = sites.find((x) => x.id === pick), dd = clone(dest.data || {}), pages = (dd.pages = dd.pages || []);
      const have = new Set(["home", "top", "next", "prev", ...(dest.kind === "blog" ? ["about"] : []), ...pages.map((x) => "page:" + x.slug)]);
      const slug = uniqueSlug(p.slug || p.title || "page", pages.map((x) => x.slug));
      have.add("page:" + slug);
      let fixed = 0;
      const body = String(p.body || "").replace(/\]\(((?:page|post):[a-z0-9-]+|about|blog)\)/g, (mm, t) => { if (t === "page:" + p.slug) return "](page:" + slug + ")"; if (have.has(t)) return mm; fixed++; return "](home)"; });
      const np = { title: p.title, slug, body };
      if ($("#xfLook", m.el).checked && p.look) np.look = clone(p.look);
      pages.push(np);
      const { error: e2 } = await sb.from("genius_sites").update({ data: dd }).eq("id", dest.id);
      if (e2) return toast(why(e2));
      m.close();
      toast(`${move ? "Moved" : "Copied"} to "${dest.title || "your other project"}".${fixed ? ` ${fixed} link${fixed > 1 ? "s that had nowhere to go now point" : " that had nowhere to go now points"} home.` : ""}`);
      if (move) onMoved();
    };
    $("#xfCopy", m.el).onclick = () => go(false);
    $("#xfMove", m.el).onclick = () => go(true);
  }
  function pageLookBox(p) {
    const L = p.look || {}, own = Object.keys(L).length > 0, st = S.site.data.style || {};
    return `<details class="sec pl-box"${own ? " open" : ""}><summary>${ic("palette")} This page's look</summary><div class="sec-body">
      <label class="switch" style="font-weight:500;margin-bottom:10px"><input type="checkbox" id="plSame" ${own ? "" : "checked"}> Same as the rest of the site</label>
      ${own ? `<div class="flabel">Accent</div>${swatches("data-placc", ACCENTS, L.accent || "", S.site.data.accent || "#1f3a5f")}
        <div class="flabel" style="margin-top:10px">Background</div>${swatches("data-plbg", BGS, L.bg || "", st.bg || "#ffffff")}
        <div class="flabel" style="margin-top:10px">Text</div>${swatches("data-pltext", TEXTS, L.text || "", st.text || "#111827")}
        <label class="field" style="margin-top:10px"><span>Heading font</span>${fontSelect("plFont", L.headFont)}</label>
        <button class="btn sm ghost" id="plAll">Use this look on every page</button>` : `<p class="muted" style="font-size:13px;margin:0">Turn this off to give this page its own colors and heading font.</p>`}
    </div></details>`;
  }
  const mdBar = () => `<div class="md-bar"><button type="button" data-md="h">Heading</button><button type="button" data-md="b" title="Bold (Ctrl+B)"><b>B</b></button><button type="button" data-md="i" title="Italic (Ctrl+I)"><i>I</i></button><button type="button" data-md="u" title="Underline (Ctrl+U)"><u>U</u></button><button type="button" data-md="s" title="Strikethrough"><s>S</s></button><button type="button" data-md="mark" title="Highlight"><mark>H</mark></button><button type="button" data-md="case" title="Change case: UPPER, lower, Title">Aa</button>
    <button type="button" data-md="ul">• List</button><button type="button" data-md="ol">1. List</button><button type="button" data-md="q">❝ Quote</button>
    <button type="button" data-md="a">${ic("link")} Link</button><button type="button" data-md="img">${ic("image")} Photo</button><button type="button" data-md="hr">― Line</button></div>`;
  const mdHelp = () => `<div class="md-help">Tips: <code>## Heading</code> · <code>**bold**</code> · <code>*italic*</code> · <code>- list item</code> · <code>&gt; quote</code> · <code>[text](https://link)</code> · <code>[toc]</code> table of contents · <code>[^1]</code> footnote · <code>%% note to self %%</code> never shows</div>`;

  /* ---------- portfolio mode: a resume site that shows its owner's blog ---------- */
  /** Loads the blog a resume is connected to (only what visitors would see: published posts). */
  async function loadLinkedBlog() {
    S.linkedBlog = null;
    const id = S.site && S.site.kind === "resume" && S.site.data.blogLink && S.site.data.blogLink.id;
    if (!id) return;
    const { data: b } = await sb.from("genius_sites").select("id,slug,title,data,published").eq("id", id).maybeSingle();
    if (!b) return;
    const { data: posts } = await sb.from("genius_posts").select("title,slug,excerpt,body,cover_url,published,published_at").eq("site_id", id).eq("published", true);
    S.linkedBlog = { id: b.id, slug: b.slug, name: (b.data && b.data.blogName) || b.title || "Blog", published: b.published, posts: sortPosts(posts || []) };
  }
  function blogOpts() {
    const b = S.linkedBlog;
    return b ? { name: b.name, posts: b.posts, url: (slug) => liveUrl(b.slug, slug) } : null;
  }
  async function myBlogs() {
    const { data } = await sb.from("genius_sites").select("id,slug,title,published").eq("user_id", S.user.id).eq("kind", "blog").order("updated_at", { ascending: false });
    return data || [];
  }
  function portfolioCard() {
    const d = S.site.data, bl = d.blogLink || {}, b = S.linkedBlog;
    if (!bl.id) return `<div class="pf-card"><b>${ic("sparkle")} Portfolio mode</b><p>Show your blog inside your resume site: a Blog page in the menu and your latest posts on your resume. Skills can link to the posts that prove them.</p>
      <button class="btn sm primary" id="pfOn">Turn on portfolio mode</button><p class="err" id="pfErr" hidden></p></div>`;
    return `<div class="pf-card on"><div style="display:flex;justify-content:space-between;align-items:center"><b>${ic("sparkle")} Portfolio mode is on</b><button class="btn sm ghost" id="pfOff">Turn off</button></div>
      <label class="field"><span>Blog</span><select class="input" id="pfBlog"><option value="${esc(bl.id)}">${esc(b ? b.name : "Loading…")}</option></select></label>
      ${b && !b.published ? `<p class="muted" style="font-size:12.5px;margin:-4px 0 8px">That blog isn't live yet, so visitors won't see its posts. Turn it on in the blog's <b>Go live</b>.</p>` : ""}
      <label class="switch" style="font-weight:500"><input type="checkbox" id="pfMenu" ${bl.menu ? "checked" : ""}> Add a Blog page to my menu</label>
      ${bl.menu ? `<label class="field" style="margin-top:8px"><span>Menu name</span><input class="input" id="pfLabel" value="${esc(bl.label || "")}" placeholder="Blog" maxlength="30"></label>` : ""}
      <label class="switch" style="font-weight:500;margin-top:8px"><input type="checkbox" id="pfLatest" ${bl.latest ? "checked" : ""}> Show my 3 latest posts on my resume</label>
      <p class="muted" style="font-size:12.5px;margin:8px 0 0">${b ? `${b.posts.length} published post${b.posts.length === 1 ? "" : "s"}.` : ""} Link skills to posts in <b>Content → Prove your skills</b>.</p></div>`;
  }
  function proofHtml() {
    const d = S.site.data, b = S.linkedBlog;
    const skills = String(d.skills || "").split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
    if (!d.blogLink || !d.blogLink.id) return `<details class="sec"><summary>Prove your skills</summary><div class="sec-body"><p class="muted" style="margin:0;font-size:13.5px">Link each skill to a blog post that shows it off. Turn on <b>portfolio mode</b> in Pages first.</p></div></details>`;
    if (!b) return "";
    return `<details class="sec" open><summary>Prove your skills</summary><div class="sec-body">
      <p class="muted" style="margin:0 0 10px;font-size:13px">Pick a post for any skill. On your resume, that skill becomes a link with a ✓.</p>
      ${skills.length ? skills.map((sk) => `<label class="field proof-row"><span>${esc(sk)}</span><select class="input" data-proof="${esc(sk)}"><option value="">No post</option>
        ${b.posts.map((p) => `<option value="${esc(p.slug)}" ${(d.skillProof || {})[sk] === p.slug ? "selected" : ""}>${esc(p.title || p.slug)}</option>`).join("")}</select></label>`).join("")
        : `<p class="muted" style="margin:0">Add some skills above first.</p>`}
      ${skills.length && !b.posts.length ? `<p class="muted" style="font-size:12.5px">Your blog has no published posts yet.</p>` : ""}</div></details>`;
  }
  function wirePortfolio(body) {
    const d = S.site.data;
    const on = $("#pfOn", body);
    if (on) on.onclick = async () => {
      on.disabled = true;
      const blogs = await myBlogs();
      if (!blogs.length) { const e = $("#pfErr", body); e.innerHTML = `You don't have a blog yet. <a href="#/sites">Make one from My projects</a>, then come back.`; e.hidden = false; on.disabled = false; return; }
      d.blogLink = { id: blogs[0].id, menu: true, latest: true };
      siteChanged(); await loadLinkedBlog(); drawPanel(); refreshPreview(); toast("Portfolio mode on. Your blog is now part of your site!");
    };
    const off = $("#pfOff", body);
    if (off) off.onclick = () => { delete d.blogLink; S.linkedBlog = null; siteChanged(); drawPanel(); if (S.previewView === "blog") S.previewView = "home"; };
    const sel = $("#pfBlog", body);
    if (sel) {
      myBlogs().then((blogs) => { sel.innerHTML = blogs.map((b) => `<option value="${esc(b.id)}" ${b.id === d.blogLink.id ? "selected" : ""}>${esc(b.title || "Untitled blog")}${b.published ? "" : " (not live)"}</option>`).join(""); });
      sel.onchange = async () => { d.blogLink.id = sel.value; d.skillProof = {}; siteChanged(); await loadLinkedBlog(); drawPanel(); refreshPreview(); };
    }
    const m = $("#pfMenu", body); if (m) m.onchange = () => { d.blogLink.menu = m.checked; siteChanged(); drawPanel(); };
    const l = $("#pfLatest", body); if (l) l.onchange = () => { d.blogLink.latest = l.checked; siteChanged(); };
    const lb = $("#pfLabel", body); if (lb) lb.oninput = () => { d.blogLink.label = lb.value; siteChanged("type"); };
    $$("[data-proof]", body).forEach((s) => s.onchange = () => { d.skillProof = d.skillProof || {}; if (s.value) d.skillProof[s.dataset.proof] = s.value; else delete d.skillProof[s.dataset.proof]; siteChanged(); });
  }

  /* Animate: ready-made combos first (fewer decisions), then mix your own. */
  const ANIM_KITS = [
    { id: "calm", name: "Calm", e: "leaf", v: { enter: "fade", name: "", btn: "lift", bg: "" } },
    { id: "lively", name: "Lively", e: "zap", v: { enter: "rise", name: "bounce", btn: "grow", bg: "bubbles" } },
    { id: "elegant", name: "Elegant", e: "sparkle", v: { enter: "blur", name: "shimmer", btn: "shine", bg: "flow" } },
    { id: "playful", name: "Playful", e: "smile", v: { enter: "pop", name: "rainbow", btn: "wiggle", bg: "bubbles" } },
    { id: "night", name: "Night sky", e: "moon", v: { enter: "fade", name: "glow", btn: "pulse", bg: "stars" } },
    { id: "pro", name: "Professional", e: "briefcase", v: { enter: "slide", name: "type", btn: "lift", bg: "" } },
  ];
  function animatePanel() {
    const an = S.site.data.anim || {};
    const same = (k) => ["enter", "name", "btn", "bg"].every((x) => (an[x] || "") === (k.v[x] || ""));
    const opt = (list, key, cls) => `<div class="opt-grid ${cls || ""}">${list.map((x) => `<button data-an="${key}" data-v="${x.id}" class="${(an[key] || "") === x.id ? "on" : ""}">${esc(x.name)}</button>`).join("")}</div>`;
    return `<button class="btn sm primary" id="replay" style="width:100%;margin-bottom:12px">▶ Play animations</button>
      <details class="sec" open><summary>Ready-made combos</summary><div class="sec-body"><div class="anim-kits">
        ${ANIM_KITS.map((k) => `<button data-akit="${k.id}" class="${same(k) ? "on" : ""}"><span class="e">${ic(k.e)}</span><b>${esc(k.name)}</b></button>`).join("")}
        <button data-akit="" class="${!an.enter && !an.name && !an.btn && !an.bg ? "on" : ""}"><span class="e">${ic("pause")}</span><b>No motion</b></button></div></div></details>
      <details class="sec"${an.enter || an.name || an.btn || an.bg ? " open" : ""}><summary>Mix your own</summary><div class="sec-body">
        <div class="flabel">How things appear</div>${opt(R.ANIM_ENTER, "enter")}
        <div class="flabel" style="margin-top:10px">${S.site.kind === "resume" ? "Your name" : "Blog name"}</div>${opt(R.ANIM_NAME, "name", "three")}
        <div class="flabel" style="margin-top:10px">Buttons</div>${opt(R.ANIM_BTN, "btn", "three")}
        <div class="flabel" style="margin-top:10px">Moving background</div>${opt(R.ANIM_BG, "bg")}
        <div class="flabel" style="margin-top:10px">Speed</div>${opt([{ id: "slow", name: "Slow" }, { id: "", name: "Normal" }, { id: "fast", name: "Fast" }], "speed", "three")}
      </div></details>
      <p class="muted" style="font-size:12.5px">Animations are switched off for visitors who ask their device for less motion, and never show up in the PDF.</p>`;
  }
  function wireAnimate(body) {
    const d = S.site.data, an = () => (d.anim = d.anim || {});
    const replay = () => { S.replay = true; drawPreview(); S.replay = false; };
    $("#replay", body).onclick = replay;
    $$("[data-akit]", body).forEach((b) => b.onclick = () => {
      const k = ANIM_KITS.find((x) => x.id === b.dataset.akit);
      d.anim = Object.assign({ speed: an().speed || "" }, k ? k.v : { enter: "", name: "", btn: "", bg: "" });
      siteChanged(); drawPanel(); replay();
    });
    $$("[data-an]", body).forEach((b) => b.onclick = () => { an()[b.dataset.an] = b.dataset.v; siteChanged(); drawPanel(); replay(); });
  }

  /* ---------- links: anything can lead anywhere ---------- */
  /** Every place inside the site a link can go. [value, label, group] */
  function linkTargets() {
    const d = S.site.data, out = [["home", "Home page", "Pages"]];
    if (S.site.kind === "blog") out.push(["about", "About the blogger", "Pages"]);
    if (S.site.kind === "resume" && d.blogLink && d.blogLink.id) out.push(["blog", "My blog", "Pages"]);
    (d.pages || []).forEach((p) => { if (p.slug) out.push(["page:" + p.slug, p.title || p.slug, "Pages"]); });
    (S.posts || []).forEach((p) => { if (p.slug) out.push(["post:" + p.slug, (p.title || "Untitled post") + (p.published ? "" : " (draft)"), "Posts"]); });
    out.push(["top", "Back to top", "On this page"], ["next", "Next page", "On this page"], ["prev", "Previous page", "On this page"]);
    return out;
  }
  function linkName(to) {
    if (!to) return "Nowhere yet";
    const t = linkTargets().find(([v]) => v === to);
    return t ? t[1] : R.innerTarget(to) ? "A missing page" : String(to).replace(/^mailto:/, "").replace(/^https?:\/\//, "");
  }
  /** Asks where a link should go. Resolves to "page:x", "post:x", "home", a web address, or null. */
  function pickLink(current, title) {
    return new Promise((res) => {
      let done = false;
      const t = linkTargets(), groups = [...new Set(t.map((x) => x[2]))];
      const ext = current && !R.innerTarget(current) ? current : "";
      const m = modal(`<h2>${esc(title || "Where should it go?")}</h2><p class="sub">Pick a page or post on your site, or paste any web address.</p>
        ${groups.map((g) => `<div class="flabel">${esc(g)}</div><div class="lk-grid">${t.filter((x) => x[2] === g).map(([v, l]) => `<button class="lk-opt${v === current ? " on" : ""}" data-lk="${esc(v)}">${ic(g === "Posts" ? "pen" : g === "Pages" ? "doc" : "arrowr")}<span>${esc(l)}</span></button>`).join("")}</div>`).join("")}
        <div class="flabel">Somewhere else</div><div class="pick-row"><input class="input" id="lkUrl" value="${esc(ext)}" placeholder="https://… or you@email.com"><button class="btn" id="lkUse">Use</button></div>
        <div class="foot">${current ? `<button class="btn ghost" id="lkNone">Remove link</button>` : ""}<button class="btn" data-close>Cancel</button></div>`, { onClose: () => { if (!done) res(null); } });
      const finish = (v) => { done = true; m.close(); res(v); };
      $$("[data-lk]", m.el).forEach((b) => b.onclick = () => finish(b.dataset.lk));
      const use = () => { const v = $("#lkUrl", m.el).value.trim(); const mail = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(v) ? "mailto:" + v : v; if (!R.safeUrl(mail, { allowMail: true })) return toast("That doesn't look like a web address."); finish(mail); };
      $("#lkUse", m.el).onclick = use; $("#lkUrl", m.el).onkeydown = (e) => { if (e.key === "Enter") use(); };
      const no = $("#lkNone", m.el); if (no) no.onclick = () => finish("");
    });
  }
  /** The link map: every page as a card, every link as a chip. Drag a chip (or tap it, then tap a card) to send it somewhere else. */
  function linkMap() {
    const d = S.site.data;
    let armed = null, m;
    const graph = () => R.linkGraph(d, S.posts || [], S.site.kind);
    const retarget = (l, to) => {
      if (l.src === "button") d.buttons[l.i].to = to;
      else if (l.src === "sticker") d.stickers[l.i].to = to;
      else if (l.src.startsWith("post:")) { const p = (S.posts || []).find((x) => "post:" + x.id === l.src); if (p) { p.body = R.setMdLink(p.body, l.i, to); postChanged(p); } }
      else {
        const [k, n] = l.src.split(":");
        if (k === "page") d.pages[+n].body = R.setMdLink(d.pages[+n].body, l.i, to);
        else if (k === "custom") d.custom[+n].body = R.setMdLink(d.custom[+n].body, l.i, to);
        else d[k] = R.setMdLink(d[k], l.i, to);
      }
      if (!l.src.startsWith("post:")) siteChanged();
      toast(`"${l.label}" now goes to ${linkName(to)}.`); draw();
    };
    const chip = (l, n) => `<div role="button" tabindex="0" class="lk-chip${l.broken ? " bad" : l.draft ? " warn" : ""}${l.ext ? " ext" : ""}" draggable="true" data-lkc="${n}" title="Drag onto a page, or tap then tap a page">
        <span class="lk-k">${esc(l.kind)}</span><b>${esc(l.label)}</b><span class="lk-to">${ic(l.ext ? "globe" : "arrowr")} ${esc(l.broken ? "Broken: " + (l.to || "nowhere") : linkName(l.to))}</span></div>`;
    const draw = () => {
      const g = graph(), L = g.links;
      const into = (k) => L.filter((l) => l.to === k).length;
      const bad = L.filter((l) => l.broken).length, drafts = L.filter((l) => l.draft).length;
      const unreachable = g.nodes.filter((n) => n.hidden && !into(n.key));
      const all = L.map((l, n) => [l, n]).filter(([l]) => l.from === "all");
      const html = `<h2>${ic("link")} Link map</h2><p class="sub">Every page, and everything that leads somewhere. <b>Drag a link onto a page</b> to send it there, or tap a link, then tap a page.</p>
        <div class="lk-sum">${bad ? `<span class="lk-pill bad">${bad} broken</span>` : `<span class="lk-pill ok">${ic("check")} No broken links</span>`}${drafts ? `<span class="lk-pill warn">${drafts} to drafts</span>` : ""}${unreachable.length ? `<span class="lk-pill warn">${unreachable.length} page${unreachable.length > 1 ? "s" : ""} nobody can reach</span>` : ""}</div>
        ${armed != null ? `<div class="lk-armed">Now tap the page "${esc(L[armed] ? L[armed].label : "")}" should go to. <button class="btn sm ghost" id="lkDisarm">Cancel</button></div>` : ""}
        ${all.length ? `<div class="lk-every"><div class="flabel">On every page</div><div class="lk-chips">${all.map(([l, n]) => chip(l, n)).join("")}</div></div>` : ""}
        <div class="lk-map">${g.nodes.map((nd) => {
          const out = L.map((l, n) => [l, n]).filter(([l]) => l.from === nd.key), inn = into(nd.key);
          return `<div class="lk-card${nd.draft ? " draft" : ""}${armed != null ? " target" : ""}" data-lkn="${esc(nd.key)}">
            <div class="lk-head">${ic(nd.kind === "post" ? "pen" : nd.kind === "home" ? "home" : "doc")}<b>${esc(nd.title)}</b>${nd.draft ? `<span class="lk-tag">draft</span>` : ""}</div>
            <div class="lk-in">${inn ? `${inn} link${inn > 1 ? "s" : ""} lead here` : nd.kind === "page" && !nd.hidden ? "In the menu" : nd.kind === "home" ? "Your front door" : nd.kind === "post" ? "In the post list" : "Nothing leads here yet"}</div>
            <div class="lk-chips">${out.length ? out.map(([l, n]) => chip(l, n)).join("") : `<span class="muted lk-none">No links on this one</span>`}</div></div>`;
        }).join("")}</div>
        <p class="muted" style="font-size:12.5px;margin-top:10px">Tip: to add a link inside your writing, select words and press ${ic("link")} Link. Stickers and pictures can link too.</p>
        <div class="foot"><button class="btn primary" data-close>Done</button></div>`;
      if (!m) m = modal(html, { wide: true }); else { m.el.innerHTML = html; $$("[data-close]", m.el).forEach((b) => b.onclick = () => m.close()); }
      $$("[data-lkc]", m.el).forEach((c) => {
        c.onclick = () => { armed = armed === +c.dataset.lkc ? null : +c.dataset.lkc; draw(); };
        c.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); c.click(); } };
        c.ondragstart = (e) => { e.dataTransfer.setData("text/plain", c.dataset.lkc); e.dataTransfer.effectAllowed = "move"; c.classList.add("drag"); };
        c.ondragend = () => c.classList.remove("drag");
      });
      $$("[data-lkn]", m.el).forEach((card) => {
        card.ondragover = (e) => { e.preventDefault(); card.classList.add("over"); };
        card.ondragleave = () => card.classList.remove("over");
        card.ondrop = (e) => { e.preventDefault(); const n = +e.dataTransfer.getData("text/plain"); const l = graph().links[n]; if (l) retarget(l, card.dataset.lkn); };
        card.onclick = (e) => { if (armed == null || e.target.closest("[data-lkc]")) return; const l = graph().links[armed]; armed = null; if (l) retarget(l, card.dataset.lkn); else draw(); };
      });
      const dis = $("#lkDisarm", m.el); if (dis) dis.onclick = () => { armed = null; draw(); };
      if (armed != null) { const c = $(`[data-lkc="${armed}"]`, m.el); c && c.classList.add("armed"); }
    };
    draw();
  }

  /* Buttons: a little studio. Where they go (drag onto the map), how they look, and each button's icon and target. */
  function buttonsPanel() {
    const d = S.site.data, btns = d.buttons || [], pages = d.pages || [], st = d.style || {}, lay = d.btnLayout || {};
    const targets = [["home", "Home page"], ["next", "Next page"], ["prev", "Previous page"], ["top", "Back to top"],
      ...(S.site.kind === "blog" ? [["about", "Blogger's profile"]] : []),
      ...(S.site.kind === "resume" && d.blogLink && d.blogLink.id && d.blogLink.menu ? [["blog", "My blog"]] : []),
      ...pages.map((p) => ["page:" + p.slug, "" + (p.title || p.slug)]),
      ...(S.posts || []).filter((p) => p.slug).map((p) => ["post:" + p.slug, "Post: " + (p.title || "Untitled") + (p.published ? "" : " (draft)")])];
    const opt = (list, key, cls) => `<div class="opt-grid ${cls || ""}">${list.map((x) => `<button data-st="${key}" data-v="${x.id}" class="${(st[key] || "") === x.id ? "on" : ""}">${esc(x.name)}</button>`).join("")}</div>`;
    const zone = (id, label) => `<div class="bz bz-${id || "header"}${(lay.place || "") === id ? " on" : ""}" data-zone="${id}" title="${esc(label)}">${(lay.place || "") === id ? `<span class="bz-token" draggable="true">▤ Buttons</span>` : `<span class="bz-l">${esc(label)}</span>`}</div>`;
    const iconGrid = (b, i) => {
      const q = String(S.icoQ || "").toLowerCase().trim(), mk = maker(), mine = myIcons();
      const pick = (k, on) => `<button data-bico="${i}:${k}" class="${on ? "on" : ""}" title="${esc(k)}" aria-label="${esc(k)}">${R.iconSvgFor({ icon: k })}</button>`;
      const lib = R.ICON_GROUPS.map(([g, ids]) => { const f = ids.filter((k) => !q || k.includes(q) || g.toLowerCase().includes(q)); return f.length ? `<div class="ico-g"><span>${g}</span><div class="ico-grid">${f.map((k) => pick(k, b.icon === k)).join("")}</div></div>` : ""; }).join("") || `<p class="muted">No icon called "${esc(q)}". Make your own below.</p>`;
      const opt = (k, opts) => `<div class="seg sm ico-opt">${opts.map(([v, l]) => `<button data-bf="${i}:${k}:${v}" class="${(b[k] || "") === v ? "on" : ""}">${l}</button>`).join("")}</div>`;
      const sel = (n, k, list, v) => `<select class="input sm" data-mk="${n}:${k}" aria-label="${k}">${list.map(([x, l]) => `<option value="${x}" ${x === v ? "selected" : ""}>${l}</option>`).join("")}</select>`;
      return `<div class="ico-lib"><div class="ico-top"><input class="input sm" id="icoQ" placeholder="Find an icon: mail, star, code…" value="${esc(S.icoQ || "")}">
          <button data-bico="${i}:" class="btn sm ghost ${!b.icon && !b.emoji ? "on" : ""}">No icon</button></div>${lib}
        ${mine.length ? `<div class="ico-g"><span>My icons</span><div class="ico-grid">${mine.map((m, n) => `<button data-bmy="${i}:${n}" class="${b.icon === "my" && JSON.stringify(b.iconMy) === JSON.stringify(m) ? "on" : ""}" title="My icon">${R.iconSvgFor({ icon: "my", iconMy: m })}</button>`).join("")}</div></div>` : ""}</div>
        <div class="flabel">Line</div>${opt("iconStroke", [["thin", "Thin"], ["", "Regular"], ["bold", "Bold"]])}
        <div class="flabel">Corners</div>${opt("iconCorners", [["", "Round"], ["sharp", "Sharp"]])}
        <div class="flabel">Fill</div>${opt("iconFill", [["", "Outline"], ["1", "Filled"]])}
        <details class="ico-make"${S.makerOpen ? " open" : ""}><summary>Make your own icon</summary>
          <div class="mk-wrap"><div class="mk-prev">${R.iconSvgFor({ icon: "my", iconMy: mk, iconStroke: b.iconStroke, iconCorners: b.iconCorners, iconFill: b.iconFill })}</div>
          <div class="mk-layers">${mk.layers.map((L, n) => `<div class="mk-row">${sel(n, "shape", Object.keys(R.SHAPES).map((x) => [x, R.SHAPE_NAMES[x]]), L.shape)}
            ${sel(n, "size", [["s", "Small"], ["m", "Medium"], ["l", "Large"]], L.size)}
            ${sel(n, "pos", [["c", "Middle"], ["t", "Top"], ["b", "Bottom"], ["l", "Left"], ["r", "Right"], ["tl", "Top left"], ["tr", "Top right"], ["bl", "Bottom left"], ["br", "Bottom right"]], L.pos)}
            ${sel(n, "rot", [0, 45, 90, 135, 180, 270].map((x) => [String(x), x ? "Turn " + x + "°" : "Upright"]), String(L.rot || 0))}
            <button class="icon-btn" data-mkdel="${n}" title="Remove this shape" ${mk.layers.length < 2 ? "disabled" : ""}>${ic("trash")}</button></div>`).join("")}
          ${mk.layers.length < 4 ? `<button class="btn sm ghost" data-mkadd>${ic("plus")} Add a shape</button>` : ""}</div></div>
          <div class="mk-go"><button class="btn sm primary" data-mkuse="${i}">Use on this button</button><button class="btn sm" data-mksave="${i}">Save to My icons</button></div>
        </details>`;
    };
    return `<details class="sec" open><summary>Where they go</summary><div class="sec-body">
        <p class="muted" style="margin:0 0 8px;font-size:13px">Drag the <b>Buttons</b> block to a spot, or just tap one.</p>
        <div class="bz-map">${zone("top", "Top")}${zone("left", "Left side")}<div class="bz-mid">${zone("", "Under my name")}<div class="bz-page"></div>${zone("bottom", "Bottom")}</div>${zone("right", "Right side")}${zone("corner", "Floating")}</div>
        <div class="flabel" style="margin-top:12px">Arrangement</div>
        <div class="opt-grid three">${R.BTN_GROUPS.map((x) => `<button data-lay="group" data-v="${x.id}" class="${(lay.group || "") === x.id ? "on" : ""}"><i class="grp-ico grp-${x.id || "sep"}"><b></b><b></b><b></b></i>${esc(x.name)}</button>`).join("")}</div>
      </div></details>
      <details class="sec" open><summary>Look</summary><div class="sec-body">
        <div class="flabel">Style</div>${opt(R.BTN_STYLES, "btnStyle")}
        <div class="flabel" style="margin-top:10px">Shape</div>${opt(R.BTN_SHAPES, "btnShape", "five")}
        <div class="flabel" style="margin-top:10px">Size</div>${opt([{ id: "s", name: "Small" }, { id: "", name: "Medium" }, { id: "l", name: "Large" }], "btnSize", "three")}
      </div></details>
      <div class="list-head"><b>Your buttons</b><span class="muted">Drag ⠿ to reorder</span></div>
      <div id="btnList">${btns.map((b, i) => {
        const to = b.to || "", known = targets.some(([v]) => v === to);
        return `<div class="repeat" data-sort="${i}"><div class="repeat-head"><span class="grip" title="Drag to reorder">⠿</span><b>${esc(b.label || "New button")}</b><div class="tools">
            <button class="icon-btn" data-bdel="${i}" title="Delete">✕</button></div></div>
          <label class="field"><span>Text</span><input class="input" data-b="${i}:label" value="${esc(b.label)}" placeholder="Hire me" maxlength="40"></label>
          <label class="field"><span>Goes to</span><select class="input" data-bto="${i}">${targets.map(([v, l]) => `<option value="${esc(v)}" ${to === v ? "selected" : ""}>${esc(l)}</option>`).join("")}
            <option value="__url" ${!known ? "selected" : ""}>A web address or email…</option></select></label>
          ${!known ? `<label class="field"><input class="input" data-b="${i}:to" value="${esc(to)}" placeholder="https://… or you@email.com"></label>` : ""}
          <details class="ico-maker"${b.icon || b.emoji ? " open" : ""}><summary>${ic("sparkle")} Icon</summary>
            ${iconGrid(b, i)}
            <div class="row"><label class="field"><span>Icon color</span><div style="display:flex;gap:6px"><input type="color" data-bcol="${i}" value="${/^#[0-9a-f]{6}$/i.test(b.iconColor || "") ? b.iconColor : "#ffffff"}"><button class="btn sm ghost" data-bcol-reset="${i}">Auto</button></div></label></div>
            <div class="flabel">Icon position</div><div class="opt-grid three">${[["left", "Left"], ["right", "Right"], ["only", "Icon only"]].map(([v, l]) => `<button data-bf="${i}:iconPos:${v}" class="${(b.iconPos || "left") === v ? "on" : ""}">${l}</button>`).join("")}</div>
            <div class="flabel" style="margin-top:8px">Icon background</div><div class="opt-grid three">${[["none", "None"], ["circle", "Circle"], ["square", "Square"]].map(([v, l]) => `<button data-bf="${i}:iconBg:${v}" class="${(b.iconBg || "none") === v ? "on" : ""}">${l}</button>`).join("")}</div>
          </details>
          <label class="switch" style="font-weight:500;margin:10px 0"><input type="checkbox" data-bout="${i}" ${b.outline ? "checked" : ""}> Use the alternate look</label></div>`;
      }).join("")}</div>
      ${btns.length ? "" : `<p class="muted">No buttons yet. Try "Next page", "Hire me" or "Read my blog".</p>`}
      <div class="add-sec"><b>Quick add</b><div class="chips-row">${[["Hire me", "mailto", "mail"], ["Next page", "next", "arrow"], ["See my work", "page", "briefcase"], ["Download CV", "", "download"], ...(S.site.kind === "blog" ? [["About me", "about", "user"]] : []), ["Back to top", "top", ""], ["Custom", "", ""]].map(([l, to, ic]) => `<button class="chip" data-newbtn="${esc(l)}" data-to="${esc(to)}" data-ic="${ic}">+ ${esc(l)}</button>`).join("")}</div></div>`;
  }

  /** The icon being made in the icon maker (kept while the editor is open). */
  function maker() { if (!S.maker) S.maker = { layers: [{ shape: "circle", size: "l", pos: "c", rot: 0 }, { shape: "star", size: "s", pos: "c", rot: 0 }] }; return S.maker; }
  /** My icons: saved in this project and on this device, so they can be reused everywhere. */
  function myIcons() {
    let dev = []; try { dev = JSON.parse(localStorage.getItem("genius.myIcons") || "[]"); } catch (e) {}
    const all = [...((S.site && S.site.data.myIcons) || []), ...(Array.isArray(dev) ? dev : [])], seen = new Set();
    return all.filter((x) => x && Array.isArray(x.layers) && !seen.has(JSON.stringify(x)) && seen.add(JSON.stringify(x))).slice(0, 24);
  }
  /** Drag-and-drop reordering for a list (mouse and touch, via pointer events). onMove(from, to) changes the data. */
  function makeSortable(container, onMove) {
    if (!container) return;
    let drag = null;
    container.addEventListener("pointerdown", (e) => {
      const grip = e.target.closest(".grip"); if (!grip) return;
      const item = grip.closest("[data-sort]"); if (!item) return;
      e.preventDefault(); drag = { item, from: +item.dataset.sort };
      item.classList.add("dragging");
    });
    window.addEventListener("pointermove", (e) => {
      if (!drag || !container.isConnected) return;
      const items = $$("[data-sort]", container).filter((x) => x !== drag.item);
      const after = items.find((x) => { const r = x.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; });
      if (after) container.insertBefore(drag.item, after); else container.appendChild(drag.item);
    });
    const end = () => {
      if (!drag) return;
      const to = $$("[data-sort]", container).indexOf(drag.item);
      drag.item.classList.remove("dragging");
      const from = drag.from; drag = null;
      if (to !== from) onMove(from, to); else drawPanel();
    };
    window.addEventListener("pointerup", end); window.addEventListener("pointercancel", end);
  }
  const moveTo = (arr, from, to) => { const [x] = arr.splice(from, 1); arr.splice(to, 0, x); };

  function wireButtons(body) {
    const d = S.site.data, on = (sel, ev, fn) => $$(sel, body).forEach((el) => el.addEventListener(ev, (e) => fn(el, e)));
    const lay = () => (d.btnLayout = d.btnLayout || {});
    const place = (z) => { lay().place = z; siteChanged(); drawPanel(); toast(z ? "Buttons moved." : "Buttons are back under your name."); };
    // drag the token onto a zone (pointer events work for mouse and touch), or tap a zone
    on("[data-zone]", "click", (el) => place(el.dataset.zone));
    const token = $(".bz-token", body);
    if (token) {
      token.addEventListener("pointerdown", (e) => {
        e.preventDefault(); e.stopPropagation(); token.classList.add("dragging");
        const ghost = token.cloneNode(true); ghost.className = "bz-token bz-ghost"; document.body.appendChild(ghost);
        const at = (ev) => { ghost.style.left = ev.clientX + "px"; ghost.style.top = ev.clientY + "px";
          $$("[data-zone]", body).forEach((z) => { const r = z.getBoundingClientRect(); z.classList.toggle("hover", ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom); }); };
        at(e);
        const move = (ev) => at(ev);
        const up = (ev) => {
          window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); ghost.remove();
          const hit = $$("[data-zone]", body).find((z) => z.classList.contains("hover"));
          if (hit) place(hit.dataset.zone); else drawPanel();
        };
        window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
      });
    }
    on("[data-lay]", "click", (el) => { lay()[el.dataset.lay] = el.dataset.v; siteChanged(); $$(`[data-lay="${el.dataset.lay}"]`, body).forEach((x) => x.classList.toggle("on", x === el)); });
    makeSortable($("#btnList", body), (from, to) => { moveTo(d.buttons, from, to); siteChanged(); drawPanel(); });
    on("[data-newbtn]", "click", (el) => {
      d.buttons = d.buttons || [];
      let to = el.dataset.to;
      if (to === "mailto") to = d.email || "";
      else if (to === "page") to = (d.pages && d.pages[0]) ? "page:" + d.pages[0].slug : "";
      d.buttons.push({ label: el.dataset.newbtn === "Custom" ? "My button" : el.dataset.newbtn, to, icon: el.dataset.ic || "", iconPos: el.dataset.newbtn === "Next page" ? "right" : "left", outline: d.buttons.length > 0 });
      siteChanged(); drawPanel();
    });
    on("[data-b]", "input", (el) => { const [i, f] = el.dataset.b.split(":"); const b = d.buttons[+i]; b[f] = el.value; if (f === "emoji" && el.value) b.icon = "";
      if (f === "label") $(".repeat-head b", el.closest(".repeat")).textContent = el.value || "New button"; siteChanged("type"); });
    on("[data-bto]", "change", (el) => { const b = d.buttons[+el.dataset.bto]; b.to = el.value === "__url" ? "" : el.value; siteChanged(); drawPanel(); });
    on("[data-bout]", "change", (el) => { d.buttons[+el.dataset.bout].outline = el.checked; siteChanged(); });
    on("[data-bdel]", "click", (el) => { d.buttons.splice(+el.dataset.bdel, 1); siteChanged(); drawPanel(); });
    on("[data-bico]", "click", (el) => { const [i, k] = el.dataset.bico.split(":"); const b = d.buttons[+i]; b.icon = k; if (k) b.emoji = ""; else { b.emoji = ""; }
      siteChanged(); $$(`[data-bico^="${i}:"]`, body).forEach((x) => x.classList.toggle("on", x === el)); const em = $(`[data-b="${i}:emoji"]`, body); if (em) em.value = b.emoji; });
    on("[data-bf]", "click", (el) => { const [i, f, v] = el.dataset.bf.split(":"); d.buttons[+i][f] = v; siteChanged(); $$(`[data-bf^="${i}:${f}:"]`, body).forEach((x) => x.classList.toggle("on", x === el)); if (/^icon(Stroke|Corners|Fill)$/.test(f)) redrawKeepOpen(); });
    on("[data-bcol]", "input", (el) => { d.buttons[+el.dataset.bcol].iconColor = el.value; siteChanged("type"); });
    on("[data-bcol-reset]", "click", (el) => { d.buttons[+el.dataset.bcolReset].iconColor = ""; siteChanged(); });
    // icon library search and the icon maker
    const q = $("#icoQ", body); if (q) q.oninput = debounce(() => { S.icoQ = q.value; const pos = q.selectionStart; redrawKeepOpen(); const nq = $("#icoQ"); if (nq) { nq.focus(); nq.setSelectionRange(pos, pos); } }, 200);
    on("[data-bmy]", "click", (el) => { const [i, n] = el.dataset.bmy.split(":"); const b = d.buttons[+i]; b.icon = "my"; b.iconMy = clone(myIcons()[+n]); b.emoji = ""; siteChanged(); redrawKeepOpen(); });
    on("[data-mk]", "change", (el) => { const [n, k] = el.dataset.mk.split(":"); const mk = maker(); mk.layers[+n][k] = k === "rot" ? +el.value : el.value; S.makerOpen = true; redrawKeepOpen(); });
    on("[data-mkadd]", "click", () => { maker().layers.push({ shape: "dot", size: "m", pos: "c", rot: 0 }); S.makerOpen = true; redrawKeepOpen(); });
    on("[data-mkdel]", "click", (el) => { maker().layers.splice(+el.dataset.mkdel, 1); S.makerOpen = true; redrawKeepOpen(); });
    on("[data-mkuse]", "click", (el) => { const b = d.buttons[+el.dataset.mkuse]; b.icon = "my"; b.iconMy = clone(maker()); b.emoji = ""; siteChanged(); redrawKeepOpen(); toast("Your icon is on the button."); });
    on("[data-mksave]", "click", (el) => {
      const mk = clone(maker()), all = myIcons(); if (!all.some((x) => JSON.stringify(x) === JSON.stringify(mk))) all.unshift(mk);
      d.myIcons = all.slice(0, 24); try { localStorage.setItem("genius.myIcons", JSON.stringify(d.myIcons)); } catch (e) {}
      const b = d.buttons[+el.dataset.mksave]; b.icon = "my"; b.iconMy = mk; b.emoji = ""; siteChanged(); redrawKeepOpen(); toast("Saved to My icons. It's there in all your projects on this device.");
    });
  }

  /* ---------- QR codes for the live link ---------- */
  /** An SVG QR code. style: "square" | "dots" | "rounded"; the three corner "eyes" stay solid so phones read it easily. */
  function qrSvg(text, { color = "#111111", bg = "#ffffff", style = "square", size = 240 } = {}) {
    const q = window.qrcode(0, "M"); q.addData(text); q.make();
    const n = q.getModuleCount(), m = 4, cell = size / (n + m * 2);
    const eye = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
    let dots = "";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if (!q.isDark(r, c)) continue;
      const x = (c + m) * cell, y = (r + m) * cell;
      if (style === "dots" && !eye(r, c)) dots += `<circle cx="${(x + cell / 2).toFixed(2)}" cy="${(y + cell / 2).toFixed(2)}" r="${(cell * 0.52).toFixed(2)}"/>`;
      else if (style === "rounded" && !eye(r, c)) dots += `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${cell.toFixed(2)}" height="${cell.toFixed(2)}" rx="${(cell * 0.32).toFixed(2)}"/>`;
      else dots += `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${(cell + 0.3).toFixed(2)}" height="${(cell + 0.3).toFixed(2)}"/>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="QR code"><rect width="100%" height="100%" fill="${bg}" rx="${style === "square" ? 0 : 12}"/><g fill="${color}">${dots}</g></svg>`;
  }
  function qrBox() {
    const s = S.site, q = s.data.qr || {};
    if (!s.published) return "";
    const color = /^#[0-9a-f]{6}$/i.test(q.color || "") ? q.color : "#111111";
    return `<details class="sec" open><summary>QR code</summary><div class="sec-body">
      <p class="muted" style="margin:0 0 10px;font-size:13px">Put it on a printed resume, a business card or a poster. Phones open your site when they scan it.</p>
      <div class="qr-wrap" id="qrPrev">${qrSvg(liveUrl(s.slug), { color, style: q.style || "square" })}</div>
      <div class="flabel" style="margin-top:10px">Style</div>
      <div class="opt-grid three">${[["square", "Classic"], ["rounded", "Rounded"], ["dots", "Dots"]].map(([v, l]) => `<button data-qrs="${v}" class="${(q.style || "square") === v ? "on" : ""}">${l}</button>`).join("")}</div>
      <div class="flabel" style="margin-top:10px">Color</div>
      <div class="colors">${["#111111", s.data.accent || "", "#1f3a5f", "#6d28d9", "#be123c", "#0f766e"].filter((c, i, a) => /^#[0-9a-f]{6}$/i.test(c) && a.indexOf(c) === i).map((c) => `<button data-qrc="${c}" class="${color === c ? "on" : ""}" style="background:${c}"></button>`).join("")}
        <input type="color" id="qrPick" value="${color}" title="Pick any color"></div>
      <p class="muted" style="font-size:12px;margin:8px 0 0">Dark colors scan best.</p>
      <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><button class="btn sm primary" id="qrPng">${ic("download")} Download PNG</button><button class="btn sm" id="qrSvgBtn">${ic("download")} SVG</button></div>
    </div></details>`;
  }
  function wireQr(body) {
    const s = S.site;
    if (!$("#qrPrev", body)) return;
    const q = () => (s.data.qr = s.data.qr || {});
    const redraw = () => { const c = /^#[0-9a-f]{6}$/i.test(q().color || "") ? q().color : "#111111"; $("#qrPrev", body).innerHTML = qrSvg(liveUrl(s.slug), { color: c, style: q().style || "square" }); };
    $$("[data-qrs]", body).forEach((b) => b.onclick = () => { q().style = b.dataset.qrs; siteChanged(); $$("[data-qrs]", body).forEach((x) => x.classList.toggle("on", x === b)); redraw(); });
    $$("[data-qrc]", body).forEach((b) => b.onclick = () => { q().color = b.dataset.qrc; siteChanged(); $$("[data-qrc]", body).forEach((x) => x.classList.toggle("on", x === b)); redraw(); });
    $("#qrPick", body).oninput = (e) => { q().color = e.target.value; siteChanged("type"); redraw(); };
    const svgText = () => { const c = /^#[0-9a-f]{6}$/i.test(q().color || "") ? q().color : "#111111"; return qrSvg(liveUrl(s.slug), { color: c, style: q().style || "square", size: 1024 }); };
    const save = (url, name) => { const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); };
    const name = (R.slugify(s.title) || s.slug) + "-qr";
    $("#qrSvgBtn", body).onclick = () => { const u = URL.createObjectURL(new Blob([svgText()], { type: "image/svg+xml" })); save(u, name + ".svg"); setTimeout(() => URL.revokeObjectURL(u), 2000); };
    $("#qrPng", body).onclick = () => {
      const img = new Image(), u = URL.createObjectURL(new Blob([svgText()], { type: "image/svg+xml" }));
      img.onload = () => { const c = document.createElement("canvas"); c.width = c.height = 1024; const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 1024, 1024); g.drawImage(img, 0, 0, 1024, 1024); URL.revokeObjectURL(u); save(c.toDataURL("image/png"), name + ".png"); toast("QR code downloaded."); };
      img.src = u;
    };
  }

  /* ---------- portability: backups, link-preview tags, whole-site .zip ---------- */
  function siteImage(site, posts) {
    const d = site.data || {}, ok = (u) => { const x = R.safeImg(u); return x && /^https:/.test(x) ? x : ""; };
    return (!R.privateSet(d).has("photo") && ok(d.photo)) || ok((d.style || {}).bgImage) || ok(((posts || []).find((p) => p.published && p.cover_url) || {}).cover_url) || "";
  }
  /** Open Graph + Twitter tags so shared links show a title, description and picture. */
  function ogHead(r, url, image) {
    const m = (k, v, attr = "property") => v ? `<meta ${attr}="${k}" content="${esc(v)}">` : "";
    return "\n" + [m("og:type", "website"), m("og:title", r.title), m("og:description", r.description), m("og:url", url), m("og:image", image),
      m("twitter:card", image ? "summary_large_image" : "summary", "name"), m("twitter:title", r.title, "name"), m("twitter:description", r.description, "name"), m("twitter:image", image, "name")].join("");
  }
  function saveBlob(blob, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); }
  const fileName = (s) => R.slugify(s.title || s.kind, 50) || s.kind;
  function downloadBackup(site, posts) {
    const b = { app: "resume-blog-genius", version: 1, saved: new Date().toISOString(), kind: site.kind, template: site.template, title: site.title || "", data: site.data || {},
      posts: (posts || []).map((p) => ({ title: p.title, slug: p.slug, excerpt: p.excerpt, body: p.body, cover_url: p.cover_url, published: !!p.published, published_at: p.published_at || null })) };
    saveBlob(new Blob([JSON.stringify(b, null, 2)], { type: "application/json" }), `${fileName(site)}-backup-${new Date().toISOString().slice(0, 10)}.json`);
    toast("Backup saved. Open it any time from My projects.");
  }
  async function importBackup(text) {
    let b; try { b = JSON.parse(text); } catch (e) { throw new Error("it isn't a backup file"); }
    if (!b || b.app !== "resume-blog-genius" || !["resume", "blog"].includes(b.kind) || typeof b.data !== "object" || Array.isArray(b.data)) throw new Error("it isn't a Resume & Blog Genius backup");
    const tpls = b.kind === "resume" ? R.RESUME_TEMPLATES : R.BLOG_TEMPLATES;
    const template = tpls.some((t) => t.id === b.template) ? b.template : tpls[0].id;
    let row, error;
    for (let i = 0; i < 4; i++) {
      ({ data: row, error } = await sb.from("genius_sites").insert({ kind: b.kind, template, data: b.data, title: String(b.title || "Imported").slice(0, 120), slug: randomSlug(b.title || b.kind) }).select("id").single());
      if (!error || error.code !== "23505") break;
    }
    if (error) throw error;
    if (b.kind === "blog" && Array.isArray(b.posts) && b.posts.length) {
      const seen = new Set();
      const rows = b.posts.slice(0, 500).map((p, i) => {
        let slug = R.slugify(p.slug || p.title || "post-" + (i + 1), 80) || "post-" + (i + 1); while (seen.has(slug)) slug = (slug.slice(0, 74) + "-" + i); seen.add(slug);
        return { site_id: row.id, title: String(p.title || "").slice(0, 200), slug, excerpt: String(p.excerpt || "").slice(0, 400), body: String(p.body || "").slice(0, 100000), cover_url: String(p.cover_url || "").slice(0, 500), published: false };
      });
      const r = await sb.from("genius_posts").insert(rows);
      if (r.error) toast("The posts couldn't all be copied: " + why(r.error));
    }
    return row.id;
  }
  /* A tiny .zip writer (files stored as-is, no compression), enough for a folder of web pages. */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
  function makeZip(files) {
    const enc = new TextEncoder(), parts = [], central = []; let offset = 0;
    const now = new Date(), dt = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xffff, dd = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xffff;
    for (const f of files) {
      const name = enc.encode(f.name), data = typeof f.data === "string" ? enc.encode(f.data) : f.data, crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, dt, true); h.setUint16(12, dd, true);
      h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), name, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, dt, true); c.setUint16(14, dd, true);
      c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, offset, true);
      central.push(new Uint8Array(c.buffer), name);
      offset += 30 + name.length + data.length;
    }
    const size = central.reduce((n, x) => n + x.length, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, offset, true);
    return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: "application/zip" });
  }
  /** Every page of the site as plain HTML files that link to each other. Works on any web host. */
  function staticSiteFiles(site, posts) {
    const d = site.data || {}, pub = sortPosts((posts || []).filter((p) => p.published));
    const file = (t) => !t || t === "home" ? "index.html" : t.startsWith("page:") ? "page-" + t.slice(5) + ".html" : t.startsWith("post:") ? "post-" + t.slice(5) + ".html" : t + ".html";
    const views = ["home"].concat((d.pages || []).filter((x) => x.title && x.slug).map((x) => "page:" + x.slug));
    if (site.kind === "blog") { views.push("about"); pub.forEach((p) => views.push("post:" + p.slug)); }
    const blog = site.kind === "resume" && S.site && S.site.id === site.id && d.blogLink && S.linkedBlog ? blogOpts() : null;
    if (blog) views.push("blog");
    const img = siteImage(site, pub), base = site.published ? liveUrl(site.slug) : "";
    const files = views.map((v) => {
      const o = { view: v, link: (t) => file(t) };
      if (blog) o.blog = blog;
      const r = site.kind === "resume" ? R.renderResume(d, site.template, o) : R.renderBlog(d, site.template, pub, o);
      return { name: file(v), data: R.toDocument(r, ogHead(r, base, img)) };
    });
    files.push({ name: "README.txt", data: `${site.title || "My site"}\n\nThis folder is your whole website, made with Resume & Blog Genius.\nOpen index.html to see it. To put it online, upload every file in this folder to any web host,\nfor example GitHub Pages (a new repository, then Settings > Pages) or Netlify (drag the folder onto app.netlify.com/drop).\n\nPictures you uploaded stay hosted on Resume & Blog Genius, so keep them in My pictures.\nSaved ${new Date().toLocaleString()}.\n` });
    return files;
  }
  function downloadZip(site, posts) {
    const files = staticSiteFiles(site, posts);
    saveBlob(makeZip(files), fileName(site) + "-website.zip");
    toast(`Downloaded ${files.length - 1} page${files.length > 2 ? "s" : ""}. Unzip and open index.html.`);
  }

  /* ---------- writing modes: focus, starters, review ---------- */
  const STARTERS = [
    { id: "story", name: "Story", hint: "Something that happened to you", body: "## The moment\n\nSet the scene. Where were you, and what happened?\n\n## What changed\n\nWhat surprised you, or what did you decide?\n\n## What I learned\n\nOne idea the reader can take with them.\n" },
    { id: "howto", name: "How-to", hint: "Teach something step by step", body: "Why this is worth learning, in one or two sentences.\n\n## What you need\n\n- Item one\n- Item two\n\n## Steps\n\n1. First step\n2. Second step\n3. Third step\n\n## Tips\n\nOne mistake to avoid, and one trick that helps.\n" },
    { id: "list", name: "List", hint: "Top picks, ideas or reasons", body: "A one-line promise: what the reader gets from this list.\n\n## 1. First pick\n\nWhy it made the list.\n\n## 2. Second pick\n\nWhy it made the list.\n\n## 3. Third pick\n\nWhy it made the list.\n\n## Which one would you choose?\n" },
    { id: "review", name: "Review", hint: "A product, place, book or game", body: "**In one sentence:** your verdict.\n\n## What I liked\n\n- \n\n## What could be better\n\n- \n\n## Who it's for\n\n## Score\n\n4 out of 5\n" },
    { id: "reflect", name: "Reflection", hint: "Thoughts about a week, a year or a goal", body: "## Where I started\n\n## What went well\n\n## What was hard\n\n## What's next\n" },
  ];
  function writeStats(ta) {
    const el = $("#wCount"); if (!el) return;
    const r = window.GeniusCheck.proof(ta.value);
    el.textContent = r.stats.words ? `${r.stats.words.toLocaleString()} words · ${ta.value.length.toLocaleString()} characters · ${r.stats.minutes} min read · ${r.stats.level}` : "";
    if (S.proofOpen) drawProof(ta);
  }
  function drawProof(ta) {
    const box = $("#proofBox"); if (!box) return;
    const r = window.GeniusCheck.proof(ta.value);
    box.innerHTML = `<div class="proof-head"><b>Review</b><span>${r.stats.words ? `Readability: ${esc(r.stats.level)} (${r.stats.ease})` : "Write something first."}</span></div>` +
      (r.issues.length ? `<ul class="proof-list">${r.issues.map((x, i) => `<li class="${x.kind}"><button type="button" data-pf="${i}">${esc(x.msg)}</button></li>`).join("")}</ul>`
        : r.stats.words ? `<p class="proof-ok">✓ Nothing to fix. Nice writing! Your browser's spell checker underlines any typos in red.</p>` : "");
    $$("[data-pf]", box).forEach((b) => b.onclick = () => {
      const x = r.issues[+b.dataset.pf]; if (!x.find) return;
      const i = ta.value.indexOf(x.find.trim()); if (i < 0) return;
      ta.focus(); ta.setSelectionRange(i, i + x.find.trim().length);
    });
  }
  function wireWriting(ta, p) {
    writeStats(ta);
    ta.addEventListener("paste", (e) => {
      const t = (e.clipboardData || window.clipboardData).getData("text"); if (!t) return;
      const c = window.GeniusCheck.cleanPaste(t); if (c === t) return;
      e.preventDefault(); const a = ta.selectionStart, b = ta.selectionEnd;
      ta.value = ta.value.slice(0, a) + c + ta.value.slice(b); ta.setSelectionRange(a + c.length, a + c.length);
      p.body = ta.value; postChanged(p); writeStats(ta); toast("Cleaned up the pasted text (bullets, odd spaces, extra blank lines).");
    });
    $$("[data-wm]").forEach((b) => b.onclick = () => {
      const m = b.dataset.wm;
      if (m === "review") { S.proofOpen = !S.proofOpen; b.classList.toggle("on", S.proofOpen); $("#proofBox").hidden = !S.proofOpen; if (S.proofOpen) drawProof(ta); }
      if (m === "starter") {
        const md = modal(`<h2>Start from a structure</h2><p class="sub">Pick a shape for your post. You fill in the words.</p>
          <div class="starters">${STARTERS.map((x) => `<button data-starter="${x.id}"><b>${esc(x.name)}</b><span>${esc(x.hint)}</span></button>`).join("")}</div>
          <div class="foot"><button class="btn" data-close>Cancel</button></div>`);
        $$("[data-starter]", md.el).forEach((x) => x.onclick = () => {
          const st = STARTERS.find((y) => y.id === x.dataset.starter);
          ta.value = ta.value.trim() ? ta.value.replace(/\s*$/, "\n\n") + st.body : st.body;
          p.body = ta.value; postChanged(p); writeStats(ta); md.close(); ta.focus(); toast("Structure added. Swap the example lines for your own words.");
        });
      }
      if (m === "focus") openFocus(ta, p);
      if (m === "ideas") ideasModal(ta, p);
      if (m === "fx") fxModal(ta, p);
    });
  }
  /* Optional AI rewrite through Puter (user-pays: each writer uses their own free Puter allowance).
     The script loads only when someone presses the button. */
  let puterLoading;
  function loadPuter() {
    if (window.puter) return Promise.resolve();
    return puterLoading || (puterLoading = new Promise((res, rej) => {
      const sc = document.createElement("script"); sc.src = "https://js.puter.com/v2/";
      sc.onload = () => { try { window.puter.quiet = true; } catch (e) { } res(); };
      sc.onerror = () => { puterLoading = null; rej(new Error("load")); }; document.head.appendChild(sc);
    }));
  }
  const PUTER_MODELS = ["google/gemini-3.5-flash", "google/gemini-2.5-flash"];
  async function puterParagraph(notes, tone, title) {
    await loadPuter();
    if (!(await window.puter.auth.isSignedIn())) {
      try { await window.puter.auth.signIn(); } catch (e) { throw { code: "sign_in" }; }
      if (!(await window.puter.auth.isSignedIn())) throw { code: "sign_in" };
    }
    const voice = { friendly: "warm and friendly", pro: "clear and professional", excited: "upbeat and excited" }[tone] || "friendly";
    const prompt = `Turn these rough notes into one ${voice} paragraph for a personal blog${title ? ` post titled "${title}"` : ""}. Write in the first person, keep every fact, add nothing made up, use plain everyday words, and keep it under 120 words. Reply with the paragraph only.\n\nNotes:\n${notes}`;
    let last;
    for (const model of PUTER_MODELS) {
      try {
        const r = await window.puter.ai.chat(prompt, { model });
        const c = r && r.message && r.message.content;
        const t = typeof r === "string" ? r : typeof c === "string" ? c : Array.isArray(c) ? c.map((x) => (x && x.text) || "").join("") : (r && r.text) || "";
        if (t.trim()) return t.trim().replace(/^["“]|["”]$/g, "");
      } catch (e) { last = e; }
    }
    throw last || new Error("empty");
  }
  function ideasModal(ta, p) {
    let tone = "friendly", seed = 0;
    const md = modal(`<h2>${ic("bulb")} Ideas → paragraph</h2><p class="sub">Jot your ideas, one per line. Half sentences are fine. We'll turn them into a paragraph you can edit.</p>
      <textarea class="input" id="idIn" rows="5" placeholder="went to the night market\ntried 6 kinds of street food\nthe isaw was the best\nim going back next week"></textarea>
      <div class="seg sm" style="margin:10px 0">${[["friendly", "Friendly"], ["pro", "Professional"], ["excited", "Excited"]].map(([v, l]) => `<button data-tone="${v}" class="${v === tone ? "on" : ""}">${l}</button>`).join("")}</div>
      <div class="id-out" id="idOut"><span class="muted">Your paragraph shows up here as you type.</span></div>
      <div class="id-ai"><button class="btn sm" id="idAi">${ic("sparkle")} Smarter AI (Puter)</button><span class="muted">Optional. Needs a free Puter account; your notes go to Puter's AI to be rewritten. <a href="https://docs.puter.com/user-pays-model/" target="_blank" rel="noopener">How it works</a></span></div>
      <div class="foot"><button class="btn" data-close>Cancel</button><button class="btn" id="idAgain" title="Try different linking words">${ic("shuffle")} Mix it up</button><button class="btn primary" id="idAdd" disabled>Add to my post</button></div>`);
    const inp = $("#idIn", md.el), outEl = $("#idOut", md.el), add = $("#idAdd", md.el);
    const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd); if (sel.trim()) inp.value = sel;
    let result = "";
    const run = () => { result = window.GeniusCheck.ideasToParagraph(inp.value, tone, seed); outEl.textContent = result || "Your paragraph shows up here as you type."; outEl.classList.toggle("muted", !result); add.disabled = !result; };
    inp.oninput = run; setTimeout(() => inp.focus(), 30);
    $$("[data-tone]", md.el).forEach((b) => b.onclick = () => { tone = b.dataset.tone; $$("[data-tone]", md.el).forEach((x) => x.classList.toggle("on", x === b)); run(); });
    $("#idAgain", md.el).onclick = () => { seed++; run(); };
    $("#idAi", md.el).onclick = async (e) => {
      const btn = e.currentTarget, notes = inp.value.trim();
      if (!notes) { inp.focus(); return toast("Jot a few ideas first."); }
      btn.disabled = true; btn.textContent = "Writing…";
      try {
        result = await puterParagraph(notes, tone, p.title);
        outEl.textContent = result; outEl.classList.remove("muted"); add.disabled = !result;
      } catch (ex) { toast(ex && ex.code === "sign_in" ? "Sign in to Puter to use the smarter AI. The built-in helper still works without it." : "The smarter AI didn't answer. The built-in helper still works."); }
      btn.disabled = false; btn.textContent = "Smarter AI (Puter)";
    };
    add.onclick = () => {
      const a = ta.selectionStart, b = ta.selectionEnd, hasSel = sel.trim() && ta.value.slice(a, b) === sel;
      ta.value = hasSel ? ta.value.slice(0, a) + result + ta.value.slice(b) : (ta.value.trim() ? ta.value.replace(/\s*$/, "\n\n") + result : result);
      p.body = ta.value; postChanged(p); writeStats(ta); md.close(); toast("Paragraph added. Make it sound like you!");
    };
    run();
  }
  function openFocus(ta, p) {
    const ov = document.createElement("div"); ov.className = "focus-mode";
    ov.innerHTML = `<div class="focus-top"><span id="fmCount"></span><button class="btn sm" id="fmExit">Done (Esc)</button></div>
      <input class="focus-title" id="fmTitle" placeholder="Title" value="${esc(p.title || "")}"><textarea class="focus-text" id="fmText" spellcheck="true" placeholder="Just write. Everything saves as you go."></textarea>`;
    document.body.appendChild(ov);
    const t = $("#fmText", ov), ti = $("#fmTitle", ov); t.value = ta.value;
    const count = () => { const r = window.GeniusCheck.proof(t.value); $("#fmCount", ov).textContent = `${r.stats.words} words · ${r.stats.minutes} min read`; };
    count(); t.focus(); t.setSelectionRange(t.value.length, t.value.length);
    t.oninput = () => { p.body = t.value; postChanged(p); count(); };
    ti.oninput = () => { p.title = ti.value; postChanged(p); };
    const close = () => { ov.remove(); document.removeEventListener("keydown", esc_); drawPanel(); };
    const esc_ = (e) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", esc_); $("#fmExit", ov).onclick = close;
  }

  /* ---------- sound: click effects for everyone, music for blogs ---------- */
  function soundPanel() {
    const G = window.GeniusSound, d = S.site.data, sd = d.sound || {}, playing = G.playing();
    return `<details class="sec" open><summary>Click sounds</summary><div class="sec-body">
        <div class="snd-grid">${[{ id: "", name: "None" }].concat(G.FX).map((x) => `<div class="snd${(sd.fx || "") === x.id ? " on" : ""}"><button class="snd-use" data-fx="${x.id}">${esc(x.name)}</button>${x.id ? `<button class="snd-play" data-fxplay="${x.id}" title="Listen">▶</button>` : ""}</div>`).join("")}</div>
        ${sd.fx ? `<div class="seg sm" style="margin-top:10px">${[["", "Buttons only"], ["links", "Buttons and links"]].map(([v, l]) => `<button data-fxon="${v}" class="${(sd.fxOn || "") === v ? "on" : ""}">${l}</button>`).join("")}</div>` : ""}
      </div></details>
      ${S.site.kind === "blog" ? `<details class="sec" open><summary>Background music</summary><div class="sec-body">
        <p class="muted" style="font-size:12.5px;margin:0 0 8px">Original music made right in the browser, free to use. Readers press ♪ to start it; it never plays by itself.</p>
        <div class="trk-list">${[{ id: "", name: "No music", mood: "Quiet is nice too" }].concat(G.MUSIC).map((x) => `<div class="trk${(sd.music || "") === x.id ? " on" : ""}">
          <button class="trk-use" data-music="${x.id}"><b>${esc(x.name)}</b><span>${esc(x.mood)}</span></button>
          ${x.id ? `<button class="snd-play" data-mplay="${x.id}" title="${playing === x.id ? "Stop" : "Listen"}">${playing === x.id ? "■" : "▶"}</button>` : ""}</div>`).join("")}</div>
        ${sd.music ? `<label class="field" style="margin-top:10px"><span>Volume</span><input type="range" id="mVol" min="0.1" max="1" step="0.05" value="${sd.vol == null ? 0.6 : sd.vol}"></label>` : ""}
      </div></details>` : `<p class="muted snd-note">${ic("music")} Background music is for blogs, so a recruiter opening your resume in a quiet office doesn't get a surprise concert.</p>`}
      <p class="muted snd-note">Sounds play on your live site. The downloaded .zip stays silent.</p>`;
  }
  function wireSound(body) {
    const G = window.GeniusSound, d = S.site.data, sd = () => (d.sound = d.sound || {});
    $$("[data-fx]", body).forEach((b) => b.onclick = () => { if (b.dataset.fx) { sd().fx = b.dataset.fx; G.playFx(b.dataset.fx); } else delete sd().fx; siteChanged(); drawPanel(); });
    $$("[data-fxplay]", body).forEach((b) => b.onclick = () => G.playFx(b.dataset.fxplay));
    $$("[data-fxon]", body).forEach((b) => b.onclick = () => { sd().fxOn = b.dataset.fxon; siteChanged(); drawPanel(); });
    $$("[data-music]", body).forEach((b) => b.onclick = () => { if (b.dataset.music) sd().music = b.dataset.music; else { delete sd().music; G.stopMusic(); } siteChanged(); drawPanel(); });
    $$("[data-mplay]", body).forEach((b) => b.onclick = () => { if (G.playing() === b.dataset.mplay) G.stopMusic(); else G.startMusic(b.dataset.mplay, sd().vol); drawPanel(); });
    const v = $("#mVol", body); if (v) v.oninput = () => { sd().vol = +v.value; G.setVolume(+v.value); siteChanged("type"); };
  }

  /* ---------- graphics: backgrounds, stickers, my pictures ---------- */
  const BUCKET = "genius-media";
  const kb = (n) => n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB";
  /** The smart image optimizer: shrinks big pictures before they are uploaded. */
  function optimizeImage(file, max = 1600) {
    return new Promise((res, rej) => {
      if (!file || !/^image\/(jpeg|png|webp|gif)$/.test(file.type)) return rej(new Error("Please pick a JPG, PNG, WebP or GIF picture."));
      if (file.type === "image/gif") return file.size <= 2097152 ? res({ blob: file, type: file.type, before: file.size, after: file.size }) : rej(new Error("That GIF is over 2 MB. Try a smaller one."));
      const img = new Image(), url = URL.createObjectURL(file);
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("That picture couldn't be opened.")); };
      img.onload = () => {
        URL.revokeObjectURL(url);
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        const tryType = (type, q) => new Promise((r) => c.toBlob((b) => r(b && b.type === type ? b : null), type, q));
        (async () => {
          let b = await tryType("image/webp", 0.82);
          if (!b) { const g = c.getContext("2d"); g.globalCompositeOperation = "destination-over"; g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); b = await tryType("image/jpeg", 0.85); }
          if (b && b.size > 1900000) b = (await tryType(b.type, 0.6)) || b;
          if (!b) return rej(new Error("That picture couldn't be processed."));
          if (k === 1 && file.size <= b.size && file.size <= 2097152) return res({ blob: file, type: file.type, before: file.size, after: file.size });
          res({ blob: b, type: b.type, before: file.size, after: b.size });
        })();
      };
      img.src = url;
    });
  }
  const picUrl = (path) => sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  async function loadPics() {
    const { data, error } = await sb.storage.from(BUCKET).list(S.user.id, { limit: 200, sortBy: { column: "created_at", order: "desc" } });
    S.picsErr = error ? why(error) : "";
    S.pics = (data || []).filter((f) => f.name && !f.name.startsWith(".")).map((f) => ({ path: S.user.id + "/" + f.name, url: picUrl(S.user.id + "/" + f.name), size: f.metadata && f.metadata.size }));
    return S.pics;
  }
  async function uploadPictures(files) {
    const out = [];
    for (const file of files) {
      try {
        const o = await optimizeImage(file);
        const ext = { "image/webp": "webp", "image/png": "png", "image/gif": "gif" }[o.type] || "jpg";
        const path = `${S.user.id}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error } = await sb.storage.from(BUCKET).upload(path, o.blob, { contentType: o.type, cacheControl: "31536000", upsert: false });
        if (error) throw new Error(why(error));
        const pic = { path, url: picUrl(path), size: o.after };
        if (S.pics) S.pics.unshift(pic);
        out.push(pic);
        toast(o.after < o.before * 0.8 ? `Optimized: ${kb(o.before)} → ${kb(o.after)}, same look, faster pages.` : "Picture added.");
      } catch (e) { toast((file.name ? file.name + ": " : "") + e.message); }
    }
    return out;
  }
  function picsGrid(pics, pickMode) {
    if (!pics.length) return `<p class="muted pics-empty">No pictures yet. Upload one and it lives here for all your projects.</p>`;
    return `<div class="pics">${pics.map((x, i) => `<div class="pic"><img src="${esc(x.url)}" alt="" loading="lazy">
      ${pickMode ? `<button class="pic-pick" data-pick="${i}" title="Use this picture"></button>`
      : `<div class="pic-act"><button data-pbg="${i}" title="Use as background">${ic("image")}</button><button data-pstk="${i}" title="Add to the page as a sticker">${ic("sparkle")}</button><button data-plink="${i}" title="Copy the link">${ic("link")}</button><button data-pdel="${i}" title="Delete">${ic("trash")}</button></div>`}</div>`).join("")}</div>`;
  }
  /** Modal for choosing a picture (for posts, pages and covers). Resolves with a URL or null. */
  function pickPicture() {
    return new Promise((res) => {
      let done = false;
      const m = modal(`<h2>Add a picture</h2><p class="sub">Pick one of your pictures or upload a new one. Big pictures are shrunk automatically.</p>
        <label class="btn primary pick-up">${ic("upload")} Upload<input type="file" accept="image/*" multiple hidden id="pkFile"></label>
        <div id="pkGrid"><p class="muted">Loading your pictures…</p></div>
        <details class="sec" style="margin-top:12px"><summary>Or paste a link</summary><div class="sec-body pick-row"><input class="input" id="pkUrl" placeholder="https://…/picture.jpg"><button class="btn" id="pkUse">Use link</button></div></details>
        <div class="foot"><button class="btn" data-close>Cancel</button></div>`, { onClose: () => { if (!done) res(null); } });
      const finish = (u) => { done = true; m.close(); res(u); };
      const draw = () => { $("#pkGrid", m.el).innerHTML = picsGrid(S.pics || [], true) + (S.picsErr ? `<p class="muted">${esc(S.picsErr)}</p>` : "");
        $$("[data-pick]", m.el).forEach((b) => b.onclick = () => finish(S.pics[+b.dataset.pick].url)); };
      (S.pics ? Promise.resolve() : loadPics()).then(draw);
      $("#pkFile", m.el).onchange = async (e) => { const up = await uploadPictures([...e.target.files]); if (up.length) finish(up[0].url); };
      $("#pkUse", m.el).onclick = () => { const u = R.safeImg($("#pkUrl", m.el).value); if (!u) return toast("That doesn't look like a picture link."); finish(u); };
    });
  }
  function graphicsPanel() {
    const d = S.site.data, st = d.style || {}, tpls = S.site.kind === "resume" ? R.RESUME_TEMPLATES : R.BLOG_TEMPLATES;
    const a = /^#[0-9a-f]{6}$/i.test(d.accent || "") ? d.accent : (tpls.find((t) => t.id === S.site.template) || {}).accent || "#7c3aed";
    const stk = d.stickers || [], sel = stk[S.stkSel];
    const bgImg = R.safeImg(st.bgImage);
    if (!S.pics && !S.picsLoading) { S.picsLoading = true; loadPics().then(() => { S.picsLoading = false; if (S.tab === "graphics") drawPanel(); }); }
    return `<details class="sec" open><summary>Background</summary><div class="sec-body">
        <div class="bg-grid">${R.BG_PATTERNS.map((x) => `<button data-bgp="${x.id}" class="${!bgImg && (st.bgPattern || "") === x.id ? "on" : ""}" title="${esc(x.name)}"><i style="${x.css ? esc(x.css(a)) : ""}"></i><span>${esc(x.name)}</span></button>`).join("")}</div>
        ${bgImg ? `<div class="bg-own"><img src="${esc(bgImg)}" alt=""><div><b>Your picture is the background</b>
          <div class="seg sm">${[["", "Fill"], ["tile", "Repeat"]].map(([v, l]) => `<button data-bgfit="${v}" class="${(st.bgFit || "") === v ? "on" : ""}">${l}</button>`).join("")}</div>
          <label class="field"><span>Soften it so text stays readable</span><input type="range" id="bgDim" min="0" max="0.8" step="0.05" value="${+st.bgDim || 0}"></label>
          <button class="btn sm ghost" id="bgClear">Remove picture</button></div></div>`
        : `<p class="muted" style="font-size:12.5px;margin:8px 0 0">Want your own picture as the background? Upload it under My pictures and tap its picture button.</p>`}
      </div></details>
      <details class="sec" open><summary>Pattern shapes</summary><div class="sec-body">
        <p class="muted" style="font-size:12.5px;margin:0 0 8px">Plain shapes filled with stripes, dots, cloth and more. Tap one to add it, then pick its pattern and colors.</p>
        <div class="stk-grid shp-grid">${R.SHAPE_FORMS.map((x, n) => `<button data-addshp="${x.id}" title="${esc(x.name)}">${R.shapeSvg({ shape: x.id, pat: R.SHAPE_PATTERNS[(n % 10) + 1].id, ps: 10, c1: R.SHAPE_PALETTES[n % 8][0], c2: R.SHAPE_PALETTES[n % 8][1], c3: R.SHAPE_PALETTES[n % 8][2] }, "pk" + n)}</button>`).join("")}</div>
      </div></details>
      ${S.site.kind === "blog" ? widgetSection() : ""}
      <details class="sec" open><summary>Stickers</summary><div class="sec-body">
        <div class="stk-grid">${R.STICKERS.map((x) => `<button data-addstk="${x.id}" title="${esc(x.name)}" style="color:${esc(a)}">${R.stickerSvg(x.id)}</button>`).join("")}</div>
        ${stk.length ? `<p class="muted" style="font-size:12.5px;margin:10px 0 6px">Tap a sticker on the preview to pick it, then drag it anywhere.</p>
          <div class="stk-list">${stk.map((k, i) => `<button data-selstk="${i}" class="${S.stkSel === i ? "on" : ""}" title="${k.w ? ({ sub: "Subscribe box", ad: "Ad spot", tip: "Support me" })[k.w] : "Sticker " + (i + 1)}" style="color:${esc(k.color || a)}">${k.w ? ic(({ sub: "mail", ad: "megaphone", tip: "heart" })[k.w]) : k.shape ? R.shapeSvg(k, "pl" + i) : k.img ? `<img src="${esc(R.safeImg(k.img) || "")}" alt="">` : R.stickerSvg(k.g)}</button>`).join("")}</div>` : ""}
        ${sel && sel.w ? widgetEditor(sel) : sel ? `<div class="stk-edit">
          <label class="field"><span>Size</span><input type="range" data-stkv="size" min="20" max="320" value="${+sel.size || 72}"></label>
          <label class="field"><span>Turn</span><input type="range" data-stkv="rot" min="-180" max="180" value="${+sel.rot || 0}"></label>
          <label class="field"><span>See-through</span><input type="range" data-stkv="op" min="0.15" max="1" step="0.05" value="${sel.op == null ? 1 : +sel.op}"></label>
          ${sel.shape ? shapeEditor(sel) : ""}
          ${sel.img || sel.shape ? "" : `<div class="flabel">Color</div><div class="sw-row">${R.STICKER_COLORS.map((c) => `<button data-stkc="${c}" class="sw${(sel.color || "") === c ? " on" : ""}" style="background:${c || a}" title="${c ? c : "Main color"}">${c ? "" : "★"}</button>`).join("")}</div>`}
          <div class="flabel">Nudge <small class="muted">(or use the arrow keys, Shift for bigger steps)</small></div>
          <div class="nudge">${[["up", "↑"], ["left", "←"], ["down", "↓"], ["right", "→"]].map(([d, l]) => `<button class="icon-btn" data-nudge="${d}" title="Move ${d}">${l}</button>`).join("")}</div>
          <div class="flabel">When tapped, go to</div><div class="stk-link"><button class="btn sm" id="stkLink">${ic("link")} ${esc(sel.to ? linkName(sel.to) : "Add a link")}</button>${sel.to ? `<button class="btn sm ghost" id="stkUnlink">Remove</button>` : ""}</div>
          <label class="field"><span>Describe it (for screen readers)</span><input class="input" id="stkAlt" value="${esc(sel.alt || "")}" placeholder="My portfolio" maxlength="60"></label>
          <div class="stk-btns"><button class="btn sm" id="stkDup">⧉ Copy</button><button class="btn sm" id="stkFront">${ic("front")} To front</button><button class="btn sm" id="stkBack">To back</button><button class="btn sm${sel.lock ? " on" : ""}" id="stkLock">${ic("lock")} ${sel.lock ? "Locked" : "Lock"}</button><button class="btn sm ghost" id="stkDel">${ic("trash")} Remove</button></div>
<div class="flabel">${ic("phone")} On phones</div><div class="chips-row"><button class="chip${sel.mh ? " on" : ""}" id="stkMh">${sel.mh ? "Hidden on phones" : "Hide on phones"}</button>${sel.m ? `<button class="chip" id="stkMr">Use the big-screen spot</button>` : ""}</div>
          <p class="muted" style="font-size:12px;margin:4px 0 0">${sel.m ? "It has its own phone spot." : "Want a different spot on phones? Switch the preview to Phone and drag it there."}</p>
      <div class="flabel">Line up on the page</div><div class="seg sm">${[["left", "Left"], ["center", "Center"], ["right", "Right"]].map(([v, l]) => `<button data-stkal="${v}">${l}</button>`).join("")}</div>
          <p class="muted" style="font-size:12px;margin:6px 0 0">Shortcuts: Ctrl+C copy, Ctrl+V paste, Ctrl+D duplicate, Delete removes, arrows move.</p></div>` : ""}
      </div></details>
      <details class="sec" open><summary>My pictures</summary><div class="sec-body">
        <label class="btn sm primary">${ic("upload")} Upload pictures<input type="file" accept="image/*" multiple hidden id="picFile"></label>
        <p class="muted" style="font-size:12.5px;margin:6px 0 10px">Big pictures are shrunk automatically (up to 1600 px) so your pages load fast.</p>
        ${S.pics ? picsGrid(S.pics, false) : `<p class="muted">Loading…</p>`}${S.picsErr ? `<p class="muted">${esc(S.picsErr)}</p>` : ""}
      </div></details>`;
  }
  /* ---------- newsletter sign-up and ad spots: boxes you drag like stickers ---------- */
  function widgetSection() {
    const subs = S.subs, pub = S.site.published;
    return `<details class="sec" open id="wSec"><summary>Newsletter and ads</summary><div class="sec-body">
      <p class="muted" style="font-size:12.5px;margin:0 0 8px">Boxes you can drag anywhere on your blog, just like stickers.</p>
      <div class="w-add"><button class="btn sm" data-addw="sub">${ic("mail")} Subscribe box</button><button class="btn sm" data-addw="ad">${ic("megaphone")} Ad spot</button><button class="btn sm" data-addw="tip">${ic("heart")} Support me</button></div>
      ${isOwner() ? `<div class="subs"><div class="flabel">${ic("mail")} Subscribers ${subs ? `<span class="muted">(${subs.length})</span>` : ""} <button class="linkish" id="subRefresh">Refresh</button></div>
        ${!pub ? `<p class="muted">Sign-ups start once your blog is live.</p>` : ""}
        ${subs === undefined ? `<p class="muted">Loading…</p>` : subs.length ? `<div class="sub-list">${subs.slice(0, 60).map((x) => `<div class="tm-row"><span>${esc(x.email)}</span><small class="muted">${esc(R.fmtDate((x.created_at || "").slice(0, 10)))}</small><button class="icon-btn" data-subdel="${esc(x.email)}" title="Remove">${ic("trash")}</button></div>`).join("")}</div>
          <button class="btn sm" id="subCsv">${ic("download")} Download list (.csv)</button>` : `<p class="muted">No subscribers yet.</p>`}
        <p class="muted" style="font-size:12px;margin:8px 0 0">Subscribers stay private to you. To send them emails, import the list into a free email sender such as Buttondown or MailerLite.</p></div>` : ""}
    </div></details>`;
  }
  function widgetEditor(k) {
    const t = R.WIDGET_TEXT[k.w], f = (key, label, max, area) => `<label class="field"><span>${label}</span>${area
      ? `<textarea class="input" data-wv="${key}" rows="2" maxlength="${max}" placeholder="${esc(t[key])}">${esc(k[key] || "")}</textarea>`
      : `<input class="input" data-wv="${key}" maxlength="${max}" value="${esc(k[key] || "")}" placeholder="${esc(t[key])}">`}</label>`;
    const ad = k.w === "ad", code = ad && !!k.adMode, tip = k.w === "tip";
    return `<div class="stk-edit">
      <p class="muted" style="font-size:12.5px;margin:0 0 8px">Drag the box on the preview to move it.</p>
      <label class="field"><span>Width</span><input type="range" data-stkv="size" min="200" max="560" value="${+k.size || 300}"></label>
      ${ad ? `<div class="seg sm" style="margin:0 0 10px">${[["", "Sponsor"], ["code", "Ad network code"]].map(([v, l]) => `<button data-admode="${v}" class="${(k.adMode || "") === v ? "on" : ""}">${l}</button>`).join("")}</div>` : ""}
      ${code ? `<label class="field"><span>Paste the ad code from your ad network</span><textarea class="input mono" data-wv="code" rows="4" maxlength="4000" placeholder="&lt;script ...&gt;&lt;/script&gt;">${esc(k.code || "")}</textarea></label>
        <label class="field"><span>Height</span><input type="range" data-stkv="h" min="50" max="700" step="10" value="${+k.h || 250}"></label>
        <p class="muted" style="font-size:12px;margin:0 0 8px">For safety the ad runs in a locked box, so it can't touch your page or your visitors. Most networks (like Google AdSense) only approve sites on your own domain, so a sponsor ad is the easy start.</p>`
      : tip ? `<div class="seg sm" style="margin:0 0 10px">${[["", "Box"], ["1", "Button only"]].map(([v, l]) => `<button data-tipc="${v}" class="${(k.compact ? "1" : "") === v ? "on" : ""}">${l}</button>`).join("")}</div>
        <label class="field"><span>Your tip page link</span><input class="input" data-wv="to" maxlength="400" value="${esc(k.to || "")}" placeholder="https://ko-fi.com/yourname"></label>
        <p class="muted" style="font-size:12px;margin:0 0 8px">Make a free page on Ko-fi, Buy Me a Coffee or Patreon and paste its link. Money goes straight to you there. Genius never touches payments.</p>
        ${k.compact ? "" : f("title", "Title", 60) + f("text", "Text", 160, true)}${f("btn", "Button", 24)}`
      : `${f("title", "Title", 60)}${f("text", "Text", 160, true)}${f("btn", ad ? "Link text" : "Button", 24)}`}
      ${ad && !code ? `<div class="flabel">Picture</div><div class="stk-link"><button class="btn sm" id="wPic">${ic("image")} ${k.pic ? "Change picture" : "Add a picture"}</button>${k.pic ? `<button class="btn sm ghost" id="wPicDel">Remove</button>` : ""}</div>
        <label class="field"><span>Sponsor's link</span><input class="input" data-wv="to" maxlength="400" value="${esc(k.to || "")}" placeholder="https://sponsor.example"></label>` : ""}
      <div class="flabel">Nudge</div>
      <div class="nudge">${[["up", "↑"], ["left", "←"], ["down", "↓"], ["right", "→"]].map(([d, l]) => `<button class="icon-btn" data-nudge="${d}" title="Move ${d}">${l}</button>`).join("")}</div>
      <div class="stk-btns"><button class="btn sm" id="stkDup">⧉ Copy</button><button class="btn sm" id="stkFront">${ic("front")} To front</button><button class="btn sm" id="stkBack">To back</button><button class="btn sm${k.lock ? " on" : ""}" id="stkLock">${ic("lock")} ${k.lock ? "Locked" : "Lock"}</button><button class="btn sm ghost" id="stkDel">${ic("trash")} Remove</button></div>
    <div class="flabel">${ic("phone")} On phones</div><div class="chips-row"><button class="chip${k.mh ? " on" : ""}" id="stkMh">${k.mh ? "Hidden on phones" : "Hide on phones"}</button>${k.m ? `<button class="chip" id="stkMr">Use the big-screen spot</button>` : ""}</div>
          <p class="muted" style="font-size:12px;margin:4px 0 0">${k.m ? "It has its own phone spot." : "Want a different spot on phones? Switch the preview to Phone and drag it there."}</p>
      <div class="flabel">Line up on the page</div><div class="seg sm">${[["left", "Left"], ["center", "Center"], ["right", "Right"]].map(([v, l]) => `<button data-stkal="${v}">${l}</button>`).join("")}</div></div>`;
  }
  async function loadSubs() {
    const r = await sb.from("genius_subscribers").select("email,created_at").eq("site_id", S.site.id).order("created_at", { ascending: false });
    S.subs = r.error ? [] : r.data || []; if (S.tab === "graphics") drawPanel();
  }
  function wireWidgets(body) {
    const d = S.site.data, stk = () => (d.stickers = d.stickers || []), sel = () => stk()[S.stkSel];
    if (S.site.kind === "blog" && isOwner() && (S.subsFor !== S.site.id || Date.now() - S.subsAt > 20000)) { S.subsFor = S.site.id; S.subsAt = Date.now(); loadSubs(); }
    const sr = $("#subRefresh", body); if (sr) sr.onclick = () => { S.subsAt = Date.now(); loadSubs(); };
    $$("[data-addw]", body).forEach((b) => b.onclick = () => {
      const n = stk().length, w = b.dataset.addw;
      const low = stk().filter((k) => k.w).reduce((m, k) => Math.max(m, (+k.y || 0) + (k.w === "tip" ? 120 : 240)), 80);
      stk().push({ w, x: 50, y: low + 20, size: w === "sub" ? 340 : w === "tip" ? 260 : 300 });
      S.stkSel = n; siteChanged(); drawPanel(); toast({ sub: "Subscribe box added. Drag it where you like.", ad: "Ad spot added. Fill in your sponsor below.", tip: "Support button added. Paste your tip page link below." }[w]);
    });
    $$("[data-wv]", body).forEach((x) => x.oninput = () => { const k = sel(); if (!k) return; const v = x.value; if (v.trim()) k[x.dataset.wv] = v; else delete k[x.dataset.wv]; siteChanged("type"); });
    $$("[data-admode]", body).forEach((b) => b.onclick = () => { const k = sel(); if (b.dataset.admode) k.adMode = b.dataset.admode; else { delete k.adMode; } if (!k.adMode) delete k.code; siteChanged(); drawPanel(); });
    $$("[data-tipc]", body).forEach((b) => b.onclick = () => { const k = sel(); if (b.dataset.tipc) k.compact = true; else delete k.compact; siteChanged(); drawPanel(); });
    const wp = $("#wPic", body); if (wp) wp.onclick = async () => { const u = await pickPicture(); if (u) { sel().pic = u; siteChanged(); drawPanel(); } };
    const wd = $("#wPicDel", body); if (wd) wd.onclick = () => { delete sel().pic; siteChanged(); drawPanel(); };
    const csv = $("#subCsv", body); if (csv) csv.onclick = () => {
      const q = (v) => `"${String(v || "").replace(/"/g, '""')}"`;
      saveBlob(new Blob(["email,signed_up\n" + S.subs.map((x) => q(x.email) + "," + q((x.created_at || "").slice(0, 10))).join("\n")], { type: "text/csv" }), `${fileName(S.site)}-subscribers.csv`);
    };
    $$("[data-subdel]", body).forEach((b) => b.onclick = async () => {
      const { error } = await sb.from("genius_subscribers").delete().eq("site_id", S.site.id).eq("email", b.dataset.subdel);
      if (error) return toast(why(error)); toast("Removed from your list."); loadSubs();
    });
  }
  /* ---------- Any part: pick any element on the preview, change its look, give it its own animation ---------- */
  const PK_CSS = `.g-pk-hov{outline:2px dashed rgba(196,65,12,.7)!important;outline-offset:2px;cursor:pointer!important}
.g-pk-sel{outline:2.5px solid #c4410c!important;outline-offset:3px}html.g-pk *{cursor:pointer!important}.g-ed-h{display:none!important}`;
  function cssPath(el) {
    const doc = el.ownerDocument, parts = [];
    let x = el;
    while (x && x !== doc.body) {
      const p = x.parentElement; if (!p) return "";
      parts.unshift(x.tagName.toLowerCase() + ":nth-child(" + ([...p.children].indexOf(x) + 1) + ")"); x = p;
    }
    return x === doc.body && parts.length ? "body>" + parts.join(">") : "";
  }
  /** The key an element's settings are saved under (see R.elementsCss). */
  function elKey(el, exact) {
    const gp = el.closest("[data-gp]"), btn = el.closest(".g-btn[data-btn]"), stk = el.closest("[data-stk]");
    if (gp && (!exact || gp === el)) return "gp:" + gp.dataset.gp + (gp.dataset.gl != null ? "#" + gp.dataset.gl : "");
    if (btn && (!exact || btn === el)) return "btn:" + btn.dataset.btn;
    if (stk && (!exact || stk === el)) return "stk:" + stk.dataset.stk;
    return "css:" + cssPath(el);
  }
  function findEl(doc, key) {
    const m = /^(gp|btn|stk|css):(.+)$/.exec(key || ""); if (!m) return null;
    try {
      if (m[1] === "gp") { const [path, line] = m[2].split("#"); return doc.querySelector(`[data-gp="${CSS.escape(path)}"]${line != null ? `[data-gl="${CSS.escape(line)}"]` : ""}`); }
      if (m[1] === "btn") return doc.querySelector(`.g-btn[data-btn="${CSS.escape(m[2])}"]`);
      if (m[1] === "stk") return doc.querySelector(`[data-stk="${CSS.escape(m[2])}"]`);
      return doc.querySelector(m[2]);
    } catch (e) { return null; }
  }
  function elLabel(el) {
    const t = el.tagName.toLowerCase(), words = (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 28);
    const kind = el.closest(".g-btn") ? "Button" : el.closest(".g-stk") ? (el.closest(".g-w") ? "Box" : "Sticker")
      : /^h[1-2]$/.test(t) ? "Title" : /^h[3-6]$/.test(t) ? "Heading" : t === "img" ? "Picture" : t === "svg" || t === "path" || t === "i" ? "Icon"
      : t === "a" ? "Link" : t === "li" ? "List item" : t === "p" || t === "span" || t === "b" || t === "em" || t === "small" ? "Text"
      : t === "nav" ? "Menu" : t === "header" ? "Top area" : t === "footer" ? "Bottom area" : "Box";
    return kind + (words && kind !== "Picture" && kind !== "Icon" ? ": " + words + (el.textContent.trim().length > 28 ? "…" : "") : "");
  }
  const isTextEl = (el) => !el.querySelector("img,svg,iframe") && !!(el.textContent || "").trim() && el.querySelectorAll("*").length < 12 && !/^(img|svg)$/i.test(el.tagName);
  function wirePicker(f) {
    const doc = f.contentDocument; if (!doc) return;
    const on = S.tab === "element";
    doc.documentElement.classList.toggle("g-pk", on);
    if (on && !doc.getElementById("g-pk")) { const st = doc.createElement("style"); st.id = "g-pk"; st.textContent = PK_CSS; doc.head.appendChild(st); }
    doc.querySelectorAll(".g-pk-sel").forEach((x) => x.classList.remove("g-pk-sel"));
    if (on && S.elSel) { const el = findEl(doc, S.elSel.key); if (el) el.classList.add("g-pk-sel"); }
    if (doc._gPick) return;
    doc._gPick = true;
    const win = doc.defaultView;
    win.addEventListener("click", (e) => {
      if (S.tab !== "element") return;
      e.preventDefault(); e.stopImmediatePropagation();
      const el = e.target.nodeType === 1 ? e.target : e.target.parentElement;
      if (!el || el === doc.body || el === doc.documentElement || el.closest(".g-ed-h")) return;
      pickEl(doc, el.closest("svg") || el);
    }, true);
    win.addEventListener("pointerover", (e) => {
      if (S.tab !== "element") return;
      doc.querySelectorAll(".g-pk-hov").forEach((x) => x.classList.remove("g-pk-hov"));
      const el = e.target.nodeType === 1 ? (e.target.closest("svg") || e.target) : null;
      if (el && el !== doc.body && el !== doc.documentElement) el.classList.add("g-pk-hov");
    }, true);
    win.addEventListener("pointerout", (e) => { if (e.target.classList) e.target.classList.remove("g-pk-hov"); }, true);
  }
  function pickEl(doc, el) {
    const key = elKey(el, false), real = findEl(doc, key) || el;
    const cs = doc.defaultView.getComputedStyle(real);
    S.elSel = { key, label: elLabel(real), text: isTextEl(real), fs: Math.round(parseFloat(cs.fontSize) || 16) };
    doc.querySelectorAll(".g-pk-sel").forEach((x) => x.classList.remove("g-pk-sel")); real.classList.add("g-pk-sel");
    drawPanel();
    const ed = $("#editor"); if (ed && ed.classList.contains("show-preview")) { ed.classList.remove("show-preview"); $("#showPrev").innerHTML = ic("eye") + " Preview"; toast("Picked. Change it below, then tap Preview to see it."); }
  }
  const ELS_PALETTE = ["", "#141413", "#ffffff", "#c4410c", "#e63946", "#f59e0b", "#2a9d8f", "#457b9d", "#7c3aed", "#db2777", "#6b7280"];
  function elementPanel() {
    const d = S.site.data, els = d.els || {}, sel = S.elSel, resume = S.site.kind === "resume";
    const changed = Object.keys(els).filter((k) => els[k] && (!els[k].v || els[k].v === R.normView(S.previewView)));
    const list = changed.length ? `<details class="sec" open><summary>Parts you changed (${changed.length})</summary><div class="sec-body">${changed.map((k) => `<div class="tm-row"><button class="linkish" data-elgo="${esc(k)}">${esc(els[k].n || "Part")}</button><button class="icon-btn" data-elreset="${esc(k)}" title="Undo all changes to this part">${ic("trash")}</button></div>`).join("")}</div></details>` : "";
    if (!sel) return `<div class="el-empty">${ic("pointer", "lg")}<p>${phone() ? "<b>Tap Preview, then tap anything.</b>" : "<b>Tap anything on the preview.</b>"} A title, a word, a picture, an icon, a button, a sticker or a whole box. It's yours to change.</p></div>` + list;
    const e = els[sel.key] || {}, chips = (prop, opts) => `<div class="chips-row el-chips">${opts.map((x) => `<button class="chip${(e[prop] || "") === x.id ? " on" : ""}" data-elchip="${prop}" data-v="${x.id}">${esc(x.name)}</button>`).join("")}</div>`;
    const tg = (prop, label, val) => `<button class="chip${e[prop] === val ? " on" : ""}" data-eltg="${prop}" data-v="${val}">${label}</button>`;
    return `<div class="el-head"><div><small class="muted">Editing</small><b>${esc(sel.label)}</b></div>
        <div class="el-head-btns"><button class="btn sm" id="elUp" title="Pick the box around it">${ic("box")} Bigger box</button><button class="btn sm ghost" id="elDone">Done</button></div></div>
      ${sel.key.startsWith("gp:") ? `<p class="muted" style="font-size:12.5px;margin:0 0 10px">To change the words, go to Content and tap them on the preview.</p>` : ""}
      <details class="sec" open><summary>Look</summary><div class="sec-body">
        <div class="flabel">Color</div><div class="sw-row">${ELS_PALETTE.map((c) => `<button class="sw${(e.color || "") === c ? " on" : ""}" data-elcol="${c}" style="background:${c || "transparent"}" title="${c || "Original color"}">${c ? "" : "↺"}</button>`).join("")}<input type="color" data-elv="color" value="${/^#[0-9a-f]{6}$/i.test(e.color || "") ? e.color : "#c4410c"}" title="Any color"></div>
        ${sel.text ? `<label class="field"><span>Text size <small class="muted">${e.fs || sel.fs}px</small></span><input type="range" data-elv="fs" min="8" max="96" value="${e.fs || sel.fs}"></label>
          <div class="chips-row">${tg("b", "<b>Bold</b>", 1)}${tg("b", "Not bold", 0)}${tg("it", "<i>Italic</i>", 1)}</div>
          <div class="seg sm" style="margin:8px 0">${[["left", "Left"], ["center", "Center"], ["right", "Right"]].map(([v, l]) => `<button data-elal="${v}" class="${e.al === v ? "on" : ""}">${l}</button>`).join("")}</div>`
        : `<label class="field"><span>Size <small class="muted">${Math.round((e.sc || 1) * 100)}%</small></span><input type="range" data-elv="sc" min="0.3" max="3" step="0.05" value="${e.sc || 1}"></label>`}
        ${sel.text ? `<label class="field"><span>Letter spacing</span><input type="range" data-elv="ls" min="-0.1" max="0.6" step="0.01" value="${e.ls || 0}"></label>
          <label class="field"><span>Line spacing</span><input type="range" data-elv="lh" min="0.8" max="3" step="0.05" value="${e.lh || 1.5}"></label>` : ""}
        <label class="field"><span>Turn</span><input type="range" data-elv="rot" min="-180" max="180" value="${e.rot || 0}"></label>
        <label class="field"><span>See-through</span><input type="range" data-elv="op" min="0.1" max="1" step="0.05" value="${e.op == null ? 1 : e.op}"></label>
        <div class="flabel">Move <small class="muted">(Shift for bigger steps)</small></div>
        <div class="nudge">${[["up", "↑"], ["left", "←"], ["down", "↓"], ["right", "→"]].map(([dd, l]) => `<button class="icon-btn" data-elnudge="${dd}" title="Move ${dd}">${l}</button>`).join("")}<button class="btn sm ghost" id="elHome">Back in place</button></div>
        <div class="flabel">Layer</div><div class="chips-row"><button class="chip" data-elz="1">${ic("front")} Bring forward</button><button class="chip" data-elz="-1">Send back</button><button class="chip" id="elCopyLook">${ic("copy")} Copy look</button>${S.lookClip ? `<button class="chip" id="elPasteLook">Paste look</button>` : ""}</div>
        <label class="switch" style="margin-top:8px"><input type="checkbox" id="elHide" ${e.hide ? "checked" : ""}> Hide this part</label>
        <label class="switch"><input type="checkbox" id="elMh" ${e.mh ? "checked" : ""}> Hide it on phones only</label>
      </div></details>
      <details class="sec" open><summary>Animation <small class="muted">just for this part</small></summary><div class="sec-body">
        <div class="flabel">When it appears</div>${chips("in", R.EL_IN)}
        ${resume ? `<p class="muted" style="font-size:12px;margin:6px 0">Resumes keep it calm: moving-all-the-time effects are for blogs.</p>` : `<div class="flabel">Keep moving</div>${chips("loop", R.EL_LOOP)}`}
        <div class="flabel">When the mouse is on it</div>${chips("hov", R.EL_HOV)}
        <label class="field"><span>Wait before starting <small class="muted">${(+e.dl || 0).toFixed(1)}s</small></span><input type="range" data-elv="dl" min="0" max="3" step="0.1" value="${+e.dl || 0}"></label>
        <div class="seg sm" style="margin:6px 0">${[["slow", "Slow"], ["", "Normal"], ["fast", "Fast"]].map(([v, l]) => `<button data-elsp="${v}" class="${(e.sp || "") === v ? "on" : ""}">${l}</button>`).join("")}</div>
        <button class="btn sm" id="elPlay">${ic("play")} Play it</button>
        <p class="muted" style="font-size:12px;margin:8px 0 0">Visitors who turned off motion on their device see it still.</p>
      </div></details>
      <button class="btn sm ghost" id="elReset">${ic("trash")} Undo all changes to this part</button>` + list;
  }
  function wireElement(body) {
    const d = S.site.data, sel = S.elSel;
    const tidy = (k) => { const e = d.els && d.els[k]; if (e && Object.keys(e).every((x) => x === "n" || x === "v")) delete d.els[k]; if (d.els && !Object.keys(d.els).length) delete d.els; };
    const cur = () => { d.els = d.els || {}; const k = sel.key; if (!d.els[k]) d.els[k] = k.startsWith("css:") ? { v: R.normView(S.previewView) } : {}; d.els[k].n = sel.label.slice(0, 60); return d.els[k]; };
    const set = (prop, v, typing) => { const e = cur(); if (v === "" || v == null) delete e[prop]; else e[prop] = v; tidy(sel.key); siteChanged(typing ? "type" : undefined); if (!typing) drawPanel(); };
    $$("[data-elgo]", body).forEach((b) => b.onclick = () => { const doc = $("#pv").contentDocument, el = findEl(doc, b.dataset.elgo); if (el) { pickEl(doc, el); el.scrollIntoView({ block: "center", behavior: "smooth" }); } else toast("That part isn't on this page right now."); });
    $$("[data-elreset]", body).forEach((b) => b.onclick = () => { delete d.els[b.dataset.elreset]; tidy(""); siteChanged(); drawPanel(); });
    if (!sel) return;
    $$("[data-elcol]", body).forEach((b) => b.onclick = () => set("color", b.dataset.elcol));
    $$("[data-elv]", body).forEach((r) => r.oninput = () => { set(r.dataset.elv, r.type === "color" ? r.value : +r.value, true); const sm = r.closest(".field") && r.closest(".field").querySelector("small"); if (sm) sm.textContent = r.dataset.elv === "fs" ? r.value + "px" : r.dataset.elv === "sc" ? Math.round(r.value * 100) + "%" : r.dataset.elv === "dl" ? (+r.value).toFixed(1) + "s" : sm.textContent; });
    $$("[data-elv]", body).forEach((r) => r.onchange = () => drawPanel());
    $$("[data-eltg]", body).forEach((b) => b.onclick = () => { const e = cur(), v = +b.dataset.v; set(b.dataset.eltg, e[b.dataset.eltg] === v ? "" : v); });
    $$("[data-elal]", body).forEach((b) => b.onclick = () => set("al", cur().al === b.dataset.elal ? "" : b.dataset.elal));
    $$("[data-elchip]", body).forEach((b) => b.onclick = () => { set(b.dataset.elchip, b.dataset.v); replayPreview(); });
    $$("[data-elsp]", body).forEach((b) => b.onclick = () => set("sp", b.dataset.elsp));
    $$("[data-elnudge]", body).forEach((b) => b.onclick = (ev) => {
      const e = cur(), n = ev.shiftKey ? 10 : 2, dir = b.dataset.elnudge;
      if (dir === "left" || dir === "right") e.dx = (+e.dx || 0) + (dir === "left" ? -n : n); else e.dy = (+e.dy || 0) + (dir === "up" ? -n : n);
      siteChanged("type");
    });
    const hm = $("#elHome", body); if (hm) hm.onclick = () => { const e = cur(); delete e.dx; delete e.dy; tidy(sel.key); siteChanged(); };
    $$("[data-elz]", body).forEach((b) => b.onclick = () => { const e = cur(); e.z = Math.max(-5, Math.min(50, (+e.z || 0) + +b.dataset.elz)); siteChanged(); toast(+b.dataset.elz > 0 ? "Brought forward." : "Sent back."); });
    $("#elCopyLook", body).onclick = () => { const e = (d.els || {})[sel.key] || {}; S.lookClip = {}; ["color", "bg", "fs", "b", "it", "al", "ls", "lh", "op", "rot", "sc", "in", "loop", "hov", "dl", "sp"].forEach((x) => { if (e[x] != null) S.lookClip[x] = e[x]; }); toast("Look copied. Pick another part and press Paste look."); drawPanel(); };
    const pl = $("#elPasteLook", body); if (pl) pl.onclick = () => { Object.assign(cur(), clone(S.lookClip)); tidy(sel.key); siteChanged(); drawPanel(); toast("Look pasted."); };
    $("#elMh", body).onchange = (ev) => set("mh", ev.target.checked ? 1 : "");
    $("#elHide", body).onchange = (ev) => set("hide", ev.target.checked ? 1 : "");
    $("#elPlay", body).onclick = () => replayPreview();
    $("#elReset", body).onclick = () => { if (d.els) delete d.els[sel.key]; tidy(""); siteChanged(); drawPanel(); };
    $("#elDone", body).onclick = () => { S.elSel = null; drawPanel(); refreshPreview(); };
    $("#elUp", body).onclick = () => {
      const doc = $("#pv").contentDocument, el = findEl(doc, sel.key), p = el && el.parentElement;
      if (!p || p === doc.body) return toast("That's already the biggest box.");
      const key = elKey(p, true), cs = doc.defaultView.getComputedStyle(p);
      S.elSel = { key, label: elLabel(p), text: isTextEl(p), fs: Math.round(parseFloat(cs.fontSize) || 16) };
      doc.querySelectorAll(".g-pk-sel").forEach((x) => x.classList.remove("g-pk-sel")); p.classList.add("g-pk-sel"); drawPanel();
    };
  }
  /** Double-click (double-tap) a button, sticker, box or menu link on the preview to jump to its settings. */
  function openEditorFor(el) {
    let then;
    if (el.matches(".g-btn[data-btn]")) {
      const i = el.dataset.btn; S.tab = "buttons"; S.allTools = true;
      then = () => { const r = $(`#btnList [data-sort="${i}"]`); if (!r) return; r.scrollIntoView({ block: "center", behavior: "smooth" }); r.classList.add("flash"); const inp = r.querySelector(`[data-b="${i}:label"]`); if (inp) inp.focus({ preventScroll: true }); };
    } else if (el.matches("[data-stk]")) {
      S.tab = "graphics"; S.stkSel = +el.dataset.stk;
      then = () => { const r = $(".stk-edit"); if (r) { r.scrollIntoView({ block: "start", behavior: "smooth" }); r.classList.add("flash"); } };
    } else { S.tab = "pages"; S.allTools = true; S.pageIdx = null; then = () => toast("Your menu shows your pages. Rename or reorder them here."); }
    S.panelOpen = true; if (S.postId) { S.postId = null; history.replaceState(null, "", "#/edit/" + S.site.id); } drawEditor(); setTimeout(then, 120);
  }
  /* ---------- the helper: what to do next, what goes where, what each tool does, and answers when stuck ---------- */
  const TOOL_HELP = {
    templates: ["Templates", "Swaps the whole look and arrangement. Your words stay exactly the same."],
    content: ["Content / Blog info", "The words: name, jobs, school, skills, bio. You can also tap words right on the preview."],
    posts: ["Posts", "Write blog posts. Each has its own switch, so drafts stay private."],
    sections: ["Sections", "Turn parts of your resume on or off and change their order."],
    design: ["Design", "Colors, fonts, spacing and photo shape. A style kit changes them all in one tap."],
    graphics: ["Graphics", "Backgrounds, stickers, pattern shapes and your own pictures. Drag them on the preview."],
    element: ["Any part", "Tap anything on the page to change just that one thing: color, size, position or animation."],
    animate: ["Animate", "How the whole page moves when it opens. Visitors who turn off motion see it still."],
    sound: ["Sound", "Click sounds for buttons, and background music for blogs. Nothing plays until a visitor taps."],
    pages: ["Pages", "Extra pages like Portfolio or Contact. They show up in your menu by themselves."],
    buttons: ["Buttons", "Buttons with icons that go to a page, an email or a website."],
    check: ["Check", "Finds mistakes and gives tips, then takes you straight to the fix."],
    publish: ["Go live", "One switch gives you a real link to share. Turn it off any time."],
    history: ["History", "Every saved version. Peek at one and bring it back."],
  };
  const PAGE_HELP = {
    resume: [["Name and job title", "Seen first. Say what you do in a few words."], ["10-second highlights", "Three bold wins at the top. Recruiters skim for about 7 seconds."],
      ["Short summary", "2 or 3 lines: who you help and how."], ["Experience", "Newest first. Each line starts with an action word and ends with a result."],
      ["Education", "School, degree and year. Students can put it above Experience."], ["Skills", "8 to 15 that match the job you want, as a plain list."],
      ["Contact", "Email and one link. Keep your phone private if you like; it still prints on the PDF."]],
    blog: [["Blog name and tagline", "Tell readers in one line what they'll get."], ["Start here", "Pin your 1 to 3 best posts, so new readers know where to begin."],
      ["Posts, newest first", "Each with a clear title and a one-line description."], ["About you", "A short, friendly bio with a photo. Readers trust a real person."],
      ["A way to keep in touch", "A Subscribe box (Graphics) or a button to your email."]],
    post: [["A title that promises something", "Say what the reader gets: \"How I...\" or \"5 ways to...\"."], ["Your point in the first lines", "People decide in seconds whether to keep reading."],
      ["Headings every few paragraphs", "Readers scan. Headings let them find their part."], ["Your own experience", "What happened when you tried it. Nobody else can write that."],
      ["2 or 3 pictures", "Breaks up long text and shows what you mean."], ["A source link", "Shows where a fact came from."]],
  };
  const STUCK = [
    ["I deleted something by mistake", "Press Undo (the curved arrow at the top) or Ctrl+Z. For older changes, open History and bring back any saved version.", "history"],
    ["My changes don't show on my live link", "Changes save by themselves and show up right away. Refresh the live page. If it says it isn't live, turn it on in Go live.", "publish"],
    ["My resume doesn't fit on one page", "Open Design, then Layout & spacing, and press Squeeze onto one page. Or cut lines that show no result.", "design"],
    ["How do I move things around?", "Sections: drag the dots beside them on the preview. Stickers and boxes: drag them in Graphics. Anything else: Any part, then Move.", "element"],
    ["It looks different on phones", "Switch the preview to Phone (top bar). Drag stickers there to give them a phone-only spot, or hide them on phones.", ""],
    ["A link doesn't work", "Open Pages, then Link map. It shows every link and marks the broken ones in red.", "pages"],
    ["How do I share it?", "Open Go live and switch it on. You get a link and a QR code. For jobs, also save a PDF.", "publish"],
    ["I don't know what to write", "Open Content and press Help me think. It asks you questions instead of giving you a blank box.", "content"],
    ["It looks messy", "Pick a style kit in Design. It sets matching colors, fonts and spacing in one tap.", "design"],
    ["I want to start over", "Pick another template in Templates. Your words stay, and Undo always works.", "templates"],
    ["My picture is too big or slow", "Nothing to do: pictures you upload are shrunk automatically so pages stay fast.", "graphics"],
    ["How do I change one word's color?", "Open Any part and tap that word on the preview.", "element"],
  ];
  function helperNext() {
    const ck = runCheck(), out = [];
    const G = window.GeniusGuides, pg = G ? G.progress(S.site.kind, S.site.data, S.posts, S.site) : null;
    if (pg && pg.next >= 0) out.push({ msg: `Next step: ${pg.guide.steps[pg.next].title}`, why: `Step ${pg.next + 1} of ${pg.total} in your step-by-step guide.`, guide: true });
    ck.fix.slice(0, 2).forEach((x) => out.push(x));
    ck.tips.slice(0, 3 - Math.min(3, out.length) + 1).forEach((x) => out.push(x));
    if (!S.site.published && !ck.fix.length) out.push({ msg: "Put it online", why: "It looks ready. One switch gives you a link to share.", go: { tab: "publish" } });
    return out.slice(0, 4);
  }
  function helper(tab) {
    const kind = S.site.kind, t = tab || "next";
    const view = R.normView(S.previewView), pageKey = kind === "resume" ? "resume" : view.startsWith("post:") ? "post" : "blog";
    let body;
    if (t === "next") {
      const items = helperNext();
      body = items.length ? `<ol class="hp-list">${items.map((x, i) => `<li><div><b>${esc(x.msg)}</b>${x.why ? `<small>${esc(x.why)}</small>` : ""}</div>${x.guide || x.go ? `<button class="btn sm" data-hpgo="${i}">Go</button>` : ""}</li>`).join("")}</ol>`
        : `<p class="hp-done">${ic("check", "lg")}<b>Nothing urgent.</b> Your ${kind} is in good shape. Share it, or add a new ${kind === "blog" ? "post" : "win"} while it's fresh.</p>`;
      helper._items = items;
    } else if (t === "page") {
      body = `<p class="muted">What usually goes on ${pageKey === "post" ? "a blog post" : pageKey === "blog" ? "a blog's home page" : "a resume"}, from top to bottom, and why.</p>
        <ol class="hp-list plain">${PAGE_HELP[pageKey].map(([h, w]) => `<li><div><b>${esc(h)}</b><small>${esc(w)}</small></div></li>`).join("")}</ol>`;
    } else if (t === "tools") {
      const rail = RAIL[kind].map(([id]) => id).concat(["history"]);
      body = `<ul class="hp-list plain">${rail.filter((id) => TOOL_HELP[id]).map((id) => `<li><div><b>${ic(({ templates: "layout", content: "pen", posts: "doc", sections: "list", design: "brush", graphics: "sparkle", element: "target", animate: "play", sound: "volume", pages: "files", buttons: "pointer", check: "check", publish: "globe", history: "clock" })[id])} ${esc(TOOL_HELP[id][0])}</b><small>${esc(TOOL_HELP[id][1])}</small></div><button class="btn sm ghost" data-hptab="${id}">Open</button></li>`).join("")}</ul>
        <button class="btn sm" id="hpTour">${ic("play")} Take the 1-minute tour</button>`;
    } else {
      body = `<input class="input" id="hpQ" placeholder="Type your problem, like &quot;phone&quot; or &quot;undo&quot;" autocomplete="off">
        <div id="hpStuck">${STUCK.map(([q, a, tb], i) => `<details class="hp-q" data-q="${esc((q + " " + a).toLowerCase())}"><summary>${esc(q)}</summary><p>${esc(a)}</p>${tb ? `<button class="btn sm" data-hptab="${tb}">Show me</button>` : ""}</details>`).join("")}</div>
        <p class="muted" id="hpNone" hidden>No match. Try Check: it finds most problems for you.</p>`;
    }
    const tabs = [["next", "What next?"], ["page", "What goes here?"], ["tools", "What does this do?"], ["stuck", "I'm stuck"]];
    const m = modal(`<h2>${ic("help")} Helper</h2><div class="seg sm hp-tabs">${tabs.map(([id, l]) => `<button data-hp="${id}" class="${t === id ? "on" : ""}">${l}</button>`).join("")}</div><div class="hp-body">${body}</div><div class="foot">${uiLangSelect("hpLang")}${window.SiteFeedback ? `<button class="btn" id="hpFb">${ic("send")} Send feedback</button>` : ""}<button class="btn" data-close>Close</button></div>`);
    m.el.classList.add("helper"); wireUiLang(m.el);
    const fb = $("#hpFb", m.el); if (fb) fb.onclick = () => { m.close(); window.SiteFeedback.extra = () => ({ tool: S.tab || "", kind: (S.site && S.site.kind) || "" }); window.SiteFeedback.open(t === "stuck" ? "problem" : "idea"); };
    $$("[data-hp]", m.el).forEach((b) => b.onclick = () => { m.close(); helper(b.dataset.hp); });
    $$("[data-hpgo]", m.el).forEach((b) => b.onclick = () => { const it = helper._items[+b.dataset.hpgo]; m.close(); if (it.guide) { S.tab = "content"; S.panelOpen = true; drawEditor(); guideModal(false); } else checkGo(it.go); });
    $$("[data-hptab]", m.el).forEach((b) => b.onclick = () => { m.close(); S.tab = b.dataset.hptab; S.panelOpen = true; S.pageIdx = null; if (S.postId && S.tab !== "posts") { S.postId = null; history.replaceState(null, "", "#/edit/" + S.site.id); } drawEditor(); });
    const tr = $("#hpTour", m.el); if (tr) tr.onclick = () => { m.close(); startTour(); };
    const q = $("#hpQ", m.el); if (q) { q.focus(); q.oninput = () => { const v = q.value.toLowerCase().trim().split(/\s+/).filter(Boolean); let n = 0;
      $$(".hp-q", m.el).forEach((d) => { const ok = v.every((w) => d.dataset.q.includes(w)); d.hidden = !ok; if (ok) n++; d.open = ok && v.length > 0 && n === 1; }); $("#hpNone", m.el).hidden = !!n; }; }
  }
  /* ---------- guided tour: a spotlight on each main tool, one short tip at a time ---------- */
  function tourSteps() {
    const blog = S.site.kind === "blog", ph = phone();
    return [
      { t: ph ? "#showPrev" : "#pv", h: "This is your " + S.site.kind, p: ph ? "Tap Preview any time to see it. Then tap any words on it to change them." : "It's a real website. Tap any words on it to change them right there." },
      { t: '.st-rail [data-tab="' + (blog ? "posts" : "content") + '"]', h: blog ? "Write posts" : "Your details", p: blog ? "Write, publish and pin your posts here." : "Type your jobs, school and skills here if you'd rather use boxes." },
      { t: '.st-rail [data-tab="templates"]', h: "Change the whole look", p: "Pick another template. Your words stay put." },
      { t: '.st-rail [data-tab="design"]', h: "Colors and fonts", p: "One tap on a style kit restyles everything." },
      { t: '.st-rail [data-tab="element"]', h: "Change any part", p: "Tap anything on your page to give it its own color, size or animation." },
      { t: '.st-rail [data-tab="check"]', h: "Check before you share", p: "It finds typos, missing details and broken links for you." },
      { t: "#undoBtn", h: "Oops? Undo", p: "Every change saves itself. Undo or open History to go back." },
      { t: "#goLive", h: "Go live", p: "One switch gives you a real link to share. Only you see drafts." },
      { t: "#tourBtn", h: "Stuck? Tap Help", p: "It tells you what to do next, explains every tool and answers common problems. The tour lives there too." },
    ];
  }
  function startTour(at) {
    endTour(); $$(".toast").forEach((x) => x.classList.remove("on"));
    const steps = tourSteps().filter((x) => $(x.t)), n = steps.length; if (!n) return;
    const ov = document.createElement("div"); ov.className = "tour"; ov.innerHTML = `<div class="tour-hole"></div><div class="tour-card" role="dialog" aria-modal="true" aria-labelledby="tourH"></div>`;
    document.body.appendChild(ov);
    let i = Math.max(0, Math.min(n - 1, at || 0));
    const show = () => {
      const st = steps[i], el = $(st.t); if (!el) return next();
      if (el.closest(".st-rail")) el.scrollIntoView({ block: "nearest", inline: "center" });
      const r = el.getBoundingClientRect(), pad = 6, hole = ov.firstChild, card = ov.lastChild;
      Object.assign(hole.style, { left: r.left - pad + "px", top: r.top - pad + "px", width: r.width + pad * 2 + "px", height: r.height + pad * 2 + "px" });
      card.innerHTML = `<small class="muted">${i + 1} of ${n}</small><h3 id="tourH">${esc(st.h)}</h3><p>${esc(st.p)}</p>
        <div class="tour-btns"><button class="btn sm ghost" data-tour="skip">${i === n - 1 ? "" : "Skip"}</button><span>${i ? `<button class="btn sm" data-tour="back">Back</button>` : ""}<button class="btn sm primary" data-tour="next">${i === n - 1 ? "Start making" : "Next"}</button></span></div>`;
      const W = innerWidth, H = innerHeight, cw = Math.min(300, W - 24), below = r.bottom + 14 + 170 < H || r.top < 190;
      let left = r.left + r.width / 2 - cw / 2; left = Math.max(12, Math.min(W - cw - 12, left));
      Object.assign(card.style, { width: cw + "px", left: left + "px", top: (below ? Math.min(H - 180, r.bottom + 14) : Math.max(12, r.top - 14 - card.offsetHeight)) + "px" });
      if (!below) card.style.top = Math.max(12, r.top - 14 - card.offsetHeight) + "px";
      card.querySelector('[data-tour="next"]').focus();
    };
    const next = () => { if (i >= n - 1) return endTour(true); i++; show(); };
    ov.addEventListener("click", (e) => { const b = e.target.closest("[data-tour]"); if (!b) return; const a = b.dataset.tour; if (a === "next") next(); else if (a === "back") { i--; show(); } else endTour(true); });
    S.tourKey = (e) => { if (e.key === "Escape") endTour(true); else if (e.key === "ArrowRight") next(); else if (e.key === "ArrowLeft" && i) { i--; show(); } };
    S.tourResize = () => show();
    document.addEventListener("keydown", S.tourKey); addEventListener("resize", S.tourResize);
    show();
  }
  function endTour(done) {
    const t = $(".tour"); if (t) t.remove();
    if (S.tourKey) document.removeEventListener("keydown", S.tourKey); if (S.tourResize) removeEventListener("resize", S.tourResize);
    S.tourKey = S.tourResize = null;
    if (done) localStorage.setItem("genius.tour", "done");
  }
  function pasteSticker() {
    const st = (S.site.data.stickers = S.site.data.stickers || []), k = clone(S.clip);
    k.x = Math.min(100, (+k.x || 0) + 5); k.y = (+k.y || 0) + 30; delete k.lock;
    st.push(k); S.stkSel = st.length - 1; S.clip = clone(k); siteChanged(); drawPanel(); toast("Pasted.");
  }
  /* ---------- find and replace, across the whole site ---------- */
  const NOT_TEXT = /^(id|slug|moved|postTags|to|img|pic|photo|url|cover_url|code|template|g|shape|pat|w|v|n|accent|color|c1|c2|c3|bg|text|edge|icon|iconSvg|bgImage|headFont|bodyFont|font|place|group|style|layout|anim|private|syncGroup|startHere|blogLink|sound|commentMode|adMode|look|els|kind|_own|tr|langs)$/;
  function textSpots(obj, cb, key) {
    if (typeof obj === "string") return key != null && !NOT_TEXT.test(key) ? cb(obj) : obj;
    if (Array.isArray(obj)) { obj.forEach((v, i) => { const r = textSpots(v, cb, key); if (typeof v === "string" && r !== v) obj[i] = r; }); return obj; }
    if (obj && typeof obj === "object") Object.keys(obj).forEach((k) => { if (NOT_TEXT.test(k)) return; const v = obj[k], r = textSpots(v, cb, k); if (typeof v === "string" && r !== v) obj[k] = r; });
    return obj;
  }
  function findReplace() {
    if (!S.site) return;
    const m = modal(`<h2>${ic("search")} Find and replace</h2><p class="sub">Searches every word on your ${S.site.kind}${S.site.kind === "blog" ? ", its pages and all posts" : " and its pages"}.</p>
      <label class="field"><span>Find</span><input class="input" id="frFind" autocomplete="off"></label>
      <label class="field"><span>Replace with</span><input class="input" id="frRep" autocomplete="off"></label>
      <label class="switch"><input type="checkbox" id="frCase"> Match capital letters</label><label class="switch"><input type="checkbox" id="frWord"> Whole words only</label>
      <p class="muted" id="frCount" role="status" style="margin:10px 0 0">Type something to find.</p>
      <div class="foot"><button class="btn" data-close>Close</button><button class="btn primary" id="frGo">Replace all</button></div>`);
    const q = () => { const f = $("#frFind", m.el).value; if (!f) return null; const src = f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); return new RegExp($("#frWord", m.el).checked ? `\\b${src}\\b` : src, $("#frCase", m.el).checked ? "g" : "gi"); };
    const count = () => {
      const re = q(); if (!re) { $("#frCount", m.el).textContent = "Type something to find."; return 0; }
      let n = 0; const tally = (t) => { n += (t.match(re) || []).length; return t; };
      textSpots(clone(S.site.data), tally, "");
      (S.posts || []).forEach((p) => ["title", "excerpt", "body"].forEach((k) => tally(String(p[k] || ""))));
      $("#frCount", m.el).textContent = n ? `Found ${n} time${n > 1 ? "s" : ""}.` : "Not found anywhere."; return n;
    };
    ["frFind", "frCase", "frWord"].forEach((id) => $("#" + id, m.el).addEventListener("input", count));
    $("#frFind", m.el).focus();
    $("#frGo", m.el).onclick = () => {
      const re = q(); if (!re || !count()) return;
      const to = $("#frRep", m.el).value; let n = 0;
      const sw = (t) => t.replace(re, () => { n++; return to; });
      textSpots(S.site.data, sw, "");
      (S.posts || []).forEach((p) => { let ch = false; ["title", "excerpt", "body"].forEach((k) => { if (p[k]) { const r = sw(p[k]); if (r !== p[k]) { p[k] = r; ch = true; } } }); if (ch) postChanged(p); });
      siteChanged(); drawPanel(); count(); toast(`Replaced ${n} time${n > 1 ? "s" : ""}. Undo (Ctrl+Z) brings your site text back.`);
    };
  }
  /** Reloads the preview so appear-animations play again. */
  function replayPreview() { const f = $("#pv"); if (f) f._key = null; drawPreview(); }
  function shapeEditor(k) {
    const col = (n, v) => `<label class="shp-col"><input type="color" data-shpc="${n}" value="${/^#[0-9a-f]{6}$/i.test(v || "") ? v : "#cccccc"}"><span>${["Base", "Pattern", "Extra"][n - 1]}</span></label>`;
    return `<div class="flabel">Shape</div><div class="shp-forms">${R.SHAPE_FORMS.map((x) => `<button data-shpf="${x.id}" class="${k.shape === x.id ? "on" : ""}" title="${esc(x.name)}">${R.shapeSvg({ shape: x.id, pat: "solid", c1: "#2b2a27" }, "f" + x.id)}</button>`).join("")}</div>
      <div class="flabel">Pattern</div><div class="shp-pats">${R.SHAPE_PATTERNS.map((x) => `<button data-shpp="${x.id}" class="${(k.pat || "stripes") === x.id ? "on" : ""}" title="${esc(x.name)}">${R.shapeSvg(Object.assign({}, k, { shape: "rounded", pat: x.id, ps: 9, pr: 0 }), "p" + x.id)}<span>${esc(x.name)}</span></button>`).join("")}</div>
      <div class="flabel">Colors</div><div class="shp-cols">${col(1, k.c1)}${col(2, k.c2)}${col(3, k.c3)}</div>
      <div class="flabel">Ready-made color sets</div><div class="shp-pal">${R.SHAPE_PALETTES.map((p, n) => `<button data-shppal="${n}" title="Color set ${n + 1}">${p.map((c) => `<i style="background:${c}"></i>`).join("")}</button>`).join("")}<button data-shppal="mix" title="Surprise me">${ic("shuffle")}</button></div>
      <label class="field"><span>Pattern size</span><input type="range" data-shpv="ps" min="4" max="40" value="${+k.ps || 12}"></label>
      <label class="field"><span>Pattern angle</span><input type="range" data-shpv="pr" min="-90" max="90" step="5" value="${+k.pr || 0}"></label>`;
  }
  function wireGraphics(body) {
    const d = S.site.data, st = () => (d.style = d.style || {}), stk = () => (d.stickers = d.stickers || []);
    const redraw = () => { siteChanged(); drawPanel(); };
    wireWidgets(body);
    $$("[data-bgp]", body).forEach((b) => b.onclick = () => { st().bgPattern = b.dataset.bgp; delete st().bgImage; redraw(); });
    $$("[data-bgfit]", body).forEach((b) => b.onclick = () => { st().bgFit = b.dataset.bgfit; redraw(); });
    const dim = $("#bgDim", body); if (dim) dim.oninput = () => { st().bgDim = +dim.value; siteChanged("type"); };
    const bc = $("#bgClear", body); if (bc) bc.onclick = () => { delete st().bgImage; redraw(); };
    $$("[data-addshp]", body).forEach((b) => b.onclick = () => {
      const n = stk().length, pal = R.SHAPE_PALETTES[n % R.SHAPE_PALETTES.length];
      stk().push({ shape: b.dataset.addshp, pat: "stripes", c1: pal[0], c2: pal[1], c3: pal[2], ps: 12, pr: 45, x: 25 + ((n * 23) % 50), y: 40 + ((n * 57) % 220), size: 110, rot: 0 });
      S.stkSel = n; siteChanged(); drawPanel(); toast("Shape added. Pick a pattern and colors below.");
    });
    const shp = () => stk()[S.stkSel];
    $$("[data-shpf]", body).forEach((b) => b.onclick = () => { shp().shape = b.dataset.shpf; redraw(); });
    $$("[data-shpp]", body).forEach((b) => b.onclick = () => { shp().pat = b.dataset.shpp; redraw(); });
    $$("[data-shpc]", body).forEach((c) => c.oninput = () => { shp()["c" + c.dataset.shpc] = c.value; siteChanged("type"); });
    $$("[data-shpc]", body).forEach((c) => c.onchange = () => drawPanel());
    $$("[data-shpv]", body).forEach((r) => r.oninput = () => { shp()[r.dataset.shpv] = +r.value; siteChanged("type"); });
    $$("[data-shppal]", body).forEach((b) => b.onclick = () => {
      const k = shp(), v = b.dataset.shppal;
      const pal = v === "mix" ? [0, 1, 2].map(() => R.SHAPE_PALETTES[Math.floor(Math.random() * R.SHAPE_PALETTES.length)][Math.floor(Math.random() * 3)]) : R.SHAPE_PALETTES[+v];
      k.c1 = pal[0]; k.c2 = pal[1]; k.c3 = pal[2]; redraw();
    });
    $$("[data-addstk]", body).forEach((b) => b.onclick = () => {
      const n = stk().length;
      stk().push({ g: b.dataset.addstk, x: 20 + ((n * 23) % 60), y: 40 + ((n * 57) % 220), size: 72, rot: 0 });
      S.stkSel = n; redraw(); toast("Added! Drag it on the preview to move it.");
    });
    $$("[data-selstk]", body).forEach((b) => b.onclick = () => { S.stkSel = +b.dataset.selstk; drawPanel(); refreshPreview(); });
    const sel = () => stk()[S.stkSel];
    $$("[data-stkv]", body).forEach((r) => r.oninput = () => { const k = sel(); if (!k) return; k[r.dataset.stkv] = +r.value; siteChanged("type"); });
    $$("[data-stkc]", body).forEach((b) => b.onclick = () => { const k = sel(); if (!k) return; if (b.dataset.stkc) k.color = b.dataset.stkc; else delete k.color; redraw(); });
    $$("[data-nudge]", body).forEach((b) => b.onclick = (e) => { const k = sel(); if (k) nudgeSticker(k, b.dataset.nudge, e.shiftKey ? 10 : 1); });
    const sl = $("#stkLink", body); if (sl) sl.onclick = async () => { const k = sel(); const v = await pickLink(k.to, "Where should this sticker go?"); if (v == null) return; if (v) k.to = v; else delete k.to; redraw(); };
    const su = $("#stkUnlink", body); if (su) su.onclick = () => { delete sel().to; redraw(); };
    const sa = $("#stkAlt", body); if (sa) sa.oninput = () => { sel().alt = sa.value; siteChanged("type"); };
    const dup = $("#stkDup", body); if (dup) dup.onclick = () => { const k = clone(sel()); k.x = Math.min(100, (+k.x || 0) + 6); k.y = (+k.y || 0) + 24; stk().push(k); S.stkSel = stk().length - 1; redraw(); };
    const fr = $("#stkFront", body); if (fr) fr.onclick = () => { const k = stk().splice(S.stkSel, 1)[0]; stk().push(k); S.stkSel = stk().length - 1; redraw(); };
    const mh = $("#stkMh", body); if (mh) mh.onclick = () => { const k = sel(); if (k.mh) delete k.mh; else k.mh = 1; redraw(); };
    const mr = $("#stkMr", body); if (mr) mr.onclick = () => { delete sel().m; redraw(); toast("Phones use the big-screen spot again."); };
    const bk = $("#stkBack", body); if (bk) bk.onclick = () => { const k = stk().splice(S.stkSel, 1)[0]; stk().unshift(k); S.stkSel = 0; redraw(); };
    const lk = $("#stkLock", body); if (lk) lk.onclick = () => { const k = sel(); if (k.lock) delete k.lock; else k.lock = 1; redraw(); toast(k.lock ? "Locked. It won't move by accident." : "Unlocked."); };
    $$("[data-stkal]", body).forEach((b) => b.onclick = () => {
      const k = sel(), W = (($("#pv") || {}).clientWidth) || 1000, half = Math.max(16, +k.size || 64) / 2 / W * 100;
      k.x = Math.round({ left: half + 2, center: 50, right: 98 - half }[b.dataset.stkal] * 10) / 10; redraw();
    });
    const del = $("#stkDel", body); if (del) del.onclick = () => { stk().splice(S.stkSel, 1); S.stkSel = null; redraw(); };
    $("#picFile", body).onchange = async (e) => { await uploadPictures([...e.target.files]); drawPanel(); };
    const pic = (b, k) => S.pics[+b.dataset[k]];
    $$("[data-pbg]", body).forEach((b) => b.onclick = () => { st().bgImage = pic(b, "pbg").url; delete st().bgPattern; if (st().bgDim == null) st().bgDim = 0.35; redraw(); toast("Background set. Use the slider to soften it."); });
    $$("[data-pstk]", body).forEach((b) => b.onclick = () => { stk().push({ img: pic(b, "pstk").url, x: 70, y: 60, size: 160, rot: -4 }); S.stkSel = stk().length - 1; redraw(); });
    $$("[data-plink]", body).forEach((b) => b.onclick = () => copy(pic(b, "plink").url));
    $$("[data-pdel]", body).forEach((b) => b.onclick = async () => {
      const x = pic(b, "pdel");
      if (!await confirmBox("Delete this picture?", "Any page that still uses it will show an empty spot. Your other pictures stay.")) return;
      const { error } = await sb.storage.from(BUCKET).remove([x.path]);
      if (error) return toast(why(error));
      S.pics = S.pics.filter((p) => p !== x); drawPanel();
    });
  }
  /** Moves a sticker by a few pixels. Left/right are stored as a % of the page width, so 1 step ≈ 1px on a laptop. */
  /** On phone-sized previews, stickers and boxes move in their own phone spot (k.m), so the big-screen layout stays put. */
  function stkSpot(k, small) { if (!small) return k; if (!k.m) k.m = { x: +k.x || 0, y: +k.y || 0 }; return k.m; }
  function nudgeSticker(k0, dir, n) {
    const W = (($("#pv") || {}).clientWidth) || 1000, k = stkSpot(k0, W <= 640);
    if (dir === "left" || dir === "right") k.x = Math.max(0, Math.min(100, Math.round(((+k.x || 0) + (dir === "left" ? -n : n) / W * 100) * 100) / 100));
    else k.y = Math.max(0, (+k.y || 0) + (dir === "up" ? -n : n));
    siteChanged("type");
  }
  function wireStickerDrag(f) {
    const doc = f.contentDocument; if (!doc) return;
    doc.querySelectorAll(".g-stk.edit").forEach((el) => el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      const i = +el.dataset.stk, k = (S.site.data.stickers || [])[i]; if (!k) return;
      if (k.lock) { if (S.stkSel !== i) { S.stkSel = i; drawPanel(); refreshPreview(); } toast("This one is locked. Unlock it to move it."); return; }
      if (S.stkSel !== i) { S.stkSel = i; drawPanel(); doc.querySelectorAll(".g-stk.sel").forEach((x) => x.classList.remove("sel")); el.classList.add("sel"); }
      const W = doc.documentElement.clientWidth || 1, small = W <= 640, sx = e.clientX, sy = e.clientY, hadM = !!k.m;
      const t = stkSpot(k, small), x0 = +t.x || 0, y0 = +t.y || 0;
      let moved = false;
      const mv = (ev) => {
        moved = true;
        const nx = Math.max(0, Math.min(100, x0 + (ev.clientX - sx) / W * 100)), ny = Math.max(0, y0 + ev.clientY - sy);
        el.style.setProperty("left", nx + "%", "important"); el.style.setProperty("top", ny + "px", "important"); t.x = Math.round(nx * 10) / 10; t.y = Math.round(ny);
      };
      const up = () => {
        doc.removeEventListener("pointermove", mv); doc.removeEventListener("pointerup", up); doc.removeEventListener("pointercancel", up);
        if (!moved && small && !hadM) delete k.m;
        if (moved) { siteChanged(); if (small && !hadM) { toast("Moved for phones only. Big screens keep their spot."); drawPanel(); } }
      };
      doc.addEventListener("pointermove", mv); doc.addEventListener("pointerup", up); doc.addEventListener("pointercancel", up);
    }));
  }

  /* ---------- tap-to-edit and drag, right on the preview ---------- */
  const getPath = (obj, path) => path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);
  const BULLET_RE = /^\s*(?:[-–—•*·▪●◦‣➢>]|\d{1,2}[.)])\s+|^\s*[•▪●◦‣➢]\s*/;
  const MULTI = /^(summary|about)$|\.(description|details)$|^custom\.\d+\.body$/;      // fields where Shift+Enter adds a line break
  const ED_CSS = `[data-gp]{cursor:text;border-radius:3px;transition:box-shadow .15s ease,background-color .15s ease}
[data-gp]:hover{box-shadow:0 0 0 1.5px rgba(196,65,12,.45)}
[data-gp][contenteditable]{box-shadow:0 0 0 2px #c4410c;background:rgba(255,255,255,.7);outline:none;cursor:text}
[data-gsec],[data-gi]{position:relative;transition:transform .2s cubic-bezier(.2,.7,.3,1)}
.g-ed-h{position:absolute;top:2px;left:-24px;width:20px;height:24px;display:flex;align-items:center;justify-content:center;border:0;border-radius:5px;
  background:transparent;color:#8a857c;cursor:grab;opacity:0;transition:opacity .15s ease,background-color .15s ease;touch-action:none;padding:0;z-index:5}
[data-gi]>.g-ed-h{left:-22px;top:0}
[data-gsec]:hover>.g-ed-h,[data-gi]:hover>.g-ed-h,.g-ed-h:focus-visible{opacity:1}.g-ed-h:hover{background:rgba(20,20,19,.07);color:#141413}
@media (hover:none){.g-ed-h{opacity:.55}}
.g-ed-drag{z-index:10;transition:none!important;box-shadow:0 14px 34px rgba(20,20,19,.16);background:inherit;border-radius:6px;cursor:grabbing}
html.g-ed-dragging,html.g-ed-dragging *{cursor:grabbing!important;user-select:none!important}
.g-ed-add{grid-column:1/-1;display:flex;align-items:center;justify-content:center;width:100%;height:22px;margin:-6px 0 4px;padding:0;border:0;background:transparent;cursor:pointer;opacity:0;transition:opacity .15s ease;font:600 12px Inter,system-ui,sans-serif;color:#c4410c}
.g-ed-add span{padding:3px 10px;border:1.5px dashed rgba(196,65,12,.55);border-radius:99px;background:#fff}
.g-ed-add:hover,.g-ed-add:focus-visible,section[data-gsec]:hover+.g-ed-add{opacity:1}@media (hover:none){.g-ed-add{opacity:.7}}
@media print{.g-ed-h,.g-ed-add{display:none}[data-gp]:hover{box-shadow:none}}`;
  const GRIP = `<svg width="10" height="16" viewBox="0 0 10 16" fill="currentColor" aria-hidden="true"><circle cx="2.5" cy="3" r="1.3"/><circle cx="7.5" cy="3" r="1.3"/><circle cx="2.5" cy="8" r="1.3"/><circle cx="7.5" cy="8" r="1.3"/><circle cx="2.5" cy="13" r="1.3"/><circle cx="7.5" cy="13" r="1.3"/></svg>`;

  function wireInlineEdit(f) {
    const doc = f.contentDocument, d = S.site.data;
    if (!doc.getElementById("g-ed")) { const st = doc.createElement("style"); st.id = "g-ed"; st.textContent = ED_CSS; doc.head.appendChild(st); }
    // drag handles for sections and entries
    doc.querySelectorAll("[data-gsec],[data-gi]").forEach((el) => {
      if (el.querySelector(":scope>.g-ed-h")) return;
      const h = doc.createElement("button"); h.type = "button"; h.className = "g-ed-h"; h.title = "Drag to move"; h.setAttribute("aria-label", "Drag to move"); h.innerHTML = GRIP;
      el.appendChild(h);
    });
    if (S.site.kind === "resume" && !S.atsView) doc.querySelectorAll("section[data-gsec]").forEach((sec) => {
      if (sec.nextElementSibling && sec.nextElementSibling.classList.contains("g-ed-add")) return;
      const b = doc.createElement("button"); b.type = "button"; b.className = "g-ed-add"; b.dataset.after = sec.dataset.gsec;
      b.innerHTML = "<span>+ Add text here</span>"; sec.after(b);
    });
    if (doc._gEd) return finishFocus(doc);
    doc._gEd = true;
    doc.addEventListener("click", (e) => {
      const b = e.target.closest(".g-ed-add"); if (!b || S.tab === "element") return;
      e.preventDefault(); e.stopPropagation(); addTextAfter(b.dataset.after);
    }, true);
    doc.addEventListener("click", (e) => {
      if (S.tab === "element") return;
      const el = e.target.closest("[data-gp]"); if (!el) return;
      e.preventDefault(); e.stopPropagation();          // links in the text are edited, not followed
      if (el.isContentEditable) return;
      startEdit(doc, el, caretAt(doc, el, e.clientX, e.clientY));
    }, true);
    doc.addEventListener("pointerdown", (e) => { const h = S.tab !== "element" && e.target.closest(".g-ed-h"); if (h) startDrag(f, doc, h.parentElement, e); });
    finishFocus(doc);
  }
  /** A new text block right where the writer clicked "+ Add text here". The heading is ready to type over. */
  function addTextAfter(key) {
    const d = S.site.data, id = Math.random().toString(36).slice(2, 8);
    d.custom = d.custom || []; d.custom.push({ id, title: "New section", body: "Write anything here." });
    const o = R.resumeOrder(d), at = o.indexOf(key); o.splice(at < 0 ? o.length : at + 1, 0, "c:" + id); d.order = o.filter((k, i) => o.indexOf(k) === i);
    S.focusAfter = { path: `custom.${d.custom.length - 1}.title`, all: true };
    siteChanged(); if (S.panelOpen && S.tab === "content") redrawKeepOpen(); else drawPreview();
    toast("New text added. Type a heading, then click the words below it.");
  }
  function finishFocus(doc) {
    const fa = S.focusAfter; S.focusAfter = null; if (!fa) return;
    const el = doc.querySelector(`[data-gp="${fa.path}"]${fa.line != null ? `[data-gl="${fa.line}"]` : ""}`);
    if (el) { startEdit(doc, el, fa.at); if (fa.all) { const r = doc.createRange(); r.selectNodeContents(el); const sl = doc.getSelection(); sl.removeAllRanges(); sl.addRange(r); } }
  }
  /** Where in the element's text the tap landed, so the caret goes there (not to the start). */
  function caretAt(doc, el, x, y) {
    try {
      let node, off;
      if (doc.caretRangeFromPoint) { const r = doc.caretRangeFromPoint(x, y); node = r.startContainer; off = r.startOffset; }
      else if (doc.caretPositionFromPoint) { const p = doc.caretPositionFromPoint(x, y); node = p.offsetNode; off = p.offset; }
      if (!node || !el.contains(node)) return null;
      const r = doc.createRange(); r.setStart(el, 0); r.setEnd(node, off); return r.toString().length;
    } catch (e) { return null; }
  }
  function rawOf(el) {
    const path = el.dataset.gp, line = el.dataset.gl, v = getPath(S.site.data, path);
    if (line == null) return v == null ? "" : String(v);
    return (String(v || "").split("\n")[+line] || "").replace(BULLET_RE, "").replace(/\u200b/g, "").trim();
  }
  function writeRaw(el, text) {
    const d = S.site.data, path = el.dataset.gp, line = el.dataset.gl;
    if (line == null) setPath(d, path, text);
    else {
      const lines = String(getPath(d, path) || "").split("\n"), old = lines[+line] || "", pre = (old.match(BULLET_RE) || [""])[0];
      lines[+line] = pre + text; setPath(d, path, lines.join("\n"));
    }
    const box = $(`#panelBody [data-path="${path}"]`); if (box && box !== document.activeElement) box.value = getPath(d, path) || "";
    if ((path === "name" && !S.site.data.docName) || path === "blogName") { const t = $("#stTitle"); if (t) t.textContent = text || "Untitled"; }
  }
  function setCaret(doc, el, at) {
    const sel = doc.getSelection(), r = doc.createRange(), t = el.firstChild;
    if (t && t.nodeType === 3) { const n = Math.max(0, Math.min(at == null ? t.length : at, t.length)); r.setStart(t, n); r.collapse(true); }
    else { r.selectNodeContents(el); r.collapse(false); }
    sel.removeAllRanges(); sel.addRange(r);
  }
  function startEdit(doc, el, at) {
    const before = rawOf(el);
    S.inlineEdit = true;
    el.textContent = before;                                    // edit the words themselves, not the styled version
    const tt = el.style.textTransform; el.style.textTransform = "none";   // UPPERCASE headings would otherwise save as typed in capitals
    el.contentEditable = "plaintext-only"; if (el.contentEditable !== "plaintext-only") el.contentEditable = "true";
    el.spellcheck = true; el.focus({ preventScroll: true }); setCaret(doc, el, at);
    let done = false;
    const text = () => el.innerText.replace(/\u00a0/g, " ").replace(/\u200b/g, "").replace(/\n$/, "");
    const finish = (redraw = true) => {
      if (done) return; done = true;
      el.removeEventListener("input", onInput); el.removeEventListener("keydown", onKey); el.removeEventListener("blur", onBlur);
      el.removeAttribute("contenteditable"); el.style.textTransform = tt; S.inlineEdit = false;
      const line = el.dataset.gl;
      if (line != null) {     // a bullet left empty goes away instead of lingering as a blank dot
        const d = S.site.data, lines = String(getPath(d, el.dataset.gp) || "").split("\n");
        if (lines[+line] != null && !lines[+line].replace(BULLET_RE, "").replace(/\u200b/g, "").trim() && lines.length > 1) { lines.splice(+line, 1); setPath(d, el.dataset.gp, lines.join("\n")); siteChanged(); }
      }
      commitHistory.flush();
      if (redraw) drawPreview();
    };
    const onInput = () => { writeRaw(el, MULTI.test(el.dataset.gp) ? text() : text().replace(/\n/g, " ")); siteChanged("type"); };
    const onBlur = () => finish();
    const onKey = (e) => {
      const line = el.dataset.gl;
      if (e.key === "Escape") { e.preventDefault(); el.textContent = before; writeRaw(el, before); siteChanged(); finish(); return; }
      if (e.key === "Enter" && !(e.shiftKey && MULTI.test(el.dataset.gp))) {
        e.preventDefault();
        if (line == null || !text().trim()) { finish(); return; }     // Enter on an empty bullet ends the list
        // Enter in a bullet: split it into a new bullet right below, like any good editor.
        const sel = doc.getSelection(), r = doc.createRange(); r.setStart(el, 0); r.setEnd(sel.anchorNode, sel.anchorOffset);
        const k = r.toString().length, all = text(), d = S.site.data, path = el.dataset.gp;
        writeRaw(el, all.slice(0, k).trimEnd());
        const lines = String(getPath(d, path) || "").split("\n"), pre = ((lines[+line] || "").match(BULLET_RE) || [""])[0];
        lines.splice(+line + 1, 0, pre + (all.slice(k).trim() || ""));
        if (!all.slice(k).trim()) lines[+line + 1] = pre + "\u200b";   // keep the empty new bullet visible until it's typed in
        setPath(d, path, lines.join("\n"));
        S.focusAfter = { path, line: +line + 1, at: 0 };
        siteChanged(); finish();
        return;
      }
      if (e.key === "Backspace" && line != null && !text() && +line > 0) {
        e.preventDefault();
        const d = S.site.data, path = el.dataset.gp, lines = String(getPath(d, path) || "").split("\n");
        lines.splice(+line, 1); setPath(d, path, lines.join("\n"));
        let prev = +line - 1; while (prev > 0 && !lines[prev].replace(BULLET_RE, "").trim()) prev--;
        S.focusAfter = { path, line: prev }; siteChanged(); finish();
      }
    };
    el.addEventListener("input", onInput); el.addEventListener("keydown", onKey); el.addEventListener("blur", onBlur);
  }

  /** Drag a section or an entry (job, school, project) to a new spot. The others glide out of the way. */
  function startDrag(f, doc, el, e) {
    e.preventDefault();
    const isSec = el.hasAttribute("data-gsec"), list = isSec ? null : el.dataset.gi.split(".")[0];
    const sibs = [...el.parentElement.children].filter((x) => isSec ? x.hasAttribute("data-gsec") : (x.dataset.gi || "").split(".")[0] === list);
    const i0 = sibs.indexOf(el); if (sibs.length < 2) return;
    const rects = sibs.map((x) => x.getBoundingClientRect());
    const gap = i0 < sibs.length - 1 ? rects[i0 + 1].top - rects[i0].bottom : rects[i0].top - rects[i0 - 1].bottom;
    const h = rects[i0].height + Math.max(0, gap), y0 = e.clientY;
    let t = i0, moved = false;
    el.classList.add("g-ed-drag"); doc.documentElement.classList.add("g-ed-dragging");
    const mv = (ev) => {
      const dy = ev.clientY - y0; if (Math.abs(dy) > 3) moved = true;
      el.style.transform = `translateY(${dy}px)`;
      const mid = rects[i0].top + rects[i0].height / 2 + dy;
      t = 0; for (let j = 0; j < sibs.length; j++) if (j !== i0 && mid > rects[j].top + rects[j].height / 2) t++;
      sibs.forEach((x, j) => { if (j === i0) return; x.style.transform = j > i0 && j <= t ? `translateY(${-h}px)` : j < i0 && j >= t ? `translateY(${h}px)` : ""; });
    };
    const up = () => {
      doc.removeEventListener("pointermove", mv); doc.removeEventListener("pointerup", up); doc.removeEventListener("pointercancel", up);
      doc.documentElement.classList.remove("g-ed-dragging"); el.classList.remove("g-ed-drag");
      sibs.forEach((x) => { x.style.transition = "none"; x.style.transform = ""; });
      if (!moved || t === i0) { sibs.forEach((x) => { x.style.transition = ""; }); return; }
      const d = S.site.data;
      if (isSec) {
        const keys = sibs.map((x) => x.dataset.gsec), next = keys.slice(); next.splice(t, 0, next.splice(i0, 1)[0]);
        const order = R.resumeOrder(d); let n = 0;
        d.order = order.map((k) => keys.includes(k) ? next[n++] : k);
      } else {
        const idx = sibs.map((x) => +x.dataset.gi.split(".")[1]), arr = d[list], items = idx.map((i) => arr[i]);
        items.splice(t, 0, items.splice(i0, 1)[0]); idx.forEach((i, n) => { arr[i] = items[n]; });
      }
      siteChanged(); drawPreview();
      if (S.tab === "sections" || S.tab === "content") redrawKeepOpen();
      toast(isSec ? "Section moved. Undo is one tap away." : "Moved.");
    };
    doc.addEventListener("pointermove", mv); doc.addEventListener("pointerup", up); doc.addEventListener("pointercancel", up);
  }

  /* ---------- surprises for blog posts: tap-to-reveal blocks and one-time effects ---------- */
  const FX_KINDS = [
    ["scroll", "Scroll", "Unrolls to show your message", "A message for you"], ["note", "Sticky note", "Pops up big when tapped", "Psst…"],
    ["book", "Book", "Opens to reveal a page", "A little story"], ["letter", "Letter", "The envelope opens", "A letter for you"],
    ["confetti", "Confetti", "A happy burst when the post opens", ""], ["curtain", "Curtain", "Curtains part as the post opens", ""],
  ];
  const FX_COLORS = ["", "#c4410c", "#d9b26a", "#e8c547", "#7a1f2b", "#2f6f5e", "#3b5bdb", "#a3509b", "#141413"];
  function fxModal(ta, p) {
    let kind = "scroll", color = "";
    const md = modal("", { wide: true });
    const draw = () => {
      const k = FX_KINDS.find((x) => x[0] === kind), block = !["confetti", "curtain"].includes(kind);
      md.el.innerHTML = `<h2>Add a surprise</h2><p class="sub">Little things readers can tap, or a one-time flourish when the post opens.</p>
        <div class="fx-kinds">${FX_KINDS.map(([id, name, hint]) => `<button data-fxk="${id}" class="${id === kind ? "on" : ""}"><b>${name}</b><span>${hint}</span></button>`).join("")}</div>
        ${block ? `<label class="field"><span>Title on the outside</span><input class="input" id="fxTitle" maxlength="80" placeholder="${esc(k[3])}"></label>
        <label class="field"><span>Message inside</span><textarea class="input" id="fxMsg" rows="4" placeholder="What should readers find when they open it?"></textarea></label>` : `<p class="muted">It plays once when someone opens the post, never on resumes, and not at all for people who turned off motion on their device. To see it in the editor, press Play in Animate.</p>`}
        <div class="flabel">Color</div><div class="sw-row">${FX_COLORS.map((c) => `<button data-fxc="${c}" class="sw${c === color ? " on" : ""}" title="${c || "Default"}" style="background:${c || "#fff"}">${c ? "" : "A"}</button>`).join("")}</div>
        <div class="foot"><button class="btn" data-close>Cancel</button><button class="btn primary" id="fxAdd">Add to my post</button></div>`;
      $$("[data-close]", md.el).forEach((b) => b.onclick = md.close);
      $$("[data-fxk]", md.el).forEach((b) => b.onclick = () => { kind = b.dataset.fxk; draw(); });
      $$("[data-fxc]", md.el).forEach((b) => b.onclick = () => { color = b.dataset.fxc; $$("[data-fxc]", md.el).forEach((x) => x.classList.toggle("on", x === b)); });
      $("#fxAdd", md.el).onclick = () => {
        let txt;
        if (block) {
          const t = ($("#fxTitle", md.el).value.trim() || k[3]).replace(/\n/g, " "), msg = $("#fxMsg", md.el).value.trim() || "Write your message here.";
          txt = `:::${kind}${color ? " " + color : ""} ${t}\n${msg.replace(/^:::\s*$/gm, "")}\n:::`;
        } else txt = `::${kind}${color ? " " + color : ""}`;
        const a = ta.selectionStart, before = ta.value.slice(0, a).replace(/\s*$/, ""), after = ta.value.slice(a).replace(/^\s*/, "");
        ta.value = (before ? before + "\n\n" : "") + txt + (after ? "\n\n" + after : "\n");
        p.body = ta.value; postChanged(p); writeStats(ta); md.close(); ta.focus();
        toast(block ? "Added. Tap it in the preview to try it." : "Added. It plays when readers open the post.");
      };
    };
    draw();
  }

  /* ---------- encouraging prompts behind the preview ---------- */
  const MUSE = {
    resume: ["What inspires you?", "What are you proudest of this year?", "Which result can you put a number on?", "What problem do you love solving?",
      "What would your favorite teammate say about you?", "What did you learn the hard way?", "Where do you want to be a year from now?",
      "Which project still makes you smile?", "What do people always ask you for help with?"],
    blog: ["What inspires you?", "What did you learn this week?", "What story do you tell at every party?", "What do your friends always ask you about?",
      "What made you smile today?", "What would you tell your younger self?", "Which photo on your phone has a story behind it?",
      "What's a small thing that changed your life?", "What are you curious about right now?"],
    cheer: ["You're doing great. Small steps count.", "Done is better than perfect. You can always edit later.", "Every expert was once a beginner.",
      "Your story is worth telling.", "Take a breath. You've got this.", "Nobody else can write this like you can."],
  };
  function museText(i) {
    const kind = S.site.kind, a = MUSE[kind], c = MUSE.cheer;
    return i % 3 === 2 ? { t: c[Math.floor(i / 3) % c.length], cheer: true } : { t: a[(i - Math.floor(i / 3)) % a.length] };
  }
  function museHtml() {
    if (localStorage.getItem("genius.muse") === "off" || S.peek || S.atsView) return "";
    if (S.museI == null) S.museI = Math.floor(Math.random() * 6) * 3;
    const m = museText(S.museI);
    return `<div class="muse" id="muse" aria-live="polite"><span class="muse-t" id="museT">${esc(m.t)}</span>
      ${S.site.kind === "blog" ? `<button class="muse-btn" id="museWrite"${m.cheer ? " hidden" : ""} title="Start a new post with this question">${ic("pen")} Write about this</button>` : ""}
      <button class="muse-btn" id="museNext" title="Another one">↻</button><button class="muse-x" id="museOff" title="Hide these prompts">✕</button></div>`;
  }
  function wireMuse() {
    clearInterval(S.museTimer);
    const el = $("#muse"); if (!el) return;
    const show = () => {
      const m = museText(S.museI), t = $("#museT"); if (!t) return clearInterval(S.museTimer);
      t.classList.remove("in"); void t.offsetWidth; t.textContent = m.t; t.classList.add("in");
      const w = $("#museWrite"); if (w) w.hidden = !!m.cheer;
    };
    const next = () => { S.museI = (S.museI + 1) % 1000; show(); };
    S.museTimer = setInterval(() => { if (!document.hidden) next(); }, 15000);
    $("#museNext").onclick = () => { next(); clearInterval(S.museTimer); S.museTimer = setInterval(() => { if (!document.hidden) next(); }, 15000); };
    $("#museOff").onclick = () => { localStorage.setItem("genius.muse", "off"); clearInterval(S.museTimer); el.remove(); toast("Prompts hidden. Bring them back from Design."); };
    const w = $("#museWrite");
    if (w) w.onclick = async () => {
      const title = museText(S.museI).t, s = S.site; w.disabled = true;
      let slug = R.slugify(title) || "new-post", n = 1; const base = slug; while (S.posts.some((p) => p.slug === slug)) slug = base + "-" + ++n;
      const { data, error } = await sb.from("genius_posts").insert({ site_id: s.id, user_id: s.user_id || undefined, title, slug, body: "", published: false }).select(POST_COLS).single();
      w.disabled = false;
      if (error) return toast(why(error));
      S.posts.push(data); go(`#/edit/${s.id}/post/${data.id}`);
    };
  }

  /* ---------- version history ---------- */
  const VER_COLS = "id,label,auto,template,data,posts,created_at,user_id";
  const KEEP_AUTO = 30;
  const postSnap = (site, posts) => site.kind === "blog" ? posts.map((p) => ({ id: p.id, title: p.title, slug: p.slug, excerpt: p.excerpt, body: p.body, cover_url: p.cover_url, published: p.published })) : [];
  const verKey = (t, d, posts) => JSON.stringify([t, d, posts || []]);
  const verName = (v) => v.label || (v.auto ? "Autosave" : "Saved version");
  function startVersions() {
    S.versions = null; S.lastVerKey = null;
    const site = S.site;
    loadVersions().then((vs) => {
      if (S.site !== site) return;
      if (vs[0]) S.lastVerKey = verKey(vs[0].template, vs[0].data, vs[0].posts);
      saveVersion(vs.length ? "" : "First version", true);
    });
    if (!S.verTimer) S.verTimer = setInterval(() => { if (S.site && document.body.classList.contains("editing")) saveVersion("", true); }, 4 * 60 * 1000);
  }
  async function loadVersions() {
    const site = S.site;
    const { data, error } = await sb.from("genius_versions").select(VER_COLS).eq("site_id", site.id).order("created_at", { ascending: false }).limit(100);
    if (S.site !== site) return [];
    S.versionsErr = error ? why(error) : "";
    S.versions = error ? [] : (data || []);
    return S.versions;
  }
  /** Saves a snapshot. Automatic ones are skipped when nothing changed since the last snapshot. */
  async function saveVersion(label, auto) {
    const site = S.site; if (!site) return null;
    const posts = postSnap(site, S.posts || []), data = clone(site.data), template = site.template;
    const key = verKey(template, data, posts);
    if (auto && S.lastVerKey === key) return null;
    if (auto) S.lastVerKey = key;
    const { data: v, error } = await sb.from("genius_versions").insert({ site_id: site.id, label: label || "", auto: !!auto, template, data, posts }).select(VER_COLS).single();
    if (error) { if (auto) S.lastVerKey = null; else toast("Couldn't save the version: " + why(error)); return null; }
    if (S.site !== site) return v;
    S.lastVerKey = key;
    if (S.versions) { S.versions.unshift(v); if (auto) pruneVersions(); }
    if (S.tab === "history" && $("#verList")) drawPanel();
    return v;
  }
  async function pruneVersions() {
    const old = (S.versions || []).filter((v) => v.auto).slice(KEEP_AUTO).map((v) => v.id);
    if (!old.length) return;
    const { error } = await sb.from("genius_versions").delete().in("id", old);
    if (!error) S.versions = S.versions.filter((v) => !old.includes(v.id));
  }
  const FRIENDLY = { name: "name", headline: "headline", summary: "summary", photo: "photo", email: "contact", phone: "contact", location: "contact", website: "contact",
    experience: "experience", education: "education", projects: "projects", skills: "skills", languages: "languages", custom: "extra sections", order: "section order",
    hidden: "hidden sections", titles: "section titles", accent: "colors", style: "colors & fonts", anim: "animations", buttons: "buttons", btnLayout: "button layout",
    pages: "pages", blogName: "blog name", tagline: "tagline", about: "about", blogLink: "portfolio", skillProof: "skill proofs", photoShape: "photo frame" };
  function diffSummary(v, older) {
    if (!older) return "the oldest saved version";
    const out = new Set();
    if (v.template !== older.template) out.add("template");
    const keys = new Set([...Object.keys(v.data || {}), ...Object.keys(older.data || {})]);
    keys.forEach((k) => { if (JSON.stringify((v.data || {})[k]) !== JSON.stringify((older.data || {})[k])) out.add(FRIENDLY[k] || "design"); });
    const pa = v.posts || [], pb = older.posts || [];
    if (pa.length !== pb.length) out.add(`posts (${pa.length - pb.length > 0 ? "+" : ""}${pa.length - pb.length})`);
    else if (JSON.stringify(pa) !== JSON.stringify(pb)) out.add("posts");
    const arr = [...out];
    if (!arr.length) return "no changes";
    return "changed " + (arr.length > 3 ? arr.slice(0, 3).join(", ") + ` and ${arr.length - 3} more` : arr.join(", "));
  }
  function historyPanel() {
    const vs = S.versions;
    if (!vs) { loadVersions().then(() => { if (S.tab === "history") drawPanel(); }); return `<p class="muted">Loading your history…</p>`; }
    return `<div class="ver-save"><input class="input" id="verName" maxlength="80" placeholder="Name it, like “Sent to Acme”"><button class="btn primary" id="verSave">${ic("save")} Save</button></div>
      <p class="muted ver-note">We also save automatically every few minutes while you edit, and when you open or close a project. Versions you name are kept forever. The newest ${KEEP_AUTO} automatic ones are kept too.</p>
      ${S.versionsErr ? `<p class="ck-banner warn">History isn't available right now: ${esc(S.versionsErr)}</p>` : ""}
      <ul class="ver-list" id="verList">${vs.map((v, i) => `<li class="ver${v.auto ? "" : " named"}${S.peek && S.peek.id === v.id ? " on" : ""}">
        <div class="ver-main"><b>${v.auto ? "" : ic("star") + " "}${esc(verName(v))}</b><small title="${esc(new Date(v.created_at).toLocaleString())}">${esc(ago(v.created_at))}${v.user_id && S.user && v.user_id !== S.user.id ? " · by a helper" : ""} · ${esc(diffSummary(v, vs[i + 1]))}</small></div>
        <div class="ver-act"><button class="btn sm ghost" data-vpeek="${v.id}" title="Preview without changing anything">${ic("eye")} Peek</button><button class="btn sm" data-vrestore="${v.id}">↩ Restore</button>
          <button class="btn sm ghost" data-vdel="${v.id}" title="Delete this version">✕</button></div></li>`).join("") || `<li class="muted">No versions yet. Save one above!</li>`}</ul>`;
  }
  function wireHistory(body) {
    const find = (id) => (S.versions || []).find((v) => v.id === id);
    const save = async () => {
      const name = $("#verName", body).value.trim().slice(0, 80) || "Saved " + new Date().toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
      $("#verSave", body).disabled = true;
      await flushSaves();
      if (await saveVersion(name, false)) toast("Saved “" + name + "”");
      drawPanel();
    };
    $("#verSave", body).onclick = save;
    $("#verName", body).onkeydown = (e) => { if (e.key === "Enter") save(); };
    $$("[data-vpeek]", body).forEach((b) => b.onclick = () => { const v = find(b.dataset.vpeek); S.peek = S.peek && S.peek.id === v.id ? null : v; S.previewView = "home"; drawEditor(); });
    $$("[data-vrestore]", body).forEach((b) => b.onclick = () => restoreVersion(find(b.dataset.vrestore)));
    $$("[data-vdel]", body).forEach((b) => b.onclick = async () => {
      const v = find(b.dataset.vdel);
      if (!await confirmBox("Delete this version?", `“${verName(v)}” will be gone for good. Your current work stays as it is.`)) return;
      const { error } = await sb.from("genius_versions").delete().eq("id", v.id);
      if (error) return toast(why(error));
      S.versions = S.versions.filter((x) => x.id !== v.id); if (S.peek && S.peek.id === v.id) S.peek = null;
      drawEditor();
    });
  }
  async function restoreVersion(v) {
    if (!v) return;
    if (!await confirmBox("Bring back this version?", "We'll save what you have now as a version first, so you can always switch back.", "↩ Restore")) return;
    await flushSaves();
    await saveVersion("Before restoring “" + verName(v).slice(0, 50) + "”", false);
    S.site.template = v.template; S.site.data = clone(v.data);
    let note = "";
    if (S.site.kind === "blog") {
      const r = await restorePosts(v.posts || []);
      if (r.made) note = ` ${r.made} deleted post${r.made > 1 ? "s were" : " was"} brought back as draft${r.made > 1 ? "s" : ""}.`;
    }
    S.peek = null; siteChanged();
    toast("↩ Restored “" + verName(v) + "”." + note);
    drawEditor();
  }
  /** Puts posts back the way they were. Posts written after the version stay; deleted ones come back as drafts. */
  async function restorePosts(snap) {
    let made = 0;
    const F = ["title", "slug", "excerpt", "body", "cover_url"];
    for (const sp of snap) {
      const cur = S.posts.find((p) => p.id === sp.id);
      if (cur) { if (F.some((k) => cur[k] !== sp[k])) { F.forEach((k) => cur[k] = sp[k]); pendingPostIds.add(cur.id); } continue; }
      let slug = sp.slug; if (S.posts.some((p) => p.slug === slug)) slug = (slug.slice(0, 70) + "-restored");
      const { data, error } = await sb.from("genius_posts").insert({ site_id: S.site.id, user_id: S.site.user_id || undefined, title: sp.title, slug, excerpt: sp.excerpt, body: sp.body, cover_url: sp.cover_url, published: false }).select(POST_COLS).single();
      if (!error && data) { S.posts.push(data); made++; }
    }
    if (pendingPostIds.size) await doSavePost();
    return { made };
  }

  /* ---------- the checker ---------- */
  function runCheck() {
    const s = S.site, tpl = (s.kind === "blog" ? R.BLOG_TEMPLATES : R.RESUME_TEMPLATES).find((t) => t.id === s.template) || {};
    S.check = window.GeniusCheck.check(s, S.posts, { accent: tpl.accent, blogPosts: S.linkedBlog ? S.linkedBlog.posts : null });
    return S.check;
  }
  function checkPanel() {
    const c = runCheck();
    const ring = c.fix.length ? (c.score >= 65 ? "mid" : "low") : "high";
    const row = (it, kind, i) => `<li class="ck-item ${kind}"><div><b>${esc(it.msg)}</b>${it.why ? `<small>${esc(it.why)}</small>` : ""}</div>${it.go ? `<button class="btn sm" data-ckgo="${kind}:${i}">Fix →</button>` : ""}</li>`;
    const group = (title, arr, kind) => arr.length ? `<div class="ck-group"><h3>${title}</h3><ul>${arr.map((it, i) => row(it, kind, i)).join("")}</ul></div>` : "";
    return `<div class="ck-score ${ring}"><div class="ck-ring" style="--p:${c.score}"><span>${c.score}</span></div>
        <div><b>${esc(c.label)}</b><p>${c.fix.length ? `${c.fix.length} to fix, ${c.tips.length} tip${c.tips.length === 1 ? "" : "s"}.` : c.tips.length ? "Nothing broken. A few tips if you want extra polish." : "Nothing to fix. Go show it off!"}</p></div></div>
      ${S.site.kind === "resume" ? atsCard() + jobCard() + appsCard() : ""}${group(ic("wrench") + "Fix these first", c.fix, "fix")}${group(ic("bulb") + "Tips", c.tips, "tips")}${group(ic("star") + "What's great", c.good, "good")}
      <p class="muted ck-note">The checker reads your ${S.site.kind} right here in your browser. It checks that links are written correctly, but it doesn't visit outside websites.</p>`;
  }
  /* ---------- job matcher: paste a job ad, see what matches and what's missing ---------- */
  const STOP = new Set("a about above after again all also am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers him his how i if in into is it its itself just me more most my no nor not now of off on once only or other our ours out over own same she should so some such than that the their them then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your yours yourself able across etc must strong excellent good great work working team role job candidate candidates looking seeking ideal required requirements preferred plus years year experience experienced including ability skills skill knowledge using use new well within across company our us join responsibilities responsible qualifications".split(" "));
  function jobTerms(text) {
    const t = String(text || "").toLowerCase().replace(/[’']/g, "");
    const counts = {};
    const add = (w, n) => { if (w.length < 3 || STOP.has(w) || /^\d+$/.test(w)) return; counts[w] = (counts[w] || 0) + n; };
    const words = t.match(/[a-z][a-z0-9+#.\-]*[a-z0-9+#]|[a-z]/g) || [];
    words.forEach((w) => add(w, 1));
    for (let i = 0; i < words.length - 1; i++) if (!STOP.has(words[i]) && !STOP.has(words[i + 1]) && words[i].length > 2 && words[i + 1].length > 2) add(words[i] + " " + words[i + 1], 0.8);
    return Object.entries(counts).filter(([w, n]) => n >= 1.6 || /[+#.]|^[a-z]{2,}\d/.test(w) || (w.includes(" ") && n >= 1.6)).sort((a, b) => b[1] - a[1]).slice(0, 24).map((x) => x[0]);
  }
  function jobMatch(ad, d) {
    const mine = R.atsText(d).toLowerCase(), terms = jobTerms(ad);
    const got = terms.filter((w) => mine.includes(w)), miss = terms.filter((w) => !mine.includes(w));
    const score = terms.length ? Math.round((got.length / terms.length) * 100) : 0;
    const asks = (String(ad).match(/[^.\n]*(?:must|required|need|you will|you'll|responsib)[^.\n]*/gi) || []).map((x) => x.trim()).filter((x) => x.length > 20).slice(0, 4);
    return { terms, got, miss, score, asks };
  }
  function jobCard() {
    const j = S.job || {};
    const m = j.ad ? jobMatch(j.ad, S.site.data) : null;
    return `<details class="sec jm"${j.ad ? " open" : ""}><summary>${ic("target")} Match a job ad</summary><div class="sec-body">
      <p class="muted" style="font-size:12.5px;margin:0 0 8px">Paste a job ad. Genius compares it with your resume, right here in your browser.</p>
      <textarea class="input" id="jmAd" rows="5" placeholder="Paste the job description here…">${esc(j.ad || "")}</textarea>
      <button class="btn sm primary" id="jmGo" style="margin-top:8px">${ic("search")} Compare</button>
      ${m ? `<div class="jm-res"><div class="jm-score"><b>${m.score}%</b><span>of the ad's key words are in your resume</span></div>
        ${m.got.length ? `<div class="flabel">You already have</div><div class="jm-chips ok">${m.got.map((w) => `<span>${esc(w)}</span>`).join("")}</div>` : ""}
        ${m.miss.length ? `<div class="flabel">Missing (add them only if they're true)</div><div class="jm-chips miss">${m.miss.map((w) => `<button data-jmadd="${esc(w)}" title="Add to my skills">+ ${esc(w)}</button>`).join("")}</div>` : ""}
        ${m.asks.length ? `<div class="flabel">What they really want</div><ul class="jm-asks">${m.asks.map((x) => `<li>${esc(x)}</li>`).join("")}</ul><p class="muted" style="font-size:12.5px">Make sure a bullet in your experience proves each of these, ideally with a number.</p>` : ""}
        <button class="btn sm" id="jmLog">${ic("send")} I applied to this job</button></div>` : ""}
    </div></details>`;
  }
  function appsCard() {
    const apps = S.site.data.applications || [];
    const STAT = [["sent", "Sent"], ["interview", "Interview"], ["offer", "Offer"], ["no", "No luck"]];
    return `<details class="sec"${apps.length ? " open" : ""}><summary>${ic("briefcase")} Where I've applied <small class="muted">${apps.length ? "(" + apps.length + ")" : ""}</small></summary><div class="sec-body">
      <p class="muted" style="font-size:12.5px;margin:0 0 8px">Private notes: which version went where. Never shown on your site.</p>
      ${apps.map((a, i) => `<div class="app-row"><div><b>${esc(a.role || "Role")}</b> at ${esc(a.company || "Company")}<small>${esc(a.date || "")} · sent "${esc(a.version || "")}"</small></div>
        <select class="input sm" data-appst="${i}">${STAT.map(([v, l]) => `<option value="${v}" ${a.status === v ? "selected" : ""}>${l}</option>`).join("")}</select><button class="icon-btn" data-appdel="${i}" title="Remove">${ic("trash")}</button></div>`).join("")}
      <div class="app-add"><input class="input sm" id="apRole" placeholder="Role"><input class="input sm" id="apCo" placeholder="Company"><button class="btn sm" id="apAdd">${ic("plus")} Add</button></div>
    </div></details>`;
  }
  function wireJobs(body) {
    const d = S.site.data;
    const go = $("#jmGo", body); if (go) go.onclick = () => { S.job = { ad: $("#jmAd", body).value }; drawPanel(); };
    $$("[data-jmadd]", body).forEach((b) => b.onclick = () => { const w = b.dataset.jmadd; d.skills = (String(d.skills || "").trim() ? String(d.skills).trim().replace(/,?\s*$/, ", ") : "") + w; siteChanged(); drawPanel(); toast(`Added "${w}" to your skills.`); });
    const addApp = (role, company) => { d.applications = d.applications || []; d.applications.unshift({ role, company, date: new Date().toISOString().slice(0, 10), version: d.docName || d.name || "Resume", status: "sent" }); siteChanged(); drawPanel(); toast("Logged. Good luck!"); };
    const lg = $("#jmLog", body); if (lg) lg.onclick = () => {
      const ad = (S.job && S.job.ad) || "", first = ad.split("\n").map((x) => x.trim()).filter(Boolean)[0] || "";
      const co = (ad.match(/(?:[Aa]t|[Jj]oin)\s+([A-Z][\w&.\- ]{1,40}?)(?:[,.!\n]| is | we )/) || [])[1] || "";
      addApp(first.slice(0, 60), co.trim());
    };
    const aa = $("#apAdd", body); if (aa) aa.onclick = () => { const r = $("#apRole", body).value.trim(), c = $("#apCo", body).value.trim(); if (!r && !c) return toast("Type the role or company first."); addApp(r, c); };
    $$("[data-appst]", body).forEach((x) => x.onchange = () => { d.applications[+x.dataset.appst].status = x.value; siteChanged(); });
    $$("[data-appdel]", body).forEach((b) => b.onclick = () => { d.applications.splice(+b.dataset.appdel, 1); if (!d.applications.length) delete d.applications; siteChanged(); drawPanel(); });
  }
  /* ---------- ATS (job-application robots) version ---------- */
  const fileBase = () => (R.slugify(S.site.data.name || "") ? R.slugify(S.site.data.name).split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join("-") + "-Resume" : "Resume");
  function atsCard() {
    const d = S.site.data, tpl = R.RESUME_TEMPLATES.find((t) => t.id === S.site.template) || {};
    const notes = [];
    if ((tpl.layout || tpl.id) === "modern") notes.push("Your design has two columns. Robots can read them out of order, so send this version to online forms.");
    if (R.safeImg(d.photo)) notes.push("Your photo is left out here. Many robots skip pictures, and some employers prefer none.");
    if (d.titles && Object.values(d.titles).some(Boolean)) notes.push("Your custom section names become standard ones (like “Experience”) so robots recognize them.");
    if (R.safeImg(d.photo) || (d.buttons || []).length) notes.push("Buttons, icons and animations are removed. Links stay clickable.");
    const secs = R.atsSections(d).slice(1);
    return `<div class="ats-card"><div class="ats-top"><span class="ats-ico">${ic("scan")}</span><div><b>Job-application version (ATS)</b>
        <p>Many companies use software called an ATS that reads resumes before a person does. Fancy layouts confuse it, so this version is plain on purpose. Your designed resume stays as it is.</p></div></div>
      <div class="ats-btns"><button class="btn sm${S.atsView ? " on" : ""}" id="atsPrev">${ic("eye")} ${S.atsView ? "Showing ATS version" : "Preview"}</button><button class="btn sm" id="atsPdf">${ic("printer")} Save as PDF</button>
        <button class="btn sm" id="atsCopy">${ic("copy")} Copy all text</button><button class="btn sm" id="atsTxt">${ic("download")} .txt file</button></div>
      ${notes.length ? `<ul class="ats-notes">${notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}
      <details class="sec ats-secs"><summary>Copy one section at a time (for forms with a character limit)</summary><div class="sec-body">
        ${secs.map((x, i) => { const t = x.lines.join("\n").trim(); return `<div class="ats-sec"><div><b>${esc(x.title)}</b><small>${t.length.toLocaleString()} characters · ${(t.match(/\S+/g) || []).length} words</small></div><button class="btn sm ghost" data-atscopy="${i}">${ic("copy")} Copy</button></div>`; }).join("")}
      </div></details></div>`;
  }
  function wireAts(body) {
    const b = $("#atsPrev", body); if (!b) return;
    const secs = () => R.atsSections(S.site.data).slice(1);
    b.onclick = () => { S.atsView = !S.atsView; S.peek = null; drawEditor(); };
    $("#atsCopy", body).onclick = () => copyText(R.atsText(S.site.data), "Plain-text resume copied! Paste it into any application form.");
    $("#atsTxt", body).onclick = () => {
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([R.atsText(S.site.data)], { type: "text/plain;charset=utf-8" }));
      a.download = fileBase() + ".txt"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
    $("#atsPdf", body).onclick = () => {
      S.atsView = true; drawEditor();
      const f = $("#pv"); f.addEventListener("load", () => setTimeout(() => { try { f.contentDocument.title = fileBase() + "-ATS"; } catch (e) {} f.contentWindow.focus(); f.contentWindow.print(); }, 150), { once: true });
    };
    $$("[data-atscopy]", body).forEach((x) => x.onclick = () => { const sec = secs()[+x.dataset.atscopy]; copyText(sec.lines.join("\n").trim(), `“${sec.title}” copied.`); });
  }
  async function copyText(text, msg) {
    try { await navigator.clipboard.writeText(text); toast(msg); }
    catch (e) { modal(`<h2>Copy this</h2><p class="sub">Select it all and copy.</p><textarea class="input" rows="12" readonly>${esc(text)}</textarea><div class="foot"><button class="btn primary" data-close>Done</button></div>`); }
  }

  function checkGo(go) {
    if (go.linkmap) { S.tab = "pages"; S.panelOpen = true; S.pageIdx = null; drawEditor(); return linkMap(); }
    if (go.post) { S.tab = "posts"; goHash(`#/edit/${S.site.id}/post/${go.post}`); return; }
    S.tab = go.tab; S.panelOpen = true; S.pageIdx = go.page != null ? go.page : null;
    if (go.page != null && S.site.data.pages[go.page]) S.previewView = "page:" + S.site.data.pages[go.page].slug;
    else if (go.tab !== "pages") S.previewView = "home";
    if (S.postId) { S.postId = null; history.replaceState(null, "", "#/edit/" + S.site.id); }
    drawEditor();
    if (go.path) {
      const el = $(`#panelBody [data-path="${go.path}"]`); if (!el) return;
      for (let x = el.parentElement; x; x = x.parentElement) if (x.tagName === "DETAILS") x.open = true;
      el.scrollIntoView({ block: "center" }); el.focus({ preventScroll: true });
      const f = el.closest(".field") || el; f.classList.add("ck-flash"); setTimeout(() => f.classList.remove("ck-flash"), 1600);
    }
  }

  function publishPanel() {
    const s = S.site, url = liveUrl(s.slug);
    const ck = runCheck();
    const banner = ck.fix.length
      ? `<button class="ck-banner warn" data-goto-check>${ic("check")} ${ck.fix.length} thing${ck.fix.length > 1 ? "s" : ""} to fix before you share. <u>Review</u></button>`
      : `<button class="ck-banner ok" data-goto-check>${ic("check")} Checker says: ${esc(ck.label)} (${ck.score}/100). <u>See details</u></button>`;
    const lives = `<div class="lives"><b>${ic("pin")} Where does my site live?</b>
        <p>${s.published ? "Right now it's online at the link below." : "Once you switch it on, it gets a link like the one below."} We host it for free, and every change shows up instantly. Switch it off any time and it disappears.</p>
        <p>Want your own copy too? Download the whole website and put it on GitHub Pages, Netlify or any web host, or keep a backup file you can open here again.</p>
        <div class="lives-btns"><button class="btn sm" id="zipBtn">${ic("download")} Whole website (.zip)</button><button class="btn sm" id="jsonBtn">${ic("save")} Backup file (.json)</button></div></div>`;
    const d = s.data, pv = R.privateSet(d), shown = R.PRIVATE_KEYS.filter((k) => !pv.has(k) && (k === "photo" ? R.safeImg(d.photo) : d[k] && String(d[k]).trim()));
    const pub = s.kind === "resume" ? `<div class="lives"><b>${ic("eye")} What visitors will see</b>
        <p>${shown.length ? "Your " + shown.map((k) => PRIV_NAMES[k].toLowerCase()).join(", ") + " will be on the page." : "No contact details are on the page."}
        ${pv.size ? ` Kept private (PDF only): <b>${[...pv].map((k) => PRIV_NAMES[k]).join(", ")}</b>.` : ""} <button class="linkish" data-gocontact>Change</button></p></div>` : "";
    if (!isOwner()) return banner + teamCard();
    return banner + lives + pub + langBox() + teamCard() + `<div class="publish-box">
        <label class="switch"><input type="checkbox" id="pubToggle" ${s.published ? "checked" : ""}> <span id="pubLabel">${s.published ? "Your " + s.kind + " website is live" : "Not live yet"}</span></label>
        <p class="muted" style="margin:8px 0 0;font-size:13.5px">${s.published ? "Anyone with the link can see it. Changes show up right away." : "Switch this on to get a real website link you can share. Only you can see drafts."}</p>
        ${s.kind === "blog" ? `<p class="muted" style="margin:6px 0 0;font-size:13.5px">Each post also has its own switch, so unfinished posts stay private.</p>` : ""}
        ${s.published ? `<div class="live-link"><a href="${esc(url)}" target="_blank" rel="noopener" id="liveA">${esc(url)}</a>
          <button class="btn sm" id="copyLive">Copy link</button><a class="btn sm" href="${esc(url)}" target="_blank" rel="noopener">Open ↗</a></div>` : ""}
      </div>
      ${qrBox()}
      <details class="sec" open><summary>Your address</summary><div class="sec-body">
        <div class="addr-box"><span>…site.html?s=</span><input id="slugIn" value="${esc(s.slug)}" maxlength="40" autocomplete="off" spellcheck="false"></div>
        <small class="muted" style="display:block;margin-top:6px">Lowercase letters, numbers and dashes. For example: <b>harper-sorelia</b></small>
        <p class="err" id="slugErr" hidden></p>
        <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><button class="btn sm primary" id="slugSave">Save address</button>
          <button class="btn sm" id="slugSuggest">Suggest one from my name</button></div>
      </div></details>`;
  }

  /* ---------- languages: one site, more languages. Words live in d.tr[lang][original text]; readers get a switcher. ---------- */
  const LNAME = (c) => (R.LANGS.find((l) => l[0] === c) || [c, c])[1];
  function langTexts() {
    const d = S.site.data, out = R.siteTexts(d);
    if (S.site.kind === "blog") S.posts.forEach((p) => ["title", "excerpt", "body"].forEach((k) => { if (p[k] && String(p[k]).trim()) out.push(p[k]); }));
    return [...new Set(out)];
  }
  function langDone(c) { const tr = (S.site.data.tr || {})[c] || {}, all = langTexts(); return [all.filter((t) => tr[t] && String(tr[t]).trim()).length, all.length]; }
  function langBox() {
    const d = S.site.data, ls = R.siteLangs(d), opt = (c, sel) => `<option value="${c}"${c === sel ? " selected" : ""}>${esc(LNAME(c))}</option>`;
    const rows = ls.more.map((c) => { const [n, t] = langDone(c); return `<div class="lg-row"><b>${esc(LNAME(c))}</b><span class="muted">${n} of ${t} translated</span>
        <button class="btn sm" data-lgtr="${c}">${ic("pen")} Translate</button><button class="btn sm ghost" data-lgsee="${c}">${ic("eye")} See it</button><button class="icon-btn" data-lgdel="${c}" title="Remove ${esc(LNAME(c))}">${ic("trash")}</button></div>`; }).join("");
    return `<details class="sec" ${ls.more.length ? "open" : ""}><summary>${ic("globe")} Languages</summary><div class="sec-body">
      <p class="muted" style="font-size:13px;margin:0 0 8px">Same site, same design, more languages. Visitors get a language switch, and see their own language first when you have it.</p>
      <label class="lg-base">Written in <select class="input sm" id="lgBase">${R.LANGS.map((l) => opt(l[0], ls.base)).join("")}</select></label>
      ${rows}
      <label class="lg-add">${ic("plus")} Add a language <select class="input sm" id="lgAdd"><option value="">Pick one…</option>${R.LANGS.filter((l) => l[0] !== ls.base && !ls.more.includes(l[0])).map((l) => opt(l[0])).join("")}</select></label>
      ${S.previewLang ? `<p class="muted" style="font-size:12.5px">Preview shows <b>${esc(LNAME(S.previewLang))}</b>. <button class="linkish" data-lgsee="">Back to ${esc(LNAME(ls.base))}</button></p>` : ""}
    </div></details>`;
  }
  function wireLangs(body) {
    const d = S.site.data, setL = (fn) => { const L = Object.assign({ base: "en", more: [] }, d.langs || {}); fn(L); d.langs = L; siteChanged(); drawPanel(); };
    const b = $("#lgBase", body); if (b) b.onchange = () => setL((L) => { L.base = b.value; L.more = (L.more || []).filter((x) => x !== b.value); if (S.previewLang === b.value) S.previewLang = ""; });
    const a = $("#lgAdd", body); if (a) a.onchange = () => { const c = a.value; if (!c) return; setL((L) => { L.more = [...(L.more || []), c]; }); S.previewLang = c; drawPreview(); drawPanel(); translateModal(c); };
    $$("[data-lgtr]", body).forEach((x) => (x.onclick = () => translateModal(x.dataset.lgtr)));
    $$("[data-lgsee]", body).forEach((x) => (x.onclick = () => { S.previewLang = x.dataset.lgsee; drawPreview(); drawPanel(); }));
    $$("[data-lgdel]", body).forEach((x) => (x.onclick = async () => { const c = x.dataset.lgdel; if (!(await confirmBox(`Remove ${LNAME(c)}?`, "Its translations are deleted too. Your main language stays as it is.", "Remove"))) return;
      if (d.tr) delete d.tr[c]; if (S.previewLang === c) S.previewLang = ""; setL((L) => { L.more = (L.more || []).filter((y) => y !== c); }); }));
  }
  async function puterTranslate(texts, lang) {
    await loadPuter();
    if (!(await window.puter.auth.isSignedIn())) { try { await window.puter.auth.signIn(); } catch (e) { throw { code: "sign_in" }; } if (!(await window.puter.auth.isSignedIn())) throw { code: "sign_in" }; }
    const prompt = `Translate each string in this JSON array into ${LNAME(lang)} for a personal website. Keep the meaning, tone, names, links, numbers and any markdown or symbols like ** [ ] ( ) # exactly. Reply with only a JSON array of the same length, in the same order.\n\n${JSON.stringify(texts)}`;
    let last;
    for (const model of PUTER_MODELS) {
      try {
        const r = await window.puter.ai.chat(prompt, { model });
        const c = r && r.message && r.message.content;
        const t = typeof r === "string" ? r : typeof c === "string" ? c : Array.isArray(c) ? c.map((x) => (x && x.text) || "").join("") : (r && r.text) || "";
        const arr = JSON.parse(t.slice(t.indexOf("["), t.lastIndexOf("]") + 1));
        if (Array.isArray(arr) && arr.length === texts.length) return arr.map(String);
      } catch (e) { last = e; }
    }
    throw last || new Error("empty");
  }
  function translateModal(c) {
    const d = S.site.data; d.tr = d.tr || {}; const tr = (d.tr[c] = d.tr[c] || {});
    const all = langTexts(), long = (t) => t.length > 70 || t.includes("\n");
    const md = modal(`<h2>${ic("globe")} ${esc(LNAME(c))}</h2><p class="sub">Write each text in ${esc(LNAME(c))}. Leave one empty and visitors see your original there. Section titles like "Experience" are done for you in many languages.</p>
      <div class="id-ai"><button class="btn sm" id="trAi">${ic("sparkle")} Translate the empty ones (Puter AI)</button><span class="muted">Optional. Needs a free Puter account; your texts go to Puter's AI. Check the result, AI can slip.</span></div>
      <p class="muted" id="trCount" style="font-size:13px"></p>
      <div class="tr-list">${all.map((t, i) => `<div class="tr-row"><div class="tr-src">${esc(t.length > 400 ? t.slice(0, 400) + "…" : t)}</div>
        ${long(t) ? `<textarea class="input" rows="${Math.min(8, 2 + Math.floor(t.length / 90))}" data-tri="${i}" lang="${c}">${esc(tr[t] || "")}</textarea>` : `<input class="input" data-tri="${i}" lang="${c}" value="${esc(tr[t] || "")}">`}</div>`).join("") || `<p class="muted">Nothing to translate yet. Add some words first.</p>`}</div>
      <div class="foot"><button class="btn primary" data-close>Done</button></div>`, { wide: true, onClose: () => { if (S.tab === "publish") drawPanel(); } });
    const count = () => { const [n, t] = langDone(c); $("#trCount", md.el).textContent = `${n} of ${t} translated`; };
    count();
    $$("[data-tri]", md.el).forEach((x) => (x.oninput = () => { const t = all[+x.dataset.tri]; if (x.value.trim()) tr[t] = x.value; else delete tr[t]; siteChanged("type"); count(); clearTimeout(md._t); md._t = setTimeout(drawPreview, 500); }));
    $("#trAi", md.el).onclick = async (e) => {
      const btn = e.currentTarget, todo = all.filter((t) => !(tr[t] && String(tr[t]).trim()));
      if (!todo.length) return toast("Everything already has a translation.");
      btn.disabled = true; const was = btn.innerHTML; btn.textContent = "Translating…";
      try {
        for (let i = 0; i < todo.length; i += 25) {
          const part = todo.slice(i, i + 25), out = await puterTranslate(part, c);
          part.forEach((t, j) => { if (out[j] && out[j].trim()) { tr[t] = out[j]; const el = $(`[data-tri="${all.indexOf(t)}"]`, md.el); if (el) el.value = out[j]; } });
          count();
        }
        siteChanged("type"); drawPreview(); toast("Done. Give it a quick read.");
      } catch (err) { toast(err && err.code === "sign_in" ? "Sign in to Puter to use the AI, or type them yourself." : "The AI didn't answer. Try again, or type them yourself."); }
      btn.disabled = false; btn.innerHTML = was;
    };
  }

  function postsPanel() {
    const posts = sortPosts(S.posts);
    return `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
        <b>${posts.length} post${posts.length === 1 ? "" : "s"}</b><button class="btn sm primary" id="newPost">+ New post</button></div>
      ${posts.length ? posts.map((p) => `<div class="post-row" data-post="${p.id}" tabindex="0" role="button">
          <div class="t"><b>${esc(p.title || "Untitled")}</b><span>${p.published ? (p.published_at && Date.parse(p.published_at) > Date.now() ? "Scheduled for " : "Published ") + esc(R.fmtDate(p.published_at)) : "Draft · only you can see it"}</span></div>
          <span class="badge ${p.published ? "live" : "draft"}">${p.published ? "Live" : "Draft"}</span></div>`).join("")
        : `<p class="muted">No posts yet. Your first one is a click away.</p>`}
      ${!S.site.published && posts.some((p) => p.published) ? `<p class="muted" style="font-size:13px">Tip: your blog itself isn't live yet. Press <b>Go live</b>.</p>` : ""}
      ${commentsBox()}`;
  }
  /* ---------- comments: the blog's setting and the moderation list ---------- */
  /** A first post goes "live" while the blog itself is still offline: offer the one missing switch. */
  /** Where the face is, as "x% y%" (set by tapping the photo in "Center my face"). */
  function phFocus(d) { const f = d && d.style && d.style.photoFocus; return Array.isArray(f) ? `${f[0]}% ${f[1]}%` : "50% 50%"; }
  /** One tap on the face: every round or square photo crop centers on that spot. */
  function photoFramer(src) {
    const img = R.safeImg(src); if (!img) return;
    const m = modal(`<h2>Center my face</h2><p class="sub">Tap the middle of your face. Round and square photo spots will center there.</p>
      <div class="pf-wrap"><div class="pf-full"><img src="${esc(img)}" alt="Your photo"><i class="pf-dot"></i></div>
        <div class="pf-out"><div class="ph-prev pf-c"><img src="${esc(img)}" alt=""></div><div class="ph-prev pf-s"><img src="${esc(img)}" alt=""></div><small class="muted">How it looks</small></div></div>
      <div class="foot"><button class="btn ghost" id="pfReset">Reset</button><button class="btn primary" data-close>Done</button></div>`, { onClose: () => redrawKeepOpen() });
    const d = S.site.data, full = $(".pf-full", m.el), dot = $(".pf-dot", m.el);
    const show = () => { const p = phFocus(d), f = (d.style && d.style.photoFocus) || [50, 50];
      dot.style.left = f[0] + "%"; dot.style.top = f[1] + "%"; $$(".pf-out img", m.el).forEach((x) => (x.style.objectPosition = p)); };
    full.onclick = (e) => { const im = $("img", full).getBoundingClientRect();
      const x = Math.round(Math.min(100, Math.max(0, (e.clientX - im.left) / im.width * 100))), y = Math.round(Math.min(100, Math.max(0, (e.clientY - im.top) / im.height * 100)));
      d.style = d.style || {}; d.style.photoFocus = [x, y]; show(); siteChanged(); };
    $("#pfReset", m.el).onclick = () => { if (d.style) d.style.photoFocus = undefined; show(); siteChanged(); };
    // Any size photo shows at a comfortable size (fits a 300px box), so the tap lands where it looks.
    const fit = () => { const im = $("img", full), k = Math.min(300 / (im.naturalWidth || 1), 300 / (im.naturalHeight || 1), window.innerWidth * .7 / (im.naturalWidth || 1));
      im.style.width = Math.round(im.naturalWidth * k) + "px"; im.style.height = Math.round(im.naturalHeight * k) + "px"; };
    const im0 = $("img", full); im0.complete ? fit() : (im0.onload = fit);
    show();
  }
  function blogOfflineNudge() {
    const m = modal(`<h2>Post published. One more switch.</h2><p class="sub">Your blog itself isn't live yet, so readers can't see this post. Put the blog live now?</p>
      <div class="foot"><button class="btn" data-close>Later</button><button class="btn primary" id="nudgeLive">Put my blog live</button></div>`);
    $("#nudgeLive", m.el).onclick = async () => {
      const s = S.site; m.close(); await flushSaves();
      const { error } = await sb.from("genius_sites").update({ published: true }).eq("id", s.id);
      if (error) return toast(why(error));
      s.published = true; saveVersion("Went live", false); drawEditor(); toast("Your blog and your post are live!");
    };
  }
  function commentsBox() {
    const mode = S.site.data.commentMode || "open", c = S.comments;
    const postTitle = (id) => { const p = S.posts.find((x) => x.id === id); return p ? p.title || "Untitled" : "a deleted post"; };
    const waiting = c && c.filter((x) => x.status === "pending").length;
    const rows = !c ? `<p class="muted">Loading comments…</p>` : c.error ? `<p class="muted">${esc(c.error)}</p>` : !c.length ? `<p class="muted">No comments yet. They'll show up here.</p>`
      : c.slice().sort((a, b) => (a.status === "pending" ? 0 : 1) - (b.status === "pending" ? 0 : 1) || new Date(b.created_at) - new Date(a.created_at)).slice(0, 60).map((x) => `
        <div class="cm-row ${x.status}"><div class="cm-h"><b>${esc(x.name)}</b><span>on ${esc(postTitle(x.post_id))} · ${esc(ago(x.created_at))}</span>
          <em class="cm-st">${x.status === "pending" ? "Waiting for you" : x.status === "hidden" ? "Hidden" : "Showing"}</em></div>
          <p>${esc(x.body)}</p>
          <div class="cm-act">${x.status !== "approved" ? `<button class="btn sm" data-cmset="${x.id}:approved">${ic("check")} Show</button>` : ""}
            ${x.status !== "hidden" ? `<button class="btn sm ghost" data-cmset="${x.id}:hidden">${ic("eyeoff")} Hide</button>` : ""}
            <button class="btn sm ghost" data-cmdel="${x.id}">${ic("trash")} Delete</button></div></div>`).join("");
    return `<details class="sec cm-box" ${waiting ? "open" : ""}><summary>Comments${waiting ? ` <span class="cm-badge">${waiting} waiting</span>` : ""}</summary><div class="sec-body">
      <div class="seg sm cm-mode">${[["open", "Open"], ["review", "I approve each one"], ["off", "Off"]].map(([v, l]) => `<button data-cmmode="${v}" class="${mode === v ? "on" : ""}">${l}</button>`).join("")}</div>
      <p class="muted" style="font-size:12.5px;margin:6px 0 10px">${mode === "open" ? "Comments show right away. Ones with links or spammy words wait for you." : mode === "review" ? "Every comment waits until you press Show." : "Nobody can comment on this blog."}</p>
      ${rows}</div></details>`;
  }
  async function loadComments() {
    const { data, error } = await sb.from("genius_comments").select("id,post_id,name,body,status,created_at").eq("site_id", S.site.id).order("created_at", { ascending: false }).limit(200);
    S.comments = error ? Object.assign([], { error: /relation|does not exist|schema cache/i.test(error.message || "") ? "Comments are being switched on. Check back soon." : why(error) }) : data || [];
    if (S.tab === "posts" && !S.postId) redrawKeepOpen();
  }

  function postPanel() {
    const p = S.posts.find((x) => x.id === S.postId);
    const url = liveUrl(S.site.slug, p.slug);
    return `<button class="btn sm ghost" id="backPosts" style="margin-bottom:10px">← All posts</button>
      <div class="publish-box">
        <label class="switch"><input type="checkbox" id="postPub" ${p.published ? "checked" : ""}> <span>${p.published ? (p.published_at && Date.parse(p.published_at) > Date.now() ? "Scheduled" : "Published") : "Draft"}</span></label>
        <details class="sched"${p.published_at && Date.parse(p.published_at) > Date.now() ? " open" : ""}><summary>${ic("clock")} Publish later</summary>
          <div class="pick-row"><input class="input sm" type="datetime-local" id="pWhen" value="${p.published_at && Date.parse(p.published_at) > Date.now() ? localDT(p.published_at) : ""}">${p.published_at && Date.parse(p.published_at) > Date.now() ? `<button class="btn sm ghost" id="pWhenNow">Publish now instead</button>` : ""}</div>
          <small class="muted">Pick a day and time. It appears on your blog by itself then.</small></details>
        <label class="switch start-pin" title="Shown at the top of your blog for first-time visitors"><input type="checkbox" id="postPin" ${(S.site.data.startHere || []).includes(p.id) ? "checked" : ""}> <span>${ic("pin")} Show in "Start here"</span></label>
        <label class="switch" title="Readers can leave comments under this post"><input type="checkbox" id="postCm" ${(S.site.data.commentsOff || []).includes(p.id) || S.site.data.commentMode === "off" ? "" : "checked"} ${S.site.data.commentMode === "off" ? "disabled" : ""}> <span>Comments${S.site.data.commentMode === "off" ? " (off for the whole blog)" : ""}</span></label>
        ${p.published && S.site.published ? `<div class="live-link"><a href="${esc(url)}" target="_blank" rel="noopener">${esc(url)}</a><button class="btn sm" id="copyPost">Copy</button></div>` : ""}
        ${p.published && !S.site.published ? `<p class="muted" style="margin:8px 0 0;font-size:13px">Visitors will see it once your blog is live (press <b>Go live</b>).</p>` : ""}
      </div>
      <label class="field"><span>Title</span><input class="input" id="pTitle" value="${esc(p.title)}" maxlength="200" placeholder="A catchy title"></label>
      <label class="field"><span>Post address</span><input class="input" id="pSlug" value="${esc(p.slug)}" maxlength="80" spellcheck="false">
        <small>Part of the link to this post. Lowercase letters, numbers and dashes.</small><p class="err" id="postSlugErr" hidden>Another post already uses that address.</p></label>
      <label class="field"><span>Topics <small class="muted">(optional, separated by commas)</small></span><input class="input" id="pTags" value="${esc(((S.site.data.postTags || {})[p.id] || []).join(", "))}" maxlength="160" placeholder="travel, food, tips">
        <small>Readers can tap a topic to see related posts.</small></label>
      <label class="field"><span>Cover photo link (optional)</span><div class="pick-row"><input class="input" id="pCover" value="${esc(p.cover_url)}" maxlength="500" placeholder="https://…/photo.jpg"><button type="button" class="btn sm" id="pCoverPick">${ic("image")} Pick</button></div></label>
      <div class="field"><span class="flabel">Your post</span>
        <div class="wmodes"><button type="button" data-wm="focus" title="Full-screen writing with nothing else around">${ic("target")} Focus</button><button type="button" data-wm="starter" title="Start from a structure">${ic("blocks")} Starters</button><button type="button" data-wm="review" class="${S.proofOpen ? "on" : ""}" title="Proofread and check readability">${ic("search")} Review</button><button type="button" data-wm="ideas" title="Turn rough notes into a paragraph">${ic("bulb")} Ideas → paragraph</button><button type="button" data-wm="fx" title="Add a scroll, sticky note, book, letter, confetti or curtain">${ic("gift")} Surprises</button></div>
        ${mdBar()}<textarea class="input tall" id="pBody" maxlength="100000" spellcheck="true" placeholder="Start writing…">${esc(p.body)}</textarea>
        <div class="wcount" id="wCount"></div><div id="proofBox"${S.proofOpen ? "" : " hidden"}></div></div>
      ${mdHelp()}
      <label class="field"><span>Short summary (optional)</span><textarea class="input" id="pExcerpt" maxlength="400" placeholder="Shown in the post list. Leave empty to use the first lines.">${esc(p.excerpt)}</textarea></label>
      <button class="btn sm danger" id="delPost">Delete this post</button>`;
  }

  /** Shrinks a photo from the device so it fits comfortably in the saved site (max 520px, JPEG). */
  function readPhoto(file) {
    return new Promise((res, rej) => {
      if (!file || !/^image\//.test(file.type)) return rej(new Error("Please pick a photo file."));
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const max = 520, k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); res(c.toDataURL("image/jpeg", 0.82));
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("That photo couldn't be opened.")); };
      img.src = url;
    });
  }

  function uniqueSlug(base, taken, max = 60) {
    const b = R.slugify(base, max) || "page"; let s = b, n = 1;
    while (taken.includes(s)) s = b.slice(0, max - 4) + "-" + ++n;
    return s;
  }
  const move = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return false; [arr[i], arr[j]] = [arr[j], arr[i]]; return true; };

  function wirePanel() {
    const s = S.site, d = s.data, body = $("#panelBody"), on = (sel, ev, fn) => $$(sel, body).forEach((el) => el.addEventListener(ev, (e) => fn(el, e)));
    on("[data-ckgo]", "click", (el) => { const [k, i] = el.dataset.ckgo.split(":"); const it = S.check && S.check[k] && S.check[k][+i]; if (it && it.go) checkGo(it.go); });
    on("[data-goto-check]", "click", () => { S.tab = "check"; drawEditor(); });
    if (S.tab === "history") wireHistory(body);
    if (S.tab === "check") { wireAts(body); if (S.site.kind === "resume") wireJobs(body); }
    if (S.tab === "graphics") wireGraphics(body);
    if (S.tab === "element") wireElement(body);
    if (S.tab === "sound") wireSound(body);
    const mt = $("#museToggle", body); if (mt) mt.onchange = () => { localStorage.setItem("genius.muse", mt.checked ? "on" : "off"); drawEditor(); };
    // content fields
    on("[data-path]", "input", (el) => {
      setPath(d, el.dataset.path, el.value);
      const head = el.closest(".repeat");
      if (head && S.tab === "content") { const sec = RESUME_FIELDS.find((x) => x.list === el.dataset.path.split(".")[0]); const n = +el.dataset.path.split(".")[1];
        if (sec) $(".repeat-head b", head).textContent = sec.label(d[sec.list][n] || {}); }
      if ((el.dataset.path === "name" && !d.docName) || el.dataset.path === "blogName") $("#stTitle").textContent = el.value || "Untitled";
      siteChanged("type");
    });
    const moYr = (path) => { const mo = $(`[data-mo="${path}"]`, body), yr = $(`[data-yr="${path}"]`, body);
      setPath(d, path, yr && yr.value ? (mo && mo.value ? mo.value + " " + yr.value : yr.value) : ""); siteChanged(); };
    on("[data-mo]", "change", (el) => moYr(el.dataset.mo));
    on("[data-yr]", "change", (el) => moYr(el.dataset.yr));
    on("[data-cur]", "change", (el) => { setPath(d, el.dataset.cur, el.checked ? "Present" : ""); siteChanged(); redrawKeepOpen(); });
    on("#hlSuggest", "click", () => {
      const sug = R.suggestHighlights(d); if (!sug.length) return toast("Add a job or two with numbers first, and I'll find your best lines.");
      d.highlights = sug.join("\n"); siteChanged(); redrawKeepOpen(); toast("Highlights picked from your resume. Tweak them so they sound like you.");
    });
    on("[data-photo]", "change", async (el) => {
      try { setPath(d, el.dataset.photo, await readPhoto(el.files[0])); siteChanged(); redrawKeepOpen(); toast("Photo added. Try a frame in Design!"); }
      catch (e) { toast(e.message); }
    });
    on("[data-priv]", "click", (el) => {
      const k = el.dataset.priv, set = R.privateSet(d);
      set.has(k) ? set.delete(k) : set.add(k); d.private = [...set]; if (!d.private.length) delete d.private;
      siteChanged(); redrawKeepOpen(); toast(set.has(k) ? `${PRIV_NAMES[k]} is private now. Only your PDF shows it.` : `${PRIV_NAMES[k]} shows on your website again.`);
    });
    const syp = $("#syncPick", body); if (syp) syp.onclick = syncPicker;
    const gdo = $("#gdOpen", body); if (gdo) gdo.onclick = () => guideModal(false);
    const gdt = $("#gdThink", body); if (gdt) gdt.onclick = () => guideModal(true);
    on("[data-photo-frame]", "click", (el) => photoFramer(getPath(d, el.dataset.photoFrame)));
    on("[data-photo-clear]", "click", (el) => { setPath(d, el.dataset.photoClear, ""); siteChanged(); redrawKeepOpen(); });
    on("[data-add]", "click", (el) => { const k = el.dataset.add; if (!Array.isArray(d[k])) d[k] = []; d[k].push({}); siteChanged(); redrawKeepOpen(); });
    on("[data-dupe]", "click", (el) => { const [k, n] = el.dataset.dupe.split(":"); d[k].splice(+n + 1, 0, JSON.parse(JSON.stringify(d[k][+n] || {}))); siteChanged(); redrawKeepOpen(); toast("Copied. Edit the new one below."); });
    on("[data-remove]", "click", (el) => { const [k, n] = el.dataset.remove.split(":"); d[k].splice(+n, 1); siteChanged(); redrawKeepOpen(); });
    on("[data-move]", "click", (el) => { const [k, n, dd] = el.dataset.move.split(":"); if (move(d[k], +n, +dd)) { siteChanged(); redrawKeepOpen(); } });
    // templates
    on("[data-occ]", "click", (el) => { S.tplFilter = el.dataset.occ; drawPanel(); });
    on(".tpl[data-tpl]", "click", (el) => { s.template = el.dataset.tpl; siteChanged(); $$(".tpl", body).forEach((x) => x.classList.toggle("on", x === el)); toast("Template switched. Undo with the undo arrow if you miss the old one."); });
    // design
    on("[data-kit]", "click", (el) => {
      const k = R.STYLE_KITS.find((x) => x.id === el.dataset.kit), st = style();
      if (!k) { d.accent = ""; ["bg", "text", "headFont", "bodyFont"].forEach((x) => delete st[x]); }
      else { d.accent = k.accent; Object.assign(st, { bg: k.bg, text: k.text, headFont: k.headFont, bodyFont: k.bodyFont }); }
      siteChanged(); redrawKeepOpen();
    });
    const color = (attr, set) => {
      on(`[${attr}]`, "click", (el) => { set(el.getAttribute(attr)); siteChanged(); redrawKeepOpen(); });
      on(`[${attr}-pick]`, "input", (el) => { set(el.value); siteChanged("type"); });
      on(`[${attr}-pick]`, "change", () => redrawKeepOpen());
    };
    color("data-accent", (v) => { d.accent = v; });
    color("data-bg", (v) => { style().bg = v; });
    color("data-text", (v) => { style().text = v; });
    ["headFont", "bodyFont"].forEach((k) => { const el = $("#" + k, body); if (el) el.onchange = () => { style()[k] = el.value; siteChanged(); }; });
    const fit = $("#fitOne", body); if (fit) fit.onclick = () => { Object.assign(style(), { density: "compact", textSize: "s" }); siteChanged(); drawPanel(); toast("Squeezed: snug spacing and smaller text. Check it in the PDF preview."); };
    on("[data-st]", "click", (el) => { style()[el.dataset.st] = el.dataset.v; siteChanged(); $$(`[data-st="${el.dataset.st}"]`, body).forEach((x) => x.classList.toggle("on", x === el)); });
    // sections
    on("[data-eye]", "click", (el) => { const h = new Set(d.hidden || []), k = el.dataset.eye; h.has(k) ? h.delete(k) : h.add(k); d.hidden = [...h]; siteChanged(); redrawKeepOpen(); });
    on("[data-order]", "click", (el) => { const [i, dd] = el.dataset.order.split(":").map(Number); const o = R.resumeOrder(d); if (move(o, i, dd)) { d.order = o; siteChanged(); redrawKeepOpen(); } });
    on("[data-rename]", "input", (el) => { d.titles = d.titles || {}; d.titles[el.dataset.rename] = el.value; siteChanged("type"); });
    on("[data-cs]", "input", (el) => { const [id, f] = el.dataset.cs.split(":"); const c = (d.custom || []).find((x) => x.id === id); if (c) { c[f] = el.value; siteChanged("type"); } });
    on("[data-delsec]", "click", async (el) => { const c = (d.custom || []).find((x) => x.id === el.dataset.delsec); if (!(await confirmBox("Delete this section?", `"${c.title || "Untitled"}" will be removed. You can undo it.`))) return; d.custom = d.custom.filter((x) => x !== c); siteChanged(); redrawKeepOpen(); });
    on("[data-newsec]", "click", (el) => {
      const t = el.dataset.newsec, id = Math.random().toString(36).slice(2, 8);
      const starter = { Awards: "- **Award name**, Who gave it · 2025", Certifications: "- **Certificate**, Issuer · 2024", Volunteering: "- **Role**, Organization · 2023: what you did", Interests: "Photography, hiking, baking", References: "Available on request.", Publications: "- *Title of paper*, Journal · 2024" }[t] || "";
      d.custom = d.custom || []; d.custom.push({ id, title: t === "Custom" ? "" : t, body: starter });
      siteChanged(); redrawKeepOpen(); const ta = $(`[data-cs="${id}:${t === "Custom" ? "title" : "body"}"]`, body); ta && ta.focus();
    });
    makeSortable($("#secList", body), (from, to) => { const o = R.resumeOrder(d); moveTo(o, from, to); d.order = o; siteChanged(); redrawKeepOpen(); });
    makeSortable($("#pageList", body), (from, to) => { moveTo(d.pages, from, to); siteChanged(); drawPanel(); });
    const hc = $("#hideContact", body); if (hc) hc.onchange = () => { const h = new Set(d.hidden || []); hc.checked ? h.delete("contact") : h.add("contact"); d.hidden = [...h]; siteChanged(); };
    // pages
    on("[data-newpage]", "click", (el) => {
      const t = el.dataset.newpage, pages = (d.pages = d.pages || []);
      const title = t === "Blank page" ? "New page" : t;
      pages.push({ title, slug: uniqueSlug(title, pages.map((p) => p.slug)), body: PAGE_STARTERS[t] || "" });
      S.pageIdx = pages.length - 1; S.previewView = "page:" + pages[S.pageIdx].slug; siteChanged(); drawPanel();
    });
    on("[data-page]", "click", (el, e) => { if (e.target.closest(".tools,.grip")) return; S.pageIdx = +el.dataset.page; S.previewView = "page:" + d.pages[S.pageIdx].slug; drawPanel(); refreshPreview(); });
    on("[data-pmove]", "click", (el) => { const [i, dd] = el.dataset.pmove.split(":").map(Number); if (move(d.pages, i, dd)) { siteChanged(); drawPanel(); } });
    const lmb = $("#linkMapBtn", body); if (lmb) lmb.onclick = linkMap;
    on("[data-ov]", "click", (el) => {
      const v = el.dataset.ov; S.previewView = v;
      if (el.dataset.ovi != null) { S.pageIdx = +el.dataset.ovi; drawPanel(); }
      else $$("[data-ov]", body).forEach((x) => x.classList.toggle("on", x === el));
      refreshPreview();
    });
    on("[data-ovadd]", "click", () => { const a = $(".add-sec", body); a && a.scrollIntoView({ behavior: "smooth", block: "center" }); a && a.classList.add("ck-flash"); setTimeout(() => a && a.classList.remove("ck-flash"), 1400); });
    const ovs = $("#ovStyle", body); if (ovs) ovs.onclick = () => { S.tab = "design"; drawEditor(); };
    const hl = $("#homeLabel", body); if (hl) hl.oninput = () => { d.homeLabel = hl.value; siteChanged("type"); };
    if (S.tab === "pages" && S.pageIdx != null) wirePage(body);
    if (S.site.kind === "resume") wirePortfolio(body);
    // buttons
    if (S.tab === "buttons") wireButtons(body);
    if (S.tab === "animate") wireAnimate(body);
    // publish
    const pt = $("#pubToggle", body);
    if (pt) pt.onchange = async () => {
      pt.disabled = true; await flushSaves();
      const { error } = await sb.from("genius_sites").update({ published: pt.checked }).eq("id", s.id);
      pt.disabled = false;
      if (error) { pt.checked = !pt.checked; return toast(why(error)); }
      s.published = pt.checked; toast(s.published ? "Your website is live!" : "Taken offline. Only you can see it now.");
      if (s.published) saveVersion("Went live", false);
      drawEditor();
    };
    const cl = $("#copyLive", body); if (cl) cl.onclick = () => copy(liveUrl(s.slug));
    const zb = $("#zipBtn", body); if (zb) zb.onclick = async () => { await flushSaves(); downloadZip(s, S.posts); };
    wireTeam(body);
    const gc = $("[data-gocontact]", body); if (gc) gc.onclick = () => checkGo({ tab: "content", path: "email" });
    const jb = $("#jsonBtn", body); if (jb) jb.onclick = async () => { await flushSaves(); downloadBackup(s, S.posts); };
    if (S.tab === "publish") { wireQr(body); wireLangs(body); }
    const slugIn = $("#slugIn", body);
    if (slugIn) {
      const err = $("#slugErr", body);
      slugIn.oninput = () => { const c = slugIn.selectionStart; slugIn.value = slugIn.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"); slugIn.setSelectionRange(c, c); err.hidden = true; };
      $("#slugSuggest", body).onclick = () => { slugIn.value = R.slugify((s.kind === "resume" ? d.name : d.blogName) || s.title || "", 40) || slugIn.value; slugIn.focus(); };
      $("#slugSave", body).onclick = async () => {
        const v = slugIn.value.replace(/^-+|-+$/g, "");
        if (!/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(v)) { err.textContent = "Use 3 to 40 lowercase letters, numbers or dashes (not starting or ending with a dash)."; err.hidden = false; return; }
        if (v === s.slug) return toast("That's already your address.");
        const { error } = await sb.from("genius_sites").update({ slug: v }).eq("id", s.id);
        if (error) { err.textContent = why(error); err.hidden = false; return; }
        s.slug = v; toast(s.published ? "Address updated. Your old link no longer works." : "Address saved."); drawEditor();
      };
    }
    // comments
    if (S.tab === "posts" && !S.postId && S.comments === undefined) { S.comments = null; loadComments(); }
    on("[data-cmmode]", "click", (el) => { d.commentMode = el.dataset.cmmode; siteChanged(); redrawKeepOpen(); });
    on("[data-cmset]", "click", async (el) => {
      const [id, st] = el.dataset.cmset.split(":");
      const { error } = await sb.from("genius_comments").update({ status: st }).eq("id", id);
      if (error) return toast(why(error));
      const x = (S.comments || []).find((c) => c.id === id); if (x) x.status = st; redrawKeepOpen(); toast(st === "approved" ? "Comment is showing." : "Comment hidden. Visitors can't see it.");
    });
    on("[data-cmdel]", "click", async (el) => {
      if (!(await confirmBox("Delete this comment for good?"))) return;
      const { error } = await sb.from("genius_comments").delete().eq("id", el.dataset.cmdel);
      if (error) return toast(why(error));
      S.comments = (S.comments || []).filter((c) => c.id !== el.dataset.cmdel); redrawKeepOpen(); toast("Comment deleted.");
    });
    const pc = $("#postCm", body);
    if (pc) pc.onchange = () => {
      const off = new Set(d.commentsOff || []); pc.checked ? off.delete(S.postId) : off.add(S.postId); d.commentsOff = [...off];
      siteChanged(); toast(pc.checked ? "Comments are on for this post." : "Comments are off for this post.");
    };
    // posts
    const np = $("#newPost", body);
    if (np) np.onclick = async () => {
      np.disabled = true;
      let n = 1, slug = "new-post"; while (S.posts.some((p) => p.slug === slug)) slug = "new-post-" + ++n;
      const { data, error } = await sb.from("genius_posts").insert({ site_id: s.id, user_id: s.user_id || undefined, title: "", slug, body: "", published: false }).select(POST_COLS).single();
      np.disabled = false;
      if (error) return toast(why(error));
      S.posts.push(data); go(`#/edit/${s.id}/post/${data.id}`);
    };
    $$("[data-post]", body).forEach((r) => {
      const open = () => go(`#/edit/${s.id}/post/${r.dataset.post}`);
      r.onclick = open; r.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } };
    });
    if (S.postId) wirePost(body);
  }
  function redrawKeepOpen() {
    const pb = $("#panelBody"); if (!pb) return;
    const open = $$("details.sec", pb).map((x) => x.open), y = $(".st-panel").scrollTop;
    drawPanel();
    $$("details.sec", $("#panelBody")).forEach((x, i) => { if (open[i] !== undefined) x.open = open[i]; });
    $(".st-panel").scrollTop = y;
  }

  function wirePage(body) {
    const d = S.site.data, p = d.pages[S.pageIdx];
    const fixButtons = (from, to) => (d.buttons || []).forEach((b) => { if (b.to === "page:" + from) b.to = to ? "page:" + to : ""; });
    $("#backPages", body).onclick = () => { S.pageIdx = null; drawPanel(); };
    $("#pgTitle", body).oninput = (e) => { p.title = e.target.value; siteChanged("type"); };
    const pgOrig = p.slug;
    $("#pgSlug", body).oninput = (e) => {
      const v = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"); if (v !== e.target.value) e.target.value = v;
      const clean = v.replace(/^-+|-+$/g, ""); if (!clean || d.pages.some((x) => x !== p && x.slug === clean)) return;
      if (S.site.published) remember(d, "page:" + pgOrig, "page:" + clean);
      fixButtons(p.slug, clean); p.slug = clean; S.previewView = "page:" + clean; siteChanged("type");
    };
    const ta = $("#pgBody", body);
    ta.oninput = () => { p.body = ta.value; siteChanged("type"); };
    $$("[data-md]", body).forEach((b) => b.onclick = async () => { if (b.dataset.md === "img") { const u = await pickPicture(); if (!u) return; mdImage(ta, u); } else if (b.dataset.md === "a") { const sel = [ta.selectionStart, ta.selectionEnd]; const u = await pickLink(null, "Link these words to…"); if (!u) return; ta.focus(); ta.setSelectionRange(sel[0], sel[1]); mdLink(ta, u); } else mdInsert(ta, b.dataset.md); p.body = ta.value; siteChanged(); });
    const look = () => (p.look = p.look || {}), lookDone = () => { if (p.look && !Object.keys(p.look).length) delete p.look; siteChanged(); drawPanel(); };
    const same = $("#plSame", body); if (same) same.onchange = () => { if (same.checked) delete p.look; else p.look = { _own: 1 }; siteChanged(); drawPanel(); };
    [["data-placc", "accent"], ["data-plbg", "bg"], ["data-pltext", "text"]].forEach(([a, k]) => {
      $$(`[${a}]`, body).forEach((b) => b.onclick = () => { const v = b.getAttribute(a); if (v) look()[k] = v; else delete look()[k]; lookDone(); });
      const pk = $(`[${a}-pick]`, body); if (pk) pk.onchange = () => { look()[k] = pk.value; lookDone(); };
    });
    const plf = $("#plFont", body); if (plf) plf.onchange = () => { if (plf.value) look().headFont = plf.value; else delete look().headFont; lookDone(); };
    const pla = $("#plAll", body); if (pla) pla.onclick = () => {
      const L = p.look || {}, st = (d.style = d.style || {}), eff = R.pageLook(d, "page:" + p.slug).style || {};
      if (L.accent) d.accent = L.accent; if (L.bg) { st.bg = L.bg; delete st.bgPattern; if (eff.text) st.text = eff.text; } if (L.text) st.text = L.text; if (L.headFont) st.headFont = L.headFont;
      (d.pages || []).forEach((x) => delete x.look); siteChanged(); drawPanel(); toast("Every page now has this look.");
    };
    $("#xferPage", body).onclick = () => transferPage(p, () => { fixButtons(p.slug, null); d.pages.splice(S.pageIdx, 1); S.pageIdx = null; S.previewView = "home"; siteChanged(); drawPanel(); });
    $("#delPage", body).onclick = async () => {
      if (!(await confirmBox("Delete this page?", `"${p.title || "Untitled"}" will be removed. You can undo it.`))) return;
      fixButtons(p.slug, null); d.pages.splice(S.pageIdx, 1); S.pageIdx = null; S.previewView = "home"; siteChanged(); drawPanel();
    };
  }

  /** Old address → new address, so shared links keep working after a rename. */
  function remember(d, from, to) {
    const m = (d.moved = d.moved || {});
    Object.keys(m).forEach((k) => { if (m[k] === from) m[k] = to; });
    if (from === to) delete m[from]; else m[from] = to;
    Object.keys(m).forEach((k) => { if (k === m[k]) delete m[k]; });
    if (!Object.keys(m).length) delete d.moved;
  }
  const localDT = (iso) => { const t = new Date(iso); return new Date(t - t.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
  function wirePost(body) {
    const s = S.site, p = S.posts.find((x) => x.id === S.postId);
    let slugTouched = !(p.slug === R.slugify(p.title, 80) || /^new-post(-\d+)?$/.test(p.slug) || p.slug === "my-first-post");
    if (p.published) slugTouched = true;   // never change a live post's link by surprise
    $("#backPosts", body).onclick = () => go("#/edit/" + s.id);
    $("#pTitle", body).oninput = (e) => {
      p.title = e.target.value;
      if (!slugTouched) { const auto = R.slugify(p.title, 80); if (auto) { p.slug = auto; $("#pSlug", body).value = auto; } }
      S.previewView = "post:" + p.slug; postChanged(p);
    };
    const pOrig = p.published ? p.slug : null;
    $("#pSlug", body).oninput = (e) => {
      slugTouched = true;
      const cl = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/^-+|-+$/g, "");
      if (pOrig && cl) { remember(S.site.data, "post:" + pOrig, "post:" + cl); siteChanged("type"); }
      const v = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-");
      if (v !== e.target.value) e.target.value = v;
      const clean = v.replace(/^-+|-+$/g, "");
      if (!clean) return;
      p.slug = clean; S.previewView = "post:" + p.slug; postChanged(p);
    };
    $("#pTags", body).oninput = (e) => {
      const d = S.site.data, tg = [...new Set(e.target.value.split(",").map((x) => x.trim().slice(0, 30)).filter(Boolean))].slice(0, 8);
      d.postTags = d.postTags || {}; if (tg.length) d.postTags[p.id] = tg; else delete d.postTags[p.id]; siteChanged("type");
    };
    const when = $("#pWhen", body); if (when) when.onchange = () => {
      const t = Date.parse(when.value); if (!when.value || isNaN(t)) return;
      if (t <= Date.now()) { toast("Pick a time in the future, or just switch it to Published."); return; }
      p.published = true; p.published_at = new Date(t).toISOString(); p._when = 1; postChanged(p); drawPanel(); toast("Scheduled for " + new Date(t).toLocaleString() + ".");
    };
    const wn = $("#pWhenNow", body); if (wn) wn.onclick = () => { p.published_at = new Date().toISOString(); p._when = 1; postChanged(p); drawPanel(); toast("Published now."); };
    $("#pCover", body).oninput = (e) => { p.cover_url = e.target.value.trim(); postChanged(p); };
    $("#pCoverPick", body).onclick = async (e) => { e.preventDefault(); const u = await pickPicture(); if (!u) return; p.cover_url = u; $("#pCover", body).value = u; postChanged(p); };
    $("#pExcerpt", body).oninput = (e) => { p.excerpt = e.target.value; postChanged(p); };
    const ta = $("#pBody", body);
    ta.oninput = () => { p.body = ta.value; postChanged(p); writeStats(ta); };
    wireWriting(ta, p);
    $$("[data-md]", body).forEach((b) => b.onclick = async () => { if (b.dataset.md === "img") { const u = await pickPicture(); if (!u) return; mdImage(ta, u); } else if (b.dataset.md === "a") { const sel = [ta.selectionStart, ta.selectionEnd]; const u = await pickLink(null, "Link these words to…"); if (!u) return; ta.focus(); ta.setSelectionRange(sel[0], sel[1]); mdLink(ta, u); } else mdInsert(ta, b.dataset.md); p.body = ta.value; postChanged(p); });
    $("#postPin", body).onchange = (e) => {
      const d = S.site.data; let pins = (d.startHere || []).filter((id) => S.posts.some((x) => x.id === id) && id !== p.id);
      if (e.target.checked) { if (pins.length >= 3) pins = pins.slice(1); pins.push(p.id); }
      d.startHere = pins; siteChanged();
      toast(e.target.checked ? (p.published ? "Pinned. First-time visitors see it at the top." : "Pinned. It shows once the post is published.") : "Unpinned.");
    };
    $("#postPub", body).onchange = async (e) => { p.published = e.target.checked; slugTouched = true; postChanged(p); await savePost.flush(); drawPanel(); if (p.published && !S.site.published) return blogOfflineNudge();
      toast(p.published ? "Post published." : "Post moved back to drafts."); };
    const cp = $("#copyPost", body); if (cp) cp.onclick = () => copy(liveUrl(s.slug, p.slug));
    $("#delPost", body).onclick = async () => {
      if (!(await confirmBox("Delete this post?", `"${p.title || "Untitled"}" will be gone for good.`))) return;
      pendingPostIds.delete(p.id);
      const { error } = await sb.from("genius_posts").delete().eq("id", p.id);
      if (error) return toast(why(error));
      S.posts = S.posts.filter((x) => x.id !== p.id); toast("Post deleted."); go("#/edit/" + s.id);
    };
  }
  /** Inserts a picture and selects its description so people type real alt text. */
  function mdImage(ta, url) {
    const a = ta.selectionStart, b = ta.selectionEnd, ph = "describe the picture";
    const lead = a > 0 && ta.value[a - 1] !== "\n" ? "\n\n" : "";
    const ins = `${lead}![${ph}](${url})\n`;
    ta.value = ta.value.slice(0, a) + ins + ta.value.slice(b); ta.focus();
    const st = a + lead.length + 2; ta.setSelectionRange(st, st + ph.length);
    toast("Now type what the picture shows. It helps blind readers and search engines.");
  }
  function mdLink(ta, to) {
    const a = ta.selectionStart, b = ta.selectionEnd, words = ta.value.slice(a, b) || "link text", ins = `[${words}](${to})`;
    ta.value = ta.value.slice(0, a) + ins + ta.value.slice(b);
    ta.setSelectionRange(a + 1, a + 1 + words.length);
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
    else if (kind === "u") wrap("++", "++", "underlined text");
    else if (kind === "s") wrap("~~", "~~", "crossed-out text");
    else if (kind === "mark") wrap("==", "==", "highlighted text");
    else if (kind === "case") {
      if (!sel) { toast("Select some words first."); ins = ""; cursor = [a, a]; }
      else { const title = sel.toLowerCase().replace(/(^|[\s(\-"“])(\p{L})/gu, (m, p1, c) => p1 + c.toUpperCase());
        ins = sel === sel.toUpperCase() && sel !== sel.toLowerCase() ? sel.toLowerCase() : sel === sel.toLowerCase() ? title : sel.toUpperCase(); cursor = [a, a + ins.length]; }
    }
    else if (kind === "a") wrap("[", "](https://)", "link text");
    else if (kind === "img") { ins = `![${sel || "description"}](https://)`; cursor = [a + ins.length - 9, a + ins.length - 1]; }
    else if (kind === "hr") { ins = "\n\n---\n\n"; cursor = [a + ins.length, a + ins.length]; }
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
    window.__geniusStarted = true;
    // A slow network shouldn't keep the home page hidden: give the sign-in check a few seconds, then carry on.
    const ses = await Promise.race([sb.auth.getSession().then((r) => r.data.session).catch(() => null), new Promise((r) => setTimeout(() => r(undefined), 5000))]);
    S.user = ses ? ses.user : null;
    if (ses === undefined) sb.auth.getSession().then((r) => { const u = r.data.session && r.data.session.user; if (u && !S.user) { S.user = u; route(); } }).catch(() => {});
    window.addEventListener("hashchange", route);
    // Undo / redo in the editor (text boxes keep their own undo).
    // Arrow keys nudge the selected sticker (Shift = bigger steps).
    document.addEventListener("keydown", (e) => {
      if (!S.site || S.tab !== "graphics" || S.stkSel == null || !/^(Delete|Backspace)$/.test(e.key)) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || "")) return;
      const st = S.site.data.stickers || []; if (!st[S.stkSel]) return;
      e.preventDefault(); st.splice(S.stkSel, 1); S.stkSel = null; siteChanged(); drawPanel(); toast("Removed. Ctrl+Z brings it back.");
    });
    document.addEventListener("keydown", (e) => {
      if (!S.site || S.tab !== "graphics" || S.stkSel == null || !/^Arrow/.test(e.key)) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || "")) return;
      const k = (S.site.data.stickers || [])[S.stkSel]; if (!k) return;
      e.preventDefault(); nudgeSticker(k, e.key.slice(5).toLowerCase(), e.shiftKey ? 10 : 1);
    });
    document.addEventListener("keydown", (e) => {
      if (!S.site || !(e.ctrlKey || e.metaKey)) return;
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || "");
      const k = e.key.toLowerCase();
      if (k === "f" && !e.shiftKey) { e.preventDefault(); return findReplace(); }
      const ae = document.activeElement;
      if (typing && ae.tagName === "TEXTAREA" && ae.parentElement && ae.parentElement.querySelector(".md-bar") && ["b", "i", "u", "k"].includes(k)) {
        const btn = ae.parentElement.querySelector(`[data-md="${k === "k" ? "a" : k}"]`); if (btn) { e.preventDefault(); btn.click(); } return;
      }
      if (typing) return;
      const stk = S.tab === "graphics" && S.stkSel != null && (S.site.data.stickers || [])[S.stkSel];
      if (stk && (k === "c" || k === "d")) { e.preventDefault(); S.clip = clone(stk); if (k === "d") pasteSticker(); else toast("Copied. Press Ctrl+V to paste."); return; }
      if (k === "v" && S.tab === "graphics" && S.clip) { e.preventDefault(); return pasteSticker(); }
      if (k === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
      else if (k === "y" || (k === "z" && e.shiftKey)) { e.preventDefault(); redo(); }
    });
    // So the font menu can show each font in its own style.
    const fl = document.createElement("link"); fl.rel = "stylesheet"; fl.href = R.fontsUrl(R.FONT_CHOICES.map((f) => f.id)); document.head.appendChild(fl);
    window.addEventListener("beforeunload", (e) => { if (S._dirtySite || pendingPostIds.size) { flushSaves(); e.preventDefault(); e.returnValue = ""; } });
    if (!location.hash && S.user) location.replace("#/sites"); else route();
  }
  start().catch((e) => { console.error(e); $("#app").innerHTML = `<div class="loading">${esc(why(e))}</div>`; });
})();
