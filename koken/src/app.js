/* =====================================================================
   APP: state, saving, and every screen. The engine (engine.js) does the
   thinking; this file only shows things and reacts to taps.
   ===================================================================== */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const E = Engine;
const LIB = RECIPES;
/* Draw the illustrated plate, then swap in a real photo if one exists and loads. */
const PHOTO_BASE = "img/";
function paint(cv, r) {
  if (!cv || !r) return;
  drawPlate(cv, r, null);
  const ph = PHOTOS[r.id]; if (!ph) { AIPhoto.attach(cv, r); return; }
  const img = new Image(); img.alt = r.title + (ph.ai ? " (AI-generated image)" : ""); img.decoding = "async"; img.loading = "lazy";
  img.className = cv.className + " dish-photo"; img.referrerPolicy = "no-referrer";
  img.onload = () => { if (cv.isConnected) { cv.replaceWith(img); requestAnimationFrame(() => img.classList.add("in")); } };
  img.src = ph.url || PHOTO_BASE + ph.file;
}
const GROUP_COLORS = { check: "var(--urgent)", first: "#C2410C", soon: "#B7791F", fresh: "var(--accent)", long: "#7A8A9A" };
const CUISINES = ["Filipino","Chinese","Japanese","Korean","Italian","American","Mexican","Southeast Asian","Middle Eastern","French","Any"];

/* ---------- State ---------- */
const S = {
  tab: "home", pantry: [], staples: [], saved: [], collections: [], week: [], history: [], plan: { days: {} }, cooking: null,
  prefs: { servings: null, maxTime: 0, cuisine: "any", diet: [], equipment: ["stove", "blender"], kind: "meals", v: 2 },
  sample: false, savedAt: 0,
  ui: { loc: "all", sort: "fresh", mode: "urgent", focus: [], pins: [], currentId: null, oneId: null, aiRecipes: [], aiBusy: false, servingsOverride: {}, planRange: "week", rescueId: null },
  aiChecking: true
};
const STORE_KEY = "p2p.v3";
function snapshot() { return { v: 3, owner: S.owner || null, feedback: S.feedback || {}, pantry: S.pantry, staples: S.staples, customFoods: S.customFoods || [], customBasics: S.customBasics || [], saved: S.saved, collections: S.collections, week: S.week, history: S.history, plan: S.plan, shop: S.shop || null, ranOut: S.ranOut || [], cooking: S.cooking, prefs: S.prefs, sample: S.sample, savedAt: S.savedAt || 0 }; }
function saveLocal() { try { localStorage.setItem(STORE_KEY, JSON.stringify(snapshot())); } catch (e) {} }
// Each save is always newer than anything this device has already seen, even if another device's clock runs ahead.
let wasSample = false;
function autoBasics() { return [E.DEFAULT_STAPLES, E.DEFAULT_STAPLES.concat(["onion", "fish_sauce", "flour"])].some(set => set.length === S.staples.length && set.every(k => S.staples.includes(k))); }
function persist() {
  // When the example kitchen becomes yours, its example basics go too (the same rule as on reload), so recipes never change after a refresh.
  if (wasSample && !S.sample && !(S.prefs && S.prefs.staplesChosen) && autoBasics()) S.staples = [];
  const prevSample = wasSample; wasSample = S.sample;
  trackRanOut(prevSample);
  S.savedAt = Math.max(Date.now(), (S.savedAt || 0) + 1); saveLocal(); if (typeof Cloud !== "undefined") Cloud.schedule(); }
let basicsMoved = false;
function applySnapshot(d) {
  if (!d) return;
  if (d.v !== 3) d = migrateV2(d);
  // Older saves had no cooking date. Only leftovers the app made itself ("I made this") were really cooked on the day
  // they were added; anything typed in might be older, so it gets no date and the person is asked.
  const madeHere = p => p.key === "leftover" && p.unit === "servings" && /^Leftover /.test(p.name || "");
  S.pantry = (d.pantry || []).map(p => E.newItem((p.cooked || (E.ING[p.key] || {}).isCooked) && !p.cookedOn && !p.unknownAge && p.loc !== "freezer" && madeHere(p) ? { ...p, cookedOn: p.added } : p));
  S.feedback = d.feedback || {};
  if (Array.isArray(d.pantry)) d.pantry.forEach(p => { if (p && /^\d/.test(p.name || "")) { const sp = E.splitNameNumber(p.name); if (sp.qty != null) { p.name = sp.name; if (p.qty == null) p.qty = sp.qty; } } });
  S.customFoods = Array.isArray(d.customFoods) ? d.customFoods : [];
  S.customFoods.forEach(f => f && f.name && E.addCustomFood(f.name)); // re-register your own foods before anything uses them
  S.customBasics = Array.isArray(d.customBasics) ? d.customBasics : [];
  S.staples = Array.isArray(d.staples) ? d.staples : [];
  // Seasonings in the food list (from before) become basics: no amounts, no dates.
  const moved = S.pantry.filter(p => isBasicKey(p.key));
  if (moved.length) { moved.forEach(p => { if (!S.staples.includes(p.key)) S.staples.push(p.key); }); S.pantry = S.pantry.filter(p => !isBasicKey(p.key)); S.prefs && (S.prefs.staplesChosen = true); basicsMoved = true; }
  // Basics used to be ticked automatically. Only keep them if the person chose them (or it's the example kitchen).
  if (!d.sample && autoBasics() && !(d.prefs && d.prefs.staplesChosen)) S.staples = [];
  wasSample = !!d.sample;
  S.saved = d.saved || []; S.collections = d.collections || []; S.week = d.week || [];
  S.plan = d.plan && d.plan.days ? d.plan : { days: {} }; S.shop = d.shop && typeof d.shop === "object" ? d.shop : null; S.ranOut = Array.isArray(d.ranOut) ? d.ranOut : []; if (typeof seedKeys === "function") seedKeys(); S.cooking = d.cooking && d.cooking.rid ? d.cooking : null;
  S.history = d.history || []; S.prefs = Object.assign({ servings: null, maxTime: 0, cuisine: "any", diet: [], equipment: ["stove", "blender"], kind: "meals" }, d.prefs || {});
  if ((S.prefs.v || 1) < 2) { if (!S.prefs.equipment.includes("blender")) S.prefs.equipment.push("blender"); S.prefs.kind = S.prefs.kind || "meals"; S.prefs.v = 2; }
  S.owner = d.owner || null;
  S.sample = !!d.sample; S.savedAt = d.savedAt || 0;
}
/* Older versions stored "days left" as a fixed number. Keep everything, convert it to dates. */
function migrateV2(d) {
  // "days left" in the old format were counted from when it was last saved, not from today
  const today = d.savedAt > 0 && d.savedAt <= Date.now() ? E.todayISO(new Date(d.savedAt)) : E.todayISO();
  const pantry = (d.pantry || []).map(o => {
    const parts = String(o.qty || "").split(",").map(x => x.trim()).filter(Boolean);
    const tries = (parts.length ? parts : [""]).map(q => E.parseIngredientText((q ? q + " " : "") + o.name).slice(-1)[0] || {});
    const parsed = tries.find(t => ["g", "kg", "ml", "l", "cup"].includes(t.unit)) || tries[0] || {};
    return { name: o.name, key: parsed.key || E.resolveKey(o.name), qty: parsed.qty ?? null, unit: parsed.unit || null, loc: parsed.loc,
      cooked: parsed.cooked, added: today, est: null, notes: "" }; // the old "days left" was a default, not a date the person chose: use the normal food estimate
  });
  const staples = (d.staples || []).filter(s => s.on).map(s => E.resolveKey(s.name)).filter(Boolean);
  const saved = (d.saved || []).map(z => ({ id: z.id || uid(), col: z.col || "", at: z.at || 0, ...(LIB.find(r => r.title === z.recipe?.title) ? { rid: LIB.find(r => r.title === z.recipe.title).id } : { recipe: legacyRecipe(z.recipe) }) }));
  return { v: 3, pantry, staples, saved, collections: d.collections || [], week: d.week || [], history: [], prefs: staples.length ? { staplesChosen: true } : null, sample: false, savedAt: d.savedAt || 0 };
}
function legacyRecipe(r) {
  if (!r) return null;
  return { id: "legacy-" + uid(), ai: true, title: r.title, cuisine: r.cuisine || "Any", style: "Home-style", desc: r.verdict || "", serves: r.servings || 2, prep: r.prep || 10, cook: r.cook || 15,
    difficulty: "Easy", equip: ["stove"], q: 4, plating: r.plating || "plate", palette: r.palette || ["#E9D7A8","#C98B4A","#5E8C3A","#F7F3EA"],
    ingredients: (r.ingredients || []).map(i => ({ k: E.resolveKey(i.name), n: i.name, q: null, u: null, amountText: i.amount || "" })),
    steps: r.steps || [], season: "", store: "Refrigerate leftovers within 2 hours and eat within 3 days. Reheat until steaming hot." };
}
function seedKitchen() {
  const t = E.todayISO(), ago = n => E.addDays(t, -n);
  S.pantry = [];
  E.addToPantry(S.pantry, [
    { name: "Leftover rice", key: "rice_cooked", qty: 2, unit: "cup", loc: "fridge", added: t, cookedOn: t },
    { name: "Leftover chicken", key: "chicken_cooked", qty: 1, unit: "cup", loc: "fridge", added: ago(1), cookedOn: ago(1) },
    { name: "Spinach", key: "spinach", qty: 150, unit: "g", loc: "fridge", added: ago(1) },
    { name: "Eggs", key: "egg", qty: 6, unit: "pcs", loc: "fridge", added: ago(5) },
    { name: "Cabbage", key: "cabbage", qty: 0.5, unit: "pcs", loc: "fridge", added: ago(4) },
    { name: "Carrots", key: "carrot", qty: 2, unit: "pcs", loc: "fridge", added: ago(4) },
    { name: "Tomatoes", key: "tomato", qty: 3, unit: "pcs", loc: "pantry", added: ago(2) },
    { name: "Bananas", key: "banana", qty: 2, unit: "pcs", loc: "pantry", added: ago(4) },
    { name: "Potatoes", key: "potato", qty: 4, unit: "pcs", loc: "pantry", added: ago(6) },
    { name: "Spaghetti", key: "pasta_dry", qty: 500, unit: "g", loc: "pantry", added: ago(30) },
    { name: "Canned tuna", key: "tuna", qty: 1, unit: "can", loc: "pantry", added: ago(30) },
    { name: "Chicken thighs", key: "chicken", qty: 500, unit: "g", loc: "freezer", added: ago(10) },
    { name: "Milk", key: "milk", qty: 500, unit: "ml", loc: "fridge", added: ago(1), opened: true, openedOn: ago(1) }
  ]);
  S.staples = E.DEFAULT_STAPLES.concat(["onion", "fish_sauce", "flour"]);
  S.collections = ["Weeknight", "Fridge clean-out"];
  S.saved = []; S.week = []; S.history = []; S.sample = true; wasSample = true;
}
function load() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(STORE_KEY) || "null"); } catch (e) {}
  let migrated = false;
  if (!d) { try { const old = JSON.parse(localStorage.getItem("p2p.v2") || "null"); if (old && Array.isArray(old.pantry)) { d = migrateV2(old); migrated = true; } } catch (e) {} }
  if (d) applySnapshot(d);
  else { // first visit: an empty kitchen and one simple question; the example kitchen is optional
    let demo = false; try { demo = localStorage.getItem("p2p.wantExample") === "1"; } catch (e) {}
    if (demo) seedKitchen(); else { seedKitchen(); S.pantry = []; S.staples = []; S.sample = false; wasSample = false; }
  }
  if (migrated || basicsMoved) { saveLocal(); basicsMoved = false; } // convert old data once, so its dates don't move forward on every visit
  loadUi(); seedKeys();
}
function resetToSample() { try { localStorage.removeItem(STORE_KEY); } catch (e) {} seedKitchen(); S.savedAt = 0; S.owner = null; }
/* After signing in on a device that had its own kitchen: ask before combining. */
function offerMerge(local) {
  S.ui.pendingMerge = local;
  const n = (local.pantry || []).length, r = (local.saved || []).length;
  openModal(`<h2 id="authTitle">Add this device's kitchen to your account?</h2>
    <p>Your account's kitchen is now showing. Before you signed in, this device also had ${n} food${n === 1 ? "" : "s"}${r ? " and " + r + " saved recipe" + (r === 1 ? "" : "s") : ""}.</p>
    <div class="form-actions"><button class="btn primary" data-act="merge-yes">Add them to my account</button><button class="linkbtn" data-act="merge-no">No, keep my account as it is</button></div>`);
}
function rerender() { setTab(S.tab, true); }

