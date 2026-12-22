import test from 'node:test';
import assert from 'node:assert/strict';
import { extractText, validateReport } from '../src/report.js';

test('keeps article paragraphs and drops scripts', () => {
  const html = '<nav><p>Menu</p></nav><article><p>Real <b>news</b>.</p><script>bad()</script></article>';
  assert.equal(extractText(html), 'Real news.');
});

test('rejects a bad report and strips model links', () => {
  assert.throws(() => validateReport({ key_points: [], importance: 'High' }));
  const r = validateReport({ key_points: ['See https://x.com'], importance: 'Low', sectors: ['AI', 'Cars'], impact: '' });
  assert.deepEqual([r.points[0], r.sectors], ['See', ['AI']]);
});
