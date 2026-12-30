import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { DEMO_ID } from '../demo/demo';
import type { Pack } from '../pack/packFile';
import { testSong } from '../pack/testSong';
import { rate, startProgress, type Progress } from '../practice/progress';
import { openDatabase, type PracticeDatabase } from './database';
import { DEFAULT_SETTINGS, focusAfterAdding, hasPracticed, leaveDemoSession, openPracticeStore, progressOf, startRecord, withEdits, type PracticeStore, type Settings } from './practiceStore';
import { openSongStore, type SongStore } from './songStore';

const today = '2026-12-29';
let name: string;
let db: PracticeDatabase;
let store: PracticeStore;
let songs: SongStore;

async function open() {
  db = await openDatabase(name);
  store = openPracticeStore(db);
  songs = openSongStore(db);
}
beforeEach(() => {
  name = crypto.randomUUID();
  return open();
});
afterEach(() => db.close());

const song = testSong();
const pack: Pack = { song, tab: null, recording: null };
const practiced = (p: Progress) => rate(p, 'clean', { speed: 60, today });

test('songs saved before practice history existed are kept whole, with no history', async () => {
  const old = `${name}-old`;
  const version1 = await openDB(old, 1, {
    upgrade(database) {
      database.createObjectStore('songs', { keyPath: 'id' });
      database.createObjectStore('files');
    },
  });
  const saved = testSong({ files: { tab: 'tab.gp5', trackIndex: 0, recording: 'recording.mp3' } });
  await version1.put('songs', saved);
  await version1.put('files', { tab: Uint8Array.of(1, 2).buffer, recording: Uint8Array.of(3).buffer }, saved.id);
  version1.close();

  const upgraded = await openDatabase(old);
  expect(await openSongStore(upgraded).get(saved.id)).toEqual({ song: saved, tab: Uint8Array.of(1, 2), recording: Uint8Array.of(3) });
  expect((await openPracticeStore(upgraded).records()).size).toBe(0);
  upgraded.close();
});

test('says so when a window with an older version of the app holds up the upgrade', async () => {
  const old = `${name}-held`;
  const version1 = await openDB(old, 1, {
    upgrade(database) {
      database.createObjectStore('songs', { keyPath: 'id' });
      database.createObjectStore('files');
    },
  });
  let opening: Promise<PracticeDatabase> | undefined;
  await new Promise<void>((resolve) => (opening = openDatabase(old, resolve)));
  version1.close();
  const upgraded = await opening!;
  expect(upgraded.version).toBe(2);
  upgraded.close();
});

test('an open window lets a newer version of the app upgrade the database', async () => {
  const newer = await openDB(name, 99);
  expect(newer.version).toBe(99);
  newer.close();
});

test('starts with 20 minutes, a count-in and an audible click', async () => {
  expect(await store.settings()).toEqual({
    focusSongId: null, minutes: 20, clickVolume: 25, countIn: true, metronome: false, firstUsed: null, lastBackup: null,
    homeScreenTipHidden: null, session: null,
  });
});

test('settings saved by an older version are filled in', async () => {
  const { homeScreenTipHidden: _, ...older } = DEFAULT_SETTINGS;
  await db.put('settings', { ...older, minutes: 10 } as Settings, 'current');
  expect(await store.settings()).toEqual({ ...DEFAULT_SETTINGS, minutes: 10, homeScreenTipHidden: null });
});

test('settings are kept after closing', async () => {
  await store.updateSettings((s) => ({ ...s, minutes: 30 }));
  db.close();
  await open();
  expect(await store.settings()).toMatchObject({ minutes: 30, clickVolume: 25 });
});

test('a song played before starts rusty, and one never played starts new', () => {
  expect(startRecord(song, true).sections).toEqual({ verse: startProgress('rusty') });
  expect(startRecord(song, false).sections).toEqual({ verse: startProgress('new') });
});

test('replacing a pack keeps history and iPad edits, and a new section starts as new', async () => {
  await songs.save(pack);
  await store.updateRecord(song.id, () => ({
    ...startRecord(song, true),
    edits: { amp: { slot: 2, preset: null, settings: null }, notes: { verse: 'Slowly' } },
  }));
  const before = await store.updateRecord(song.id, (r) => ({ ...r, sections: { verse: practiced(r.sections.verse!) } }));
  const bridge = { ...song.sections[0]!, id: 'bridge', name: 'Bridge' };
  const next = testSong({ sections: [...song.sections, bridge], learningOrder: ['verse', 'bridge'] });
  await songs.save({ ...pack, song: next }, { replace: true });

  const after = (await store.records()).get(song.id)!;
  expect(after).toEqual(before);
  expect(progressOf(after, 'verse').speed).toBe(65);
  expect(progressOf(after, 'bridge')).toEqual(startProgress('new'));
  expect(withEdits(next, after)).toMatchObject({ amp: { slot: 2 }, sections: [{ notes: 'Slowly' }, { notes: null }] });
});

test('removing a song keeps its history, and it stops being the focus song', async () => {
  await songs.save(pack);
  await store.updateRecord(song.id, () => startRecord(song, true));
  await store.updateSettings((s) => ({ ...s, focusSongId: song.id }));
  await songs.remove(song.id);
  expect((await store.records()).get(song.id)).toEqual(startRecord(song, true));
  expect((await store.settings()).focusSongId).toBeNull();
});

