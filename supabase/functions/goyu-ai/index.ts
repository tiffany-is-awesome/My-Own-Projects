// Goyu AI: the stylist brain, using Claude (Anthropic). Deployed as the Supabase Edge Function "goyu-ai".
//
// Visitors never need a key: they sign in to Goyu. The site owner adds ONE secret in Supabase
// (Project → Edge Functions → Secrets):
//   ANTHROPIC_API_KEY   from https://platform.claude.com (paid per use, no free tier; minimum $5 of credits)
// Until it is added, the app says the AI isn't switched on and uses its built-in rules engine.
//
// Cost guard (the owner pays for every request):
//   GOYU_DAILY_LIMIT    AI requests per person per day      (default 30)
//   GOYU_DAILY_BUDGET   AI requests for everyone, per day    (default 300; roughly US$0.30 a day at most on Haiku)
//   GOYU_MODEL          override the model                   (default claude-haiku-5-5, the cheapest)
//   GOYU_ALLOWED_ORIGIN e.g. https://tiffany-is-awesome.github.io
// Counts are kept in the database (goyu_ai_usage), so they hold across restarts.
//
// Privacy: Goyu sends only cut-out clothing photos and outfit details, never the original photo.

import { createClient } from "npm:@supabase/supabase-js@2";

const ORIGIN = Deno.env.get("GOYU_ALLOWED_ORIGIN") ?? "*";
const LIMIT = Number(Deno.env.get("GOYU_DAILY_LIMIT") ?? 30);
const BUDGET = Number(Deno.env.get("GOYU_DAILY_BUDGET") ?? 300);
const MODEL = Deno.env.get("GOYU_MODEL") ?? "claude-haiku-5-5";
const cors = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const SYSTEM = "You are the AI stylist inside Goyu, a personal wardrobe app. Always answer with valid JSON only: no markdown, no code fences, no extra text. Never invent clothing the person does not own; only use the item ids you are given.";

async function askClaude(prompt: string, images: { mime: string; data: string }[], maxTokens: number) {
  const content: unknown[] = images.map((i) => ({ type: "image", source: { type: "base64", media_type: i.mime, data: i.data } }));
  content.push({ type: "text", text: prompt });
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": Deno.env.get("ANTHROPIC_API_KEY")!, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: MODEL, max_tokens: maxTokens, system: SYSTEM, messages: [{ role: "user", content }] }),
  });
  if (!r.ok) {
    const detail = (await r.text()).slice(0, 400);
    console.error(`Claude ${MODEL} → ${r.status}`, detail);
    if (r.status === 401) return { status: 500, error: "The AI key looks wrong. (The site owner needs to check ANTHROPIC_API_KEY.)" };
    if (r.status === 402 || /credit balance/i.test(detail)) return { status: 503, error: "The AI stylist is resting: its credits ran out. The built-in rules engine still works." };
    if (r.status === 429 || r.status === 529) return { status: 429, error: "The AI is busy. Try again in a moment." };
    return { status: 502, error: `AI service unavailable (${r.status})` };
  }
  const out = await r.json();
  const text = (out.content ?? []).filter((b: { type: string }) => b.type === "text").map((b: { text: string }) => b.text).join("");
  return { text, usage: out.usage };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);
  let body: { task?: string; prompt?: string; images?: { media_type: string; data: string }[]; tier?: string };
  try { body = await req.json(); } catch { return json({ error: "Bad request" }, 400); }

  const ready = !!Deno.env.get("ANTHROPIC_API_KEY");
  if (body.task === "status") return json({ ready, provider: "Claude", model: MODEL, dailyLimit: LIMIT });
  if (!ready) return json({ error: "The AI stylist isn't switched on yet." }, 503);

  // Only signed-in people may use AI (the owner pays for each request).
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: { user }, error: authError } = token ? await admin.auth.getUser(token) : { data: { user: null }, error: true };
  if (authError || !user) return json({ error: "Please sign in to use the AI stylist." }, 401);

  const prompt = String(body.prompt ?? "");
  if (!prompt || prompt.length > 60000) return json({ error: "Bad prompt" }, 400);
  const images: { mime: string; data: string }[] = [];
  for (const i of (body.images ?? []).slice(0, 2)) {
    if (!/^image\/(png|jpeg|webp|gif)$/.test(i?.media_type ?? "") || typeof i.data !== "string") return json({ error: "Unsupported image" }, 400);
    if (i.data.length > 5_000_000) return json({ error: "Image too large" }, 413);
    images.push({ mime: i.media_type, data: i.data });
  }

  const { data: verdict, error: countError } = await admin.rpc("goyu_ai_take", { p_user: user.id, p_limit: LIMIT, p_budget: BUDGET });
  if (countError) { console.error("usage count failed", countError.message); return json({ error: "AI is unavailable right now." }, 503); }
  if (verdict === "user_limit") return json({ error: `You've used today's ${LIMIT} AI requests. They refresh tomorrow; the built-in rules engine still works.` }, 429);
  if (verdict === "budget") return json({ error: "The AI stylist has reached today's limit for everyone. It's back tomorrow; the built-in rules engine still works." }, 429);

  const out = await askClaude(prompt, images, body.tier === "quick" ? 1500 : 3000);
  if ("error" in out) return json({ error: out.error }, out.status);
  return json({ text: out.text, provider: "Claude", model: MODEL });
});
