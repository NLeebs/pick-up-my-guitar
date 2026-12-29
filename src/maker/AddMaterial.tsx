import { useRef, useState, type ReactNode } from 'react';
import { readChordText } from './chordText';
import { addMaterial, changeSection, ensureSection, setRecording, setTab } from './draft';
import { LessonInputs, NO_LESSON, Step, type StepProps } from './fields';
import { formatTime, readLesson } from './lesson';
import { WHOLE_SONG } from './tabMaterial';

export function AddMaterial(props: StepProps & { problems: string[]; barCount: number; onFiles(files: File[]): void; children?: ReactNode }) {
  const { draft, onChange, problems, onFiles } = props;
  const picker = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const pick = () => picker.current?.click();
  const marked = draft.marks.length > 0 || draft.playOrder.some((o) => o.startMs !== null);

  return (
    <Step number={1} title="Add what you have" note="Any one of these is enough to start">
      <div
        className={over ? 'drop over' : 'drop'}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          onFiles([...e.dataTransfer.files]);
        }}
      >
        <strong>Drop a tab, a recording or a song pack here</strong>
        <p className="soft">Guitar Pro or MusicXML, MP3, M4A or WAV. Files stay on this computer.</p>
        <button type="button" id="maker-add" onClick={pick}>
          Choose files
        </button>
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          data-testid="files"
          onChange={(e) => {
            onFiles([...(e.currentTarget.files ?? [])]);
            e.currentTarget.value = '';
          }}
        />
      </div>
      <div role="alert">
        {problems.map((problem) => (
          <p key={problem} className="problem">
            {problem}
          </p>
        ))}
      </div>
      {draft.tab && (
        <FileRow
          name={draft.tab.name}
          about={`Tab, ${props.barCount} bars`}
          onReplace={pick}
          onRemove={() => {
            if (!marked || window.confirm('Remove the tab? The bars you marked will be removed too.')) {
              onChange((d) => setTab(d, null, { parts: [] }));
            }
          }}
        />
      )}
      {draft.recording && (
        <FileRow
          name={draft.recording.name}
          about={`Recording, ${formatTime(draft.recording.durationMs / 1000)}`}
          onReplace={pick}
          onRemove={() => {
            if (!marked || window.confirm('Remove the recording? Your marks will be removed too.')) {
              onChange((d) => setRecording(d, null));
            }
          }}
        />
      )}
      {props.children}
      <div className="two">
        <PastedChords draft={draft} onChange={onChange} />
        <NewLesson draft={draft} onChange={onChange} />
      </div>
    </Step>
  );
}

function FileRow(props: { name: string; about: string; onReplace(): void; onRemove(): void }) {
  return (
    <div className="file">
      <span>
        <strong>{props.name}</strong> <span className="soft">{props.about}</span>
      </span>
      <button type="button" className="small" aria-label={`Replace ${props.name}`} onClick={props.onReplace}>
        Replace
      </button>
      <button type="button" className="small" aria-label={`Remove ${props.name}`} onClick={props.onRemove}>
        Remove
      </button>
    </div>
  );
}

function PastedChords({ draft, onChange }: StepProps) {
  const [text, setText] = useState('');
  const [messages, setMessages] = useState<string[]>([]);

  function add() {
    const material = readChordText(text);
    if (material.parts.length === 0) {
      setMessages(['There are no chords or words here to add.', ...material.notices]);
      return;
    }
    const replacing = draft.playOrder.some((o) => o.chordPro);
    if (replacing && !window.confirm('Replace the chords and words already in this song?')) return;
    onChange((d) => addMaterial(d, material));
    const count = material.parts.length;
    setMessages([`Added ${count} ${count === 1 ? 'part' : 'parts'}. Check them below.`, ...material.notices]);
  }

  return (
    <div>
      <label>
        Chords over words, or ChordPro
        <textarea
          rows={8}
          spellCheck={false}
          value={text}
          placeholder={'[Verse]\nC           G\nPorch light on the stairs'}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <p>
        <button type="button" onClick={add} disabled={!text.trim()}>
          Add these chords
        </button>
      </p>
      <div role="status">
        {messages.map((message) => (
          <p key={message}>{message}</p>
        ))}
      </div>
    </div>
  );
}

function NewLesson({ draft, onChange }: StepProps) {
  const [text, setText] = useState(NO_LESSON);
  const [target, setTarget] = useState('');
  const [message, setMessage] = useState('');
  const parts = draft.sections.filter((s) => s.name !== WHOLE_SONG);
  const chosen = parts.find((s) => s.id === target);

  function add() {
    const read = readLesson(text);
    if ('problem' in read) {
      setMessage(read.problem);
      return;
    }
    onChange((d) => {
      const { draft: next, section } = ensureSection(d, chosen?.name ?? WHOLE_SONG);
      return changeSection(next, section.id, { lesson: read.lesson });
    });
    setText(NO_LESSON);
    setMessage(`Added a lesson for ${chosen?.name ?? 'the whole song'}.`);
  }

  return (
    <div>
      <div className="lesson">
        <LessonInputs text={text} onChange={setText} />
        <label className="w2">
          Teaches
          <select value={chosen?.id ?? ''} onChange={(e) => setTarget(e.target.value)}>
            <option value="">{WHOLE_SONG}</option>
            {parts.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p>
        <button type="button" onClick={add} disabled={!text.link.trim()}>
          Add this lesson
        </button>
      </p>
      <p role="status">{message}</p>
    </div>
  );
}
