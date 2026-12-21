// Koken reminders: a gentle morning and evening notification, at the times each phone chose.
// Actions (from the Koken page): key, save, update, delete, test.   From the database clock (every 10 min): tick.
// The tables koken_push / koken_private have Row Level Security on and no policies: only this function reads them.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "jsr:@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const SITE = "https://tiffany-is-awesome.github.io/My-Own-Projects/koken/";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });

let K: Record<string, string> | null = null;
async function keys() {
  if (K) return K;
  const read = async () => { const { data, error } = await sb.from("koken_private").select("key,value"); if (error) throw new Error("keys: " + error.message); return Object.fromEntries((data || []).map((r) => [r.key, r.value])) as Record<string, string>; };
  let k = await read();
  if (!k.vapid_public || !k.vapid_private) { // made once, here, so the private key never leaves the server
    const v = webpush.generateVAPIDKeys();
    const { error } = await sb.from("koken_private").upsert([{ key: "vapid_public", value: v.publicKey }, { key: "vapid_private", value: v.privateKey }], { onConflict: "key", ignoreDuplicates: true });
    if (error) throw new Error("keys: " + error.message);
    k = await read();
  }
  webpush.setVapidDetails(SITE, k.vapid_public, k.vapid_private);
  K = k; // remember only once everything is in place
  return K;
}

/* ---------- checking what the page sends ---------- */
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const okTz = (tz: unknown) => { try { if (typeof tz !== "string" || tz.length > 63) return false; new Intl.DateTimeFormat("en", { timeZone: tz }); return true; } catch { return false; } };
const clean = (s: unknown, n = 40) => String(s ?? "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, n);
type Item = { n: string; d: string; c: number; l: number };
function cleanItems(v: unknown): Item[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 40).map((x) => ({ n: clean(x?.n), d: /^\d{4}-\d\d-\d\d$/.test(String(x?.d)) ? String(x.d) : "", c: x?.c ? 1 : 0, l: x?.l ? 1 : 0 }))
    .filter((x) => x.n && x.d);
}
const cleanOut = (v: unknown) => Array.isArray(v) ? v.slice(0, 8).map((x) => clean(x)).filter(Boolean) : [];
function settings(b: Record<string, unknown>) {
  const o: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (okTz(b.tz)) o.tz = b.tz;
  if (typeof b.morning === "string" && HM.test(b.morning)) o.morning = b.morning;
  if (typeof b.evening === "string" && HM.test(b.evening)) o.evening = b.evening;
  if (typeof b.alerts === "boolean") o.alerts = b.alerts;
  if ("items" in b) o.items = cleanItems(b.items);
  if ("out" in b) o.out_of = cleanOut(b.out);
  return o;
}

/* ---------- what the notifications say ---------- */
const localNow = (tz: string) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
};
const days = (from: string, to: string) => Math.round((Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / 864e5);
const mins = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3));
function soonLine(x: Item, today: string) {
  const d = days(today, x.d);
  if (x.c) return `${x.n}: check it before using`;
  if (x.l) return d < 0 ? `${x.n}: past its use-by date, don't eat it` : d === 0 ? `${x.n}: use by today` : d === 1 ? `${x.n}: use by tomorrow` : `${x.n}: use within ${d} days`;
  return d <= 0 ? `${x.n}: best used today` : d === 1 ? `${x.n}: best used by tomorrow` : `${x.n}: best used within ${d} days`;
}
function morningMsg(r: { items: Item[]; out_of: string[]; alerts: boolean }, today: string) {
  const soon = (r.items || []).filter((x) => x.c || days(today, x.d) <= 2).sort((a, b) => (b.c - a.c) || (a.d < b.d ? -1 : 1));
  const out = r.out_of || [];
  const outLine = out.length ? `You ran out of ${out.slice(0, 3).join(", ").toLowerCase()}${out.length > 3 ? " and more" : ""}. Add to the shopping list?` : "";
  if (r.alerts && soon.length) {
    const lines = soon.slice(0, 3).map((x) => soonLine(x, today));
    if (soon.length > 3) lines.push(`…and ${soon.length - 3} more`);
    if (outLine) lines.push(outLine);
    return { title: soon.length === 1 ? "Good morning! 1 food to use first" : "Good morning! Use these first", body: lines.join("\n"), url: "#home", tag: "koken-morning", badge: soon.length };
  }
  return { title: "Good morning from Koken", body: [r.alerts ? "Nothing needs using today." : "Tap to see what to use first today.", outLine].filter(Boolean).join("\n"), url: "#home", tag: "koken-morning", badge: r.alerts ? 0 : undefined };
}
const eveningMsg = () => ({ title: "How did the kitchen do today?", body: "Tap to tell Koken what you used, in one line.", url: "#checkin", tag: "koken-evening" });

