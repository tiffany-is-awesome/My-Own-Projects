/* ---------- Koken without much Koken: the daily helpers ----------
   1. Evening check-in: "What did you use today?" in one line, a short check of anything unclear,
      then what's still in the kitchen.
   2. Ran out: when the last of a food goes, remember it and offer to put it on the shopping list.
   3. Search: "What's in my kitchen?" at the top of Home.
   4. Home Screen guide (iPhone and Android), with how to make notification text bigger.
   5. Reminders: morning and evening at times you choose, sent by Koken's server (see Push below). */

/* ===== 2. Ran out ===== */
let lastKeys = null; // food → name, as it was at the last save
const foodKey = p => p.key || "n:" + E.norm(p.name || "");
function seedKeys() { lastKeys = new Map(S.pantry.map(p => [foodKey(p), p.name])); }
/* Called on every save: anything that has completely gone from the kitchen goes on the "ran out" list;
   anything that's back (bought again, or Undo) comes off it. The example kitchen never counts. */
function trackRanOut(prevSample) {
  S.ranOut = Array.isArray(S.ranOut) ? S.ranOut : [];
  const now = new Set(S.pantry.map(foodKey));
  if (lastKeys && !S.sample && !prevSample)
    for (const [k, name] of lastKeys) if (!now.has(k) && !S.ranOut.some(x => x.k === k)) S.ranOut.push({ k, name, at: Date.now() });
  S.ranOut = S.ranOut.filter(x => !now.has(x.k)).slice(-12);
  seedKeys();
}
function onShopList(name) { const sh = shopState(), key = "x:" + E.norm(name); return sh.extra.some(x => x.key === key); }
function ranOutToShop(k) {
  const x = (S.ranOut || []).find(r => r.k === k); if (!x) return;
  const sh = shopState(), key = "x:" + E.norm(x.name);
  if (!sh.extra.some(e => e.key === key)) sh.extra.push({ key, name: x.name });
  S.ranOut = S.ranOut.filter(r => r !== x); persist();
}
function renderRanOut(el) {
  if (!el) return;
  const list = (S.ranOut || []).filter(x => !onShopList(x.name));
  el.hidden = !list.length;
  if (!list.length) { el.innerHTML = ""; return; }
  el.innerHTML = `<div class="card-head"><h2 id="hOut">You ran out of</h2>${list.length > 1 ? `<button class="linkbtn" data-act="out-all">${icon("cart")}Add all to the shopping list</button>` : ""}</div>
    <ul class="outlist">${list.map(x => `<li><b>${esc(x.name)}</b><span class="out-btns"><button class="btn small" data-act="out-add" data-k="${esc(x.k)}">${icon("plus")}Shopping list</button><button class="iconbtn" data-act="out-skip" data-k="${esc(x.k)}" aria-label="Don't need ${esc(x.name)}" title="Don't need it">${icon("close")}</button></span></li>`).join("")}</ul>`;
}

