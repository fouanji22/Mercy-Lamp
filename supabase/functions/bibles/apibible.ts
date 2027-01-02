// Talks to API.Bible (https://docs.api.bible), which licenses versions YouVersion does not, such as NKJV and NLT.
// No Deno or npm imports, so `npm run test:bibles` can load it in Node.
import { BibleError, languageName, plain, tidy, type OnlineChapter, type OnlineVerse, type OnlineVersion, type Result } from './types.ts';

type Node = { type?: string; name?: string; text?: string; attrs?: { verseId?: string; style?: string }; items?: Node[] };
type RawBible = { id: string; abbreviation?: string; abbreviationLocal?: string; name?: string; nameLocal?: string; language?: { id?: string; name?: string } };

/** Saved answers. API.Bible allows 30 days at most, and counts every call against a monthly limit. */
export type Store = { get(key: string): Promise<{ at: number; value: unknown } | null>; set(key: string, at: number, value: unknown): Promise<void> };
const KEEP = 14 * 86400; // seconds

/** Each text node names the verse it belongs to. The words are never changed. */
export function toVerses(content: Node[]): OnlineVerse[] {
  const out: OnlineVerse[] = [];
  let id = '';
  const walk = (node: Node) => {
    if (node.type === 'text') {
      const v = node.attrs?.verseId;
      if (!v) return;
      if (v !== id) {
        id = v;
        out.push({ n: v.split('-').map((p) => p.split('.').pop()).join('-'), t: '' }); // "JHN.3.16", or "JHN.3.16-JHN.3.17" when joined
      }
      out[out.length - 1].t += (node.text ?? '').replace(/\s+/g, ' ');
      return;
    }
    if (node.name === 'verse' || node.name === 'note') return; // printed numbers and footnotes
    node.items?.forEach(walk);
  };
  for (const block of content) {
    walk(block);
    const last = out[out.length - 1];
    if (last && !last.t.endsWith('\n')) last.t += '\n';
  }
  return tidy(out);
}

type Config = { key: string; store?: Store; fetchFn?: typeof fetch; now?: () => number; base?: string };

export function createApiBible({ key, store, fetchFn = fetch, now = Date.now, base = 'https://rest.api.bible/v1' }: Config) {
  const memory = new Map<string, { at: number; value: unknown }>();
  const left = (at: number) => KEEP - Math.floor((now() - at) / 1000);

  async function call<T>(path: string): Promise<T> {
    let res: Response;
    try {
      res = await fetchFn(base + path, { headers: { 'api-key': key }, signal: AbortSignal.timeout(15000) });
    } catch {
      throw new BibleError(502, 'unreachable', 'The Bible service could not be reached. Please try again.');
    }
    if (res.ok) return (await res.json()) as T;
    // A missing key gets 401, and a wrong key gets 403 even on the version list.
    if (res.status === 401 || (res.status === 403 && path.startsWith('/bibles?'))) throw new BibleError(503, 'bad_key', 'The online versions are not set up correctly yet.');
    if (res.status === 403) throw new BibleError(403, 'not_licensed', 'This version is not licensed for the app yet.');
    if (res.status === 404) throw new BibleError(404, 'not_found', 'This chapter is not in this version.');
    if (res.status === 429) throw new BibleError(429, 'busy', 'Online versions are busy right now. Please try again later, or read KJV or WEB.');
    throw new BibleError(502, 'upstream', 'The Bible service had a problem. Please try again.');
  }

  async function saved<T>(k: string, load: () => Promise<T>): Promise<Result<T>> {
    const hit = memory.get(k) ?? (await store?.get(k).catch(() => null)) ?? null;
    if (hit && left(hit.at) > 0) {
      memory.set(k, hit);
      return { value: hit.value as T, maxAge: left(hit.at) };
    }
    const value = await load();
    const at = now();
    memory.delete(k);
    memory.set(k, { at, value });
    if (memory.size > 500) memory.delete(memory.keys().next().value!);
    await store?.set(k, at, value).catch(() => {});
    return { value, maxAge: KEEP };
  }

  /** Every version this key can read, in all languages. Kept an hour, so a newly added version shows up soon. */
  let list: { at: number; value: OnlineVersion[] } | null = null;
  async function versions(): Promise<Result<OnlineVersion[]>> {
    if (!list || now() - list.at > 3600000) {
      const { data } = await call<{ data: RawBible[] }>('/bibles?include-full-details=false');
      const value = data.map((b) => {
        const lang = b.language?.id ?? '';
        const short = b.abbreviationLocal || b.abbreviation || '';
        return {
          id: `ab-${b.id}`,
          short: short.replace(/^eng(?=[A-Z])/, '') || 'Bible',
          name: b.nameLocal || b.name || '',
          lang,
          language: lang === 'eng' ? 'English' : b.language?.name || languageName(lang),
        };
      });
      list = { at: now(), value };
    }
    return { value: list.value, maxAge: 3600 };
  }

  async function chapter(bibleId: string, passage: string): Promise<Result<OnlineChapter>> {
    return saved(`${bibleId}/${passage}`, async () => {
      const q = new URLSearchParams({ 'content-type': 'json', 'include-titles': 'false', 'include-notes': 'false' });
      const { data, meta } = await call<{ data: { content: Node[]; copyright?: string }; meta?: { fumsToken?: string } }>(`/bibles/${bibleId}/chapters/${passage}?${q}`);
      const verses = toVerses(Array.isArray(data.content) ? data.content : []);
      if (!verses.length) throw new BibleError(502, 'unreadable', 'This chapter could not be shown.');
      const copyright = plain(data.copyright ?? '');
      if (!copyright) throw new BibleError(502, 'no_notice', 'This version is missing its copyright notice, so it can’t be shown.');
      return { verses, copyright, fumsToken: meta?.fumsToken };
    });
  }

  return { versions, chapter };
}
