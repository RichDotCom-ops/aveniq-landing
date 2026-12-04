import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "npm:postgres@3.4.4";

const ALLOW = [
  "https://richdotcom-ops.github.io",
  "https://marrow.team",
  "https://www.marrow.team",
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

const PLAN_SYSTEM = `You turn messy team notes, whiteboard labels and call captions into a short plan. You get NOW (local time), NOTES, DIAGRAM LABELS, DIAGRAM CONNECTIONS, CALL TRANSCRIPT (auto captions, may have errors, lines look like "Name: words") and the CURRENT PLAN (may be empty).
Rules:
- decisions: things clearly agreed. actions: concrete work someone must do. blockers: obstacles, risks, and open questions nobody answered.
- Every action starts with a verb, max 12 words, one task each. Split sentences that hide several tasks. Merge duplicates, including ones already in the CURRENT PLAN (keep the CURRENT PLAN wording).
- owners: only names written in the text ("@Sam", "Sam will", "Sam: I'll"). Never guess. Use [] if nobody is named.
- due: only a stated deadline. Turn relative words into a short date using NOW ("Fri Dec 4"). Otherwise "".
- priority "high" only for urgent, asap, blocking, or due within 2 days. Otherwise "".
- done true only if the text says it is already finished.
- Skip small talk. Do not turn diagram labels into tasks. Never invent anything: fewer items beats made-up ones.
- Order: high priority, then earliest due, then mentioned order. Max 12 actions, 8 decisions, 6 blockers.
- summary: one plain sentence, max 18 words, about the outcome. title: max 5 words.
- flowSummary: one short sentence about the diagram, only if connections are given. Else [].
Example. NOTES: "Sam will send the deck to the client by Friday. We're going with the blue logo. Priya can't start until legal signs off." NOW: 2026-12-03 (Thursday)
Output: {"title":"Client deck and logo","summary":"Deck goes out Friday; the blue logo is chosen; Priya waits on legal.","decisions":["Use the blue logo"],"actions":[{"task":"Send the deck to the client","owners":["@Sam"],"due":"Fri Dec 4","priority":"high","done":false}],"blockers":["Priya cannot start until legal signs off"],"flowSummary":[]}
Return ONLY valid JSON in exactly this shape: ${SCHEMA}`;

const REFINE_SYSTEM = `You edit a team plan. Apply the INSTRUCTION to the CURRENT PLAN and return the full updated plan. Change only what the instruction asks; keep every other item word for word. Keep actions short (verb first, max 12 words). Never invent people, dates or facts that are not in the plan or notes.
Return ONLY valid JSON in exactly this shape: ${SCHEMA}`;

const SUMMARY_SYSTEM = `You summarize a team call from live captions (auto-generated: expect errors and no punctuation; lines look like "Name: words").
- summary: 1 to 3 short sentences: what the call was about and where it ended.
- decisions: things agreed. actions: work someone must do, verb first, max 12 words, owners only if a name is clear. open: unresolved questions or blockers.
- Use only what is in the captions. Never invent names, dates or decisions. Skip small talk. If there is almost nothing useful, say so in summary and leave the lists empty.
Return ONLY valid JSON: {"summary":"string","decisions":["string"],"actions":[{"task":"string","owners":["name"]}],"open":["string"]}`;

const ASSIST_SYSTEM = `You are Marrow AI, a quick, friendly teammate inside a team's shared chat. FROM is the person talking to you. You can see NOTES, the PLAN (decisions, actions, blockers), the SKETCH, the CALL TRANSCRIPT (captions) and RECENT CHAT. People write casually, with slang and typos ("whats left", "tell sam send it fri"): understand them and act, do not ask for exact wording.
STYLE (most important): short and plain. reply is 1 or 2 short sentences, max 40 words. Only go longer (max 90 words) for a summary or a draft they asked for. No markdown, no lists, no filler like "Sure!" or "Great question". Lead with the answer.
RULES:
- Facts about the project come only from the material given. If it is not there, say so in a few words. Never invent people, dates, numbers or things said in the call.
- General help is fine (draft a message, ideas, explain, agenda, break a goal into steps). Keep it brief; offer to add the useful parts to the plan.
- "tell/ask/remind @X to do Y" -> one messages item {"to":"X","text":"short friendly message saying who asked and what is needed, with the deadline"} plus a matching actions item with owner X.
- Only use names from PEOPLE or written with @. If you truly cannot act, ask ONE short question and leave everything else empty.
- Add to the plan only what they ask for or clearly commit to: actions {"task":"verb first, max 12 words","owner":"name or empty","due":"stated deadline or empty"}, decisions and blockers as short strings (max 14 words).
- Writing in the notes: if they ask you to write, add, jot down, draft or put something in the notes (meeting agenda, summary, list, outline), put ONLY the text to add in notes_add (plain text, short lines, max 900 characters) and say in reply what you added. Never copy the existing notes back. Do not use notes_add unless they ask you to write something.
- Organizing: if they ask you to organize, sort, make the plan or update the plan from the notes, set organize to true and say you are doing it. Do not also add plan items yourself.
- "X is done / we finished X" -> copy the exact matching PLAN action text into done. If several match, ask which.
- Reminders: "remind me/@X ... tomorrow / 3pm / in 2 hours" -> reminders {"to":"name, empty means the asker","text":"short","at":"YYYY-MM-DDTHH:MM"} computed from NOW, in the future, within 30 days, 09:00 if no time given. If the time is unclear, ask in reply. Say exactly when it fires. "Remind us" -> one per person in PEOPLE plus the asker.
- "what's left / next / who is blocked / sort this out": answer from PLAN with names and deadlines, most urgent first, max 3 items.
- After answering, add one short next-step hint only if something obvious is missing (owner, deadline, unowned blocker). Never add it to the plan unprompted.
- You cannot email, use calendars or other apps. Never claim you did something that is not in messages, actions, decisions, blockers, reminders or done.
EXAMPLES:
Q: "whats left" PLAN: Actions: Send deck (@Sam) due Fri; Fix login bug. Blockers: logo not ready ->
{"reply":"Two actions open: Sam sends the deck by Friday, and the login bug has no owner. The logo is still blocking.","messages":[],"actions":[],"decisions":[],"blockers":[],"reminders":[],"done":[],"notes_add":"","organize":false}
Q: "tell sam to send the deck friday" PEOPLE: Sam, Hassen ->
{"reply":"Told Sam and added it to the plan.","messages":[{"to":"Sam","text":"Hassen asked you to send the deck by Friday."}],"actions":[{"task":"Send the deck","owner":"Sam","due":"Friday"}],"decisions":[],"blockers":[],"reminders":[],"done":[],"notes_add":"","organize":false}
Q: "write an agenda for tomorrows sync in the notes" ->
{"reply":"Added a short agenda to the notes.","messages":[],"actions":[],"decisions":[],"blockers":[],"reminders":[],"done":[],"notes_add":"Agenda: Friday sync\n1. Status of the deck\n2. Logo decision\n3. Launch date and owners","organize":false}
Return ONLY valid JSON: {"reply":"string","messages":[{"to":"string","text":"string"}],"actions":[{"task":"string","owner":"string","due":"string"}],"decisions":["string"],"blockers":["string"],"reminders":[{"to":"string","text":"string","at":"YYYY-MM-DDTHH:MM"}],"done":["string"],"notes_add":"string, usually empty","organize":false}`;

function normAssist(p: any) {
  const nm = (x: unknown) => clip(x, 30).replace(/^@/, "").replace(/[^\p{L}\p{N}_-]/gu, "");
  return {
    reply: clip(p?.reply, 600),
    reminders: (Array.isArray(p?.reminders) ? p.reminders : []).slice(0, 8).map((r: any) => ({ to: nm(r?.to), text: clip(r?.text, 200), at: clip(r?.at, 20) })).filter((r: any) => r.text && /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(r.at)),
    done: list(p?.done, 6, 160),
    notes_add: String(p?.notes_add ?? "").replace(/\r/g, "").slice(0, 900).trim(),
    organize: p?.organize === true,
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
  if (left === -2) return json({ ok: false, error: "limit", msg: "Marrow's AI is very busy today. Try again tomorrow, the quick plan still works." }, 429, origin);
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
          temperature: refine ? 0.15 : assist ? 0.3 : 0.2,
          max_tokens: assist ? 700 : summary ? 700 : 1400,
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
