/* ---------- Your own photo of a food (from the Edit dialog) ----------
   Shrunk to a 480px square JPEG and kept on this device (IndexedDB), keyed by the food's id.
   Shown on that food's card instead of the drawn icon. Photos of foods you remove are cleaned up. */
const FoodPhoto = (() => {
  const DB = "koken-foodphotos", STORE = "photos", SIZE = 480, mem = new Map();
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise(res => { try { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch (e) { res(null); } });
    return dbp;
  }
  async function tx(mode, fn) { const d = await db(); if (!d) return null; return new Promise(res => { try { const t = d.transaction(STORE, mode), q = fn(t.objectStore(STORE)); q.onsuccess = () => res(q.result ?? null); q.onerror = () => res(null); } catch (e) { res(null); } }); }
  function url(id) { return mem.get(id) || null; }
  async function shrink(file) {
    let src;
    try { src = await createImageBitmap(file); }
    catch (e) { src = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("unreadable")); i.src = URL.createObjectURL(file); }); }
    const w = src.width || src.naturalWidth, h = src.height || src.naturalHeight; if (!w || !h) throw new Error("unreadable");
    const s = Math.min(w, h), cv = document.createElement("canvas"); cv.width = cv.height = SIZE;
    cv.getContext("2d").drawImage(src, (w - s) / 2, (h - s) / 2, s, s, 0, 0, SIZE, SIZE);
    const blob = await new Promise(res => cv.toBlob(res, "image/jpeg", .82)); if (!blob) throw new Error("unreadable");
    return blob;
  }
  async function set(id, blob) {
    await tx("readwrite", s => s.put(blob, id));
    if (mem.has(id)) URL.revokeObjectURL(mem.get(id));
    mem.set(id, URL.createObjectURL(blob));
  }
  async function remove(id) { await tx("readwrite", s => s.delete(id)); if (mem.has(id)) { URL.revokeObjectURL(mem.get(id)); mem.delete(id); } }
  /* load the photos for the foods you have; forget photos of foods that are gone */
  async function init() {
    const keys = (await tx("readonly", s => s.getAllKeys())) || []; if (!keys.length) return;
    const ids = new Set(S.pantry.map(p => p.id));
    for (const k of keys) {
      if (!ids.has(k)) { await tx("readwrite", s => s.delete(k)); continue; }
      const b = await tx("readonly", s => s.get(k)); if (b) mem.set(k, URL.createObjectURL(b));
    }
    if (mem.size && typeof rerender === "function") rerender();
  }
  return { url, shrink, set, remove, init };
})();
