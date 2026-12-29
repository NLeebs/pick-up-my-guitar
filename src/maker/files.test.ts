import { expect, test } from 'vitest';
import { kindOfFile, loadTab, PROBLEMS } from './files';

test.each([
  ['La La.ZIP', 'pack'],
  ['a.mp3', 'recording'],
  ['a.M4A', 'recording'],
  ['a.wav', 'recording'],
  ['a.m4p', 'locked'],
  ['a.gp5', 'tab'],
  ['a.mp3.gp', 'tab'],
  ['no extension', 'tab'],
])('%s is a %s', (name, kind) => expect(kindOfFile(name)).toBe(kind));

const bytes = (text: string) => new TextEncoder().encode(text);

test('a file that is not a tab is refused in plain words', () => {
  expect(() => loadTab(new Uint8Array())).toThrow(PROBLEMS.notATab);
  expect(() => loadTab(Uint8Array.from({ length: 500 }, (_, i) => (i * 31) % 256))).toThrow(PROBLEMS.notATab);
  expect(() => loadTab(bytes('la la la, just some words'))).toThrow(PROBLEMS.notATab);
  expect(() => loadTab(bytes('C  G\nla la'))).toThrow(PROBLEMS.notATab);
});

test('a tab without a six-string guitar is refused', () =>
  expect(() => loadTab(bytes('.\n\\track "Bass"\n\\staff {tabs}\n\\tuning (G2 D2 A1 E1)\n3.3.1'))).toThrow(
    PROBLEMS.noGuitar,
  ));

test('a tab comes with its guitar tracks and the bars as heard', () =>
  expect(loadTab(bytes('.\n\\track "G"\n\\staff {tabs}\n\\ro 3.3.1 | \\rc 2 3.3.1'))).toMatchObject({
    tracks: [{ index: 0, name: 'G' }],
    played: [{ barIndex: 0 }, { barIndex: 1 }, { barIndex: 0 }, { barIndex: 1 }],
  }));
