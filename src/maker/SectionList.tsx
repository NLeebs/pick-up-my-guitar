import { useState } from 'react';
import type { Section } from '../pack/schema';
import { readChordText } from './chordText';
import {
  addPart,
  changeOccurrence,
  changeSection,
  learningOrderOf,
  mergeSections,
  moveInLearningOrder,
  moveOccurrence,
  newOccurrence,
  removeOccurrence,
  removeSection,
  renameSection,
  type DraftOccurrence,
  type DraftSection,
} from './draft';
import { CheckedInput, LessonField, MoveButtons, type StepProps } from './fields';

const KINDS: Record<Section['kind'], string> = { chords: 'Chords', riff: 'Riff', solo: 'Solo' };

export function SectionList(props: StepProps) {
  const { draft, onChange } = props;
  return (
    <>
      <h3>Parts</h3>
      <p className="soft">
        {draft.sections.length > 0
          ? 'Each part is practiced once, however often the song plays it.'
          : 'Parts appear here once you add chords, a tab or a lesson.'}
      </p>
      {draft.sections.length > 0 && (
        <ul className="list parts">
          {draft.sections.map((section) => (
            <Part key={section.id} {...props} section={section} />
          ))}
        </ul>
      )}
      <p>
        <button type="button" onClick={() => onChange(addPart)}>
          Add a part
        </button>
      </p>
      {draft.sections.length > 0 && (
        <>
          <PlayOrder {...props} />
          <LearningOrder {...props} />
        </>
      )}
    </>
  );
}