/* ===== 3. Search ===== */
function statusWord(f) {
  if (!f) return "";
  if (f.group === "check") return f.daysLeft != null && f.daysLeft < 0 ? "Past its date" : "Check this";
  if (f.daysLeft == null) return "";
  if (f.daysLeft <= 0) return "Use today";
  if (f.daysLeft === 1) return "Use by tomorrow";
  if (f.daysLeft <= 3) return `Use within ${f.daysLeft} days`;
  return "Fresh";
}
const LOC_WORD = { fridge: "in the fridge", freezer: "in the freezer", pantry: "in the cupboard" };
function renderFind() {
  const inp = $("#findText"), out = $("#findResults"); if (!inp || !out) return;
  const q = E.norm(inp.value || "").trim();
  if (!q) { out.innerHTML = ""; out.hidden = true; return; }
  out.hidden = false;
  const words = q.split(/\s+/);
  const hits = S.pantry.filter(p => { const n = E.norm(p.name + " " + ((E.ING[p.key] || {}).n || "")); return words.every(w => n.includes(w)); })
    .sort((a, b) => ((fr(a).daysLeft ?? 999) - (fr(b).daysLeft ?? 999)));
  const name = inp.value.trim();
  out.innerHTML = hits.length
    ? `<ul class="findlist">${hits.slice(0, 8).map(p => { const f = fr(p), w = statusWord(f);
        return `<li><button class="find-hit" data-act="edit" data-id="${p.id}"><b>${esc(p.name)}</b><span>${p.qty != null ? esc(E.fmtAmount(p.qty, p.unit)) + " · " : ""}${esc(LOC_WORD[p.loc] || "")}${w ? ` · <em class="${f.group === "check" || (f.daysLeft != null && f.daysLeft <= 1) ? "warn" : ""}">${esc(w)}</em>` : ""}</span></button></li>`; }).join("")}</ul>
       ${hits.length > 8 ? `<p class="small muted">${hits.length - 8} more. Type more of the name to narrow it down.</p>` : ""}`
    : `<p class="find-none">No “${esc(name)}” in your kitchen.</p>
       <div class="find-acts">${onShopList(name) ? `<span class="okbox small">${icon("check")}It's on your shopping list</span>` : `<button class="btn small" data-act="find-shop">${icon("cart")}Add to shopping list</button>`}
       <button class="btn small" data-act="find-add">${icon("plus")}I have some: add it</button></div>`;
}

/* ===== 1. Evening check-in ===== */
const ALL_RX = /\b(all( of)?( the)?|the rest( of)?|finished( the| off)?|used up|ran out of|no more|whole)\b/;
const HALF_RX = /\b(half( of)?( the| a| an)?)\b/;
const SOME_RX = /\b(some( of)?( the)?|a (little|bit|few)( of)?( the)?|part of( the)?|a splash of)\b/;
function guessUse(phrase) {
  const t = E.norm(phrase);
  const how = ALL_RX.test(t) ? "all" : HALF_RX.test(t) ? "half" : null;
  const clean = phrase.replace(new RegExp(ALL_RX.source + "|" + HALF_RX.source + "|" + SOME_RX.source, "gi"), " ").replace(/\b(the|my|our|of)\b/gi, " ").replace(/\s+/g, " ").trim();
  const parsed = (clean && E.parseIngredientText(clean)[0]) || null;
  const key = parsed ? parsed.key : null;
  const nm = E.norm(parsed ? parsed.name : clean);
  // which food in the kitchen? same kind first, then by name; the one to use first wins
  let cands = S.pantry.filter(p => key && p.key === key);
  if (!cands.length && nm) cands = S.pantry.filter(p => { const n = E.norm(p.name); return n.includes(nm) || nm.includes(n) || n.replace(/e?s$/, "") === nm.replace(/e?s$/, ""); });
  cands.sort((a, b) => (fr(a).daysLeft ?? 999) - (fr(b).daysLeft ?? 999));
  const p = cands[0];
  const qtyGiven = parsed && parsed.qty != null && /\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|a dozen|dozen)\b/i.test(clean);
  return { phrase: phrase.trim(), p, how: how || (qtyGiven ? "amount" : "ask"), qty: qtyGiven ? parsed.qty : null, unit: parsed ? parsed.unit : null };
}
/* How much is left after using "qty unit" of item p (null = can't tell). */
function leftAfter(p, qty, unit) {
  if (p.qty == null) return null;
  if (!unit || unit === p.unit) return Math.max(0, p.qty - qty);
  const have = E.toGrams(p.key, p.qty, p.unit), used = E.toGrams(p.key, qty, unit);
  if (!(have > 0) || !(used >= 0)) return null;
  return Math.max(0, p.qty * (1 - used / have));
}
const round = q => Math.round(q * 100) / 100;
function openCheckin(prefill) {
  S.ui.checkin = null;
  openModal(`<h2 id="authTitle">What did you use today?</h2>
    <p>Type it the way you'd say it. Koken works out the rest and only asks if something's unclear.</p>
    <form id="checkinForm" novalidate><label class="sr" for="ciText">Food you used today</label>
      <textarea id="ciText" rows="3" maxlength="600" placeholder="2 eggs, the milk, half the rice">${esc(prefill || "")}</textarea>
      <div class="form-actions"><button class="btn primary big" type="submit">${icon("check")}Done</button><button class="linkbtn" type="button" data-act="ci-nothing">Nothing today</button></div>
    </form>`, "#ciText");
}
function submitCheckin() {
  const txt = ($("#ciText").value || "").trim();
  if (!txt) { $("#ciText").focus(); return; }
  const parts = txt.split(/\s*(?:[,;\n]|\band\b|\bplus\b|&)\s*/i).map(x => x.trim()).filter(Boolean).slice(0, 30);
  const rows = parts.map(guessUse);
  // the same food twice ("eggs" and "2 eggs") counts once
  const seen = new Set(); const uniq = rows.filter(r => !r.p || !seen.has(r.p.id) && seen.add(r.p.id));
  S.ui.checkin = uniq;
  renderCheckinReview();
}
const LEVEL_CHOICES = [["all", "All gone"], ["most", "A little left"], ["half", "About half left"], ["some", "Most still left"]];
function renderCheckinReview() {
  const rows = S.ui.checkin || [];
  const found = rows.filter(r => r.p), missing = rows.filter(r => !r.p);
  if (!found.length) {
    openModal(`<h2 id="authTitle">I couldn't find those in your kitchen</h2>
      <p>${missing.map(r => `“${esc(r.phrase)}”`).join(", ")} ${missing.length > 1 ? "aren't" : "isn't"} in your kitchen list, so nothing changed.</p>
      <div class="form-actions"><button class="btn" data-act="ci-again">Try again</button><button class="linkbtn" data-act="auth-close">Close</button></div>`, "[data-act=ci-again]");
    return;
  }
  const line = (r, i) => {
    const p = r.p, amt = p.qty != null ? E.fmtAmount(p.qty, p.unit) : "";
    let body;
    if (r.how === "all") body = `<span class="ci-res">Used up</span>`;
    else if (r.how === "half" && p.qty != null) body = `<span class="ci-res">${esc(amt)} → ${esc(E.fmtAmount(round(p.qty / 2), p.unit))}</span>`;
    else if (r.how === "amount" && leftAfter(p, r.qty, r.unit) != null) {
      const left = leftAfter(p, r.qty, r.unit);
      body = `<span class="ci-res">${left <= 0 ? "Used up" : `${esc(amt)} → ${esc(E.fmtAmount(round(left), p.unit))}`}</span>`;
    } else body = `<fieldset class="ci-ask"><legend>How much ${esc(p.name.toLowerCase())} is left?</legend>${LEVEL_CHOICES.map(([v, l], j) =>
      `<label><input type="radio" name="ci${i}" value="${v}"${r.pick === v ? " checked" : ""}> ${l}</label>`).join("")}</fieldset>`;
    return `<li><b>${esc(p.name)}</b>${r.phrase.toLowerCase() !== p.name.toLowerCase() ? ` <small class="muted">(you wrote “${esc(r.phrase)}”)</small>` : ""}${body}</li>`;
  };
  const asks = found.filter(r => !(r.how === "all" || (r.how === "half" && r.p.qty != null) || (r.how === "amount" && leftAfter(r.p, r.qty, r.unit) != null))).length;
  openModal(`<h2 id="authTitle">${asks ? "Just checking" : "Here's what changes"}</h2>
    ${asks ? `<p>${asks === 1 ? "One thing wasn't clear." : asks + " things weren't clear."} Tap how much is left.</p>` : ""}
    <form id="checkinReview" novalidate><ul class="ci-list">${found.map((r, i) => line(r, rows.indexOf(r))).join("")}</ul>
    ${missing.length ? `<p class="small muted">Not in your kitchen, so skipped: ${missing.map(r => `“${esc(r.phrase)}”`).join(", ")}.</p>` : ""}
    <div class="form-actions"><button class="btn primary big" type="submit">${icon("check")}Update my kitchen</button><button class="linkbtn" type="button" data-act="ci-again">Change what I typed</button></div></form>`,
    "#checkinReview button[type=submit]");
}
function applyCheckin() {
  const rows = S.ui.checkin || [];
  for (const [i, r] of rows.entries()) {
    if (!r.p) continue;
    const pick = (document.querySelector(`input[name="ci${i}"]:checked`) || {}).value;
    if (!pick && document.querySelector(`input[name="ci${i}"]`)) { // a question left unanswered
      const fs = document.querySelector(`input[name="ci${i}"]`).closest("fieldset"); fs.classList.add("need"); fs.scrollIntoView({ block: "center" });
      toast("Tap how much is left, so Koken keeps the right amount."); return;
    }
  }
  const before = new Map(), changes = [];
  rows.forEach((r, i) => {
    const p = r.p; if (!p || !S.pantry.includes(p)) return;
    before.set(p.id, { ...p });
    const pick = (document.querySelector(`input[name="ci${i}"]:checked`) || {}).value;
    let left;
    if (r.how === "all" || pick === "all") left = 0;
    else if (r.how === "half") left = p.qty != null ? p.qty / 2 : null;
    else if (r.how === "amount") left = leftAfter(p, r.qty, r.unit);
    if (pick && pick !== "all") {
      const frac = { most: 0.2, half: 0.5, some: 0.8 }[pick];
      left = p.qty != null ? p.qty * frac : null; // no amount recorded: nothing to change
    }
    if (left === 0) { S.pantry = S.pantry.filter(x => x !== p); changes.push(p.name + ": used up"); }
    else if (left != null) { p.qty = round(left); if (!p.opened && /^(milk|cream|juice)/i.test(p.key || "")) p.opened = E.todayISO(); changes.push(`${p.name}: ${E.fmtAmount(p.qty, p.unit)} left`); }
  });
  S.history.push({ at: Date.now(), checkin: true, title: "Daily check-in", used: changes });
  S.prefs.lastCheckin = E.todayISO();
  persist(); rerender();
  const undo = () => { before.forEach((old, id) => { const cur = S.pantry.find(x => x.id === id); if (cur) Object.assign(cur, old); else S.pantry.push(E.newItem(old)); }); };
  S.ui.ciUndo = undo;
  showLeft(changes.length);
}
/* "Still in your kitchen": what's left, food to use first at the top. */
function showLeft(nChanged) {
  const items = S.pantry.slice().sort((a, b) => (fr(a).daysLeft ?? 999) - (fr(b).daysLeft ?? 999));
  const top = items.slice(0, 8);
  openModal(`<h2 id="authTitle">${nChanged ? "Kitchen updated" : "Still in your kitchen"}</h2>
    ${nChanged ? `<p>${nChanged} food${nChanged > 1 ? "s" : ""} updated. Here's what's still in your kitchen:</p>` : ""}
    ${top.length ? `<ul class="leftlist">${top.map(p => { const f = fr(p), w = statusWord(f); return `<li><b>${esc(p.name)}</b><span>${p.qty != null ? esc(E.fmtAmount(p.qty, p.unit)) : ""}${w && w !== "Fresh" ? ` · <em class="warn">${esc(w)}</em>` : ""}</span></li>`; }).join("")}</ul>
      ${items.length > 8 ? `<p class="small muted">…and ${items.length - 8} more. <button class="linkbtn" data-act="ci-kitchen">See everything</button></p>` : ""}` : "<p>Your kitchen list is empty now.</p>"}
    <div id="ciOut" class="ci-out"></div>
    <div class="form-actions"><button class="btn primary" data-act="auth-close">Done</button>${nChanged ? `<button class="linkbtn" data-act="ci-undo">Undo</button>` : ""}</div>`, "[data-act=auth-close]");
  renderRanOut($("#ciOut"));
}

/* ===== 4. Home Screen guide ===== */
const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isStandalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const KOKEN_ADDR = "tiffany-is-awesome.github.io/My-Own-Projects/koken";
function openInstallGuide(which) {
  const ios = which ? which === "ios" : !/Android/i.test(navigator.userAgent);
  const tabs = `<div class="seg guide-tabs" role="group" aria-label="Phone type"><button class="${ios ? "on" : ""}" aria-pressed="${ios}" data-act="guide" data-v="ios">iPhone</button><button class="${!ios ? "on" : ""}" aria-pressed="${!ios}" data-act="guide" data-v="android">Android</button></div>`;
  const steps = ios ? [
    ["Open Koken in Safari", `Use the Safari app (the blue compass) and go to <b class="addr">${KOKEN_ADDR}</b>`],
    ["Tap the Share button", "The square with an arrow pointing up, at the bottom of the screen (or at the top on iPad). If you don't see it, tap the “···” button first."],
    ["Tap “Add to Home Screen”", "Scroll down the list to find it. Leave “Open as Web App” switched on."],
    ["Tap “Add”", "Koken now has its own icon on your Home Screen, like an app."],
    ["Open Koken from that icon", "Reminders only work when Koken is opened from the Home Screen icon, not from Safari."],
    ["Turn on reminders", "Go to Settings (the gear at the top) → Reminders → “Turn on reminders”, then tap “Allow”."],
  ] : [
    ["Open Koken in Chrome", `Use the Chrome app and go to <b class="addr">${KOKEN_ADDR}</b>`],
    ["Tap the ⋮ menu", "The three dots at the top right."],
    ["Tap “Add to Home screen” or “Install app”", "Then tap “Install” (or “Add”)."],
    ["Open Koken from its new icon", "It opens like an app. Press and hold the icon for shortcuts: “What did I use today?” and “Search my kitchen”."],
    ["Turn on reminders", "Go to Settings (the gear at the top) → Reminders → “Turn on reminders”, then tap “Allow”."],
  ];
  openModal(`<h2 id="authTitle">Put Koken on the Home Screen</h2>${tabs}
    <ol class="guide-steps">${steps.map(([t, d]) => `<li><b>${t}</b><span>${d}</span></li>`).join("")}</ol>
    <div class="form-actions"><button class="btn primary" data-act="auth-close">Got it</button></div>`, ".guide-tabs button.on");
  const box = $("#authBox"); if (box) box.scrollTop = 0;
}
/* Safari clears what a website saved if it isn't opened for about a week, unless it's on the Home Screen.
   For someone who forgets to open Koken, that could wipe the kitchen list, so say so plainly (once a week at most). */
const isSafari = () => isIOS() || (/Safari\//.test(navigator.userAgent) && !/Chrome|Chromium|CriOS|Edg|Android/.test(navigator.userAgent));
function atRisk() { return S.pantry.length > 0 && !S.sample && !isStandalone() && !(typeof Cloud !== "undefined" && Cloud.user) && isSafari(); }
function renderInstallNudge() {
  const el = $("#installNudge"); if (!el) return;
  const phone = matchMedia("(pointer: coarse)").matches && innerWidth < 900;
  if (atRisk() && !((S.prefs && S.prefs.safeHideUntil || "") > E.todayISO())) {
    el.hidden = false; el.classList.add("safe-warn");
    el.innerHTML = `<div class="nudge-txt"><b>${icon("info")}Keep your kitchen list safe</b><span>Right now it's saved only in this browser. Safari can clear it if Koken isn't opened for about a week. Putting Koken on your Home Screen${$("#acctBtn") && !$("#acctBtn").hidden ? ", or signing in," : ""} keeps it.</span></div>
      <span class="nudge-btns"><button class="btn small primary" data-act="install-guide">Show me how</button>${$("#acctBtn") && !$("#acctBtn").hidden ? `<button class="btn small" data-act="account">Sign in</button>` : ""}<button class="iconbtn" data-act="safe-hide" aria-label="Remind me next week" title="Remind me next week">${icon("close")}</button></span>`;
    return;
  }
  el.classList.remove("safe-warn");
  el.hidden = !phone || isStandalone() || (S.prefs && S.prefs.hideInstall);
  if (!el.hidden) el.innerHTML = `<div class="nudge-txt"><b>Get reminders on your phone</b><span>Put Koken on your Home Screen. It takes a minute.</span></div>
    <span class="nudge-btns"><button class="btn small primary" data-act="install-guide">Show me how</button><button class="iconbtn" data-act="install-hide" aria-label="Hide this" title="Hide">${icon("close")}</button></span>`;
}

/* ===== Home pieces ===== */
function renderDaily() {
  renderRanOut($("#homeOut")); renderFind(); renderInstallNudge();
  const b = $("#checkinBtn");
  if (b) { const done = S.prefs && S.prefs.lastCheckin === E.todayISO(); b.innerHTML = `<span class="ci-ic" aria-hidden="true">${icon("check")}</span><span class="ci-txt"><b>${done ? "Used something else today?" : "What did I use today?"}</b><small>Tell Koken in one line</small></span>`; b.hidden = !S.pantry.length || S.sample && !S.pantry.length; }
  if ("setAppBadge" in navigator && !S.sample) { // the red number on the Home Screen icon: food to use soon
    const n = S.pantry.filter(p => { const f = fr(p); return f.group === "check" || (f.daysLeft != null && f.daysLeft <= 2); }).length;
    try { (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {}); } catch (e) {}
  }
  Push.syncSoon();
}

/* ===== 5. Reminders (web push) =====
   The phone gives Koken a private delivery address (a "push subscription"). Koken's server keeps that address,
   the reminder times and time zone, and a short list of food names with their estimated dates, so it can say
   "The apples are best used within 2 days". Nothing else from the kitchen is sent. */
const PUSH_URL = CONFIG.SUPABASE_URL + "/functions/v1/koken-push";
const Push = {
  token() { let t = localStorage.getItem("p2p.pushToken"); if (!t) { t = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()) + "-" + Math.random().toString(36).slice(2); localStorage.setItem("p2p.pushToken", t); } return t; },
  supported() { return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window; },
  on() { return !!(S.prefs && S.prefs.reminders && S.prefs.reminders.on); },
  settings() { return Object.assign({ on: false, morning: "08:00", evening: "19:30", alerts: true }, (S.prefs && S.prefs.reminders) || {}); },
  items() { // food to watch: name + the day it's best used by (estimated or printed)
    return S.pantry.map(p => { const f = fr(p); if (f.daysLeft == null && f.group !== "check") return null;
      const d = f.dateISO || (f.daysLeft != null ? E.addDays(E.todayISO(), f.daysLeft) : E.todayISO());
      return { n: String(p.name).slice(0, 40), d, c: f.group === "check" ? 1 : 0, l: f.basis === "useby" ? 1 : 0 }; }).filter(Boolean)
      .sort((a, b) => a.d < b.d ? -1 : 1).slice(0, 40);
  },
  out() { return (S.ranOut || []).filter(x => !onShopList(x.name)).map(x => String(x.name).slice(0, 40)).slice(0, 8); },
  async call(body) {
    const r = await fetch(PUSH_URL, { method: "POST", headers: { "Content-Type": "application/json", apikey: CONFIG.SUPABASE_KEY, Authorization: "Bearer " + CONFIG.SUPABASE_KEY }, body: JSON.stringify({ token: this.token(), ...body }) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "Server error " + r.status); return j;
  },
  async reg() { return navigator.serviceWorker.register("sw.js", { scope: "./" }); },
  async enable() {
    if (!this.supported()) throw new Error(isIOS() && !isStandalone() ? "ios-browser" : "unsupported");
    if (isIOS() && !isStandalone()) throw new Error("ios-browser");
    const perm = await Notification.requestPermission();
    if (perm !== "granted") throw new Error("denied");
    const reg = await this.reg(); await navigator.serviceWorker.ready;
    const { key } = await this.call({ action: "key" });
    let sub = await reg.pushManager.getSubscription();
    if (!sub) { try { sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(key) }); } catch (e) { console.warn(e); throw new Error("subscribe"); } }
    const st = this.settings(); st.on = true; S.prefs.reminders = st;
    await this.call({ action: "save", sub: sub.toJSON(), ...this.payload() });
    persist();
  },
  payload() { const st = this.settings(); return { tz: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", morning: st.morning, evening: st.evening, alerts: st.alerts, items: this.items(), out: this.out() }; },
  async disable() {
    try { await this.call({ action: "delete" }); } catch (e) {}
    try { const reg = await navigator.serviceWorker.getRegistration(); const sub = reg && await reg.pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch (e) {}
    const st = this.settings(); st.on = false; S.prefs.reminders = st; persist();
  },
  timer: null, lastSent: "",
  syncSoon() { if (!this.on()) return; clearTimeout(this.timer); this.timer = setTimeout(() => this.sync(), 4000); },
  async sync() {
    const body = this.payload(), sig = JSON.stringify(body); if (sig === this.lastSent) return;
    try { await this.call({ action: "update", ...body }); this.lastSent = sig; } catch (e) { console.warn("Reminder update failed", e); }
  }
};
function b64u(s) { const pad = "=".repeat((4 - s.length % 4) % 4), b = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(b, c => c.charCodeAt(0)); }
const fmtTime = hm => { const [h, m] = hm.split(":").map(Number); return new Date(2000, 0, 1, h, m).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); };
function openReminders(msg) {
  const st = Push.settings(), ios = isIOS(), inst = isStandalone();
  const blocked = "Notification" in window && Notification.permission === "denied";
  openModal(`<h2 id="authTitle">Reminders</h2>
    <p>A gentle nudge in the morning (what to use first, and anything you ran out of) and in the evening (“What did you use today?”). ${st.on ? "" : "Each phone turns them on separately."}</p>
    ${msg ? `<div class="msg ${msg[1] || "err"}" role="alert">${msg[0]}</div>` : ""}
    <form id="remForm" novalidate>
      <label class="rem-row" for="remMorning"><span>${icon("spark")}Morning</span><input type="time" id="remMorning" value="${esc(st.morning)}" required></label>
      <label class="rem-row" for="remEvening"><span>${icon("clock")}Evening</span><input type="time" id="remEvening" value="${esc(st.evening)}" required></label>
      <label class="rem-check"><input type="checkbox" id="remAlerts"${st.alerts ? " checked" : ""}> Name the foods to use soon, e.g. “Apples: best used within 2 days”</label>
      <div class="form-actions">
        ${st.on ? `<button class="btn primary" type="submit">${icon("check")}Save times</button><button class="btn" type="button" data-act="rem-test">Send a test now</button><button class="linkbtn" type="button" data-act="rem-off">Turn off reminders</button>`
          : `<button class="btn primary big" type="submit">${icon("spark")}Turn on reminders</button>`}
      </div>
    </form>
    ${!st.on && ios && !inst ? `<p class="small">On iPhone, reminders only work after Koken is on your Home Screen. <button class="linkbtn" data-act="install-guide">Show me how</button></p>` : ""}
    ${blocked ? `<p class="small">Notifications are blocked for Koken. Turn them on in your phone's Settings → Notifications → Koken, then try again.</p>` : ""}
    <p class="small muted">Times are in your phone's time zone.</p>`, st.on ? "#remMorning" : "#remForm button[type=submit]");
}
async function submitReminders() {
  const st = Push.settings();
  const m = $("#remMorning").value || "08:00", ev = $("#remEvening").value || "19:30", al = $("#remAlerts").checked;
  S.prefs.reminders = Object.assign(st, { morning: m, evening: ev, alerts: al });
  const btn = $("#remForm button[type=submit]"); btn.disabled = true; btn.textContent = "One moment…";
  try {
    if (!st.on) { await Push.enable(); openReminders([`Reminders are on: ${fmtTime(m)} and ${fmtTime(ev)}. Tap “Send a test now” to see one.`, "ok"]); }
    else { persist(); await Push.call({ action: "update", ...Push.payload() }); closeAuth(); toast(`Reminders set for ${fmtTime(m)} and ${fmtTime(ev)}.`); }
  } catch (e) {
    const why = { "ios-browser": "On iPhone, open Koken from its Home Screen icon first, then turn on reminders here.", denied: "Koken wasn't allowed to send notifications. You can allow them in your phone's Settings → Notifications → Koken.", unsupported: "This browser can't show reminders. On iPhone, add Koken to the Home Screen; on Android, use Chrome.",
      subscribe: "This browser didn't let Koken set up notifications. On iPhone, open Koken from its Home Screen icon; on Android, use Chrome. Then try again." }[e.message]
      || "Couldn't reach Koken's reminder service. Check the internet connection and try again.";
    S.prefs.reminders.on = false; persist();
    openReminders([why]);
    if (e.message === "ios-browser") setTimeout(() => {}, 0);
  }
}

