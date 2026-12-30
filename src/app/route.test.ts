import { expect, test } from 'vitest';
import { href, readRoute } from './route';

test('reads back the routes it writes, whatever the id holds', () => {
  expect(readRoute(href('song', 'a', 'practice', 'solo / 2 #é'))).toEqual({ page: 'practice', songId: 'a', sectionId: 'solo / 2 #é' });
  expect(readRoute(href('find', 'a', 'b'))).toEqual({ page: 'look-up', songId: 'a', sectionId: 'b' });
  expect(readRoute(href('play', 'a'))).toEqual({ page: 'play', songId: 'a' });
  expect([href('find'), href('play'), href('session'), '', '#', '#/'].map((h) => readRoute(h).page)).toEqual([
    'find-song', 'play-song', 'session', 'today', 'today', 'today',
  ]);
});

test('anything else is missing', () => {
  expect(['#/ipad-tests', '#/song', '#/song/a/b', '#/song/a/practice', '#/%E0%A4%A'].map((h) => readRoute(h).page)).toEqual(
    Array(5).fill('missing'),
  );
});
