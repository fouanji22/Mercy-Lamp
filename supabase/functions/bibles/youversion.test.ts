// Invented text in the HTML shape of YouVersion's open-source SDK. Does not contact YouVersion.
import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeVersions } from './types.ts';
import { createYouVersion, maxAge, toVerses } from './youversion.ts';

const HTML = `<div><div class="s1">A heading</div><div class="p"><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>First &amp; <span class="wj">red words</span><span class="yv-n f"><span class="ft">A note</span></span>.
 <span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>Second line</div><div class="s1">Mid heading</div><div class="q1">continues here</div><div class="q2"><span class="yv-v" v="3-4"></span><span class="yv-vlbl">3-4</span>Joined&#8217;s</div></div>`;

test('splits verses, keeps line breaks, drops numbers, notes and headings', () => {
  assert.deepEqual(toVerses(HTML), [
    { n: '1', t: 'First & red words.' },
    { n: '2', t: 'Second line\ncontinues here\n' },
    { n: '3-4', t: 'Joined’s\n' },
  ]);
});

test('only keeps responses as long as YouVersion allows', () => {
  assert.equal(maxAge('public, max-age=60'), 60);
  assert.equal(maxAge('no-store, max-age=60'), 0);
  assert.equal(maxAge(null), 0);
});

function fake(over: Record<string, unknown> = {}, status = 200) {
  const calls: URL[] = [];
  const fetchFn = (async (u: string, o: RequestInit) => {
    const url = new URL(u);
    calls.push(url);
    assert.equal((o.headers as Record<string, string>)['X-YVP-App-Key'], 'k');
    if (status !== 200) return new Response('Too many', { status, headers: { 'retry-after': '30' } });
    const headers = { 'cache-control': 'max-age=60' };
    if (url.pathname.includes('/passages/')) return Response.json({ id: 'JHN.3', content: HTML, reference: 'John 3' }, { headers });
    if (url.pathname.endsWith('/bibles')) {
      return url.searchParams.get('page_token')
        ? Response.json({ data: [{ id: 2, abbreviation: 'EN2', title: 'English Two', language_tag: 'en' }], next_page_token: null }, { headers })
        : Response.json({ data: [{ id: 1, localized_abbreviation: 'FR1', localized_title: 'Un', language_tag: 'fr' }], next_page_token: 'n' }, { headers });
    }
    return Response.json({ id: 2, copyright: '<p>Sample notice</p>', youversion_deep_link: 'https://www.bible.com/versions/2', ...over }, { headers });
  }) as typeof fetch;
  return { calls, fetchFn };
}

test('lists every page of versions, English first', async () => {
  const r = await createYouVersion({ key: 'k', fetchFn: fake().fetchFn }).versions();
  assert.deepEqual(mergeVersions([r.value]).map((v) => [v.short, v.language]), [['EN2', 'English'], ['FR1', 'French']]);
});

test('returns a chapter with its notice and reuses it until it expires', async () => {
  const f = fake();
  let clock = 0;
  const yv = createYouVersion({ key: 'k', fetchFn: f.fetchFn, now: () => clock });
  const r = await yv.chapter(2, 'JHN.3');
  assert.equal(r.value.copyright, 'Sample notice');
  assert.equal(r.value.verses.length, 3);
  assert.equal(f.calls[0].pathname, '/v1/bibles/2/passages/JHN.3');
  await yv.chapter(2, 'JHN.3');
  assert.equal(f.calls.length, 2);
  clock = 61000;
  await yv.chapter(2, 'JHN.3');
  assert.equal(f.calls.length, 4);
});

test('falls back to the longer notice, and refuses text that has none', async () => {
  const a = await createYouVersion({ key: 'k', fetchFn: fake({ copyright: null, promotional_content: 'Long notice' }).fetchFn }).chapter(2, 'JHN.3');
  assert.equal(a.value.copyright, 'Long notice');
  await assert.rejects(createYouVersion({ key: 'k', fetchFn: fake({ copyright: '' }).fetchFn }).chapter(2, 'JHN.3'), { code: 'no_notice' });
});

test('explains licence and rate limit errors', async () => {
  await assert.rejects(createYouVersion({ key: 'k', fetchFn: fake({}, 403).fetchFn }).versions(), { code: 'not_licensed' });
  await assert.rejects(createYouVersion({ key: 'k', fetchFn: fake({}, 429).fetchFn }).versions(), { code: 'busy', retryAfter: '30' });
});
