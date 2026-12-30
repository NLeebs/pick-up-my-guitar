import { expect, test } from 'vitest';
import { readChordText } from './chordText';

const parts = (text: string) => readChordText(text).parts;
const chordPro = (text: string) => parts(text)[0]?.chordPro;
const names = (text: string) => parts(text).map((part) => part.name);

test('chords land over the right words', () =>
  expect(chordPro('C      G\nla la  la')).toBe('[C]la la  [G]la'));

test('a chord past the end of the words is kept, after padding', () =>
  expect(chordPro('C        G\nla la')).toBe('[C]la la    [G]'));

test.each([
  ['Windows line endings', 'C      G\r\nla la  la'],
  ['non-breaking spaces', 'C      G\nla la  la'.replaceAll(' ', '\u00a0')],
  ['zero-width characters', '\u200bC      G\n\ufeffla la  la'],
])('%s make no difference', (_name, text) => expect(chordPro(text)).toBe('[C]la la  [G]la'));

test('tab characters move to the next 8-column stop', () =>
  expect(chordPro('C\tG\nla la la la')).toBe('[C]la la la[G] la'));

test('a chord line alone keeps its chords', () => {
  expect(chordPro('C   G  Am')).toBe('[C] [G] [Am]');
  expect(chordPro('C G\n\nla la')).toBe('[C] [G]\n\nla la');
});

test('words that happen to look like chords are still words', () =>
  expect(chordPro('Am I la la')).toBe('Am I la la'));

test.each(['F#m7b5', 'Bbmaj7', 'Dsus4', 'C/G', 'N.C.'])('%s is a chord', (chord) =>
  expect(chordPro(`${chord}\nla`)).toBe(`[${chord}]la`));

test('bar lines and repeats may sit in a chord line', () => {
  expect(chordPro('| C | G % - | x2')).toBe('| [C] | [G] % - | x2');
  expect(chordPro('| C   | G\n  la la la')).toBe('  [C]la la [G]la');
  expect(chordPro('C  G  x2\nla la')).toBe('[C]la [G]la x2');
});

test.each(['[Chorus]', 'Chorus:', '{start_of_chorus}', '{soc}', '[chorus]:'])('%s is a heading', (heading) =>
  expect(parts(`${heading}\n[C]la`)).toMatchObject([{ name: expect.stringMatching(/^chorus$/i), chordPro: '[C]la' }]));

test('words ending in a colon are not a heading', () =>
  expect(parts('La la said:\n[C]la')).toMatchObject([{ name: 'Part 1' }]));

test('chords on the same line as a heading belong to it', () =>
  expect(parts('[Intro] C G Am')).toMatchObject([{ name: 'Intro', chordPro: '[C] [G] [Am]' }]));

test('a chord in brackets on its own line is a chord', () => expect(chordPro('[C]\nla')).toBe('[C]\nla'));

test('numbered verses with the same chords become one name', () =>
  expect(names('[Verse 1]\n[C]la [G]la\n[Verse 2]\n[C]lo\n[G]lo')).toEqual(['Verse', 'Verse']));

test('numbered verses with different chords keep their own names', () =>
  expect(names('[Verse 1]\n[C]la\n[Verse 2]\n[G]la')).toEqual(['Verse 1', 'Verse 2']));

test('a verse that differs from two matching ones keeps its own name', () =>
  expect(names('[Verse 1]\n[C]la\n[Verse 2]\n[C]la\n[Verse 3]\n[G]la\n[Verse 4]\n[G]la')).toEqual([
    'Verse',
    'Verse',
    'Verse 3',
    'Verse 3',
  ]));

test('a repeated heading gives two parts', () =>
  expect(parts('[Chorus x2]\n[C]la')).toMatchObject([
    { name: 'Chorus', chordPro: '[C]la' },
    { name: 'Chorus', chordPro: '[C]la' },
  ]));

test('an empty heading after a full one repeats its words', () =>
  expect(parts('[Chorus]\n[C]la\n[Verse]\n[G]la\n[Chorus]').map((part) => part.chordPro)).toEqual([
    '[C]la',
    '[G]la',
    '[C]la',
  ]));

test('an empty heading with nothing to repeat is a blank part', () => {
  const [part] = parts('[Solo]');
  expect(part).toMatchObject({ name: 'Solo', kind: 'solo', difficulty: 3 });
  expect(part?.chordPro).toBeUndefined();
  expect(part?.lengthBars).toBeUndefined();
});

test('ChordPro details fill their fields', () => {
  const text = '{title: La La}\n{artist: Nobody}\n{key: G}\n{capo: 2}\n{tempo: 96}\n[C]la la';
  expect(readChordText(text)).toMatchObject({
    title: 'La La',
    artist: 'Nobody',
    key: 'G',
    capo: 2,
    tempo: 96,
    parts: [{ name: 'Part 1', chordPro: '[C]la la' }],
  });
});

test('details that make no sense are left out', () => {
  const read = readChordText('{title: }\n{capo: 40}\n{tempo: fast}');
  expect(read).not.toHaveProperty('title');
  expect(read).not.toHaveProperty('capo');
  expect(read).not.toHaveProperty('tempo');
});

test('text tab is left out, with a notice', () => {
  const tab = ['e|--3--0--|', 'B|--0--1--|', 'G|--0-----|', 'D|--0-----|', 'A|--2--3--|', 'E|--3-----|'].join('\n');
  const read = readChordText(`[Intro]\n${tab}\n[Verse]\n[C]la`);
  expect(read.notices).toEqual(['Skipped 6 lines of text tab. Add a tab file instead.']);
  expect(read.parts.map((part) => part.chordPro)).toEqual([undefined, '[C]la']);
});

test('text before any heading is Part 1, and empty text has no parts', () => {
  expect(names('la la\n[Verse]\nla')).toEqual(['Part 1', 'Verse']);
  expect(readChordText(' \n\n')).toEqual({ parts: [], notices: [] });
});

test('each line with words or chords is two bars', () =>
  expect(parts('[Verse]\nC G\nla la\n\nla la\nC G')).toMatchObject([{ lengthBars: 6 }]));

test.each([
  ['[C]la [G]la [Am]la', 1],
  ['[C]la [G]la [Am]la [F]la', 3],
  ['[C]la [G]la [Am]la [Em]la', 2],
  ['[C]la [G7]la', 2],
  ['[C]la [Bm]la', 3],
  ['[N.C.]la [C]la', 1],
])('%s has difficulty %i', (text, difficulty) => expect(parts(text)).toMatchObject([{ difficulty }]));

test('busy lines of text tab are left out too', () => {
  const read = readChordText('[Intro]\ne|-0-2-3-2-0-|\nB|-1-3-5-3-1-|\nG|---0---|\n[Verse]\n| C - | G - |\n| la - la |');
  expect(read.notices).toEqual(['Skipped 3 lines of text tab. Add a tab file instead.']);
  expect(read.parts[1]!.chordPro).toBe('| [C]la - l[G]a |');
});

test('brackets inside a chord name stay, and those around chords go', () => {
  expect(readChordText('G(add9) B♭ (C) (G(add9))').parts[0]!.chordPro).toBe('[G(add9)] [B♭] [C] [G(add9)]');
  expect(readChordText('(G(add9) D)').parts[0]!.chordPro).toBe('[G(add9)] [D]');
});
