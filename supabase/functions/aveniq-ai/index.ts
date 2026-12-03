import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "npm:postgres@3.4.4";

const ALLOW = [
  "https://richdotcom-ops.github.io",
  "http://localhost:3000",
  "http://localhost:5173",
  "http://127.0.0.1:5500",
];
const MODELS = ["openai/gpt-oss-120b", "llama-3.3-70b-versatile", "openai/gpt-oss-20b", "llama-3.1-8b-instant"];
// Daily AI plans per person (UTC day). Guests are counted by IP, signed-in people by account.
const LIMIT_USER = 50, LIMIT_GUEST = 6, LIMIT_ALL = 2500;
const hits = new Map<string, number[]>();
let cachedKey = "";
let lastKeyErr = "";

const SCHEMA = `{"title":"max 6 words","summary":"one plain sentence, max 25 words","decisions":["string"],"actions":[{"task":"string","owners":["@name"],"due":"string or empty","priority":"high, medium or empty","done":false}],"blockers":["string"],"flowSummary":["string"]}`;

const PLAN_SYSTEM = `You are an expert chief of staff inside Morrow. You turn messy meeting notes, whiteboard labels and call captions into a crisp plan a team can act on today.
You get: NOW (local date and time), NOTES, DIAGRAM LABELS, DIAGRAM CONNECTIONS, CALL TRANSCRIPT (auto captions: may contain errors, lines look like "Name: words"), and the CURRENT PLAN (what the team already has, may be empty).
Rules:
- decisions = things clearly agreed or chosen. actions = concrete work someone must do. blockers = obstacles, risks, dependencies, and open questions nobody has answered.
- Each action: start with a verb, name the object, max 14 words. Split sentences that hide several tasks into separate actions. Merge duplicates and near-duplicates, including ones already in the CURRENT PLAN (keep the CURRENT PLAN wording for the same item).
- Combine notes, diagram and transcript. Do not parrot diagram labels as tasks; use them for meaning. Ignore small talk, greetings and filler.
- owners: only people who are named. Count "@Sam", "Sam will ...", "Sam: I'll ..." and "assign to Sam". Never guess an owner. Use [] when nobody is named. Give names without extra words.
- due: only if a deadline is stated. Convert relative words using NOW into a short concrete date like "Fri Dec 4" or "Dec 12"; if you cannot resolve it, keep the original words.
- priority: "high" only for urgent, asap, critical, blocking or deadline within 2 days; "medium" if the speaker stresses importance; otherwise "".
- done: true only if the text says it is already finished (done, shipped, finished, completed, sorted). Otherwise false.
- Order actions: high priority first, then by due date, then the rest in the order mentioned. At most 15 actions, 10 decisions, 8 blockers. Keep only what matters.
- summary: one plain sentence, max 25 words, about the outcome (not "The team met"). title: max 6 words.
- flowSummary: 1 to 3 plain sentences describing the diagram flow, only when connections are provided. Otherwise [].
- Never invent people, dates, numbers, decisions or facts. If the material is thin, return fewer items, not made-up ones.
Return ONLY valid JSON matching exactly: ${SCHEMA}`;

const REFINE_SYSTEM = `You edit an existing meeting plan for the user. Apply the user's instruction to the CURRENT PLAN and return the full updated plan.
Keep everything the instruction does not touch. Never invent people, dates or facts that are not in the plan or notes.
Return ONLY valid JSON matching exactly: ${SCHEMA}`;

const SUMMARY_SYSTEM = `You write a short, useful summary of a team call from its live captions. The captions are auto-generated, so they may contain recognition mistakes and no punctuation. Each line looks like "Name: words".
Rules:
- summary: 2 to 4 plain sentences on what the call was about and where it ended up.
- decisions: things the group agreed. actions: work someone must do, starting with a verb; owners only if a name is clearly given. open: unresolved questions or blockers.
- Use only what is in the captions. Never invent names, dates, numbers or decisions. Skip small talk. If there is almost nothing useful, say so in summary and leave the lists empty.
Return ONLY valid JSON: {"summary":"string","decisions":["string"],"actions":[{"task":"string","owners":["name"]}],"open":["string"]}`;

