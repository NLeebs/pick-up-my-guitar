const CHORD =
  /^\(?[A-G][#b]?(?:maj|min|dim|aug|sus|add|m|M|\+|°|ø)?\d*(?:(?:maj|sus|add|no|[#b+-])\d+)*(?:\/[A-G][#b]?)?\)?$/;
export const NO_CHORD = /^N\.?C\.?$/i;

/** Counts "N.C.", for no chord, as one. */
export const isChord = (word: string) => CHORD.test(word) || NO_CHORD.test(word);

export type ChordLine =
  | { kind: 'line'; pieces: { chord: string | null; text: string }[] }
  | { kind: 'comment'; text: string }
  | { kind: 'blank' };

const DIRECTIVE = /^\s*\{\s*([a-z_]+)\s*(?:[:\s]\s*(.*?))?\s*\}\s*$/i;
const COMMENTS = ['comment', 'c', 'comment_italic', 'ci', 'comment_box', 'cb'];

export function readChordPro(text: string): ChordLine[] {
  return text.split(/\r\n?|\n/).flatMap((line): ChordLine[] => {
    if (!line.trim()) return text.trim() ? [{ kind: 'blank' }] : [];
    const directive = DIRECTIVE.exec(line);
    if (directive) {
      const isComment = COMMENTS.includes(directive[1]!.toLowerCase());
      return isComment ? [{ kind: 'comment', text: directive[2] ?? '' }] : [];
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
  return [...new Set(chords.filter((c): c is string => c !== null && CHORD.test(c)))];
}
