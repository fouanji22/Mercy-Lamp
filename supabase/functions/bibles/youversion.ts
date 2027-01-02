// Talks to the YouVersion Platform API (https://developers.youversion.com), the official source
// for the versions on bible.com. No Deno or npm imports, so `npm run test:bibles` can load it in Node.

export type OnlineVersion = { id: number; short: string; name: string; lang: string; language: string };
export type OnlineVerse = { n: string; t: string };
export type OnlineChapter = { verses: OnlineVerse[]; copyright: string; link: string };
export type Result<T> = { value: T; maxAge: number };

export class YouVersionError extends Error {
  status: number;
  code: string;
  retryAfter?: string;
  constructor(status: number, code: string, message: string, retryAfter?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

type RawBible = {
  id: number; abbreviation?: string; localized_abbreviation?: string; title?: string; localized_title?: string;
  language_tag?: string; copyright?: string | null; promotional_content?: string | null; youversion_deep_link?: string;
};

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, e: string) => {
    if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? whole;
    const code = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
const plain = (html: string) => decode(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

// Printed verse numbers, notes, and headings are not part of a verse's words.
const SKIP = /(^|\s)(yv-vlbl|yv-n|s\d?|ms\d?|mr|r|sr|d|cl|cp|cd)(\s|$)/;
const VOID = /^(br|hr|img|wbr|input|meta|link)$/;
const BLOCK = /^(div|p|br|li|tr|h[1-6])$/;

/** Splits a chapter's HTML at its `<span class="yv-v" v="16">` markers. The words are never changed. */
export function toVerses(html: string): OnlineVerse[] {
  const out: OnlineVerse[] = [];
  let cur: OnlineVerse | null = null;
  let depth = 0;
  let skipFrom = 0; // depth of the element being skipped, or 0
  const newline = () => { if (cur && !skipFrom && !cur.t.endsWith('\n')) cur.t = cur.t.trimEnd() + '\n'; };
  for (const [token] of html.matchAll(/<!--[\s\S]*?-->|<\/?[a-z][^>]*>|[^<]+|</gi)) {
    if (token.startsWith('<!--')) continue;
    const tag = token.match(/^<(\/?)([a-z][a-z0-9]*)/i);
    if (!tag) {
      if (cur && !skipFrom) cur.t += decode(token).replace(/[ \t\r\n\u00a0]+/g, ' ');
      continue;
    }
    const name = tag[2].toLowerCase();
    const open = !tag[1];
    const selfClosed = VOID.test(name) || token.endsWith('/>');
    if (BLOCK.test(name)) newline();
    if (!open) {
      if (skipFrom === depth) skipFrom = 0;
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (!selfClosed) depth++;
    if (skipFrom) continue;
    const cls = token.match(/\sclass\s*=\s*["']([^"']*)["']/i)?.[1] ?? '';
    if (/(^|\s)yv-v(\s|$)/.test(cls)) {
      const n = token.match(/\sv\s*=\s*["']([^"']+)["']/i)?.[1];
      if (n && cur?.n !== n) out.push((cur = { n, t: '' }));
    } else if (!selfClosed && SKIP.test(cls)) {
      skipFrom = depth;
    }
  }
  return out
    .map((v) => ({ n: v.n, t: v.t.replace(/ +/g, ' ').replace(/ ?\n ?/g, '\n').replace(/^\s+/, '').replace(/ +$/, '') }))
    .filter((v) => v.t.trim());
}

/** How long YouVersion allows a response to be reused, in seconds. No header means do not keep it. */
export function maxAge(cacheControl: string | null): number {
  if (!cacheControl || /no-store|no-cache/i.test(cacheControl)) return 0;
  return Number(cacheControl.match(/max-age=(\d+)/i)?.[1] ?? 0);
}

const languageName = (tag: string) => {
  try { return new Intl.DisplayNames(['en'], { type: 'language' }).of(tag) ?? tag; } catch { return tag; }
};

type Config = { key: string; fetchFn?: typeof fetch; now?: () => number; base?: string };

export function createYouVersion({ key, fetchFn = fetch, now = Date.now, base = 'https://api.youversion.com/v1' }: Config) {
  const cache = new Map<string, { until: number; value: unknown }>();

  async function get<T>(path: string): Promise<Result<T>> {
    const hit = cache.get(path);
    if (hit && hit.until > now()) return { value: hit.value as T, maxAge: Math.floor((hit.until - now()) / 1000) };
    let res: Response;
    try {
      res = await fetchFn(base + path, { headers: { 'X-YVP-App-Key': key, Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
    } catch {
      throw new YouVersionError(502, 'unreachable', 'YouVersion could not be reached. Please try again.');
    }
    if (res.status === 204) return { value: { data: [] } as T, maxAge: 0 };
    if (!res.ok) {
      if (res.status === 401 || res.status === 412) throw new YouVersionError(503, 'bad_key', 'The online versions are not set up correctly yet.');
      if (res.status === 403) throw new YouVersionError(403, 'not_licensed', 'This version is not licensed for the app yet.');
      if (res.status === 404) throw new YouVersionError(404, 'not_found', 'This chapter is not in this version.');
      if (res.status === 429) throw new YouVersionError(429, 'busy', 'Online versions are busy right now. Please try again later, or read KJV or WEB.', res.headers.get('retry-after') ?? undefined);
      throw new YouVersionError(502, 'upstream', 'YouVersion had a problem. Please try again.');
    }
    const value = (await res.json()) as T;
    const age = maxAge(res.headers.get('cache-control'));
    if (age > 0) {
      cache.delete(path);
      cache.set(path, { until: now() + age * 1000, value });
      if (cache.size > 500) cache.delete(cache.keys().next().value!);
    }
    return { value, maxAge: age };
  }

  /** Every version this app's key is licensed to show, in all languages, English first. */
  async function versions(): Promise<Result<OnlineVersion[]>> {
    const found: OnlineVersion[] = [];
    let token: string | null = null;
    let age = Infinity;
    for (let page = 0; page < 30; page++) {
      const q = new URLSearchParams({ 'language_ranges[]': '*', page_size: '99' });
      if (token) q.set('page_token', token);
      const r: Result<{ data: RawBible[]; next_page_token?: string | null }> = await get(`/bibles?${q}`);
      age = Math.min(age, r.maxAge);
      for (const b of r.value.data) {
        const lang = b.language_tag ?? '';
        found.push({
          id: b.id,
          short: b.localized_abbreviation || b.abbreviation || String(b.id),
          name: b.localized_title || b.title || '',
          lang,
          language: lang ? languageName(lang) : '',
        });
      }
      token = r.value.next_page_token ?? null;
      if (!token) break;
    }
    const english = (v: OnlineVersion) => (/^en(-|$)/i.test(v.lang) ? 0 : 1);
    found.sort((a, b) => english(a) - english(b) || a.language.localeCompare(b.language) || a.short.localeCompare(b.short));
    return { value: found, maxAge: age };
  }

  /** One chapter, such as chapter(111, 'JHN.3'), with the notice that must be shown beside it. */
  async function chapter(bibleId: number, passage: string): Promise<Result<OnlineChapter>> {
    const q = new URLSearchParams({ format: 'html', include_headings: 'false', include_notes: 'false' });
    const [text, bible] = await Promise.all([
      get<{ content: string }>(`/bibles/${bibleId}/passages/${passage}?${q}`),
      get<RawBible>(`/bibles/${bibleId}`),
    ]);
    const verses = toVerses(text.value.content ?? '');
    if (!verses.length) throw new YouVersionError(502, 'unreadable', 'This chapter could not be shown.');
    const copyright = plain(bible.value.copyright || '') || plain(bible.value.promotional_content || '');
    // YouVersion requires the notice whenever its text is shown, so show nothing without one.
    if (!copyright) throw new YouVersionError(502, 'no_notice', 'This version is missing its copyright notice, so it can’t be shown.');
    return { value: { verses, copyright, link: bible.value.youversion_deep_link ?? '' }, maxAge: Math.min(text.maxAge, bible.maxAge) };
  }

  return { versions, chapter };
}
