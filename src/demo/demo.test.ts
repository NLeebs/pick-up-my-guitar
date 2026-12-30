import { expect, test } from 'vitest';
import { buildQueue } from '../practice/queue';
import { bluesPack } from './blues';
import { DEMO_ID, demoRecord, isDemo } from './demo';

const today = '2026-12-30';
const { song } = bluesPack();
const record = demoRecord(today);

test('only the demo counts as the demo', () => {
  expect(isDemo(song.id)).toBe(true);
  expect(isDemo('11111111-1111-4111-8111-111111111111')).toBe(false);
});

test('starts partway through learning, with nothing dated later than today', () => {
  expect(record.songId).toBe(DEMO_ID);
  expect(Object.keys(record.sections)).toEqual(song.learningOrder);
  expect(Object.values(record.sections).map((s) => [s.state, s.speed, s.due])).toEqual([
    ['solid', 100, today],
    ['rusty', 70, null],
    ['learning', 75, null],
    ['learning', 60, null],
    ['new', null, null],
  ]);
  for (const { lastPracticed } of Object.values(record.sections)) expect((lastPracticed ?? '') < today).toBe(true);
});

test('fills a 20-minute session, starting with a review', () => {
  const songs = [{ song, sections: record.sections, lastPlayed: null }];
  const items = buildQueue({ songs, focusSongId: song.id, minutes: 20, today });
  expect(items.map((item) => item.kind === 'section' && item.sectionId)).toEqual(['shuffle', 'move', 'solo-1', 'turnaround']);
});
