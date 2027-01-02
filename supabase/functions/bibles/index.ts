// SermonForge online Bible versions: Supabase Edge Function "bibles".
//   GET /bibles                       the versions this app is licensed to show
//   GET /bibles?id=yv-111&ref=JHN.3   one chapter, with its copyright notice
//
// Secrets (Supabase dashboard > Edge Functions > Secrets). Either one works alone:
//   API_BIBLE_KEY  from api.bible (NKJV, NLT and others)
//   YVP_APP_KEY    from platform.youversion.com (the versions on bible.com)
// Turn "Verify JWT" off for this function: people can read without an account.
// This text is for reading only. Never pass it to the sermon builder.
import { createClient } from "npm:@supabase/supabase-js@2";
import { createApiBible, type Store } from "./apibible.ts";
import { BibleError, mergeVersions } from "./types.ts";
import { createYouVersion } from "./youversion.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "apikey, authorization, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};
const reply = (status: number, body: unknown, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store", ...extra } });
const keep = (seconds: number): Record<string, string> => (seconds > 0 ? { "Cache-Control": `private, max-age=${seconds}` } : {});

// API.Bible chapters are kept in the bible_cache table. Without the table, the function still works but uses more calls.
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const store: Store = {
  async get(key) {
    const { data } = await db.from("bible_cache").select("value, saved_at").eq("key", key).maybeSingle();
    return data ? { at: Date.parse(data.saved_at), value: data.value } : null;
  },
  async set(key, at, value) {
    await db.from("bible_cache").upsert({ key, value, saved_at: new Date(at).toISOString() });
  },
};

const yvKey = Deno.env.get("YVP_APP_KEY");
const abKey = Deno.env.get("API_BIBLE_KEY");
const youversion = yvKey ? createYouVersion({ key: yvKey }) : null;
const apiBible = abKey ? createApiBible({ key: abKey, store }) : null;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "GET") return reply(405, { error: "method" });
  const services = [youversion, apiBible].filter((s) => s !== null);
  if (!services.length) return reply(503, { error: "not_configured", message: "Online versions are not set up yet." });

  const q = new URL(req.url).searchParams;
  const id = q.get("id") ?? "";
  const ref = q.get("ref") ?? "";
  try {
    if (!id && !ref) {
      // One service being down should not hide the other's versions.
      const lists = await Promise.allSettled(services.map((s) => s.versions()));
      const ok = lists.flatMap((l) => (l.status === "fulfilled" ? [l.value] : []));
      for (const l of lists) if (l.status === "rejected") console.error("versions", l.reason?.code ?? l.reason);
      if (!ok.length) throw (lists[0] as PromiseRejectedResult).reason;
      return reply(200, { versions: mergeVersions(ok.map((r) => r.value)) }, ok.length === lists.length ? keep(Math.min(...ok.map((r) => r.maxAge))) : {});
    }
    if (!/^[1-3A-Z][A-Z]{2}\.[1-9]\d{0,2}$/.test(ref)) return reply(400, { error: "bad_request" });
    const yv = id.match(/^yv-([1-9]\d{0,6})$/);
    const ab = id.match(/^ab-([0-9a-f]{16}-\d{2})$/);
    const r = yv && youversion ? await youversion.chapter(Number(yv[1]), ref)
      : ab && apiBible ? await apiBible.chapter(ab[1], ref)
      : null;
    if (!r) return reply(404, { error: "unknown_version", message: "This version is not available. Please choose another." });
    return reply(200, r.value, keep(r.maxAge));
  } catch (e) {
    if (e instanceof BibleError) {
      if (e.status >= 500) console.error("bibles", e.code);
      return reply(e.status, { error: e.code, message: e.message }, e.retryAfter ? { "Retry-After": e.retryAfter } : {});
    }
    console.error("bibles", e);
    return reply(500, { error: "server", message: "Something went wrong. Please try again." });
  }
});
