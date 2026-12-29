import 'fake-indexeddb/auto';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { addMaterial, emptyDraft, type Draft } from './draft';
import { openDraftStore, type DraftStore } from './draftStore';

let name: string;
let store: DraftStore;

beforeEach(async () => {
  name = crypto.randomUUID();
  store = await openDraftStore(name);
});

afterEach(() => {
  vi.restoreAllMocks();
  store.close();
});

const fullDraft = (change: Partial<Draft> = {}): Draft => ({
  ...addMaterial(emptyDraft(), { title: 'La La', parts: [{ name: 'Verse', kind: 'chords', difficulty: 1, chordPro: '[C]la' }] }),
  tab: { name: 'a.gp', bytes: Uint8Array.of(1, 2, 3), trackIndex: 1 },
  recording: { name: 'a.mp3', bytes: Uint8Array.of(4, 5, 6, 7), durationMs: 9000 },
  marks: [{ heardBar: 1, ms: 2000 }],
  ...change,
});

/** Counts writes of files, and can make them fail. */
function watchFileWrites(error?: Error) {
  const written: unknown[] = [];
  const put = IDBObjectStore.prototype.put;
  vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
    if (this.name === 'files') {
      if (error) throw error;
      written.push(args[1]);
    }
    return put.apply(this, args);
  });
  return written;
}

test('a draft comes back whole after closing and reopening', async () => {
  const draft = fullDraft();
  expect(await store.save(draft)).toBe('saved');
  store.close();
  store = await openDraftStore(name);
  expect(await store.load()).toEqual(draft);
});

test('only the file itself is kept when its bytes are a view into a larger buffer', async () => {
  const bytes = Uint8Array.of(9, 1, 2, 3, 9).subarray(1, 4);
  await store.save(fullDraft({ tab: { name: 'a.gp', bytes, trackIndex: 0 } }));
  expect((await store.load())!.tab!.bytes).toEqual(Uint8Array.of(1, 2, 3));
});

test('nothing saved loads null', async () => expect(await store.load()).toBeNull());

test('saving again replaces the draft, and removed files go', async () => {
  await store.save(fullDraft());
  const next = fullDraft({ title: 'Other', tab: null, recording: null });
  await store.save(next);
  expect(await store.load()).toEqual(next);
});

test('a cleared store loads null', async () => {
  await store.save(fullDraft());
  await store.clear();
  expect(await store.load()).toBeNull();
});

test('files are written only when they change', async () => {
  const written = watchFileWrites();
  const draft = fullDraft();
  await store.save(draft);
  await store.save({ ...draft, title: 'Typing' });
  expect(written).toEqual(['tab', 'recording']);
  await store.save({ ...draft, recording: { ...draft.recording!, bytes: Uint8Array.of(8) } });
  expect(written).toEqual(['tab', 'recording', 'recording']);
});

test('files are not written again after a reload', async () => {
  await store.save(fullDraft());
  const loaded = (await store.load())!;
  const written = watchFileWrites();
  await store.save({ ...loaded, title: 'Typing' });
  expect(written).toEqual([]);
});

test('two windows never mix one song with the files of another', async () => {
  const mine = fullDraft();
  await store.save(mine);
  const other = await openDraftStore(name);
  await other.save(fullDraft({ recording: { name: 'b.mp3', bytes: Uint8Array.of(9, 9), durationMs: 1 } }));
  other.close();
  await store.save({ ...mine, title: 'Typing' });
  expect(await store.load()).toEqual({ ...mine, title: 'Typing' });
});

test('a full disk keeps the last saved draft whole', async () => {
  const draft = fullDraft();
  await store.save(draft);
  watchFileWrites(new DOMException('full', 'QuotaExceededError'));
  const bigger = fullDraft({ title: 'Bigger', tab: { name: 'b.gp', bytes: Uint8Array.of(7), trackIndex: 0 } });
  expect(await store.save(bigger)).toBe('storage-full');
  expect(await store.load()).toEqual(draft);
  vi.restoreAllMocks();
  expect(await store.save(bigger)).toBe('saved');
  expect(await store.load()).toEqual(bigger);
});

test('another failure is reported, not taken for a full disk', async () => {
  watchFileWrites(new Error('broken'));
  await expect(store.save(fullDraft())).rejects.toThrow('broken');
});

test('two saves started together end with the later one', async () => {
  const later = fullDraft({ title: 'Later' });
  await Promise.all([store.save(fullDraft()), store.save(later)]);
  expect(await store.load()).toEqual(later);
});