test('removing another song leaves the focus song alone', async () => {
  await store.updateSettings((s) => ({ ...s, focusSongId: song.id }));
  await songs.remove('22222222-2222-4222-8222-222222222222');
  expect((await store.settings()).focusSongId).toBe(song.id);
});

test('two changes started together both take effect', async () => {
  await store.updateRecord(song.id, () => startRecord(song, false));
  await Promise.all([
    store.updateRecord(song.id, (r) => ({ ...r, lastPlayed: today })),
    store.updateRecord(song.id, (r) => ({ ...r, edits: { ...r.edits, notes: { verse: 'Hi' } } })),
  ]);
  expect((await store.records()).get(song.id)).toMatchObject({ lastPlayed: today, edits: { notes: { verse: 'Hi' } } });
});

test('a change that fails writes nothing', async () => {
  await store.updateRecord(song.id, () => startRecord(song, false));
  await expect(
    store.updateRecord(song.id, () => {
      throw new Error('broken');
    }),
  ).rejects.toThrow('broken');
  expect((await store.records()).get(song.id)).toEqual(startRecord(song, false));
});

test('an amp cleared on the iPad is not the same as one left alone', () => {
  const withAmp = testSong({ amp: { slot: 1, preset: 'Clean', settings: null } });
  const record = startRecord(withAmp, false);
  expect(withEdits(withAmp, record).amp).toEqual(withAmp.amp);
  expect(withEdits(withAmp, undefined)).toEqual(withAmp);
  expect(withEdits(withAmp, { ...record, edits: { amp: null, notes: {} } }).amp).toBeNull();
});

test('notes cleared on the iPad are gone', () => {
  const noted = testSong({ sections: [{ ...song.sections[0]!, notes: 'Loud' }] });
  const record = startRecord(noted, false);
  expect(withEdits(noted, { ...record, edits: { notes: { verse: '' } } }).sections[0]!.notes).toBeNull();
});

test('restoring replaces the songs it names, and leaves the rest and other settings alone', async () => {
  const other = { ...startRecord(song, true), songId: 'other' };
  await store.updateRecord(song.id, () => startRecord(song, false));
  await store.updateRecord('other', () => other);
  await store.updateSettings((s) => ({ ...s, lastBackup: today }));
  await store.restore([startRecord(song, true)], { minutes: 10 });
  expect(await store.records()).toEqual(new Map([[song.id, startRecord(song, true)], ['other', other]]));
  expect(await store.settings()).toMatchObject({ minutes: 10, lastBackup: today, session: null });
});

test('the first song of one\'s own is the one to learn, until another is chosen', () => {
  const [mine, other, demo] = [{ id: 'mine' }, { id: 'other' }, { id: DEMO_ID }];
  expect(focusAfterAdding('mine', null, [mine])).toBe('mine');
  expect(focusAfterAdding('mine', 'other', [mine, other])).toBe('other');
  // A restored backup can name one that isn't on this iPad.
  expect(focusAfterAdding('mine', 'other', [mine])).toBe('mine');
  expect(focusAfterAdding('mine', DEMO_ID, [mine, demo])).toBe('mine');
  expect(focusAfterAdding(DEMO_ID, null, [])).toBe(DEMO_ID);
  expect(focusAfterAdding(DEMO_ID, 'mine', [mine])).toBe('mine');
  // Restored, with its pack still to be added.
  expect(focusAfterAdding(DEMO_ID, 'mine', [])).toBe('mine');
});

test('a session of nothing but the demo is dropped, and one with songs of one\'s own is kept', () => {
  const session = (...songIds: string[]) => ({
    ...DEFAULT_SETTINGS,
    session: { day: today, minutes: 20 as const, items: songIds.map((songId) => ({ kind: 'play-through' as const, songId })), position: 0 },
  });
  expect(leaveDemoSession(session(DEMO_ID, DEMO_ID))).toEqual(DEFAULT_SETTINGS);
  expect(leaveDemoSession(session(DEMO_ID, 'mine'))).toEqual(session(DEMO_ID, 'mine'));
  expect(leaveDemoSession(DEFAULT_SETTINGS)).toEqual(DEFAULT_SETTINGS);
});

test('the first day of practice is kept, and the demo is not practice', () => {
  expect(hasPracticed(DEFAULT_SETTINGS, song.id, today).firstUsed).toBe(today);
  expect(hasPracticed({ ...DEFAULT_SETTINGS, firstUsed: '2026-12-01' }, song.id, today).firstUsed).toBe('2026-12-01');
  expect(hasPracticed(DEFAULT_SETTINGS, DEMO_ID, today).firstUsed).toBeNull();
});

test('forgetting a song takes its history and focus too, and leaves other songs alone', async () => {
  const other = testSong({ id: '22222222-2222-4222-8222-222222222222' });
  await songs.save(pack);
  await songs.save({ ...pack, song: other });
  for (const s of [song, other]) await store.updateRecord(s.id, () => startRecord(s, true));
  await store.updateSettings((s) => ({ ...s, focusSongId: song.id, minutes: 30 }));
  await songs.forget(song.id);
  expect(await songs.get(song.id)).toBeNull();
  expect(await store.records()).toEqual(new Map([[other.id, startRecord(other, true)]]));
  expect(await songs.get(other.id)).toEqual({ ...pack, song: other });
  expect(await store.settings()).toMatchObject({ focusSongId: null, minutes: 30 });
});
