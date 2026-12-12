/* ---------- Start-of-day greeting ----------
   The first time Koken opens on a new day: a short scene for the time of day (sunrise over a steaming mug,
   an afternoon sun with a drifting leaf, or a moon with twinkling stars), a greeting, the date and one useful
   line about your kitchen. About 3 seconds; any tap or key skips it, and taps go straight through to the page. */
const Greet = (() => {
  const KEY = "p2p.greetDay";
  function period(h) { return h >= 5 && h < 12 ? "morning" : h >= 12 && h < 18 ? "afternoon" : "evening"; }
  const STAR = (x, y, s, d) => `<path class="gs-star" style="animation-delay:${d}s" transform="translate(${x} ${y}) scale(${s})" d="M0 -10 C1 -2 2 -1 10 0 C2 1 1 2 0 10 C-1 2 -2 1 -10 0 C-2 -1 -1 -2 0 -10Z"/>`;
  function scene(p) {
    const mug = `<g class="gs-mug"><path d="M86 112h44v14a14 14 0 0 1-14 14h-16a14 14 0 0 1-14-14z" fill="var(--surface)" stroke="var(--accent)" stroke-width="2.5"/><path d="M130 116h5a7 7 0 0 1 0 14h-5" fill="none" stroke="var(--accent)" stroke-width="2.5"/>
      <path class="gs-steam" d="M98 104c-6-8 6-12 0-22" /><path class="gs-steam s2" d="M108 104c-6-8 6-12 0-22" /><path class="gs-steam s3" d="M118 104c-6-8 6-12 0-22" /></g>`;
    const counter = `<path d="M10 142h200" stroke="var(--edge)" stroke-width="2.5" stroke-linecap="round"/>`;
    if (p === "morning") return `<svg viewBox="0 0 220 150" aria-hidden="true"><defs><radialGradient id="gsGlow"><stop offset="0" stop-color="#F2BE6E" stop-opacity=".55"/><stop offset="1" stop-color="#F2BE6E" stop-opacity="0"/></radialGradient></defs>
      <g class="gs-sunrise"><circle cx="160" cy="70" r="46" fill="url(#gsGlow)"/><g class="gs-rays" stroke="#F2BE6E" stroke-width="3" stroke-linecap="round">${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<path transform="rotate(${a} 160 70)" d="M160 38v-8"/>`).join("")}</g><circle cx="160" cy="70" r="20" fill="#F2BE6E"/></g>${counter}${mug}</svg>`;
    if (p === "afternoon") return `<svg viewBox="0 0 220 150" aria-hidden="true"><defs><radialGradient id="gsGlow"><stop offset="0" stop-color="#F2BE6E" stop-opacity=".45"/><stop offset="1" stop-color="#F2BE6E" stop-opacity="0"/></radialGradient></defs>
      <g class="gs-noon"><circle cx="110" cy="40" r="40" fill="url(#gsGlow)"/><circle cx="110" cy="40" r="17" fill="#F2BE6E"/></g>
      <path class="gs-leaf" d="M0 0c10-10 24-8 28 0c-4 8-18 10-28 0z" fill="var(--accent)" transform="translate(40 30)"/>${counter}${mug}</svg>`;
    return `<svg viewBox="0 0 220 150" aria-hidden="true"><defs><mask id="gsMoon"><rect width="220" height="150" fill="#fff"/><circle cx="170" cy="36" r="20" fill="#000"/></mask></defs>
      <circle class="gs-moon" cx="158" cy="44" r="22" fill="#F4EEDF" mask="url(#gsMoon)"/>
      <g fill="#F2BE6E">${STAR(40, 30, .8, 0)}${STAR(78, 58, .55, .5)}${STAR(118, 22, .65, .9)}${STAR(196, 92, .5, .3)}${STAR(24, 80, .45, 1.2)}</g>${counter}${mug}</svg>`;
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
  return { show };
})();
