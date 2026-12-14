// Saved-data names used to start with the app's earlier names (wearwise., unique-ava.). The first time Goyu
// opens, each value is moved to its goyu. name, so nobody loses their closet, sign-in or settings.
// The old copy is removed only once the new one is saved.
export function carry(key, ...oldKeys) {
  try {
    if (localStorage.getItem(key) === null) {
      for (const old of oldKeys) {
        const v = localStorage.getItem(old);
        if (v !== null) { localStorage.setItem(key, v); break; }
      }
    }
    if (localStorage.getItem(key) !== null) oldKeys.forEach((old) => localStorage.removeItem(old));
  } catch { /* storage unavailable (some private modes): nothing to move */ }
  return key;
}
