import type { Occurrence } from '../pack/schema';
import type { PlayedBar } from '../tab/playedBars';

/** Places in the bars as heard, counted from 0, with the end included. */
export type HeardRange = { start: number; end: number } | null;

/** Finds each written range among the bars heard, taking them in order. */
export function heardRanges(ranges: Occurrence['bars'][], played: PlayedBar[]): HeardRange[] {
  const find = (bars: { start: number; end: number }, from: number) => {
    for (let start = from; start < played.length; start++) {
      if (played[start]!.barIndex !== bars.start) continue;
      let end = start;
      // Within a part the bars only go up, though an alternate ending can skip some.
      while (played[end + 1] && played[end + 1]!.barIndex > played[end]!.barIndex && played[end + 1]!.barIndex <= bars.end) {
        end += 1;
      }
      if (played[end]!.barIndex === bars.end) return { start, end };
    }
    return null;
  };
  let next = 0;
  return ranges.map((bars) => {
    // Starting over covers parts the owner moved out of the tab's order.
    const heard = bars && (find(bars, next) ?? find(bars, 0));
    if (heard) next = heard.end + 1;
    return heard;
  });
}
