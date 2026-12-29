import * as alphaTab from '@coderline/alphatab';
import { expect, test } from 'vitest';
import { markingWarning, playedBars, syncPointFor } from './playedBars';

/** Four made-up bars, where bars 1 and 2 are repeated: heard as 1 2 1 2 3 4. */
function repeatedScore() {
  const note = '<note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>';
  const start = '<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>';
  const forward = '<barline location="left"><repeat direction="forward"/></barline>';
  const backward = '<barline location="right"><repeat direction="backward"/></barline>';
  const xml =
    '<?xml version="1.0"?><score-partwise version="3.1"><part-list><score-part id="P1"><part-name>G</part-name>' +
    `</score-part></part-list><part id="P1"><measure number="1">${start}${forward}${note}</measure>` +
    `<measure number="2">${note}${backward}</measure><measure number="3">${note}</measure>` +
    `<measure number="4">${note}</measure></part></score-partwise>`;
  return alphaTab.importer.ScoreLoader.loadScoreFromBytes(new TextEncoder().encode(xml));
}

const at = (millisecondOffset: number) => ({ barIndex: 0, barPosition: 0, barOccurence: 0, millisecondOffset });

test('bars are listed in the order they are heard, counting repeats', () => {
  expect(playedBars(repeatedScore())).toEqual([
    { barIndex: 0, barOccurence: 0 },
    { barIndex: 1, barOccurence: 0 },
    { barIndex: 0, barOccurence: 1 },
    { barIndex: 1, barOccurence: 1 },
    { barIndex: 2, barOccurence: 0 },
    { barIndex: 3, barOccurence: 0 },
  ]);
});

test('a bar counted by ear becomes the written bar and its repeat', () => {
  const played = playedBars(repeatedScore());
  expect(syncPointFor(played, 3, 1.5)).toEqual({ barIndex: 0, barPosition: 0, barOccurence: 1, millisecondOffset: 1500 });
  expect(syncPointFor(played, 7, 1.5)).toBeNull();
  expect(syncPointFor(played, 0, 1.5)).toBeNull();
});

test('warns when there are too few marks to trust the checks', () => {
  expect(markingWarning([])).toMatch(/Mark/);
  expect(markingWarning([at(0)])).toMatch(/Mark/);
  expect(markingWarning([at(0), at(20_000)])).toMatch(/45 seconds/);
  expect(markingWarning([at(0), at(20_000), at(46_000)])).toBeNull();
});
