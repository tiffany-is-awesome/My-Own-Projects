/* ---------- How to use: a short tour that spotlights the real buttons (like Tiffo's) ---------- */
const Tour = (() => {
  const STEPS = [
    { tab: "home", el: "nav[aria-label=Sections] [data-tab=kitchen]", title: "Start with your kitchen", text: "Koken only suggests recipes you can make with food you actually have. Your kitchen list lives here." },
    { tab: "kitchen", el: "#quickAdd", title: "Type what you have", text: "Write it the way you'd say it: “6 eggs, 1 kg rice, half a cabbage”. No dates needed: Koken works out how long fresh food usually keeps." },
    { tab: "kitchen", el: ".add-more", title: "Or scan it", text: "Take a photo of your fridge or a receipt, or add one food with all its details. Nothing is added until you've checked the list." },
    { tab: "kitchen", el: "#kitchenList", title: "Everything you have", text: "Food to use first is at the top. Tap − or + to change an amount, or tap a food to edit it, mark it used up or throw it out." },
    { tab: "kitchen", el: "#rescueWrap", title: "Food to use soon", text: "When something needs using, this bar shows how many. Tap it for quick ways to cook it, freeze it or keep it longer." },
    { tab: "kitchen", el: "#basicsFold", title: "Always in my kitchen", text: "Salt, oil, soy sauce… Recipes never assume you have them. Add the basics you always keep, once." },
    { tab: "home", el: "#findForm", title: "What's in my kitchen?", text: "Forgot what's in the fridge? Type a food here to see if you have it, how much, and where." },
    { tab: "home", el: "#checkinBtn", title: "Once a day: what did you use?", text: "Type it in one line, like “2 eggs, the milk”. Koken updates your kitchen, asks only if something's unclear, and offers to add anything you ran out of to the shopping list." },
    { tab: "cook", el: "#ideas", title: "Recipes you can make now", text: "Every recipe here uses only what you have. Tap one to open it, then press Start cooking for step-by-step help. “I made this” takes the food you used out of your kitchen." },
    { tab: "cook", el: "#tabSaved", title: "Cookbooks", text: "Save recipes you love into your own cookbooks, like folders on a shelf." },
    { tab: "plan", el: "#planTools", title: "Plan the week", text: "Let Koken suggest meals from what you have, or pick your own. The shopping list shows only what's missing. Tick what you bought and add it to your kitchen in one tap." },
    { tab: "home", el: "#settingsBtn", title: "Settings", text: "Here you can turn on morning and evening reminders, put Koken on your Home Screen like an app, set your diet, or send feedback." },
    { tab: "home", el: "#acctBtn, #aiStatus", title: "Sign in (optional)", text: "Signing in with Puter turns on the free AI (scanning, new recipe ideas) and keeps your kitchen the same on two phones. Everything else works without it." },
    { tab: "kitchen", el: "#quickAdd", title: "Your turn!", text: "Type a few things you have now, like “4 eggs, bread, cheese”.", last: true },
  ];
  let i = 0, el = null, onKey = null, onPos = null;
  const $ = s => document.querySelector(s);
  const target = sel => [...document.querySelectorAll(sel)].find(x => x.getClientRects().length && getComputedStyle(x).visibility !== "hidden") || null;
  function open(step = 0) {
    i = step; $("#tour").hidden = false; document.body.classList.add("touring");
    onKey = e => { if (e.key === "Escape") close(); else if (e.key === "ArrowRight") move(1); else if (e.key === "ArrowLeft") move(-1); };
    onPos = () => place();
    document.addEventListener("keydown", onKey); window.addEventListener("resize", onPos); window.addEventListener("scroll", onPos, true);
    show(1);
  }
  function close() {
    $("#tour").hidden = true; document.body.classList.remove("touring");
    document.removeEventListener("keydown", onKey); window.removeEventListener("resize", onPos); window.removeEventListener("scroll", onPos, true);
    try { localStorage.setItem("p2p.tourSeen", "1"); } catch (e) {}
    renderLink();
  }
  function move(d) {
    if (i + d >= STEPS.length) { close(); setTab("kitchen"); setTimeout(() => { const q = $("#qaText"); if (q) q.focus(); }, 60); return; }
    i = Math.max(0, i + d); show(d);
  }
  function show(dir) {
    const st = STEPS[i];
    if (S.tab !== st.tab) setTab(st.tab, true);
    el = target(st.el);
    if (!el && i > 0 && i < STEPS.length - 1) { i += dir > 0 ? 1 : -1; return show(dir); } // not on screen right now: skip it
    $("#tourCount").textContent = `${i + 1} of ${STEPS.length}`;
    $("#tourTitle").textContent = st.title; $("#tourText").textContent = st.text;
    $("#tourBack").style.visibility = i === 0 ? "hidden" : "visible";
    $("#tourNext").textContent = st.last ? "Start typing" : "Next";
    const inNav = el && el.closest("nav[aria-label=Sections]");
    if (el && !inNav) { // put the highlight high enough that the card fits underneath it
      const r = el.getBoundingClientRect(), H = usableH(), th = $("#tourTip").offsetHeight || 190;
      const want = Math.max(topBar() + 14, (H - Math.min(r.height, H) - th - 20) / 2);
      window.scrollBy(0, r.top - want);
    }
    place(); $("#tourNext").focus({ preventScroll: true });
    setTimeout(place, 80);
  }
  // Space the fixed header (desktop) and bottom tab bar (phones) take up, so nothing hides behind them.
  function topBar() { const h = document.querySelector("header"); if (!h) return 0; const s = getComputedStyle(h); return (s.position === "sticky" || s.position === "fixed") ? Math.max(0, h.getBoundingClientRect().bottom) : 0; }
  function usableH() { const n = document.querySelector("nav[aria-label=Sections]"); if (n) { const r = n.getBoundingClientRect(), s = getComputedStyle(n); if (s.position === "fixed" && r.top > innerHeight / 2) return r.top; } return innerHeight; }
  function place() {
    const spot = $("#tourSpot"), tip = $("#tourTip"); if (!spot || $("#tour").hidden) return;
    const W = innerWidth, H = el && el.closest("nav[aria-label=Sections]") ? innerHeight : usableH(), tw = tip.offsetWidth, th = tip.offsetHeight, gap = 12;
    if (!el) { Object.assign(spot.style, { left: W / 2 + "px", top: H / 2 + "px", width: "0px", height: "0px" }); Object.assign(tip.style, { left: (W - tw) / 2 + "px", top: (H - th) / 2 + "px" }); return; }
    const r = el.getBoundingClientRect(), pad = 6;
    const top0 = Math.max(4, r.top - pad); let h = Math.min(r.height + pad * 2, H - 8 - top0);
    let top;
    if (top0 + h + gap + th <= H - 8) top = top0 + h + gap;                 // room below
    else if (top0 - gap - th >= 8) top = top0 - gap - th;                   // room above
    else { h = Math.max(40, H - 8 - th - gap - top0); top = top0 + h + gap; } // a big area: show its top part, card underneath
    Object.assign(spot.style, { left: r.left - pad + "px", top: top0 + "px", width: r.width + pad * 2 + "px", height: Math.max(h, 0) + "px" });
    top = Math.min(top, H - th - 8);
    const left = Math.min(Math.max(8, r.left + r.width / 2 - tw / 2), W - tw - 8);
    Object.assign(tip.style, { left: left + "px", top: top + "px" });
  }
  function seen() { try { return !!localStorage.getItem("p2p.tourSeen"); } catch (e) { return true; } }
  /* Home shows "New here? See how it works" until the tour has been seen, then a quieter "How to use" link. */
  function renderLink() {
    const box = $("#howToUse"); if (!box) return;
    box.innerHTML = (seen()
      ? `<button class="linkbtn howto-quiet" data-act="tour">${icon("info")}How to use Koken</button>`
      : `<button class="linkbtn howto-new" data-act="tour">${icon("spark")}New here? See how Koken works →</button>`)
      + `<button class="linkbtn howto-video" data-act="video">${icon("play")}Watch the 2-minute video</button>`;
  }
  return { open, close, move, renderLink, steps: STEPS };
})();
