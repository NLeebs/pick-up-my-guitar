import { expect, test, type Page } from '@playwright/test';
import { writePack, type Pack } from '../src/pack/packFile';
import type { Occurrence, Section, Song } from '../src/pack/schema';
import { testSong } from '../src/pack/testSong';

/** Playwright's WebKit has no Web Audio on Windows. */
export async function needsSound(page: Page) {
  test.skip(!(await page.evaluate(() => typeof AudioContext === 'function')), 'This browser has no sound');
}

/** Made-up songs only. */
export const section = (id: string, name: string, extra: Partial<Section> = {}): Section => ({
  id, name, kind: 'chords', difficulty: 1, notes: null, lesson: null, practiceOccurrence: null, ...extra,
});
export const part = (sectionId: string, extra: Partial<Occurrence> = {}): Occurrence => ({
  sectionId, bars: null, recording: null, chordPro: null, lengthBars: null, ...extra,
});

/** Two sections of chords, two seconds a line. */
export function chordSong(overrides: Partial<Song> = {}): Song {
  return testSong({
    tempo: 240,
    sections: [section('verse', 'Verse'), section('chorus', 'Chorus')],
    playOrder: [
      part('verse', { chordPro: '[G]Leave the [D]gate undone\n[Em]Let the evening [C]come', lengthBars: 4 }),
      part('chorus', { chordPro: '[C]Round and [G]round\n[D]Every window [G]knows', lengthBars: 4 }),
    ],
    learningOrder: ['verse', 'chorus'],
    ...overrides,
  });
}

export async function choosePack(page: Page, pack: Song | Pack, fileName = 'La La.zip') {
  const whole = 'song' in pack ? pack : { song: pack, tab: null, recording: null };
  await page
    .getByLabel('Song pack', { exact: true })
    .setInputFiles({ name: fileName, mimeType: 'application/zip', buffer: Buffer.from(writePack(whole)) });
}

export async function addSong(page: Page, pack: Song | Pack, playedBefore: 'Yes' | 'No' = 'No') {
  await page.goto('/#/library');
  await choosePack(page, pack);
  await page.getByRole('button', { name: playedBefore, exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Sections' })).toBeVisible();
}

/** One second a bar, on open strings. */
function tabXml(bars: number): string {
  const tuning = ['E2', 'A2', 'D3', 'G3', 'B3', 'E4']
    .map((n, i) => `<staff-tuning line="${i + 1}"><tuning-step>${n[0]}</tuning-step><tuning-octave>${n[1]}</tuning-octave></staff-tuning>`)
    .join('');
  const first =
    '<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>TAB</sign><line>5</line></clef>' +
    `<staff-details><staff-lines>6</staff-lines>${tuning}</staff-details></attributes><direction><sound tempo="240"/></direction>`;
  const note =
    '<note><pitch><step>E</step><octave>4</octave></pitch><duration>4</duration><type>whole</type>' +
    '<notations><technical><string>1</string><fret>0</fret></technical></notations></note>';
  const measures = Array.from({ length: bars }, (_, i) => `<measure number="${i + 1}">${i === 0 ? first : ''}${note}</measure>`).join('');
  return (
    '<score-partwise><part-list><score-part id="P1"><part-name>Guitar</part-name></score-part></part-list>' +
    `<part id="P1">${measures}</part></score-partwise>`
  );
}

const TWO_AND_TWO = [part('verse', { bars: { start: 0, end: 1 } }), part('chorus', { bars: { start: 2, end: 3 } })];

/** Nothing but a tab. */
export function tabPack(playOrder: Occurrence[] = TWO_AND_TWO, bars = 4): Pack {
  const song = chordSong({ playOrder });
  return {
    song: { ...song, files: { ...song.files, tab: 'tab.musicxml' } },
    tab: new TextEncoder().encode(tabXml(bars)),
    recording: null,
  };
}

/** Silence, as the smallest kind of sound file there is. */
export function silence(seconds: number): Uint8Array {
  const rate = 8000;
  const length = rate * seconds;
  const bytes = new Uint8Array(44 + length).fill(128);
  const view = new DataView(bytes.buffer);
  const text = (at: number, value: string) => bytes.set(new TextEncoder().encode(value), at);
  text(0, 'RIFF');
  view.setUint32(4, 36 + length, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  // Plain samples, one channel.
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  text(36, 'data');
  view.setUint32(40, length, true);
  return bytes;
}

/** A tab with a recording that is marked well enough to follow. */
export function recordedTabPack(barMs = 1000): Pack {
  const pack = tabPack();
  const syncPoints = [0, 3].map((barIndex) => ({ barIndex, barPosition: 0, barOccurence: 0, millisecondOffset: barIndex * barMs }));
  return {
    ...pack,
    song: { ...pack.song, syncPoints, files: { ...pack.song.files, recording: 'recording.wav' } },
    recording: silence((4 * barMs) / 1000),
  };
}