async function push(r: { token: string; endpoint: string; p256dh: string; auth: string }, msg: unknown) {
  await keys();
  try {
    await webpush.sendNotification({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }, JSON.stringify(msg), { TTL: 6 * 3600, urgency: "normal" });
    return true;
  } catch (e) {
    const code = (e as { statusCode?: number }).statusCode;
    if (code === 404 || code === 410) await sb.from("koken_push").delete().eq("token", r.token); // that phone turned them off
    console.warn("push failed", code, (e as Error).message);
    return false;
  }
}

/* ---------- every 10 minutes ---------- */
async function tick() {
  const { data } = await sb.from("koken_push").select("*").limit(2000);
  let sent = 0;
  for (const r of data || []) {
    let now; try { now = localNow(r.tz); } catch { continue; }
    const WINDOW = 120; // if a run is missed, still send within two hours, never late at night
    const due = (hm: string, last: string | null) => now.min >= mins(hm) && now.min < mins(hm) + WINDOW && last !== now.date;
    if (due(r.morning, r.last_morning)) {
      await sb.from("koken_push").update({ last_morning: now.date }).eq("token", r.token); // mark first, so two runs never double-send
      if (await push(r, morningMsg(r, now.date))) sent++;
    } else if (due(r.evening, r.last_evening)) {
      await sb.from("koken_push").update({ last_evening: now.date }).eq("token", r.token);
      if (await push(r, eveningMsg())) sent++;
    }
  }
  await sb.from("keepalive").select("*").limit(1); // a little database activity, so the free plan never pauses the project
  return sent;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: "Bad request" }, 400); }
  const action = String(b.action || "");

  if (action === "tick") {
    const k = await keys();
    if (!k.cron_secret || req.headers.get("x-koken-cron") !== k.cron_secret) return json({ error: "Not allowed" }, 403);
    return json({ sent: await tick() });
  }
  if (action === "key") return json({ key: (await keys()).vapid_public });

  const token = String(b.token || "");
  if (token.length < 20 || token.length > 120) return json({ error: "Bad token" }, 400);

  if (action === "save") {
    const s = b.sub as { endpoint?: string; keys?: { p256dh?: string; auth?: string } } | undefined;
    if (!s || typeof s.endpoint !== "string" || !/^https:\/\//.test(s.endpoint) || s.endpoint.length > 999 || !s.keys?.p256dh || !s.keys?.auth) return json({ error: "Bad subscription" }, 400);
    const row = { token, endpoint: s.endpoint, p256dh: String(s.keys.p256dh).slice(0, 199), auth: String(s.keys.auth).slice(0, 99), ...settings(b) };
    const { error } = await sb.from("koken_push").upsert(row, { onConflict: "token" });
    if (error) return json({ error: "Couldn't save" }, 500);
    // if today's reminder time has already passed, don't fire it the moment they switch on
    const { data: r } = await sb.from("koken_push").select("*").eq("token", token).maybeSingle();
    if (r) { const now = localNow(r.tz); const upd: Record<string, string> = {};
      if (now.min >= mins(r.morning)) upd.last_morning = now.date; if (now.min >= mins(r.evening)) upd.last_evening = now.date;
      if (Object.keys(upd).length) await sb.from("koken_push").update(upd).eq("token", token); }
    return json({ ok: true });
  }
  if (action === "update") {
    const { data: r } = await sb.from("koken_push").select("token,morning,evening,tz").eq("token", token).maybeSingle();
    if (!r) return json({ error: "Reminders aren't on for this phone" }, 404);
    const upd = settings(b);
    // moving a time to later today should still remind today; moving it earlier than now waits for tomorrow
    const tz = (upd.tz as string) || r.tz, now = localNow(tz);
    if (upd.morning && upd.morning !== r.morning) (upd as Record<string, unknown>).last_morning = now.min >= mins(upd.morning as string) ? now.date : null;
    if (upd.evening && upd.evening !== r.evening) (upd as Record<string, unknown>).last_evening = now.min >= mins(upd.evening as string) ? now.date : null;
    await sb.from("koken_push").update(upd).eq("token", token);
    return json({ ok: true });
  }
  if (action === "delete") { await sb.from("koken_push").delete().eq("token", token); return json({ ok: true }); }
  if (action === "test") {
    const { data: r } = await sb.from("koken_push").select("*").eq("token", token).maybeSingle();
    if (!r) return json({ error: "Reminders aren't on for this phone" }, 404);
    if (r.last_test && Date.now() - Date.parse(r.last_test) < 20000) return json({ error: "Wait a few seconds" }, 429);
    await sb.from("koken_push").update({ last_test: new Date().toISOString(), ...settings(b) }).eq("token", token);
    const { data: fresh } = await sb.from("koken_push").select("*").eq("token", token).maybeSingle();
    const msg = morningMsg(fresh || r, localNow((fresh || r).tz).date);
    const ok = await push(fresh || r, { ...msg, title: "Test: " + msg.title });
    return ok ? json({ ok: true }) : json({ error: "The phone's notification service didn't accept it" }, 502);
  }
  return json({ error: "Unknown action" }, 400);
});
