import type { Occurrence, Song } from '../pack/schema';
import { estimatedLength } from './timeline';

export type View = 'tab' | 'chords' | 'recording' | 'lesson';

export interface SectionMaterial {
  /** The time through the song that is practiced. */
  occurrence: Occurrence | null;
  occurrenceIndex: number | null;
  /** Best first. */
  views: View[];
  loops: 'tab' | 'recording' | 'chords' | 'lesson' | null;
  /** Rated without a speed. */
  selfRated: boolean;
  /** Whether the recording can be heard while the tab loops. */
  tabHasRecording: boolean;
}

/** With fewer marks the tab can't follow the recording. */
export const MARKS_NEEDED = 2;

export function materialOf(song: Song, sectionId: string): SectionMaterial {
  const section = song.sections.find((s) => s.id === sectionId);
  const index = section?.practiceOccurrence ?? song.playOrder.findIndex((o) => o.sectionId === sectionId);
  const occurrence = song.playOrder[index] ?? null;
  const hasChords = Boolean(occurrence?.chordPro?.trim());

  const views: View[] = [];
  if (occurrence?.bars) views.push('tab');
  if (hasChords) views.push('chords');
  // Nothing to read, but it is what gets played and rated.
  if (occurrence?.recording && !occurrence.bars && !hasChords) views.push('recording');
  if (section?.lesson) views.push('lesson');

  const loops = occurrence?.bars
    ? 'tab'
    : occurrence?.recording
      ? 'recording'
      : hasChords
        ? estimatedLength(occurrence!, song.tempo) && 'chords'
        : section?.lesson && 'lesson';

  return {
    occurrence,
    occurrenceIndex: occurrence && index,
    views,
    loops: loops || null,
    selfRated: !loops || loops === 'lesson',
    tabHasRecording: Boolean(occurrence?.bars) && song.files.recording !== null && song.syncPoints.length >= MARKS_NEEDED,
  };
}