/* ===== Clicks and forms ===== */
function dailyAct(act, t) {
  switch (act) {
    case "checkin": openCheckin(); return true;
    case "ci-again": openCheckin((S.ui.checkin || []).map(r => r.phrase).join(", ")); return true;
    case "ci-nothing": closeAuth(); S.prefs.lastCheckin = E.todayISO(); persist(); showLeft(0); return true;
    case "ci-undo": if (S.ui.ciUndo) { S.ui.ciUndo(); S.ui.ciUndo = null; persist(); rerender(); closeAuth(); toast("Put back as it was."); } return true;
    case "ci-kitchen": closeAuth(); setTab("kitchen"); return true;
    case "out-add": ranOutToShop(t.dataset.k); renderRanOut($("#homeOut")); if ($("#ciOut")) renderRanOut($("#ciOut")); toast("Added to the shopping list."); return true;
    case "out-all": (S.ranOut || []).slice().forEach(x => ranOutToShop(x.k)); renderRanOut($("#homeOut")); if ($("#ciOut")) renderRanOut($("#ciOut")); toast("Added to the shopping list."); return true;
    case "out-skip": S.ranOut = (S.ranOut || []).filter(x => x.k !== t.dataset.k); persist(); renderRanOut($("#homeOut")); if ($("#ciOut")) renderRanOut($("#ciOut")); return true;
    case "find-shop": { const n = $("#findText").value.trim(); if (n) { addShopItemQuiet(n); renderFind(); toast(`${n} is on the shopping list.`); } return true; }
    case "find-add": { const n = $("#findText").value.trim(); setTab("kitchen"); requestAnimationFrame(() => { const i = $("#qaText"); if (i) { i.value = n; i.focus(); } }); return true; }
    case "video": openVideo(); return true;
    case "install-guide": openInstallGuide(); return true;
    case "guide": openInstallGuide(t.dataset.v); return true;
    case "install-hide": S.prefs.hideInstall = true; persist(); renderInstallNudge(); return true;
    case "safe-hide": S.prefs.safeHideUntil = E.addDays(E.todayISO(), 7); persist(); renderInstallNudge(); toast("OK. I'll remind you next week."); return true;
    case "reminders": openReminders(); return true;
    case "rem-off": Push.disable().then(() => { closeAuth(); toast("Reminders are off on this phone."); }); return true;
    case "rem-test": t.disabled = true; Push.call({ action: "test", ...Push.payload() }).then(() => toast("Sent. It should arrive in a few seconds."), () => toast("Couldn't send the test. Check the internet connection and try again.")).finally(() => { t.disabled = false; }); return true;
  }
  return false;
}
function addShopItemQuiet(name) {
  const sh = shopState(), key = "x:" + E.norm(name);
  if (!sh.extra.some(x => x.key === key)) sh.extra.push({ key, name: name.charAt(0).toUpperCase() + name.slice(1) });
  persist();
}
function dailySubmit(id) {
  if (id === "checkinForm") { submitCheckin(); return true; }
  if (id === "checkinReview") { applyCheckin(); return true; }
  if (id === "remForm") { submitReminders(); return true; }
  if (id === "findForm") { const h = $("#findResults .find-hit"); if (h) h.click(); return true; }
  return false;
}
/* Links from notifications and Home Screen shortcuts: #checkin, #find */
function dailyRoute(h) {
  if ((h === "checkin" || h === "find") && $("#authModal") && !$("#authModal").hidden) closeAuth();
  if (h === "checkin") { history.replaceState(null, "", "#home"); setTab("home"); if (S.pantry.length) openCheckin(); return true; }
  if (h === "find") { history.replaceState(null, "", "#home"); setTab("home"); requestAnimationFrame(() => { const i = $("#findText"); if (i) { i.focus(); i.scrollIntoView({ block: "center" }); } }); return true; }
  return false;
}
document.addEventListener("input", e => { if (e.target && e.target.id === "findText") renderFind(); });

