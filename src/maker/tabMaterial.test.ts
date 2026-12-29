import * as alphaTab from '@coderline/alphatab';
import { expect, test } from 'vitest';
import { addMaterial, emptyDraft, renameSection, setTab } from './draft';
import { guitarTracks, markersIn, markersOf, readTab } from './tabMaterial';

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
