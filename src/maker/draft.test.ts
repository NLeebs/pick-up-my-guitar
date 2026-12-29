import { expect, test } from 'vitest';
import {
  addMaterial,
  emptyDraft,
  learningOrderOf,
  mergeSections,
  renameSection,
  setTab,
  type Draft,
  type Material,
} from './draft';

type Part = Material['parts'][number];
const chords = (name: string, chordPro = `[C]${name}`, more: Partial<Part> = {}): Part => ({
  name,
  kind: 'chords',
  difficulty: 1,
  chordPro,
  lengthBars: 2,
  ...more,
});
const bars = (name: string, start: number, end: number, more: Partial<Part> = {}): Part => ({
  name,
  kind: 'riff',
  difficulty: 2,
  bars: { start, end },
  heard: { start, end },
  ...more,
});
const add = (draft: Draft, ...parts: Part[]) => addMaterial(draft, { parts });
const tabFile = { name: 'a.gp', bytes: Uint8Array.of(1), trackIndex: 0 };

/** The play order as "id/chords/bars", to compare at a glance. */
const order = (draft: Draft) =>
  draft.playOrder.map((o) => `${o.sectionId}/${o.chordPro ?? '-'}/${o.bars ? `${o.bars.start}-${o.bars.end}` : '-'}`);
const ids = (draft: Draft) => draft.sections.map((s) => s.id);

/** Fails if a function changes the draft it is given. */
function frozen(draft: Draft): Draft {
  const freeze = (value: unknown) => {
    if (typeof value !== 'object' || value === null || ArrayBuffer.isView(value)) return;
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  };
  freeze(draft);
  return draft;
}

test('material fills only blank fields', () => {
  const draft = { ...emptyDraft(), title: 'Mine' };
  const tuning = { name: 'Drop D', strings: ['D2', 'A2', 'D3', 'G3', 'B3', 'E4'] };
  const next = addMaterial(frozen(draft), { title: 'Theirs', artist: 'Nobody', tempo: 96, capo: 2, key: 'G', tuning, parts: [] });
  expect(next).toMatchObject({ title: 'Mine', artist: 'Nobody', tempo: 96, capo: 2, key: 'G', tuning });
});

test('parts with the same name become one section with several occurrences', () => {
  const draft = add(emptyDraft(), chords('Verse', '[C]a', { difficulty: 1 }), chords('verse', '[C]b', { difficulty: 3 }));
  expect(draft.sections).toMatchObject([{ id: 'verse', name: 'Verse', difficulty: 3, difficultyEstimated: true }]);
  expect(order(draft)).toEqual(['verse/[C]a/-', 'verse/[C]b/-']);
  expect(new Set(draft.playOrder.map((o) => o.key)).size).toBe(2);
});

test('ids are slugs of the name, numbered when taken', () => {
  let draft = add(emptyDraft(), chords('Verse'), chords('Big Solo!'), chords('+++'));
  expect(ids(draft)).toEqual(['verse', 'big-solo', 'part']);
  draft = add(renameSection(draft, 'verse', 'Opening'), chords('Opening'), chords('Verse'));
  expect(ids(draft)).toEqual(['verse', 'verse-2']);
});

test('a difficulty the owner chose is not replaced', () => {
  const draft = add(emptyDraft(), chords('Verse'));
  draft.sections[0] = { ...draft.sections[0]!, difficulty: 5, difficultyEstimated: false };
  expect(add(draft, bars('Verse', 0, 3)).sections[0]).toMatchObject({ difficulty: 5, difficultyEstimated: false });
});

test('chords join a tab by name, walking forward', () => {
  const tab = add(emptyDraft(), bars('Intro', 0, 1), bars('Verse', 2, 3), bars('Chorus', 4, 5), bars('Verse', 6, 7));
  const draft = add(frozen(tab), chords('Verse', '[C]a'), chords('Bridge', '[C]b'), chords('Verse', '[C]c'), chords('Verse', '[C]d'));
  expect(order(draft)).toEqual([
    'intro/-/0-1',
    'verse/[C]a/2-3',
    'bridge/[C]b/-',
    'chorus/-/4-5',
    'verse/[C]c/6-7',
    'verse/[C]d/-',
  ]);
});

test('a tab joins chords by the same rule', () => {
  const words = add(emptyDraft(), chords('Verse', '[C]a'), chords('Chorus', '[C]b'), chords('Verse', '[C]c'));
  const draft = add(words, bars('Intro', 0, 1), bars('Verse', 2, 3), bars('Verse', 4, 5));
  expect(order(draft)).toEqual(['intro/-/0-1', 'verse/[C]a/2-3', 'chorus/[C]b/-', 'verse/[C]c/4-5']);
});

test('new chords replace all old chords and keep bars, ids and marks', () => {
  let draft = add(emptyDraft(), bars('Verse', 0, 3), bars('Solo', 4, 7));
  draft = { ...add(draft, chords('Verse', '[C]old'), chords('Bridge', '[C]old')), marks: [{ heardBar: 1, ms: 2000 }] };
  draft = add(draft, chords('Verse', '[G]new'));
  expect(order(draft)).toEqual(['verse/[G]new/0-3', 'solo/-/4-7']);
  expect(ids(draft)).toEqual(['verse', 'solo']);
  expect(draft.marks).toEqual([{ heardBar: 1, ms: 2000 }]);
});

