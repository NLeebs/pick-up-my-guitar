import { describe, expect, test } from 'vitest';
import { isDue, rate, setState, startProgress, workingSpeed, type Progress, type Rating } from './progress';

const today = '2026-12-29';
const tomorrow = '2026-12-30';
const at = (changes: Partial<Progress>): Progress => ({ ...startProgress('new'), state: 'learning', ...changes });
const rateAll = (start: Progress, ratings: Rating[]) =>
  ratings.reduce((p, rating) => rate(p, rating, { speed: workingSpeed(p), today }), start);

test('starts new sections at 60%, rusty ones at 70% and solid ones at full speed', () => {
  expect(workingSpeed(startProgress('new'))).toBe(60);
  expect(workingSpeed(startProgress('rusty'))).toBe(70);
  expect(workingSpeed(at({ state: 'solid' }))).toBe(100);
});

describe('speed', () => {
  test('Clean raises it by 5, to no more than 100', () => {
    expect(rate(startProgress('new'), 'clean', { speed: 60, today }).speed).toBe(65);
    expect(rate(at({}), 'clean', { speed: 98, today }).speed).toBe(100);
    expect(rate(at({}), 'clean', { speed: 100, today }).speed).toBe(100);
  });

  test('Nearly keeps the speed that was played, even one set by hand', () => {
    expect(rate(at({ speed: 60 }), 'nearly', { speed: 75, today }).speed).toBe(75);
    expect(rate(at({ speed: 60 }), 'clean', { speed: 75, today }).speed).toBe(80);
  });

  test('two Not yets in a row lower it by 10, then the count starts again', () => {
    expect(rateAll(at({ speed: 80 }), ['not-yet']).speed).toBe(80);
    expect(rateAll(at({ speed: 80 }), ['not-yet', 'not-yet']).speed).toBe(70);
    expect(rateAll(at({ speed: 80 }), ['not-yet', 'not-yet', 'not-yet']).speed).toBe(70);
    expect(rateAll(at({ speed: 80 }), ['not-yet', 'not-yet', 'not-yet', 'not-yet']).speed).toBe(60);
  });

  test('another answer between them resets the count', () => {
    expect(rateAll(at({ speed: 80 }), ['not-yet', 'nearly', 'not-yet']).speed).toBe(80);
    expect(rateAll(at({ speed: 80 }), ['not-yet', 'clean', 'not-yet']).speed).toBe(85);
  });

  test('never drops under 40', () => {
    expect(rateAll(at({ speed: 45 }), ['not-yet', 'not-yet']).speed).toBe(40);
  });
});

describe('state', () => {
  test('a new section becomes learning, and a rusty one stays rusty', () => {
    expect(rate(startProgress('new'), 'not-yet', { speed: 60, today })).toMatchObject({ state: 'learning', lastPracticed: today });
    expect(rate(startProgress('rusty'), 'clean', { speed: 80, today }).state).toBe('rusty');
  });

  test.each(['learning', 'rusty'] as const)('a %s section is solid after Clean at 100%% on two days', (state) => {
    let p = at({ state, speed: 100 });
    p = rate(p, 'clean', { speed: 100, today });
    p = rate(p, 'clean', { speed: 100, today });
    expect(p.state).toBe(state);
    p = rate(p, 'clean', { speed: 100, today: tomorrow });
    expect(p).toMatchObject({ state: 'solid', due: '2027-01-02', reviewStep: 0 });
  });

  test('Clean at 95% does not count as a clean day', () => {
    const p = rate(at({ speed: 95 }), 'clean', { speed: 95, today });
    expect(p.cleanDays).toEqual([]);
    expect(rate(p, 'clean', { speed: 100, today: tomorrow }).state).toBe('learning');
  });

  test('a self-rated section needs Clean on two days, and has no speed', () => {
    let p = rate(startProgress('new'), 'clean', { speed: null, today });
    expect(p).toMatchObject({ state: 'learning', speed: null });
    p = rate(p, 'not-yet', { speed: null, today });
    p = rate(p, 'not-yet', { speed: null, today });
    expect(p.speed).toBeNull();
    expect(rate(p, 'clean', { speed: null, today: tomorrow })).toMatchObject({ state: 'solid', speed: null });
  });
});

