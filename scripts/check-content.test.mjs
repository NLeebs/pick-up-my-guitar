import { expect, test } from 'vitest';
import { findForbidden } from './check-content.mjs';

test('refuses packs, tabs, chord files and audio anywhere, in any letter case', () => {
  const bad = ['dammit.gp5', 'notes/Solo.GPX', 'a.gp', 'b.gp3', 'c.gp4', 'd.musicxml', 'e.mxl', 'f.capx', 'g.tef',
    'h.alphatex', 'i.mp3', 'j.M4A', 'k.wav', 'l.flac', 'm.aac', 'n.ogg', 'o.aiff', 'p.zip', 'q.cho', 'r.chopro',
    's.chordpro', 't.xml', 'u.mid', 'x/song.json'];
  expect(findForbidden(bad)).toEqual(bad);
});
test('refuses the less common audio and tab types too', () => {
  const bad = ['a.opus', 'b.wma', 'c.mp4', 'd.caf', 'e.ptb', 'f.tab', 'g.m4p', 'h.M4B'];
  expect(findForbidden(bad)).toEqual(bad);
});
test('allows code and the demo folder', () => {
  expect(findForbidden(['src/App.tsx', 'package.json', 'public/demo/blues.zip'])).toEqual([]);
});
test('a folder that only looks like the demo folder is refused', () => {
  expect(findForbidden(['src/public/demo/x.gp'])).toEqual(['src/public/demo/x.gp']);
});
