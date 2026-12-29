import * as alphaTab from '@coderline/alphatab';
import { expect, test } from 'vitest';
import { addMaterial, changeSection, emptyDraft, renameSection, setTab, type Draft } from './draft';
import { addStart, guitarTracks, markersIn, markersOf, readTab, removeStart, rereadTab } from './tabMaterial';

const load = (tex: string) => alphaTab.importer.ScoreLoader.loadAlphaTex(tex);
/** A made-up song: one guitar track, with the bars given. */
const song = (bars: string, header = '\\tempo 120') => load(`${header}\n.\n\\track "G"\n\\staff {tabs}\n${bars}`);
const read = (score: alphaTab.model.Score) => readTab(score, 0, markersIn(score));
const shape = (score: alphaTab.model.Score) =>
  read(score).parts.map((p) => `${p.name} ${p.bars!.start}-${p.bars!.end} heard ${p.heard!.start}-${p.heard!.end}`);

const REPEATED_VERSE = '\\section "Verse" \\ro 3.3.1 | 3.3.1 | 3.3.1 | \\rc 2 3.3.1';
const TWO_ENDINGS = '\\section "Verse" \\ro 3.3.1 | 3.3.1 | 3.3.1 | \\ae 1 3.3.1 | \\ae 2 \\rc 2 3.3.1';

test('song details come through', () => {
  const score = load(
    '\\title "La La" \\artist "Nobody" \\tempo 90\n.\n\\track "G"\n\\staff {tabs}\n\\tuning (E4 B3 G3 D3 A2 D2)\n\\capo 2\n3.3.1',
  );
  expect(read(score)).toMatchObject({ title: 'La La', artist: 'Nobody', tempo: 90, capo: 2, tuning: { name: 'Drop D' } });
});

test('blank details are left out', () => {
  const material = read(song('3.3.1'));
  expect(material).not.toHaveProperty('title');
  expect(material).not.toHaveProperty('artist');
});

test('markers divide the song into parts', () =>
  expect(shape(song('\\section "Intro" 3.3.1 | 3.3.1 | \\section "Verse" 3.3.1 | 3.3.1'))).toEqual([
    'Intro 0-1 heard 0-1',
    'Verse 2-3 heard 2-3',
  ]));

test('a song without markers is one part', () =>
  expect(shape(song('3.3.1 | 3.3.1'))).toEqual(['Whole song 0-1 heard 0-1']));

test('bars before the first marker are the Start', () =>
  expect(shape(song('3.3.1 | \\section "Verse" 3.3.1'))).toEqual(['Start 0-0 heard 0-0', 'Verse 1-1 heard 1-1']));

test('a repeated verse is two parts with the same bars', () =>
  expect(shape(song(REPEATED_VERSE))).toEqual(['Verse 0-3 heard 0-3', 'Verse 0-3 heard 4-7']));

test('alternate endings stay inside their part', () =>
  expect(shape(song(TWO_ENDINGS))).toEqual(['Verse 0-3 heard 0-3', 'Verse 0-4 heard 4-7']));

test('a repeat that starts partway takes the name of the part it is written in', () =>
  expect(shape(song('\\section "Verse" 3.3.1 | \\ro 3.3.1 | \\rc 2 3.3.1'))).toEqual([
    'Verse 0-2 heard 0-2',
    'Verse 1-2 heard 3-4',
  ]));

test('kind comes from the name, then from how many notes sound together', () => {
  const kinds = (bars: string) => read(song(bars)).parts.map((p) => p.kind);
  expect(kinds('\\section "Guitar SOLO" 3.3.1 | \\section "Lead break" 3.3.1')).toEqual(['solo', 'solo']);
  expect(kinds('(3.3 3.2 3.1).4 (3.3 3.2 3.1).4 3.3.4 r.4')).toEqual(['chords']);
  expect(kinds('(3.3 3.2 3.1).4 3.3.4 r.2')).toEqual(['riff']);
});

test.each([
  ['3.3.2 3.3.2', 1], // 1 a second at 120
  ['3.3.4 3.3.4 3.3.4 3.3.4', 2], // 2 a second
  [':8 3.3 3.3 3.3 3.3 3.3 3.3 3.3 3.3', 3], // 4 a second
  [`:16 ${'3.3 '.repeat(12)} 3.3.4`, 4], // 6.5 a second
  [`:32 ${'3.3 '.repeat(32)}`, 5], // 16 a second
])('%s has difficulty %i', (bar, difficulty) => expect(read(song(bar)).parts[0]!.difficulty).toBe(difficulty));

