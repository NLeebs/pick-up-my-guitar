import { expect, test } from 'vitest';
import type { Occurrence, Section, Song } from '../pack/schema';
import { testSong } from '../pack/testSong';
import { materialOf } from './material';

const occurrence = (o: Partial<Occurrence>): Occurrence => ({
  sectionId: 'verse', bars: null, recording: null, chordPro: null, lengthBars: null, ...o,
});
const lesson = { videoId: 'abcdefghijk', startSec: 0, endSec: null };
const bars = { start: 0, end: 3 };
const recording = { startMs: 0, endMs: 8000 };
const marks = [0, 1].map((barIndex) => ({ barIndex, barPosition: 0, barOccurence: 0, millisecondOffset: barIndex * 2000 }));
const files = { tab: 'tab.gp5', trackIndex: 0, recording: 'recording.mp3' };

const read = (o: Partial<Occurrence> | null, song: Partial<Song> = {}, section: Partial<Section> = {}) =>
  materialOf(
    testSong({ files, playOrder: o ? [occurrence(o)] : [], sections: [{ ...testSong().sections[0]!, ...section }], ...song }),
    'verse',
  );

test('a tab loops, and its chords and lesson are other views', () => {
  expect(read({ bars, recording, chordPro: '[C]la' }, { syncPoints: marks }, { lesson })).toMatchObject({
    views: ['tab', 'chords', 'lesson'], loops: 'tab', selfRated: false, tabHasRecording: true,
  });
});

test('the recording needs two marks to follow the tab', () => {
  expect(read({ bars }, { syncPoints: marks.slice(1) }).tabHasRecording).toBe(false);
  expect(read({ bars }, { syncPoints: marks, files: { ...files, recording: null } }).tabHasRecording).toBe(false);
});

test('without a tab, a marked recording loops and the chords are shown', () => {
  expect(read({ recording, chordPro: '[C]la' })).toMatchObject({ views: ['chords'], loops: 'recording', selfRated: false });
  expect(read({ recording })).toMatchObject({ views: ['recording'], loops: 'recording', selfRated: false });
});

test('a marked recording without chords comes before the lesson', () => {
  expect(read({ recording }, {}, { lesson })).toMatchObject({ views: ['recording', 'lesson'], loops: 'recording', selfRated: false });
});

test('chords loop when there is a tempo, and are self-rated when there is not', () => {
  expect(read({ chordPro: '[C]la' }, { tempo: 90 })).toMatchObject({ views: ['chords'], loops: 'chords', selfRated: false });
  expect(read({ chordPro: '[C]la' })).toMatchObject({ views: ['chords'], loops: null, selfRated: true });
});

test('a lesson alone is self-rated', () => {
  expect(read(null, {}, { lesson })).toEqual({
    occurrence: null, occurrenceIndex: null, views: ['lesson'], loops: 'lesson', selfRated: true, tabHasRecording: false,
  });
});

test('blank chords count as none', () => {
  expect(read({ chordPro: ' \n' }, { tempo: 90 })).toMatchObject({ views: [], loops: null, selfRated: true });
});

test('uses the first time the section is played unless the pack names another', () => {
  const playOrder = [occurrence({ chordPro: 'one' }), occurrence({ chordPro: 'two' })];
  expect(read(null, { playOrder }).occurrenceIndex).toBe(0);
  expect(read(null, { playOrder }, { practiceOccurrence: 1 })).toMatchObject({ occurrenceIndex: 1, occurrence: { chordPro: 'two' } });
});

test('chords with nothing to time are self-rated, even with a tempo', () => {
  const chordPro = '{comment: Instrumental}';
  expect(read({ chordPro }, { tempo: 120 })).toMatchObject({ views: ['chords'], loops: null, selfRated: true });
  expect(read({ chordPro, lengthBars: 4 }, { tempo: 120 })).toMatchObject({ loops: 'chords', selfRated: false });
});
