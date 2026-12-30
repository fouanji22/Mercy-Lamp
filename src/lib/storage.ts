// Native (iPhone and Android): Bible books are saved as files in the app's document folder.
import { Directory, File, Paths } from 'expo-file-system';

const parts = (key: string) => key.split('/');

export async function readCached(key: string): Promise<string | null> {
  try {
    const p = parts(key);
    const file = new File(Paths.document, 'bible', ...p.slice(0, -1), `${p[p.length - 1]}.json`);
    if (!file.exists) return null;
    return await file.text();
  } catch {
    return null;
  }
}

export async function writeCached(key: string, value: string): Promise<boolean> {
  try {
    const p = parts(key);
    const dir = new Directory(Paths.document, 'bible', ...p.slice(0, -1));
    dir.create({ intermediates: true, idempotent: true });
    const file = new File(dir, `${p[p.length - 1]}.json`);
    await file.write(value);
    return true;
  } catch {
    return false;
  }
}
