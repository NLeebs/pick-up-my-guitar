import { expect, test } from 'vitest';
import { testSong } from '../pack/testSong';
import { needsSetup } from './TuningCheck';

test('asks to tune first, then only when strings or capo differ', () => {
  const song = testSong();
  const renamed = testSong({ tuning: { ...song.tuning, name: 'E standard' } });
  const lower = testSong({ tuning: { name: 'Drop D', strings: ['D2', ...song.tuning.strings.slice(1)] } });
  expect(needsSetup(song, null)).toBe(true);
  expect(needsSetup(song, renamed)).toBe(false);
  expect(needsSetup(song, lower)).toBe(true);
  expect(needsSetup(testSong({ capo: 2 }), song)).toBe(true);
});
