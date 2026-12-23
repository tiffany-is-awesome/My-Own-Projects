/* ---------- Start-of-day greeting ----------
   The first time Koken opens on a new day: a short scene for the time of day (sunrise over a pot of stew,
   an afternoon sun with a drifting cloud, or a moon with twinkling stars), a greeting, the date and one useful
   line about your kitchen. About 3 seconds; any tap or key skips it, and taps go straight through to the page. */
const Greet = (() => {
  const KEY = "p2p.greetDay";
  function period(h) { return h >= 5 && h < 12 ? "morning" : h >= 12 && h < 18 ? "afternoon" : "evening"; }
  const STAR = (x, y, s, d) => `<path class="gs-star" style="animation-delay:${d}s" transform="translate(${x} ${y}) scale(${s})" d="M0 -10 C1 -2 2 -1 10 0 C2 1 1 2 0 10 C-1 2 -2 1 -10 0 C-2 -1 -1 -2 0 -10Z"/>`;
  function scene(p) {
    // a pot of stew, a wooden spoon stirring, steam rising, ingredients floating in a slow ring around it
    const ING = [
      [`<circle r="6" fill="#E8893A"/><circle r="3.4" fill="none" stroke="#F6B26B" stroke-width="1.4"/>`, 0],                                   // carrot coin
      [`<circle r="6.5" fill="#D9503F"/><path d="M0-6.5l2-2.5M0-6.5l-2-2.5M0-6.5v-3" stroke="#6FA85A" stroke-width="1.6" stroke-linecap="round"/>`, 60], // tomato
      [`<path d="M-7 2a7 6 0 0 1 14 0z" fill="#C9A27A"/><rect x="-2.2" y="1.5" width="4.4" height="6" rx="1.6" fill="#EADBC4"/>`, 120],       // mushroom
      [`<path d="M-8 0c3-5 13-5 16 0c-3 5-13 5-16 0z" fill="#7FB86A"/><circle cx="-3" r="1.8" fill="#B9DCA0"/><circle cx="1" r="1.8" fill="#B9DCA0"/><circle cx="5" r="1.6" fill="#B9DCA0"/>`, 180], // pea pod
      [`<path d="M-7 0c4-7 14-5 14 0c0 5-10 7-14 0z" fill="var(--accent)"/><path d="M-6 0h11" stroke="#30482F" stroke-width="1"/>`, 240],     // leaf
      [`<circle r="6" fill="none" stroke="#F4EEDF" stroke-width="2.4"/><circle r="3" fill="none" stroke="#F4EEDF" stroke-width="1.2" opacity=".7"/>`, 300] // onion ring
    ];
    // each ingredient travels a wide oval above the counter: a side-to-side sway and an up-and-down sway a quarter-turn apart
    const mug = `<g class="gs-ring">${ING.map(([art], i) => { const d = (-i / ING.length * 16).toFixed(2); return `<g transform="translate(110 92)"><g class="gs-ox" style="animation-delay:${d}s"><g class="gs-oy" style="animation-delay:${(d - 4).toFixed(2)}s"><g class="gs-float" style="animation-delay:${(i * .37).toFixed(2)}s">${art}</g></g></g></g>`; }).join("")}</g>
      <g class="gs-pot">
        <defs><clipPath id="gsMouth"><ellipse cx="110" cy="112" rx="31" ry="7"/></clipPath></defs>
        <path class="gs-steam" d="M96 98c-6-8 6-12 0-22"/><path class="gs-steam s2" d="M110 96c-6-8 6-12 0-22"/><path class="gs-steam s3" d="M124 98c-6-8 6-12 0-22"/>
        <path d="M78 112h64v12a18 18 0 0 1-18 18H96a18 18 0 0 1-18-18z" fill="var(--surface)" stroke="var(--accent)" stroke-width="2.5"/>
        <path d="M78 117h-6M142 117h6" stroke="var(--accent)" stroke-width="3" stroke-linecap="round"/>
        <g clip-path="url(#gsMouth)">
          <rect x="76" y="100" width="68" height="20" fill="#A85E28"/>
          <path class="gs-wave" d="M40 112q6-3 12 0t12 0t12 0t12 0t12 0t12 0t12 0t12 0t12 0t12 0v12H40z" fill="#C2732F"/>
          <path class="gs-wave w2" d="M40 115q6-2.4 12 0t12 0t12 0t12 0t12 0t12 0t12 0t12 0t12 0t12 0v10H40z" fill="#D58A42" opacity=".9"/>
          <circle class="gs-chunk" cx="96" cy="112" r="2.6" fill="#E8893A"/><circle class="gs-chunk c2" cx="124" cy="111.5" r="2.2" fill="#7FB86A"/><circle class="gs-chunk c3" cx="104" cy="114" r="1.8" fill="#F2BE6E"/><circle class="gs-chunk c2" cx="117" cy="115" r="2" fill="#E8893A"/>
          <circle class="gs-bub" cx="100" cy="111" r="2" fill="#F2BE6E"/><circle class="gs-bub b2" cx="119" cy="112" r="1.6" fill="#F2BE6E"/>
        </g>
        <g class="gs-stir">
          <ellipse class="gs-ripple" cx="110" cy="112" rx="6" ry="1.8" fill="none" stroke="#F2BE6E" stroke-width="1"/>
          <ellipse class="gs-ripple r2" cx="110" cy="112" rx="6" ry="1.8" fill="none" stroke="#F2BE6E" stroke-width="1"/>
          <g class="gs-spoon"><path d="M110 112 L134 70" stroke="#B5844F" stroke-width="5" stroke-linecap="round"/><path d="M110 112 L134 70" stroke="#D3A46F" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>
            <ellipse cx="110" cy="112.5" rx="4.5" ry="1.6" fill="#A85E28"/></g>
        </g>
        <path d="M79 112.5a31 7 0 0 0 62 0" fill="none" stroke="var(--accent)" stroke-width="2.5"/>
      </g>`;
    const counter = `<path d="M10 142h200" stroke="var(--edge)" stroke-width="2.5" stroke-linecap="round"/>`;
    if (p === "morning") return `<svg viewBox="0 -4 220 154" aria-hidden="true"><defs><radialGradient id="gsGlow"><stop offset="0" stop-color="#F2BE6E" stop-opacity=".55"/><stop offset="1" stop-color="#F2BE6E" stop-opacity="0"/></radialGradient></defs>
      <g class="gs-sunrise"><circle cx="186" cy="34" r="40" fill="url(#gsGlow)"/><g class="gs-rays" stroke="#F2BE6E" stroke-width="3" stroke-linecap="round">${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<path transform="rotate(${a} 186 34)" d="M186 8v-7"/>`).join("")}</g><circle cx="186" cy="34" r="16" fill="#F2BE6E"/></g>${counter}${mug}</svg>`;
    if (p === "afternoon") return `<svg viewBox="0 -4 220 154" aria-hidden="true"><defs><radialGradient id="gsGlow"><stop offset="0" stop-color="#F2BE6E" stop-opacity=".45"/><stop offset="1" stop-color="#F2BE6E" stop-opacity="0"/></radialGradient></defs>
      <g class="gs-noon"><circle cx="34" cy="30" r="36" fill="url(#gsGlow)"/><circle cx="34" cy="30" r="15" fill="#F2BE6E"/></g>
      <path class="gs-cloud" d="M150 34a10 10 0 0 1 19-5a8 8 0 0 1 14 6a7 7 0 0 1-2 13h-29a7 7 0 0 1-2-14z" fill="#F4EEDF" opacity=".85"/>${counter}${mug}</svg>`;
    return `<svg viewBox="0 -4 220 154" aria-hidden="true"><defs><mask id="gsMoon"><rect width="220" height="150" fill="#fff"/><circle cx="196" cy="24" r="17" fill="#000"/></mask></defs>
      <circle class="gs-moon" cx="186" cy="32" r="18" fill="#F4EEDF" mask="url(#gsMoon)"/>
      <g fill="#F2BE6E">${STAR(26, 22, .8, 0)}${STAR(52, 48, .5, .5)}${STAR(150, 14, .6, .9)}${STAR(206, 76, .45, .3)}${STAR(14, 92, .45, 1.2)}</g>${counter}${mug}</svg>`;
  }
  function summary() {
    if (!S.pantry.length) return "Let's see what's in your kitchen today.";
    const n = S.pantry.filter(p => ["check", "first"].includes(fr(p).group)).length;
    let r = 0; try { r = E.rankRecipes(allRecipes(), S.pantry, S.staples, opts({ mode: "urgent", kind: "meals" })).length; } catch (e) {}
    const a = n ? `${n} food${n > 1 ? "s" : ""} to use soon` : "Nothing needs rescuing today";
    return r ? `${a} · ${r} recipe${r > 1 ? "s" : ""} ready to cook` : a;
  }
  function show(force) {
    let today; try { today = E.todayISO(); if (!force && localStorage.getItem(KEY) === today) return false; localStorage.setItem(KEY, today); } catch (e) { return false; }
    const now = new Date(), p = period(now.getHours());
    const date = now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
    const el = document.createElement("div"); el.className = "greet gp-" + p; el.setAttribute("role", "status");
    el.innerHTML = `<div class="greet-in">${scene(p)}<p class="greet-hi">Good ${p}</p><p class="greet-date">${esc(date)}</p><p class="greet-sum">${esc(summary())}</p></div>`;
    document.body.appendChild(el);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let gone = false;
    const leave = () => { if (gone) return; gone = true; el.classList.add("out"); setTimeout(() => el.remove(), still ? 0 : 450); window.removeEventListener("pointerdown", leave, true); window.removeEventListener("keydown", leave, true); };
    window.addEventListener("pointerdown", leave, true); window.addEventListener("keydown", leave, true);
    setTimeout(leave, still ? 1800 : 3000);
    return true;
  }
  return { show, scene, period };
})();

/* ---------- First visit: a calm welcome before anything else ----------
   Only once, on a brand-new phone or browser with no kitchen yet. "Let's start" goes straight to
   "What's in your fridge?". No example food is added. */
const Welcome = (() => {
  const KEY = "p2p.welcomed";
  function needed() {
    try { if (localStorage.getItem(KEY) || localStorage.getItem(STORE_KEY) || localStorage.getItem("p2p.wantExample") === "1") return false; } catch (e) { return false; }
    return !S.pantry.length;
  }
  function show() {
    if (!needed()) return false;
    try { localStorage.setItem("p2p.greetDay", E.todayISO()); } catch (e) {}   // no second greeting today
    const p = Greet.period(new Date().getHours());
    const el = document.createElement("div"); el.className = "welcome"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-labelledby", "welcomeTitle");
    el.innerHTML = `<div class="welcome-in">
      <div class="welcome-scene" aria-hidden="true">${Greet.scene(p)}</div>
      <h1 id="welcomeTitle" class="welcome-hi">Welcome to Koken</h1>
      <p class="welcome-lead">Your kitchen, remembered.</p>
      <ul class="welcome-points">
        <li>${icon("plus")}<span>Tell Koken what food you have. No dates needed.</span></li>
        <li>${icon("clock")}<span>It shows what to use first, before it goes off.</span></li>
        <li>${icon("pot")}<span>And what you can cook with only that food.</span></li>
      </ul>
      <button class="btn primary big welcome-go" type="button">Let's start</button>
    </div>`;
    document.body.appendChild(el); document.body.classList.add("welcoming");
    const go = () => {
      try { localStorage.setItem(KEY, "1"); } catch (e) {}
      el.classList.add("out"); document.body.classList.remove("welcoming");
      setTimeout(() => el.remove(), matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 450);
      setTab("home"); const t = $("#firstText"); if (t) setTimeout(() => t.focus(), 300);
    };
    el.querySelector(".welcome-go").addEventListener("click", go);
    el.addEventListener("keydown", e => { if (e.key === "Escape") go(); });
    setTimeout(() => el.querySelector(".welcome-go").focus(), 50);
    return true;
  }
  return { show };
})();