describe('reviews', () => {
  const solid = at({ state: 'solid', speed: 100, due: today });

  test('come back after 3, 7, 14, then 30 days, counted from the day they were done', () => {
    let p = solid;
    const gaps = [];
    for (const day of ['2027-01-05', '2027-02-01', '2027-03-01', '2027-05-01']) {
      p = rate(p, 'clean', { speed: 100, today: day });
      gaps.push(p.due);
    }
    expect(gaps).toEqual(['2027-01-12', '2027-02-15', '2027-03-31', '2027-05-31']);
  });

  test('Clean before it is due, or below full speed, only records the day', () => {
    const early = { ...solid, due: tomorrow };
    expect(rate(early, 'clean', { speed: 100, today })).toEqual({ ...early, lastPracticed: today });
    expect(rate(solid, 'clean', { speed: 90, today })).toEqual({ ...solid, lastPracticed: today });
  });

  test('a self-rated review moves on too', () => {
    expect(rate({ ...solid, speed: null }, 'clean', { speed: null, today }).due).toBe('2027-01-05');
  });

  test.each([['nearly', today], ['not-yet', today], ['nearly', tomorrow]] as const)('%s makes it rusty (due %s)', (rating, due) => {
    const p = rate({ ...solid, due, cleanDays: ['2026-12-01', '2026-12-02'], reviewStep: 2 }, rating, { speed: 100, today });
    expect(p).toMatchObject({ state: 'rusty', speed: 70, cleanDays: [], due: null, reviewStep: 0, misses: 0 });
  });

  test('is due on its day and after, and only when solid', () => {
    expect(isDue(solid, today)).toBe(true);
    expect(isDue(solid, '2027-02-01')).toBe(true);
    expect(isDue({ ...solid, due: tomorrow }, today)).toBe(false);
    expect(isDue(startProgress('rusty'), today)).toBe(false);
  });
});

test('a state can be set by hand', () => {
  const p = at({ speed: 85, cleanDays: [today], due: today, misses: 1, lastPracticed: today });
  expect(setState(p, 'new', today)).toEqual(startProgress('new'));
  expect(setState(p, 'rusty', today)).toMatchObject({ state: 'rusty', speed: 70, cleanDays: [], due: null, lastPracticed: today });
  expect(setState(p, 'solid', today)).toMatchObject({ state: 'solid', due: '2027-01-01', reviewStep: 0 });
  expect(setState(p, 'learning', today)).toMatchObject({ state: 'learning', speed: 85, due: null });
});

test('setting a self-rated section rusty gives no harm to its later rating', () => {
  const p = rate(setState(startProgress('new'), 'rusty', today), 'nearly', { speed: null, today });
  expect(p).toMatchObject({ state: 'rusty', speed: null });
});

test('a section set solid by hand is played at full speed, so Clean clears its review', () => {
  const p = setState(at({ speed: 65 }), 'solid', '2026-12-26');
  expect(isDue(p, today)).toBe(true);
  expect(workingSpeed(p)).toBe(100);
  expect(isDue(rate(p, 'clean', { speed: workingSpeed(p), today }), today)).toBe(false);
});

test('becoming rusty never makes a section faster', () => {
  expect(setState(at({ speed: 45 }), 'rusty', today).speed).toBe(45);
  expect(setState(startProgress('new'), 'rusty', today).speed).toBe(60);
  expect(setState(at({ state: 'solid', speed: 45 }), 'rusty', today).speed).toBe(70);
  expect(rate(at({ state: 'solid', speed: 100, due: today }), 'not-yet', { speed: 50, today }).speed).toBe(50);
});