/* ---------- Helpers ---------- */
const fr = p => E.freshness(p);
const usable = () => E.usableItems(S.pantry);
function opts(extra = {}) {
  return { mode: S.ui.mode, prefs: S.prefs, maxTime: S.prefs.maxTime || 0, cuisine: S.prefs.cuisine, servings: S.prefs.servings || null, kind: S.prefs.kind || "meals", ...extra };
}
function allRecipes() { return LIB.concat(S.ui.aiRecipes); }
function getRecipe(id) { return allRecipes().find(r => r.id === id) || (S.saved.find(z => z.recipe && z.recipe.id === id) || {}).recipe || null; }
function match(r, extra = {}) {
  const sv = S.ui.servingsOverride[r.id] || S.prefs.servings || null;
  return E.fitMatch(r, S.pantry, S.staples, opts({ servings: sv, ...extra }));
}
function owns(name) {
  const k = E.resolveKey(name); if (!k) return null;
  const it = usable().find(x => x.p.key === k); if (it) return { item: it.p };
  if (S.staples.includes(k)) return { item: { name: E.ingName(k) } };
  return null;
}
/* Things you can't split nicely (eggs, garlic cloves) show as whole numbers when a recipe is scaled. */
function niceAmount(q, u, k) {
  if (q != null && ((u === "tsp" && q < 0.2) || (u === "tbsp" && q < 0.07))) return "a pinch";
  if (q != null && (k === "egg" || u === "clove") && Math.abs(q - Math.round(q)) > 0.01) return E.fmtAmount(Math.max(1, Math.round(q)), u) + (k === "egg" ? "" : "");
  return E.fmtAmount(q, u);
}
/* Steps are written for the full recipe. Point out, right in the step, anything you'll skip or swap. */
function stepNotes(step, m) {
  const t = " " + E.norm(step) + " ", out = [];
  const said = name => E.norm(name).split(" ").filter(w => w.length > 2).some(w => t.includes(" " + w.replace(/(es|s)$/, "")));
  for (const l of m.lines) {
    if (l.skipped && said(l.name)) out.push({ kind: "skip", text: `You don't have ${l.name.toLowerCase()}: skip it in this step.` });
    else if (l.sub && l.subFor && said(l.subFor)) out.push({ kind: "swap", text: `Use your ${l.name.toLowerCase()} instead of ${l.subFor.toLowerCase()} here.` });
  }
  return out;
}
/* Seasonings, sauces and other jars: tracked by how full the container is. */
const JARS = /^(cinnamon|cumin|paprika|pepper|chili_flakes|curry_powder|baking_powder|bay_leaf)$/, BOTTLES = /^(soy_sauce|vinegar|fish_sauce|oyster_sauce|sesame_oil|oil|ketchup|mayonnaise|honey|gochujang|peanut_butter|bagoong)$/;
function containerWord(k) { return JARS.test(k) ? "jar" : BOTTLES.test(k) ? (/mayonnaise|peanut_butter|bagoong|gochujang/.test(k) ? "jar" : "bottle") : "pack"; }
function isCondiment(p) { const v = E.ING[p.key] || {}; return !!v.pk && (v.c === "condiment" || ["flour", "butter"].includes(p.key)) && p.key !== "tamarind_mix"; }
/* How full a condiment is: fraction of one typical container, or null if unknown. */
function fillLevel(p) {
  if (!isCondiment(p) || p.qty == null) return null;
  const g = E.toGrams(p.key, p.qty, p.unit), pk = E.ING[p.key].pk;
  return g == null ? null : g / pk;
}
const COUNTABLE = /^(pcs|can|pack|servings|clove|stalk|bunch)$/;
const LEVELS = [[1, "Full"], [0.75, "¾"], [0.5, "Half"], [0.25, "¼"], [0.1, "Almost out"]];
function levelWord(f) { if (f >= 0.95) return "Full"; if (f <= 0.12) return "Almost out"; const q = Math.round(f * 4) / 4; return ({ 0.25: "¼", 0.5: "Half", 0.75: "¾" })[q] || ""; }
function amountLabel(p) {
  if (p.qty == null) return "Amount not recorded";
  const f = fillLevel(p);
  if (f != null && p.unit === "pack") {
    const w = containerWord(p.key), g = E.toGrams(p.key, p.qty, p.unit);
    const n = f > 1.05 ? `${E.fmtAmount(Math.round(f * 4) / 4, "pcs")} ${w}s` : `${levelWord(f) || E.fmtAmount(Math.round(f * 4) / 4, "pcs")} ${w}`;
    return `${n} · about ${g >= 100 ? Math.round(g / 10) * 10 : Math.round(g)} g`;
  }
  if ((p.unit === "tsp" && p.qty < 0.2) || (p.unit === "tbsp" && p.qty < 0.07)) return "A pinch";
  return E.fmtAmount(p.qty, p.unit);
}
/* Four-pointed twinkle stars: the "shine" used for every success. */
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 0C12.8 7.2 16.8 11.2 24 12 16.8 12.8 12.8 16.8 12 24 11.2 16.8 7.2 12.8 0 12 7.2 11.2 11.2 7.2 12 0Z"/></svg>';
const STAR_COLS = ["#F4B400", "#FFD35C", "#9BB8AC", "#2E6B5A", "#FFFFFF"];
function reducedMotion() { return matchMedia("(prefers-reduced-motion: reduce)").matches; }
/* Twinkle a few stars around an element (or a CSS selector). */
function sparkle(target, n = 5) {
  if (reducedMotion()) return;
  const el = typeof target === "string" ? document.querySelector(target) : target; if (!el) return;
  const r = el.getBoundingClientRect(); if (!r.width) return;
  const layer = document.createElement("div"); layer.className = "sparkles"; layer.setAttribute("aria-hidden", "true");
  for (let i = 0; i < n; i++) {
    const s = document.createElement("i"), size = 9 + Math.random() * 13, edge = Math.random() < .5;
    const x = edge ? (Math.random() < .5 ? r.left - 6 : r.right - 8) : r.left + Math.random() * r.width;
    const y = edge ? r.top + Math.random() * r.height : (Math.random() < .5 ? r.top - 10 : r.bottom - 8);
    s.innerHTML = STAR; s.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px;color:${STAR_COLS[i % 3]};animation-delay:${i * 70 + Math.random() * 120}ms`;
    layer.appendChild(s);
  }
  document.body.appendChild(layer); setTimeout(() => layer.remove(), 1600);
}
/* Finishing a meal: a burst of stars from the middle of the screen. */
function celebrate() {
  if (reducedMotion()) return;
  const box = document.createElement("div"); box.className = "celebrate"; box.setAttribute("aria-hidden", "true");
  const cx = innerWidth / 2, cy = innerHeight * .45;
  for (let i = 0; i < 26; i++) {
    const p = document.createElement("i"), ang = (i / 26) * Math.PI * 2 + Math.random() * .3, dist = 90 + Math.random() * Math.min(innerWidth, 520) * .45, size = 10 + Math.random() * 18;
    p.innerHTML = STAR; p.style.cssText = `left:${cx}px;top:${cy}px;width:${size}px;height:${size}px;color:${STAR_COLS[i % STAR_COLS.length]};--x:${Math.cos(ang) * dist}px;--y:${Math.sin(ang) * dist}px;animation-delay:${Math.random() * 160}ms`;
    box.appendChild(p);
  }
  document.body.appendChild(box); setTimeout(() => box.remove(), 1900);
}
let tt; function toast(m, action) {
  const t = $("#toast"); t.textContent = m;
  if (action) { const b = document.createElement("button"); b.type = "button"; b.className = "toast-act"; b.dataset.act = action.act; b.textContent = action.label; t.append(" ", b); }
  t.classList.toggle("has-act", !!action); t.classList.add("show"); clearTimeout(tt); tt = setTimeout(() => t.classList.remove("show"), action ? 5000 : 2500);
}
/* Undo: a removal can be taken back from the message that confirms it. */
let undoFn = null;
function undoable(msg, restore) { undoFn = restore; toast(msg, { act: "undo", label: "Undo" }); }
/* Take a food out of the kitchen, remembering exactly where it was so Undo puts it back. */
function takeOut(p, msg) {
  const i = S.pantry.indexOf(p); if (i < 0) return;
  S.pantry.splice(i, 1); S.ui.pins = S.ui.pins.filter(x => x !== p.id); persist();
  undoable(msg, () => { S.pantry.splice(Math.min(i, S.pantry.length), 0, p); });
}
/* Choices you make (sort order, which shelf, recipe mode, cookbook order) are remembered on this device. */
const UI_KEY = "p2p.ui", UI_KEEP = ["loc", "sort", "mode", "savedSort"];
function saveUi() { try { const o = {}; UI_KEEP.forEach(k => o[k] = S.ui[k]); localStorage.setItem(UI_KEY, JSON.stringify(o)); } catch (e) {} }
function loadUi() {
  try { const o = JSON.parse(localStorage.getItem(UI_KEY) || "null") || {};
    if (["all", "fridge", "freezer", "pantry"].includes(o.loc)) S.ui.loc = o.loc;
    if (["fresh", "date", "name", "loc"].includes(o.sort)) S.ui.sort = o.sort;
    if (["urgent", "most", "everything"].includes(o.mode)) S.ui.mode = o.mode; // "Cook with one" needs a food chosen each time
    if (["new", "ready", "quick", "az"].includes(o.savedSort)) S.ui.savedSort = o.savedSort;
  } catch (e) {}
}
function openModal(html, focusSel) { $("#authModal").classList.remove("video-open"); $("#authBox").innerHTML = html; $("#authModal").hidden = false; const f = focusSel ? $("#authBox " + focusSel) : $("#authBox input, #authBox button"); if (f) f.focus(); }
function closeAuth() { document.querySelectorAll("#authBox video").forEach(v => { try { v.pause(); } catch (e) {} }); $("#authModal").classList.remove("video-open"); $("#authModal").hidden = true; S.ui.afterCommit = null; S.ui.slotPick = null; if (S.ui.photoDraft) { if (S.ui.photoDraft.url) URL.revokeObjectURL(S.ui.photoDraft.url); S.ui.photoDraft = null; } }

/* ---------- Tabs ---------- */
const TABS = ["home", "kitchen", "cook"];
const RENDER = { home: () => renderHome(), kitchen: () => renderKitchen(), cook: () => renderCookView() };
/* Rescue now lives at the top of Kitchen, and Saved inside Cook. Old links (#rescue, #saved) still land in the right place. */
const TAB_ALIAS = { rescue: "kitchen", saved: "cook", cookbooks: "cook", studio: "cook", pantry: "kitchen" };
function renderCookView() {
  const saved = S.ui.cookView === "saved";
  $("#cookMain").hidden = saved; $("#cookSaved").hidden = !saved;
  $("#tabRecipes").setAttribute("aria-selected", String(!saved)); $("#tabSaved").setAttribute("aria-selected", String(saved));
  if (saved) renderSaved(); else renderCook();
}
function setTab(t, keepScroll) {
  const asked = t; if (asked === "rescue") S.ui.rescueOpen = true;
  if (asked === "saved" || asked === "cookbooks") S.ui.cookView = "saved";
  if (asked === "cook" || asked === "studio") S.ui.cookView = "recipes";
  if (TAB_ALIAS[t]) t = TAB_ALIAS[t];
  if (!TABS.includes(t)) t = "home";
  const from = S.tab; S.tab = t;
  document.querySelectorAll(".view").forEach(v => v.hidden = v.id !== "view-" + t);
  document.body.classList.toggle("on-settings", t === "settings");
  // slide in from the side the section lives on (Home ← Kitchen ← Cook ← Plan), cards settling one after another
  const view = $("#view-" + t), order = ["home", "kitchen", "cook", "plan"];
  if (view && from && from !== t) {
    view.classList.remove("enter-fwd", "enter-back"); void view.offsetWidth;
    view.classList.add(order.indexOf(t) >= order.indexOf(from) ? "enter-fwd" : "enter-back");
  }
  document.querySelectorAll("nav button").forEach(b => { if (b.dataset.tab === t) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
  const hash = t === "cook" && S.ui.cookView === "saved" ? "saved" : t;
  if (location.hash.slice(1) !== hash) history.replaceState(null, "", "#" + hash);
  RENDER[t]();
  renderNavCounts(); renderCookbar(); moveNavIndicator();
  if (asked === "rescue") { const w = $("#rescueWrap"); if (w && !w.hidden) { requestAnimationFrame(() => w.scrollIntoView({ block: "start" })); return; } }
  if (!keepScroll) window.scrollTo({ top: 0 });
}
/* the highlight under (desktop) or over (phone) the current section glides from tab to tab */
function moveNavIndicator() {
  const nav = document.querySelector("nav[aria-label=Sections]"); if (!nav) return;
  let ind = nav.querySelector(".nav-ind");
  if (!ind) { ind = document.createElement("span"); ind.className = "nav-ind"; ind.setAttribute("aria-hidden", "true"); nav.appendChild(ind); nav.classList.add("has-ind"); }
  const cur = nav.querySelector('button[aria-current="page"]'); if (!cur) { ind.style.opacity = "0"; return; }
  const nr = nav.getBoundingClientRect(), r = cur.getBoundingClientRect();
  ind.style.opacity = "1"; ind.style.width = r.width + "px"; ind.style.transform = `translateX(${r.left - nr.left + nav.scrollLeft}px)`;
}
window.addEventListener("resize", () => moveNavIndicator());
function renderNavCounts() {
  // Kitchen's badge counts the food that needs using soon (it turns red); with nothing urgent it shows how much food you have.
  const n = S.pantry.filter(p => ["check", "first"].includes(fr(p).group)).length, k = $("#navKitchen");
  k.textContent = n || S.pantry.length || ""; k.classList.toggle("urgent", !!n);
  k.setAttribute("aria-label", n ? `${n} need${n > 1 ? "" : "s"} using soon` : `${S.pantry.length} foods`);
  $("#navSaved").textContent = S.saved.length || "";
}

/* =====================================================================
   HOME
   ===================================================================== */
function renderHome() {
  if (typeof Tour !== "undefined") Tour.renderLink();
  const items = S.pantry.map(p => ({ p, f: fr(p) }));
  const check = items.filter(x => x.f.group === "check");
  $("#homeAlert").innerHTML = check.length ? `<button class="alert" data-act="tab" data-tab="rescue">${icon("stop")}<b>${check.length} food${check.length > 1 ? "s" : ""} may not be safe to eat.</b> See what to do in My kitchen →</button>` : "";
  const urgent = items.filter(x => x.f.group === "first" || x.f.group === "soon").sort((a, b) => (a.f.daysLeft ?? 99) - (b.f.daysLeft ?? 99));
  const moreUrgent = Math.max(0, urgent.length - 3); urgent.splice(3);
  $("#homeUse").innerHTML = urgent.length ? `<ul class="uselist">${urgent.map(({ p, f }) => `<li><button class="rowbtn plain" data-act="rescue-item" data-id="${p.id}">${foodArt(p)}<span class="ul-t"><span><b>${esc(p.name)}</b> <span class="muted">${esc(amountLabel(p))}</span></span><small>${esc(f.note)}</small></span>${freshBadge(f)}</button></li>`).join("")}</ul>` + (moreUrgent ? `<button class="linkbtn more-link" data-act="tab" data-tab="rescue">${moreUrgent} more in your kitchen →</button>` : "")
    : S.pantry.length ? emptyState("basket", "Nothing urgent", "Your kitchen is in good shape. Nothing needs using in the next few days.")
    : emptyState("fridge", "Your kitchen is empty", "Add the food you have and I'll show what to use first.", `<button class="btn primary" data-act="tab" data-tab="kitchen">Add food</button>`);
  const cooking = S.cooking && getRecipe(S.cooking.rid);
  const up = upcomingMeals(3);
  $("#homeResume").innerHTML = (cooking ? `<button class="resume" data-act="gc-resume"><span class="resume-ic">${icon("play")}</span><span><span class="label">Continue cooking</span><b>${esc(cooking.title)}</b><small>Step ${S.cooking.step + 1} of ${cooking.steps.length}</small></span>${icon("right")}</button>` : "")
    + (up.length ? `<div class="upcoming"><span class="label">${icon("calendar")}Coming up</span>${up.map(u => `<button class="up-item" data-act="tab" data-tab="plan"><b>${esc(u.r.title)}</b><small>${u.d === E.todayISO() ? "Today" : esc(E.prettyDate(u.d))} · ${esc(u.label)}</small></button>`).join("")}</div>` : "");
  const ranked = E.rankRecipes(allRecipes(), S.pantry, S.staples, opts({ mode: "urgent", servings: S.prefs.servings || null, kind: "meals" }));
  const drink = E.rankRecipes(allRecipes(), S.pantry, S.staples, opts({ mode: "urgent", servings: null, kind: "drinks" }))[0];
  const pick = ranked[0];
  $("#homePick").innerHTML = pick ? `<div class="pick-hero"><canvas width="240" height="300" id="homePickCanvas" aria-hidden="true"></canvas>
      <div><span class="label">${esc(pick.recipe.cuisine)} · ${pick.recipe.prep + pick.recipe.cook} min · ${esc(pick.recipe.difficulty || "Easy")}</span>
      <h3>${esc(pick.recipe.title)}</h3>
      <p class="why">${whyLine(pick)}</p>
      <button class="btn primary" data-act="open-recipe" data-id="${esc(pick.recipe.id)}">Cook this</button></div></div>`
    : `<p class="muted">Add a few foods and I'll suggest something.</p>`;
  if (pick) paint($("#homePickCanvas"), pick.recipe);
  const row = (m, pre = "") => `<li><button class="rowbtn" data-act="open-recipe" data-id="${esc(m.recipe.id)}"><b>${pre}${esc(m.recipe.title)}</b><span>${m.recipe.prep + m.recipe.cook} min · uses ${m.usedCount} of your foods${m.urgentUsed.length ? " · saves " + m.urgentUsed.length + " that need using" : ""}</span></button></li>`;
  if ($("#homeQuick")) $("#homeQuick").innerHTML = ranked.length > 1 || drink ? `<ul class="quicklist">${ranked.slice(1, 4).map(m => row(m)).join("")}${drink ? row(drink, "Drink: ") : ""}</ul>` : `<p class="muted">More ideas appear as you add food.</p>`;
  const meals = S.history.length, used = S.history.reduce((n, h) => n + (h.used || []).length, 0);
  $("#hProg").textContent = "Recently cooked"; $("#homeProgCard").hidden = !meals;
  $("#homeProgress").innerHTML = meals
    ? `<ul class="quicklist">${S.history.slice(-3).reverse().map(h => `<li><button class="rowbtn" data-act="open-recipe" data-id="${esc(h.rid || "")}"${getRecipe(h.rid) ? "" : " disabled"}><b>${esc(h.title)}</b><span>${E.prettyDate(E.todayISO(new Date(h.at)))} · ${h.servings} serving${h.servings > 1 ? "s" : ""} · cook again</span></button></li>`).join("")}</ul>
       <p class="muted small">${meals} meal${meals > 1 ? "s" : ""} cooked from your kitchen, ${used} food${used === 1 ? "" : "s"} used up.</p>`
    : `<ol class="steps3">
         <li><span class="n">1</span><div><b>Add your food</b><span>Type it the way you'd say it: "3 eggs, half a cabbage, leftover adobo".</span></div></li>
         <li><span class="n">2</span><div><b>See what to use first</b><span>Freshness estimates put food that's about to spoil at the top.</span></div></li>
         <li><span class="n">3</span><div><b>Cook something delicious</b><span>Recipes use only what you have, with smart swaps. Your kitchen updates when you're done.</span></div></li>
       </ol>`;
  { const g = $("#homeGuide"); if (g) {
    const today = (S.plan && S.plan.days && S.plan.days[E.todayISO()]) || {}, plannedToday = ["b", "l", "d", "s"].some(k => (today[k] || []).length);
    g.textContent = !S.pantry.length ? "Add a few foods to get recipe suggestions."
      : urgent.length || check.length ? "Start with the foods below: they need using soon."
      : plannedToday ? "Your meals for today are planned. Check them in the Planner."
      : pick ? "You have enough ingredients to start cooking." : "Add a few more foods to unlock recipes."; } }
  const firstRun = !S.pantry.length && !S.sample;
  document.body.classList.toggle("first-run", firstRun);
  // a calm cooking scene for the time of day: a pot of stew with the spoon stirring, steam rising, food floating by
  { const sc = $("#homeScene"); if (sc && typeof Greet !== "undefined" && Greet.scene) { const per = Greet.period(new Date().getHours());
      if (sc.dataset.p !== per) { sc.innerHTML = Greet.scene(per); sc.dataset.p = per; } }
    const dt = $("#homeDate"); if (dt) dt.textContent = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }); }
  { const pc = $("#homePickCard"); if (pc) pc.hidden = !pick; }
  { const h1 = $("#view-home .hero h1"), lead = $("#view-home .hero .lead");
    if (firstRun) { h1.textContent = "Good food starts with what you have."; lead.textContent = "Recipes made from what's already in your kitchen."; }
    else {
      const hr = new Date().getHours(), n = urgent.length + moreUrgent;
      h1.textContent = hr < 5 ? "Good evening" : hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening";
      const today = (S.plan && S.plan.days && S.plan.days[E.todayISO()]) || {}, plannedToday = ["b", "l", "d", "s"].some(k => (today[k] || []).length);
      lead.textContent = check.length ? `${check.length} food${check.length > 1 ? "s need" : " needs"} checking${n ? `, and ${n} to use soon` : ""}.`
        : n ? `${n} food${n > 1 ? "s" : ""} to use soon.` : plannedToday ? "Your meals for today are planned." : pick ? "Nothing needs using today. Here's an idea for what to cook." : "Add a few more foods to unlock recipes.";
    } }
  $("#homeSample").innerHTML = S.sample ? `<div class="note-bar"><span>You're looking at an <b>example kitchen</b>, so you can try everything right away.</span><button class="btn small" data-act="clear-sample">Start with my own food</button></div>` : "";
  renderDaily();
}
function whyLine(m) {
  const bits = [];
  if (m.urgentUsed.length) bits.push("Uses " + m.urgentUsed.slice(0, 3).map(p => p.name.toLowerCase()).join(", ") + " before " + (m.urgentUsed.length > 1 ? "they go" : "it goes") + " off");
  if (m.swaps.length) bits.push(m.swaps.length + " easy swap" + (m.swaps.length > 1 ? "s" : ""));
  if (m.scaledDown) bits.push("a smaller batch that fits what you have");
  return esc(bits.join(" · ") || "Made entirely from what you have");
}