function Part({ draft, onChange, section }: StepProps & { section: DraftSection }) {
  const [open, setOpen] = useState(false);
  const change = (update: Partial<Omit<DraftSection, 'id'>>) => onChange((d) => changeSection(d, section.id, update));
  const [sameAs, setSameAs] = useState('');
  const others = draft.sections.filter((s) => s !== section);
  const target = others.find((s) => s.id === sameAs);
  const fromTab = draft.playOrder.some((o) => o.sectionId === section.id && o.bars);

  function rename(name: string): boolean {
    const taken = others.find((s) => s.name.toLowerCase() === name.trim().toLowerCase());
    if (taken && !window.confirm(`There is already a part named ${taken.name}. Make these two the same part?`)) return false;
    onChange((d) => renameSection(d, section.id, name));
    return true;
  }

  return (
    <li>
      <div className="line">
        <CheckedInput aria-label="Part name" when="leaving" value={section.name} accept={rename} />
        <select aria-label={`Kind of ${section.name}`} value={section.kind} onChange={(e) => change({ kind: e.target.value as Section['kind'] })}>
          {Object.entries(KINDS).map(([kind, label]) => (
            <option key={kind} value={kind}>
              {label}
            </option>
          ))}
        </select>
        <span className="row">
          <select
            aria-label={`Difficulty of ${section.name}, 1 to 5${section.difficultyEstimated ? ', estimate' : ''}`}
            value={section.difficulty}
            onChange={(e) => change({ difficulty: Number(e.target.value), difficultyEstimated: false })}
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n} of 5
              </option>
            ))}
          </select>
          {section.difficultyEstimated && <span className="tag">estimate</span>}
        </span>
        <button type="button" className="small" aria-expanded={open} aria-label={`Details of ${section.name}`} onClick={() => setOpen(!open)}>
          {open ? 'Close' : 'Details'}
        </button>
      </div>
      {open && (
        <div className="more">
          <label className="w4">
            Notes
            <input value={section.notes ?? ''} onChange={(e) => change({ notes: e.target.value || null })} />
          </label>
          <LessonField lesson={section.lesson} onChange={(lesson) => change({ lesson })} />
          {others.length > 0 && (
            <label className="w2">
              Same as another part
              <select value={sameAs} onChange={(e) => setSameAs(e.target.value)}>
                <option value="">Keep it separate</option>
                {others.map((s) => (
                  <option key={s.id} value={s.id}>
                    Same as {s.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {/* A separate button, because arrow keys change a select on their way to the right choice. */}
          {target && (
            <button type="button" className="small w2" onClick={() => onChange((d) => mergeSections(d, section.id, target.id))}>
              Make {section.name} the same as {target.name}
            </button>
          )}
          {!fromTab && (
            <button
              type="button"
              className="small w2"
              onClick={() => {
                if (window.confirm(`Remove ${section.name} from this song?`)) onChange((d) => removeSection(d, section.id));
              }}
            >
              Remove this part
            </button>
          )}
        </div>
      )}
    </li>
  );
}

function PlayOrder(props: StepProps) {
  const { draft, onChange } = props;
  const [adding, setAdding] = useState('');
  const chosen = draft.sections.find((s) => s.id === adding) ?? draft.sections[0]!;
  return (
    <>
      <h3>The song, start to finish</h3>
      {draft.tab && <p className="soft">Parts from the tab stay in the tab's order.</p>}
      <ul className="list order">
        {draft.playOrder.map((occurrence, i) => (
          <Occurrence key={occurrence.key} {...props} occurrence={occurrence} index={i} />
        ))}
      </ul>
      <p className="row">
        <select aria-label="Part to add" value={chosen.id} onChange={(e) => setAdding(e.target.value)}>
          {draft.sections.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => onChange((d) => ({ ...d, playOrder: [...d.playOrder, newOccurrence(chosen.id)] }))}
        >
          Add it to the end
        </button>
      </p>
    </>
  );
}

function Occurrence({ draft, onChange, occurrence, index }: StepProps & { occurrence: DraftOccurrence; index: number }) {
  const [open, setOpen] = useState(false);
  const { key, sectionId, chordPro, bars } = occurrence;
  const section = draft.sections.find((s) => s.id === sectionId)!;
  const times = draft.playOrder.filter((o) => o.sectionId === sectionId);
  const practiced = section.practiceKey ?? times[0]!.key;
  const label = times.length > 1 ? `${section.name}, time ${times.indexOf(occurrence) + 1}` : section.name;
  const about = [
    bars && (bars.start === bars.end ? `Bar ${bars.start + 1}` : `Bars ${bars.start + 1} to ${bars.end + 1}`),
    chordPro?.replace(/\s*\n\s*/g, ' / ') || (!bars && 'No chords'),
  ];

  /** Chords pasted above the words become ChordPro when the box is left. */
  function tidyText() {
    if (!chordPro || /\[[^\]]+\]/.test(chordPro)) return;
    const { parts } = readChordText(chordPro);
    const text = parts.map((part) => part.chordPro).filter(Boolean).join('\n');
    const lines = parts.reduce((sum, part) => sum + (part.lengthBars ?? 0), 0);
    if (text) onChange((d) => changeOccurrence(d, key, { chordPro: text, lengthBars: occurrence.lengthBars ?? lines }));
  }

  return (
    <li>
      <div className="line">
        <span className="soft">{index + 1}</span>
        <strong>
          {section.name}
          {times.length > 1 && practiced === key && <span className="tag calm">practice this one</span>}
        </strong>
        <span className="chords">{about.filter(Boolean).join(': ')}</span>
        <span className="row">
          <button type="button" className="small" aria-expanded={open} aria-label={`Edit ${label}`} onClick={() => setOpen(!open)}>
            {open ? 'Close' : 'Edit'}
          </button>
          {!bars && (
            <MoveButtons
              id={key}
              name={label}
              first={index === 0}
              last={index === draft.playOrder.length - 1}
              onMove={(by) => onChange((d) => moveOccurrence(d, key, by))}
            />
          )}
        </span>
      </div>
      {open && (
        <div className="edit">
          <label>
            Chords and words, with each chord in brackets before its word: [C]la la [G]la
            <textarea
              rows={Math.min(12, Math.max(3, (chordPro ?? '').split('\n').length + 1))}
              spellCheck={false}
              value={chordPro ?? ''}
              onChange={(e) => onChange((d) => changeOccurrence(d, key, { chordPro: e.target.value || null }))}
              onBlur={tidyText}
            />
          </label>
          <p className="row">
            {times.length > 1 && (
              <button
                type="button"
                className="small"
                aria-pressed={practiced === key}
                onClick={() => onChange((d) => changeSection(d, sectionId, { practiceKey: key }))}
              >
                Practice this one
              </button>
            )}
            {!bars && (
              <button type="button" className="small" aria-label={`Remove ${label}`} onClick={() => onChange((d) => removeOccurrence(d, key))}>
                Remove
              </button>
            )}
          </p>
        </div>
      )}
    </li>
  );
}

function LearningOrder({ draft, onChange }: StepProps) {
  const order = learningOrderOf(draft);
  return (
    <>
      <h3>Order to learn them</h3>
      <p className="soft">
        {draft.learningOrder ? 'This is your own order.' : 'Easiest first, from the difficulty above. Move one to choose your own order.'}
      </p>
      <ul className="list order">
        {order.map((id, i) => {
          const section = draft.sections.find((s) => s.id === id)!;
          return (
            <li key={id}>
              <div className="line">
                <span className="soft">{i + 1}</span>
                <strong>{section.name}</strong>
                <span className="soft">Difficulty {section.difficulty}</span>
                <span className="row">
                  <MoveButtons
                    id={`learn-${id}`}
                    name={section.name}
                    first={i === 0}
                    last={i === order.length - 1}
                    onMove={(by) => onChange((d) => moveInLearningOrder(d, id, by))}
                  />
                </span>
              </div>
            </li>
          );
        })}
      </ul>
      {draft.learningOrder && (
        <p>
          <button type="button" onClick={() => onChange((d) => ({ ...d, learningOrder: null }))}>
            Easiest first
          </button>
        </p>
      )}
    </>
  );
}
