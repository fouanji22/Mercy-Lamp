// Sermon builder data: types, the server call, verse filling, saving, and share text.
// The server (supabase/functions/sermon) returns references only; verse text is filled in
// here from the public-domain Bible files, so the AI never sees or writes scripture text.
import { BOOKS, CHAPTERS, getBook, parseRef, refLabel, VERSIONS } from './bible';
import { supabase } from './supabase';

export type Point = { heading: string; passage: string; explanation: string; illustration: string; application: string };
export type Sermon = {
  title: string;
  big_idea: string;
  key_passage: string;
  introduction: string;
  points: Point[];
  supporting_passages: { ref: string; note: string }[];
  conclusion: string;
  call_to_response: string;
  closing_prayer: string;
  discussion_questions: string[];
  topic: string;
  aud: string;
  len: number;
  style: string;
  ver: string;
};
export type SavedSermon = { id: string; topic: string; title: string; version: string; body: Sermon; created_at: string };
export type Options = { topic: string; aud: string; len: number; style: string; ver: string; role?: string };

export const AUDIENCES = ['Sunday congregation', 'Youth group', 'Small group / Bible study', "Men's or women's ministry", 'Funeral or memorial', 'Wedding'];
export const STYLES = ['Encouraging', 'Teaching / expository', 'Evangelistic', 'Challenging / call to action'];
export const LENGTHS = [5, 10, 20, 30, 45];
export const SERMON_VERSIONS = VERSIONS.filter((v) => v.available); // public domain only
export const IDEAS = ['Hope in hard seasons', 'Forgiving others', 'Faith over fear', 'The prodigal son', 'Prayer that changes us', 'Serving your neighbour'];

export type BuildResult = { sermon?: Sermon; error?: string; used?: number; limit?: number };

export async function buildSermon(o: Options): Promise<BuildResult> {
  const { data, error } = await supabase.functions.invoke('sermon', { body: o });
  if (error) {
    // The function sends a plain-language message in its JSON body; show that when we can.
    let message = 'Something went wrong drafting that sermon. Please try again.';
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx?.status === 404) return { error: 'The sermon writer isn’t switched on yet. It will be ready soon.' };
      const j = ctx ? await ctx.json() : null;
      if (j?.message) message = j.message;
      if (j?.error === 'not_configured') message = 'The sermon writer isn’t switched on yet. It will be ready soon.';
    } catch {
      if (String(error.message).toLowerCase().includes('fetch')) message = 'Can’t reach the server. Check your connection.';
    }
    return { error: message };
  }
  return data as BuildResult;
}

export type Passage = { label: string; verses: { v: number; t: string }[] };

/** Look up a reference in a public-domain version. At most `cap` verses, to keep passages readable. */
export async function passage(ver: string, ref: string, cap = 12): Promise<Passage | null> {
  const r = parseRef(ref);
  if (!r) return null;
  const book = await getBook(ver, r.b);
  const out: { v: number; t: string }[] = [];
  const startV = r.v || 1;
  for (let c = r.c; c <= Math.min(r.c2, CHAPTERS[r.b]); c++) {
    const ch = book[c - 1] ?? [];
    const from = c === r.c ? startV : 1;
    const to = c === r.c2 ? (r.v2 || ch.length) : ch.length;
    for (let v = from; v <= Math.min(to, ch.length); v++) {
      out.push({ v, t: ch[v - 1] });
      if (out.length >= cap) break;
    }
    if (out.length >= cap) break;
  }
  if (!out.length) return null;
  return { label: refLabel(r), verses: out };
}

export async function saveSermon(userId: string, s: Sermon): Promise<SavedSermon | string> {
  const { data, error } = await supabase
    .from('sermons')
    .insert({ user_id: userId, topic: s.topic, title: s.title, version: s.ver, body: s })
    .select()
    .single();
  if (error) return 'Couldn’t save the sermon. Try again.';
  return data as SavedSermon;
}

export async function listSermons(): Promise<SavedSermon[]> {
  const { data } = await supabase.from('sermons').select('*').order('created_at', { ascending: false }).limit(50);
  return (data as SavedSermon[] | null) ?? [];
}

