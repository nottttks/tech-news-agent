import test from 'node:test';
import assert from 'node:assert/strict';
import { validate } from '../src/summarizer.js';

const candidates = [{ id: 'a', title: 'Real', url: 'https://a.com' }];
const good = { id: 'a', summary: 'One. Two.', category: 'AI', why_it_matters: 'Because.' };

test('rejects unknown ids and repeats, keeps our title and URL', () => {
  const result = validate({ stories: [{ ...good, id: 'zz' }, { ...good, title: 'Fake' }, good] }, candidates);
  assert.equal(result.length, 1);
  assert.equal(result[0].title, 'Real');
});

test('throws when nothing in the reply is usable', () => {
  assert.throws(() => validate({ stories: [{ ...good, id: 'zz' }] }, candidates));
  assert.throws(() => validate({}, candidates));
});
