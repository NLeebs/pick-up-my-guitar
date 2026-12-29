import type { Song } from '../pack/schema';
import { changeOccurrence } from './draft';
import { NumberInput, Step, type StepProps } from './fields';

export function Timing({ draft, onChange }: StepProps) {
  // The tab already says how long its own parts are.
  const untimed = draft.playOrder.map((o, i) => ({ o, i })).filter(({ o }) => !o.bars);
  return (
    <Step number={3} title="Check the timing" note={draft.tab && untimed.length === 0 ? 'The tab sets this' : 'Optional'}>
      {untimed.length === 0 ? (
        <p className="soft">{draft.tab ? 'The tab already says how long each part is.' : 'Add chords first.'}</p>
      ) : (
        <>
          <p>We assume two bars for each line. Change it if that's wrong.</p>
          <ul className="list">
            {untimed.map(({ o, i }) => {
              const name = draft.sections.find((s) => s.id === o.sectionId)!.name;
              return (
                <li key={o.key} className="row">
                  <span className="grow">
                    {i + 1}. {name}
                  </span>
                  <NumberInput
                    className="narrow"
                    aria-label={`Bars in ${name}, number ${i + 1} in the song`}
                    value={o.lengthBars}
                    min={0.25}
                    max={999}
                    onChange={(lengthBars) => onChange((d) => changeOccurrence(d, o.key, { lengthBars }))}
                  />
                  <span className="soft">bars</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Step>
  );
}

const NO_AMP: NonNullable<Song['amp']> = { slot: null, preset: null, settings: null };

export function Sound({ draft, onChange }: StepProps) {
  const amp = draft.amp ?? NO_AMP;
  const change = (update: Partial<typeof NO_AMP>) =>
    onChange((d) => {
      const next = { ...(d.amp ?? NO_AMP), ...update };
      return { ...d, amp: next.slot === null && !next.preset && !next.settings ? null : next };
    });
  return (
    <Step number={5} title="Add the sound" note="Optional">
      <div className="grid">
        <div className="w2" role="group" aria-labelledby="maker-slot">
          <span className="soft" id="maker-slot">
            Amp slot
          </span>
          <div className="row">
            {[1, 2, 3, 4].map((slot) => (
              <button
                key={slot}
                type="button"
                aria-pressed={amp.slot === slot}
                onClick={() => change({ slot: amp.slot === slot ? null : slot })}
              >
                {slot}
              </button>
            ))}
          </div>
        </div>
        <label className="w2">
          Preset name
          <input value={amp.preset ?? ''} onChange={(e) => change({ preset: e.target.value || null })} />
        </label>
        <label className="w2">
          Settings
          <input value={amp.settings ?? ''} onChange={(e) => change({ settings: e.target.value || null })} />
        </label>
      </div>
    </Step>
  );
}

export interface ExportState {
  missing: string[];
  message: string | null;
  problem: string | null;
  onExport(): void;
}

export function ExportButton({ missing, message, problem, onExport }: ExportState) {
  return (
    <>
      <button type="button" className="go" disabled={missing.length > 0} onClick={onExport}>
        Export pack
      </button>
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      <p role="status">{message}</p>
    </>
  );
}

export function Export(props: ExportState) {
  return (
    <Step number={6} title="Export">
      <p>
        {props.missing.length > 0
          ? 'Finish what the side panel lists, then export.'
          : 'This saves one .zip file. Move it to the iPad and open it with Add song.'}
      </p>
      <ExportButton {...props} />
    </Step>
  );
}
