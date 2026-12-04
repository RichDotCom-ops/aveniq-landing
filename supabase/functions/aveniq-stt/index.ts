import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "npm:postgres@3.4.4";

// Speech to text for voice notes and call captions (Groq Whisper).
// Limits: 8 clips a minute per IP, plus a daily cap per person and for everyone, so the key can't be drained.
const ALLOW = [
  "https://richdotcom-ops.github.io",
  "https://marrow.team",
  "https://www.marrow.team",
  "http://localhost:3000",
  "http://localhost:5173",
  "http://127.0.0.1:5500",
];
const MODELS = ["whisper-large-v3-turbo", "whisper-large-v3"];
const LIMIT_USER = 300, LIMIT_GUEST = 60, LIMIT_ALL = 6000;
const hits = new Map<string, number[]>();
let cachedKey = "";
let lastKeyErr = "";

function cors(origin: string) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}
function json(body: unknown, status: number, origin: string) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors(origin), "Content-Type": "application/json" } });
}
const db = () => { const url = Deno.env.get("SUPABASE_DB_URL"); return url ? postgres(url, { max: 1, prepare: false, idle_timeout: 5, connect_timeout: 8 }) : null; };
async function getKey(): Promise<string> {
  const env = Deno.env.get("GROQ_API_KEY");
  if (env) return env;
  if (cachedKey) return cachedKey;
  const sql = db();
  if (!sql) { lastKeyErr = "no db url"; return ""; }
  try {
    const rows = await sql`select value from public.aveniq_cv_secrets where name = 'groq_api_key' limit 1`;
    cachedKey = rows?.[0]?.value ?? "";
    if (!cachedKey) lastKeyErr = "row not found";
  } catch (e) { lastKeyErr = "db: " + String(e).slice(0, 140); }
  finally { try { await sql.end({ timeout: 2 }); } catch (_e) { /* ignore */ } }
  return cachedKey;
}
// The gateway has already checked the token's signature (verify_jwt), so reading the claims is safe here.
function whoIs(req: Request, ip: string): { who: string; limit: number } {
  try {
    const tok = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const claims = JSON.parse(atob((tok.split(".")[1] || "").replace(/-/g, "+").replace(/_/g, "/")));
    if (claims?.role === "authenticated" && typeof claims.sub === "string") return { who: "stt:u:" + claims.sub, limit: LIMIT_USER };
  } catch (_e) { /* guest */ }
  return { who: "stt:ip:" + ip.slice(0, 45), limit: LIMIT_GUEST };
}
async function take(who: string, limit: number): Promise<boolean> {
  const sql = db();
  if (!sql) return true;
  try {
    const mine = await sql`insert into public.morrow_ai_usage (day, who, n) values (current_date, ${who}, 1)
      on conflict (day, who) do update set n = public.morrow_ai_usage.n + 1 returning n`;
    const all = await sql`insert into public.morrow_ai_usage (day, who, n) values (current_date, 'stt:*', 1)
      on conflict (day, who) do update set n = public.morrow_ai_usage.n + 1 returning n`;
    return Number(mine?.[0]?.n ?? 1) <= limit && Number(all?.[0]?.n ?? 1) <= LIMIT_ALL;
  } catch (e) { console.error("usage:", String(e).slice(0, 120)); return true; }
  finally { try { await sql.end({ timeout: 2 }); } catch (_e) { /* ignore */ } }
}
function extFor(mime: string): string {
  const m = mime.toLowerCase();
  if (m.includes("webm")) return "webm";
  if (m.includes("mp4") || m.includes("m4a") || m.includes("aac")) return "mp4";
  if (m.includes("ogg") || m.includes("opus")) return "ogg";
  if (m.includes("wav")) return "wav";
  if (m.includes("mpeg") || m.includes("mp3")) return "mp3";
  return "webm";
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") || "";
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(ALLOW.includes(origin) ? origin : ALLOW[0]) });
  if (!ALLOW.includes(origin)) return json({ ok: false, error: "origin not allowed" }, 403, ALLOW[0]);
  if (req.method !== "POST") return json({ ok: false, error: "POST only" }, 405, origin);

  const ip = (req.headers.get("x-forwarded-for") || "x").split(",")[0].trim();
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60000);
  if (recent.length >= 8) return json({ ok: false, error: "slow down" }, 429, origin);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();

  let body: any;
  try { body = await req.json(); } catch { return json({ ok: false, error: "bad json" }, 400, origin); }
  const b64 = String(body?.audio ?? "");
  const mime = String(body?.mime ?? "audio/webm").slice(0, 60);
  if (!b64 || b64.length > 9_000_000) return json({ ok: false, error: "bad audio size" }, 400, origin);

  let bytes: Uint8Array;
  try { bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); } catch { return json({ ok: false, error: "bad base64" }, 400, origin); }

  const me = whoIs(req, ip);
  if (!(await take(me.who, me.limit))) return json({ ok: false, error: "limit", msg: "Voice-to-text limit reached for today. It resets at midnight UTC." }, 429, origin);

  const key = await getKey();
  if (!key) { console.error("key lookup failed:", lastKeyErr); return json({ ok: false, error: "ai not configured" }, 500, origin); }

  let lastErr = "";
  for (const model of MODELS) {
    const form = new FormData();
    form.append("file", new File([bytes], `audio.${extFor(mime)}`, { type: mime }));
    form.append("model", model);
    form.append("response_format", "json");
    form.append("temperature", "0");
    form.append("prompt", "Meeting notes. Names are written like @sam or @hassen.");
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 30000);
    try {
      const r = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}` },
        body: form,
        signal: ctl.signal,
      });
      clearTimeout(timer);
      if (r.status === 404) { lastErr = `${model}: 404`; continue; }
      if (!r.ok) { const t = (await r.text()).slice(0, 160); console.error("groq stt", r.status, t); return json({ ok: false, error: "stt error " + r.status }, 502, origin); }
      const j = await r.json();
      return json({ ok: true, model, text: String(j?.text ?? "").trim().slice(0, 8000) }, 200, origin);
    } catch (e) {
      clearTimeout(timer);
      lastErr = `${model}: ${String(e).slice(0, 100)}`;
    }
  }
  console.error("stt failed:", lastErr);
  return json({ ok: false, error: "no model available" }, 502, origin);
});
