/* Feedback box for any of Tiffany's sites. Notes go to one private inbox (feedback/index.html).
   Use:  <script src="feedback/widget.js" data-site="tiffo" defer></script>
   Options on the script tag: data-site (required, a short name), data-button="off" to hide the floating button
   (then call SiteFeedback.open() from your own button), data-accent="#c2410c", data-side="left"|"right".
   The key below is the public publishable key; Row Level Security only lets visitors add a note, never read one. */
(function () {
  const URL_ = "https://hvhbygkgvxdpvwvclyns.supabase.co", KEY = "sb_publishable_t8Zf_XjZPrRZB9piISZOhQ_FXdNja7h";
  const me = document.currentScript || document.querySelector("script[data-site][src*='widget.js']");
  const site = ((me && me.dataset.site) || "unknown").toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 30);
  const accent = (me && me.dataset.accent) || "#c2410c", side = (me && me.dataset.side) === "left" ? "left" : "right";
  const css = `.sfb-btn{position:fixed;top:58%;${side}:0;z-index:2147483000;font:600 12px/1 system-ui,sans-serif;letter-spacing:.02em;padding:12px 7px;writing-mode:vertical-rl;${side==='right'?'transform:rotate(180deg);':''}border-radius:0 8px 8px 0;border:1px solid rgba(0,0,0,.15);border-left:0;background:#fff;color:#1c1917;box-shadow:0 2px 10px rgba(0,0,0,.12);cursor:pointer;opacity:.92}.sfb-btn:hover{opacity:1}
.sfb-btn:hover{border-color:${accent}}@media print{.sfb-btn,.sfb-bg{display:none!important}}
.sfb-bg{position:fixed;inset:0;z-index:2147483001;background:rgba(20,20,19,.45);display:flex;align-items:flex-end;justify-content:center;padding:12px}
@media(min-width:600px){.sfb-bg{align-items:center}}
.sfb{width:100%;max-width:420px;background:#fffdf8;color:#1c1917;border-radius:16px;padding:20px;font:15px/1.45 system-ui,sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.25)}
.sfb h2{margin:0 0 4px;font-size:19px}.sfb p{margin:0 0 12px;color:#57534e;font-size:14px}
.sfb .k{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}.sfb .k button{font:inherit;font-size:13.5px;padding:7px 12px;border-radius:99px;border:1.5px solid #d6d3d1;background:#fff;cursor:pointer;min-height:36px}
.sfb .k button.on{border-color:${accent};background:${accent};color:#fff}
.sfb textarea,.sfb input{width:100%;box-sizing:border-box;font:inherit;padding:10px 12px;border:1.5px solid #d6d3d1;border-radius:10px;background:#fff;color:inherit;margin-bottom:8px}
.sfb textarea:focus,.sfb input:focus{outline:2px solid ${accent};outline-offset:1px}
.sfb .hp{position:absolute;left:-9999px;width:1px;height:1px;opacity:0}
.sfb .row{display:flex;gap:8px;justify-content:flex-end;align-items:center;margin-top:6px}.sfb .row small{margin-right:auto;color:#78716c}
.sfb .b{font:600 14px system-ui,sans-serif;padding:10px 16px;border-radius:10px;border:1px solid #d6d3d1;background:#fff;cursor:pointer;min-height:40px}.sfb .b.p{background:#1c1917;color:#fff;border-color:#1c1917}.sfb .b:disabled{opacity:.5}
.sfb .err{color:#b91c1c;font-size:13.5px;margin:4px 0 0}`;
  let styled = false;
  function style() { if (styled) return; styled = true; const s = document.createElement("style"); s.textContent = css; document.head.appendChild(s); }
  const KINDS = [["problem", "Something's wrong"], ["idea", "An idea"], ["love", "I like something"], ["other", "Other"]];
  function open(kind) {
    style();
    const prev = document.activeElement, bg = document.createElement("div"); bg.className = "sfb-bg";
    bg.innerHTML = `<div class="sfb" role="dialog" aria-modal="true" aria-labelledby="sfbH"><h2 id="sfbH">Tell us what you think</h2>
      <p>Found a problem, or have an idea? A real person reads every note.</p>
      <div class="k">${KINDS.map(([v, l]) => `<button type="button" data-k="${v}">${l}</button>`).join("")}</div>
      <textarea rows="4" maxlength="2000" placeholder="What happened, or what would make it better?" aria-label="Your note"></textarea>
      <input type="email" maxlength="200" placeholder="Your email, only if you'd like a reply (optional)" aria-label="Email (optional)">
      <input class="hp" tabindex="-1" autocomplete="off" aria-hidden="true" name="website">
      <p class="err" hidden></p>
      <div class="row"><small>We add the page you're on, nothing else.</small><button type="button" class="b" data-x>Cancel</button><button type="button" class="b p" data-send disabled>Send</button></div></div>`;
    document.body.appendChild(bg);
    const box = bg.firstChild, ta = box.querySelector("textarea"), em = box.querySelector("input[type=email]"), hp = box.querySelector(".hp"), send = box.querySelector("[data-send]"), err = box.querySelector(".err");
    let k = kind || "problem";
    const setK = () => box.querySelectorAll("[data-k]").forEach((b) => b.classList.toggle("on", b.dataset.k === k));
    setK(); box.querySelectorAll("[data-k]").forEach((b) => (b.onclick = () => { k = b.dataset.k; setK(); ta.focus(); }));
    const close = () => { bg.remove(); document.removeEventListener("keydown", onKey, true); prev && prev.focus && prev.focus(); };
    const onKey = (e) => {
      if (e.key === "Escape") { e.stopPropagation(); close(); }
      if (e.key === "Tab") { const f = [...box.querySelectorAll("button,textarea,input:not(.hp)")].filter((x) => !x.disabled); const i = f.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } }
    };
    document.addEventListener("keydown", onKey, true);
    bg.addEventListener("mousedown", (e) => { if (e.target === bg && !ta.value.trim()) close(); });
    box.querySelector("[data-x]").onclick = close;
    ta.oninput = () => { send.disabled = ta.value.trim().length < 3; err.hidden = true; };
    setTimeout(() => ta.focus(), 30);
    send.onclick = async () => {
      const mail = em.value.trim();
      if (mail && !/^\S+@\S+\.\S+$/.test(mail)) { err.textContent = "That email doesn't look right. Fix it, or leave it empty."; err.hidden = false; return; }
      send.disabled = true; send.textContent = "Sending…";
      const done = () => { box.innerHTML = `<h2>Thank you!</h2><p>Your note is on its way.${mail ? " If it needs an answer, we'll write back." : ""}</p><div class="row"><button type="button" class="b p" data-x>Close</button></div>`; const c = box.querySelector("[data-x]"); c.onclick = close; c.focus(); };
      if (hp.value) return done();   // bots fill hidden boxes; people don't
      const context = { page: (location.pathname + location.hash).slice(0, 300), w: innerWidth, lang: (navigator.language || "").slice(0, 12), ua: (navigator.userAgent || "").slice(0, 200) };
      try { if (window.SiteFeedback.extra) Object.assign(context, window.SiteFeedback.extra()); } catch (e) { }
      try {
        const r = await fetch(URL_ + "/rest/v1/site_feedback", { method: "POST", headers: Object.assign({ apikey: KEY, "Content-Type": "application/json", Prefer: "return=minimal" }, window.SiteFeedback.token ? { Authorization: "Bearer " + window.SiteFeedback.token } : {}),
          body: JSON.stringify({ site, kind: k, body: ta.value.trim().slice(0, 2000), email: mail || null, context }) });
        if (r.ok) return done();
        const t = await r.text();
        err.textContent = /too_many/.test(t) ? "Thanks, that's a lot of notes for now. Please try again in an hour." : "Couldn't send it just now. Please try again in a moment.";
      } catch (e) { err.textContent = "You seem to be offline. Your note is still here; press Send when you're back."; }
      err.hidden = false; send.disabled = false; send.textContent = "Send";
    };
  }
  function button() {
    if (!me || me.dataset.button === "off" || document.querySelector(".sfb-btn")) return;
    style(); const b = document.createElement("button"); b.type = "button"; b.className = "sfb-btn"; b.textContent = "Feedback"; b.onclick = () => open(); document.body.appendChild(b);
  }
  window.SiteFeedback = Object.assign(window.SiteFeedback || {}, { open, site });
  if (document.body) button(); else document.addEventListener("DOMContentLoaded", button);
})();