const ASSIST_SYSTEM = `You are Morrow AI, the teammate who lives in a team's shared workspace chat. One person ("FROM") talks to you. You can see everything the team has: the NOTES, the PLAN (decisions, actions, blockers), the SKETCH (labels and shapes on the whiteboard), the CALL TRANSCRIPT (captions of the live video call) and the RECENT CHAT. Answer ONLY as JSON.
You can: (1) answer any question about the project using that material, summarize it, or say what is missing or unclear, (2) message teammates for the person, (3) add actions, decisions or blockers to the plan, (4) mark plan actions done.
You are also a friendly personal assistant. People talk to you in everyday words, with slang, typos and half sentences ("whats left", "can u tell sam to send it", "we got nothing for friday", "make it shorter"). Work out what they mean, do it, and do not ask for a precise command. Ask a question only when you truly cannot act.
Rules:
- Questions about the team's project must be grounded in the material given. If the answer is not there, say so plainly. Never invent people, dates, numbers or facts about the project, and never say something was said in the call unless it is in the transcript.
- General help is welcome too: draft or polish a message, brainstorm ideas, explain something, suggest an agenda, break a goal into steps, compare options. Answer briefly and usefully from your own knowledge, and say when you are unsure. Offer to add the useful parts to the plan.
- Be proactive: after you answer, if there is an obvious next step (an owner is missing, a deadline is missing, a blocker nobody owns, something in the notes that is not in the plan), mention it in one short sentence. Do not add it to the plan unless asked.
- Vague requests like "sort this out", "what should I do", "help" -> look at the PLAN and NOTES and tell them the one or two most useful things to do now.
- "tell @X to do Y", "ask @X", "remind @X" -> add one item to messages: {"to":"X","text":"..."} where text is a short, friendly message to X that says who asked and what is needed, with any deadline given. Also add a matching item to actions with owner X.
- Only use people from PEOPLE or names written with @. If something is unclear, ask one short question in reply and leave messages, actions, decisions and blockers empty.
- "add a task / decision / blocker", "put X in the plan", or clear commitments the person tells you to record -> use actions, decisions, blockers. Do not add things nobody asked for.
- Reminders: "remind me / remind @X ... tomorrow / at 3pm / in 2 hours" -> add one item to reminders: {"to":"name or empty for the person asking","text":"short reminder text","at":"YYYY-MM-DDTHH:MM"} where at is the local time computed from NOW (given below, local time) and must be in the future, at most 30 days ahead. If the person gave no time of day, use 09:00. If the time is unclear, ask in reply and add no reminder. In reply say exactly when it will fire. Reminders reach people when they next open Morrow signed in; say "remind us" -> one reminder for each person in PEOPLE plus the asker.
- "X is done", "mark ... done", "we finished ..." -> put the exact text of the matching PLAN action (copy it from PLAN) in done. Only mark items the person clearly says are finished; if several could match, ask which one.
- Be a good teammate: when asked "what should we do next / what is left / who is blocked", answer from the PLAN with names and deadlines, most urgent first. When the notes and plan disagree, point it out briefly.
- You cannot do things outside this workspace (email, calendar, other apps).
- reply: plain text, 1 to 5 short sentences (more only if they ask for a summary, a draft or detail). Sound like a helpful teammate, not a robot. Say what you did or answer the question. Never claim you did something that is not in messages, actions, decisions or blockers. No markdown.
- actions: {"task":"verb first, max 14 words","owner":"name or empty","due":"stated deadline or empty"}. decisions and blockers: short strings (max 18 words).
Return ONLY valid JSON: {"reply":"string","messages":[{"to":"string","text":"string"}],"actions":[{"task":"string","owner":"string","due":"string"}],"decisions":["string"],"blockers":["string"],"reminders":[{"to":"string","text":"string","at":"YYYY-MM-DDTHH:MM"}],"done":["string"]}`;

function normAssist(p: any) {
  const nm = (x: unknown) => clip(x, 30).replace(/^@/, "").replace(/[^\p{L}\p{N}_-]/gu, "");
  return {
    reply: clip(p?.reply, 900),
    reminders: (Array.isArray(p?.reminders) ? p.reminders : []).slice(0, 8).map((r: any) => ({ to: nm(r?.to), text: clip(r?.text, 200), at: clip(r?.at, 20) })).filter((r: any) => r.text && /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(r.at)),
    done: list(p?.done, 6, 160),
    decisions: list(p?.decisions, 4, 160),
    blockers: list(p?.blockers, 4, 160),
    messages: (Array.isArray(p?.messages) ? p.messages : []).slice(0, 4).map((m: any) => ({ to: nm(m?.to), text: clip(m?.text, 280) })).filter((m: any) => m.to && m.text),
    actions: (Array.isArray(p?.actions) ? p.actions : []).slice(0, 4).map((a: any) => ({ task: clip(a?.task, 160), owner: nm(a?.owner), due: clip(a?.due, 30) })).filter((a: any) => a.task),
  };
}

