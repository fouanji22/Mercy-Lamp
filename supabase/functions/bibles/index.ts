// Mercy Lamp online Bible versions: Supabase Edge Function "bibles".
//   GET /bibles                    the versions this app is licensed to show
//   GET /bibles?id=111&ref=JHN.3   one chapter, with its copyright notice
//
// Secret (Supabase dashboard > Edge Functions > Secrets): YVP_APP_KEY, from platform.youversion.com.
// Turn "Verify JWT" off for this function: people can read without an account.
// This text is for reading only. Never pass it to the sermon builder.
import { createYouVersion, YouVersionError } from "./youversion.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "apikey, authorization, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};
const reply = (status: number, body: unknown, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store", ...extra } });

const key = Deno.env.get("YVP_APP_KEY");
const youversion = key ? createYouVersion({ key }) : null;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "GET") return reply(405, { error: "method" });
  if (!youversion) return reply(503, { error: "not_configured", message: "Online versions are not set up yet." });

  const q = new URL(req.url).searchParams;
  const id = q.get("id");
  const ref = q.get("ref");
  try {
    if (id === null && ref === null) {
      const r = await youversion.versions();
      return reply(200, { versions: r.value }, r.maxAge ? { "Cache-Control": `private, max-age=${r.maxAge}` } : {});
    }
    if (!/^[1-9]\d{0,6}$/.test(id ?? "") || !/^[1-3A-Z][A-Z]{2}\.[1-9]\d{0,2}$/.test(ref ?? "")) return reply(400, { error: "bad_request" });
    const r = await youversion.chapter(Number(id), ref!);
    return reply(200, r.value, r.maxAge ? { "Cache-Control": `private, max-age=${r.maxAge}` } : {});
  } catch (e) {
    if (e instanceof YouVersionError) {
      if (e.status >= 500) console.error("youversion", e.code);
      return reply(e.status, { error: e.code, message: e.message }, e.retryAfter ? { "Retry-After": e.retryAfter } : {});
    }
    console.error("bibles", e);
    return reply(500, { error: "server", message: "Something went wrong. Please try again." });
  }
});