/* =====================================================================
   MY KITCHEN
   ===================================================================== */
const ZONE_LOC = { "Freezer": "freezer", "Cupboard & counter": "pantry", "Fruit bowl & counter": "pantry" };
function renderKitchen() {
  $("#sampleNote").innerHTML = S.sample && S.ui.welcomeDone ? `<div class="note-bar"><span>This is a <b>sample kitchen</b> so you can see how it works.</span><button class="btn small" data-act="clear-sample">Start with an empty kitchen</button></div>` : "";
  const counts = { all: S.pantry.length, fridge: 0, freezer: 0, pantry: 0 }; S.pantry.forEach(p => counts[p.loc]++);
  S.ui.loc = "all"; // one list: each food still says where it is kept
  $("#kitchenSort").value = S.ui.sort;
  let items = S.pantry.filter(p => S.ui.loc === "all" || p.loc === S.ui.loc).map(p => ({ p, f: fr(p) }));
  S.ui.pins = S.ui.pins.filter(id => S.pantry.some(p => p.id === id));
  const card = ({ p, f }) => {
    const pinned = S.ui.pins.includes(p.id);
    const twin = S.pantry.some(q => q !== p && q.key === p.key && E.norm(q.name) === E.norm(p.name));
    const tags = [E.LOCS[p.loc], p.cooked ? (p.cookedOn ? "Cooked " + E.prettyDate(p.cookedOn) : "Cooked") : "", p.opened ? "Opened" : "", p.label ? (p.label.type === "useby" ? "Use-by date" : "Best-before date") : "",
      twin && !p.cooked ? "Bought " + E.prettyDate(p.added) : "", p.qty == null ? "Amount not recorded" : ""].filter(Boolean);
    return `<div class="item g-${f.group}${pinned ? " pinned" : ""}${S.ui.fresh && S.ui.fresh.includes(p.id) ? " just-added" : ""}">
      <button class="item-main" data-act="item-edit" data-id="${p.id}" aria-label="Edit ${esc(p.name)}">
        <span class="item-top">${foodArt(p)}<span class="item-id"><span class="name">${esc(p.name)}</span><span class="amt${p.qty == null ? " unknown" : ""}">${esc(amountLabel(p))}</span></span></span>
        <span class="fresh">${freshBadge(f)} <span class="fnote">${esc(f.note)}</span></span>
        ${isCondiment(p) ? (() => { const lv = fillLevel(p); return lv == null ? "" : `<span class="level" title="About ${Math.round(Math.min(lv, 1) * 100)}% of a ${containerWord(p.key)}"><i style="width:${Math.max(4, Math.min(lv, 1) * 100)}%"></i></span>`; })() : ""}
        <span class="tags">${tags.map(t => `<i>${esc(t)}</i>`).join("")}</span>
      </button>
      ${p.qty != null && COUNTABLE.test(p.unit || "") && !isCondiment(p) && f.group !== "check" ? `<div class="qstep" role="group" aria-label="Amount of ${esc(p.name)}"><button class="btn small" data-act="qty-step" data-id="${p.id}" data-d="-1" aria-label="One less ${esc(p.name)}">${icon("minus")}</button><span aria-live="polite">${esc(E.fmtAmount(p.qty, p.unit))}</span><button class="btn small" data-act="qty-step" data-id="${p.id}" data-d="1" aria-label="One more ${esc(p.name)}">${icon("plus")}</button></div>` : ""}
      ${isCondiment(p) && f.group !== "check" ? `<button class="btn small" data-act="level" data-id="${p.id}">${icon("jar")}How full?</button>` : ""}
      ${f.group === "check" ? `<button class="btn small danger" data-act="item-toss" data-id="${p.id}">Throw out</button>`
        : f.group === "first" || f.group === "soon" ? `<button class="btn small pinbtn" data-act="rescue-item" data-id="${p.id}">${icon("rescue")}Rescue it</button>`
        : p.loc === "freezer" ? `<button class="btn small pinbtn" data-act="thaw" data-id="${p.id}">Thaw in the fridge</button>`
        : `<button class="btn small pinbtn" data-act="pin" data-id="${p.id}" aria-pressed="${pinned}">${pinned ? "✓ Cook with this" : "Cook with this"}</button>`}
    </div>`;
  };
  let html = "";
  if (!items.length) html = S.pantry.length ? emptyState(S.ui.loc === "freezer" ? "freezer" : "shelf", "Nothing kept here", S.ui.loc === "freezer" ? "Nothing in the freezer yet. Freezing food that you won't eat in time is one of the easiest ways to waste less." : "Nothing stored here yet.")
    : emptyState("fridge", "Your kitchen is empty", "Type what you have in the box above, or scan a receipt.");
  else if (S.ui.sort === "fresh") {
    for (const [g, title, desc] of E.GROUPS) {
      const list = items.filter(x => x.f.group === g).sort((a, b) => (a.f.daysLeft ?? 999) - (b.f.daysLeft ?? 999));
      if (!list.length) continue;
      html += `<section class="group"><div class="group-head"><h2 style="--gc:${GROUP_COLORS[g]}">${title} <span class="mono muted">${list.length}</span></h2><p>${desc}</p></div><div class="grid">${list.map(card).join("")}</div></section>`;
    }
  } else {
    const by = { date: (a, b) => (a.f.dateISO || "9999").localeCompare(b.f.dateISO || "9999"), name: (a, b) => a.p.name.localeCompare(b.p.name), loc: (a, b) => a.p.loc.localeCompare(b.p.loc) || a.p.name.localeCompare(b.p.name) }[S.ui.sort];
    html = `<div class="grid">${items.sort(by).map(card).join("")}</div>`;
  }
  $("#kitchenList").innerHTML = html;
  S.ui.fresh = null;
  $("#kitchenWelcome").innerHTML = !S.pantry.length ? `<div class="welcome">${ill("basket")}<div><h2>Welcome to your kitchen</h2><p>Add the food you have and Koken shows what to use first and what you can cook. Pick any way to start:</p>${S.sample ? `<p class="small">Right now you're looking at an <b>example kitchen</b>. <button class="btn small" data-act="clear-sample">Empty it and add my own food</button></p>` : ""}
    <div class="ways"><button class="way" data-act="focus-add">${icon("list")}<b>Type several at once</b><small>“2 tomatoes, 1 onion, leftover rice”</small></button>
    <button class="way" data-act="item-new">${icon("plus")}<b>Add one with details</b><small>Amount, place and dates</small></button>
${S.pantry.length ? `    <button class="way" data-act="welcome-done">${icon("spark")}<b>Explore the example kitchen</b><small>${S.pantry.length ? "It's loaded: look around, then empty it" : "See how everything works first"}</small></button>` : ""}</div></div></div>` : "";
  $("#basicsAsk").innerHTML = needsBasics() && S.pantry.length ? basicsPicker() : "";
  $("#nextStep").innerHTML = S.ui.justAdded && S.pantry.length && !needsBasics() ? `<div class="nextstep"><div><h2>${icon("check", "ok")}Your kitchen is ready. What would you like to make?</h2></div>
    <div class="ways"><button class="way" data-act="cook-today">${icon("pot")}<b>Find a recipe</b></button><button class="way" data-act="tab" data-tab="rescue">${icon("rescue")}<b>Use food that needs attention</b></button>
<button class="way" data-act="tab" data-tab="plan">${icon("calendar")}<b>Plan several meals</b></button></div></div>` : "";
  { const st = $("#staples"); if (st) st.innerHTML = basicChips() + addBasicForm("stAdd"); }
  { const n = basicKeys().length, c = $("#basicsCount"); if (c) c.textContent = n ? `${n} basic${n === 1 ? "" : "s"}` : "none yet"; }
  renderNavCounts(); renderCookbar();
}
/* Which basics do you have? Nothing is assumed until the person ticks it. */
/* Everyday basics: only the ones you've added yourself ("salt", "rice wine"). Each can be removed with ✕. */
function basicKeys() { return [...new Set(S.staples)].filter(k => E.ING[k]); }
function basicChips() {
  const ks = basicKeys();
  if (!ks.length) return `<p class="basics-empty muted">Nothing here yet. Add the basics you always have, like salt, cooking oil or soy sauce.</p>`;
  return `<ul class="my-basics" aria-label="Your basics">${ks.map(k => `<li class="chip basic-chip">${esc(E.ingName(k))}<button type="button" class="basic-x" data-act="basic-remove" data-k="${esc(k)}" aria-label="Remove ${esc(E.ingName(k))} from your basics">${icon("close")}</button></li>`).join("")}</ul>`;
}
function addBasicForm(id) {
  return `<form class="add-basic" data-form="add-basic" novalidate><label class="sr" for="${id}">Add your own basic</label>
    <input type="text" id="${id}" placeholder="e.g. salt, oil, soy sauce" autocomplete="off" maxlength="120"><button class="btn small" type="submit">${icon("plus")}Add</button></form>`;
}
/* "rice wine, mirin" → ticked basics. Known foods use the app's own entry; new ones become named foods of their own. */
function addBasics(text) {
  const names = String(text || "").split(/\s*(?:,|;|\n|\band\b)\s*/i).map(s => s.trim()).filter(s => s.length > 1).slice(0, 10);
  if (!names.length) return [];
  const added = [];
  for (const n of names) {
    const k = E.addCustomFood(n); if (!k) continue;
    if (E.ING[k].custom) { S.customFoods = (S.customFoods || []).filter(f => f.key !== k).concat({ key: k, name: E.ingName(k) }); S.customBasics = [...new Set([...(S.customBasics || []), k])]; }
    if (!S.staples.includes(k)) S.staples.push(k);
    added.push(E.ingName(k));
  }
  S.prefs.staplesChosen = true; persist();
  return added;
}
function basicsPicker(compact) {
  return `<div class="basics${compact ? " compact" : ""}"><div><h2>${icon("jar")}Which basics do you have?</h2><p>Recipes only use what you've added. Type the everyday basics you keep, like salt and cooking oil, so recipes can count on them. Several at once is fine.</p></div>
    <div class="chips">${basicChips()}</div>${addBasicForm("bsAdd")}
    <div class="es-actions"><button class="btn primary small" data-act="basics-done">${icon("check")}Done</button></div></div>`;
}
function needsBasics() { return !S.sample && !S.prefs.staplesChosen && S.staples.length === 0; }
/* Seasonings and kitchen essentials (salt, cooking oil, soy sauce, spices…) aren't measured:
   typing them just ticks them as basics. Onions, garlic, butter and flour stay food with amounts. */
function isBasicKey(k) { const g = k && E.ING[k]; return !!(g && g.st && g.c === "condiment"); }
function takeBasics(items) {
  const basics = items.filter(x => isBasicKey(x.key)), rest = items.filter(x => !isBasicKey(x.key));
  if (basics.length) {
    const names = [...new Set(basics.map(x => E.ingName(x.key)))];
    basics.forEach(x => { if (!S.staples.includes(x.key)) S.staples.push(x.key); });
    S.prefs.staplesChosen = true; persist();
    S.ui.basicsNote = `${names.join(", ")} ${names.length > 1 ? "are" : "is a"} basic${names.length > 1 ? "s" : ""}: ticked, no amount needed.`;
    if (!rest.length) { toast(S.ui.basicsNote); S.ui.basicsNote = ""; rerender(); }
  }
  return rest;
}
function addFromText(text, where) {
  const parsed = E.parseIngredientText(text);
  if (!parsed.length) { toast("Type at least one food, like “3 eggs”."); return; }
  const items = takeBasics(parsed);
  if (!items.length) return;
  if (items.some(x => x.uncertain)) { openReview(items); return; }
  commitItems(items);
}
/* A quick look before adding when something's unclear: cooked food (when was it cooked?),
   vague amounts ("a little"), or foods the app doesn't know. Nothing is added until you confirm. */
function openReview(items, title, intro) {
  S.ui.review = items;
  const unitOpts = u => E.UNITS.map(x => `<option value="${x}"${(u || "pcs") === x ? " selected" : ""}>${x === "pcs" ? "pieces" : x}</option>`).join("");
  const why = x => [x.cooked ? "When was it cooked?" : "", x.vague || x.qty == null ? "How much is there?" : "", !x.key ? "I don't know this food yet: I'll use a cautious estimate." : ""].filter(Boolean).join(" ");
  openModal(`<h2 id="authTitle">${esc(title || "Check before adding")}</h2><p>${esc(intro || "A few details make the freshness and recipes accurate.")}</p>
    <form id="reviewForm">${items.map((x, i) => `<div class="rv${x.unsure ? " rv-unsure" : ""}" data-i="${i}">
      ${x.unsure ? `<span class="rv-flag">${icon("info")}Please check: is this right?</span>` : ""}${x.line ? `<small class="rv-line">On the receipt: “${esc(x.line)}”</small>` : ""}
      <div class="rv-head"><input type="text" id="rvName${i}" value="${esc(x.name)}" aria-label="Food name"><button type="button" class="linkbtn" data-act="rv-remove" data-i="${i}" aria-label="Don't add ${esc(x.name)}">Remove</button></div>
      <small class="muted">${esc(why(x))}</small>
      <div class="row3"><label>Amount<input type="number" id="rvQty${i}" min="0" step="any" value="${x.qty ?? ""}" placeholder="Not sure"></label>
        <label>Unit<select id="rvUnit${i}">${unitOpts(x.unit || (E.ING[x.key] || {}).u)}</select></label>
        <label>Where<select id="rvLoc${i}">${Object.entries(E.LOCS).map(([k, l]) => `<option value="${k}"${x.loc === k ? " selected" : ""}>${l}</option>`).join("")}</select></label></div>
      ${x.cooked ? `<label>Cooked<select id="rvCooked${i}" data-rvcooked="${i}"><option value="">Choose…</option><option value="0">Today</option><option value="1">Yesterday</option><option value="2">2 days ago</option><option value="3">3 days ago</option><option value="pick">Pick a date</option><option value="unknown">I'm not sure</option></select></label>
        <input type="date" id="rvDate${i}" max="${E.todayISO()}" hidden aria-label="Date it was cooked">` : ""}
    </div>`).join("")}
    <div id="formErr"></div>
    <div class="form-actions"><button class="btn primary" type="submit">Add to my kitchen</button><button class="linkbtn" type="button" data-act="auth-close">Cancel</button></div></form>`, "#reviewForm input");
}
function submitReview() {
  const items = [], errs = [];
  (S.ui.review || []).forEach((x, i) => {
    const row = document.querySelector(`.rv[data-i="${i}"]`); if (!row || row.hidden) return;
    const name = $("#rvName" + i).value.trim(); if (!name) return;
    const qv = $("#rvQty" + i).value, qty = qv === "" ? null : Number(qv);
    if (qty != null && !(qty > 0)) errs.push(`${name}: the amount must be a positive number.`);
    const it = { ...x, name, qty, unit: qty == null ? null : $("#rvUnit" + i).value, loc: $("#rvLoc" + i).value, added: E.todayISO() };
    if (E.norm(name) !== E.norm(x.name)) it.key = E.resolveKey(name);
    if (x.cooked) {
      const c = $("#rvCooked" + i).value;
      if (!c) errs.push(`${name}: choose when it was cooked (or “I'm not sure”).`);
      else if (c === "unknown") it.unknownAge = true;
      else if (c === "pick") { const d = $("#rvDate" + i).value; if (!d || d > E.todayISO()) errs.push(`${name}: pick the date it was cooked.`); else it.cookedOn = d; }
      else it.cookedOn = E.addDays(E.todayISO(), -Number(c));
    }
    items.push(it);
  });
  if (errs.length) { $("#formErr").innerHTML = `<div class="msg err" role="alert">${errs.map(esc).join("<br>")}</div>`; return; }
  const after = S.ui.afterCommit; S.ui.afterCommit = null;
  closeAuth(); if (items.length) { S.ui.keepFood = !!after; commitItems(items); S.ui.keepFood = false; if (after) after(); }
}
function commitItems(items) {
  items = takeBasics(items);
  if (!items.length) return;
  // Adding your own food to the example kitchen starts YOUR kitchen: the example foods go (one tap brings them back).
  let leftExample = false;
  // (Not when it comes from the shopping list: that plan was built on this food.)
  if (S.sample && S.pantry.length && !S.ui.keepFood) {
    S.ui.exampleBackup = { pantry: S.pantry, staples: S.staples.slice() };
    S.pantry = []; leftExample = true;
  }
  const before = S.pantry.length;
  const r = E.addToPantry(S.pantry, items.map(x => ({ ...x, added: x.added || E.todayISO() })));
  if (!S.ui.keepFood) S.sample = false; persist();
  const unknown = r.added.filter(p => !p.key).map(p => p.name);
  let msg = r.added.length ? "Added " + r.added.map(p => p.name).join(", ") : "";
  if (r.merged.length) msg += (msg ? ". " : "") + "Updated " + r.merged.map(p => p.name + " (now " + amountLabel(p) + ")").join(", ");
  if (unknown.length) msg += ". I don't know " + unknown.join(", ") + " yet, so freshness is a cautious estimate: tap it to set a date";
  if (r.added.some(p => S.pantry.some(q => q !== p && q.key === p.key && E.norm(q.name) === E.norm(p.name)))) msg += ". Kept as a separate batch because its dates differ";
  if (leftExample) toast(msg + ". This is now your own kitchen, so the example food was cleared.", { act: "keep-example", label: "Keep the example food too" });
  else toast(msg + "." + (S.ui.basicsNote ? " " + S.ui.basicsNote : ""));
  S.ui.basicsNote = "";
  S.ui.fresh = r.added.concat(r.merged).map(p => p.id); S.ui.justAdded = true;
  if (S.tab === "kitchen") renderKitchen(); else if (S.tab === "home") renderHome();
  renderNavCounts();
  requestAnimationFrame(() => { document.querySelectorAll(".item.just-added").forEach((el, i) => i < 4 && setTimeout(() => sparkle(el, 4), i * 120)); sparkle("#navKitchen", 3); });
  return S.pantry.length - before;
}

