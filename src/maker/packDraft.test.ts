import { expect, test } from 'vitest';
import { packedName, readPack, writePack, type Pack } from '../pack/packFile';
import type { Song } from '../pack/schema';
import { testSong } from '../pack/testSong';
import type { PlayedBar } from '../tab/playedBars';
import { addMaterial, emptyDraft, newOccurrence, renameSection, type Draft } from './draft';
import { checkDraft, exportPack, openPack } from './packDraft';

/** Four bars, played twice, then two more. */
const PLAYED: PlayedBar[] = [0, 1, 2, 3, 0, 1, 2, 3, 4, 5].map((barIndex, i) => ({
  barIndex,
  barOccurence: i >= 4 && i < 8 ? 1 : 0,
}));

const section = (change: Partial<Song['sections'][number]>) => ({ ...testSong().sections[0]!, ...change });
const occurrence = (change: Partial<Song['playOrder'][number]>) => ({
  ...testSong().playOrder[0]!,
  chordPro: null,
  ...change,
});

function fullPack(): Pack {
  return {
    song: testSong({
      artist: 'Nobody',
      key: 'G',
      tempo: 120,
      capo: 2,
      amp: { slot: 3, preset: 'Crunch', settings: null },
      chordShapes: [{ name: 'C', frets: [null, 3, 2, 0, 1, 0], baseFret: 1 }],
      sections: [
        section({
          difficulty: 2,
          notes: 'Slowly',
          lesson: { videoId: 'abcdefghijk', startSec: 83, endSec: null },
          practiceOccurrence: 1,
        }),
        section({ id: 'old-id', name: 'Solo', kind: 'solo', difficulty: 4 }),
      ],
      playOrder: [
        occurrence({ bars: { start: 0, end: 3 }, recording: { startMs: 2000, endMs: 10_000 }, chordPro: '[C]la', lengthBars: 4 }),
        occurrence({ bars: { start: 0, end: 3 }, recording: { startMs: 10_000, endMs: 18_000 }, chordPro: '[C]lo' }),
        occurrence({ sectionId: 'old-id', bars: { start: 4, end: 5 }, recording: { startMs: 18_000, endMs: 21_500 } }),
      ],
      learningOrder: ['old-id', 'verse'],
      syncPoints: [
        { barIndex: 0, barPosition: 0, barOccurence: 0, millisecondOffset: 2000 },
        { barIndex: 0, barPosition: 0, barOccurence: 1, millisecondOffset: 10_000 },
      ],
      files: { tab: 'tab.gp5', trackIndex: 1, recording: 'recording.m4a' },
    }),
    tab: Uint8Array.of(1, 2, 3),
    recording: Uint8Array.of(4, 5, 6, 7),
  };
}

function open(pack: Pack): Draft {
  const result = openPack(writePack(pack), () => PLAYED);
  if (!result.ok) throw new Error(result.message);
  return result.draft;
}

function exported(draft: Draft, played: PlayedBar[] = []): Pack & { fileName: string } {
  const result = exportPack(draft, played);
  if (!result.ok) throw new Error(result.missing.join(', '));
  const read = readPack(result.bytes);
  if (!read.ok) throw new Error(read.message);
  return { ...read.pack, fileName: result.fileName };
}

const lessonOnly = (change: Partial<Draft> = {}): Draft => {
  const draft = addMaterial(
    { ...emptyDraft(), title: 'La La', tuning: testSong().tuning },
    { parts: [{ name: 'Verse', kind: 'chords', difficulty: 1 }] },
  );
  draft.sections[0]!.lesson = { videoId: 'abcdefghijk', startSec: 0, endSec: null };
  return { ...draft, ...change };
};

test('an empty draft says exactly what is missing', () => {
  const missing = ['A title', 'A tuning', 'One part with chords, a tab, a recording or a lesson'];
  expect(checkDraft(emptyDraft()).missing).toEqual(missing);
  expect(exportPack(emptyDraft(), [])).toEqual({ ok: false, missing });
});

test('a tuning with a blank string still counts as missing', () =>
  expect(checkDraft(lessonOnly({ tuning: { name: 'Mine', strings: ['E2', '', 'D3', 'G3', 'B3', 'E4'] } })).missing).toEqual([
    'A tuning',
  ]));

test('a title, a tuning and one lesson is enough', () =>
  expect(exported(lessonOnly()).song.sections).toMatchObject([{ name: 'Verse', lesson: { videoId: 'abcdefghijk' } }]));

test('a full pack comes back equal when opened and exported', () => {
  const { fileName, ...pack } = exported(open(fullPack()), PLAYED);
  expect(pack).toEqual(fullPack());
  expect(fileName).toBe('La La - Nobody.zip');
});

test('a chords-only pack with marked parts comes back equal', () => {
  const pack: Pack = {
    song: testSong({
      playOrder: [
        occurrence({ chordPro: '[C]a', recording: { startMs: 500, endMs: 9000 }, lengthBars: 8 }),
        occurrence({ chordPro: '[C]b' }),
        occurrence({ chordPro: '[C]c', recording: { startMs: 9000, endMs: 20_000 } }),
      ],
      files: { tab: null, trackIndex: 0, recording: 'recording.mp3' },
    }),
    tab: null,
    recording: Uint8Array.of(4, 5, 6, 7),
  };
  const { song, recording } = exported(open(pack));
  expect({ song, tab: null, recording }).toEqual(pack);
});

