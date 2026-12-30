import { expect, test } from 'vitest';
import { DEMO_ID } from '../demo/demo';
import { testSong } from '../pack/testSong';
import { rate, startProgress } from '../practice/progress';
import { backupIsDue, readBackup, writeBackup } from './backup';
import { DEFAULT_SETTINGS, startRecord, type SongRecord } from './practiceStore';

const today = '2026-12-29';
const record: SongRecord = {
  ...startRecord(testSong(), true),
  sections: { verse: rate(startProgress('rusty'), 'clean', { speed: 100, today }) },
  edits: { amp: { slot: 3, preset: 'Crunch', settings: null }, notes: { verse: 'Slowly' } },
  lastPlayed: today,
};
const settings = {
  ...DEFAULT_SETTINGS, focusSongId: record.songId, minutes: 30 as const, firstUsed: '2026-12-01',
  session: { day: today, minutes: 30 as const, items: [], position: 0 },
};
const written = writeBackup([record], settings, today);

test('what is written comes back equal, without the session', () => {
  expect(written.fileName).toBe('guitar-practice-2026-12-29.json');
  expect(readBackup(written.text)).toEqual({
    ok: true,
    madeOn: today,
    records: [record],
    settings: { focusSongId: record.songId, minutes: 30, clickVolume: 25, countIn: true, metronome: false },
  });
});

test('an amp that was never edited stays that way', () => {
  const plain = startRecord(testSong(), false);
  const result = readBackup(writeBackup([plain], settings, today).text);
  expect(result.ok && 'amp' in result.records[0]!.edits).toBe(false);
});

const changed = (change: (data: any) => void) => {
  const data = JSON.parse(written.text);
  change(data);
  return JSON.stringify(data);
};
test.each([
  ['nothing', ''],
  ['another JSON file', '{"name":"x"}'],
  ['a file cut short', written.text.slice(0, -40)],
  ['a speed that is text', changed((d) => (d.records[0].sections.verse.speed = 'fast'))],
  ['a day that is not one', changed((d) => (d.records[0].sections.verse.lastPracticed = 'soon'))],
])('refuses %s', (_, text) => {
  expect(readBackup(text)).toEqual({ ok: false, message: "This file isn't a practice backup, or it's damaged. Nothing was changed." });
});

test('says when a newer app made it', () => {
  expect(readBackup(changed((d) => (d.backupVersion = 2)))).toEqual({
    ok: false,
    message: 'This backup was made with a newer version of the app. Refresh the app and try again.',
  });
});

test('is due two weeks after the last one, or after first practicing', () => {
  const due = (firstUsed: string | null, lastBackup: string | null) => backupIsDue({ ...settings, firstUsed, lastBackup }, today);
  expect(due(null, null)).toBe(false);
  expect(due('2026-12-16', null)).toBe(false);
  expect(due('2026-12-15', null)).toBe(true);
  expect(due('2026-01-01', '2026-12-16')).toBe(false);
  expect(due('2026-01-01', '2026-12-15')).toBe(true);
});

test('holds nothing about the demo', () => {
  const demo = { ...record, songId: DEMO_ID };
  const result = readBackup(writeBackup([demo, record], { ...settings, focusSongId: DEMO_ID }, today).text);
  expect(result).toMatchObject({ ok: true, records: [record], settings: { focusSongId: null } });
  expect(result.ok && result.records).toHaveLength(1);
});
