import { strToU8, zipSync } from 'fflate';
import { expect, test } from 'vitest';
import { MESSAGES, packedName, readPack, writePack, type Pack } from './packFile';
import { testSong } from './testSong';

const songJson = (song: unknown = testSong()) => strToU8(JSON.stringify(song));

function fullPack(): Pack {
  return {
    song: testSong({ files: { tab: 'tab.gp5', trackIndex: 0, recording: 'recording.m4a' } }),
    tab: Uint8Array.from({ length: 300 }, (_, i) => i % 256),
    recording: Uint8Array.from({ length: 5000 }, (_, i) => (i * 7) % 256),
  };
}

test('a pack with a tab and recording comes back byte for byte', () => {
  expect(readPack(writePack(fullPack()))).toEqual({ ok: true, pack: fullPack() });
});

test('a chords-only pack comes back with null files', () => {
  const pack: Pack = { song: testSong(), tab: null, recording: null };
  expect(readPack(writePack(pack))).toEqual({ ok: true, pack });
});

test('opens a pack re-zipped inside a folder, with __MACOSX files', () => {
  const { song, tab, recording } = fullPack();
  const bytes = zipSync({
    '__MACOSX/song.json': strToU8('not json'),
    '__MACOSX/La La/._song.json': strToU8('not json'),
    'La La/.DS_Store': strToU8('x'),
    'La La/song.json': songJson(song),
    'La La/tab.gp5': tab!,
    'La La/recording.m4a': recording!,
  });
  expect(readPack(bytes)).toEqual({ ok: true, pack: fullPack() });
});

test('random bytes and a cut-short pack give notAPack', () => {
  const whole = writePack(fullPack());
  const refused = { ok: false, message: MESSAGES.notAPack };
  expect(readPack(new Uint8Array())).toEqual(refused);
  expect(readPack(Uint8Array.from({ length: 500 }, (_, i) => (i * 31) % 256))).toEqual(refused);
  expect(readPack(whole.slice(0, whole.length / 2))).toEqual(refused);
  expect(readPack(whole.slice(0, -1))).toEqual(refused);
});

test('a zip without song.json, or with broken JSON, gives notAPack', () => {
  const refused = { ok: false, message: MESSAGES.notAPack };
  expect(readPack(zipSync({ 'readme.txt': strToU8('hello') }))).toEqual(refused);
  expect(readPack(zipSync({ 'song.json': strToU8('{"title":') }))).toEqual(refused);
  expect(readPack(zipSync({ 'song.json': songJson({ ...testSong(), title: '' }) }))).toEqual(refused);
});

test('a zip holding two packs in two folders gives notAPack', () => {
  const bytes = zipSync({ 'a/song.json': songJson(), 'b/song.json': songJson() });
  expect(readPack(bytes)).toEqual({ ok: false, message: MESSAGES.notAPack });
});

test('schemaVersion 2 gives newer', () => {
  const bytes = zipSync({ 'song.json': songJson({ ...testSong(), schemaVersion: 2 }) });
  expect(readPack(bytes)).toEqual({ ok: false, message: MESSAGES.newer });
});

test('a named tab that is absent gives missingFile', () => {
  const bytes = zipSync({ 'song.json': songJson(fullPack().song), 'recording.m4a': fullPack().recording! });
  expect(readPack(bytes)).toEqual({ ok: false, message: MESSAGES.missingFile });
});

test('contents over 100 MB are refused before unpacking', () => {
  const bytes = zipSync({ 'song.json': songJson(), 'recording.m4a': new Uint8Array(101 * 1024 * 1024) }, { level: 1 });
  expect(readPack(bytes)).toEqual({ ok: false, message: MESSAGES.tooLarge });
});

test('the size limit also covers files a pack hides under __MACOSX', () => {
  const song = testSong({ files: { tab: '__MACOSX/tab.gp5', trackIndex: 0, recording: null } });
  const bytes = zipSync(
    { 'song.json': songJson(song), '__MACOSX/tab.gp5': new Uint8Array(101 * 1024 * 1024) },
    { level: 1 },
  );
  // Compared by message, so a failure doesn't print 101 MB.
  const result = readPack(bytes);
  expect(result.ok ? 'opened' : result.message).toBe(MESSAGES.tooLarge);
});

test('writing refuses a pack whose files do not match its song', () => {
  expect(() => writePack({ ...fullPack(), tab: null })).toThrow('do not match');
  expect(() => writePack({ ...fullPack(), song: testSong() })).toThrow('do not match');
});

test('packedName keeps only the extension, in lowercase', () => {
  expect(packedName('tab', 'Dammit (Live).GP5')).toBe('tab.gp5');
  expect(packedName('recording', 'My.Song.M4A')).toBe('recording.m4a');
});
