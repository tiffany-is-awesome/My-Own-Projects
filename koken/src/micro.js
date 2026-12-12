/* ---------- Little moments: tiny animations when you tap things ----------
   Icons hop, wobble, spin or pop depending on what the button does; nav icons bounce; counts bump when
   they change; ticks pop; saving a recipe sparkles. All skipped with reduced motion. */
(() => {
  const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const KIND = [
    [/del|remove|toss|clear|trash|reset-all|sign-out/i, "mi-wobble"],
    [/new|add|plus|more|pl-auto|tick-basics/i, "mi-spin"],
    [/save|fav|done|basics-done|keep|made|cooked|rescued/i, "mi-pop"],
    [/timer|gc-|cook|start/i, "mi-swing"],
  ];
  function play(el, cls) {
    if (!el || still()) return;
    el.classList.remove(cls); void el.getBoundingClientRect(); el.classList.add(cls);
    el.addEventListener("animationend", () => el.classList.remove(cls), { once: true });
  }
  document.addEventListener("pointerdown", e => {
    const b = e.target.closest("button, a.btn, label.chip, .pick, .rcard, [data-act]"); if (!b || b.disabled) return;
    const ic = b.querySelector("svg.ic, svg"), act = b.dataset.act || "";
    if (b.closest("nav[aria-label=Sections]")) { play(ic, "mi-navhop"); return; }
    const kind = (KIND.find(([re]) => re.test(act)) || [null, "mi-hop"])[1];
    if (ic) play(ic, kind); else play(b, "mi-press");
  }, { passive: true });
  // ticking a box or choosing an option: a small pop
  document.addEventListener("change", e => {
    const t = e.target; if (!t.matches || !t.matches("input[type=checkbox], input[type=radio]")) return;
    play(t.closest("label") || t, "mi-tick");
  });
  // saving a recipe: the save button pops and sparkles
  document.addEventListener("click", e => {
    const t = e.target.closest('[data-act="save-quick"], [data-act="save-to"]'); if (!t || still()) return;
    const btn = document.querySelector('#detail [data-act="save-quick"], #detail [data-act="save-open"]') || t;
    setTimeout(() => { play(btn, "mi-saved"); if (typeof sparkle === "function") sparkle(btn, 6); }, 40);
  });
  // counts that change (Kitchen, Saved, shopping list…) give a little bump
  const seen = new WeakMap();
  new MutationObserver(list => {
    if (still()) return;
    for (const m of list) {
      const el = m.target.nodeType === 3 ? m.target.parentElement : m.target;
      if (!el || !el.classList || !el.classList.contains("count")) continue;
      const v = el.textContent; if (seen.has(el) && seen.get(el) !== v && v) play(el, "mi-bump"); seen.set(el, v);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true });
  document.querySelectorAll(".count").forEach(el => seen.set(el, el.textContent));
})();
