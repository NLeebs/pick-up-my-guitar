const CHORD =
  /^\(?[A-G][#b♯♭]?(?:[Mm]aj|[Mm]in|dim|aug|sus|add|ma|mi|m|M|[+°øΔ-])?\d*(?:\(?(?:[Mm]aj|ma|M|sus|add|no|[#b♯♭+-])\d+\)?|sus|alt)*(?:\/9)?(?:\/[A-G][#b♯♭]?)?\)?$/;
/** "Bo" is B diminished, but only in brackets: "Do" and "Go" are words too. */
const DIMINISHED = /^[A-G][#b♯♭]?o7?$/;
export const NO_CHORD = /^N\.?C\.?$/i;

/** Counts "N.C.", for no chord, as one. */
export const isChord = (word: string) => CHORD.test(word) || NO_CHORD.test(word);

export type ChordLine =
  | { kind: 'line'; pieces: { chord: string | null; text: string }[] }
  | { kind: 'comment'; text: string }
  | { kind: 'blank' };

const COMMENTS = ['comment', 'c', 'comment_italic', 'ci', 'comment_box', 'cb'];

/** Reads "{name: value}". Trimmed in steps, because one pattern for it all is very slow on long runs of spaces. */
export function directiveIn(line: string): { name: string; value: string } | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return null;
  const inside = trimmed.slice(1, -1).trim();
  const name = /^[a-z_]+/i.exec(inside)?.[0];
  const rest = inside.slice(name?.length ?? 0);
  if (!name || (rest && !/^[:\s]/.test(rest))) return null;
  return { name: name.toLowerCase(), value: rest.trimStart().replace(/^:/, '').trim() };
}

export function readChordPro(text: string): ChordLine[] {
  return text.split(/\r\n?|\n/).flatMap((line): ChordLine[] => {
    if (!line.trim()) return text.trim() ? [{ kind: 'blank' }] : [];
    const directive = directiveIn(line);
    if (directive) {
      const isComment = COMMENTS.includes(directive.name);
      return isComment ? [{ kind: 'comment', text: directive.value }] : [];
    }
    // Splitting on a group gives: words, chord, words, chord, words...
    const [before, ...rest] = line.split(/\[([^\]]+)\]/);
    const pieces: { chord: string | null; text: string }[] = before ? [{ chord: null, text: before }] : [];
    for (let i = 0; i < rest.length; i += 2) pieces.push({ chord: rest[i]!, text: rest[i + 1]! });
    return [{ kind: 'line', pieces }];
  });
}

/** Each different chord, in the order first played. */
export function chordNames(text: string): string[] {
  const chords = readChordPro(text).flatMap((line) => (line.kind === 'line' ? line.pieces.map((p) => p.chord) : []));
  return [...new Set(chords.filter((c): c is string => c !== null && (CHORD.test(c) || DIMINISHED.test(c))))];
}
