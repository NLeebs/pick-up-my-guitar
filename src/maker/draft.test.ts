import { expect, test } from 'vitest';
import {
  addMaterial,
  addPart,
  emptyDraft,
  isBlank,
  learningOrderOf,
  losesMarks,
  mergeSections,
  moveInLearningOrder,
  moveOccurrence,
  removeSection,
  renameSection,
  setChordShape,
  setRecording,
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

test('a draft is blank until something is in it', () => {
  expect(isBlank(emptyDraft())).toBe(true);
  expect(isBlank({ ...emptyDraft(), title: 'La' })).toBe(false);
  expect(isBlank(add(emptyDraft(), chords('Verse')))).toBe(false);
  expect(isBlank({ ...emptyDraft(), capo: 2 })).toBe(false);
});

test('a part added by hand gets a name of its own and a place at the end', () => {
  const draft = addPart(addPart(add(emptyDraft(), chords('Verse'))));
  expect(draft.sections.map((s) => s.name)).toEqual(['Verse', 'Part 2', 'Part 3']);
  expect(draft.playOrder.map((o) => o.sectionId)).toEqual(['verse', 'part-2', 'part-3']);
  expect(addPart(add(emptyDraft(), chords('Part 2'))).sections.map((s) => s.name)).toEqual(['Part 2', 'Part 3']);
});

test('removing a part takes every time it is played', () => {
  const draft = { ...add(emptyDraft(), chords('A'), chords('B'), chords('A')), learningOrder: ['b', 'a'] };
  draft.sections[0] = { ...draft.sections[0]!, notes: 'Slowly' };
  const next = removeSection(frozen(draft), 'a');
  expect(ids(next)).toEqual(['b']);
  expect(next.playOrder.map((o) => o.sectionId)).toEqual(['b']);
  expect(next.learningOrder).toEqual(['b']);
});

test('moving within the song stops at its ends', () => {
  const draft = add(emptyDraft(), chords('A'), chords('B'));
  const [a, b] = draft.playOrder.map((o) => o.key) as [string, string];
  expect(moveOccurrence(frozen(draft), b, -1).playOrder.map((o) => o.key)).toEqual([b, a]);
  expect(moveOccurrence(draft, b, 1)).toEqual(draft);
  expect(moveOccurrence(draft, a, -1)).toEqual(draft);
});

test('moving in the learning order makes it hand-made', () => {
  const draft = add(emptyDraft(), chords('A'), chords('B'), chords('C'));
  expect(moveInLearningOrder(frozen(draft), 'c', -1).learningOrder).toEqual(['a', 'c', 'b']);
});

test('a different recording clears the marks, and the same song in another file keeps them', () => {
  const recording = { name: 'a.wav', bytes: Uint8Array.of(1), durationMs: 90_000 };
  const draft: Draft = { ...add(emptyDraft(), chords('A')), recording, marks: [{ heardBar: 1, ms: 2000 }] };
  draft.playOrder[0]!.startMs = 500;
  const same = setRecording(frozen(draft), { ...recording, name: 'a.mp3', durationMs: 90_060 });
  expect(same).toMatchObject({ recording: { name: 'a.mp3' }, marks: draft.marks, playOrder: [{ startMs: 500 }] });
  for (const other of [{ ...recording, durationMs: 80_000 }, null]) {
    expect(setRecording(draft, other)).toMatchObject({ recording: other, marks: [], playOrder: [{ startMs: null }] });
  }
});

test('a blank part counts as middling until something in it can be judged', () => {
  const draft = addPart(add(emptyDraft(), chords('Verse')));
  expect(draft.sections[1]).toMatchObject({ difficulty: 3, difficultyEstimated: true });
  expect(learningOrderOf(draft)).toEqual(['verse', 'part-2']);
  expect(add(draft, chords('Verse'), chords('Part 2')).sections[1]).toMatchObject({ id: 'part-2', difficulty: 1 });
});

test('renaming a tab part to a name the chords use joins the two', () => {
  const words = [chords('Verse', '[C]a'), chords('Chorus', '[C]b'), chords('Verse', '[C]c')];
  const whole = [bars('Whole song', 0, 3), bars('Whole song', 0, 3, { heard: { start: 4, end: 7 } })];
  const joined = ['verse/[C]a/0-3', 'chorus/[C]b/-', 'verse/[C]c/0-3'];
  const chordsFirst = add(add(emptyDraft(), ...words), ...whole);
  expect(order(renameSection(frozen(chordsFirst), 'whole-song', 'Verse'))).toEqual(joined);
  const tabFirst = add(add(emptyDraft(), ...whole), ...words);
  expect(order(renameSection(frozen(tabFirst), 'whole-song', 'Verse'))).toEqual(joined);
});

test('a part without chords is not joined to chords from later in the song', () => {
  const draft = add(add(emptyDraft(), bars('Verse', 0, 1), bars('Chorus', 2, 3)), chords('Chorus'), chords('Verse'));
  expect(order(draft)).toEqual(['verse/-/0-1', 'chorus/[C]Chorus/2-3', 'verse/[C]Verse/-']);
  expect(add(draft, bars('Verse', 0, 1), bars('Chorus', 2, 3))).toEqual(draft);
});

test('knows when another recording would lose marks', () => {
  const recording = { name: 'a.wav', bytes: Uint8Array.of(1), durationMs: 90_000 };
  const other = { ...recording, durationMs: 80_000 };
  const draft: Draft = { ...add(emptyDraft(), chords('A')), recording };
  expect(losesMarks(draft, other)).toBe(false);
  const marked = { ...draft, marks: [{ heardBar: 1, ms: 2000 }] };
  expect(losesMarks(marked, other)).toBe(true);
  expect(losesMarks(marked, null)).toBe(true);
  expect(losesMarks(marked, { ...recording, durationMs: 90_050 })).toBe(false);
  draft.playOrder[0]!.startMs = 0;
  expect(losesMarks(draft, other)).toBe(true);
});

test('a chord shape is added, replaced and removed by name, leaving the given draft alone', () => {
  const draft = emptyDraft();
  const shape = (name: string, low: number) => ({ name, frets: [low, null, 0, 2, 3, 2], baseFret: 1 });
  const added = setChordShape(setChordShape(draft, 'D', shape('D', 2)), 'G', shape('G', 3));
  expect(added.chordShapes.map((s) => s.name)).toEqual(['D', 'G']);
  const replaced = setChordShape(added, 'D', shape('D', 0));
  expect(replaced.chordShapes.find((s) => s.name === 'D')!.frets[0]).toBe(0);
  expect(replaced.chordShapes).toHaveLength(2);
  expect(setChordShape(replaced, 'D', null).chordShapes.map((s) => s.name)).toEqual(['G']);
  expect(added.chordShapes[0]!.frets[0]).toBe(2);
  expect(draft.chordShapes).toEqual([]);
});
