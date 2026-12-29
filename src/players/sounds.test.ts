import { expect, test } from 'vitest';
import { clickTimes, noteFrequency } from './sounds';

test('knows the pitch of a string', () => {
  expect(noteFrequency('A4')).toBe(440);
  expect(noteFrequency('Eb2')).toBeCloseTo(77.78, 2);
  expect(noteFrequency('E2')).toBeCloseTo(82.41, 2);
});

test('gives the beats from one moment up to another', () => {
  expect(clickTimes(120, 0, 1600)).toEqual([0, 500, 1000, 1500]);
  expect(clickTimes(120, 500, 1000)).toEqual([500]);
  expect(clickTimes(120, 501, 999)).toEqual([]);
});