/* Offline: register the background helper on every visit, so Koken opens even with no internet. */
if ("serviceWorker" in navigator && location.protocol === "https:") window.addEventListener("load", () => { navigator.serviceWorker.register("sw.js", { scope: "./" }).catch(() => {}); });

/* First visit box: Enter adds the food (Shift+Enter for a new line). */
document.addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.target && e.target.id === "firstText") { e.preventDefault(); $("#firstAdd").requestSubmit(); }
});

/* The walkthrough video (about 2½ minutes). It opens full screen, with no sound: every word is on screen. */
function openVideo() {
  openModal(`<div class="walk-top"><h2 id="authTitle">How Koken works</h2><button class="btn primary walk-close" data-act="auth-close">Close</button></div>
    <video class="walk-video" src="video/koken-walkthrough.mp4" poster="video/poster.jpg" controls playsinline preload="metadata" aria-label="Video: how Koken works. No sound; all the words are on screen."></video>
    <p class="small muted walk-note">No sound: everything is written on screen. The gold outline shows what to tap.</p>`, ".walk-close");
  $("#authModal").classList.add("video-open");
  const v = document.querySelector(".walk-video");
  if (v) {
    v.addEventListener("error", () => { const p = document.querySelector(".walk-note"); if (p) p.textContent = "The video couldn't load here. Open Koken from its web address to watch it."; }, { once: true });
    try { const pr = v.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {}
  }
}
