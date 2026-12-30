import { addDays } from '../practice/days';
import { setState, startProgress, type Progress } from '../practice/progress';
import type { SongRecord } from '../storage/practiceStore';

// Kept apart from the song itself, which is only loaded when someone asks for the demo.
/** Never changes, because it is how a demo already on a device is known. */
export const DEMO_ID = 'b1ce5000-0012-4aaa-8bbb-000000000001';

export const isDemo = (songId: string) => songId === DEMO_ID;

/** Made-up progress, so Today has a session to show. */
export function demoRecord(today: string): SongRecord {
  const daysAgo = (count: number) => addDays(today, -count);
  const learning = (speed: number, lastPracticed: string): Progress => ({
    ...startProgress('new'), state: 'learning', speed, lastPracticed,
  });
  return {
    songId: DEMO_ID,
    sections: {
      // Solid three days ago, so its first review is today.
      shuffle: { ...setState({ ...startProgress('new'), speed: 100 }, 'solid', daysAgo(3)), lastPracticed: daysAgo(3) },
      move: { ...startProgress('rusty'), speed: 70, lastPracticed: daysAgo(5) },
      turnaround: learning(75, daysAgo(1)),
      'solo-1': learning(60, daysAgo(2)),
      'solo-2': startProgress('new'),
    },
    edits: { notes: {} },
    lastPlayed: null,
  };
}