export async function deleteSermon(id: string): Promise<boolean> {
  const { error } = await supabase.from('sermons').delete().eq('id', id);
  return !error;
}

export async function usageToday(): Promise<number> {
  const day = new Date().toISOString().slice(0, 10);
  const { data } = await supabase.from('sermon_usage').select('count').eq('day', day).maybeSingle();
  return (data as { count: number } | null)?.count ?? 0;
}

/** Short summary for WhatsApp and text messages. */
export function summary(s: Sermon): string {
  const L = [`*${s.title}*`, '', s.big_idea, '', 'Key passage: ' + (s.key_passage || '')];
  (s.points || []).forEach((p, i) => L.push(`${i + 1}. ${p.heading} (${p.passage})`));
  if (s.call_to_response) L.push('', s.call_to_response);
  L.push('', 'Prepared with SermonForge');
  return L.join('\n');
}
export const waLink = (s: Sermon) => 'https://wa.me/?text=' + encodeURIComponent(summary(s));
export const smsLink = (s: Sermon) => 'sms:?&body=' + encodeURIComponent(summary(s).replace(/\*/g, ''));

export type Block = [kind: string, text: string];

/** The whole sermon as typed blocks, used for PDF, Word and "copy full sermon". */
export async function sermonBlocks(s: Sermon): Promise<Block[]> {
  const ver = s.ver || 'kjv';
  const vn = VERSIONS.find((x) => x.id === ver) ?? VERSIONS[0];
  const B: Block[] = [];
  const add = (k: string, t?: string) => {
    if (t) String(t).split(/\n\s*\n/).filter(Boolean).forEach((x) => B.push([k, x.trim()]));
  };
  const pass = async (r: string) => {
    const p = await passage(ver, r).catch(() => null);
    if (p) {
      B.push(['ref', `${p.label} (${vn.short})`]);
      B.push(['verse', p.verses.map((x) => `${x.v} ${x.t}`).join(' ')]);
    } else if (r) B.push(['ref', r]);
  };
  B.push(['meta', [s.topic, s.aud, s.len ? `${s.len} min` : '', s.style].filter(Boolean).join(' · ')]);
  B.push(['title', s.title]);
  add('big', s.big_idea);
  B.push(['h', 'Key passage']);
  await pass(s.key_passage);
  B.push(['h', 'Introduction']);
  add('p', s.introduction);
  for (const [i, p] of (s.points || []).entries()) {
    B.push(['h', `${i + 1}. ${p.heading}`]);
    await pass(p.passage);
    add('p', p.explanation);
    B.push(['lbl', 'Illustration']);
    add('p', p.illustration);
    B.push(['lbl', 'Application']);
    add('p', p.application);
  }
  B.push(['h', 'Conclusion']);
  add('p', s.conclusion);
  if (s.call_to_response) { B.push(['lbl', 'Call to response']); add('p', s.call_to_response); }
  if (s.closing_prayer) { B.push(['lbl', 'Closing prayer']); add('prayer', s.closing_prayer); }
  if (s.supporting_passages?.length) {
    B.push(['h', 'More passages to study']);
    s.supporting_passages.forEach((x) => B.push(['li', `${x.ref}: ${x.note}`]));
  }
  if (s.discussion_questions?.length) {
    B.push(['h', 'Small group questions']);
    s.discussion_questions.forEach((q, i) => B.push(['li', `${i + 1}. ${q}`]));
  }
  B.push(['foot', `Scripture from the ${vn.name} (public domain). Outline drafted with AI in SermonForge; review before preaching.`]);
  return B;
}

export async function sermonText(s: Sermon): Promise<string> {
  return (await sermonBlocks(s))
    .map(([k, t]) => (k === 'title' ? t.toUpperCase() : k === 'h' ? '\n' + t.toUpperCase() : k === 'lbl' ? t + ':' : k === 'verse' ? `“${t}”` : t))
    .join('\n\n');
}

export const fileBase = (s: Sermon) => String(s.title || 'Sermon').replace(/[^\w\- ]+/g, '').trim().slice(0, 60) || 'Sermon';
export { BOOKS };
