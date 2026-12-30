import { describe, expect, test } from 'vitest';
import type { Song } from '../pack/schema';
import { testSong } from '../pack/testSong';
import { TUNINGS } from '../tab/tuning';
import { baseFretOf, midiOf, readShape, shapeFor } from './chordShapes';

const inTuning = (name: string) => testSong({ tuning: TUNINGS.find((t) => t.name === name)! });
const standard = inTuning('Standard');
const frets = (name: string, song: Song = standard) =>
  shapeFor(name, song)?.frets.map((f) => (f === null ? 'x' : f)).join('') ?? null;

/** Semitones above the root. */
const FORMULAS: Record<string, { notes: number[]; needs: number }> = {
  '': { notes: [0, 4, 7], needs: 4 },
  m: { notes: [0, 3, 7], needs: 3 },
  '7': { notes: [0, 4, 7, 10], needs: 4 },
  m7: { notes: [0, 3, 7, 10], needs: 3 },
  maj7: { notes: [0, 4, 7, 11], needs: 4 },
  sus2: { notes: [0, 2, 7], needs: 2 },
  sus4: { notes: [0, 5, 7], needs: 5 },
  '5': { notes: [0, 7], needs: 7 },
  dim: { notes: [0, 3, 6], needs: 3 },
  m7b5: { notes: [0, 3, 6, 10], needs: 3 },
  '6': { notes: [0, 4, 7, 9], needs: 9 },
  add9: { notes: [0, 2, 4, 7], needs: 2 },
};
const ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

function sounding(name: string): number[] {
  const shape = shapeFor(name, standard)!;
  return shape.frets.flatMap((fret, i) => (fret === null ? [] : [midiOf(standard.tuning.strings[i]!) + fret]));
}

describe.each(ROOTS)('built-in shapes on %s', (root) => {
  test.each(Object.keys(FORMULAS))('"%s" sounds the right notes', (quality) => {
    const { notes, needs } = FORMULAS[quality]!;
    const rootNote = midiOf(`${root}4`) % 12;
    const heard = sounding(root + quality);
    const intervals = heard.map((note) => (note - rootNote + 120) % 12);
    expect(new Set([...intervals, ...notes])).toEqual(new Set(notes));
    // The seventh is what makes a seventh chord.
    expect(intervals).toEqual(expect.arrayContaining([0, needs, ...notes.filter((n) => n > 9)]));
    expect(intervals[0]).toBe(0);
    expect(Math.min(...heard)).toBe(heard[0]);
  });

  test.each(Object.keys(FORMULAS))('"%s" fits a hand', (quality) => {
    const pressed = shapeFor(root + quality, standard)!.frets.filter((f): f is number => f !== null && f > 0);
    expect(Math.max(...pressed) - Math.min(...pressed)).toBeLessThanOrEqual(4);
    expect(Math.max(...pressed)).toBeLessThanOrEqual(12);
  });
});

test('uses the common open shapes', () => {
  expect(['C', 'G', 'D', 'F', 'Em', 'Am', 'Bm'].map((c) => frets(c))).toEqual([
    'x32010', '320003', 'xx0232', '133211', '022000', 'x02210', 'x24432',
  ]);
});

test('other spellings give the same shape', () => {
  expect(frets('Db')).toBe(frets('C#'));
  expect(frets('B♭')).toBe(frets('Bb'));
  expect([frets('CM7'), frets('CΔ')]).toEqual([frets('Cmaj7'), frets('Cmaj7')]);
  expect(frets('Cmin')).toBe(frets('Cm'));
  expect(frets('Dsus')).toBe(frets('Dsus4'));
  expect(frets('(G)')).toBe(frets('G'));
  expect(frets('G(add9)')).toBe(frets('Gadd9'));
  expect([frets('CMaj7'), frets('Cmi7')]).toEqual([frets('Cmaj7'), frets('Cm7')]);
});

test('knows common chords with another bass note, and no others', () => {
  for (const name of ['G/B', 'D/F#', 'C/G', 'Am/G', 'C/B']) {
    const bass = midiOf(`${name.split('/')[1]}4`) % 12;
    expect(sounding(name)[0]! % 12, name).toBe(bass);
  }
  expect(frets('D/Gb')).toBe(frets('D/F#'));
  expect(['E/D', 'C13', 'H', 'N.C.', ''].map((c) => frets(c))).toEqual([null, null, null, null, null]);
});

test("the pack's own shape comes first", () => {
  const own = { name: 'C', frets: [null, 3, 5, 5, 5, 3], baseFret: 3 };
  expect(shapeFor('C', { ...standard, chordShapes: [own] })).toEqual(own);
});

test('a shape is only used where its strings are tuned to match', () => {
  expect(frets('G', inTuning('Eb standard'))).toBe('320003');
  expect(frets('C', inTuning('Drop D'))).toBe('x32010');
  expect(frets('G', inTuning('Drop D'))).toBeNull();
  expect(frets('C', inTuning('Drop Db'))).toBe('x32010');
  expect(frets('C', inTuning('Open G'))).toBeNull();
});

test('the first fret drawn is the nut when the shape is near it', () => {
  expect(baseFretOf([null, 3, 2, 0, 1, 0])).toBe(1);
  expect(baseFretOf([null, 2, 4, 4, 4, 2])).toBe(1);
  expect(baseFretOf([null, 6, 8, 8, 8, 6])).toBe(6);
  expect(baseFretOf([0, 0, 0, 0, 0, 0])).toBe(1);
});

test('reads six typed frets, and nothing less', () => {
  expect(readShape('D', ['x', 'X', '0', ' 2', '3', '2'])).toEqual({ name: 'D', frets: [null, null, 0, 2, 3, 2], baseFret: 1 });
  expect(readShape('D', ['x', '10', '12', '12', '11', '10'])?.baseFret).toBe(10);
  for (const wrong of ['', '25', '-1', '1.5', 'y']) expect(readShape('D', ['x', 'x', '0', '2', '3', wrong])).toBeNull();
  expect(readShape('D', ['x', 'x', 'x', 'x', 'x', 'x'])).toBeNull();
});
