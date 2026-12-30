import 'fake-indexeddb/auto';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Pack } from '../pack/packFile';
import type { Song } from '../pack/schema';
import { testSong } from '../pack/testSong';
import { openDatabase, type PracticeDatabase } from './database';
import { openSongStore, type SongStore } from './songStore';

let name: string;
let db: PracticeDatabase;
let store: SongStore;

beforeEach(async () => {
  name = crypto.randomUUID();
  db = await openDatabase(name);
  store = openSongStore(db);
});

afterEach(() => {
  vi.restoreAllMocks();
  db.close();
});

const fullPack = (overrides: Partial<Song> = {}): Pack => ({
  song: testSong({ files: { tab: 'tab.gp5', trackIndex: 0, recording: 'recording.m4a' }, ...overrides }),
  tab: Uint8Array.of(1, 2, 3),
  recording: Uint8Array.of(4, 5, 6, 7),
});

/** Makes writes to the files store fail, after the song itself has been written. */
function failFileWrites(error: Error) {
  const put = IDBObjectStore.prototype.put;
  return vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
    if (this.name === 'files') throw error;
    return put.apply(this, args);
  });
}

test('a saved pack is still there after closing and reopening', async () => {
  expect(await store.save(fullPack())).toBe('saved');
  db.close();
  db = await openDatabase(name);
  store = openSongStore(db);
  expect(await store.get(fullPack().song.id)).toEqual(fullPack());
});

test('only the pack bytes are kept when they are a view into a larger buffer', async () => {
  const pack = { ...fullPack(), tab: Uint8Array.of(9, 1, 2, 3, 9).subarray(1, 4) };
  await store.save(pack);
  expect(await store.get(pack.song.id)).toEqual(fullPack());
});

test('saving the same id again returns exists and changes nothing', async () => {
  await store.save(fullPack());
  const other: Pack = { song: testSong({ title: 'Other' }), tab: null, recording: null };
  expect(await store.save(other)).toBe('exists');
  expect(await store.get(other.song.id)).toEqual(fullPack());
});

test('replace: true swaps the song and its files', async () => {
  await store.save(fullPack());
  const next: Pack = { song: testSong({ title: 'New' }), tab: null, recording: null };
  expect(await store.save(next, { replace: true })).toBe('saved');
  expect(await store.get(next.song.id)).toEqual(next);
});

test('list is sorted by title, ignoring case', async () => {
  await store.save({ ...fullPack({ title: 'banana' }) });
  await store.save(fullPack({ id: '22222222-2222-4222-8222-222222222222', title: 'Apple', artist: 'Nobody' }));
  expect(await store.list()).toEqual([
    { id: '22222222-2222-4222-8222-222222222222', title: 'Apple', artist: 'Nobody', tuningName: 'Standard' },
    { id: '11111111-1111-4111-8111-111111111111', title: 'banana', artist: null, tuningName: 'Standard' },
  ]);
});

test('running out of space keeps the old song whole', async () => {
  await store.save(fullPack());
  const spy = failFileWrites(new DOMException('full', 'QuotaExceededError'));
  const bigger = { ...fullPack({ title: 'Bigger' }), recording: new Uint8Array(100) };
  expect(await store.save(bigger, { replace: true })).toBe('storage-full');
  spy.mockRestore();
  expect(await store.get(bigger.song.id)).toEqual(fullPack());
});

test('any other write error is passed on and keeps the old song whole', async () => {
  await store.save(fullPack());
  const spy = failFileWrites(new Error('broken'));
  await expect(store.save(fullPack({ title: 'New' }), { replace: true })).rejects.toThrow('broken');
  spy.mockRestore();
  expect(await store.get(fullPack().song.id)).toEqual(fullPack());
});

test('a removed song is gone, and an unknown one is null', async () => {
  await store.save(fullPack());
  await store.remove(fullPack().song.id);
  expect(await store.get(fullPack().song.id)).toBeNull();
  expect(await store.list()).toEqual([]);
});

test('all gives every whole song, sorted by title, without its files', async () => {
  const banana = testSong({ title: 'banana', id: '22222222-2222-4222-8222-222222222222' });
  await store.save({ song: banana, tab: null, recording: null });
  await store.save(fullPack({ title: 'Apple' }));
  const files = vi.spyOn(IDBObjectStore.prototype, 'getAll');
  expect(await store.all()).toEqual([fullPack({ title: 'Apple' }).song, banana]);
  expect(files.mock.contexts.map((s) => (s as IDBObjectStore).name)).toEqual(['songs']);
});
