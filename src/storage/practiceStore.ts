import { isDemo } from '../demo/demo';
import type { Song } from '../pack/schema';
import { startProgress, type Progress } from '../practice/progress';
import type { Minutes, Session } from '../practice/queue';
import type { PracticeDatabase } from './database';

/** Everything the iPad knows about a song that isn't in its pack. A song without one hasn't been asked about yet. */
export interface SongRecord {
  songId: string;
  sections: Record<string, Progress>;
  /** Changes made on the iPad. A missing key means: use the pack's. */
  edits: { amp?: Song['amp']; notes: Record<string, string> };
  lastPlayed: string | null;
}

export interface Settings {
  focusSongId: string | null;
  minutes: Minutes;
  /** alphaTab's scale, where 1 can't be heard. */
  clickVolume: number;
  countIn: boolean;
  metronome: boolean;
  /** The day of the first rating. */
  firstUsed: string | null;
  lastBackup: string | null;
  /** The day the home screen tip was last put away. Belongs to this device, so it isn't backed up. */
  homeScreenTipHidden: string | null;
  session: Session | null;
}

export const DEFAULT_SETTINGS: Settings = {
  focusSongId: null,
  minutes: 20,
  clickVolume: 25,
  countIn: true,
  metronome: false,
  firstUsed: null,
  lastBackup: null,
  homeScreenTipHidden: null,
  session: null,
};

export interface PracticeStore {
  records(): Promise<Map<string, SongRecord>>;
  /** Reads, changes and writes in one step, so no change is lost to another. `change` must not wait for anything. */
  updateRecord(songId: string, change: (record: SongRecord) => SongRecord): Promise<SongRecord>;
  settings(): Promise<Settings>;
  updateSettings(change: (settings: Settings) => Settings): Promise<Settings>;
  /** Replaces the records given and leaves the others. */
  restore(records: SongRecord[], settings: Partial<Settings>): Promise<void>;
}

export function startRecord(song: Song, playedBefore: boolean): SongRecord {
  const state = playedBefore ? 'rusty' : 'new';
  return {
    songId: song.id,
    sections: Object.fromEntries(song.sections.map((s) => [s.id, startProgress(state)])),
    edits: { notes: {} },
    lastPlayed: null,
  };
}

export function progressOf(record: SongRecord, sectionId: string): Progress {
  return record.sections[sectionId] ?? startProgress('new');
}

/** The first song of one's own is the one to learn, until another is chosen. The demo never takes its place. */
export function focusAfterAdding(songId: string, focusSongId: string | null, songs: Pick<Song, 'id'>[]): string {
  if (isDemo(songId)) return focusSongId ?? songId;
  // A restored backup can name a song that isn't on this iPad.
  const isHere = focusSongId !== null && songs.some(({ id }) => id === focusSongId);
  return isHere && !isDemo(focusSongId) ? focusSongId : songId;
}

/** Once there is a song of one's own, a session of nothing but the demo makes way for one with that song in it. */
export function leaveDemoSession(settings: Settings): Settings {
  return settings.session?.items.every(({ songId }) => isDemo(songId)) ? { ...settings, session: null } : settings;
}

/** Remembers the first day of practice, which backup reminders count from. The demo has nothing to back up. */
export function hasPracticed(settings: Settings, songId: string, today: string): Settings {
  return settings.firstUsed || isDemo(songId) ? settings : { ...settings, firstUsed: today };
}

/** The pack's song, with the iPad's amp and notes in place of its own. */
export function withEdits(song: Song, record: SongRecord | undefined): Song {
  if (!record) return song;
  const { amp, notes } = record.edits;
  return {
    ...song,
    amp: amp === undefined ? song.amp : amp,
    sections: song.sections.map((s) => ({ ...s, notes: s.id in notes ? notes[s.id] || null : s.notes })),
  };
}

export function openPracticeStore(db: PracticeDatabase): PracticeStore {
  return {
    async records() {
      return new Map((await db.getAll('records')).map((record) => [record.songId, record]));
    },

    async updateRecord(songId, change) {
      const tx = db.transaction('records', 'readwrite');
      tx.done.catch(() => {});
      try {
        const saved = await tx.store.get(songId);
        const next = change(saved ?? { songId, sections: {}, edits: { notes: {} }, lastPlayed: null });
        await tx.store.put(next);
        await tx.done;
        return next;
      } catch (error) {
        abort(tx);
        throw error;
      }
    },

    async settings() {
      return { ...DEFAULT_SETTINGS, ...(await db.get('settings', 'current')) };
    },

    async updateSettings(change) {
      const tx = db.transaction('settings', 'readwrite');
      tx.done.catch(() => {});
      try {
        const next = change({ ...DEFAULT_SETTINGS, ...(await tx.store.get('current')) });
        await tx.store.put(next, 'current');
        await tx.done;
        return next;
      } catch (error) {
        abort(tx);
        throw error;
      }
    },

    async restore(records, settings) {
      const tx = db.transaction(['records', 'settings'], 'readwrite');
      tx.done.catch(() => {});
      try {
        for (const record of records) await tx.objectStore('records').put(record);
        const current = await tx.objectStore('settings').get('current');
        // The old session was chosen from the old history.
        await tx.objectStore('settings').put({ ...current, ...settings, session: null }, 'current');
        await tx.done;
      } catch (error) {
        abort(tx);
        throw error;
      }
    },
  };
}

function abort(tx: { abort(): void }) {
  try {
    tx.abort();
  } catch {
    // The browser already ended the transaction.
  }
}
