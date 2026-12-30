import { expect, test } from 'vitest';
import { matches } from './Library';

test('finds a song by title or artist, without minding capitals or accents', () => {
  const song = { title: 'Café Waltz', artist: 'The Made-Ups' };
  expect(['cafe', 'WALTZ', ' made', ''].map((s) => matches(song, s))).toEqual([true, true, true, true]);
  expect(matches(song, 'blues')).toBe(false);
  expect(matches({ title: 'La', artist: null }, 'null')).toBe(false);
});
