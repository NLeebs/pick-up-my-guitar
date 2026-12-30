import { expect, test } from 'vitest';
import { readChordText } from '../maker/chordText';
import { chordNames, directiveIn, readChordPro } from './chordPro';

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

test('reads a directive with a colon, a space or no value', () => {
  expect(['{title: La La }', ' { comment softly } ', '{soc}', '{ key : G }', 'la {x}', '{}', '{x'].map(directiveIn)).toEqual([
    { name: 'title', value: 'La La' }, { name: 'comment', value: 'softly' }, { name: 'soc', value: '' },
    { name: 'key', value: 'G' }, null, null, null,
  ]);
});

test('a broken line with a long run of spaces does not freeze the page', () => {
  const line = `{c${' '.repeat(1500)}x`;
  const from = performance.now();
  readChordPro(line);
  readChordText(line);
  expect(performance.now() - from).toBeLessThan(100);
});

test.each(['B♭', 'F♯m', 'CΔ', 'CΔ7', 'A7sus', 'C6/9', 'G(add9)', 'C7(#9)', 'Cm(maj7)', 'CMaj7', 'Ami7', 'A-', 'Bo', 'C7alt', 'B♭/D'])(
  '%s is named as a chord',
  (chord) => expect(chordNames(`[${chord}]la`)).toEqual([chord]),
);

test.each(['Chorus', 'Bridge', 'Coda', 'Ending', 'Fill', 'Break', 'A part', 'x2'])('%s is not', (word) => {
  expect(chordNames(`[${word}]la`)).toEqual([]);
});