/* ----- Add / edit food ----- */
function itemForm(p) {
  S.ui.photoDraft = null;
  const isNew = !p; p = p || { name: "", qty: null, unit: "pcs", loc: "fridge", added: E.todayISO(), cooked: false, opened: false, label: null, unknownAge: false, notes: "" };
  const unitOpts = E.UNITS.map(u => `<option value="${u}"${(p.unit || "pcs") === u ? " selected" : ""}>${u === "pcs" ? "pieces" : u}</option>`).join("");
  return `<h2 id="authTitle">${isNew ? "Add food" : "Edit " + esc(p.name)}</h2>
  <form id="itemForm" data-id="${isNew ? "" : p.id}" novalidate>
    <label for="fName">What is it?<input type="text" id="fName" value="${esc(p.name)}" required placeholder="e.g. Chicken thighs"></label>
    ${photoField(isNew ? null : p.id)}
    <div class="row2"><label for="fQty">How much?<input type="number" id="fQty" min="0" step="any" value="${p.qty ?? ""}" placeholder="Optional"></label>
      <label for="fUnit">Unit<select id="fUnit">${unitOpts}</select></label></div>
    <fieldset><legend>Where is it kept?</legend><div class="radios">${Object.entries(E.LOCS).map(([k, l]) => `<label><input type="radio" name="fLoc" value="${k}"${p.loc === k ? " checked" : ""}> ${l}</label>`).join("")}</div></fieldset>
    <label class="check"><input type="checkbox" id="fCooked"${p.cooked ? " checked" : ""}> It's cooked food or leftovers</label>
    <label for="fAdded" id="fAddedWrap"${p.cooked ? " hidden" : ""}>Bought on<input type="date" id="fAdded" value="${esc(p.added || "")}" max="${E.todayISO()}"></label>
    <label for="fCookedOn" id="fCookedWrap"${p.cooked ? "" : " hidden"}>Cooked on<input type="date" id="fCookedOn" value="${esc(p.cookedOn || "")}" max="${E.todayISO()}"></label>
    <label class="check"><input type="checkbox" id="fUnknown"${p.unknownAge ? " checked" : ""}> I'm not sure when it was made or bought</label>
    <label class="check"><input type="checkbox" id="fOpened"${p.opened ? " checked" : ""}> The package is open</label>
    <label for="fOpenedOn" id="fOpenedWrap"${p.opened ? "" : " hidden"}>Opened on<input type="date" id="fOpenedOn" value="${esc(p.openedOn || "")}" max="${E.todayISO()}"></label>
    <fieldset><legend>Expiry date (optional)</legend>
      <div class="row2 date-row"><label for="fLabelType" class="sr">Type of date</label><select id="fLabelType"><option value="">No date: estimate for me</option><option value="useby"${p.label?.type === "useby" ? " selected" : ""}>Use by / Expiry (printed, safety)</option><option value="bestbefore"${p.label?.type === "bestbefore" ? " selected" : ""}>Best before (printed, quality)</option><option value="own"${!p.label && p.est ? " selected" : ""}>My own use-by date</option></select>
      <label for="fLabelDate" class="sr">Date</label><input type="date" id="fLabelDate" value="${esc(p.label?.date || p.est || "")}"></div>
      <p class="hint">A <b>use-by</b> date is about safety: don't eat after it. A <b>best-before</b> date is about quality. Use <b>my own date</b> for homemade food or anything without a label.</p></fieldset>
    <label for="fNotes">Notes (optional)<input type="text" id="fNotes" value="${esc(p.notes || "")}" maxlength="200"></label>
    <div id="formErr"></div>
    <div class="form-actions"><button class="btn primary" type="submit">${isNew ? "Add to my kitchen" : "Save changes"}</button>
    ${isNew ? "" : `<button class="btn" type="button" data-act="item-used" data-id="${p.id}">I used it up</button><button class="btn danger" type="button" data-act="item-delete" data-id="${p.id}">Throw out</button>`}
    <button class="linkbtn" type="button" data-act="auth-close">Cancel</button></div>
  </form>`;
}
function readItemForm() {
  const v = id => document.getElementById(id);
  const qty = v("fQty").value === "" ? null : Number(v("fQty").value);
  const lt = v("fLabelType").value, ld = v("fLabelDate").value;
  return { name: v("fName").value.trim(), qty, unit: v("fUnit").value, loc: (document.querySelector('input[name="fLoc"]:checked') || {}).value || "fridge",
    cooked: v("fCooked").checked, added: v("fAdded").value || E.todayISO(), cookedOn: v("fCooked").checked ? (v("fCookedOn").value || null) : null, unknownAge: v("fUnknown").checked, opened: v("fOpened").checked,
    openedOn: v("fOpened").checked ? (v("fOpenedOn").value || E.todayISO()) : null,
    label: lt && lt !== "own" && ld ? { type: lt, date: ld } : null, est: lt === "own" && ld ? ld : null, notes: v("fNotes").value.trim() };
}
/* Photo spot in the Edit dialog: a preview square, Add/Change, Remove. The choice is kept as a draft until you save. */
function photoField(id) {
  const d = S.ui.photoDraft, cur = d ? (d.remove ? null : d.url) : (id ? FoodPhoto.url(id) : null);
  return `<div class="photo-field" id="photoField"><span class="pf-label">Photo <small>(optional)</small></span>
    <div class="pf-row"><span class="pf-preview">${cur ? `<img src="${cur}" alt="Your photo of this food">` : icon("camera")}</span>
      <span class="pf-btns"><label class="btn small pf-pick">${icon("camera")}${cur ? "Change photo" : "Add a photo"}<input type="file" id="fPhoto" accept="image/*" class="sr"></label>
      ${cur ? `<button type="button" class="btn small" data-act="photo-remove">Remove photo</button>` : ""}</span></div>
    <small class="muted">Kept on this device and shown on the food's card.</small><div id="photoErr"></div></div>`;
}
function refreshPhotoField() { const f = $("#photoField"), form = $("#itemForm"); if (f && form) f.outerHTML = photoField(form.dataset.id || null); }
async function pickPhoto(file) {
  if (!file) return;
  try { const blob = await FoodPhoto.shrink(file); if (S.ui.photoDraft && S.ui.photoDraft.url) URL.revokeObjectURL(S.ui.photoDraft.url); S.ui.photoDraft = { blob, url: URL.createObjectURL(blob) }; refreshPhotoField(); }
  catch (e) { const el = $("#photoErr"); if (el) el.innerHTML = `<div class="msg err" role="alert">Couldn't read that picture. Try a JPG or PNG photo.</div>`; }
}
async function commitPhoto(id) {
  const d = S.ui.photoDraft; S.ui.photoDraft = null; if (!d || !id) return;
  if (d.remove) await FoodPhoto.remove(id); else if (d.blob) await FoodPhoto.set(id, d.blob);
  rerender();
}
function submitItemForm(form) {
  const data = readItemForm(), id = form.dataset.id;
  const sp = E.splitNameNumber(data.name); if (sp.qty != null) { data.name = sp.name; if (data.qty == null) data.qty = sp.qty; }
  const errs = E.validateItem({ ...data, qty: data.qty });
  if (lt_missing(data)) errs.push("Add the date, or choose “No date: estimate for me”.");
  if (errs.length) { $("#formErr").innerHTML = `<div class="msg err" role="alert">${errs.map(esc).join("<br>")}</div>`; return; }
  if (id) {
    const i = S.pantry.findIndex(p => p.id === id); if (i < 0) return;
    const key = E.norm(data.name) === E.norm(S.pantry[i].name) ? S.pantry[i].key : E.resolveKey(data.name);
    const old = S.pantry[i];
    const thawedOn = old.loc === "freezer" && data.loc !== "freezer" ? E.todayISO() : (data.loc === "freezer" ? null : old.thawedOn);
    S.pantry[i] = E.newItem({ ...old, ...data, key, id, thawedOn });
    commitPhoto(id);
    if (thawedOn && thawedOn !== old.thawedOn) toast("Moved out of the freezer: freshness now counts from today, when it started thawing.");
    toast("Saved " + data.name + ".");
  } else if (isBasicKey(E.resolveKey(data.name))) {
    const k = E.resolveKey(data.name); if (!S.staples.includes(k)) S.staples.push(k); S.prefs.staplesChosen = true;
    closeAuth(); persist(); rerender(); toast(`${E.ingName(k)} is a basic: ticked, no amount needed.`); return;
  } else {
    const r = E.addToPantry(S.pantry, [{ ...data }]);
    const nid = (r.added[0] || r.merged[0] || {}).id; commitPhoto(nid);
    toast(r.merged.length ? "Added to your existing " + r.merged[0].name + "." : "Added " + data.name + ".");
  }
  S.sample = false; persist(); closeAuth(); rerender();
}
function lt_missing(d) { const lt = document.getElementById("fLabelType").value, ld = document.getElementById("fLabelDate").value; return !!lt && !ld; }

/* ----- picking foods to cook with ----- */
function renderCookbar() {
  const bar = $("#cookbar"), items = S.ui.pins.map(id => S.pantry.find(p => p.id === id)).filter(Boolean);
  if (S.tab !== "kitchen" || !items.length) { bar.hidden = true; return; }
  bar.innerHTML = `<span class="what"><b>${items.length} picked:</b> ${esc(items.map(i => i.name).join(", "))}</span>
    <button class="btn small" data-act="pins-clear">Clear</button><button class="btn primary small" data-act="cook-pins">Find recipes →</button>`;
  bar.hidden = false;
}

/* =====================================================================
   COOK SOMETHING
   ===================================================================== */
const MODES = [
  ["urgent", "Save urgent food", "Uses what needs using first"],
  ["most", "Use the most", "Recipes that use lots of what you have"],
  ["one", "Cook with one", "Build a meal around one food"],
  ["everything", "Use everything", "A few dishes that clear your kitchen"]
];
function renderCook() {
  if (S.ui.mode !== "urgent") S.ui.mode = "urgent"; // one list: food to use first comes first
  const u = usable().filter(x => E.ING[x.p.key]?.c !== "condiment").sort((a, b) => E.GROUP_RANK[a.fr.group] - E.GROUP_RANK[b.fr.group]);
  if (S.ui.mode === "one" && !S.ui.oneId && u.length) S.ui.oneId = u[0].p.id;
  const P = S.prefs;
  const cz = P.cuisine && P.cuisine !== "any" ? P.cuisine : "Any cuisine";
  const summary = [({ meals: "Meals", drinks: "Drinks", both: "Meals & drinks" })[P.kind || "meals"], P.maxTime ? `${P.maxTime} min or less` : "Any time", cz, P.servings ? `${P.servings} people` : null, P.diet.length ? `${P.diet.length} diet` : null].filter(Boolean).join(" · ");
  // only shows when you came from a food ("Cook with this"); the recipe choices themselves are in Settings
  $("#cookFilters").innerHTML = S.ui.focus.length ? `<span class="anchor">Built around: ${esc(S.ui.focus.map(id => (S.pantry.find(p => p.id === id) || {}).name).filter(Boolean).join(", "))}<button data-act="focus-clear" aria-label="Stop building around these">×</button></span>` : "";
  { const rc = $("#recipeChoices"); if (rc) rc.innerHTML = recipeChoicesHTML(); }
  renderIdeas();
}
/* ---------- Settings: its own page, with its own address (#settings) ---------- */
function openSettingsPage() {
  if (S.tab !== "settings") S.ui.backTab = S.tab;
  if ($("#authModal") && !$("#authModal").hidden) closeAuth();
  if (location.hash !== "#settings") history.pushState({ koken: "settings" }, "", "#settings");
  setTab("settings");
}
function closeSettingsPage() {
  if (history.state && history.state.koken === "settings") history.back();   // the hashchange brings you back where you were
  else setTab(S.ui.backTab || "home");
}
function renderSettingsPage() {
  const pushOn = typeof Push !== "undefined" && Push.on();
  const row = (act, ic, label, sub) => `<button class="btn" data-act="${act}">${icon(ic)}<span>${label}${sub ? `<small>${sub}</small>` : ""}</span></button>`;
  $("#settingsPage").innerHTML = `
    <div class="sp-group"><h2>Your kitchen</h2><div class="settings-list">
      ${row("basics-open", "list", "Your basics", "Salt, oil, soy sauce… no amounts needed")}
      ${row("recipe-choices", "pot", "Recipe choices", "Time, cuisine, how many people")}
      ${row("prefs", "leaf", "Diet & equipment", "")}
    </div></div>
    <div class="sp-group"><h2>Reminders & your phone</h2><div class="settings-list">
      ${row("reminders", "clock", "Reminders", pushOn ? `${fmtTime(Push.settings().morning)} and ${fmtTime(Push.settings().evening)}` : "Off")}
      ${row("install-guide", "home", "Put Koken on your Home Screen", "")}
      ${row("account", "user", typeof Cloud !== "undefined" && Cloud.user ? "Your account" : "Sign in", "Free AI for receipts, and one kitchen on two phones")}
      ${row("ai-info", "spark", "Free AI: " + (AI.ready ? "on" : "off"), "")}
    </div></div>
    <div class="sp-group"><h2>Help</h2><div class="settings-list">
      ${row("tour", "info", "How to use Koken (tour)", "")}
      ${row("video", "play", "Watch the video", "")}
      ${row("send-feedback", "chat", "Send feedback", "")}
    </div></div>
    <section class="treat" aria-labelledby="treatTitle">
      <div class="treat-art" aria-hidden="true">${MILKTEA_ART}</div>
      <div class="treat-text"><h2 id="treatTitle">Enjoying Koken?</h2>
        <p>Koken is free, with no ads, and made by one person. If it's helped you waste less food, you're welcome to buy the developer a milk tea. Thank you ♡</p>
        ${typeof tipsOn === "function" && tipsOn()
          ? `<div class="tj-btns">${CONFIG.GCASH_QR ? `<button class="btn tj-gcash" data-act="tip-gcash"><span class="g" aria-hidden="true">G</span>GCash / QR Ph</button>` : ""}${CONFIG.TIP_URL ? `<a class="btn" href="${esc(CONFIG.TIP_URL)}" target="_blank" rel="noopener" data-act="tip-link">${icon("star")}Card / PayPal</a>` : ""}</div>`
          : `<p class="treat-soon">A way to send one is coming soon.</p>`}
      </div>
    </section>`;
}
const MILKTEA_ART = `<svg viewBox="0 0 64 80" class="milktea"><path d="M40 4l-6 22" stroke="#F2BE6E" stroke-width="4" stroke-linecap="round"/>
  <path d="M14 24h36l-4 48a5 5 0 0 1-5 4H23a5 5 0 0 1-5-4z" fill="#F4EEDF" opacity=".95"/><path d="M16.5 40h31l-3 32a4 4 0 0 1-4 3.5H23.5a4 4 0 0 1-4-3.5z" fill="#C89B6D"/>
  <rect x="11" y="19" width="42" height="7" rx="3.5" fill="#F4EEDF"/>
  <g fill="#3B2618"><circle cx="25" cy="66" r="3.2"/><circle cx="33" cy="69" r="3.2"/><circle cx="40" cy="65" r="3.2"/><circle cx="29" cy="60" r="3"/><circle cx="37" cy="58.5" r="3"/></g>
  <path d="M24 33c3-2 6 2 9 0s6 2 9 0" fill="none" stroke="#C89B6D" stroke-width="2" stroke-linecap="round" opacity=".6"/></svg>`;

