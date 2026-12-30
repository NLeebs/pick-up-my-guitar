import type * as alphaTab from '@coderline/alphatab';
import { expect, test } from 'vitest';
import { loadTab } from '../maker/files';
import { readPack, writePack } from '../pack/packFile';
import { chordNames } from '../song/chordPro';
import { shapeFor } from '../song/chordShapes';
import { materialOf } from '../song/material';
import { tuningOf } from '../tab/tuning';
import { bluesPack } from './blues';

const pack = bluesPack();
const { song } = pack;
const { score, played, tracks } = loadTab(pack.tab!);
const bars = score.tracks[0]!.staves[0]!.bars;
const beatsOf = (bar: alphaTab.model.Bar) => bar.voices.flatMap((voice) => voice.beats);

const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
const nameOf = (note: alphaTab.model.Note) => NAMES[note.realValue % 12]!;

test('is a pack the app can open', () => {
  expect(readPack(writePack(pack))).toEqual({ ok: true, pack });
});

test('has 24 bars for one guitar, at the speed and tuning the song names', () => {
  expect(played.map((bar) => bar.barIndex)).toEqual(Array.from({ length: 24 }, (_, i) => i));
  expect(tracks).toHaveLength(1);
  expect(score.tempo).toBe(song.tempo);
  expect(tuningOf(score.tracks[0]!)).toEqual(song.tuning);
});

test('fills every bar with four beats, in easy reach', () => {
  for (const bar of bars) {
    // Written lengths, because a shuffle plays the first of each pair longer.
    expect(beatsOf(bar).reduce((sum, beat) => sum + 4 / beat.duration, 0), `bar ${bar.index + 1}`).toBe(4);
    for (const note of beatsOf(bar).flatMap((beat) => beat.notes)) {
      expect(note.fret).toBeGreaterThanOrEqual(0);
      expect(note.fret).toBeLessThanOrEqual(12);
    }
  }
});

test('has a section for every bar, in learning order', () => {
  const covered = song.playOrder.flatMap(({ bars: range }) =>
    Array.from({ length: range!.end - range!.start + 1 }, (_, i) => range!.start + i),
  );
  expect(covered).toEqual(Array.from({ length: 24 }, (_, i) => i));
  expect(song.playOrder.map((o) => o.sectionId)).toEqual(['shuffle', 'move', 'turnaround', 'solo-1', 'solo-2']);
  expect(song.learningOrder).toEqual(song.sections.map((s) => s.id));
});

test('starts each bar of the rhythm part on the root of its chord', () => {
  const roots = bars.slice(0, 12).map((bar) => {
    const notes = beatsOf(bar)[0]!.notes;
    return nameOf(notes.reduce((low, note) => (note.realValue < low.realValue ? note : low)));
  });
  expect(roots.join(' ')).toBe('A A A A D D A A E D A E');
});

test('solos only on notes that fit, and ends on the root', () => {
  const notes = bars.slice(12).flatMap((bar) => beatsOf(bar).flatMap((beat) => beat.notes));
  expect([...new Set(notes.map(nameOf))].sort()).toEqual(['A', 'C', 'C#', 'D', 'E', 'Eb', 'F#', 'G']);
  expect(nameOf(notes.at(-1)!)).toBe('A');
});

test('shows the tab and the chords for every section, with a fingering for each chord', () => {
  for (const { id } of song.sections) expect(materialOf(song, id).views, id).toEqual(['tab', 'chords']);
  const chords = new Set(song.playOrder.flatMap((o) => chordNames(o.chordPro!)));
  expect([...chords]).toEqual(['A7', 'D7', 'E7']);
  for (const chord of chords) expect(shapeFor(chord, song), chord).not.toBeNull();
});
