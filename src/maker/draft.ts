import type { Section, Song } from '../pack/schema';

export interface DraftSection extends Omit<Section, 'practiceOccurrence'> {
  /** The occurrence to practice. Null means the first. */
  practiceKey: string | null;
  /** Until the owner chooses a difficulty, it is our estimate and is labeled so. Not exported. */
  difficultyEstimated: boolean;
}

export interface DraftOccurrence {
  key: string;
  sectionId: string;
  chordPro: string | null;
  lengthBars: number | null;
  bars: { start: number; end: number } | null;
  /** 0-based position in the bars as heard. Null without a tab. */
  heard: { start: number; end: number } | null;
  /** Marked by hand, only for songs without a tab. */
  startMs: number | null;
}

export interface Draft {
  id: string;
  title: string;
  artist: string;
  key: string;
  tempo: number | null;
  capo: number;
  tuning: Song['tuning'] | null;
  amp: Song['amp'];
  chordShapes: Song['chordShapes'];
  sections: DraftSection[];
  playOrder: DraftOccurrence[];
  /** Null means automatic: easiest first. */
  learningOrder: string[] | null;
  tab: { name: string; bytes: Uint8Array; trackIndex: number } | null;
  /** A length of 0 means it isn't known yet. */
  recording: { name: string; bytes: Uint8Array; durationMs: number } | null;
  /** heardBar counts from 1. */
  marks: { heardBar: number; ms: number }[];
}

/** What one source found. Missing fields were not in it. */
export interface Material {
  title?: string;
  artist?: string;
  key?: string;
  tempo?: number;
  capo?: number;
  tuning?: Song['tuning'];
  parts: {
    name: string;
    kind: Section['kind'];
    difficulty: number;
    chordPro?: string;
    lengthBars?: number;
    bars?: DraftOccurrence['bars'];
    heard?: DraftOccurrence['heard'];
  }[];
}

export function emptyDraft(): Draft {
  return {
    id: crypto.randomUUID(),
    title: '',
    artist: '',
    key: '',
    tempo: null,
    capo: 0,
    tuning: null,
    amp: null,
    chordShapes: [],
    sections: [],
    playOrder: [],
    learningOrder: null,
    tab: null,
    recording: null,
    marks: [],
  };
}

/** For a part with nothing in it to judge by. */
export const UNKNOWN_DIFFICULTY = 3;

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** An id never changes once given, because practice history is kept under it. */
function newSectionId(sections: DraftSection[], name: string): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'part';
  let id = slug;
  for (let n = 2; sections.some((s) => s.id === id); n++) id = `${slug}-${n}`;
  return id;
}

export function newOccurrence(sectionId: string): DraftOccurrence {
  return {
    key: crypto.randomUUID(),
    sectionId,
    chordPro: null,
    lengthBars: null,
    bars: null,
    heard: null,
    startMs: null,
  };
}

/** Finds the section with this name, or makes one. */
export function ensureSection(
  draft: Draft,
  name: string,
  kind: Section['kind'] = 'chords',
  difficulty = UNKNOWN_DIFFICULTY,
): { draft: Draft; section: DraftSection } {
  const found = draft.sections.find((s) => sameName(s.name, name));
  if (found) return { draft, section: found };
  const section: DraftSection = {
    id: newSectionId(draft.sections, name),
    name: name.trim(),
    kind,
    difficulty,
    difficultyEstimated: true,
    notes: null,
    lesson: null,
    practiceKey: null,
  };
  return { draft: { ...draft, sections: [...draft.sections, section] }, section };
}

const hasContent = (o: DraftOccurrence) => o.chordPro !== null || o.bars !== null;

export function addMaterial(draft: Draft, material: Material): Draft {
  const filled: Draft = {
    ...draft,
    title: draft.title.trim() ? draft.title : (material.title ?? draft.title),
    artist: draft.artist.trim() ? draft.artist : (material.artist ?? draft.artist),
    key: draft.key.trim() ? draft.key : (material.key ?? draft.key),
    tempo: draft.tempo ?? material.tempo ?? null,
    capo: draft.capo || (material.capo ?? 0),
    tuning: draft.tuning ?? material.tuning ?? null,
  };
  if (material.parts.length === 0) return filled;
  return replaceParts(filled, material.parts, material.parts.some((part) => part.bars) ? 'bars' : 'chords');
}

