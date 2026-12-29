import * as alphaTab from '@coderline/alphatab';
import { expect, test } from 'vitest';
import { TUNINGS, tuningOf } from './tuning';

const track = (tex: string) => alphaTab.importer.ScoreLoader.loadAlphaTex(tex).tracks[0]!;
const tuned = (strings: string) => track(`\\track "G"\n\\staff {tabs}\n\\tuning (${strings})\n3.3.4 3.3.4 3.3.4 3.3.4`);

test('a standard-tuned track is Standard, low to high', () =>
  expect(tuningOf(tuned('E4 B3 G3 D3 A2 E2'))).toEqual({
    name: 'Standard',
    strings: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'],
  }));

test('a low D is Drop D', () => expect(tuningOf(tuned('E4 B3 G3 D3 A2 D2'))?.name).toBe('Drop D'));

test('an unlisted tuning is named by its notes', () =>
  expect(tuningOf(tuned('E4 C4 G3 C3 G2 C2'))).toEqual({
    name: 'C2 G2 C3 G3 C4 E4',
    strings: ['C2', 'G2', 'C3', 'G3', 'C4', 'E4'],
  }));

test('a bass or drum track has no guitar tuning', () => {
  expect(tuningOf(tuned('G2 D2 A1 E1'))).toBeNull();
  const drums = track('\\track "D"\n3.3.4 3.3.4 3.3.4 3.3.4');
  for (const staff of drums.staves) staff.isPercussion = true;
  expect(tuningOf(drums)).toBeNull();
});

test('every named tuning is found by its own notes', () => {
  for (const tuning of TUNINGS) {
    expect(tuningOf(tuned([...tuning.strings].reverse().join(' ')))).toEqual(tuning);
  }
});