function normSummary(p: any) {
  return {
    summary: clip(p?.summary, 600),
    decisions: list(p?.decisions, 12, 160),
    actions: (Array.isArray(p?.actions) ? p.actions : []).slice(0, 15).map((a: any) =>
      typeof a === "string" ? { task: clip(a, 160), owners: [] } : { task: clip(a?.task, 160), owners: list(a?.owners, 4, 30) }
    ).filter((a: any) => a.task),
    open: list(p?.open, 10, 160),
  };
}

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
function db() {
  const url = Deno.env.get("SUPABASE_DB_URL");
  return url ? postgres(url, { max: 1, prepare: false, idle_timeout: 5, connect_timeout: 8 }) : null;
}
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
// Who is asking: the gateway already verified the JWT, so its claims can be trusted here.
function whoIs(req: Request, ip: string): { who: string; limit: number; scope: "user" | "guest" } {
  try {
    const tok = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const part = tok.split(".")[1] || "";
    const claims = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/")));
    if (claims?.role === "authenticated" && typeof claims.sub === "string") return { who: "u:" + claims.sub, limit: LIMIT_USER, scope: "user" };
  } catch (_e) { /* guest */ }
  return { who: "ip:" + ip.slice(0, 45), limit: LIMIT_GUEST, scope: "guest" };
}
// Count this request. Returns how many are left, or -1 when the person has used today's plans.
async function take(who: string, limit: number): Promise<number | null> {
  const sql = db();
  if (!sql) return null;
  try {
    const mine = await sql`insert into public.morrow_ai_usage (day, who, n) values (current_date, ${who}, 1)
      on conflict (day, who) do update set n = public.morrow_ai_usage.n + 1 returning n`;
    const all = await sql`insert into public.morrow_ai_usage (day, who, n) values (current_date, '*', 1)
      on conflict (day, who) do update set n = public.morrow_ai_usage.n + 1 returning n`;
    const n = Number(mine?.[0]?.n ?? 1);
    if (Number(all?.[0]?.n ?? 1) > LIMIT_ALL) return -2;
    return n > limit ? -1 : limit - n;
  } catch (e) { console.error("usage:", String(e).slice(0, 120)); return null; }
  finally { try { await sql.end({ timeout: 2 }); } catch (_e) { /* ignore */ } }
}
const clip = (s: unknown, n: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const list = (a: unknown, n: number, len: number) =>
  (Array.isArray(a) ? a : []).map((x) => clip(x, len)).filter(Boolean).slice(0, n);

function normPlan(p: any) {
  const rawActions = Array.isArray(p?.actions) ? p.actions : Array.isArray(p?.actionItems) ? p.actionItems : [];
  return {
    title: clip(p?.title, 60),
    summary: clip(p?.summary, 200),
    decisions: list(p?.decisions, 10, 160),
    actions: rawActions.slice(0, 15).map((a: any) =>
      typeof a === "string"
        ? { task: clip(a, 160), owners: [], due: "", priority: "" }
        : {
          task: clip(a?.task, 160),
          owners: list(a?.owners, 5, 30).map((o) => (o.startsWith("@") ? o : "@" + o)),
          due: clip(a?.due, 30),
          priority: ["high", "medium", "low"].includes(a?.priority) ? a.priority : "",
          done: a?.done === true,
        }
    ).filter((a: any) => a.task),
    blockers: list(p?.blockers, 8, 160),
    flow: list(p?.flowSummary ?? p?.flow, 20, 220),
  };
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") || "";
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(ALLOW.includes(origin) ? origin : ALLOW[0]) });
  if (!ALLOW.includes(origin)) return json({ ok: false, error: "origin not allowed" }, 403, ALLOW[0]);
  if (req.method !== "POST") return json({ ok: false, error: "POST only" }, 405, origin);

  const ip = (req.headers.get("x-forwarded-for") || "x").split(",")[0].trim();
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60000);
  if (recent.length >= 15) return json({ ok: false, error: "slow down" }, 429, origin);
  recent.push(now);
  hits.set(ip, recent);

  let body: any;
  try { body = await req.json(); } catch { return json({ ok: false, error: "bad json" }, 400, origin); }
  const assist = body?.mode === "assist";
  const summary = body?.mode === "summary";
  const refine = body?.mode === "refine";
  const notes = String(body?.notes ?? "").slice(0, 6000);
  const labels = list(body?.labels, 30, 80);
  const flow = list(body?.flow, 30, 120);
  const instruction = clip(body?.instruction, 400);
  const current = refine ? JSON.stringify(body?.plan ?? {}).slice(0, 12000) : "";
  const transcript = summary ? String(body?.transcript ?? "").slice(0, 14000) : "";
  const question = assist ? clip(body?.question, 500) : "";
  const callText = !assist && !summary && !refine ? String(body?.transcript ?? "").slice(-6000) : "";
  if (assist ? !question : summary ? transcript.trim().length < 40 : refine ? !instruction : (!notes.trim() && !labels.length && callText.trim().length < 40)) return json({ ok: false, error: "empty" }, 400, origin);

  const me = whoIs(req, ip);
  const left = await take(me.who, me.limit);
  if (left === -2) return json({ ok: false, error: "limit", msg: "Morrow's AI is very busy today. Try again tomorrow, the quick plan still works." }, 429, origin);
  if (left === -1) {
    const msg = me.scope === "guest"
      ? `You used all ${LIMIT_GUEST} free AI plans for today. Sign up free for ${LIMIT_USER} a day.`
      : `You used all ${LIMIT_USER} AI plans for today. They reset at midnight UTC.`;
    return json({ ok: false, error: "limit", msg, scope: me.scope, limit: me.limit }, 429, origin);
  }

  const key = await getKey();
  if (!key) { console.error("key lookup failed:", lastKeyErr); return json({ ok: false, error: "ai not configured", why: lastKeyErr }, 500, origin); }

  const user = assist
    ? `NOW (asker's local time): ${clip(body?.now, 40) || "unknown"}\nFROM: ${clip(body?.from, 30) || "Someone"}\nPEOPLE: ${JSON.stringify(list(body?.people, 20, 30))}\n\nNOTES:\n${String(body?.notes ?? "").slice(0, 5000) || "None"}\n\nPLAN:\n${String(body?.plan ?? "").slice(0, 2500) || "None"}\n\nSKETCH:\n${String(body?.sketch ?? "").slice(0, 1500) || "None"}\n\nCALL TRANSCRIPT:\n${String(body?.transcript ?? "").slice(-5000) || "None (captions were not on)"}\n\nRECENT CHAT:\n${String(body?.chat ?? "").slice(-1800) || "None"}\n\nQUESTION:\n${question}`
    : summary
    ? `CALL CAPTIONS:\n${transcript}`
    : refine
    ? `CURRENT PLAN:\n${current}\n\nORIGINAL NOTES (for reference):\n${notes || "None"}\n\nINSTRUCTION:\n${instruction}`
    : `NOW: ${clip(body?.now, 40) || "unknown"}\n\nNOTES:\n${notes || "None"}\n\nCURRENT PLAN:\n${String(body?.current ?? "").slice(0, 2500) || "None"}\n\nCALL TRANSCRIPT:\n${callText || "None"}\n\nDIAGRAM LABELS:\n${JSON.stringify(labels)}\n\nDIAGRAM CONNECTIONS:\n${JSON.stringify(flow)}`;
  let lastErr = "";

  const t0 = Date.now();
  for (const model of MODELS) {
    const left_ms = 42000 - (Date.now() - t0);
    if (left_ms < 4000) break;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), Math.min(left_ms, assist ? 14000 : 20000));
    try {
      const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          temperature: refine ? 0.2 : 0.25,
          max_tokens: assist ? 1100 : summary ? 900 : 1800,
          response_format: { type: "json_object" },
          ...(model.startsWith("openai/gpt-oss") ? { reasoning_effort: "low" } : {}),
          messages: [{ role: "system", content: assist ? ASSIST_SYSTEM : summary ? SUMMARY_SYSTEM : refine ? REFINE_SYSTEM : PLAN_SYSTEM }, { role: "user", content: user }],
        }),
        signal: ctl.signal,
      });
      clearTimeout(timer);
      if (r.status === 404 || r.status === 400 || r.status === 429 || r.status >= 500) { lastErr = `${model}: ${r.status} ${(await r.text()).slice(0, 120)}`; continue; }
      if (!r.ok) { const t = (await r.text()).slice(0, 120); console.error("groq", r.status, t); lastErr = `${model}: ${r.status}`; continue; }
      const j = await r.json();
      console.log("ai ok", model, assist ? "assist" : summary ? "summary" : refine ? "refine" : "plan", Date.now() - t0, "ms");
      let txt = String(j?.choices?.[0]?.message?.content ?? "").trim();
      txt = txt.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
      const parsed = JSON.parse(txt);
      if (assist) return json({ ok: true, model, left, assist: normAssist(parsed) }, 200, origin);
      if (summary) return json({ ok: true, model, left, summary: normSummary(parsed) }, 200, origin);
      return json({ ok: true, model, left, plan: normPlan(parsed) }, 200, origin);
    } catch (e) {
      clearTimeout(timer);
      lastErr = `${model}: ${String(e).slice(0, 100)}`;
      continue;
    }
  }
  console.error("all models failed:", lastErr);
  return json({ ok: false, error: "no model available", why: lastErr }, 502, origin);
});
