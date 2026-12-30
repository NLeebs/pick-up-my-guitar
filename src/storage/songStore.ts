import type { Pack } from '../pack/packFile';
import type { Song } from '../pack/schema';
import type { PracticeDatabase } from './database';

export interface SongSummary {
  id: string;
  title: string;
  artist: string | null;
  tuningName: string;
}

export interface SongStore {
  save(pack: Pack, options?: { replace?: boolean }): Promise<'saved' | 'exists' | 'storage-full'>;
  /** Sorted by title. */
  list(): Promise<SongSummary[]>;
  /** Every song without its files, sorted by title. */
  all(): Promise<Song[]>;
  get(id: string): Promise<Pack | null>;
  /** Practice history is kept, in case the song comes back. */
  remove(id: string): Promise<void>;
  /** Removes a song and its practice history. */
  forget(id: string): Promise<void>;
}

const toBuffer = (bytes: Uint8Array | null) => bytes && new Uint8Array(bytes).buffer;
const toBytes = (buffer: ArrayBuffer | null) => buffer && new Uint8Array(buffer);

const byTitle = (a: Song, b: Song) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });

export function openSongStore(db: PracticeDatabase): SongStore {
  return {
    async save({ song, tab, recording }, { replace = false } = {}) {
      const files = { tab: toBuffer(tab), recording: toBuffer(recording) };
      const tx = db.transaction(['songs', 'files'], 'readwrite');
      // Failures are handled below; this stops the browser also reporting them as unhandled.
      tx.done.catch(() => {});
      try {
        if (!replace && (await tx.objectStore('songs').getKey(song.id)) !== undefined) {
          await tx.done;
          return 'exists';
        }
        await tx.objectStore('songs').put(song);
        await tx.objectStore('files').put(files, song.id);
        await tx.done;
        return 'saved';
      } catch (error) {
        try {
          tx.abort();
        } catch {
          // The browser already ended the transaction.
        }
        if (error instanceof DOMException && error.name === 'QuotaExceededError') return 'storage-full';
        throw error;
      }
    },

    async all() {
      return (await db.getAll('songs')).sort(byTitle);
    },

    async list() {
      const songs = await this.all();
      return songs.map((song) => ({ id: song.id, title: song.title, artist: song.artist, tuningName: song.tuning.name }));
    },

    async get(id) {
      const tx = db.transaction(['songs', 'files']);
      const [song, files] = await Promise.all([tx.objectStore('songs').get(id), tx.objectStore('files').get(id)]);
      if (!song || !files) return null;
      return { song, tab: toBytes(files.tab), recording: toBytes(files.recording) };
    },

    remove: (id) => removeSong(id, true),
    forget: (id) => removeSong(id, false),
  };

  async function removeSong(id: string, keepHistory: boolean) {
    const tx = db.transaction(['songs', 'files', 'records', 'settings'], 'readwrite');
    const settings = tx.objectStore('settings');
    const current = await settings.get('current');
    if (current?.focusSongId === id) await settings.put({ ...current, focusSongId: null }, 'current');
    await Promise.all([
      tx.objectStore('songs').delete(id),
      tx.objectStore('files').delete(id),
      keepHistory || tx.objectStore('records').delete(id),
      tx.done,
    ]);
  }
}
