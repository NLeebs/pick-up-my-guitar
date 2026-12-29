import { useState, type InputHTMLAttributes, type ReactNode } from 'react';
import type { Section } from '../pack/schema';
import type { Draft } from './draft';
import { formatTime, readLesson, type LessonText } from './lesson';

export interface StepProps {
  draft: Draft;
  onChange(update: (draft: Draft) => Draft): void;
}

export function Step(props: { number: number; title: string; note?: string; children: ReactNode }) {
  return (
    <section className="step" aria-labelledby={`maker-step-${props.number}`}>
      <header>
        <b>{props.number}</b>
        <h2 id={`maker-step-${props.number}`}>{props.title}</h2>
        {props.note && <span className="soft">{props.note}</span>}
      </header>
      {props.children}
    </section>
  );
}

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'onBlur' | 'accept' | 'min' | 'max'>;

/** Holds what is being typed, and passes it on only when it can be used. Leaving the field shows the kept value. */
export function CheckedInput({
  value,
  accept,
  when = 'typing',
  ...rest
}: InputProps & { value: string; accept(text: string): boolean; when?: 'typing' | 'leaving' }) {
  const [text, setText] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);

  function leave() {
    if (when === 'leaving' && text !== null && text !== value) accept(text);
    setText(null);
    setInvalid(false);
  }

  return (
    <input
      {...rest}
      value={text ?? value}
      aria-invalid={invalid || undefined}
      onChange={(e) => {
        setText(e.target.value);
        if (when === 'typing') setInvalid(!accept(e.target.value));
      }}
      onBlur={leave}
      onKeyDown={(e) => {
        if (e.key === 'Enter') leave();
      }}
    />
  );
}

export function NumberInput({
  value,
  min,
  max,
  whole = false,
  onChange,
  ...rest
}: InputProps & { value: number | null; min: number; max: number; whole?: boolean; onChange(value: number | null): void }) {
  return (
    <CheckedInput
      {...rest}
      inputMode="decimal"
      value={value === null ? '' : String(value)}
      title={`${min} to ${max}`}
      accept={(text) => {
        const number = Number(text);
        if (text.trim() && !(number >= min && number <= max && (!whole || Number.isInteger(number)))) return false;
        onChange(text.trim() ? number : null);
        return true;
      }}
    />
  );
}

export const NO_LESSON: LessonText = { link: '', start: '', end: '' };

export function lessonText(lesson: Section['lesson']): LessonText {
  if (!lesson) return NO_LESSON;
  return {
    link: `https://youtu.be/${lesson.videoId}`,
    start: formatTime(lesson.startSec),
    end: lesson.endSec === null ? '' : formatTime(lesson.endSec),
  };
}

export function LessonInputs({ text, onChange }: { text: LessonText; onChange(text: LessonText): void }) {
  return (
    <>
      <label className="w2">
        YouTube lesson link
        <input value={text.link} placeholder="https://youtu.be/..." onChange={(e) => onChange({ ...text, link: e.target.value })} />
      </label>
      <label>
        Starts at
        <input value={text.start} placeholder="1:23" onChange={(e) => onChange({ ...text, start: e.target.value })} />
      </label>
      <label>
        Ends at
        <input value={text.end} placeholder="Optional" onChange={(e) => onChange({ ...text, end: e.target.value })} />
      </label>
    </>
  );
}

/** A part's own lesson, kept as soon as what is typed makes sense. */
export function LessonField({ lesson, onChange }: { lesson: Section['lesson']; onChange(lesson: Section['lesson']): void }) {
  const [text, setText] = useState(() => lessonText(lesson));
  const [seen, setSeen] = useState(lesson);
  if (seen !== lesson) {
    // Changed somewhere else, such as step 1, unless it is what was just typed here.
    setSeen(lesson);
    const typed = readLesson(text);
    const own = 'lesson' in typed ? typed.lesson : null;
    if (JSON.stringify(own) !== JSON.stringify(lesson)) setText(lessonText(lesson));
  }
  const read = readLesson(text);
  return (
    <>
      <LessonInputs
        text={text}
        onChange={(next) => {
          setText(next);
          const result = readLesson(next);
          if ('lesson' in result) onChange(result.lesson);
          else if (!next.link.trim()) onChange(null);
        }}
      />
      {text.link.trim() && 'problem' in read && (
        <p className="problem w4" role="alert">
          {read.problem}
        </p>
      )}
    </>
  );
}

/** Moving an item moves its buttons too, which would otherwise lose the keyboard's place. */
export function MoveButtons(props: { id: string; name: string; first: boolean; last: boolean; onMove(by: -1 | 1): void }) {
  const button = (by: -1 | 1, label: string, arrow: string, stopped: boolean) => (
    <button
      type="button"
      id={`${props.id}${by}`}
      className="small"
      aria-label={`Move ${props.name} ${label}`}
      aria-disabled={stopped || undefined}
      onClick={() => {
        if (stopped) return;
        props.onMove(by);
        requestAnimationFrame(() => document.getElementById(`${props.id}${by}`)?.focus());
      }}
    >
      {arrow}
    </button>
  );
  return (
    <>
      {button(-1, 'up', '↑', props.first)}
      {button(1, 'down', '↓', props.last)}
    </>
  );
}
