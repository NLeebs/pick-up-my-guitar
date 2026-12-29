import type { Draft } from './draft';

type Marks = Draft['marks'];
type Mark = Marks[number];

/** In bar order. A bar marked twice keeps its later mark. */
function inOrder(marks: Marks): Marks {
  return [...new Map(marks.map((mark) => [mark.heardBar, mark])).values()].sort((a, b) => a.heardBar - b.heardBar);
}

export function addMark(marks: Marks, mark: Mark): Marks {
  return inOrder([...marks, mark]);
}

/** The two marks to measure from: those on either side, or the nearest two beyond the ends. */
function pairAround(marks: Marks, isAfter: (mark: Mark) => boolean): [Mark, Mark] | null {
  const sorted = inOrder(marks);
  if (sorted.length < 2) return null;
  const next = sorted.findIndex(isAfter);
  const second = next === -1 ? sorted.length - 1 : Math.max(next, 1);
  return [sorted[second - 1]!, sorted[second]!];
}

/** In milliseconds. `heardBar` counts from 1 and may be a fraction. */
export function timeOfHeardBar(marks: Marks, heardBar: number): number | null {
  const pair = pairAround(marks, (mark) => mark.heardBar > heardBar);
  if (!pair) return null;
  const [from, to] = pair;
  const msPerBar = (to.ms - from.ms) / (to.heardBar - from.heardBar);
  return Math.max(0, from.ms + (heardBar - from.heardBar) * msPerBar);
}

export function heardBarAt(marks: Marks, ms: number): number | null {
  const pair = pairAround(marks, (mark) => mark.ms > ms);
  if (!pair) return null;
  const [from, to] = pair;
  if (to.ms === from.ms) return from.heardBar;
  return from.heardBar + ((ms - from.ms) * (to.heardBar - from.heardBar)) / (to.ms - from.ms);
}

/** Where each entry of the play order is in the recording. */
export function recordingRanges(draft: Draft): ({ startMs: number; endMs: number } | null)[] {
  const { recording, tab, marks, playOrder } = draft;
  const length = recording?.durationMs || Infinity;
  const range = (startMs: number, endMs: number) => {
    const end = Math.min(endMs, length);
    return end > startMs && Number.isFinite(end) ? { startMs, endMs: end } : null;
  };
  const starts = playOrder.flatMap((o) => (o.startMs === null ? [] : [o.startMs])).sort((a, b) => a - b);

  return playOrder.map((o) => {
    if (!recording) return null;
    if (!tab) {
      if (o.startMs === null) return null;
      return range(o.startMs, starts.find((start) => start > o.startMs!) ?? length);
    }
    const start = o.heard && timeOfHeardBar(marks, o.heard.start + 1);
    const end = o.heard && timeOfHeardBar(marks, o.heard.end + 2);
    return start === null || end === null ? null : range(Math.round(start), Math.round(end));
  });
}

/** Beats per minute, from four taps or more. */
export function tapTempo(tapsMs: number[]): number | null {
  const restart = tapsMs.findLastIndex((tap, i) => i > 0 && tap - tapsMs[i - 1]! > 2000);
  const taps = tapsMs.slice(Math.max(restart, 0));
  if (taps.length < 4) return null;
  const beatMs = (taps.at(-1)! - taps[0]!) / (taps.length - 1);
  return Math.min(400, Math.max(20, Math.round(60_000 / beatMs)));
}
