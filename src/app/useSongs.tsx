import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { DEMO_ID, demoRecord, isDemo } from '../demo/demo';
import type { Pack } from '../pack/packFile';
import type { Song } from '../pack/schema';
import { localDay } from '../practice/days';
import type { QueueSong } from '../practice/queue';
import { openDatabase } from '../storage/database';
import { requestPersistence } from '../storage/persistence';
import { focusAfterAdding, leaveDemoSession, openPracticeStore, progressOf, withEdits, type PracticeStore, type Settings, type SongRecord } from '../storage/practiceStore';
import { openSongStore, type SongStore } from '../storage/songStore';

export const OUT_OF_SPACE = 'This iPad is out of space. Nothing was changed.';

const HELD_UP = 'Close the other windows and tabs of this app to finish updating it. Your songs are safe.';

export interface AppData {
  /** Sorted by title, with the iPad's own amp and notes. */
  songs: Song[];
  records: Map<string, SongRecord>;
  settings: Settings;
  /** The day this screen was opened. Doesn't change at midnight while someone is playing. */
  today: string;
  loadPack(songId: string): Promise<Pack | null>;
  savePack(pack: Pack, replace: boolean): Promise<'saved' | 'exists' | 'storage-full'>;
  removeSong(songId: string): Promise<void>;
  /** Puts the demo on the device, or back as it was. False when it couldn't be saved. */
  addDemo(): Promise<boolean>;
  /** Its practice history goes too. */
  removeDemo(): Promise<void>;
  /** False when it couldn't be saved. The reason is then shown at the top. */
  updateRecord(songId: string, change: (record: SongRecord) => SongRecord): Promise<boolean>;
  updateSettings(change: (settings: Settings) => Settings): Promise<void>;
  restore(records: SongRecord[], settings: Partial<Settings>): Promise<void>;
}

const Context = createContext<AppData | null>(null);

export function useSongs(): AppData {
  return useContext(Context)!;
}

export const dayNow = () => localDay(new Date());

/** Songs the owner has been asked about, as the queue wants them. */
export function queueSongs({ songs, records }: AppData): QueueSong[] {
  return songs.flatMap((song) => {
    const record = records.get(song.id);
    if (!record) return [];
    const sections = Object.fromEntries(song.sections.map((s) => [s.id, progressOf(record, s.id)]));
    return [{ song, sections, lastPlayed: record.lastPlayed }];
  });
}

interface Loaded {
  songStore: SongStore;
  practice: PracticeStore;
  packs: Song[];
  records: Map<string, SongRecord>;
  settings: Settings;
}

export function SongsProvider({ children }: { children: ReactNode }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [problem, setProblem] = useState('');
  const [today, setToday] = useState(dayNow);

  useEffect(() => {
    let close = () => {};
    let cancelled = false;
    (async () => {
      const db = await openDatabase(undefined, () => {
        if (!cancelled) setProblem(HELD_UP);
      });
      if (cancelled) return db.close();
      setProblem('');
      close = () => db.close();
      const songStore = openSongStore(db);
      const practice = openPracticeStore(db);
      const [packs, records, settings] = await Promise.all([songStore.all(), practice.records(), practice.settings()]);
      if (!cancelled) setLoaded({ songStore, practice, packs, records, settings });
    })().catch(() => setProblem("Your songs can't be opened. Close the app and open it again."));
    return () => {
      cancelled = true;
      close();
    };
  }, []);

  useEffect(() => {
    const check = () => document.visibilityState === 'visible' && setToday(dayNow());
    document.addEventListener('visibilitychange', check);
    window.addEventListener('hashchange', check);
    return () => {
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('hashchange', check);
    };
  }, []);

  /** Shows the reason when something can't be saved, so it is never lost in silence. */
  const attempt = useCallback(async function <T>(work: Promise<T>): Promise<T | null> {
    try {
      const result = await work;
      setProblem('');
      return result;
    } catch (error) {
      const full = error instanceof DOMException && error.name === 'QuotaExceededError';
      setProblem(full ? OUT_OF_SPACE : "That couldn't be saved. Close the app and open it again.");
      return null;
    }
  }, []);

  const data = useMemo((): AppData | null => {
    if (!loaded) return null;
    const { songStore, practice, packs, records, settings } = loaded;
    const set = (change: Partial<Loaded> | ((now: Loaded) => Partial<Loaded>)) =>
      setLoaded((now) => now && { ...now, ...(typeof change === 'function' ? change(now) : change) });
    return {
      songs: packs.map((song) => withEdits(song, records.get(song.id))),
      records,
      settings,
      today,
      loadPack: (id) => songStore.get(id),
      async savePack(pack, replace) {
        const result = await songStore.save(pack, { replace });
        if (result === 'saved') {
          set({ packs: await songStore.all() });
          void requestPersistence();
          // A song added back isn't asked about again, which is when a new one takes the focus from the demo.
          const { id } = pack.song;
          if (!replace && records.has(id)) {
            const next = await attempt(
              practice.updateSettings((s) =>
                leaveDemoSession({ ...s, focusSongId: s.focusSongId && isDemo(s.focusSongId) ? id : s.focusSongId }),
              ),
            );
            if (next) set({ settings: next });
          }
        }
        return result;
      },
      async removeSong(id) {
        await attempt(songStore.remove(id));
        set({ packs: await songStore.all(), settings: await practice.settings() });
      },
      async addDemo() {
        const added = await attempt(
          (async () => {
            const { bluesPack } = await import('../demo/blues');
            // The song goes last, so one that is cut short never shows up without its history.
            await practice.updateRecord(DEMO_ID, () => demoRecord(dayNow()));
            if ((await songStore.save(bluesPack(), { replace: true })) === 'storage-full') {
              throw new DOMException('', 'QuotaExceededError');
            }
            // A session from an earlier try would carry on partway through.
            await practice.updateSettings((s) => ({ ...s, focusSongId: focusAfterAdding(DEMO_ID, s.focusSongId, packs), session: null }));
            return true;
          })(),
        );
        if (!added) return false;
        set({ packs: await songStore.all(), records: await practice.records(), settings: await practice.settings() });
        return true;
      },
      async removeDemo() {
        await attempt(songStore.forget(DEMO_ID));
        set({ packs: await songStore.all(), records: await practice.records(), settings: await practice.settings() });
      },
      async updateRecord(id, change) {
        const record = await attempt(practice.updateRecord(id, change));
        if (!record) return false;
        set((now) => ({ records: new Map(now.records).set(id, record) }));
        return true;
      },
      async updateSettings(change) {
        const next = await attempt(practice.updateSettings(change));
        if (next) set({ settings: next });
      },
      async restore(restored, restoredSettings) {
        await practice.restore(restored, restoredSettings);
        set({ records: await practice.records(), settings: await practice.settings() });
      },
    };
  }, [loaded, today, attempt]);

  return (
    <>
      {problem && (
        <p className="problem banner" role="alert">
          {problem}
        </p>
      )}
      {data && <Context value={data}>{children}</Context>}
    </>
  );
}
