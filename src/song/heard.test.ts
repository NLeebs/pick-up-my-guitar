import { expect, test } from 'vitest';
import { heardRanges } from './heard';

const played = (...bars: number[]) => bars.map((barIndex) => ({ barIndex, barOccurence: 0 }));

test('finds each time a repeated part is heard, in order', () => {
  const verse = { start: 0, end: 1 };
  expect(heardRanges([verse, verse, { start: 2, end: 2 }], played(0, 1, 0, 1, 2))).toEqual([
    { start: 0, end: 1 }, { start: 2, end: 3 }, { start: 4, end: 4 },
  ]);
});

test('follows an alternate ending, and finds parts moved out of order', () => {
  expect(heardRanges([{ start: 0, end: 3 }, { start: 0, end: 2 }], played(0, 1, 2, 0, 1, 3))).toEqual([
    { start: 3, end: 5 }, { start: 0, end: 2 },
  ]);
});

test('bars that are never heard, and parts without bars, are null', () => {
  expect(heardRanges([{ start: 7, end: 8 }, null], played(0, 1))).toEqual([null, null]);
});
