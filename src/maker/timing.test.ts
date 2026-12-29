import { expect, test } from 'vitest';
import { emptyDraft, newOccurrence, type Draft, type DraftOccurrence } from './draft';
import { addMark, heardBarAt, recordingRanges, tapTempo, timeOfHeardBar } from './timing';

const marks = [
  { heardBar: 1, ms: 2000 },
  { heardBar: 5, ms: 10_000 },
];

test('bars between marks are spaced evenly, and bars after the last keep its pace', () => {
  expect(timeOfHeardBar(marks, 3)).toBe(6000);
  expect(timeOfHeardBar(marks, 1.5)).toBe(3000);
  expect(timeOfHeardBar(marks, 7)).toBe(14_000);
});

test('each stretch between marks has its own pace', () => {
  const slowing = [...marks, { heardBar: 7, ms: 16_000 }];
  expect(timeOfHeardBar(slowing, 3)).toBe(6000);
  expect(timeOfHeardBar(slowing, 6)).toBe(13_000);
  expect(timeOfHeardBar(slowing, 8)).toBe(19_000);
});

test('no time is below zero', () => {
  const late = [
    { heardBar: 5, ms: 3000 },
    { heardBar: 6, ms: 5000 },
  ];
  expect(timeOfHeardBar(late, 4)).toBe(1000);
  expect(timeOfHeardBar(late, 1)).toBe(0);
});

test('fewer than two marks give no time', () => {
  expect(timeOfHeardBar([], 1)).toBeNull();
  expect(timeOfHeardBar(marks.slice(0, 1), 1)).toBeNull();
  expect(heardBarAt(marks.slice(0, 1), 2000)).toBeNull();
});

test('heardBarAt is the reverse', () => {
  for (const bar of [1, 2.5, 5, 9]) expect(heardBarAt(marks, timeOfHeardBar(marks, bar)!)).toBeCloseTo(bar);
  expect(heardBarAt(marks, 1000)).toBeCloseTo(0.5);
});

test('marks given out of order are sorted', () => {
  expect(timeOfHeardBar([...marks].reverse(), 3)).toBe(6000);
  expect(heardBarAt([...marks].reverse(), 6000)).toBe(3);
});

test('marking a bar again replaces its old mark', () =>
  expect(addMark([...marks].reverse(), { heardBar: 1, ms: 2500 })).toEqual([{ heardBar: 1, ms: 2500 }, marks[1]]));

const occurrence = (change: Partial<DraftOccurrence>) => ({ ...newOccurrence('verse'), ...change });
const recorded = (durationMs: number, playOrder: DraftOccurrence[], change: Partial<Draft> = {}): Draft => ({
  ...emptyDraft(),
  recording: { name: 'a.mp3', bytes: Uint8Array.of(1), durationMs },
  playOrder,
  ...change,
});
const tab = { name: 'a.gp', bytes: Uint8Array.of(1), trackIndex: 0 };
const heard = (start: number, end: number) => occurrence({ bars: { start, end }, heard: { start, end } });

test('with a tab, ranges follow the bars heard, up to the end of the recording', () =>
  expect(recordingRanges(recorded(15_000, [heard(0, 1), heard(2, 9), heard(10, 11), occurrence({})], { tab, marks }))).toEqual([
    { startMs: 2000, endMs: 6000 },
    { startMs: 6000, endMs: 15_000 },
    null,
    null,
  ]));

test('a recording whose length is not known yet does not cut parts short', () =>
  expect(recordingRanges(recorded(0, [heard(0, 1)], { tab, marks }))).toEqual([{ startMs: 2000, endMs: 6000 }]));

test('with a tab but too few marks, nothing is known', () =>
  expect(recordingRanges(recorded(15_000, [heard(0, 1)], { tab }))).toEqual([null]));

test('without a tab, each part runs to the next marked start, and the last to the end', () =>
  expect(
    recordingRanges(
      recorded(30_000, [occurrence({ startMs: 1000 }), occurrence({}), occurrence({ startMs: 9000 })]),
    ),
  ).toEqual([{ startMs: 1000, endMs: 9000 }, null, { startMs: 9000, endMs: 30_000 }]));

test('parts moved after they were marked still get ranges that end after they start', () =>
  expect(
    recordingRanges(recorded(30_000, [occurrence({ startMs: 9000 }), occurrence({ startMs: 1000 })])),
  ).toEqual([{ startMs: 9000, endMs: 30_000 }, { startMs: 1000, endMs: 9000 }]));

test('without a recording there are no ranges', () =>
  expect(recordingRanges({ ...emptyDraft(), playOrder: [occurrence({ startMs: 1000 })] })).toEqual([null]));

test('tap tempo', () => {
  expect(tapTempo([0, 500, 1000, 1500])).toBe(120);
  expect(tapTempo([0, 500, 1000])).toBeNull();
  expect(tapTempo([0, 610, 1190, 1800])).toBe(100);
});

test('a gap over two seconds starts the taps again', () => {
  expect(tapTempo([0, 1000, 2000, 5000, 5500, 6000])).toBeNull();
  expect(tapTempo([0, 1000, 2000, 5000, 5500, 6000, 6500])).toBe(120);
});

test('tap tempo stays within what a pack can hold', () => expect(tapTempo([0, 10, 20, 30])).toBe(400));
