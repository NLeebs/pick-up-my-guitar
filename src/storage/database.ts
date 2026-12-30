import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Song } from '../pack/schema';
import type { Settings, SongRecord } from './practiceStore';

/** Files are kept apart from songs, so listing songs never loads audio. */
interface Schema extends DBSchema {
  songs: { key: string; value: Song };
  files: { key: string; value: { tab: ArrayBuffer | null; recording: ArrayBuffer | null } };
  records: { key: string; value: SongRecord };
  settings: { key: 'current'; value: Partial<Settings> };
}

export type PracticeDatabase = IDBPDatabase<Schema>;

/** `onBlocked` runs when a window with an older version of the app must be closed first. */
export function openDatabase(name = 'pick-up-my-guitar', onBlocked?: () => void): Promise<PracticeDatabase> {
  return openDB<Schema>(name, 2, {
    upgrade(database, oldVersion) {
      if (oldVersion < 1) {
        database.createObjectStore('songs', { keyPath: 'id' });
        database.createObjectStore('files');
      }
      if (oldVersion < 2) {
        database.createObjectStore('records', { keyPath: 'songId' });
        database.createObjectStore('settings');
      }
    },
    blocked: () => onBlocked?.(),
    // Another window has a newer version of the app and is waiting to upgrade.
    blocking: (_current, _blocked, event) => (event.target as IDBDatabase).close(),
  });
}
