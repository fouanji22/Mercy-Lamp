import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { readCached, writeCached } from './storage';

export const BOOKS = ["Genesis","Exodus","Leviticus","Numbers","Deuteronomy","Joshua","Judges","Ruth","1 Samuel","2 Samuel","1 Kings","2 Kings","1 Chronicles","2 Chronicles","Ezra","Nehemiah","Esther","Job","Psalms","Proverbs","Ecclesiastes","Song of Solomon","Isaiah","Jeremiah","Lamentations","Ezekiel","Daniel","Hosea","Joel","Amos","Obadiah","Jonah","Micah","Nahum","Habakkuk","Zephaniah","Haggai","Zechariah","Malachi","Matthew","Mark","Luke","John","Acts","Romans","1 Corinthians","2 Corinthians","Galatians","Ephesians","Philippians","Colossians","1 Thessalonians","2 Thessalonians","1 Timothy","2 Timothy","Titus","Philemon","Hebrews","James","1 Peter","2 Peter","1 John","2 John","3 John","Jude","Revelation"];
export const CHAPTERS = [50,40,27,36,34,24,21,4,31,24,22,25,29,36,10,13,10,42,150,31,12,8,66,52,5,48,12,14,3,9,1,4,7,3,3,3,2,14,4,28,16,24,21,28,16,16,13,6,6,4,4,5,3,6,4,3,1,13,5,5,3,5,1,1,1,22];

export type Version = { id: string; short: string; name: string; available: boolean; note?: string };

// Public-domain versions ship with the app. Copyrighted ones need a licence first
// (see the licensing report) and are never sent to the AI sermon builder.
export const VERSIONS: Version[] = [
  { id: 'kjv', short: 'KJV', name: 'King James Version', available: true },
  { id: 'web', short: 'WEB', name: 'World English Bible', available: true },
  { id: 'bsb', short: 'BSB', name: 'Berean Standard Bible', available: false, note: 'Coming soon' },
  { id: 'asv', short: 'ASV', name: 'American Standard Version', available: false, note: 'Coming soon' },
  { id: 'nlt', short: 'NLT', name: 'New Living Translation', available: false, note: 'Needs licence' },
  { id: 'nkjv', short: 'NKJV', name: 'New King James Version', available: false, note: 'Needs licence' },
];

/** A book is an array of chapters; a chapter is an array of verse strings. */
export type Book = string[][];

const BASE: string =
  Platform.OS === 'web' ? '' : ((Constants.expoConfig?.extra?.bibleBaseUrl as string) || '');

const memory = new Map<string, Book>();
const key = (ver: string, b: number) => `${ver}/${b}`;

async function fetchBook(ver: string, b: number): Promise<Book> {
  const res = await fetch(`${BASE}/bible/${ver}/${b}.json`);
  if (!res.ok) throw new Error(`Could not load ${BOOKS[b]} (${res.status})`);
  return (await res.json()) as Book;
}

/** Load a book: memory first, then this device's saved copy, then the network. */
export async function getBook(ver: string, b: number): Promise<Book> {
  const k = key(ver, b);
  const inMem = memory.get(k);
  if (inMem) return inMem;
  const saved = await readCached(k);
  const book = saved ? (JSON.parse(saved) as Book) : await fetchBook(ver, b);
  memory.set(k, book);
  return book;
}

/** Save every book of a version on this device so it reads offline. */
export async function downloadVersion(ver: string, onProgress: (done: number) => void): Promise<boolean> {
  let ok = true;
  for (let b = 0; b < BOOKS.length; b++) {
    try {
      const k = key(ver, b);
      const book = memory.get(k) ?? (await fetchBook(ver, b));
      memory.set(k, book);
      if (!(await writeCached(k, JSON.stringify(book)))) ok = false;
    } catch {
      ok = false;
    }
    onProgress(b + 1);
  }
  return ok;
}

export async function isDownloaded(ver: string): Promise<boolean> {
  // The last book is written last, so its presence means the download finished.
  return (await readCached(key(ver, BOOKS.length - 1))) !== null;
}

/* ---------- references like "John 3:16-18" ---------- */
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const ALIAS: Record<string, string> = {
  psalm: 'psalms', ps: 'psalms', psa: 'psalms', songofsongs: 'songofsolomon', song: 'songofsolomon',
  canticles: 'songofsolomon', revelations: 'revelation', rev: 'revelation', jn: 'john',
  phil: 'philippians', phm: 'philemon', judg: 'judges',
};

export function findBook(name: string): number {
  let n = norm(name);
  n = ALIAS[n] ?? n;
  const exact = BOOKS.findIndex((b) => norm(b) === n);
  if (exact >= 0) return exact;
  return BOOKS.findIndex((b) => norm(b).startsWith(n));
}

export type Ref = { b: number; c: number; v: number; c2: number; v2: number };

export function parseRef(text: string): Ref | null {
  const m = String(text || '')
    .trim()
    .replace(/[\u2013\u2014]/g, '-')
    .match(/^((?:[123]\s*)?[A-Za-z][A-Za-z .]*?)\.?\s*(\d+)(?:\s*:\s*(\d+)(?:\s*-\s*(?:(\d+)\s*:\s*)?(\d+))?)?/);
  if (!m) return null;
  const b = findBook(m[1]);
  if (b < 0) return null;
  const c = Number(m[2]);
  if (c < 1 || c > CHAPTERS[b]) return null;
  const v = m[3] ? Number(m[3]) : 0;
  return { b, c, v, c2: m[4] ? Number(m[4]) : c, v2: m[5] ? Number(m[5]) : v };
}

export function refLabel(r: Ref): string {
  let s = `${BOOKS[r.b]} ${r.c}`;
  if (r.v) {
    s += `:${r.v}`;
    if (r.c2 !== r.c) s += `-${r.c2}:${r.v2}`;
    else if (r.v2 && r.v2 !== r.v) s += `-${r.v2}`;
  }
  return s;
}