test('rests and tied beats do not add difficulty', () =>
  expect(read(song(':8 3.3 r r r -.3 -.3 -.3 r')).parts[0]!.difficulty).toBe(1));

test('difficulty follows a tempo change', () =>
  expect(read(song('\\section "A" 3.3.4 3.3.4 3.3.4 3.3.4 | \\section "B" \\tempo 240 3.3.4 3.3.4 3.3.4 3.3.4')).parts.map((p) => p.difficulty)).toEqual([2, 3]));

test('only six-string tracks are offered', () => {
  const score = load(
    '.\n\\track "Bass"\n\\staff {tabs}\n\\tuning (G2 D2 A1 E1)\n3.3.1\n\\track "Lead"\n\\staff {tabs}\n3.3.1\n\\track "Kit"\n\\instrument percussion\nr.1',
  );
  expect(guitarTracks(score)).toEqual([{ index: 1, name: 'Lead' }]);
});

test.each([
  ['plain', '\\section "Intro" 3.3.1 | 3.3.1 | \\section "Verse" 3.3.1 | \\section "Verse" 3.3.1'],
  ['repeated', REPEATED_VERSE],
  ['two endings', TWO_ENDINGS],
  ['a repeat that starts partway', '\\section "Verse" 3.3.1 | \\ro 3.3.1 | \\section "Chorus" \\rc 2 3.3.1'],
])('%s: the draft gives its markers back, and reading again changes nothing', (_name, bars) => {
  const score = song(bars);
  const draft = setTab(emptyDraft(), { name: 'a.gp', bytes: Uint8Array.of(1), trackIndex: 0 }, read(score));
  expect(markersOf(draft)).toEqual(markersIn(score));
  expect(addMaterial(draft, readTab(score, 0, markersOf(draft)))).toEqual(draft);
});

test('markers follow a renamed part, and reading again keeps its id and chords', () => {
  const score = song('\\section "Intro" 3.3.1 | \\section "Verse" 3.3.1');
  let draft = addMaterial(emptyDraft(), read(score));
  draft = addMaterial(draft, { parts: [{ name: 'Verse', kind: 'chords', difficulty: 1, chordPro: '[C]la' }] });
  draft = renameSection(draft, 'verse', 'Opening');
  expect(markersOf(draft)).toEqual([
    { bar: 0, name: 'Intro' },
    { bar: 1, name: 'Opening' },
  ]);
  expect(addMaterial(draft, readTab(score, 0, markersOf(draft)))).toEqual(draft);
});

test('parts added by hand without bars are not markers', () => {
  const draft = addMaterial(emptyDraft(), { parts: [{ name: 'Verse', kind: 'chords', difficulty: 1, chordPro: '[C]la' }] });
  expect(markersOf(draft)).toEqual([]);
});

const FOUR_BARS = '3.3.4 3.3.4 3.3.4 3.3.4 | 3.3.1 | :16 ' + '3.3 '.repeat(16) + '| 3.3.1';
const added = (score: alphaTab.model.Score): Draft =>
  setTab(emptyDraft(), { name: 'a.gp', bytes: Uint8Array.of(1), trackIndex: 0 }, read(score));
const summary = (draft: Draft) =>
  draft.playOrder.map((o) => `${draft.sections.find((s) => s.id === o.sectionId)!.name} ${o.bars?.start}-${o.bars?.end}`);

test('starting a part in a song without markers leaves the rest as the Start', () => {
  const score = song(FOUR_BARS);
  let draft = addStart(added(score), score, 2, 'Solo');
  expect(summary(draft)).toEqual(['Start 0-1', 'Solo 2-3']);
  draft = addStart(draft, score, 1, 'Verse');
  expect(summary(draft)).toEqual(['Start 0-0', 'Verse 1-1', 'Solo 2-3']);
  expect(summary(removeStart(draft, score, 2))).toEqual(['Start 0-0', 'Verse 1-3']);
});