/** Swaps every old bar range, or every old chord, for the new ones, and keeps whatever else each part had. */
function replaceParts(before: Draft, parts: Material['parts'], replacing: 'bars' | 'chords'): Draft {
  let draft = before;
  const oldHeard = new Map(before.playOrder.map((o) => [o.key, o.heard]));
  const hadContent = new Set(before.playOrder.filter(hasContent).map((o) => o.key));
  const playOrder = before.playOrder.map((o): DraftOccurrence =>
    replacing === 'bars' ? { ...o, bars: null, heard: null } : { ...o, chordPro: null, lengthBars: null },
  );

  const unjudged = new Set(
    before.sections
      .filter((s) => !before.playOrder.some((o) => o.sectionId === s.id && hasContent(o)))
      .map((s) => s.id),
  );

  let last = -1;
  for (const part of parts) {
    const ensured = ensureSection(draft, part.name, part.kind, part.difficulty);
    const { section } = ensured;
    draft = ensured.draft;
    if (section.difficultyEstimated && (part.difficulty > section.difficulty || unjudged.delete(section.id))) {
      draft = changeSection(draft, section.id, { difficulty: part.difficulty });
    }

    const candidates = playOrder.map((_, i) => i).filter((i) => i > last && playOrder[i]!.sectionId === section.id);
    // When the same tab is read again, each part goes back where it was, even past another with its name.
    const where =
      candidates.find((i) => {
        const old = oldHeard.get(playOrder[i]!.key);
        return replacing === 'bars' && old && part.heard && old.start <= part.heard.end && old.end >= part.heard.start;
      }) ?? candidates[0];
    const found =
      replacing === 'bars'
        ? { bars: part.bars ?? null, heard: part.heard ?? null }
        : { chordPro: part.chordPro ?? null, lengthBars: part.lengthBars ?? null };
    if (where === undefined) {
      last += 1;
      playOrder.splice(last, 0, { ...newOccurrence(section.id), ...found });
    } else {
      last = where;
      playOrder[where] = { ...playOrder[where]!, ...found };
    }
  }

  return tidy({ ...draft, playOrder: playOrder.filter((o) => hasContent(o) || !hadContent.has(o.key)) });
}

/** Drops sections that nothing uses, and choices that point at something gone. */
function tidy(draft: Draft): Draft {
  const sections = draft.sections
    .filter((s) => s.notes?.trim() || s.lesson || draft.playOrder.some((o) => o.sectionId === s.id))
    .map((s) =>
      s.practiceKey === null || draft.playOrder.some((o) => o.key === s.practiceKey && o.sectionId === s.id)
        ? s
        : { ...s, practiceKey: null },
    );
  return {
    ...draft,
    sections,
    learningOrder: draft.learningOrder && draft.learningOrder.filter((id) => sections.some((s) => s.id === id)),
  };
}

/** A new tab file, or null to take the tab away. Bar marks go too, because they belong to the old tab. */
export function setTab(draft: Draft, tab: Draft['tab'], material: Material): Draft {
  const hadContent = new Set(draft.playOrder.filter(hasContent).map((o) => o.key));
  const added = addMaterial(
    { ...draft, tab, marks: [], playOrder: draft.playOrder.map((o) => ({ ...o, bars: null, heard: null })) },
    material,
  );
  return tidy({ ...added, playOrder: added.playOrder.filter((o) => hasContent(o) || !hadContent.has(o.key)) });
}

export function changeSection(draft: Draft, id: string, change: Partial<Omit<DraftSection, 'id'>>): Draft {
  return { ...draft, sections: draft.sections.map((s) => (s.id === id ? { ...s, ...change } : s)) };
}

