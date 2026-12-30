import { expect, test } from 'vitest';
import type { Occurrence } from '../pack/schema';
import { testSong } from '../pack/testSong';
import { estimatedLength, lastStarted, lineTimes, partAt, timelineOf } from './timeline';

const occurrence = (o: Partial<Occurrence> = {}): Occurrence => ({
  sectionId: 'verse', bars: null, recording: null, chordPro: null, lengthBars: null, ...o,
});

test('splits the time evenly among lines, and each line among its chords', () => {
  expect(lineTimes('[C]la [G]la\n\n{c: softly}\nla la\n[F]la', 6000)).toEqual([
    { line: 0, startMs: 0, endMs: 2000, chords: [{ piece: 0, startMs: 0 }, { piece: 1, startMs: 1000 }] },
    { line: 3, startMs: 2000, endMs: 4000, chords: [] },
    { line: 4, startMs: 4000, endMs: 6000, chords: [{ piece: 0, startMs: 4000 }] },
  ]);
  expect(lineTimes('', 6000)).toEqual([]);
});

test('counts words before the first chord as a piece, but not as a chord', () => {
  expect(lineTimes('Oh [C]la', 1000)[0]!.chords).toEqual([{ piece: 1, startMs: 0 }]);
});

test('estimates length from bars and tempo, at four beats a bar and two bars a line', () => {
  expect(estimatedLength(occurrence({ lengthBars: 8 }), 120)).toBe(16_000);
  expect(estimatedLength(occurrence({ chordPro: 'la\nla\n\nla' }), 120)).toBe(12_000);
  expect(estimatedLength(occurrence({ lengthBars: 8 }), null)).toBeNull();
  expect(estimatedLength(occurrence(), 120)).toBeNull();
});

const recording = (startMs: number, endMs: number) => occurrence({ recording: { startMs, endMs } });
const files = { tab: null, trackIndex: 0, recording: 'recording.mp3' };

test('follows the recording when its parts are marked', () => {
  const song = testSong({ files, tempo: 120, playOrder: [recording(1000, 5000), occurrence({ lengthBars: 4 }), recording(9000, 12_000)] });
  expect(timelineOf(song)).toEqual({
    source: 'recording',
    parts: [{ startMs: 1000, endMs: 5000 }, null, { startMs: 9000, endMs: 12_000 }],
  });
});

test('otherwise adds up estimated lengths', () => {
  const song = testSong({ tempo: 120, playOrder: [occurrence({ lengthBars: 4 }), occurrence(), occurrence({ lengthBars: 2 })] });
  expect(timelineOf(song)).toEqual({
    source: 'tempo',
    parts: [{ startMs: 0, endMs: 8000 }, null, { startMs: 8000, endMs: 12_000 }],
  });
});

test('without marks or a tempo, scrolling is by hand', () => {
  expect(timelineOf(testSong({ files }))).toEqual({ source: 'by-hand', parts: [null] });
});

test('finds the part being played', () => {
  const timeline = timelineOf(testSong({ files, playOrder: [recording(1000, 5000), occurrence(), recording(9000, 12_000)] }));
  expect([0, 1000, 4999, 6000, 9000, 20_000].map((ms) => partAt(timeline, ms))).toEqual([null, 0, 0, 0, 2, 2]);
});

test('the part last started skips parts with no place, whatever their order', () => {
  expect([0, 10, 25, 35].map((now) => lastStarted([10, null, 30, 20], now))).toEqual([null, 0, 3, 2]);
});