test('starting a part keeps marks, chords, chosen details and ids', () => {
  const score = song(FOUR_BARS);
  let draft = renameSection(added(score), 'whole-song', 'Verse');
  draft = addMaterial(draft, { parts: [{ name: 'Verse', kind: 'chords', difficulty: 1, chordPro: '[C]la' }] });
  draft = { ...changeSection(draft, 'whole-song', { notes: 'Slowly', kind: 'solo' }), marks: [{ heardBar: 1, ms: 2000 }] };
  const next = addStart(draft, score, 2, 'Chorus');
  expect(next.marks).toEqual(draft.marks);
  expect(next.sections[0]).toMatchObject({ id: 'whole-song', name: 'Verse', notes: 'Slowly', kind: 'solo' });
  expect(next.playOrder[0]).toMatchObject({ chordPro: '[C]la', bars: { start: 0, end: 1 } });
});

test('an estimate follows the bars a part now has, and a chosen difficulty stays', () => {
  const score = song('\\section "Verse" ' + FOUR_BARS);
  const draft = added(score);
  expect(draft.sections[0]!.difficulty).toBe(2);
  expect(addStart(draft, score, 2, 'Solo').sections.map((s) => s.difficulty)).toEqual([1, 3]);
  const chosen = changeSection(draft, 'verse', { difficulty: 5, difficultyEstimated: false });
  expect(addStart(chosen, score, 2, 'Solo').sections[0]!.difficulty).toBe(5);
});

test('an estimate still counts the chords a part has', () => {
  const score = song('\\section "Verse" 3.3.1 | 3.3.1');
  const draft = addMaterial(added(score), { parts: [{ name: 'Verse', kind: 'chords', difficulty: 3, chordPro: '[Bm7]la' }] });
  expect(rereadTab(draft, score)).toEqual(draft);
});

test('another guitar track brings its own tuning, kind and difficulty, but not over what was chosen', () => {
  const track = (name: string, low: string, bar: string) =>
    `\\track "${name}"\n\\staff {tabs}\n\\tuning (E4 B3 G3 D3 A2 ${low})\n${bar}`;
  const score = load(`.\n${track('A', 'E2', '3.3.1')}\n${track('B', 'D2', '(3.3 3.2 3.1).8 '.repeat(8))}`);
  const draft = added(score);
  expect(rereadTab(draft, score, { trackIndex: 1 })).toMatchObject({
    tab: { trackIndex: 1 },
    tuning: { name: 'Drop D' },
    sections: [{ id: 'whole-song', kind: 'chords', difficulty: 3 }],
  });
  const own = { ...changeSection(draft, 'whole-song', { kind: 'solo' }), tuning: { name: 'X', strings: ['C2', 'G2', 'C3', 'G3', 'C4', 'E4'] } };
  expect(rereadTab(own, score, { trackIndex: 1 })).toMatchObject({ tuning: { name: 'X' }, sections: [{ kind: 'solo' }] });
});

test('naming the bars of a tab without markers joins them to pasted chords, in any order', () => {
  const score = song('3.3.1 | 3.3.1 | \\ro 3.3.1 | \\rc 2 3.3.1');
  const words = { parts: ['Verse', 'Chorus', 'Chorus'].map((name) => ({ name, kind: 'chords' as const, difficulty: 1, chordPro: `[C]${name}` })) };
  const tab = { name: 'a.gp', bytes: Uint8Array.of(1), trackIndex: 0 };
  const chordsFirst = setTab(addMaterial(emptyDraft(), words), tab, read(score));
  const tabFirst = addMaterial(setTab(emptyDraft(), tab, read(score)), words);
  const nameFirst = (draft: Draft) => {
    const first = draft.sections.find((s) => ['Whole song', 'Start'].includes(s.name))!;
    return renameSection(draft, first.id, 'Verse');
  };
  for (const draft of [chordsFirst, tabFirst]) {
    for (const named of [addStart(nameFirst(draft), score, 2, 'Chorus'), nameFirst(addStart(draft, score, 2, 'Chorus'))]) {
      expect(named.playOrder.map((o) => [o.chordPro, o.heard])).toEqual([
        ['[C]Verse', { start: 0, end: 1 }],
        ['[C]Chorus', { start: 2, end: 3 }],
        ['[C]Chorus', { start: 4, end: 5 }],
      ]);
    }
  }
});
