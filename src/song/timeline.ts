import type { Occurrence, Song } from '../pack/schema';
import { readChordPro } from './chordPro';

/** Packs don't hold a time signature, so chords without a recording are assumed to be in four. */
const BEATS_PER_BAR = 4;
const BARS_PER_LINE = 2;

export interface TimedLine {
  /** Position in what readChordPro gives. */
  line: number;
  startMs: number;
  endMs: number;
  chords: { piece: number; startMs: number }[];
}

export interface SongTimeline {
  source: 'recording' | 'tempo' | 'by-hand';
  /** One for each entry in the play order. Null when its place isn't known. */
  parts: ({ startMs: number; endMs: number } | null)[];
}

/** An estimate, at full speed: every line gets the same time, and so does every chord in it. */
export function lineTimes(chordPro: string, lengthMs: number): TimedLine[] {
  const lines = readChordPro(chordPro).flatMap((line, index) => (line.kind === 'line' ? [{ ...line, index }] : []));
  const lineMs = lengthMs / lines.length;
  return lines.map(({ index, pieces }, i) => {
    const startMs = i * lineMs;
    const chords = pieces.flatMap((p, piece) => (p.chord === null ? [] : [piece]));
    return {
      line: index,
      startMs,
      endMs: startMs + lineMs,
      chords: chords.map((piece, n) => ({ piece, startMs: startMs + (n * lineMs) / chords.length })),
    };
  });
}

export function estimatedLength(occurrence: Occurrence, tempo: number | null): number | null {
  const lines = readChordPro(occurrence.chordPro ?? '').filter((line) => line.kind === 'line').length;
  const bars = occurrence.lengthBars ?? lines * BARS_PER_LINE;
  return tempo && bars ? (bars * BEATS_PER_BAR * 60_000) / tempo : null;
}

export function timelineOf(song: Song): SongTimeline {
  if (song.files.recording && song.playOrder.some((o) => o.recording)) {
    return { source: 'recording', parts: song.playOrder.map((o) => o.recording) };
  }
  let startMs = 0;
  const parts = song.playOrder.map((occurrence) => {
    const length = estimatedLength(occurrence, song.tempo);
    if (length === null) return null;
    const part = { startMs, endMs: startMs + length };
    startMs = part.endMs;
    return part;
  });
  return { source: parts.some(Boolean) ? 'tempo' : 'by-hand', parts };
}

/** Which start was passed last. Null before the first. */
export function lastStarted(starts: (number | null)[], now: number): number | null {
  let found: number | null = null;
  starts.forEach((start, i) => {
    if (start !== null && start <= now && (found === null || start >= starts[found]!)) found = i;
  });
  return found;
}

/** The part last started. Null before the first. */
export function partAt({ parts }: SongTimeline, ms: number): number | null {
  return lastStarted(parts.map((part) => part && part.startMs), ms);
}
