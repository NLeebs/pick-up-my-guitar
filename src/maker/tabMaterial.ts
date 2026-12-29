import * as alphaTab from '@coderline/alphatab';
import type { Section } from '../pack/schema';
import { playedBars } from '../tab/playedBars';
import { tuningOf } from '../tab/tuning';
import { kindFromName } from './chordText';
import type { Draft, Material } from './draft';

/** Where a part starts: a written bar, counted from 0. */
export interface Marker {
  bar: number;
  name: string;
}

export const WHOLE_SONG = 'Whole song';
export const START = 'Start';

/** The file's own markers. Read once, when the tab is added; after that the draft holds them. */
export function markersIn(score: alphaTab.model.Score): Marker[] {
  return score.masterBars.flatMap(({ index, section }) => {
    const name = section?.text.trim() || section?.marker.trim();
    return name ? [{ bar: index, name }] : [];
  });
}

/** The markers that would read the tab into this draft again. */
export function markersOf(draft: Draft): Marker[] {
  const names = new Map(draft.sections.map((s) => [s.id, s.name]));
  const heard = draft.playOrder.filter((o) => o.bars && o.heard).sort((a, b) => a.heard!.start - b.heard!.start);
  const markers = new Map<number, string>();
  heard.forEach((o, i) => {
    const before = heard[i - 1];
    // A part that begins with a jump back began because of the jump, not because of a marker.
    if (before && o.bars!.start <= before.bars!.end) return;
    markers.set(o.bars!.start, names.get(o.sectionId)!);
  });
  return [...markers].map(([bar, name]) => ({ bar, name })).sort((a, b) => a.bar - b.bar);
}

export function guitarTracks(score: alphaTab.model.Score): { index: number; name: string }[] {
  return score.tracks.filter(tuningOf).map(({ index, name }) => ({ index, name }));
}

export function readTab(score: alphaTab.model.Score, trackIndex: number, markers: Marker[]): Material {
  const track = score.tracks[trackIndex]!;
  const tuning = tuningOf(track);
  const capo = track.staves[0]?.capo ?? 0;
  const loads = barLoads(score, track);

  const parts = partsHeard(score, markers).map(({ name, written, heard }) => {
    const played = written.map((bar) => loads[bar]!);
    return {
      name,
      kind: kindOf(name, played),
      difficulty: difficultyOf(played),
      bars: { start: written[0]!, end: written.at(-1)! },
      heard,
    };
  });

  return {
    ...(score.title.trim() && { title: score.title.trim() }),
    ...(score.artist.trim() && { artist: score.artist.trim() }),
    ...(score.tempo >= 20 && score.tempo <= 400 && { tempo: score.tempo }),
    ...(capo > 0 && capo <= 12 && { capo }),
    ...(tuning && { tuning }),
    parts,
  };
}

interface PartHeard {
  name: string;
  /** Written bars, in the order heard. They only ever go up within one part. */
  written: number[];
  heard: { start: number; end: number };
}

function partsHeard(score: alphaTab.model.Score, markers: Marker[]): PartHeard[] {
  const sorted = [...markers].sort((a, b) => a.bar - b.bar);
  const nameAt = (bar: number) =>
    sorted.findLast((marker) => marker.bar <= bar)?.name ?? (sorted.length > 0 ? START : WHOLE_SONG);
  const starts = new Set(sorted.map((marker) => marker.bar));

  const parts: PartHeard[] = [];
  playedBars(score).forEach(({ barIndex }, position) => {
    const part = parts.at(-1);
    if (!part || starts.has(barIndex) || barIndex <= part.written.at(-1)!) {
      parts.push({ name: nameAt(barIndex), written: [barIndex], heard: { start: position, end: position } });
    } else {
      part.written.push(barIndex);
      part.heard.end = position;
    }
  });
  return parts;
}

interface BarLoad {
  /** Beats that are struck: not rests, and not held over from the beat before. */
  beats: number;
  /** Struck beats with three or more notes. */
  chords: number;
  seconds: number;
}

function barLoads(score: alphaTab.model.Score, track: alphaTab.model.Track): BarLoad[] {
  let tempo = score.tempo;
  return score.masterBars.map((masterBar) => {
    tempo = masterBar.tempoAutomations.at(-1)?.value ?? tempo;
    /** Notes struck at each moment, over all voices. */
    const struck = new Map<number, number>();
    for (const voice of track.staves[0]?.bars[masterBar.index]?.voices ?? []) {
      for (const beat of voice.beats) {
        if (beat.isRest || beat.graceType !== alphaTab.model.GraceType.None) continue;
        const notes = beat.notes.filter((note) => !note.isTieDestination).length;
        const at = beat.absolutePlaybackStart;
        if (notes > 0) struck.set(at, (struck.get(at) ?? 0) + notes);
      }
    }
    return {
      beats: struck.size,
      chords: [...struck.values()].filter((notes) => notes >= 3).length,
      // alphaTab counts 960 ticks to a quarter note.
      seconds: ((masterBar.calculateDuration() / 960) * 60) / tempo,
    };
  });
}

const total = (loads: BarLoad[], field: keyof BarLoad) => loads.reduce((sum, load) => sum + load[field], 0);

function kindOf(name: string, loads: BarLoad[]): Section['kind'] {
  return kindFromName(name) ?? (total(loads, 'chords') > total(loads, 'beats') / 2 ? 'chords' : 'riff');
}

function difficultyOf(loads: BarLoad[]): number {
  const perSecond = total(loads, 'beats') / total(loads, 'seconds');
  const level = [2, 4, 6, 9].findIndex((limit) => perSecond < limit);
  return level === -1 ? 5 : level + 1;
}
