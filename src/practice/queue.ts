import type { Song } from '../pack/schema';
import { isDue, workingSpeed, type Progress } from './progress';

export type Minutes = 10 | 20 | 30;

export type QueueItem =
  | { kind: 'section'; songId: string; sectionId: string }
  | { kind: 'play-through'; songId: string };

/** One song as the queue sees it. Leave out songs the owner hasn't been asked about yet. */
export interface QueueSong {
  song: Song;
  sections: Record<string, Progress>;
  lastPlayed: string | null;
}

export interface QueueInput {
  songs: QueueSong[];
  focusSongId: string | null;
  minutes: Minutes;
  today: string;
}

/** One day's practice. `position` is the item being practiced, or the item count when finished. */
export interface Session {
  day: string;
  minutes: Minutes;
  items: QueueItem[];
  position: number;
}

export const MINUTES_PER_ITEM = 5;
/** How much of a song must be solid before it is played through. */
const MOSTLY = 0.75;

interface Candidate {
  song: Song;
  sectionId: string;
  progress: Progress;
}

/** Never comes before any day. */
const oldestFirst = (a: string | null, b: string | null) => (a ?? '').localeCompare(b ?? '');

export function buildQueue({ songs, focusSongId, minutes, today }: QueueInput): QueueItem[] {
  const all: Candidate[] = songs.flatMap(({ song, sections }) =>
    song.learningOrder.flatMap((sectionId) => {
      const progress = sections[sectionId];
      return progress ? [{ song, sectionId, progress }] : [];
    }),
  );
  // Another Clean today wouldn't bring it any closer to solid.
  const doneToday = (c: Candidate) => c.progress.cleanDays.includes(today);

  const focus = all.filter((c) => c.song.id === focusSongId && c.progress.state !== 'solid' && !doneToday(c));
  const due = all
    .filter((c) => isDue(c.progress, today))
    .sort((a, b) => oldestFirst(a.progress.due, b.progress.due));
  const rusty = all
    .filter((c) => c.progress.state === 'rusty' && !doneToday(c))
    .sort((a, b) => oldestFirst(a.progress.lastPracticed, b.progress.lastPracticed));
  const warmUps = [...due, ...rusty];
  const slowest = all
    .filter((c) => c.progress.state === 'learning' && !doneToday(c))
    .sort((a, b) => {
      const speed = (c: Candidate) => (c.progress.speed === null ? Infinity : workingSpeed(c.progress));
      if (speed(a) !== speed(b)) return speed(a) - speed(b);
      return oldestFirst(a.progress.lastPracticed, b.progress.lastPracticed);
    });

  const playThrough = songs
    .filter((s) => isMostlySolid(s) && canPlayAlong(s.song))
    .sort((a, b) => oldestFirst(a.lastPlayed, b.lastPlayed))[0];

  const slots = minutes / MINUTES_PER_ITEM - (playThrough ? 1 : 0);
  const picked: Candidate[] = [];
  const pick = (candidates: Candidate[], avoid?: Candidate) => {
    const free = candidates.filter((c) => !picked.includes(c));
    const choice = free.find((c) => c !== avoid) ?? free[0];
    if (choice && picked.length < slots) picked.push(choice);
    return choice !== undefined;
  };

  // With room for only one section, the focus song matters more than a warm-up.
  if (slots > 1) pick(warmUps, focus[0]);
  pick(focus);
  pick(slowest);
  while (picked.length < slots && (pick(focus) || pick(warmUps)));

  const byTuning = Map.groupBy(picked, (c) => c.song.tuning.strings.join(' '));
  const items: QueueItem[] = [...byTuning.values()]
    .flat()
    .map((c) => ({ kind: 'section', songId: c.song.id, sectionId: c.sectionId }));
  if (playThrough) items.push({ kind: 'play-through', songId: playThrough.song.id });
  return items;
}

function isMostlySolid({ song, sections }: QueueSong): boolean {
  const solid = song.sections.filter((s) => sections[s.id]?.state === 'solid').length;
  return song.sections.length > 0 && solid / song.sections.length >= MOSTLY;
}

export function canPlayAlong(song: Song): boolean {
  return song.files.tab !== null || song.files.recording !== null || song.playOrder.some((o) => o.chordPro?.trim());
}

/** The saved session if it still fits, without anything that has since been removed. Otherwise a new one. */
export function currentSession(saved: Session | null, input: QueueInput): Session {
  if (saved && saved.day === input.today && saved.minutes === input.minutes) {
    const exists = (item: QueueItem) => {
      const song = input.songs.find((s) => s.song.id === item.songId)?.song;
      return song !== undefined && (item.kind === 'play-through' || song.sections.some((s) => s.id === item.sectionId));
    };
    const items = saved.items.filter(exists);
    const position = saved.items.slice(0, saved.position).filter(exists).length;
    if (position < items.length) return { ...saved, items, position };
  }
  return { day: input.today, minutes: input.minutes, items: buildQueue(input), position: 0 };
}
