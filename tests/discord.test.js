import test from 'node:test';
import assert from 'node:assert/strict';
import { splitEmbeds, toEmbed } from '../src/discord.js';

const embed = (length) => toEmbed({ title: 't', url: 'https://a.com', source: 's', summary: 'x'.repeat(length) });

test('splits at 10 embeds', () => {
  const messages = splitEmbeds(Array.from({ length: 23 }, () => embed(10)));
  assert.deepEqual(messages.map((m) => m.length), [10, 10, 3]);
});

test('splits at 6000 characters', () => {
  const messages = splitEmbeds([embed(2500), embed(2500), embed(2500)]);
  assert.deepEqual(messages.map((m) => m.length), [2, 1]);
});
