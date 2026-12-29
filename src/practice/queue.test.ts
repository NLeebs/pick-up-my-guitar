import { describe, expect, test } from 'vitest';
import type { Section, Song } from '../pack/schema';
import { testSong } from '../pack/testSong';
import { startProgress, type Progress } from './progress';
import { buildQueue, currentSession, type QueueItem, type QueueSong, type Session } from './queue';

const today = '2026-12-29';
const DROP_D = { name: 'Drop D', strings: ['D2', 'A2', 'D3', 'G3', 'B3', 'E4'] };

const solid = (due = '2027-02-01'): Progress => ({ ...startProgress('new'), state: 'solid', speed: 100, due });
const learning = (speed: number | null, extra: Partial<Progress> = {}): Progress => ({ ...startProgress('new'), state: 'learning', speed, ...extra });
const rusty = (lastPracticed: string | null = null): Progress => ({ ...startProgress('rusty'), lastPracticed });
const fresh = startProgress('new');

/** A song whose sections all have chords. */
function song(id: string, sections: Record<string, Progress>, extra: { lastPlayed?: string; song?: Partial<Song> } = {}): QueueSong {
  const ids = Object.keys(sections);
  return {
    song: testSong({
      id,
      tempo: 100,
      sections: ids.map((s): Section => ({
        id: s, name: s, kind: 'chords', difficulty: 1, notes: null, lesson: null, practiceOccurrence: null,
      })),
      playOrder: ids.map((sectionId) => ({ sectionId, bars: null, recording: null, chordPro: '[C]la', lengthBars: 2 })),
      learningOrder: ids,
      ...extra.song,
    }),
    sections,
    lastPlayed: extra.lastPlayed ?? null,
  };
}
const show = (items: QueueItem[]) => items.map((i) => (i.kind === 'section' ? `${i.songId}/${i.sectionId}` : `play ${i.songId}`));
const queue = (songs: QueueSong[], minutes: 10 | 20 | 30 = 20, focusSongId: string | null = 'f') =>
  show(buildQueue({ songs, focusSongId, minutes, today }));

const readyToPlay = song('p', { a: solid(), b: solid(), c: solid(), d: learning(90) });

test('picks a warm-up, the next focus section, the slowest section, then a play-through', () => {
  const songs = [
    song('f', { one: solid(), two: fresh, three: fresh }),
    song('w', { old: rusty(), slow: learning(45) }),
    readyToPlay,
  ];
  expect(queue(songs)).toEqual(['w/old', 'f/two', 'w/slow', 'play p']);
});

describe('warm-up', () => {
  const focus = song('f', { one: fresh });
  test('takes the longest overdue section first, then the rusty one left longest', () => {
    const songs = [
      focus,
      song('w', { recent: rusty('2026-12-28'), older: rusty('2026-12-01'), late: solid('2026-12-20'), later: solid('2026-12-28') }),
    ];
    expect(queue(songs, 30)).toEqual(['w/late', 'f/one', 'w/later', 'w/older', 'w/recent']);
  });

  test('passes over the next focus section when something else will do', () => {
    expect(queue([song('f', { one: rusty(), two: rusty() })], 10)).toEqual(['f/two', 'f/one']);
    expect(queue([song('f', { one: rusty() })], 10)).toEqual(['f/one']);
  });
});

test('the next focus section skips solid ones and those already clean today', () => {
  const songs = [song('f', { a: solid(), b: learning(100, { cleanDays: [today] }), c: fresh })];
  expect(queue(songs, 10)[0]).toBe('f/c');
});

test('the slowest section puts self-rated ones last, longest since practiced first', () => {
  const songs = [
    song('f', { one: fresh }),
    song('x', { a: learning(null, { lastPracticed: '2026-12-20' }), b: learning(null, { lastPracticed: '2026-12-10' }), c: learning(95) }),
  ];
  expect(queue(songs, 20)).toEqual(['f/one', 'x/c']);
  const onlySelfRated = [songs[0]!, song('x', { a: songs[1]!.sections.a!, b: songs[1]!.sections.b! })];
  expect(queue(onlySelfRated, 20)).toEqual(['f/one', 'x/b']);
});

