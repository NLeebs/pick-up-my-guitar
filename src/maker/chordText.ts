import type { Section } from '../pack/schema';
import { UNKNOWN_DIFFICULTY, type Material } from './draft';

type Part = Material['parts'][number];

const CHORD =
  /^\(?[A-G][#b]?(?:maj|min|dim|aug|sus|add|m|M|\+|°|ø)?\d*(?:(?:maj|sus|add|no|[#b+-])\d+)*(?:\/[A-G][#b]?)?\)?$/;
const NO_CHORD = /^N\.?C\.?$/i;
const FILLER = /^(?:[|%:\-]+|\(?x\d+\)?|\(?\d+x\)?)$/i;
const REPEAT = /^\(?(?:x\d+|\d+x)\)?$/i;

const PART_WORDS =
  'intro|verse|pre-?chorus|chorus|bridge|solo|outro|interlude|instrumental|refrain|hook|riff|break|breakdown|coda|ending|tag|part|section|lead|turnaround|vamp|fill';
/** Only these count as a heading with a colon, because lines of words can end in one too. */
const COLON_HEADING = new RegExp(`^((?:(?:final|last|guitar|main|post|half)[ -])?(?:${PART_WORDS})(?: ?\\d+| [A-Z])?(?: ?\\(?(?:x\\d+|\\d+x)\\)?)?) ?:$`, 'i');

const OPEN_CHORDS = new Set('C A G E D Am Em Dm'.split(' '));
const EASY_CHORDS = new Set([
  ...OPEN_CHORDS,
  ...'A7 B7 C7 D7 E7 G7 Cadd9 Dsus2 Dsus4 Asus2 Asus4 Em7 Am7 Fmaj7'.split(' '),
]);

const isChord = (word: string) => CHORD.test(word) || NO_CHORD.test(word);
const bare = (chord: string) => chord.replace(/^\(|\)$/g, '');

interface Word {
  text: string;
  column: number;
}

const wordsOf = (line: string): Word[] =>
  [...line.matchAll(/\S+/g)].map((match) => ({ text: match[0], column: match.index }));

function isChordLine(line: string): boolean {
  const words = wordsOf(line);
  return words.some((w) => isChord(w.text)) && words.every((w) => isChord(w.text) || FILLER.test(w.text));
}

/** A line such as "e|--3--0--|" or "B|-1-3-|". */
function isTextTab(line: string): boolean {
  const onlyTabMarks = /^\s*(?:[A-Ga-g][#b]?\d?\s*)?[|:\]]?[-–0-9hpbrstvPMx~^*.=<>()/\\|:\s]+$/.test(line);
  if (!onlyTabMarks || !/[|\d]/.test(line) || isChordLine(line)) return false;
  return /--/.test(line) || /^\s*[A-Ga-g][#b]?\d?\s*[|:].*(?:-\d|\d-)/.test(line);
}

/** Pasted text has odd spaces and tab characters, and a chord's place is counted in columns. */
function cleanLines(text: string): string[] {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[\u200b-\u200d\u2060\ufeff]/g, '')
    .replace(/[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/g, ' ')
    .split('\n')
    .map((line) => {
      let out = '';
      for (const char of line) out += char === '\t' ? ' '.repeat(8 - (out.length % 8)) : char;
      return out.trimEnd();
    });
}

function chordsAlone(line: string): string {
  return wordsOf(line)
    .map((w) => (isChord(w.text) ? `[${bare(w.text)}]` : w.text))
    .join(' ');
}

function chordsOver(chordLine: string, words: string): string {
  const chords = wordsOf(chordLine);
  let out = '';
  let done = 0;
  for (const { text, column } of chords.filter((w) => isChord(w.text))) {
    out += words.slice(done, column).padEnd(column - done) + `[${bare(text)}]`;
    done = column;
  }
  out += words.slice(done);
  const repeat = chords.find((w) => REPEAT.test(w.text));
  return repeat ? `${out} ${repeat.text}` : out;
}

interface Heading {
  name: string;
  times: number;
}

function heading(text: string): Heading | null {
  const label = text.trim();
  const repeat = /\s*\(?(?:x\s?(\d+)|(\d+)\s?x)\)?\s*$/i.exec(label);
  const name = (repeat ? label.slice(0, repeat.index) : label).trim();
  if (!name) return null;
  return { name, times: Math.min(Math.max(Number(repeat?.[1] ?? repeat?.[2] ?? 1), 1), 20) };
}

/** A heading line, and any chords written after it on the same line. */
function readHeading(line: string): (Heading & { rest: string }) | null {
  const bracketed = /^\s*\[([^\]]+)\]\s*:?\s*(.*)$/.exec(line);
  if (bracketed && !isChord(bracketed[1]!.trim())) {
    const rest = bracketed[2]!;
    const repeats = REPEAT.test(rest);
    const found = heading(repeats ? `${bracketed[1]} ${rest}` : bracketed[1]!);
    if (found && (!rest || repeats || isChordLine(rest))) return { ...found, rest: repeats ? '' : rest };
  }
  const colon = /^\s*([^:]+:)\s*(.*)$/.exec(line);
  if (colon && COLON_HEADING.test(colon[1]!) && (!colon[2] || isChordLine(colon[2]))) {
    const found = heading(colon[1]!.replace(/\s*:$/, ''));
    if (found) return { ...found, rest: colon[2]! };
  }
  return null;
}

const SHORT_NAMES: Record<string, string> = {
  soc: 'chorus', sov: 'verse', sob: 'bridge', eoc: 'end', eov: 'end', eob: 'end', sot: 'tab', eot: 'end',
};

type Directive =
  | { type: 'heading'; heading: Heading }
  | { type: 'field'; name: string; value: string }
  | { type: 'end' | 'tab' | 'comment' | 'ignored' };

function readDirective(line: string): Directive | null {
  const match = /^\s*\{\s*([a-z_]+)\s*(?:[:\s]\s*(.*?))?\s*\}$/i.exec(line);
  if (!match) return null;
  let name = match[1]!.toLowerCase();
  let value = match[2] ?? '';
  if (name === 'meta') [, name, value] = /^(\S+)\s*(.*)$/.exec(value) ?? ['', 'meta', ''];

  const start = SHORT_NAMES[name] ?? /^start_of_(.+)$/.exec(name)?.[1] ?? (name === 'chorus' ? name : null);
  if (name.startsWith('end_of_') || start === 'end') return { type: 'end' };
  if (start === 'tab') return { type: 'tab' };
  if (start) {
    const label = /label\s*=\s*"([^"]*)"/.exec(value)?.[1] ?? value;
    const fallback = { name: start[0]!.toUpperCase() + start.slice(1).replaceAll('_', ' '), times: 1 };
    return { type: 'heading', heading: heading(label) ?? fallback };
  }
  if (['comment', 'c', 'comment_italic', 'ci', 'comment_box', 'cb'].includes(name)) {
    const named = COLON_HEADING.test(`${value}:`) && heading(value);
    return named ? { type: 'heading', heading: named } : { type: 'comment' };
  }
  const field = { t: 'title', bpm: 'tempo' }[name] ?? name;
  return ['title', 'artist', 'key', 'capo', 'tempo'].includes(field) ? { type: 'field', name: field, value } : { type: 'ignored' };
}

function setField(material: Material, name: string, value: string) {
  if (!value) return;
  const number = Number(value);
  if (name === 'title' || name === 'artist' || name === 'key') material[name] = value;
  if (name === 'capo' && Number.isInteger(number) && number >= 0 && number <= 12) material.capo = number;
  if (name === 'tempo' && number >= 20 && number <= 400) material.tempo = number;
}

/** The chords in the order they are played. */
function chordsIn(chordPro: string): string[] {
  return [...chordPro.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1]!).filter((c) => isChord(c) && !NO_CHORD.test(c));
}

export function chordDifficulty(chordPro: string): number {
  const different = [...new Set(chordsIn(chordPro))];
  if (different.length <= 3 && different.every((c) => OPEN_CHORDS.has(c))) return 1;
  return different.every((c) => EASY_CHORDS.has(c)) ? 2 : 3;
}

/** Shared with the tab reader. */
export function kindFromName(name: string): Section['kind'] | null {
  return /solo|lead/i.test(name) ? 'solo' : null;
}

interface Block {
  heading: Heading | null;
  lines: string[];
  /** Lines with words or chords. */
  sounding: number;
}

export function readChordText(text: string): Material & { notices: string[] } {
  const found: Material & { notices: string[] } = { parts: [], notices: [] };
  const blocks: Block[] = [];
  let block: Block | null = null;
  let skipped = 0;
  let inTab = false;

  const start = (from: Heading | null) => {
    block = { heading: from, lines: [], sounding: 0 };
    blocks.push(block);
    return block;
  };
  const write = (line: string) => {
    const into: Block = block ?? start(null);
    into.lines.push(line);
    into.sounding += 1;
  };

  const lines = cleanLines(text);
  const isWords = (line: string | undefined) =>
    line !== undefined && line.trim() !== '' && !isChordLine(line) && !isTextTab(line) && !readHeading(line) &&
    !readDirective(line) && !/^\s*\[[^\]]+\]\s*$/.test(line);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const directive = readDirective(line);
    if (inTab && directive?.type !== 'end') {
      if (line.trim()) skipped += 1;
      continue;
    }
    if (directive) {
      if (directive.type === 'heading') start(directive.heading);
      if (directive.type === 'field') setField(found, directive.name, directive.value);
      if (directive.type === 'comment') (block ?? start(null)).lines.push(line);
      if (directive.type === 'tab') inTab = true;
      if (directive.type === 'end') {
        // What follows an ended part isn't in it, unless only a text tab ended.
        if (!inTab) block = null;
        inTab = false;
      }
      continue;
    }
    if (!line.trim()) {
      (block as Block | null)?.lines.push('');
      continue;
    }
    if (isTextTab(line)) {
      skipped += 1;
      continue;
    }
    const named = readHeading(line);
    if (named) {
      start(named);
      if (named.rest) write(chordsAlone(named.rest));
    } else if (!isChordLine(line)) {
      write(line);
    } else if (isWords(lines[i + 1]) && !/\[[^\]]+\]/.test(lines[i + 1]!)) {
      write(chordsOver(line, lines[++i]!));
    } else {
      write(chordsAlone(line));
    }
  }

  found.parts = toParts(blocks);
  if (skipped > 0) {
    found.notices.push(`Skipped ${skipped} ${skipped === 1 ? 'line' : 'lines'} of text tab. Add a tab file instead.`);
  }
  return found;
}

