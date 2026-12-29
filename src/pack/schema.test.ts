import { expect, test } from 'vitest';
import { parseSong, type Occurrence, type Section, type Song } from './schema';
import { testSong } from './testSong';

const occurrence = (change: Partial<Occurrence>): Occurrence => ({ ...testSong().playOrder[0]!, ...change });
const section = (change: Partial<Section>): Section => ({ ...testSong().sections[0]!, ...change });
const lesson = { videoId: 'abc', startSec: 10, endSec: 20 };
const bothFiles = { tab: 'tab.gp5', trackIndex: 0, recording: 'recording.m4a' };
const syncPoint = { barIndex: 0, barPosition: 0, barOccurence: 0, millisecondOffset: 0 };

test('the minimum useful song is valid', () => expect(parseSong(testSong()).ok).toBe(true));

test('a song with everything filled in comes back unchanged', () => {
  const song = testSong({
    artist: 'Nobody',
    key: 'C',
    tempo: 120,
    capo: 2,
    tuning: { name: 'Eb standard', strings: ['Eb2', 'Ab2', 'Db3', 'Gb3', 'Bb3', 'Eb4'] },
    amp: { slot: 3, preset: 'Crunch', settings: 'Gain 6' },
    chordShapes: [{ name: 'C', frets: [null, 3, 2, 0, 1, 0], baseFret: 1 }],
    sections: [section({ notes: 'Slowly', lesson, practiceOccurrence: 1 })],
    playOrder: [
      occurrence({ bars: { start: 0, end: 0 }, recording: { startMs: 0, endMs: 2000 }, lengthBars: 1 }),
      occurrence({ bars: { start: 1, end: 4 }, recording: { startMs: 2000, endMs: 8000 } }),
    ],
    syncPoints: [syncPoint],
    files: bothFiles,
  });
  expect(parseSong(song)).toEqual({ ok: true, song });
});

test('a lesson link alone is enough content', () => {
  const song = testSong({ sections: [section({ lesson })], playOrder: [occurrence({ chordPro: null })] });
  expect(parseSong(song).ok).toBe(true);
});

test('a song where no section has content is invalid', () =>
  expect(parseSong(testSong({ playOrder: [occurrence({ chordPro: null })] }))).toMatchObject({
    ok: false,
    reason: 'invalid',
  }));

test('schemaVersion 2 reports newer-version', () =>
  expect(parseSong({ ...testSong(), schemaVersion: 2 })).toMatchObject({ ok: false, reason: 'newer-version' }));

test('a newer version is reported even when the rest looks damaged', () =>
  expect(parseSong({ schemaVersion: 2 })).toMatchObject({ ok: false, reason: 'newer-version' }));

test.each([null, 'song', [], {}])('%j is invalid', (input) =>
  expect(parseSong(input)).toMatchObject({ ok: false, reason: 'invalid' }));

test.each<[string, Partial<Song>]>([
  ['blank title', { title: '  ' }],
  ['five strings', { tuning: { name: 'Odd', strings: ['E2', 'A2', 'D3', 'G3', 'B3'] } }],
  ['play order naming a missing section', { playOrder: [occurrence({ sectionId: 'nope' })] }],
  ['learning order missing a section', { learningOrder: [] }],
  ['duplicate section ids', { sections: [section({}), section({})] }],
  ['bars without a tab file', { playOrder: [occurrence({ bars: { start: 0, end: 1 } })] }],
  ['bars ending before they start', { files: bothFiles, playOrder: [occurrence({ bars: { start: 2, end: 1 } })] }],
  [
    'a recording range ending before it starts',
    { files: bothFiles, playOrder: [occurrence({ recording: { startMs: 5, endMs: 4 } })] },
  ],
  ['a lesson ending before it starts', { sections: [section({ lesson: { ...lesson, endSec: 9 } })] }],
  [
    'a recording range without a recording file',
    { playOrder: [occurrence({ recording: { startMs: 0, endMs: 1000 } })] },
  ],
  ['sync points without a recording', { syncPoints: [syncPoint], files: { ...bothFiles, recording: null } }],
  ['sync points without a tab', { syncPoints: [syncPoint], files: { ...bothFiles, tab: null } }],
  [
    'a practice occurrence pointing at a different section',
    {
      sections: [section({ practiceOccurrence: 1 }), section({ id: 'chorus' })],
      playOrder: [occurrence({}), occurrence({ sectionId: 'chorus' })],
      learningOrder: ['verse', 'chorus'],
    },
  ],
])('%s is invalid', (_name, change) =>
  expect(parseSong(testSong(change))).toMatchObject({ ok: false, reason: 'invalid' }));

test.each(['song.json', '../x.gp5', 'recording.mp3', 'tab.GP5', 'tab/x.gp5'])('%s is refused as the tab name', (tab) =>
  expect(parseSong(testSong({ files: { ...bothFiles, tab } })).ok).toBe(false));

test.each(['song.json', '../x.mp3', 'tab.gp5'])('%s is refused as the recording name', (recording) =>
  expect(parseSong(testSong({ files: { ...bothFiles, recording } })).ok).toBe(false));

test('a tab and recording without an extension are allowed', () =>
  expect(parseSong(testSong({ files: { tab: 'tab', trackIndex: 0, recording: 'recording' } })).ok).toBe(true));

test('detail names the first bad field in plain words', () => {
  expect(parseSong(testSong({ title: ' ' }))).toMatchObject({ detail: 'title: must not be blank' });
  expect(parseSong(testSong({ sections: [section({ name: '' })] }))).toMatchObject({
    detail: 'sections 1 name: must not be blank',
  });
});
