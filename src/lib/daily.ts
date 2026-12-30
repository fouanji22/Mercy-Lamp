// The daily reading plan: one short passage and meditation for each calendar day (Feb 29 included).
import AsyncStorage from '@react-native-async-storage/async-storage';
import data from '../data/daily.json';

export type Day = { title: string; ref: string; meditation?: string; question?: string; prayer?: string };
const DAYS = data as Record<string, Day>;

export const dayKey = (d: Date) => `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const getDay = (d: Date): Day | undefined => DAYS[dayKey(d)];

const READ_KEY = 'mercylamp.daily.read';

/** Days marked as read, stored on this device as "YYYY-MM-DD" strings. */
export async function readDays(): Promise<Set<string>> {
  try {
    const v = await AsyncStorage.getItem(READ_KEY);
    return new Set(v ? (JSON.parse(v) as string[]) : []);
  } catch {
    return new Set();
  }
}
export async function setRead(date: string, read: boolean): Promise<Set<string>> {
  const s = await readDays();
  if (read) s.add(date);
  else s.delete(date);
  await AsyncStorage.setItem(READ_KEY, JSON.stringify([...s])).catch(() => {});
  return s;
}
export const isoDate = (d: Date) => `${d.getFullYear()}-${dayKey(d)}`;

/** Days in a row, ending today or yesterday, that are marked read. */
export function streak(read: Set<string>, today = new Date()): number {
  const d = new Date(today);
  if (!read.has(isoDate(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (read.has(isoDate(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
