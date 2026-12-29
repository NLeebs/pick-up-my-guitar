import { openDB, type DBSchema } from 'idb';
import type { Draft } from './draft';

export interface DraftStore {
  load(): Promise<Draft | null>;
  save(draft: Draft): Promise<'saved' | 'storage-full'>;
  clear(): Promise<void>;
  close(): void;
}

const FILES = ['tab', 'recording'] as const;
type FileKind = (typeof FILES)[number];

interface SavedDraft {
  /** The draft, with its files' bytes left out. */
  draft: Draft;
  /** Says which file is saved, so an unchanged one isn't written again. */
  stamps: Record<FileKind, string | null>;
}

interface Database extends DBSchema {
  draft: { key: 'current'; value: SavedDraft };
  files: { key: FileKind; value: ArrayBuffer };
}

const NO_BYTES = new Uint8Array();

/** Kept apart from the songs saved for practice. */
export async function openDraftStore(name = 'pick-up-my-guitar-maker'): Promise<DraftStore> {
  const db = await openDB<Database>(name, 1, {
    upgrade(database) {
      database.createObjectStore('draft');
      database.createObjectStore('files');
    },
  });

  const stamps = new WeakMap<Uint8Array, string>();
  const stampOf = (bytes: Uint8Array) => {
    const stamp = stamps.get(bytes) ?? crypto.randomUUID();
    stamps.set(bytes, stamp);
    return stamp;
  };

  return {
    async load() {
      const tx = db.transaction(['draft', 'files']);
      const [saved, tab, recording] = await Promise.all([
        tx.objectStore('draft').get('current'),
        tx.objectStore('files').get('tab'),
        tx.objectStore('files').get('recording'),
      ]);
      if (!saved) return null;
      const { draft } = saved;
      const restore = (kind: FileKind, buffer: ArrayBuffer | undefined) => {
        const bytes = new Uint8Array(buffer ?? new ArrayBuffer(0));
        if (saved.stamps[kind]) stamps.set(bytes, saved.stamps[kind]);
        return bytes;
      };
      return {
        ...draft,
        tab: draft.tab && { ...draft.tab, bytes: restore('tab', tab) },
        recording: draft.recording && { ...draft.recording, bytes: restore('recording', recording) },
      };
    },

    async save(draft) {
      const tx = db.transaction(['draft', 'files'], 'readwrite');
      // Failures are handled below; this stops the browser also reporting them as unhandled.
      tx.done.catch(() => {});
      try {
        // Compared with what is saved now, because another window may have saved a different song.
        const before = await tx.objectStore('draft').get('current');
        const next: SavedDraft['stamps'] = { tab: null, recording: null };
        for (const kind of FILES) {
          const bytes = draft[kind]?.bytes;
          if (!bytes) {
            await tx.objectStore('files').delete(kind);
            continue;
          }
          next[kind] = stampOf(bytes);
          if (before?.stamps[kind] !== next[kind]) {
            await tx.objectStore('files').put(new Uint8Array(bytes).buffer, kind);
          }
        }
        const light: Draft = {
          ...draft,
          tab: draft.tab && { ...draft.tab, bytes: NO_BYTES },
          recording: draft.recording && { ...draft.recording, bytes: NO_BYTES },
        };
        await tx.objectStore('draft').put({ draft: light, stamps: next }, 'current');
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

    async clear() {
      const tx = db.transaction(['draft', 'files'], 'readwrite');
      await Promise.all([tx.objectStore('draft').clear(), tx.objectStore('files').clear(), tx.done]);
    },

    close() {
      db.close();
    },
  };
}
