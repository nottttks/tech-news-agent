import test from 'node:test';
import assert from 'node:assert/strict';
import { addSeen, filterNew } from '../src/state.js';

const story = (url, title) => ({ url, title });

test('skips a seen URL or a seen title', () => {
  const seen = addSeen([], [story('https://a.com/1', 'Big News!')]);
  const result = filterNew([
    story('https://a.com/1', 'Other'),
    story('https://b.com/2', 'big news'),
    story('https://c.com/3', 'Fresh'),
  ], seen);
  assert.deepEqual(result.map((s) => s.url), ['https://c.com/3']);
});

test('skips repeats within one batch', () => {
  const result = filterNew([story('https://a.com/1', 'Same'), story('https://b.com/2', 'SAME')], []);
  assert.equal(result.length, 1);
});

test('drops old entries and keeps at most 200', () => {
  const now = Date.now();
  const old = [{ url: 'x', title: 'x', seenAt: new Date(now - 15 * 86_400_000).toISOString() }];
  assert.equal(addSeen(old, [], now).length, 0);
  const many = Array.from({ length: 250 }, (_, i) => story(`https://a.com/${i}`, `T${i}`));
  assert.equal(addSeen([], many, now).length, 200);
});
