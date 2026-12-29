import type * as alphaTab from '@coderline/alphatab';
import type { Song } from '../pack/schema';

type Tuning = Song['tuning'];

const named = (name: string, strings: string): Tuning => ({ name, strings: strings.split(' ') });

/** Low to high. */
export const TUNINGS: Tuning[] = [
  named('Standard', 'E2 A2 D3 G3 B3 E4'),
  named('Eb standard', 'Eb2 Ab2 Db3 Gb3 Bb3 Eb4'),
  named('D standard', 'D2 G2 C3 F3 A3 D4'),
  named('Drop D', 'D2 A2 D3 G3 B3 E4'),
  named('Drop Db', 'Db2 Ab2 Db3 Gb3 Bb3 Eb4'),
  named('DADGAD', 'D2 A2 D3 G3 A3 D4'),
  named('Open G', 'D2 G2 D3 G3 B3 D4'),
  named('Open D', 'D2 A2 D3 Gb3 A3 D4'),
];

const NOTES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

/** Null when the track isn't a six-string guitar. Named by its notes, not by what the file calls it. */
export function tuningOf(track: alphaTab.model.Track): Tuning | null {
  const staff = track.staves[0];
  if (!staff || staff.isPercussion || staff.tuning.length !== 6) return null;
  // alphaTab lists strings high to low; packs list them low to high.
  const strings = [...staff.tuning].reverse().map((note) => `${NOTES[note % 12]}${Math.floor(note / 12) - 1}`);
  const notes = strings.join(' ');
  return TUNINGS.find((tuning) => tuning.strings.join(' ') === notes) ?? { name: notes, strings };
}
