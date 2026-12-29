import { expect, test } from 'vitest';
import { chordNames, readChordPro } from './chordPro';

const line = (...pieces: [string | null, string][]) => ({ kind: 'line', pieces: pieces.map(([chord, text]) => ({ chord, text })) });

test('splits a line where its chords are', () => {
  expect(readChordPro('[C]la la  [G]la')).toEqual([line(['C', 'la la  '], ['G', 'la'])]);
  expect(readChordPro('Oh [C]la')).toEqual([line([null, 'Oh '], ['C', 'la'])]);
  expect(readChordPro('la la')).toEqual([line([null, 'la la'])]);
  expect(readChordPro('[C] [G]')).toEqual([line(['C', ' '], ['G', ''])]);
});

test('keeps blank lines and comments, and leaves other directives out', () => {
  expect(readChordPro('{title: La}\n[C]la\n\n{comment: softly}\n{c:again}\n{soc}')).toEqual([
    line(['C', 'la']), { kind: 'blank' }, { kind: 'comment', text: 'softly' }, { kind: 'comment', text: 'again' },
  ]);
});

test('an unclosed bracket is words', () => {
  expect(readChordPro('la [C la')).toEqual([line([null, 'la [C la'])]);
});

test('works with Windows line endings', () => {
  expect(readChordPro('[C]la\r\n[G]la')).toEqual([line(['C', 'la']), line(['G', 'la'])]);
});

test('names each different chord once, in the order played', () => {
  expect(chordNames('[G]la [C]la\n[N.C.]la [G]la [Riff] [F#m7b5]')).toEqual(['G', 'C', 'F#m7b5']);
});
