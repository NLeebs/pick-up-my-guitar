import { expect, test } from 'vitest';
import { homeScreenTip, isAppleTouch } from './homeScreen';

test.each([
  ['MacIntel', 5, true],
  ['iPad', 5, true],
  ['iPhone', 5, true],
  ['MacIntel', 0, false],
  ['Win32', 10, false],
  ['Linux armv8l', 5, false],
])('%s with %i touch points: %s', (platform, maxTouchPoints, expected) => {
  expect(isAppleTouch({ platform, maxTouchPoints })).toBe(expected);
});

const safari = { appleTouch: true, standalone: false, ownSongs: 0, hasDemo: false, hiddenOn: null, today: '2027-01-20' };

test('suggests the home screen before the first song, and in other words after it', () => {
  expect(homeScreenTip(safari)).toBe('before-songs');
  expect(homeScreenTip({ ...safari, ownSongs: 1 })).toBe('with-songs');
  expect(homeScreenTip({ ...safari, ownSongs: 1, hasDemo: true })).toBe('with-songs');
});

test('suggests nothing on the home screen, on other devices, or to someone trying the demo', () => {
  expect(homeScreenTip({ ...safari, standalone: true })).toBeNull();
  expect(homeScreenTip({ ...safari, appleTouch: false })).toBeNull();
  expect(homeScreenTip({ ...safari, hasDemo: true })).toBeNull();
});

test('stays hidden for 14 days after Not now', () => {
  expect(homeScreenTip({ ...safari, hiddenOn: '2027-01-20' })).toBeNull();
  expect(homeScreenTip({ ...safari, hiddenOn: '2027-01-07' })).toBeNull();
  expect(homeScreenTip({ ...safari, hiddenOn: '2027-01-06' })).toBe('before-songs');
});
