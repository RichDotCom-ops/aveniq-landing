import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "npm:postgres@3.4.4";

// Hands the browser short-lived relay (TURN) credentials so calls connect on phone data and strict office networks.
// Uses Metered (metered.ca, free tier). Secrets: env or rows in aveniq_cv_secrets named metered_app (the subdomain) and metered_key.
const ALLOW = ["https://richdotcom-ops.github.io", "http://localhost:3000", "http://localhost:5173", "http://127.0.0.1:5500"];
const cors = (o: string) => ({ "Access-Control-Allow-Origin": o, "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin" });
const json = (b: unknown, s: number, o: string) => new Response(JSON.stringify(b), { status: s, headers: { ...cors(o), "Content-Type": "application/json" } });
let cache: { at: number; servers: unknown[] } | null = null;

async function secret(name: string): Promise<string> {
  const env = Deno.env.get(name.toUpperCase());
  if (env) return env;
  const url = Deno.env.get("SUPABASE_DB_URL");
  if (!url) return "";
  const sql = postgres(url, { max: 1, prepare: false, idle_timeout: 5, connect_timeout: 8 });
  try { const r = await sql`select value from public.aveniq_cv_secrets where name = ${name} limit 1`; return r?.[0]?.value ?? ""; }
  catch (_e) { return ""; }
  finally { try { await sql.end({ timeout: 2 }); } catch (_e) { /* ignore */ } }
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") || "";
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(ALLOW.includes(origin) ? origin : ALLOW[0]) });
  if (!ALLOW.includes(origin)) return json({ ok: false, error: "origin not allowed" }, 403, ALLOW[0]);
  if (cache && Date.now() - cache.at < 20 * 60 * 1000) return json({ ok: true, iceServers: cache.servers }, 200, origin);
  const app = (await secret("metered_app")).trim().replace(/[^a-z0-9-]/gi, "");
  const key = (await secret("metered_key")).trim();
  if (!app || !key) return json({ ok: true, iceServers: [], note: "relay not configured" }, 200, origin);
  try {
    const r = await fetch(`https://${app}.metered.live/api/v1/turn/credentials?apiKey=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) return json({ ok: true, iceServers: [], note: "relay provider " + r.status }, 200, origin);
    const list = await r.json();
    const servers = (Array.isArray(list) ? list : []).slice(0, 8).map((s: any) => ({ urls: s.urls, username: s.username, credential: s.credential }));
    cache = { at: Date.now(), servers };
    return json({ ok: true, iceServers: servers }, 200, origin);
  } catch (_e) { return json({ ok: true, iceServers: [], note: "relay unreachable" }, 200, origin); }
});
