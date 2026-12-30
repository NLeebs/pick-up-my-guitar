import { useState } from 'react';
import { ShapeDrawing } from '../app/ChordDiagram';
import { chordNames } from '../song/chordPro';
import { readShape, shapeFor, type Shape } from '../song/chordShapes';
import { TUNINGS } from '../tab/tuning';
import { setChordShape } from './draft';
import type { StepProps } from './fields';

const STRINGS = ['6th', '5th', '4th', '3rd', '2nd', '1st'];

export function ChordShapes({ draft, onChange }: StepProps) {
  const names = [...new Set(draft.playOrder.flatMap((o) => chordNames(o.chordPro ?? '')))];
  // Notes of an own tuning may still be half typed.
  const isTuned = draft.tuning?.strings.every((note) => /^[A-G][#b]?\d$/.test(note));
  const tuning = isTuned ? draft.tuning! : TUNINGS[0]!;
  const chords = names.map((name) => ({ name, builtIn: shapeFor(name, { tuning, chordShapes: [] }) }));
  if (chords.length === 0) return null;
  const missing = chords.filter((c) => !c.builtIn);
  const unsolved = missing.filter((c) => !draft.chordShapes.some((s) => s.name === c.name)).length;
  return (
    <details>
      <summary>Chord shapes{unsolved > 0 && ` (${unsolved} without a fingering)`}</summary>
      <p className="soft">
        Type a fret for each string, starting with the lowest. Use 0 for open and x for not played. Empty boxes use the usual fingering.
      </p>
      {[...missing, ...chords.filter((c) => c.builtIn)].map(({ name, builtIn }) => (
        <ChordShape
          key={`${draft.id} ${name}`}
          name={name}
          builtIn={builtIn}
          own={draft.chordShapes.find((s) => s.name === name) ?? null}
          onChange={(shape) => onChange((d) => setChordShape(d, name, shape))}
        />
      ))}
    </details>
  );
}

function ChordShape(props: { name: string; builtIn: Shape | null; own: Shape | null; onChange(shape: Shape | null): void }) {
  const { name, builtIn, own, onChange } = props;
  const [typed, setTyped] = useState(() => (own ? own.frets.map((f) => (f === null ? 'x' : String(f))) : Array<string>(6).fill('')));
  const shape = own ?? builtIn;
  const isBlank = typed.every((text) => !text.trim());

  function type(index: number, text: string) {
    const next = typed.with(index, text);
    setTyped(next);
    const read = readShape(name, next);
    // Half-typed frets change nothing yet.
    if (read || next.every((t) => !t.trim())) onChange(read);
  }

  return (
    <fieldset className="shape">
      <legend>{name}</legend>
      {shape ? <ShapeDrawing name={name} shape={shape} /> : <p className="soft">No fingering yet</p>}
      <div className="row">
        {STRINGS.map((string, i) => (
          <label key={string}>
            {string}
            <input
              value={typed[i]}
              maxLength={2}
              aria-label={`${name}, ${string} string`}
              aria-invalid={(typed[i]!.trim() !== '' && !/^(x|1?\d|2[0-4])$/i.test(typed[i]!.trim())) || undefined}
              onChange={(e) => type(i, e.target.value)}
            />
          </label>
        ))}
      </div>
      {!isBlank && !readShape(name, typed) && <p className="soft">Fill in all six strings to use this fingering.</p>}
    </fieldset>
  );
}
