import { expect, test } from 'vitest';
import { addDays, daysBetween, localDay } from './days';

test('uses the local date on both sides of midnight', () => {
  expect(localDay(new Date(2026, 11, 29, 23, 59))).toBe('2026-12-29');
  expect(localDay(new Date(2026, 11, 30, 0, 1))).toBe('2026-12-30');
});

test('adds days across a new year', () => {
  expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
});

test('never skips or repeats a day when the clocks change', () => {
  const days = Array.from({ length: 366 }, (_, i) => addDays('2026-01-01', i));
  expect(new Set(days).size).toBe(366);
  expect(days.at(-1)).toBe('2027-01-01');
  expect(days.every((day, i) => i === 0 || addDays(days[i - 1]!, 1) === day)).toBe(true);
});

test('counts the days between two days', () => {
  expect(daysBetween('2026-12-29', '2027-01-12')).toBe(14);
  expect(daysBetween('2026-03-01', '2026-03-31')).toBe(30);
});
