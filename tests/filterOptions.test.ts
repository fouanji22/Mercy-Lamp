import assert from 'node:assert/strict';
import test from 'node:test';
import { filterOptions } from '../src/lib/filterOptions.ts';

const list = [
  { label: 'NKJV · New King James Version', detail: 'English · Online' },
  { label: 'KJVCPB · Cambridge Paragraph Bible of the KJV', detail: 'English · Online' },
  { label: 'KJV · King James Version' },
  { label: 'RVR · Versión Reina Valera', detail: 'Spanish · Online' },
];
const shorts = (q: string) => filterOptions(list, q).map((o) => o.label.split(' · ')[0]);

test('puts the exact abbreviation first', () => assert.deepEqual(shorts('kjv'), ['KJV', 'KJVCPB', 'NKJV']));
test('matches names, in any word order', () => assert.deepEqual(shorts(' James  king '), ['NKJV', 'KJV']));
test('ignores accents and matches languages', () => {
  assert.deepEqual(shorts('version reina'), ['RVR']);
  assert.deepEqual(shorts('spanish'), ['RVR']);
});
test('shows everything when empty and nothing when unmatched', () => {
  assert.equal(shorts('  ').length, 4);
  assert.deepEqual(shorts('zzz'), []);
});
