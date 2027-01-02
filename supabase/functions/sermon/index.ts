// SermonForge sermon builder: Supabase Edge Function "sermon".
// The app sends a topic and options; this function checks the signed-in user, enforces a daily
// limit, asks Claude for an outline, and returns it. Claude returns Bible REFERENCES only;
// the app fills in public-domain verse text itself, so no copyrighted text is ever sent to the AI.
//
// Secrets (Supabase dashboard > Edge Functions > Secrets): ANTHROPIC_API_KEY.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically.
import Anthropic from "npm:@anthropic-ai/sdk@^1.25.0";
import { createClient } from "npm:@supabase/supabase-js@2";

const DAILY_LIMIT = Number(Deno.env.get("SERMONS_PER_DAY") ?? "5");
const MODEL = Deno.env.get("SERMON_MODEL") ?? "claude-sonnet-5-6";

const BOOKS = ["Genesis","Exodus","Leviticus","Numbers","Deuteronomy","Joshua","Judges","Ruth","1 Samuel","2 Samuel","1 Kings","2 Kings","1 Chronicles","2 Chronicles","Ezra","Nehemiah","Esther","Job","Psalms","Proverbs","Ecclesiastes","Song of Solomon","Isaiah","Jeremiah","Lamentations","Ezekiel","Daniel","Hosea","Joel","Amos","Obadiah","Jonah","Micah","Nahum","Habakkuk","Zephaniah","Haggai","Zechariah","Malachi","Matthew","Mark","Luke","John","Acts","Romans","1 Corinthians","2 Corinthians","Galatians","Ephesians","Philippians","Colossians","1 Thessalonians","2 Thessalonians","1 Timothy","2 Timothy","Titus","Philemon","Hebrews","James","1 Peter","2 Peter","1 John","2 John","3 John","Jude","Revelation"];

const AUDIENCES = ["Sunday congregation","Youth group","Small group / Bible study","Men's or women's ministry","Funeral or memorial","Wedding"];
const STYLES = ["Encouraging","Teaching / expository","Evangelistic","Challenging / call to action"];
const LENGTHS = [5, 10, 20, 30, 45];
const VERSION_NAMES: Record<string, string> = { kjv: "King James Version", web: "World English Bible" };

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const str = { type: "string" };
const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title","big_idea","key_passage","introduction","points","supporting_passages","conclusion","call_to_response","closing_prayer","discussion_questions"],
  properties: {
    title: str, big_idea: str, key_passage: str, introduction: str,
    points: { type: "array", items: { type: "object", additionalProperties: false,
      required: ["heading","passage","explanation","illustration","application"],
      properties: { heading: str, passage: str, explanation: str, illustration: str, application: str } } },
    supporting_passages: { type: "array", items: { type: "object", additionalProperties: false,
      required: ["ref","note"], properties: { ref: str, note: str } } },
    conclusion: str, call_to_response: str, closing_prayer: str,
    discussion_questions: { type: "array", items: str },
  },
};

function prompt(topic: string, o: { aud: string; len: number; style: string; role: string; verName: string }) {
  const shape = o.len <= 5
    ? "This is a short devotional-length message: use exactly 1 main point, keep every section brief (introduction one short paragraph, explanation one paragraph, one short illustration), and give 2 discussion questions."
    : o.len <= 10 ? "This is a short message: use exactly 2 main points and keep each section concise."
    : "Use exactly 3 main points.";
  return `Help a ${o.role || "pastor"} prepare a sermon.
Topic: ${topic}
Audience: ${o.aud}. Length: about ${o.len} minutes when preached. Style: ${o.style}.

Write a complete sermon outline. Rules:
- ${shape} Each main point is grounded in one Bible passage.
- Every Bible reference must be a single passage written as "Book Chapter:Verse" or "Book Chapter:Verse-Verse", using these exact book names: ${BOOKS.join(", ")}.
- Do not quote scripture text; give references only. The app inserts the ${o.verName} text.
- Keep passages short: at most 8 verses each.
- Illustrations should be vivid, true-to-life stories or images a listener can picture. Do not invent quotes from real people or claim made-up events happened.
- Application must be concrete things people can do this week.
- Stay within mainstream, historic Christian teaching.
- Separate paragraphs inside a field with a blank line.
- Give 3 to 5 supporting passages and 2 to 4 discussion questions.
- If the topic is not something a sermon could address, still write a respectful sermon on the closest Christian theme.`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return reply(200, { ok: true });
  if (req.method !== "POST") return reply(405, { error: "method" });

  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) return reply(503, { error: "not_configured", message: "The sermon writer is not set up yet." });

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: who } = await admin.auth.getUser(token);
  const user = who?.user;
  if (!user) return reply(401, { error: "signed_out", message: "Please sign in to build a sermon." });

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return reply(400, { error: "bad_request" }); }
  const topic = String(body.topic ?? "").trim().slice(0, 300);
  if (!topic) return reply(400, { error: "no_topic", message: "Type a topic first." });
  const aud = AUDIENCES.includes(String(body.aud)) ? String(body.aud) : AUDIENCES[0];
  const style = STYLES.includes(String(body.style)) ? String(body.style) : STYLES[0];
  const len = LENGTHS.includes(Number(body.len)) ? Number(body.len) : 30;
  const ver = VERSION_NAMES[String(body.ver)] ? String(body.ver) : "kjv";
  const role = String(body.role ?? "pastor").slice(0, 40);

  // Daily limit (UTC day).
  const day = new Date().toISOString().slice(0, 10);
  const { data: usage } = await admin.from("sermon_usage").select("count").eq("user_id", user.id).eq("day", day).maybeSingle();
  const used = usage?.count ?? 0;
  if (used >= DAILY_LIMIT) {
    return reply(429, { error: "limit", message: `You've built ${DAILY_LIMIT} sermons today. You can build more tomorrow.`, used, limit: DAILY_LIMIT });
  }

  const client = new Anthropic({ apiKey });
  let msg;
  try {
    // deno-lint-ignore no-explicit-any
    const params: any = {
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: "You are an experienced, theologically careful Christian preacher who helps church leaders prepare sermons. Reply with the sermon outline in the requested JSON shape.",
      output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
      messages: [{ role: "user", content: prompt(topic, { aud, len, style, role, verName: VERSION_NAMES[ver] }) }],
    };
    msg = await client.beta.messages.create(params);
  } catch (err) {
    console.error("claude error", err);
    const status = err instanceof Anthropic.RateLimitError ? 429 : 502;
    return reply(status, { error: "ai_error", message: "The sermon writer is busy. Please try again in a minute." });
  }

  if (msg.stop_reason !== "end_turn") {
    console.error("stop_reason", msg.stop_reason);
    const message = msg.stop_reason === "refusal"
      ? "The sermon writer couldn't help with that topic. Try wording it another way."
      : "That draft came out incomplete. Please try again.";
    return reply(502, { error: "incomplete", message });
  }
  // deno-lint-ignore no-explicit-any
  const text = (msg.content as any[]).filter((b) => b.type === "text").map((b) => b.text).join("");
  let sermon;
  try { sermon = JSON.parse(text); } catch { return reply(502, { error: "incomplete", message: "That draft came out incomplete. Please try again." }); }

  await admin.from("sermon_usage").upsert({ user_id: user.id, day, count: used + 1 }, { onConflict: "user_id,day" });

  return reply(200, {
    sermon: { ...sermon, topic, aud, len, style, ver },
    used: used + 1,
    limit: DAILY_LIMIT,
  });
});
