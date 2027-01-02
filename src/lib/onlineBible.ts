// Versions read online from YouVersion (bible.com) and API.Bible through the "bibles" server function.
// They are for the reader only: their licences do not cover downloads or the AI sermon builder,
// so they stay out of VERSIONS in bible.ts, which those features use.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './config';

export type OnlineVersion = { id: string; short: string; name: string; lang: string; language: string };
export type OnlineChapter = { verses: { n: string; t: string }[]; copyright: string; fumsToken?: string };

export const isOnline = (ver: string) => /^(yv|ab)-/.test(ver);

// API book codes, in the same order as BOOKS.
const CODES = 'GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV'.split(' ');

async function call<T>(query = ''): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/bibles${query}`, { headers: { apikey: SUPABASE_PUBLISHABLE_KEY } });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) throw new Error(body?.message ?? 'This chapter could not load. Check your connection and try again.');
  return body as T;
}

export const getOnlineChapter = (ver: string, b: number, c: number) => call<OnlineChapter>(`?id=${ver}&ref=${CODES[b]}.${c}`);

/** API.Bible requires each view of its text to be reported, with random ids that say nothing about the reader. */
const randomId = () => Array.from({ length: 4 }, () => Math.random().toString(36).slice(2, 10)).join('');
const session = randomId();
export async function reportView(token?: string) {
  if (!token) return;
  try {
    let device = await AsyncStorage.getItem('sermonforge.fums');
    if (!device) await AsyncStorage.setItem('sermonforge.fums', (device = randomId()));
    await fetch(`https://fums.api.bible/f3?${new URLSearchParams({ t: token, dId: device, sId: session })}`, { mode: 'no-cors' });
  } catch {
    // Reading never waits on this.
  }
}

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