test('a section left without occurrences stays only if it has notes or a lesson', () => {
  const draft = add(emptyDraft(), chords('Verse'), chords('Bridge'), chords('Solo'));
  draft.sections[1] = { ...draft.sections[1]!, notes: 'Slowly' };
  expect(ids(add(draft, chords('Verse')))).toEqual(['verse', 'bridge']);
});

test('a part that was already blank is kept to fill in', () => {
  const draft = add(emptyDraft(), chords('Verse'), { name: 'Solo', kind: 'solo', difficulty: 1 });
  expect(order(draft)).toEqual(['verse/[C]Verse/-', 'solo/-/-']);
  expect(order(add(draft, chords('Verse', '[G]b')))).toEqual(['verse/[G]b/-', 'solo/-/-']);
});

test('a new tab replaces bars and clears the bar marks', () => {
  let draft = setTab(emptyDraft(), tabFile, { title: 'La La', parts: [bars('Verse', 0, 3), bars('Solo', 4, 7)] });
  draft = { ...add(draft, chords('Verse')), marks: [{ heardBar: 1, ms: 2000 }] };
  const other = { ...tabFile, name: 'b.gp' };
  draft = setTab(frozen(draft), other, { parts: [bars('Verse', 0, 8)] });
  expect(draft).toMatchObject({ title: 'La La', tab: other, marks: [] });
  expect(order(draft)).toEqual(['verse/[C]Verse/0-8']);
});

test('removing the tab keeps the chords', () => {
  let draft = setTab(emptyDraft(), tabFile, { parts: [bars('Verse', 0, 3), bars('Solo', 4, 7)] });
  draft = setTab(add(draft, chords('Verse')), null, { parts: [] });
  expect(order(draft)).toEqual(['verse/[C]Verse/-']);
  expect(draft.playOrder[0]!.heard).toBeNull();
});

test('renaming keeps the id and occurrences', () => {
  const draft = renameSection(frozen(add(emptyDraft(), chords('Verse'), chords('Verse'))), 'verse', ' Opening ');
  expect(draft.sections).toMatchObject([{ id: 'verse', name: 'Opening' }]);
  expect(draft.playOrder).toHaveLength(2);
  expect(renameSection(draft, 'verse', '  ')).toEqual(draft);
});

test('renaming to a name in use merges the two', () => {
  const draft = add(emptyDraft(), chords('Verse 1'), chords('Chorus'), chords('Verse 2'));
  expect(order(renameSection(draft, 'verse-2', 'verse 1'))).toEqual([
    'verse-1/[C]Verse 1/-',
    'chorus/[C]Chorus/-',
    'verse-1/[C]Verse 2/-',
  ]);
});

test('merging keeps the details of the section merged into, and loses nothing it lacked', () => {
  const draft = add(emptyDraft(), chords('A'), chords('B'));
  const lesson = { videoId: 'abcdefghijk', startSec: 0, endSec: null };
  draft.sections = [
    { ...draft.sections[0]!, notes: 'from A', lesson },
    { ...draft.sections[1]!, notes: 'from B', practiceKey: draft.playOrder[1]!.key },
  ];
  draft.learningOrder = ['a', 'b'];
  const merged = mergeSections(frozen(draft), 'a', 'b');
  expect(merged.sections).toEqual([{ ...draft.sections[1]!, lesson }]);
  expect(merged.playOrder.map((o) => o.sectionId)).toEqual(['b', 'b']);
  expect(merged.learningOrder).toEqual(['b']);
  expect(mergeSections(draft, 'a', 'a')).toEqual(draft);
});

test('a chosen practice occurrence that is dropped goes back to automatic', () => {
  const draft = add(emptyDraft(), chords('Verse', '[C]a'), chords('Verse', '[C]b'));
  draft.sections[0]!.practiceKey = draft.playOrder[1]!.key;
  expect(add(draft, chords('Verse', '[C]a')).sections[0]!.practiceKey).toBeNull();
});

test('learning order is easiest first, with ties in song order', () => {
  const draft = add(
    emptyDraft(),
    chords('Hard', '[C]a', { difficulty: 3 }),
    chords('B', '[C]b'),
    chords('A', '[C]c'),
  );
  expect(learningOrderOf(draft)).toEqual(['b', 'a', 'hard']);
  draft.playOrder.reverse();
  expect(learningOrderOf(draft)).toEqual(['a', 'b', 'hard']);
});

test('a hand-made learning order gains new sections and loses removed ones', () => {
  const draft = { ...add(emptyDraft(), chords('A'), chords('B'), chords('C')), learningOrder: ['c', 'gone', 'a'] };
  expect(learningOrderOf(draft)).toEqual(['c', 'a', 'b']);
});

test('reading the same bars again leaves an unmatched occurrence in its place', () => {
  let draft = add(emptyDraft(), bars('Intro', 0, 1), bars('Verse', 2, 3));
  draft = add(draft, chords('Intro'), chords('Bridge'), chords('Verse'));
  draft = renameSection(draft, 'bridge', 'Verse');
  expect(add(draft, bars('Intro', 0, 1), bars('Verse', 2, 3))).toEqual(draft);
});
