import type { Pack } from '../pack/packFile';
import type { Occurrence, Section } from '../pack/schema';
import { TUNINGS } from '../tab/tuning';
import { DEMO_ID } from './demo';

// Written for this app: the tune, the words and the tab.
const TITLE = 'Kitchen Light Blues';
const ARTIST = 'Pick Up My Guitar';
const TEMPO = 96;

const ON_A = '(0.5 2.4).8 (0.5 2.4).8 (0.5 4.4).8 (0.5 2.4).8 (0.5 5.4).8 (0.5 4.4).8 (0.5 2.4).8 (0.5 4.4).8';
const ON_D = '(0.4 2.3).8 (0.4 2.3).8 (0.4 4.3).8 (0.4 2.3).8 (0.4 5.3).8 (0.4 4.3).8 (0.4 2.3).8 (0.4 4.3).8';
const ON_E = '(0.6 2.5).8 (0.6 2.5).8 (0.6 4.5).8 (0.6 2.5).8 (0.6 5.5).8 (0.6 4.5).8 (0.6 2.5).8 (0.6 4.5).8';

/** In alphaTab's text format, where 2.4 is fret 2 on the fourth string and .8 is an eighth note. */
const RHYTHM = [
  ON_A,
  '(0.5 2.4).8 (0.5 2.4).8 (0.5 4.4).8 (0.5 4.4).8 (0.5 5.4).8 (0.5 4.4).8 (0.5 2.4).8 r.8',
  ON_A,
  // Walks up to D.
  '(0.5 2.4).8 (0.5 2.4).8 (0.5 4.4).8 (0.5 2.4).8 0.5.8 2.5.8 3.5.8 4.5.8',
  ON_D,
  // Walks down to A.
  '(0.4 2.3).8 (0.4 2.3).8 (0.4 4.3).8 (0.4 2.3).8 0.4.8 4.5.8 3.5.8 2.5.8',
  ON_A,
  // Walks down to E.
  '(0.5 2.4).8 (0.5 2.4).8 (0.5 4.4).8 (0.5 2.4).8 0.5.8 3.6.8 2.6.8 1.6.8',
  ON_E,
  ON_D,
  ON_A,
  // Walks up to A, to go around again.
  '(0.6 2.5).8 (0.6 2.5).8 (0.6 4.5).8 (0.6 2.5).8 0.6.8 2.6.8 3.6.8 4.6.8',
];

const SOLO = [
  '5.3{h}.8 6.3.8 5.2.4 5.1.4 r.4',
  '8.2.8 5.2.8 7.3.8 5.3.8 7.4.2',
  'r.4 5.3{h}.8 6.3.8 5.2.8 8.2.8 5.2.4',
  '5.1.4 8.1.8 5.1.8 8.2.4 5.2.8 r.8',
  '7.3.8 5.2.8 7.2.4 5.1.4 7.2.8 5.2.8',
  '5.3.8 7.3.8 5.3.8 5.4.8 7.3.2',
  '5.2.8 8.2.8 5.2.8 7.3.8 6.3.4 7.4.4',
  'r.4 8.3.8 7.3.8 5.3.8 5.4.8 7.4.4',
  '5.2.4 8.2.8 5.2.8 7.3.4 5.2.4',
  '7.2.8 5.2.8 7.3.4 5.1.8 7.2.8 7.3.4',
  '5.3{h}.8 6.3.8 5.2.8 5.1.8 8.2.8 5.2.8 7.3.8 5.3.8',
  '6.3.4 5.2.4 5.1{v}.2',
];

const TAB = `\\title "${TITLE}"
\\artist "${ARTIST}"
\\tempo ${TEMPO}
\\track "Guitar"
\\tuning E4 B3 G3 D3 A2 E2
.
\\tf triplet-8th ${[...RHYTHM, ...SOLO].join(' |\n')} |`;

interface Part {
  section: Omit<Section, 'lesson' | 'practiceOccurrence'>;
  /** Counted from 0, with the end included. */
  bars: { start: number; end: number };
  chordPro: string;
}

const PARTS: Part[] = [
  {
    section: {
      id: 'shuffle', name: 'Shuffle in A', kind: 'riff', difficulty: 1,
      notes: 'Long, short, long, short. Rest your palm on the strings by the bridge.',
    },
    bars: { start: 0, end: 3 },
    chordPro: '[A7]Kitchen light is buzzing, coffee going cold\n[A7]Six strings on the table, doing what they’re told',
  },
  {
    section: { id: 'move', name: 'Move to D', kind: 'riff', difficulty: 2, notes: null },
    bars: { start: 4, end: 7 },
    chordPro: '[D7]Kitchen light is buzzing, coffee going cold\n[A7]Six strings on the table, doing what they’re told',
  },
  {
    section: { id: 'turnaround', name: 'Turnaround', kind: 'riff', difficulty: 3, notes: 'The last bar leads back to the start.' },
    bars: { start: 8, end: 11 },
    chordPro: '[E7]Play it slow till [D7]morning\n[A7]Play it till you’re [E7]old',
  },
  {
    section: { id: 'solo-1', name: 'Solo, part 1', kind: 'solo', difficulty: 3, notes: null },
    bars: { start: 12, end: 17 },
    chordPro: '[A7]    [A7]\n[A7]    [A7]\n[D7]    [D7]',
  },
  {
    section: { id: 'solo-2', name: 'Solo, part 2', kind: 'solo', difficulty: 4, notes: null },
    bars: { start: 18, end: 23 },
    chordPro: '[A7]    [A7]\n[E7]    [D7]\n[A7]    [A7]',
  },
];

export function bluesPack(): Pack {
  return {
    song: {
      schemaVersion: 1,
      id: DEMO_ID,
      title: TITLE,
      artist: ARTIST,
      key: 'A',
      tempo: TEMPO,
      capo: 0,
      tuning: TUNINGS.find((tuning) => tuning.name === 'Standard')!,
      amp: { slot: null, preset: null, settings: 'Clean, with a little drive' },
      chordShapes: [],
      sections: PARTS.map(({ section }) => ({ ...section, lesson: null, practiceOccurrence: null })),
      playOrder: PARTS.map(({ section, bars, chordPro }): Occurrence => ({
        sectionId: section.id, bars, recording: null, chordPro, lengthBars: bars.end - bars.start + 1,
      })),
      learningOrder: PARTS.map(({ section }) => section.id),
      syncPoints: [],
      files: { tab: 'tab.alphatex', trackIndex: 0, recording: null },
    },
    tab: new TextEncoder().encode(TAB),
    recording: null,
  };
}
