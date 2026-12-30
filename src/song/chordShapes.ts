import type { Song } from '../pack/schema';
import { TUNINGS } from '../tab/tuning';

/** Frets are counted from the nut, low string first; null is unplayed. `baseFret` is the first fret drawn. */
export type Shape = Song['chordShapes'][number];
type Frets = Shape['frets'];

const PITCH: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

const pitchOf = (name: string) => (PITCH[name[0]!]! + (name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0) + 12) % 12;

/** "E2" is 40. */
export function midiOf(note: string): number {
  const [, letter, sign, octave] = /^([A-G])([#b]?)(\d)$/.exec(note)!;
  return PITCH[letter!]! + (sign === '#' ? 1 : sign === 'b' ? -1 : 0) + (Number(octave) + 1) * 12;
}

const STANDARD = TUNINGS[0]!.strings.map(midiOf);

const frets = (text: string): Frets => text.split(' ').map((f) => (f === 'x' ? null : Number(f)));

/** Keyed by the root's pitch, then the quality. */
const OPEN: Record<string, string> = {
  C: 'x 3 2 0 1 0', Cmaj7: 'x 3 2 0 0 0', C7: 'x 3 2 3 1 0', Cadd9: 'x 3 2 0 3 0',
  D: 'x x 0 2 3 2', Dm: 'x x 0 2 3 1', D7: 'x x 0 2 1 2', Dm7: 'x x 0 2 1 1', Dmaj7: 'x x 0 2 2 2',
  Dsus2: 'x x 0 2 3 0', Dsus4: 'x x 0 2 3 3', D6: 'x x 0 2 0 2', D5: 'x x 0 2 3 x',
  G: '3 2 0 0 0 3', G7: '3 2 0 0 0 1', Gmaj7: '3 2 0 0 0 2', G6: '3 2 0 0 0 0', Gadd9: '3 2 0 2 0 3', Gsus4: '3 3 0 0 1 3',
  Absus2: 'x x 6 8 9 6', Fmaj7: 'x x 3 2 1 0', B7: 'x 2 1 2 0 2',
};

const SLASH: Record<string, string> = {
  'G/B': 'x 2 0 0 3 3', 'D/F#': '2 0 0 2 3 2', 'C/G': '3 3 2 0 1 0', 'Am/G': '3 0 2 2 1 0', 'C/B': 'x 2 2 0 1 0',
};

/** Moved up the neck from open E, with the root on the lowest string. */
const E_SHAPES: Record<string, string> = {
  '': '0 2 2 1 0 0', m: '0 2 2 0 0 0', '7': '0 2 0 1 0 0', m7: '0 2 0 0 0 0', maj7: '0 2 1 1 0 0', sus4: '0 2 2 2 0 0',
  '5': '0 2 2 x x x', '6': '0 2 2 1 2 0', dim: '0 1 2 0 x x', m7b5: '0 1 0 0 x x', add9: '0 2 2 1 0 2',
};
/** Moved up the neck from open A. */
const A_SHAPES: Record<string, string> = {
  '': 'x 0 2 2 2 0', m: 'x 0 2 2 1 0', '7': 'x 0 2 0 2 0', m7: 'x 0 2 0 1 0', maj7: 'x 0 2 1 2 0', sus2: 'x 0 2 2 0 0',
  sus4: 'x 0 2 2 3 0', '5': 'x 0 2 2 x x', '6': 'x 0 2 2 2 2', dim: 'x 0 1 2 1 x', m7b5: 'x 0 1 0 1 x', add9: 'x 0 2 4 2 0',
};

const QUALITIES: Record<string, string> = {
  maj: '', Maj: '', ma: '', M: '', min: 'm', Min: 'm', mi: 'm', '-': 'm', min7: 'm7', Min7: 'm7', mi7: 'm7', '-7': 'm7', M7: 'maj7', Maj7: 'maj7', ma7: 'maj7', 'Δ': 'maj7', 'Δ7': 'maj7',
  sus: 'sus4', '°': 'dim', o: 'dim', 'ø': 'm7b5', 'ø7': 'm7b5', min7b5: 'm7b5', maj6: '6', add2: 'add9',
};

interface ChordName {
  root: number;
  quality: string;
  bass: number | null;
}

function readName(name: string): ChordName | null {
  const plain = name.trim().replace(/^\((.*)\)$/, '$1').replaceAll('♯', '#').replaceAll('♭', 'b');
  const match = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(plain);
  if (!match) return null;
  // "G(add9)" is the same as "Gadd9".
  const written = match[2]!.replace(/[()]/g, '');
  const quality = QUALITIES[written] ?? written;
  return { root: pitchOf(match[1]!), quality, bass: match[3] ? pitchOf(match[3]) : null };
}

const keyOf = ({ root, quality, bass }: ChordName) => `${root} ${quality} ${bass}`;
const table = (shapes: Record<string, string>) =>
  new Map(Object.entries(shapes).map(([name, text]) => [keyOf(readName(name)!), frets(text)]));
const FIXED = new Map([...table(OPEN), ...table(SLASH)]);

function movable(shapes: Record<string, string>, root: number, openString: number, quality: string) {
  const shape = shapes[quality];
  if (shape === undefined) return null;
  const at = (root - openString + 12) % 12;
  return { at, frets: frets(shape).map((f) => (f === null ? null : f + at)) };
}

function builtIn(name: ChordName): Frets | null {
  const fixed = FIXED.get(keyOf(name));
  if (fixed || name.bass !== null) return fixed ?? null;
  const choices = [movable(E_SHAPES, name.root, PITCH.E!, name.quality), movable(A_SHAPES, name.root, PITCH.A!, name.quality)];
  return choices.filter((c) => c !== null).sort((a, b) => a.at - b.at)[0]?.frets ?? null;
}

/** The nut, unless the shape is too far up the neck to show from there. */
export function baseFretOf(shape: Frets): number {
  const pressed = shape.filter((f) => f !== null && f > 0) as number[];
  return pressed.length === 0 || Math.max(...pressed) <= 4 ? 1 : Math.min(...pressed);
}

/** Six typed frets, low string first, where "x" is unplayed. Null until every one makes sense. */
export function readShape(name: string, typed: string[]): Shape | null {
  const texts = typed.map((text) => text.trim().toLowerCase());
  const all = texts.every((text) => text === 'x' || (/^\d{1,2}$/.test(text) && Number(text) <= 24));
  if (!all || texts.every((text) => text === 'x')) return null;
  const read = texts.map((text) => (text === 'x' ? null : Number(text)));
  return { name, frets: read, baseFret: baseFretOf(read) };
}

/** The pack's own fingering, or a common one. Null when there is none that is right for this tuning. */
export function shapeFor(name: string, song: Pick<Song, 'tuning' | 'chordShapes'>): Shape | null {
  const own = song.chordShapes.find((shape) => shape.name === name);
  if (own) return own;
  const read = readName(name);
  const found = read && builtIn(read);
  if (!found) return null;
  // Every string it uses must be tuned the same distance from standard, or the notes would be wrong.
  const distances = new Set(
    song.tuning.strings.flatMap((note, i) => (found[i] === null ? [] : [midiOf(note) - STANDARD[i]!])),
  );
  return distances.size === 1 ? { name, frets: found, baseFret: baseFretOf(found) } : null;
}