test('opening rebuilds where each part is heard, and the marks', () => {
  const draft = open(fullPack());
  expect(draft.playOrder.map((o) => o.heard)).toEqual([
    { start: 0, end: 3 },
    { start: 4, end: 7 },
    { start: 8, end: 9 },
  ]);
  expect(draft.marks).toEqual([
    { heardBar: 1, ms: 2000 },
    { heardBar: 5, ms: 10_000 },
  ]);
});

test('alternate endings are found among the bars heard', () => {
  const played = [0, 1, 2, 0, 1, 3].map((barIndex, i) => ({ barIndex, barOccurence: i > 2 && barIndex < 2 ? 1 : 0 }));
  const { song } = fullPack();
  const pack: Pack = {
    ...fullPack(),
    song: {
      ...song,
      syncPoints: [],
      playOrder: [
        occurrence({ bars: { start: 0, end: 2 } }),
        occurrence({ bars: { start: 0, end: 3 } }),
        occurrence({ sectionId: 'old-id', chordPro: '[C]la' }),
      ],
    },
  };
  const result = openPack(writePack(pack), () => played);
  expect(result.ok && result.draft.playOrder.map((o) => o.heard)).toEqual([{ start: 0, end: 2 }, { start: 3, end: 5 }, null]);
});

test('an order that was only easiest first stays automatic', () => {
  expect(open({ song: testSong(), tab: null, recording: null }).learningOrder).toBeNull();
  expect(open(fullPack()).learningOrder).toEqual(['old-id', 'verse']);
});

test('renaming after reopening keeps both ids', () => {
  const { song } = exported(renameSection(open(fullPack()), 'old-id', 'Big solo'), PLAYED);
  expect(song.id).toBe(fullPack().song.id);
  expect(song.sections[1]).toMatchObject({ id: 'old-id', name: 'Big solo' });
});

test('the chosen practice occurrence survives another being put before it', () => {
  const draft = open(fullPack());
  const { song } = exported({ ...draft, playOrder: [newOccurrence('verse'), ...draft.playOrder] }, PLAYED);
  expect(song.sections[0]!.practiceOccurrence).toBe(2);
  expect(song.playOrder[2]!.chordPro).toBe('[C]lo');
});

test('too few marks is a warning, and the tab still exports without them', () => {
  const draft = { ...open(fullPack()), marks: [{ heardBar: 1, ms: 2000 }] };
  expect(checkDraft(draft)).toEqual({
    missing: [],
    warnings: ['Mark at least two bars so the tab can follow the recording.'],
  });
  expect(exported(draft, PLAYED).song.syncPoints).toEqual([]);
});

test('warns when the marks stop long before the recording does', () => {
  const draft = open(fullPack());
  const lasting = (durationMs: number) => ({ ...draft, recording: { ...draft.recording!, durationMs } });
  expect(checkDraft(lasting(40_000)).warnings).toEqual([]);
  expect(checkDraft(lasting(40_001)).warnings).toEqual([
    'Bars after 5 are estimated. Mark one near the end to be sure.',
  ]);
  const toTheEnd = { ...lasting(90_000), marks: [...draft.marks, { heardBar: 10, ms: 20_000 }] };
  expect(checkDraft(toTheEnd).warnings).toEqual([]);
});

test.each([
  ['La La', '', 'La La.zip'],
  ['La La', 'Nobody', 'La La - Nobody.zip'],
  ['A/B: "C"?', 'No|body', 'AB C - Nobody.zip'],
  ['???', '', 'song.zip'],
])('%s by "%s" is saved as %s', (title, artist, fileName) =>
  expect(exported(lessonOnly({ title, artist })).fileName).toBe(fileName));

test('a song over 100 MB is not exported', () => {
  const recording = { name: 'a.wav', bytes: new Uint8Array(101 * 1024 * 1024), durationMs: 1000 };
  expect(exportPack(lessonOnly({ recording }), [])).toEqual({
    ok: false,
    missing: ['This song is over 100 MB. Use a smaller recording, such as an MP3.'],
  });
});

test('a file that is not a pack, or whose tab cannot be read, is refused', () => {
  expect(openPack(Uint8Array.of(1, 2), () => [])).toMatchObject({ ok: false });
  const refused = openPack(writePack(fullPack()), () => {
    throw new Error('bad tab');
  });
  expect(refused).toEqual({ ok: false, message: "The tab in this pack can't be read. Nothing was changed." });
});

test('files keep the type they came with', () =>
  expect(packedName('recording', open(fullPack()).recording!.name)).toBe('recording.m4a'));

test('warns when a later bar is marked before an earlier one', () => {
  const draft = open(fullPack());
  expect(checkDraft({ ...draft, marks: [...draft.marks, { heardBar: 9, ms: 9000 }] }).warnings).toEqual([
    'Bar 9 is marked before bar 5. Move or remove one of them.',
  ]);
});
