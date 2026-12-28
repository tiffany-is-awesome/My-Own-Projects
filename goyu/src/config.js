// ───────────────────────────────────────────────────────────────────────────
//  GOYU CONFIG
//
//  Accounts & cloud sync: Supabase (the same free project Tiffo uses).
//    One-time setup: run supabase/goyu.sql in the Supabase SQL Editor.
//    The publishable key below is SAFE to be public: Row Level Security keeps
//    every user's closet private.
//
//  AI: Claude (Anthropic), through the Supabase Edge Function "goyu-ai" (supabase/functions/goyu-ai).
//    The key is a server secret (ANTHROPIC_API_KEY), never in this file or the page. The site owner pays per
//    use (Claude Haiku 5.5, the cheapest model), so only signed-in accounts can use it, with a daily limit per
//    person and a daily budget for everyone (see the function's header).
//    Inside the claude.ai preview (which blocks outside scripts), Claude stands in.
//  If the AI isn't available, the built-in rules engine answers instead.
// ───────────────────────────────────────────────────────────────────────────
export const CONFIG = {
  SUPABASE_URL: 'https://hvhbygkgvxdpvwvclyns.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_t8Zf_XjZPrRZB9piISZOhQ_FXdNja7h',
  // Goyu's AI stylist (Claude). Safe to be public: it only works for signed-in accounts, within daily limits.
  // (off: Goyu uses no AI service, so it's free for everyone. See AI_ON in src/ai/claude.js.)
  AI_PROXY_URL: '',

  // 🧋 "Treat the developer" tip jar (same as Tiffo). Hidden until at least one of these is filled in.
  GCASH_QR: '',    // your GCash / QR Ph image: a file next to goyu.html (e.g. 'gcash-qr.png') or an image URL.
                   // In GCash: Profile → QR → "Receive" → save image.
  GCASH_NAME: '',  // optional name shown under the title, e.g. 'J. Dela Cruz'
  TIP_URL: '',     // optional card / PayPal / Ko-fi page, e.g. 'https://ko-fi.com/yourname'
};
