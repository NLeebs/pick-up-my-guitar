import { openDB, type DBSchema } from 'idb';
import type { Pack } from '../pack/packFile';
import type { Song } from '../pack/schema';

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
  get(id: string): Promise<Pack | null>;
  remove(id: string): Promise<void>;
  close(): void;
}

/** Files are kept apart from songs, so listing songs never loads audio. */
interface Database extends DBSchema {
  songs: { key: string; value: Song };
  files: { key: string; value: { tab: ArrayBuffer | null; recording: ArrayBuffer | null } };
}

const toBuffer = (bytes: Uint8Array | null) => bytes && new Uint8Array(bytes).buffer;
const toBytes = (buffer: ArrayBuffer | null) => buffer && new Uint8Array(buffer);

export async function openSongStore(name = 'pick-up-my-guitar'): Promise<SongStore> {
  const db = await openDB<Database>(name, 1, {
    upgrade(database) {
      database.createObjectStore('songs', { keyPath: 'id' });
      database.createObjectStore('files');
    },
  });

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

    async list() {
      const songs = await db.getAll('songs');
      return songs
        .map((song) => ({ id: song.id, title: song.title, artist: song.artist, tuningName: song.tuning.name }))
        .sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
    },

    async get(id) {
      const tx = db.transaction(['songs', 'files']);
      const [song, files] = await Promise.all([tx.objectStore('songs').get(id), tx.objectStore('files').get(id)]);
      if (!song || !files) return null;
      return { song, tab: toBytes(files.tab), recording: toBytes(files.recording) };
    },

    async remove(id) {
      const tx = db.transaction(['songs', 'files'], 'readwrite');
      await Promise.all([tx.objectStore('songs').delete(id), tx.objectStore('files').delete(id), tx.done]);
    },

    close() {
      db.close();
    },
  };
}
