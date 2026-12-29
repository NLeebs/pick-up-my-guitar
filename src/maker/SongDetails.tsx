import { useRef, useState } from 'react';
import type { Song } from '../pack/schema';
import { TUNINGS } from '../tab/tuning';
import { NumberInput, type StepProps } from './fields';
import { tapTempo } from './timing';

const NO_NOTES = ['', '', '', '', '', ''];
const STRING_NAMES = ['6th (lowest)', '5th', '4th', '3rd', '2nd', '1st (highest)'];

const listed = (tuning: Song['tuning'] | null) =>
  tuning && TUNINGS.find((t) => t.strings.join(' ') === tuning.strings.join(' '));

export function SongDetails({ draft, onChange }: StepProps) {
  const taps = useRef<number[]>([]);
  const [tapHint, setTapHint] = useState('');

  function tap(at: number) {
    taps.current = [...taps.current.slice(-15), at];
    const tempo = tapTempo(taps.current);
    setTapHint(tempo === null ? 'Keep tapping the beat' : '');
    if (tempo !== null) onChange((d) => ({ ...d, tempo }));
  }

  return (
    <div className="grid">
      <label className="w3">
        Title
        <input
          id="maker-title"
          className={draft.title.trim() ? '' : 'blank'}
          value={draft.title}
          onChange={(e) => onChange((d) => ({ ...d, title: e.target.value }))}
        />
      </label>
      <label className="w3">
        Artist
        <input value={draft.artist} onChange={(e) => onChange((d) => ({ ...d, artist: e.target.value }))} />
      </label>
      <label>
        Key
        <input value={draft.key} onChange={(e) => onChange((d) => ({ ...d, key: e.target.value }))} />
      </label>
      <label>
        Capo
        <NumberInput value={draft.capo} min={0} max={12} whole onChange={(capo) => onChange((d) => ({ ...d, capo: capo ?? 0 }))} />
      </label>
      <div className="w2">
        <label htmlFor="maker-tempo">Tempo, beats per minute</label>
        <div className="row">
          <NumberInput
            id="maker-tempo"
            value={draft.tempo}
            min={20}
            max={400}
            onChange={(tempo) => onChange((d) => ({ ...d, tempo }))}
          />
          <button type="button" onClick={(e) => tap(e.timeStamp)}>
            Tap
          </button>
        </div>
        <span className="soft" role="status">
          {tapHint}
        </span>
      </div>
      <Tuning draft={draft} onChange={onChange} />
    </div>
  );
}

function Tuning({ draft: { tuning }, onChange }: StepProps) {
  const known = listed(tuning);
  const [choseOwn, setChoseOwn] = useState(false);
  const own = choseOwn || (tuning !== null && !known);
  const strings = tuning?.strings ?? NO_NOTES;
  const complete = strings.every((note) => /^[A-G][#b]?\d$/.test(note));

  function setString(index: number, text: string) {
    const typed = text.trim();
    const note = typed.charAt(0).toUpperCase() + typed.slice(1).toLowerCase();
    onChange((d) => {
      const next = (d.tuning?.strings ?? NO_NOTES).with(index, note);
      return { ...d, tuning: listed({ name: '', strings: next }) ?? { name: next.join(' '), strings: next } };
    });
  }

  return (
    <>
      <label className="w2">
        Tuning
        <select
          id="maker-tuning"
          className={tuning && complete ? '' : 'blank'}
          value={own ? 'own' : (known?.name ?? '')}
          onChange={(e) => {
            const { value } = e.target;
            setChoseOwn(value === 'own');
            if (value !== 'own') onChange((d) => ({ ...d, tuning: TUNINGS.find((t) => t.name === value) ?? null }));
          }}
        >
          <option value="">Choose one</option>
          {TUNINGS.map((t) => (
            <option key={t.name}>{t.name}</option>
          ))}
          <option value="own">My own six notes</option>
        </select>
      </label>
      {own && (
        <fieldset className="w6">
          <legend className="soft">Each string's note and octave, such as E2 or Eb2. Standard is E2 A2 D3 G3 B3 E4.</legend>
          <div className="row">
            {STRING_NAMES.map((name, i) => (
              <label key={name}>
                {name}
                <input
                  value={strings[i]}
                  maxLength={3}
                  aria-invalid={(strings[i] !== '' && !/^[A-G][#b]?\d$/.test(strings[i]!)) || undefined}
                  onChange={(e) => setString(i, e.target.value)}
                />
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </>
  );
}
