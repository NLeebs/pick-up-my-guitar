import * as alphaTab from '@coderline/alphatab';
import { playedBars, type PlayedBar } from '../tab/playedBars';
import { guitarTracks } from './tabMaterial';

export const PROBLEMS = {
  notATab: "This file isn't a tab we can read. Use a Guitar Pro or MusicXML file.",
  noGuitar: 'This tab has no six-string guitar track.',
  locked: "This track is locked to its store's app. Use an unprotected MP3 or M4A.",
  cannotPlay: "This browser can't play that file. Use an MP3 or M4A.",
} as const;

export function kindOfFile(name: string): 'pack' | 'recording' | 'locked' | 'tab' {
  const extension = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? '';
  if (extension === 'zip') return 'pack';
  if (extension === 'm4p') return 'locked';
  return ['mp3', 'm4a', 'wav'].includes(extension) ? 'recording' : 'tab';
}

export interface LoadedTab {
  score: alphaTab.model.Score;
  /** The bars in the order heard. */
  played: PlayedBar[];
  tracks: { index: number; name: string }[];
}

/** Throws an error whose message can be shown as it is. */
export function loadTab(bytes: Uint8Array): LoadedTab {
  let score: alphaTab.model.Score;
  let played: PlayedBar[];
  try {
    score = alphaTab.importer.ScoreLoader.loadScoreFromBytes(bytes);
    played = playedBars(score);
  } catch {
    throw new Error(PROBLEMS.notATab);
  }
  // alphaTab tries its own text format last, and can read random bytes as an empty song.
  if (!hasNotes(score)) throw new Error(PROBLEMS.notATab);
  const tracks = guitarTracks(score);
  if (tracks.length === 0) throw new Error(PROBLEMS.noGuitar);
  return { score, played, tracks };
}

function hasNotes(score: alphaTab.model.Score): boolean {
  return score.tracks.some((track) =>
    track.staves.some((staff) =>
      staff.bars.some((bar) => bar.voices.some((voice) => voice.beats.some((beat) => beat.notes.length > 0))),
    ),
  );
}

export function audioType(name: string): string {
  const kind = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase();
  return { mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav' }[kind ?? ''] ?? '';
}

/** In milliseconds. Throws an error whose message can be shown when the browser can't play the file. */
export function recordingLength(name: string, bytes: Uint8Array): Promise<number> {
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: audioType(name) }));
  const audio = new Audio();
  audio.preload = 'metadata';
  return new Promise<number>((resolve, reject) => {
    audio.onloadedmetadata = () => {
      if (audio.duration > 0 && Number.isFinite(audio.duration)) resolve(Math.floor(audio.duration * 1000));
      else reject(new Error(PROBLEMS.cannotPlay));
    };
    audio.onerror = () => reject(new Error(PROBLEMS.cannotPlay));
    audio.src = url;
  }).finally(() => {
    audio.removeAttribute('src');
    URL.revokeObjectURL(url);
  });
}
