// Invented text in API.Bible's documented JSON shape. Does not contact API.Bible.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createApiBible, toVerses } from './apibible.ts';
import { mergeVersions } from './types.ts';

const t = (verseId: string, text: string) => ({ type: 'text', text, attrs: { verseId } });
const mark = (n: string) => ({ type: 'tag', name: 'verse', items: [{ type: 'text', text: n }] });
const content = [
  { type: 'tag', name: 'para', items: [mark('1'), t('JHN.3.1', 'First '), { type: 'tag', name: 'char', items: [t('JHN.3.1', 'verse,')] }] },
  { type: 'tag', name: 'para', items: [t('JHN.3.1', 'second line. '), mark('2'), t('JHN.3.2-JHN.3.3', 'Joined.')] },
];
const ID = '0123456789abcdef-01';

function fake(status = 200) {
  const calls: URL[] = [];
  const fetchFn = (async (u: string, o: RequestInit) => {
    const url = new URL(u);
    calls.push(url);
    assert.equal((o.headers as Record<string, string>)['api-key'], 'k');
    if (status !== 200) return new Response('{}', { status });
    if (url.pathname.endsWith('/bibles')) {
      return Response.json({ data: [
        { id: 'a', abbreviationLocal: 'FR', nameLocal: 'Un', language: { id: 'fra', name: 'French' } },
        { id: 'b', abbreviation: 'engKJV', name: 'King James', language: { id: 'eng', name: 'English' } },
        { id: 'c', abbreviation: 'NKJV', name: 'New King James Version', language: { id: 'eng', name: 'English' } },
      ] });
    }
    return Response.json({ data: { content, copyright: 'Sample  notice' }, meta: { fumsToken: 'tok' } });
  }) as typeof fetch;
  return { calls, fetchFn };
}

test('groups text by verse and keeps line breaks', () => {
  assert.deepEqual(toVerses(content), [{ n: '1', t: 'First verse,\nsecond line.' }, { n: '2-3', t: 'Joined.\n' }]);
});

test('lists versions, without the ones built into the app or offered twice', async () => {
  const r = await createApiBible({ key: 'k', fetchFn: fake().fetchFn }).versions();
  const merged = mergeVersions([[{ id: 'yv-1', short: 'NKJV', name: '', lang: 'en', language: 'English' }], r.value]);
  assert.deepEqual(merged.map((v) => v.id), ['yv-1', 'ab-a']);
});

test('shares saved chapters between servers, and refreshes them within 30 days', async () => {
  const f = fake();
  const rows = new Map<string, { at: number; value: unknown }>();
  const store = { get: async (k: string) => rows.get(k) ?? null, set: async (k: string, at: number, value: unknown) => void rows.set(k, { at, value }) };
  let clock = 0;
  const make = () => createApiBible({ key: 'k', store, fetchFn: f.fetchFn, now: () => clock });
  const r = await make().chapter(ID, 'JHN.3');
  assert.deepEqual([r.value.copyright, r.value.fumsToken, r.value.verses.length], ['Sample notice', 'tok', 2]);
  assert.equal(f.calls[0].pathname, `/v1/bibles/${ID}/chapters/JHN.3`);
  await make().chapter(ID, 'JHN.3');
  assert.equal(f.calls.length, 1);
  clock = 15 * 86400000;
  await make().chapter(ID, 'JHN.3');
  assert.equal(f.calls.length, 2);
});

test('still works when saving fails, and explains key and licence errors', async () => {
  const broken = { get: async () => { throw new Error('no table'); }, set: async () => { throw new Error('no table'); } };
  assert.equal((await createApiBible({ key: 'k', store: broken, fetchFn: fake().fetchFn }).chapter(ID, 'JHN.3')).value.verses.length, 2);
  const bad = createApiBible({ key: 'k', fetchFn: fake(403).fetchFn });
  await assert.rejects(bad.versions(), { code: 'bad_key' });
  await assert.rejects(bad.chapter(ID, 'JHN.3'), { code: 'not_licensed' });
});
