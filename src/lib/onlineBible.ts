// Versions read online from YouVersion (bible.com) through the "bibles" server function.
// They are for the reader only: their licences do not cover downloads or the AI sermon builder,
// so they stay out of VERSIONS in bible.ts, which those features use.
import { useEffect, useState } from 'react';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './config';

export type OnlineVersion = { id: number; short: string; name: string; lang: string; language: string };
export type OnlineChapter = { verses: { n: string; t: string }[]; copyright: string; link: string };

const PREFIX = 'yv-';
export const onlineId = (id: number) => PREFIX + id;
export const isOnline = (ver: string) => ver.startsWith(PREFIX);

// API book codes, in the same order as BOOKS.
const CODES = 'GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV'.split(' ');

async function call<T>(query = ''): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/bibles${query}`, { headers: { apikey: SUPABASE_PUBLISHABLE_KEY } });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) throw new Error(body?.message ?? 'This chapter could not load. Check your connection and try again.');
  return body as T;
}

export const getOnlineChapter = (ver: string, b: number, c: number) =>
  call<OnlineChapter>(`?id=${ver.slice(PREFIX.length)}&ref=${CODES[b]}.${c}`);

/** The online versions, or an empty list while loading, offline, or before the key is set up. */
export function useOnlineVersions(): OnlineVersion[] {
  const [list, setList] = useState<OnlineVersion[]>([]);
  useEffect(() => {
    let live = true;
    call<{ versions: OnlineVersion[] }>().then((r) => live && setList(r.versions)).catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return list;
}