/* Recipe choices (meals or drinks, people, time, cuisine, diet): set once in Settings. */
function recipeChoicesHTML() {
  const P = S.prefs;
  return `<div class="field"><span>Show</span><div class="seg" role="group" aria-label="Meals or drinks">${[["meals","Meals"],["drinks","Drinks"],["both","Both"]].map(([k,l]) => `<button data-act="kind" data-k="${k}" aria-pressed="${(P.kind || "meals") === k}">${l}</button>`).join("")}</div></div>
    <div class="field"><span>People</span><div class="stepper"><button data-act="serv" data-d="-1" aria-label="Fewer people">−</button><b>${P.servings || "Recipe"}</b><button data-act="serv" data-d="1" aria-label="More people">+</button></div></div>
    <label class="field">Time<select id="timeSel">${[[0, "Any time"], [20, "20 min or less"], [30, "30 min or less"], [45, "45 min or less"], [60, "1 hour or less"]].map(([v, l]) => `<option value="${v}"${P.maxTime === v ? " selected" : ""}>${l}</option>`).join("")}</select></label>
    <label class="field">Cuisine<select id="cuisineSel"><option value="any">Any cuisine</option>${CUISINES.filter(c => c !== "Any").map(c => `<option${P.cuisine === c ? " selected" : ""}>${c}</option>`).join("")}</select></label>
    ${(P.kind || "meals") !== "meals" || P.maxTime || (P.cuisine && P.cuisine !== "any") || P.servings ? `<button class="linkbtn" data-act="filters-clear">Back to the usual</button>` : ""}`;
}
function openRecipeChoices() {
  openModal(`<h2 id="authTitle">Recipe choices</h2><p>Koken only shows recipes that fit these.</p><div class="recipe-choices" id="recipeChoices">${recipeChoicesHTML()}</div>
    <div class="form-actions"><button class="btn primary" data-act="auth-close">Done</button></div>`, "#recipeChoices button");
}
function openBasics() {
  openModal(`<h2 id="authTitle">Your basics</h2><p>Food you always keep, like salt, oil or soy sauce. Recipes can count on them.</p><div class="staples" id="staples">${basicChips() + addBasicForm("stAdd")}</div>
    <div class="form-actions"><button class="btn primary" data-act="auth-close">Done</button></div>`, "#stAdd");
}
/* Your ratings shape what's suggested: loved it ranks up, problems rank down, "didn't work" ranks well down. */
const FB = { good: ["It turned out well", 8], changed: ["I changed an ingredient", 0], improve: ["It needs improvement", -10], amounts: ["The quantities were wrong", -12], unclear: ["The instructions were unclear", -12], bad: ["It didn't work / didn't taste good", -30] };
function fbKind(f) { return f && (f.kind || (f.reason && Object.keys(FB).find(k => FB[k][0] === f.reason)) || "bad"); }
function feedbackPenalty(list) { const fb = S.feedback || {}; list.forEach(m => { const f = fb[m.recipe.id]; if (f) m.score.total += (FB[fbKind(f)] || FB.bad)[1]; }); return list.sort((a, b) => b.score.total - a.score.total); }
function currentList() {
  const focus = S.ui.mode === "one" ? (S.ui.oneId ? [S.ui.oneId] : []) : S.ui.focus;
  if (S.ui.mode === "everything") return { plan: E.planEverything(allRecipes(), S.pantry, S.staples, opts({ focus }), undefined) };
  return { list: feedbackPenalty(E.rankRecipes(allRecipes(), S.pantry, S.staples, opts({ focus }))) };
}
function ideaCard(m, extra = "") {
  const r = m.recipe;
  return `<button class="pick" data-act="pick" data-id="${esc(r.id)}" aria-pressed="${S.ui.currentId === r.id}">
    <canvas width="128" height="160" data-pthumb="${esc(r.id)}" aria-hidden="true"></canvas>
    <span class="pt"><span class="ready-tag${m.unconfirmed && m.unconfirmed.length ? " check" : ""}">${m.unconfirmed && m.unconfirmed.length ? "Check amounts" : "Ready to cook"}</span><strong>${esc(r.title)}</strong>
    <span class="meta">${icon("clock")}${r.prep + r.cook} min</span>${extra}</span></button>`;
}
function styleLabel(r) { return r.ai ? "AI recipe" : esc(r.style || "Classic"); }
function renderIdeas() {
  const res = currentList();
  let html = "";
  if (res.plan) {
    const { dishes, covered, left } = res.plan;
    const total = covered.length + left.length;
    if (!dishes.length) html += `<div class="empty">No good way to use these together yet. Try “Save urgent food”.</div>`;
    html += dishes.map((m, i) => ideaCard(m, `<span class="meta">Dish ${i + 1}</span>`)).join("");
    S.ui.lastList = dishes;
  } else {
    const list = res.list;
    S.ui.lastList = list;
    if (needsBasics()) html += `<div class="basics-note">${icon("info")}<span>Recipes only use food you've added. Add the basics you keep (salt, oil…) to unlock more.</span><button class="btn small" data-act="go-basics">Choose basics</button></div>`;
    html += `<p class="count"><b>${list.length}</b> recipe${list.length === 1 ? "" : "s"} you can make now${S.ui.mode === "urgent" ? ", most urgent first" : ""}</p>`;
    const filtered = S.prefs.maxTime || (S.prefs.cuisine && S.prefs.cuisine !== "any") || (S.prefs.diet || []).length;
    html += list.slice(0, 30).map(m => ideaCard(m)).join("") || `<div class="empty">${!S.pantry.length ? "Add some food in My kitchen first." : filtered ? "Nothing fits your recipe choices. You can change time, cuisine or diet in Settings." : "Nothing can be made from only what's in your kitchen yet. Add a few more foods, or your basics (salt, oil…) in Settings."}</div>`;
  }
  html += `<div class="ai-more">${AI.ready ? `<button class="btn" data-act="ai-more"${S.ui.aiBusy ? " disabled" : ""}>${S.ui.aiBusy ? "Asking the AI…" : "Ask the AI for more ideas"}</button><small>AI recipes are checked against your kitchen before they're shown.</small>` : `<small>Recipes come from a curated library of well-known dishes, so they work even without AI.</small>`}</div>`;
  $("#ideas").innerHTML = html;
  document.querySelectorAll("canvas[data-pthumb]").forEach(cv => paint(cv, getRecipe(cv.dataset.pthumb)));
  const shown = (S.ui.lastList || []).map(m => m.recipe.id);
  if (!S.ui.currentId || !shown.includes(S.ui.currentId)) S.ui.currentId = shown[0] || null;
  document.querySelectorAll(".pick[data-act=pick]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.id === S.ui.currentId)));
  renderDetail();
}
/* phones: show the recipe list, or one recipe on its own; desktop shows both side by side as before */
function markDetailOpen() {
  const cm = $("#cookMain"); if (!cm) return;
  const on = !!(S.ui.detailOpen && S.ui.currentId);
  cm.classList.toggle("detail-open", on);
  if (on && matchMedia("(max-width:820px)").matches) requestAnimationFrame(() => window.scrollTo({ top: 0 }));
}
function renderDetail() {
  markDetailOpen();
  const box = $("#detail"); const r = S.ui.currentId && getRecipe(S.ui.currentId);
  if (!r) { box.innerHTML = `<div class="empty">Pick a recipe on the left.</div>`; return; }
  const m = match(r);
  if (!m.ok) { box.innerHTML = `<div class="empty">You no longer have everything for ${esc(r.title)}${m.missing.length ? " (missing " + esc(m.missing.join(", ")) + ")" : ""}.</div>`; return; }
  const sv = m.servings;
  const lineHTML = l => {
    if (l.skipped) return `<li class="skip"><div><span class="iname">${esc(l.name)}</span> <span class="amt">${esc(l.ing.q != null ? E.fmtAmount(l.q, l.ing.u) : "")}</span>${l.ing.note ? `<span class="inote">${esc(l.ing.note)}</span>` : ""}</div><span class="st">Optional: skip it</span></li>`;
    const u = l.unit || l.ing.u;
    const amount = l.ing.q == null ? esc(l.ing.amountText || "") : esc(niceAmount(l.q, u, l.ing.k));
    const have = l.src === "pantry" ? l.items.map(x => x.p.name + (x.p.qty != null ? " (" + amountLabel(x.p) + ")" : "")).join(", ") : "";
    const tag = l.src === "pantry" ? `<span class="st have">Yours</span>` : `<span class="st">Your basics</span>`;
    const sw = l.sub ? `<div class="swapbox"><b>Swap: ${esc(E.fmtAmount(l.q, u))} ${esc(l.name.toLowerCase())} instead of ${esc(l.subFor.toLowerCase())}</b><span><i>Flavor:</i> ${esc(l.sub.f)}</span><span><i>Texture:</i> ${esc(l.sub.t)}</span><span><i>How:</i> ${esc(l.sub.w)}</span></div>` : "";
    const need = E.fmtAmount(l.q, u);
    const haveTxt = l.haveG != null && l.needG ? Math.round(l.haveG / l.needG * 100) : null;
    let short = "";
    if (l.unconfirmed) short = `<span class="inote warn">Amount not recorded. You need ${esc(need)}; how much do you have?</span>${l.items.filter(x => x.p.qty == null).map(x => `<span class="setqty"><label class="sr" for="sq-${x.p.id}">Amount of ${esc(x.p.name)}</label><input type="number" min="0" step="any" id="sq-${x.p.id}" placeholder="Amount"><select id="squ-${x.p.id}" aria-label="Unit">${E.UNITS.map(un => `<option${un === u ? " selected" : ""}>${un}</option>`).join("")}</select><button class="btn small" data-act="set-qty" data-id="${x.p.id}">Save amount</button></span>`).join("")}`;
    else if (l.tolUsed) short = `<span class="inote warn">You have about ${haveTxt}% of this. ${esc(l.ing.tolNote || "A little less is fine here.")}</span>`;
    else if (l.short && l.ing.opt) short = `<span class="inote">You have a little less than this; just use what you have.</span>`;
    else if (l.topUp) short = `<span class="inote">Uses what's left in your kitchen, topped up from your basics.</span>`;
    return `<li><div><span class="iname">${esc(l.sub ? l.name : (l.ing.any ? l.ing.label || l.name : l.name))}</span> <span class="amt">${amount}</span>${l.ing.note ? `<span class="inote">${esc(l.ing.note)}</span>` : ""}${have ? `<span class="inote">From: ${esc(have)}</span>` : ""}${short}${sw}</div>${tag}</li>`;
  };
  const safety = E.safetyNotes(m);
  box.innerHTML = `<button class="linkbtn detail-back" data-act="detail-back">${icon("left")}All recipes</button>
    <div class="detail-top">
      <div><div class="frame"><canvas id="plate" width="480" height="600" aria-label="Illustration of ${esc(r.title)}"></canvas></div>${PHOTOS[r.id] ? `<p class="photo-credit">${PHOTOS[r.id].page ? `<a href="${esc(PHOTOS[r.id].page)}" target="_blank" rel="noopener">${esc(PHOTOS[r.id].credit || "")}</a>` : esc(PHOTOS[r.id].credit || "")}${PHOTOS[r.id].ai ? " · AI-generated image" : ""}</p>` : AIPhoto.caption(r)}</div>
      <div class="detail-head">
        <span class="label">${esc(r.cuisine)} · <span class="style-${(r.style || "").toLowerCase()}">${styleLabel(r)}</span></span>
        <h2>${esc(r.title)}</h2>
        <p>${esc(r.desc)}</p>
        ${r.styleNote ? `<p class="small muted">${esc(r.styleNote)}</p>` : ""}
        ${r.ai ? `<p class="small warnbox">Written by AI${r.reviewed ? ", reviewed for taste and safety," : ""} and checked against your kitchen and sensible amounts. AI recipes aren't test-cooked or guaranteed, so read it through before cooking and follow the safety notes.</p>` : ""}
        <dl class="spec">
          <div><dt>${r.kind === "drink" ? "Makes" : "Serves"}</dt><dd>${m.scaledDown ? `<small class="warn-line">The full recipe makes ${r.serves}. You have enough of ${esc((E.matchRecipe(r, S.pantry, S.staples, opts({ servings: r.serves })).amountShort || []).map(a => a.name.toLowerCase()).join(", ") || "everything")} for ${m.servings}, so every amount below is scaled to ${m.servings}.</small>` : ""}<div class="stepper"><button data-act="rserv" data-d="-1" aria-label="Fewer servings">−</button><b>${sv}${r.kind === "drink" ? " glass" + (sv > 1 ? "es" : "") : ""}</b><button data-act="rserv" data-d="1" aria-label="More servings">+</button></div></dd></div>
          <div><dt>Time</dt><dd>${r.prep} min prep · ${r.cook} min cooking</dd></div>
          <div><dt>Difficulty</dt><dd>${esc(r.difficulty || "Easy")}</dd></div>
          <div><dt>From your kitchen</dt><dd>${m.usedCount} of your foods + staples · <b class="ok">nothing to buy</b>${m.urgentUsed.length ? `<br><span class="urg">Uses up: ${esc(m.urgentUsed.map(p => p.name).join(", "))}</span>` : ""}</dd></div>
        </dl>
        ${S.feedback && S.feedback[r.id] ? `<p class="small ${FB[fbKind(S.feedback[r.id])][1] < 0 ? "warnbox" : "okbox"}">You said: “${esc(FB[fbKind(S.feedback[r.id])][0])}${S.feedback[r.id].note ? " · " + esc(S.feedback[r.id].note) : ""}”.</p>` : ""}
        <div class="actions-row">
          <button class="btn primary" data-act="gc-start">${icon("play")}Start cooking</button>
          <button class="btn" data-act="cooked">${icon("check")}I made this</button>
          <div class="save-wrap">${isSaved(r) ? `<button class="btn saved" data-act="save-open">✓ Saved</button>` : `<button class="btn" data-act="save-quick">Save recipe</button>`}
            <div class="pop" id="savePop" hidden><span class="label">Put it in a cookbook</span>
              ${S.collections.map(cn => `<button class="opt" data-act="save-to" data-col="${esc(cn)}">${esc(cn)}</button>`).join("")}
              <form id="popNew"><input type="text" id="popNewName" placeholder="New cookbook" aria-label="New cookbook name" required><button class="btn small" type="submit">Add</button></form>
              <button class="opt" data-act="unsave-current" style="color:var(--urgent)">Remove from saved</button></div></div>
        </div>
      </div>
    </div>
    <section><div class="sec-title"><h3>Ingredients</h3><span class="label">for ${sv}</span></div><ul class="ings">${m.lines.map(lineHTML).join("")}</ul></section>
    <section><div class="sec-title"><h3>Method</h3><span class="label">${r.steps.length} steps</span></div><ol class="steps">${r.steps.map(s => `<li><span>${esc(s)}${stepNotes(s, m).map(n => `<small class="stepnote ${n.kind}">${esc(n.text)}</small>`).join("")}</span></li>`).join("")}</ol></section>
    ${r.season ? `<section><div class="sec-title"><h3>Seasoning</h3></div><p>${esc(r.season)}</p></section>` : ""}
    <section><div class="sec-title"><h3>Storing & leftovers</h3></div><p>${esc(r.store || "Refrigerate within 2 hours and eat within 3 days. Reheat until steaming hot.")}</p></section>
    <section class="safety"><div class="sec-title"><h3>Food safety</h3></div><ul>${safety.map(n => `<li>${esc(n)}</li>`).join("")}</ul></section>
    <section><div class="sec-title"><h3>Rescue my dish</h3><span class="label">Mid-cook fixes</span></div>
      <div class="rescue">${["Too salty", "Too watery", "Needs brightness", "Needs more depth", "Too spicy", "Too bland"].map(p => `<button class="btn small" data-act="rescue" data-p="${p}">${p}</button>`).join("")}</div>
      <div class="fixes" id="fixes"></div></section>`;
  paint($("#plate"), r);
}

/* ----- "I made this" ----- */
function openCooked() {
  const r = getRecipe(S.ui.currentId); if (!r) return;
  const m = match(r);
  const rows = E.planDeductions(m);
  S.ui.cooking = { rid: r.id, rows, servings: m.servings };
  openModal(`<h2 id="authTitle">Did you make ${esc(r.title)}?</h2>
    <p>Check how much you used, then I'll update your kitchen. Nothing changes until you confirm.</p>
    <form id="cookedForm">
      <div class="cooked-rows">${rows.map((x, i) => { const p = S.pantry.find(q => q.id === x.id) || x, jar = x.unit === "pack" && isCondiment(p), pk = jar ? E.ING[p.key].pk : 1;
        return `<div class="crow"><span class="cname">${esc(x.name)}<small>${x.qty != null ? "You have " + esc(jar ? amountLabel(p) : E.fmtAmount(x.qty, x.unit)) : "Amount not recorded"}</small></span>
        ${x.qty != null ? `<label class="sr" for="take${i}">Amount of ${esc(x.name)} used</label><input type="number" id="take${i}" min="0" step="any" value="${x.take == null ? "" : jar ? Math.round(x.take * pk * 10) / 10 : x.take}" data-pk="${pk}"><span class="u">${esc(jar ? "g" : x.unit === "pcs" ? "" : x.unit || "")}</span>` : `<span></span><span></span>`}
        <label class="check"><input type="checkbox" id="all${i}"${x.all ? " checked" : ""}> Used it all</label></div>`; }).join("") || `<p class="muted">This recipe only used staples.</p>`}</div>
      <label for="leftServ">Servings left over to keep<input type="number" id="leftServ" min="0" max="50" step="1" value="0"></label>
      <p class="hint">Leftovers go in your fridge with their own safe-to-eat window${r.ingredients.some(i => i.k === "rice_cooked" || i.k === "rice_raw") ? " (24 hours, because they contain rice)" : " (3 days)"}.</p>
      <div class="form-actions"><button class="btn primary" type="submit">Yes, update my kitchen</button><button class="linkbtn" type="button" data-act="auth-close">Not yet</button></div>
    </form>`, "#cookedForm button[type=submit]");
}
function submitCooked() {
  const c = S.ui.cooking; if (!c) return;
  const r = getRecipe(c.rid);
  const rows = c.rows.map((x, i) => {
    const all = document.getElementById("all" + i).checked;
    const el = document.getElementById("take" + i);
    let take = el ? Number(el.value) / (Number(el.dataset.pk) || 1) : null;  // jars and bottles are typed in grams
    if (el && (!(take >= 0) || el.value === "")) take = 0;
    return { ...x, all, take };
  });
  const res = E.applyDeductions(S.pantry, rows);
  S.pantry = res.pantry;
  const left = Math.max(0, Math.min(50, parseInt(document.getElementById("leftServ").value, 10) || 0));
  if (left) S.pantry.push(E.leftoverItem(r, left));
  S.history.push({ at: Date.now(), rid: r.id, title: r.title, servings: c.servings, used: res.used.map(u => ({ name: u.name, qty: u.qty, unit: u.unit, all: u.all, g: E.toGrams(u.key, u.qty, u.unit) })), leftovers: left });
  markPlanCooked(r.id); if (S.cooking && S.cooking.rid === r.id) S.cooking = null;
  S.sample = false; persist(); closeAuth();
  celebrate(); toast(`Kitchen updated: ${res.used.length} food${res.used.length === 1 ? "" : "s"} used${left ? ", " + left + " serving" + (left > 1 ? "s" : "") + " of leftovers saved" : ""}. Enjoy!`);
  rerender();
  if (!(S.feedback || {})[r.id]) setTimeout(() => { if ($("#authModal").hidden) { S.ui.currentId = r.id; openFeedback(true); } }, 1400);
}

/* ----- "This didn't work": recipe feedback ----- */
function openFeedback(afterCook) {
  const r = getRecipe(S.ui.currentId); if (!r) return;
  openModal(`<h2 id="authTitle">How did ${esc(r.title)} go?</h2><p>Your answer shapes what I suggest next${CLOUD_OK ? " and is sent to the site owner to help fix the recipe" : ""}.</p>
    <form id="feedbackForm"><div class="fb-grid">${Object.entries(FB).map(([k, [label]], i) => `<label class="fb-opt fb-${k}"><input type="radio" name="fbReason" value="${k}"${(afterCook ? k === "good" : i === 0) ? " checked" : ""}><span>${icon(k === "good" ? "star" : k === "changed" ? "spark" : k === "bad" ? "stop" : "info")}${esc(label)}</span></label>`).join("")}</div>
    <label for="fbNote">Anything to add? (optional)<input type="text" id="fbNote" maxlength="300" placeholder="e.g. used lime instead of calamansi; needed 10 more minutes"></label>
    <div class="form-actions"><button class="btn primary" type="submit">Save</button><button class="linkbtn" type="button" data-act="auth-close">${afterCook ? "Skip" : "Cancel"}</button></div></form>`);
}
async function submitFeedback() {
  const r = getRecipe(S.ui.currentId); if (!r) return;
  const kind = (document.querySelector('input[name="fbReason"]:checked') || {}).value || "bad", reason = FB[kind][0], note = $("#fbNote").value.trim().slice(0, 300);
  S.feedback = S.feedback || {}; S.feedback[r.id] = { kind, reason, note, at: Date.now() }; persist(); closeAuth(); if (S.tab === "cook") renderIdeas();
  let sent = false;
  if (CLOUD_OK && navigator.onLine) sent = await sendFeedback({ recipe_id: r.id, recipe_title: r.title, reason, note, ai: !!r.ai });
  const effect = FB[kind][1] > 0 ? "I'll suggest it more often." : FB[kind][1] < 0 ? "It's ranked lower for you now." : "Noted.";
  toast(`Thanks! ${effect}${sent ? " Your note was sent to the site owner." : ""}`);
}

/* ----- Diet & equipment ----- */
function openPrefs() {
  const D = [["vegetarian", "Vegetarian"], ["nopork", "No pork"], ["nobeef", "No beef"], ["noseafood", "No seafood"], ["nodairy", "No dairy"], ["noegg", "No eggs"], ["nogluten", "No gluten"]];
  const EQ = [["stove", "Stove"], ["blender", "Blender"], ["oven", "Oven"], ["microwave", "Microwave"], ["ricecooker", "Rice cooker"]];
  openModal(`<h2 id="authTitle">Diet & equipment</h2><form id="prefsForm">
    <fieldset><legend>Leave out</legend><div class="chips">${D.map(([k, l]) => `<label class="chip"><input type="checkbox" name="diet" value="${k}"${S.prefs.diet.includes(k) ? " checked" : ""}>${l}</label>`).join("")}</div></fieldset>
    <fieldset><legend>I can cook with</legend><div class="chips">${EQ.map(([k, l]) => `<label class="chip"><input type="checkbox" name="equip" value="${k}"${S.prefs.equipment.includes(k) ? " checked" : ""}>${l}</label>`).join("")}</div></fieldset>
    <p class="hint">Diet choices filter by ingredient. Always check labels yourself for allergies.</p>
    <div class="form-actions"><button class="btn primary" type="submit">Save</button><button class="linkbtn" type="button" data-act="auth-close">Cancel</button></div></form>`);
}

/* ----- AI: more ideas, checked before showing ----- */
async function askAIMore() {
  if (S.ui.aiBusy) return;
  S.ui.aiBusy = true; renderIdeas();
  const u = usable().sort((a, b) => E.GROUP_RANK[a.fr.group] - E.GROUP_RANK[b.fr.group]);
  const kitchen = u.map(x => `- ${x.p.name}${x.p.qty != null ? ": " + E.fmtAmount(x.p.qty, x.p.unit) : ""} (${x.fr.note})`).join("\n");
  const staples = S.staples.map(E.ingName).join(", ");
  const focusNames = (S.ui.mode === "one" ? [S.ui.oneId] : S.ui.focus).map(id => (S.pantry.find(p => p.id === id) || {}).name).filter(Boolean);
  const have = allRecipes().map(r => r.title).join("; ");
  const P = S.prefs;
  try {
    const res = await AI.json(`You are a careful home-cooking expert writing recipes for a "cook from what you have" app.
KITCHEN (most urgent first):
${kitchen}
ALWAYS AVAILABLE: ${staples}, water
${focusNames.length ? "MUST FEATURE: " + focusNames.join(", ") + "\n" : ""}${P.diet.length ? "DIET: avoid " + P.diet.join(", ") + "\n" : ""}${P.maxTime ? "TIME LIMIT: " + P.maxTime + " minutes total\n" : ""}${P.servings ? "SERVINGS: " + P.servings + "\n" : ""}ALREADY SUGGESTED (don't repeat): ${have}

${S.prefs.kind === "drinks" ? "Write 3 refreshing NON-ALCOHOLIC drinks (smoothies, shakes or fresh fruit juices)" : "Write 3 genuinely delicious, practical MEALS"}, based on well-established recipes, that use ONLY the kitchen and always-available items. Prefer food that needs using first, but never at the cost of taste or safety. Don't force ingredients that don't belong together.
Use correct proportions, proper seasoning, realistic times, and standard safe cooking temperatures (poultry 74°C/165°F, ground meat 71°C/160°F). Never invent unusual temperatures or times.
If a dish is changed from the traditional version, set style to "Home-style"; if it mixes cuisines, "Fusion". Only use "Classic" when it's made the traditional way.
JSON only:
{"recipes":[{"title":"","cuisine":"","style":"Classic|Home-style|Fusion","desc":"one sentence","serves":2,"prep":10,"cook":15,"difficulty":"Easy|Medium","ingredients":[{"name":"exactly as in the kitchen list","qty":1,"unit":"pcs|g|kg|ml|cup|tbsp|tsp|clove|stalk|can","optional":false,"replaces":null}],"steps":["4-8 clear steps"],"season":"seasoning advice","store":"storage and reheating advice"}]}`);
    const arr = (res && res.recipes) || [];
    const cands = []; let dropped = 0;
    for (const x of arr.slice(0, 3)) {
      const r = aiToRecipe(x);
      if (r && match(r).ok) cands.push({ r, x }); else dropped++;
    }
    // Second opinion: a strict head-chef review. Only recipes rated tasty, practical and safe are kept.
    let kept = [];
    if (cands.length) {
      try {
        const rev = await AI.json(`You are a strict head chef and food-safety inspector reviewing recipes before they're published.
For each recipe, rate taste (1-5: would people happily cook and eat this again?) and practicality (1-5), and say if anything is unsafe (undercooked meat, risky storage, wrong temperatures, raw egg in drinks).
Be critical: a recipe that just throws leftovers together, has odd flavor pairings, wrong proportions or vague steps scores 3 or less.
RECIPES:
${cands.map((c, i) => `#${i} ${c.x.title}\nIngredients: ${c.x.ingredients.map(g => (g.qty || "") + " " + (g.unit || "") + " " + g.name).join("; ")}\nSteps: ${c.x.steps.join(" | ")}`).join("\n\n")}
JSON only: {"reviews":[{"index":0,"taste":4,"practical":4,"unsafe":false,"problem":"one short sentence or empty"}]}`, { fast: true });
        const by = new Map(((rev && rev.reviews) || []).map(v => [v.index, v]));
        cands.forEach((c, i) => { const v = by.get(i); if (v && v.taste >= 4 && v.practical >= 4 && !v.unsafe) { c.r.reviewed = true; kept.push(c.r); } else dropped++; });
      } catch (e) { kept = []; dropped += cands.length; }
    }
    kept.forEach(r => S.ui.aiRecipes.push(r));
    toast(kept.length ? `Added ${kept.length} AI recipe${kept.length > 1 ? "s" : ""}${dropped ? `; left out ${dropped} that didn't pass the taste, safety or ingredient checks` : ""}.` : "None of the AI's ideas passed the taste, safety and ingredient checks, so I left them out. The curated recipes are still here.");
  } catch (e) {
    if (e && e.code === "puter_sign_in") openPuterConnect(() => askAIMore());
    else if (e && e.code === "sign_in") { toast("Sign in to use the AI."); openAuth("signin"); }
    else toast("The AI couldn't answer just now. The recipe library still works. Try again later.");
  } finally { S.ui.aiBusy = false; if (S.tab === "cook") renderIdeas(); }
}
function aiToRecipe(x) {
  if (!x || !x.title || !Array.isArray(x.ingredients) || !Array.isArray(x.steps) || x.steps.length < 3) return null;
  const prep = Math.round(+x.prep || 0), cook = Math.round(+x.cook || 0);
  if (prep < 0 || cook < 0 || prep + cook < 3 || prep + cook > 240) return null;
  const ings = [];
  for (const i of x.ingredients) {
    const k = E.resolveKey(i.name) || (S.pantry.find(p => E.norm(p.name) === E.norm(i.name)) || {}).key;
    if (!k) { if (i.optional) continue; return null; }
    const unit = ({ g: "g", kg: "kg", ml: "ml", cup: "cup", cups: "cup", tbsp: "tbsp", tsp: "tsp", clove: "clove", cloves: "clove", stalk: "stalk", can: "can", pcs: "pcs", piece: "pcs", pieces: "pcs", l: "l" })[String(i.unit || "").toLowerCase()] || "pcs";
    const q = +i.qty > 0 && +i.qty < 5000 ? +i.qty : null;
    ings.push({ k, q, u: unit, opt: !!i.optional, note: i.replaces ? "instead of " + i.replaces : "" });
  }
  if (ings.filter(i => i.q == null).length > ings.length * 0.3) return null; // needs real quantities
  // Sanity limits per serving: reject recipes with clearly wrong amounts.
  const serves = Math.max(1, Math.min(12, Math.round(+x.serves || 2)));
  const per = k => ings.filter(i => i.k === k && i.q != null).reduce((g, i) => g + (E.toGrams(k, i.q, i.u) || 0), 0) / serves;
  const drink = S.prefs.kind === "drinks";
  if (per("salt") > 6 || per("soy_sauce") > 35 || per("fish_sauce") > 25 || per("oil") > 60 || per("sugar") > (drink ? 40 : 30)) return null;
  // Raw meat or seafood: the method must make sure it's cooked through, so add the safety step if it's missing.
  const RAW = ["chicken", "ground_pork", "pork", "ground_beef", "beef", "fish", "shrimp", "bacon", "longganisa", "tocino"];
  const stepsText = (x.steps || []).join(" ").toLowerCase();
  const rawUsed = ings.filter(i => RAW.includes(i.k));
  if (drink && rawUsed.length) return null;
  if (drink && ings.some(i => i.k === "egg")) return null; // no raw egg in drinks
  if (E.unlistedInSteps(x.steps, ings).length) return null; // steps may only use what's in the ingredient list
  const addSafety = rawUsed.length && !/(74|165|71|160|63|145)\s*°|no (longer )?pink|cooked through|opaque|juices run clear/.test(stepsText);
  let style = ["Classic", "Home-style", "Fusion"].includes(x.style) ? x.style : "Home-style";
  if (style === "Classic" && x.ingredients.some(i => i.replaces)) style = "Home-style";
  const pal = { Filipino: ["#E9D7A8","#A0522D","#5E8C3A","#F2B33D"], Korean: ["#C8341F","#E8A33D","#F7F3EA","#5E8C3A"], Italian: ["#C0392B","#EAD7A6","#5E8C3A","#F7F3EA"] }[x.cuisine] || ["#E9D7A8","#C98B4A","#5E8C3A","#F2C14E"];
  return { id: "ai-" + uid(), ai: true, title: String(x.title).slice(0, 80), cuisine: String(x.cuisine || "Any").slice(0, 30), style, desc: String(x.desc || "").slice(0, 200),
    serves, prep, cook, difficulty: x.difficulty === "Medium" ? "Medium" : "Easy", equip: ["stove"], q: 4,
    kind: drink ? "drink" : "meal",
    plating: drink ? "glass" : /soup|porridge|bowl|curry|rice/i.test(x.title) ? "bowl" : "plate", palette: pal, ingredients: ings,
    steps: x.steps.map(s => String(s).slice(0, 400)).slice(0, 10).concat(addSafety ? ["Before serving, check that all meat or seafood is cooked through: chicken 74°C (165°F), ground meat 71°C (160°F), fish and whole cuts 63°C (145°F)."] : []),
    season: String(x.season || "").slice(0, 300), store: String(x.store || "").slice(0, 300) };
}

/* =====================================================================
   SAVED
   ===================================================================== */
const isSaved = r => r && S.saved.find(z => (z.rid && z.rid === r.id) || (z.recipe && (z.recipe.id === r.id || z.recipe.title === r.title)));
const savedRecipe = z => z.rid ? LIB.find(r => r.id === z.rid) : z.recipe;
/* keep the cookbook menu on screen: open it leftwards when there's no room on the right */
function fitPop(p) { if (!p || p.hidden) return; p.style.left = ""; p.style.right = ""; if (getComputedStyle(p).position === "fixed") return;
  const r = p.getBoundingClientRect(); if (r.right > innerWidth - 8) { p.style.left = "auto"; p.style.right = "0"; } }
function saveCurrent(col) {
  const r = getRecipe(S.ui.currentId); if (!r) return;
  const ex = isSaved(r);
  if (ex) ex.col = col || "";
  else S.saved.push(r.ai ? { id: uid(), recipe: r, col: col || "", at: Date.now() } : { id: uid(), rid: r.id, col: col || "", at: Date.now() });
  persist(); renderDetail(); renderNavCounts();
  document.querySelectorAll(".pick[data-act=pick]").forEach(b => { if (b.dataset.id === r.id && !b.querySelector(".savedmark")) { const at = b.querySelector(".meta") || b.querySelector("strong"); if (at) at.insertAdjacentHTML("beforeend", ' · <span class="savedmark">Saved</span>'); } });
  toast(col ? `Saved to ${col}.` : "Saved. Find it in Cookbooks.");
  requestAnimationFrame(() => { sparkle("#detail .btn.saved, #detail .save-wrap", 5); sparkle("#navSaved", 3); });
}
/* ---------- Cookbooks: folders for your recipes, shown as a shelf of books; tap one to open it ---------- */
// warm, well-loved cloth colours (sage, brick, mustard, denim, plum, rust, teal, olive) and a ribbon to go with each
const CLOTH = [["#6A8A5A", "#C8553D"], ["#9E4A3C", "#E2B04A"], ["#B48A3A", "#7A3B2E"], ["#4A6A84", "#D9A441"], ["#7B5470", "#E9C46A"], ["#A0603A", "#4F7A5A"], ["#4E7570", "#D96C4F"], ["#77803F", "#B5473A"]];
function clothPair(name) { if (name === "all") return ["#456E4E", "#D9A441"]; if (name === "") return ["#7A6E5C", "#B5473A"]; let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0; return CLOTH[h % CLOTH.length]; }
function clothFor(name) { return clothPair(name)[0]; }
function bookName(c) { return c === "all" ? "All saved recipes" : c === "" ? "Unsorted" : c; }
function inBook(c) { return S.saved.filter(z => (c === "all" ? true : c === "" ? !z.col : z.col === c) && savedRecipe(z)).sort((x, y) => (y.at || 0) - (x.at || 0)); }
function renderShelf() {
  const books = ["all", ...(inBook("").length ? [""] : []), ...S.collections];
  $("#shelf").innerHTML = books.map(c => {
    const list = inBook(c), cover = list[0], n = list.length;
    const [cloth, ribbon] = clothPair(c), tilt = ((n * 7 + c.length * 3) % 5 - 2) * .8; // each photo tucked in at its own slight angle
    return `<div role="listitem"><button class="cookbook" data-act="book-open" data-c="${esc(c)}" style="--cloth:${cloth};--ribbon:${ribbon};--tilt:${tilt}deg" aria-label="Open ${esc(bookName(c))}, ${n} recipe${n === 1 ? "" : "s"}">
      <span class="cb-spine" aria-hidden="true"></span>
      <span class="cb-cover"><span class="cb-pic">${cover ? `<canvas class="cb-img" width="400" height="500" data-cover="${cover.id}" aria-hidden="true"></canvas>` : `<span class="cb-empty">${icon("book")}</span>`}<i class="pc tl"></i><i class="pc tr"></i><i class="pc bl"></i><i class="pc br"></i></span>
      <span class="cb-plate"><span class="cb-title">${esc(bookName(c))}</span><span class="cb-count">${n ? `${n} recipe${n === 1 ? "" : "s"}` : "Empty"}</span></span></span>
      <span class="cb-ribbon" aria-hidden="true"></span></button></div>`;
  }).join("") + `<div role="listitem">${S.ui.addingCol
      ? `<form id="newCol" class="cookbook new-book open"><label for="newColName">Name your new cookbook</label><input type="text" id="newColName" placeholder="e.g. Sunday lunches" maxlength="40" required><span class="nb-btns"><button class="btn small primary" type="submit">Create</button><button class="btn small" type="button" data-act="col-cancel">Cancel</button></span></form>`
      : `<button class="cookbook new-book" data-act="col-new">${icon("plus")}<span>New cookbook</span></button>`}</div>`;
  document.querySelectorAll("canvas[data-cover]").forEach(cv => { const z = S.saved.find(x => x.id === cv.dataset.cover); if (z) paint(cv, savedRecipe(z)); });
  if (S.ui.addingCol) { const f = $("#newColName"); f && f.focus(); }
}
function renderBookHead() {
  const c = S.ui.savedCol, n = inBook(c).length, mine = c !== "all" && c !== "";
  $("#bookHead").style.setProperty("--cloth", clothFor(c));
  $("#bookHead").innerHTML = `<button class="linkbtn book-back" data-act="book-shelf">${icon("left")}All cookbooks</button>
    ${S.ui.renaming ? `<form id="renameBook" class="rename-book"><label class="sr" for="renameName">New name</label><input type="text" id="renameName" value="${esc(c)}" maxlength="40" required><button class="btn small primary" type="submit">Rename</button><button class="btn small" type="button" data-act="book-rename-cancel">Cancel</button></form>`
      : `<div class="bh-title"><span class="bh-swatch" aria-hidden="true"></span><h2>${esc(bookName(c))}</h2><span class="muted">${n} recipe${n === 1 ? "" : "s"}</span></div>`}
    ${mine && !S.ui.renaming ? `<div class="bh-actions"><button class="btn small" data-act="book-rename">Rename</button><button class="btn small danger" data-act="book-delete">${S.ui.confirmDel === c ? "Tap again to delete" : "Delete cookbook"}</button></div>` : ""}`;
  if (S.ui.renaming) { const f = $("#renameName"); f && f.focus(); }
}
function renderSaved() {
  if (S.ui.savedCol !== null && S.ui.savedCol !== undefined && S.ui.savedCol !== "all" && S.ui.savedCol !== "" && !S.collections.includes(S.ui.savedCol)) S.ui.savedCol = null;
  const onShelf = S.ui.savedCol === null || S.ui.savedCol === undefined;
  $("#shelf").hidden = !onShelf; $("#bookHead").hidden = onShelf;
  document.querySelector("#cookSaved .savedbar").hidden = onShelf; $("#savedGrid").hidden = onShelf;
  if (onShelf) { renderShelf(); renderWeek(); renderNavCounts(); return; }
  renderBookHead();
  S.ui.savedSort = S.ui.savedSort || "new"; S.ui.savedQ = S.ui.savedQ || "";
  const cols = S.collections, count = c => S.saved.filter(z => c === "all" ? true : c === "" ? !z.col : z.col === c).length;
  $("#colFilters").innerHTML = [["all", "All"], ...(count("") ? [["", "Unsorted"]] : []), ...cols.map(c => [c, c])]
    .map(([k, l]) => `<button data-act="col-filter" data-c="${esc(k)}" aria-pressed="${S.ui.savedCol === k}">${esc(l)} <span class="mono muted">${count(k)}</span></button>`).join("")
    + (S.ui.addingCol ? `<form id="newCol"><input type="text" id="newColName" placeholder="Collection name" aria-label="New collection name" required><button class="btn small" type="submit">Create</button></form>` : `<button data-act="col-new">+ New collection</button>`);
  if (S.ui.addingCol) { const f = $("#newColName"); f && f.focus(); }
  $("#savedSort").value = S.ui.savedSort; if ($("#savedSearch").value !== S.ui.savedQ) $("#savedSearch").value = S.ui.savedQ;
  const q = S.ui.savedQ.toLowerCase();
  let list = S.saved.map(z => ({ z, r: savedRecipe(z) })).filter(x => x.r)
    .filter(x => S.ui.savedCol === "all" || (S.ui.savedCol === "" ? !x.z.col : x.z.col === S.ui.savedCol))
    .filter(x => !q || [x.r.title, x.r.cuisine, x.r.desc, ...x.r.ingredients.map(i => E.ingName(i.k) || i.n || "")].join(" ").toLowerCase().includes(q))
    .map(x => ({ ...x, m: match(x.r) }));
  // The rule: only recipes made from what's in the kitchen. Saved ones that need other food wait quietly until you have it.
  const waiting = list.filter(x => !x.m.ok).length;
  list = list.filter(x => x.m.ok);
  const mins = x => x.r.prep + x.r.cook;
  list.sort({ new: (a, b) => (b.z.at || 0) - (a.z.at || 0), ready: (a, b) => (a.m.ok ? 0 : 1) - (b.m.ok ? 0 : 1) || mins(a) - mins(b), quick: (a, b) => mins(a) - mins(b), az: (a, b) => a.r.title.localeCompare(b.r.title) }[S.ui.savedSort]);
  $("#savedGrid").innerHTML = list.length ? list.map(({ z, r, m }) => `<div class="rcard"><canvas width="400" height="500" data-thumb="${z.id}" aria-hidden="true"></canvas>
      <div class="body"><strong>${esc(r.title)}</strong>
      <span class="meta">${icon("clock")}${r.prep + r.cook} min</span>
      <select data-move="${z.id}" aria-label="Cookbook for ${esc(r.title)}"><option value="">Unsorted</option>${cols.map(c => `<option${z.col === c ? " selected" : ""}>${esc(c)}</option>`).join("")}</select>
      <div class="actions">${m.ok ? `<button class="btn small primary" data-act="open-saved" data-id="${z.id}">Cook</button>` : `<button class="btn small" data-act="open-saved" data-id="${z.id}">Open</button>`}<button class="btn small" data-act="plan-saved" data-id="${z.id}">${icon("calendar")}Add to plan</button>
      ${z.col && S.ui.savedCol === z.col ? `<button class="linkbtn" data-act="uncol" data-id="${z.id}">Take out of this cookbook</button>` : `<button class="linkbtn" data-act="unsave" data-id="${z.id}" aria-label="Delete ${esc(r.title)} from your saved recipes">Delete from saved</button>`}</div></div></div>`).join("")
    + (waiting ? `<p class="small muted waiting-note" style="grid-column:1/-1">${waiting} saved recipe${waiting > 1 ? "s need" : " needs"} food you don't have right now. ${waiting > 1 ? "They" : "It"}'ll show here when you do.</p>` : "")
    : waiting ? `<div class="empty" style="grid-column:1/-1">None of your saved recipes can be made with what's in your kitchen right now. ${waiting > 1 ? "They" : "It"}'ll show here when you have the food.</div>`
    : `<div class="empty" style="grid-column:1/-1">${S.ui.savedQ ? "No recipes in this cookbook match your search." : S.saved.length ? (S.ui.savedCol === "all" ? "Nothing saved yet." : "This cookbook is empty. Save a recipe in Cook and choose this cookbook, or move one here from another.") : "Nothing saved yet. Tap “Save recipe” on any dish in Cook."}</div>`;
  document.querySelectorAll("canvas[data-thumb]").forEach(cv => { const z = S.saved.find(x => x.id === cv.dataset.thumb); if (z) paint(cv, savedRecipe(z)); });
  renderWeek(); renderNavCounts();
}
function renderWeek() {
  const picked = S.saved.filter(z => S.week.includes(z.id) && savedRecipe(z)).map(z => ({ z, r: savedRecipe(z), m: match(savedRecipe(z)) })).filter(x => x.m.ok);
  const use = new Map();
  picked.forEach(({ r, m }) => m.lines.forEach(l => (l.items || []).forEach(x => { if (!use.has(x.p.id)) use.set(x.p.id, { p: x.p, by: new Set() }); use.get(x.p.id).by.add(r.title); })));
  const shared = [...use.values()].filter(v => v.by.size > 1);
  const unused = S.pantry.filter(p => { const f = fr(p); return (f.group === "first" || f.group === "soon") && !use.has(p.id); });
  const ready = picked.filter(x => x.m.ok).length;
  $("#weekPanel").hidden = !picked.length; // the old "This week" ticks; planning now happens in the Planner
  $("#weekPanel").innerHTML = `<span class="label">This week · kitchen check</span><h3 style="margin-top:4px">${picked.length} meal${picked.length === 1 ? "" : "s"} planned</h3>
   ${picked.length ? `<ul class="plan">${picked.map(({ r }) => `<li>${esc(r.title)}<span>${r.prep + r.cook} min</span></li>`).join("")}</ul>` : ""}
   ${shared.length ? `<span class="label">Used by more than one meal</span><ul class="plan">${shared.map(v => `<li>${esc(v.p.name)}<span>${v.by.size} meals share ${esc(amountLabel(v.p))}. Check there's enough.</span></li>`).join("")}</ul>` : ""}
   ${unused.length ? `<span class="label">Needs using, not planned yet</span><ul class="plan">${unused.map(p => `<li>${esc(p.name)}<span>${esc(fr(p).note)}</span></li>`).join("")}</ul><button class="btn small" data-act="cook-today">Find recipes for these</button>` : ""}`;
}

/* =====================================================================
   EVENTS
   ===================================================================== */
document.addEventListener("click", () => setTimeout(saveUi), true);
document.addEventListener("change", () => setTimeout(saveUi), true);
document.addEventListener("click", e => {
  const t = e.target.closest("[data-act]");
  const pop = $("#savePop"); if (pop && !pop.hidden && !e.target.closest(".save-wrap")) pop.hidden = true;
  if (e.target.id === "authModal") { closeAuth(); return; }
  if (!t) return;
  const act = t.dataset.act;
  if (act === "tab") { e.preventDefault(); if (t.dataset.tab === "cook") S.ui.detailOpen = false; setTab(t.dataset.tab);
    if (t.dataset.focus === "add" && matchMedia("(pointer: fine)").matches) requestAnimationFrame(() => { const i = $("#qaText"); if (i) i.focus({ preventScroll: true }); });
    return; }
  if (act === "ai-info") { openAiInfo(); return; }
  if (act === "puter-connect") { t.disabled = true; t.textContent = "Waiting for Puter…";
    Cloud.signIn().then(() => { if (!$("#authBox [data-act=merge-yes]")) closeAuth(); celebrate(); toast(Cloud.user ? `Signed in as ${Cloud.user.name}. Your kitchen is saved to your account and the free AI is on.` : "The free AI is on. Saving your kitchen to your account didn't work yet; it stays saved on this device."); renderAiStatus(); const f = S.afterPuter; S.afterPuter = null; if (f) f(); })
      .catch(() => { t.disabled = false; t.textContent = "Sign in with Puter"; toast("Sign-in didn't finish. If nothing opened, allow pop-ups for this site and try again."); });
    return; }
  if (act === "account") { Cloud.user ? openAuth("account") : openAuth("signin"); return; }
  if (act === "auth-mode") { openAuth(t.dataset.m); return; }
  if (act === "auth-close") { closeAuth(); return; }
  if (dailyAct(act, t)) return;
  if (act === "sign-out") { closeAuth(); Cloud.signOut().then(() => toast("Signed out.")); return; }
  switch (act) {
    case "cook-today": S.ui.detailOpen = false; S.ui.mode = "urgent"; S.ui.focus = []; S.ui.currentId = null; S.prefs.kind = "meals"; setTab("cook"); break;
    case "go-check": S.ui.sort = "fresh"; S.ui.loc = "all"; setTab("kitchen"); break;
    case "open-recipe": S.ui.detailOpen = true; S.ui.currentId = t.dataset.id; S.ui.mode = "urgent"; S.ui.focus = []; { const rr = getRecipe(t.dataset.id); if (rr) S.prefs.kind = rr.kind === "drink" ? "drinks" : "meals"; } setTab("cook"); { const f = document.querySelector(`.pick[data-id="${t.dataset.id}"]`); if (f) f.scrollIntoView({ block: "nearest" }); } break;
    case "keep-example": {
      const bk = S.ui.exampleBackup; if (!bk) break;
      const mine = new Set(S.pantry.map(p => p.id));
      S.pantry = bk.pantry.concat(S.pantry.filter(p => mine.has(p.id)));
      if (!S.staples.length) S.staples = bk.staples; S.ui.exampleBackup = null;
      persist(); $("#toast").classList.remove("show");
      if (S.tab === "kitchen") renderKitchen(); else rerender(); renderNavCounts();
      toast("The example food is back, alongside yours."); break;
    }
    case "clear-sample": openModal(`<h2 id="authTitle">Start with an empty kitchen?</h2><p>This removes the sample foods so you can add your own.</p><div class="form-actions"><button class="btn primary" data-act="clear-sample-yes">Yes, empty it</button><button class="linkbtn" data-act="auth-close">Keep the sample</button></div>`); break;
    case "merge-yes": { const L = S.ui.pendingMerge; S.ui.pendingMerge = null; if (L) {
      E.addToPantry(S.pantry, (L.pantry || []).map(p => ({ ...p, id: undefined })));
      for (const z of L.saved || []) { const r = z.rid ? LIB.find(x => x.id === z.rid) : z.recipe; if (r && !isSaved(r)) S.saved.push(z); }
      S.collections = [...new Set([...S.collections, ...(L.collections || [])])];
      S.history = [...S.history, ...(L.history || [])].sort((a, b) => a.at - b.at);
      persist(); rerender(); toast("Added this device's kitchen to your account."); }
      closeAuth(); break; }
    case "merge-no": S.ui.pendingMerge = null; closeAuth(); toast("Kept your account as it is."); break;
    case "clear-sample-yes": S.pantry = []; S.staples = []; S.prefs.staplesChosen = false; S.sample = false; persist(); closeAuth(); renderKitchen(); toast("Your kitchen is empty. Add what you have above."); break;
    case "loc": S.ui.loc = t.dataset.v; renderKitchen(); break;
    case "item-new": openModal(itemForm(null), "#fName"); break;
    case "item-edit": openModal(itemForm(S.pantry.find(p => p.id === t.dataset.id)), "#fName"); break;
    case "item-delete": if (t.dataset.confirm) { const p = S.pantry.find(x => x.id === t.dataset.id); closeAuth(); if (p) takeOut(p, "Threw out " + p.name + "."); rerender(); }
      else { t.dataset.confirm = "1"; t.textContent = "Tap again to throw out"; } break;
    case "item-used": { const p = S.pantry.find(x => x.id === t.dataset.id); closeAuth(); if (p) takeOut(p, "Used up " + p.name + "."); rerender(); break; }
    case "item-toss": if (t.dataset.confirm) { const p = S.pantry.find(x => x.id === t.dataset.id); if (p) takeOut(p, "Threw out " + p.name + ". Good call."); rerender(); }
      else { t.dataset.confirm = "1"; t.textContent = "Tap again to throw out"; } break;
    case "qty-step": { const p = S.pantry.find(x => x.id === t.dataset.id); if (!p || p.qty == null) break;
      const d = +t.dataset.d, q = d > 0 ? Math.floor(p.qty + 1e-9) + 1 : Math.ceil(p.qty - 1e-9) - 1;
      if (q <= 0) { takeOut(p, "Used up " + p.name + "."); rerender(); break; }
      p.qty = q; persist(); renderKitchen();
      requestAnimationFrame(() => { const b = document.querySelector(`[data-act="qty-step"][data-id="${p.id}"][data-d="${d}"]`); if (b) b.focus(); }); break; }
    case "undo": if (undoFn) { const f = undoFn; undoFn = null; f(); persist(); rerender(); renderNavCounts(); $("#toast").classList.remove("show"); toast("Put back."); } break;
    case "pin": { const id = t.dataset.id; if (S.ui.pins.includes(id)) S.ui.pins = S.ui.pins.filter(x => x !== id); else if (S.ui.pins.length >= 3) toast("Pick up to 3 foods to build a meal around."); else S.ui.pins.push(id); renderKitchen(); break; }
    case "pins-clear": S.ui.pins = []; renderKitchen(); break;
    case "thaw": { const it = S.pantry.find(x => x.id === t.dataset.id); if (it) { it.loc = "fridge"; it.thawedOn = E.todayISO(); persist(); renderKitchen(); toast(`${it.name} moved to the fridge to thaw. Thaw in the fridge, never on the counter, and use it soon after.`); } break; }
    case "cook-pins": S.ui.focus = S.ui.pins.slice(); S.ui.pins = []; S.ui.mode = "most"; S.ui.currentId = null; setTab("cook"); break;
    case "focus-clear": S.ui.focus = []; renderCook(); break;
    case "mode": S.ui.mode = t.dataset.mode; S.ui.currentId = null; renderCook(); break;
    case "level": { const p = S.pantry.find(x => x.id === t.dataset.id); if (!p) break; const w = containerWord(p.key), cur = fillLevel(p);
      openModal(`<h2 id="authTitle">How much ${esc(p.name.toLowerCase())} is left?</h2><p class="muted">Tap the closest. No need to weigh it: recipes take off just what they use, and the level goes down by itself.</p>
        <div class="levels">${LEVELS.map(([v, l]) => `<button class="lvl${cur != null && Math.abs(Math.min(cur, 1) - v) < 0.07 ? " on" : ""}" data-act="set-level" data-id="${p.id}" data-v="${v}"><span class="jarvis"><i style="height:${v * 100}%"></i></span><b>${l}</b></button>`).join("")}
        <button class="lvl out" data-act="set-level" data-id="${p.id}" data-v="0"><span class="jarvis jar-empty"></span><b>Used up</b></button></div>
        <p class="small muted">A typical ${w} of ${esc(p.name.toLowerCase())} is about ${E.ING[p.key].pk} g. If you have more than one, set the amount with “Add with details”.</p>
        <div class="form-actions"><button class="linkbtn" data-act="auth-close">Cancel</button></div>`); break; }
    case "set-level": { const p = S.pantry.find(x => x.id === t.dataset.id); if (!p) break; const v = Number(t.dataset.v);
      if (v <= 0) { S.pantry = S.pantry.filter(x => x !== p); toast(`${p.name} marked as used up and removed. Add it again when you buy more.`); }
      else { p.qty = v; p.unit = "pack"; toast(`${p.name}: ${levelWord(v).toLowerCase()} ${containerWord(p.key)} left.`); }
      persist(); closeAuth(); rerender(); renderNavCounts(); break; }
    case "rescue-item": S.ui.rescueId = t.dataset.id; S.ui.rescueOpen = true; if (S.tab === "kitchen") { RENDER.kitchen(); requestAnimationFrame(() => $("#rescueWrap").scrollIntoView({ block: "start", behavior: "smooth" })); } else setTab("rescue"); break;
    case "cook-view": S.ui.cookView = t.dataset.v === "saved" ? "saved" : "recipes"; history.replaceState(null, "", "#" + (S.ui.cookView === "saved" ? "saved" : "cook")); renderCookView(); break;
    case "focus-add": { const q = $("#qaText"); if (q) { q.focus(); q.scrollIntoView({ behavior: "smooth", block: "center" }); } break; }
    case "basics-done": S.prefs.staplesChosen = true; persist(); rerender(); toast(S.staples.length ? `Got it: ${S.staples.length} basic${S.staples.length > 1 ? "s" : ""} recipes can count on.` : "Got it: recipes will only use the food you've added."); break;
    case "recipe-choices": openRecipeChoices(); break;
    case "basics-open": openBasics(); break;
    case "filters-clear": Object.assign(S.prefs, { kind: "meals", maxTime: 0, cuisine: "any", servings: null }); S.ui.servingsOverride = {}; S.ui.currentId = null; persist(); renderCook(); toast("Recipe choices are back to the usual. Your diet settings are kept."); break;
    case "filters-toggle": S.ui.filtersOpen = !S.ui.filtersOpen; renderCook(); break;
    case "basic-remove": {
      const k = t.dataset.k, name = E.ingName(k);
      S.staples = S.staples.filter(x => x !== k); S.customBasics = (S.customBasics || []).filter(x => x !== k); S.prefs.staplesChosen = true; persist();
      const inPicker = t.closest(".basics"); if (inPicker) $("#basicsAsk").innerHTML = basicsPicker(); else renderKitchen();
      if (S.tab === "cook") renderCook();
      undoable(`Removed ${name} from your basics.`, () => { if (!S.staples.includes(k)) S.staples.push(k); }); break;
    }
    case "photo-remove": S.ui.photoDraft = { remove: true }; refreshPhotoField(); break;
    case "rescue-toggle": S.ui.rescueOpen = !S.ui.rescueOpen; renderRescue(); afterRescuePaint(); if (S.ui.rescueOpen) requestAnimationFrame(() => $("#rescueWrap").scrollIntoView({ block: "start", behavior: "smooth" })); break;
    case "detail-back": S.ui.detailOpen = false; markDetailOpen(); requestAnimationFrame(() => { const f = document.querySelector(`.pick[data-id="${S.ui.currentId}"]`); (f || $("#cookMain")).scrollIntoView({ block: "center" }); }); break;
    case "tour": if (!$("#authModal").hidden) closeAuth(); Tour.open(0); break;
    case "tour-next": Tour.move(1); break;
    case "tour-back": Tour.move(-1); break;
    case "tour-skip": Tour.close(); break;
    case "tick-basics": { const ks = (t.dataset.k || "").split(",").filter(k => E.ING[k]); ks.forEach(k => { if (!S.staples.includes(k)) S.staples.push(k); }); S.prefs.staplesChosen = true; persist(); rerender(); toast(`Added ${ks.map(k => E.ingName(k).toLowerCase()).join(" and ")} to your basics. You can change basics in My kitchen.`); break; }
    case "go-basics": openBasics(); break;
    case "welcome-done": S.ui.welcomeDone = true; renderKitchen(); break;
    case "load-sample": seedKitchen(); persist(); S.ui.welcomeDone = true; rerender(); renderNavCounts(); toast("Example kitchen loaded. Empty it any time to add your own food."); break;
    case "one-mode": S.ui.focus = []; S.ui.currentId = null; setTab("cook"); break;
    case "kind": S.prefs.kind = t.dataset.k; S.ui.currentId = null; persist(); renderCook(); break;
    case "serv": { let n; if (!S.prefs.servings) n = +t.dataset.d > 0 ? 2 : 1; else { n = S.prefs.servings + +t.dataset.d; if (n < 1) n = null; if (n > 12) n = 12; } S.prefs.servings = n; S.ui.servingsOverride = {}; persist(); renderCook(); break; }
    case "set-qty": { const it = S.pantry.find(x => x.id === t.dataset.id); const q = Number($("#sq-" + t.dataset.id).value);
      if (!it || !(q > 0)) { toast("Enter how much you have, as a number."); break; } it.qty = q; it.unit = $("#squ-" + t.dataset.id).value; persist(); renderIdeas(); toast(`Saved: ${it.name}, ${E.fmtAmount(q, it.unit)}.`); break; }
    case "rserv": { const r = getRecipe(S.ui.currentId); const cur = match(r).servings; const n = Math.max(1, Math.min(12, cur + +t.dataset.d)); const test = E.matchRecipe(r, S.pantry, S.staples, opts({ servings: n }));
      if (!test.ok) { toast(`You don't have enough for ${n} servings.`); break; } S.ui.servingsOverride[r.id] = n; renderDetail(); break; }
    case "prefs": openPrefs(); break;
    case "settings": openSettingsPage(); break;
    case "settings-back": closeSettingsPage(); break;
    case "send-feedback": closeAuth();
      if (window.SiteFeedback && typeof SiteFeedback.open === "function") SiteFeedback.open();
      else toast("The feedback form couldn't load. Check your connection and try again."); break;
    case "pick": S.ui.detailOpen = true; S.ui.currentId = t.dataset.id; document.querySelectorAll(".pick[data-act=pick]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.id === S.ui.currentId))); renderDetail();
      if (window.innerWidth < 860) $("#detail").scrollIntoView({ behavior: "smooth", block: "start" }); break;
    case "cooked": openCooked(); break;
    case "feedback": openFeedback(); break;
    case "rv-remove": { const row = document.querySelector(`.rv[data-i="${t.dataset.i}"]`); if (row) row.hidden = true; break; }
    case "ai-more": askAIMore(); break;
    case "rescue": rescue(t.dataset.p); break;
    case "save-quick": saveCurrent(""); requestAnimationFrame(() => { const p = $("#savePop"); if (p && S.collections.length) { p.hidden = false; fitPop(p); const l = p.querySelector(".label"); if (l) l.textContent = "Saved! Put it in a cookbook?"; } }); break;
    case "save-open": { const p = $("#savePop"); p.hidden = !p.hidden; fitPop(p); break; }
    case "save-to": saveCurrent(t.dataset.col); break;
    case "unsave-current": { const ex = isSaved(getRecipe(S.ui.currentId)); if (ex) { S.saved = S.saved.filter(z => z !== ex); S.week = S.week.filter(w => w !== ex.id); persist(); renderDetail(); renderNavCounts(); toast("Removed from saved."); } break; }
    case "col-filter": case "book-open": S.ui.savedCol = t.dataset.c; S.ui.savedQ = ""; S.ui.renaming = false; S.ui.confirmDel = null; renderSaved(); window.scrollTo({ top: 0 }); break;
    case "book-shelf": S.ui.savedCol = null; S.ui.renaming = false; S.ui.confirmDel = null; renderSaved(); break;
    case "col-new": S.ui.addingCol = true; renderSaved(); break;
    case "col-cancel": S.ui.addingCol = false; renderSaved(); break;
    case "book-rename": S.ui.renaming = true; S.ui.confirmDel = null; renderSaved(); break;
    case "book-rename-cancel": S.ui.renaming = false; renderSaved(); break;
    case "book-delete": {
      const c = S.ui.savedCol; if (!S.collections.includes(c)) break;
      if (S.ui.confirmDel !== c) { S.ui.confirmDel = c; renderBookHead(); break; }
      const moved = S.saved.filter(z => z.col === c).length;
      S.saved.forEach(z => { if (z.col === c) z.col = ""; }); S.collections = S.collections.filter(x => x !== c);
      S.ui.confirmDel = null; S.ui.savedCol = null; persist(); renderSaved();
      toast(moved ? `Deleted “${c}”. Its ${moved} recipe${moved === 1 ? " is" : "s are"} still saved, under Unsorted.` : `Deleted “${c}”.`); break;
    }
    case "open-saved": { const z = S.saved.find(x => x.id === t.dataset.id); const r = z && savedRecipe(z); if (r) { if (r.ai && !S.ui.aiRecipes.some(x => x.id === r.id)) S.ui.aiRecipes.push(r); S.ui.currentId = r.id; S.ui.detailOpen = true; S.ui.mode = "most"; S.ui.focus = []; setTab("cook"); } break; }
    case "unsave": if (t.dataset.confirm) { const i = S.saved.findIndex(z => z.id === t.dataset.id); if (i < 0) break; const [z] = S.saved.splice(i, 1), wk = S.week.includes(z.id); S.week = S.week.filter(w => w !== z.id); persist(); renderSaved();
        undoable(`Deleted ${(savedRecipe(z) || {}).title || "the recipe"} from your saved recipes.`, () => { S.saved.splice(Math.min(i, S.saved.length), 0, z); if (wk) S.week.push(z.id); }); }
      else { t.dataset.confirm = "1"; t.textContent = "Tap again to delete"; } break;
    case "uncol": { const z = S.saved.find(x => x.id === t.dataset.id); if (!z) break; const was = z.col; z.col = ""; persist(); renderSaved();
      undoable(`Took ${(savedRecipe(z) || {}).title || "it"} out of ${was}. It's still in your saved recipes, under Unsorted.`, () => { z.col = was; }); break; }
    case "plan-saved": { const z = S.saved.find(x => x.id === t.dataset.id), r = z && savedRecipe(z); if (!r) break;
      chooseSlot(`Plan ${r.title} for…`, null, (d, k) => { planDay(d)[k].push({ id: uid(), rid: r.id, sv: S.prefs.servings || r.serves }); persist();
        toast(`${r.title} planned for ${d === E.todayISO() ? "today" : E.prettyDate(d)}. Missing food goes on the shopping list.`, { act: "tab-plan", label: "See the plan" }); }); break; }
    case "tab-plan": setTab("plan"); break;
    case "copy": navigator.clipboard.writeText(S.ui.listText || "").then(() => toast("Copied."), () => toast("Couldn't copy.")); break;
  }
});
document.addEventListener("submit", e => {
  e.preventDefault();
  const id = e.target.id;
  if (dailySubmit(id)) return;
  if (id === "shopAdd") { const i = $("#shopAddText"); if (i.value.trim()) addShopItem(i.value); return; }
  if (e.target.dataset && e.target.dataset.form === "add-basic") {
    const inp = e.target.querySelector("input"), added = addBasics(inp.value);
    if (!added.length) { toast("Type a food you always keep, like rice wine."); inp.focus(); return; }
    const where = e.target.closest(".basics") ? "basics" : "staples";
    if (where === "basics") { $("#basicsAsk").innerHTML = basicsPicker(); } else renderKitchen();
    if (S.tab === "cook") renderCook();
    toast(`Added ${added.join(", ")} to your basics. Recipes can count on ${added.length > 1 ? "them" : "it"} now.`);
    requestAnimationFrame(() => { const f = document.querySelector(where === "basics" ? "#bsAdd" : "#stAdd"); if (f) f.focus(); });
    return;
  }
  if (id === "authForm") { submitAuth(); return; }
  if (id === "firstAdd") { const t = $("#firstText"); if (t.value.trim()) { const v = t.value; t.value = ""; addFromText(v); } else t.focus(); return; }
  if (id === "quickAdd" || id === "homeAdd") { const inp = id === "quickAdd" ? $("#qaText") : $("#homeAddText"); if (inp.value.trim()) { addFromText(inp.value); inp.value = ""; inp.focus(); } return; }
  if (id === "itemForm") { submitItemForm(e.target); return; }
  if (id === "cookedForm") { submitCooked(); return; }
  if (id === "reviewForm") { submitReview(); return; }
  if (id === "feedbackForm") { submitFeedback(); return; }
  if (id === "prefsForm") { S.prefs.diet = [...document.querySelectorAll('input[name="diet"]:checked')].map(x => x.value); S.prefs.equipment = [...document.querySelectorAll('input[name="equip"]:checked')].map(x => x.value); persist(); closeAuth(); renderCook(); return; }
  if (id === "newCol") { const n = $("#newColName").value.trim().slice(0, 40); if (!n) return; if (!S.collections.includes(n) && n !== "Unsorted") { S.collections.push(n); persist(); toast(`Made a new cookbook: “${n}”.`); } S.ui.addingCol = false; renderSaved(); return; }
  if (id === "renameBook") {
    const old = S.ui.savedCol, n = $("#renameName").value.trim().slice(0, 40);
    if (n && n !== old) { if (S.collections.includes(n)) { toast(`You already have a cookbook called “${n}”.`); return; }
      S.collections = S.collections.map(c => c === old ? n : c); S.saved.forEach(z => { if (z.col === old) z.col = n; }); S.ui.savedCol = n; persist(); toast(`Renamed to “${n}”.`); }
    S.ui.renaming = false; renderSaved(); return; }
  if (id === "popNew") { const n = $("#popNewName").value.trim(); if (n) { if (!S.collections.includes(n)) S.collections.push(n); saveCurrent(n); } return; }
});
document.addEventListener("change", e => {
  const t = e.target;
  if (t.dataset.staple) { const k = t.dataset.staple; S.staples = t.checked ? [...new Set([...S.staples, k])] : S.staples.filter(x => x !== k); if (!t.closest(".basics")) S.prefs.staplesChosen = true; persist(); return; }
  if (t.id === "kitchenSort") { S.ui.sort = t.value; renderKitchen(); return; }
  if (t.id === "oneSel") { S.ui.oneId = t.value; S.ui.currentId = null; renderIdeas(); return; }
  if (t.id === "timeSel") { S.prefs.maxTime = +t.value; persist(); renderCook(); return; }
  if (t.id === "cuisineSel") { S.prefs.cuisine = t.value; persist(); renderCook(); return; }
  if (t.id === "fCooked") { $("#fAddedWrap").hidden = t.checked; $("#fCookedWrap").hidden = !t.checked; return; }
  if (t.dataset.rvcooked !== undefined) { const i = t.dataset.rvcooked; $("#rvDate" + i).hidden = t.value !== "pick"; return; }
  if (t.id === "fOpened") { $("#fOpenedWrap").hidden = !t.checked; return; }
  if (t.dataset.move) { const z = S.saved.find(x => x.id === t.dataset.move); if (z) { z.col = t.value; persist(); renderSaved(); toast(t.value ? `Moved to ${t.value}.` : "Moved to Unsorted."); } return; }
  if (t.id === "fPhoto") { pickPhoto(t.files && t.files[0]); return; }
  if (t.id === "savedSort") { S.ui.savedSort = t.value; renderSaved(); return; }
  if (t.dataset.week) { const id = t.dataset.week; S.week = t.checked ? [...S.week, id] : S.week.filter(w => w !== id); persist(); renderWeek(); return; }
});
document.addEventListener("input", e => { if (e.target.id === "savedSearch") { S.ui.savedQ = e.target.value; const pos = e.target.selectionStart; renderSaved(); const f = $("#savedSearch"); f.focus(); try { f.setSelectionRange(pos, pos); } catch (_) {} } });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("#authModal").hidden) closeAuth(); });
window.addEventListener("hashchange", () => { const h = location.hash.slice(1); if (dailyRoute(h)) return; const t = TAB_ALIAS[h] || h; if (TABS.includes(t) && (t !== S.tab || h === "saved" || h === "rescue" || (h === "cook" && S.ui.cookView === "saved"))) setTab(h); });
window.addEventListener("storage", e => { if (e.key === STORE_KEY) { try { applySnapshot(JSON.parse(e.newValue)); rerender(); } catch (_) {} } });