function toParts(blocks: Block[]): Part[] {
  const parts: Part[] = [];
  let unnamed = 0;
  for (const { heading: from, lines, sounding } of blocks) {
    if (!from && sounding === 0) continue;
    const name = from?.name ?? `Part ${++unnamed}`;
    const kind = kindFromName(name) ?? 'chords';
    let part: Part = { name, kind, difficulty: UNKNOWN_DIFFICULTY };
    if (sounding > 0) {
      const chordPro = lines.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '');
      part = { ...part, difficulty: chordDifficulty(chordPro), chordPro, lengthBars: sounding * 2 };
    } else {
      // "[Chorus]" on its own means: play the chorus again.
      part = parts.findLast((p) => p.chordPro && p.name.toLowerCase() === name.toLowerCase()) ?? part;
    }
    for (let time = 0; time < (from?.times ?? 1); time++) parts.push({ ...part });
  }
  return shareNumberedNames(parts);
}

/** "Verse 1" and "Verse 2" with the same chords are one thing to practice, so both become "Verse". */
function shareNumberedNames(parts: Part[]): Part[] {
  const baseOf = (name: string) => name.replace(/\s*\d+$/, '') || name;
  const renamed = new Map<string, string>();
  const groups = Map.groupBy(parts, (part) => baseOf(part.name).toLowerCase());
  for (const group of groups.values()) {
    let baseTaken = group.some((part) => part.name === baseOf(part.name));
    const byChords = Map.groupBy(
      group.filter((part) => part.chordPro && chordsIn(part.chordPro).length > 0 && part.name !== baseOf(part.name)),
      (part) => chordsIn(part.chordPro!).join(' '),
    );
    for (const same of byChords.values()) {
      const names = [...new Set(same.map((part) => part.name))];
      if (names.length < 2) continue;
      const shared = baseTaken ? names[0]! : baseOf(names[0]!);
      baseTaken = true;
      for (const part of same) renamed.set(`${part.name}\n${part.chordPro}`, shared);
    }
  }
  return parts.map((part) => ({ ...part, name: renamed.get(`${part.name}\n${part.chordPro}`) ?? part.name }));
}