export function changeOccurrence(draft: Draft, key: string, change: Partial<Omit<DraftOccurrence, 'key'>>): Draft {
  return { ...draft, playOrder: draft.playOrder.map((o) => (o.key === key ? { ...o, ...change } : o)) };
}

export function renameSection(draft: Draft, id: string, name: string): Draft {
  if (!name.trim()) return draft;
  const other = draft.sections.find((s) => s.id !== id && sameName(s.name, name));
  return other ? mergeSections(draft, id, other.id) : changeSection(draft, id, { name: name.trim() });
}

export function mergeSections(draft: Draft, fromId: string, intoId: string): Draft {
  const from = draft.sections.find((s) => s.id === fromId);
  const into = draft.sections.find((s) => s.id === intoId);
  if (!from || !into || from === into) return draft;
  return tidy({
    ...draft,
    sections: draft.sections
      .filter((s) => s !== from)
      .map((s) => (s === into ? { ...into, notes: into.notes ?? from.notes, lesson: into.lesson ?? from.lesson } : s)),
    playOrder: draft.playOrder.map((o) => (o.sectionId === fromId ? { ...o, sectionId: intoId } : o)),
  });
}

/** Takes one time the part is played out of the song. */
export function removeOccurrence(draft: Draft, key: string): Draft {
  return tidy({ ...draft, playOrder: draft.playOrder.filter((o) => o.key !== key) });
}

export function learningOrderOf(draft: Draft): string[] {
  const firstHeard = (id: string) => {
    const index = draft.playOrder.findIndex((o) => o.sectionId === id);
    return index === -1 ? draft.playOrder.length : index;
  };
  const easiestFirst = [...draft.sections]
    .sort((a, b) => a.difficulty - b.difficulty || firstHeard(a.id) - firstHeard(b.id))
    .map((s) => s.id);
  if (!draft.learningOrder) return easiestFirst;
  const kept = draft.learningOrder.filter((id) => easiestFirst.includes(id));
  return [...kept, ...easiestFirst.filter((id) => !kept.includes(id))];
}

export function isBlank(draft: Draft): boolean {
  return JSON.stringify({ ...draft, id: '' }) === JSON.stringify({ ...emptyDraft(), id: '' });
}

/** A blank part at the end of the song, to name and fill in. */
export function addPart(draft: Draft): Draft {
  let n = draft.sections.length + 1;
  while (draft.sections.some((s) => sameName(s.name, `Part ${n}`))) n += 1;
  const { draft: next, section } = ensureSection(draft, `Part ${n}`);
  return { ...next, playOrder: [...next.playOrder, newOccurrence(section.id)] };
}

export function removeSection(draft: Draft, id: string): Draft {
  return tidy({
    ...draft,
    sections: draft.sections.filter((s) => s.id !== id),
    playOrder: draft.playOrder.filter((o) => o.sectionId !== id),
  });
}

/** Swaps an item with its neighbor. At either end, nothing moves. */
function moved<T>(items: T[], index: number, by: -1 | 1): T[] {
  const other = index + by;
  if (index < 0 || other < 0 || other >= items.length) return items;
  return items.with(index, items[other]!).with(other, items[index]!);
}

export function moveOccurrence(draft: Draft, key: string, by: -1 | 1): Draft {
  return { ...draft, playOrder: moved(draft.playOrder, draft.playOrder.findIndex((o) => o.key === key), by) };
}

export function moveInLearningOrder(draft: Draft, id: string, by: -1 | 1): Draft {
  const order = learningOrderOf(draft);
  return { ...draft, learningOrder: moved(order, order.indexOf(id), by) };
}

/** Marks belong to a recording, so they go with it, unless the new file is the same song in another format. */
export function setRecording(draft: Draft, recording: Draft['recording']): Draft {
  const same = draft.recording && recording && Math.abs(draft.recording.durationMs - recording.durationMs) < 100;
  if (same) return { ...draft, recording };
  return { ...draft, recording, marks: [], playOrder: draft.playOrder.map((o) => ({ ...o, startMs: null })) };
}
