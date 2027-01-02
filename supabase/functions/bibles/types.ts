// What both Bible services return to the app.
// A version's id says which service it is from: "yv-111" (YouVersion) or "ab-<id>" (API.Bible).
export type OnlineVersion = { id: string; short: string; name: string; lang: string; language: string };
export type OnlineVerse = { n: string; t: string };
export type OnlineChapter = { verses: OnlineVerse[]; copyright: string; fumsToken?: string };
/** maxAge: how many seconds the app may reuse this. */
export type Result<T> = { value: T; maxAge: number };

export class BibleError extends Error {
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

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, e: string) => {
    if (e[0] !== '#') return NAMED[e.toLowerCase()] ?? whole;
    const code = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
export const plain = (html: string) => decode(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

/** Tidies spaces but keeps line breaks, and drops empty verses. */
export const tidy = (verses: OnlineVerse[]) =>
  verses
    .map((v) => ({ n: v.n, t: v.t.replace(/ +/g, ' ').replace(/ ?\n ?/g, '\n').replace(/^\s+/, '').replace(/ +$/, '') }))
    .filter((v) => v.t.trim());

export const languageName = (tag: string) => {
  try { return new Intl.DisplayNames(['en'], { type: 'language' }).of(tag) ?? tag; } catch { return tag; }
};

/** Joins the services' lists: English first, and one row where both offer the same version. */
export function mergeVersions(lists: OnlineVersion[][]): OnlineVersion[] {
  const seen = new Set(['KJV|English', 'WEB|English']); // built into the app
  const out: OnlineVersion[] = [];
  for (const v of lists.flat()) {
    const k = `${v.short.toUpperCase()}|${v.language}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(v);
  }
  const english = (v: OnlineVersion) => (v.language === 'English' ? 0 : 1);
  return out.sort((a, b) => english(a) - english(b) || a.language.localeCompare(b.language) || a.short.localeCompare(b.short));
}