describe('play-through', () => {
  const focus = song('f', { one: fresh });
  test('needs three quarters of the sections solid', () => {
    expect(queue([focus, song('p', { a: solid(), b: solid(), c: fresh })])).not.toContain('play p');
    expect(queue([focus, readyToPlay])).toContain('play p');
  });

  test('needs something to play along with', () => {
    const lessonOnly = song('p', { a: solid() }, {
      song: {
        playOrder: [],
        sections: [{ id: 'a', name: 'a', kind: 'riff', difficulty: 1, notes: null, lesson: { videoId: 'abcdefghijk', startSec: 0, endSec: null }, practiceOccurrence: null }],
      },
    });
    expect(queue([focus, lessonOnly])).toEqual(['f/one']);
  });

  test('takes a song never played first, then the one played longest ago', () => {
    const played = (id: string, lastPlayed?: string) => song(id, { a: solid() }, { lastPlayed });
    expect(queue([played('p', '2026-12-01'), played('q', '2026-11-01')])).toEqual(['play q']);
    expect(queue([played('p', '2026-12-01'), played('q')])).toEqual(['play q']);
  });

  test('ends a 10-minute session after the next focus section', () => {
    expect(queue([focus, song('w', { old: rusty() }), readyToPlay], 10)).toEqual(['f/one', 'play p']);
    expect(queue([focus, song('w', { old: rusty() })], 10)).toEqual(['w/old', 'f/one']);
  });
});

test('fills up with more of the focus song, then more warm-ups, and never repeats', () => {
  const songs = [song('f', { one: fresh, two: fresh }), song('w', { a: rusty('2026-12-01'), b: rusty('2026-12-02'), c: rusty('2026-12-03') })];
  expect(queue(songs, 30)).toEqual(['w/a', 'f/one', 'f/two', 'w/b', 'w/c']);
});

test('works without a focus song, and with no songs', () => {
  expect(queue([song('w', { a: rusty() })], 20, null)).toEqual(['w/a']);
  expect(queue([], 20)).toEqual([]);
});

test('brings sections in the same tuning together, whatever the tuning is called', () => {
  const songs = [
    song('f', { one: fresh, two: fresh }),
    song('d', { a: rusty(), slow: learning(40) }, { song: { tuning: DROP_D } }),
    song('e', { b: rusty('2026-12-28') }, { song: { tuning: { ...DROP_D, name: 'Low D' } } }),
  ];
  expect(queue(songs, 30)).toEqual(['d/a', 'd/slow', 'e/b', 'f/one', 'f/two']);
});

describe('the saved session', () => {
  const songs = [song('f', { one: fresh, two: fresh, three: fresh })];
  const input = { songs, focusSongId: 'f', minutes: 20 as const, today };
  const item = (sectionId: string, songId = 'f'): QueueItem => ({ kind: 'section', songId, sectionId });
  const saved: Session = { day: today, minutes: 20, items: [item('three'), item('gone'), item('two'), item('x', 'gone')], position: 2 };

  test('keeps its place, without sections and songs that are gone', () => {
    expect(currentSession(saved, input)).toEqual({ ...saved, items: [item('three'), item('two')], position: 1 });
  });

  test('moves to the next item when the current one is gone', () => {
    const session = currentSession({ ...saved, position: 1 }, input);
    expect(session.items[session.position]).toEqual(item('two'));
  });

  test.each([
    ['another day', { ...saved, day: '2026-12-28' }],
    ['another length', { ...saved, minutes: 10 as const }],
    ['a finished one', { ...saved, position: 4 }],
    ['one with nothing left', { ...saved, items: [item('three'), item('gone')], position: 1 }],
    ['none', null],
  ])('%s gives a new one', (_, old) => {
    const session = currentSession(old, input);
    expect(session).toEqual({ day: today, minutes: 20, items: buildQueue(input), position: 0 });
  });
});
