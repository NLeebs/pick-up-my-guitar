// Throwaway: delete after docs/ipad-test.md is decided.
import * as alphaTab from '@coderline/alphatab';
import type { SyncPoint } from '../pack/schema';

export type PlayedBar = Pick<SyncPoint, 'barIndex' | 'barOccurence'>;

/** The bars in the order they are heard. A repeated bar is listed each time it is played. */
export function playedBars(score: alphaTab.model.Score): PlayedBar[] {
  const handler = new alphaTab.midi.AlphaSynthMidiFileHandler(new alphaTab.midi.MidiFile());
  const generator = new alphaTab.midi.MidiFileGenerator(score, new alphaTab.Settings(), handler);
  generator.generate();
  const timesPlayed = new Map<number, number>();
  return generator.tickLookup.masterBars.map(({ masterBar: { index } }) => {
    const barOccurence = timesPlayed.get(index) ?? 0;
    timesPlayed.set(index, barOccurence + 1);
    return { barIndex: index, barOccurence };
  });
}

/** `heardBar` counts from 1, by ear, so repeats keep counting up. Null when the song has no such bar. */
export function syncPointFor(played: PlayedBar[], heardBar: number, seconds: number): SyncPoint | null {
  const bar = played[heardBar - 1];
  return bar ? { ...bar, barPosition: 0, millisecondOffset: Math.round(seconds * 1000) } : null;
}

/** Without enough marks, the tab drifts from the recording because of the marks, not because of the iPad. */
export function markingWarning(syncPoints: SyncPoint[]): string | null {
  if (syncPoints.length < 2) {
    return 'Mark at least two bars, or the tab will drift from the recording and checks 3 and 5 mean nothing.';
  }
  // A minute at 60% speed plays 36 seconds of the recording.
  if (Math.max(...syncPoints.map((p) => p.millisecondOffset)) < 45_000) {
    return 'Keep marking until at least 45 seconds into the recording, so check 3 is covered.';
  }
  return null;
}
