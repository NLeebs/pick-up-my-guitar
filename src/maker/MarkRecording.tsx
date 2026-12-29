import { useEffect, useRef, useState } from 'react';
import { changeOccurrence, type Draft } from './draft';
import { NumberInput, Step, type StepProps } from './fields';
import { audioType } from '../pack/audio';
import { PROBLEMS } from './files';
import { formatTime } from './lesson';
import { addMark, heardBarAt, recordingRanges } from './timing';

const NUDGE_MS = 50;

const exactTime = (ms: number) => `${formatTime(ms / 1000)}.${String(Math.floor((ms % 1000) / 10)).padStart(2, '0')}`;

/** One marked moment, and how to change it. */
interface Mark {
  id: string;
  name: string;
  ms: number;
  set(draft: Draft, ms: number | null): Draft;
}

function barMark(heardBar: number, ms: number): Mark {
  return {
    id: `bar-${heardBar}`,
    name: `Bar ${heardBar}`,
    ms,
    set: (d, next) => ({
      ...d,
      marks: next === null ? d.marks.filter((m) => m.heardBar !== heardBar) : addMark(d.marks, { heardBar, ms: next }),
    }),
  };
}

function partMark(key: string, name: string, ms: number): Mark {
  return { id: key, name, ms, set: (d, next) => changeOccurrence(d, key, { startMs: next }) };
}

export function MarkRecording(props: StepProps & { barCount: number }) {
  if (!props.draft.recording) {
    return (
      <Step number={4} title="Mark the recording" note="Optional">
        <p className="soft">No recording added. You can skip this, and add one later.</p>
      </Step>
    );
  }
  return (
    <Step number={4} title="Mark the recording">
      {/* Another file, or adding a tab, starts marking afresh. */}
      <Marking key={`${props.draft.recording.name}-${props.draft.tab?.name}`} {...props} />
    </Step>
  );
}

function useAudioUrl(name: string, bytes: Uint8Array): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const created = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: audioType(name) }));
    setUrl(created);
    return () => URL.revokeObjectURL(created);
  }, [name, bytes]);
  return url;
}

function Marking({ draft, onChange, barCount }: StepProps & { barCount: number }) {
  const audio = useRef<HTMLAudioElement>(null);
  const { name, bytes, durationMs } = draft.recording!;
  const url = useAudioUrl(name, bytes);
  const [playing, setPlaying] = useState(false);
  const [slow, setSlow] = useState(false);
  const [nowMs, setNowMs] = useState(0);
  const [error, setError] = useState('');
  const byBar = draft.tab !== null;
  const nameOf = (sectionId: string) => draft.sections.find((s) => s.id === sectionId)!.name;

  const marks: Mark[] = byBar
    ? draft.marks.map((m) => barMark(m.heardBar, m.ms))
    : draft.playOrder.flatMap((o, i) => (o.startMs === null ? [] : [partMark(o.key, `${i + 1}. ${nameOf(o.sectionId)}`, o.startMs)]));

  const [nextBar, setNextBar] = useState(() => Math.min(barCount || 1, Math.max(-3, ...draft.marks.map((m) => m.heardBar)) + 4));
  const [chosenKey, setChosenKey] = useState<string | null>(null);
  const nextPart = draft.playOrder.find((o) => o.key === chosenKey) ?? draft.playOrder.find((o) => o.startMs === null);
  /** What to put back, newest last. */
  const [undos, setUndos] = useState<{ mark: Mark; before: number | null }[]>([]);

  useEffect(() => {
    if (audio.current) audio.current.playbackRate = slow ? 0.75 : 1;
  }, [slow, url]);

  useEffect(() => {
    if (!playing) return;
    let frame = requestAnimationFrame(function update() {
      if (audio.current) setNowMs(audio.current.currentTime * 1000);
      frame = requestAnimationFrame(update);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  function seek(ms: number) {
    if (!audio.current) return;
    audio.current.currentTime = Math.max(0, ms / 1000);
    setNowMs(audio.current.currentTime * 1000);
  }

  function toggle() {
    if (!audio.current) return;
    if (audio.current.paused) audio.current.play().catch(() => setError(PROBLEMS.cannotPlay));
    else audio.current.pause();
  }

  function mark() {
    if (!audio.current) return;
    const ms = Math.round(audio.current.currentTime * 1000);
    let made: Mark;
    if (byBar) {
      made = barMark(nextBar, ms);
      setNextBar(Math.min(barCount, nextBar + 4));
    } else {
      if (!nextPart) return;
      made = partMark(nextPart.key, nameOf(nextPart.sectionId), ms);
      const after = draft.playOrder[draft.playOrder.indexOf(nextPart) + 1];
      setChosenKey(after?.startMs === null ? after.key : null);
    }
    const before = marks.find((m) => m.id === made.id)?.ms ?? null;
    setUndos([...undos, { mark: made, before }]);
    onChange((d) => made.set(d, ms));
  }

  function undo() {
    const last = undos.at(-1);
    if (!last) return;
    setUndos(undos.slice(0, -1));
    onChange((d) => last.mark.set(d, last.before));
    if (byBar) setNextBar(Number(last.mark.id.slice('bar-'.length)));
    else setChosenKey(last.mark.id);
  }

  const markNow = useRef(mark);
  markNow.current = mark;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'm' || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement;
      if (target.closest('textarea, select, input:not([type=range]), [contenteditable]')) return;
      event.preventDefault();
      markNow.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const target = byBar ? `bar ${nextBar}` : nextPart ? nameOf(nextPart.sectionId) : null;

  return (
    <>
      <p>
        {byBar ? (
          <>
            Play it, and press <kbd>M</kbd> on the first beat of the bar shown below. Every fourth bar is enough. Count bars as you
            hear them, straight through repeats.
          </>
        ) : (
          <>
            Play it, and press <kbd>M</kbd> when the part shown below starts.
          </>
        )}
      </p>
      <audio
        ref={audio}
        src={url}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onSeeked={(e) => setNowMs(e.currentTarget.currentTime * 1000)}
        onLoadedMetadata={(e) => {
          e.currentTarget.playbackRate = slow ? 0.75 : 1;
        }}
        onError={() => url && setError(PROBLEMS.cannotPlay)}
      />
      {error && (
        <p className="problem" role="alert">
          {error}
        </p>
      )}
      <div className="row player">
        <button type="button" className="go" onClick={toggle}>
          {playing ? 'Pause' : 'Play'}
        </button>
        <button type="button" onClick={() => seek(nowMs - 5000)}>
          Back 5 seconds
        </button>
        <button type="button" aria-pressed={slow} onClick={() => setSlow(!slow)}>
          75% speed
        </button>
        <div className="grow seek">
          <input
            type="range"
            aria-label="Place in the recording"
            aria-valuetext={formatTime(nowMs / 1000)}
            min={0}
            max={durationMs || 1}
            step={100}
            value={Math.min(nowMs, durationMs)}
            onChange={(e) => seek(e.target.valueAsNumber)}
          />
          {marks.map((m) => (
            <i key={m.id} style={{ left: `${(m.ms / (durationMs || 1)) * 100}%` }} />
          ))}
        </div>
        <span className="time">
          {formatTime(nowMs / 1000)} / {formatTime(durationMs / 1000)}
        </span>
      </div>
      <p className="now">{whereNow(draft, nowMs, barCount)}</p>
      <div className="row marking">
        {byBar ? (
          <label>
            Next bar to mark
            <NumberInput value={nextBar} min={1} max={barCount} whole onChange={(bar) => bar && setNextBar(bar)} />
          </label>
        ) : (
          <label>
            Next part to mark
            <select value={nextPart?.key ?? ''} onChange={(e) => setChosenKey(e.target.value || null)}>
              {!nextPart && <option value="">{draft.playOrder.length > 0 ? 'All marked' : 'Add parts first'}</option>}
              {draft.playOrder.map((o, i) => (
                <option key={o.key} value={o.key}>
                  {i + 1}. {nameOf(o.sectionId)}
                </option>
              ))}
            </select>
          </label>
        )}
        <button type="button" className="go" onClick={mark} disabled={target === null}>
          {target === null ? 'Mark (M)' : `Mark ${target} (M)`}
        </button>
        <button type="button" onClick={undo} disabled={undos.length === 0}>
          Undo
        </button>
      </div>
      {marks.length > 0 && (
        <>
          <h3>Marks</h3>
          <ul className="list marks">
            {marks.map((m) => (
              <li key={m.id} className="row">
                <span className="grow">
                  {m.name} at {exactTime(m.ms)}
                </span>
                <button
                  type="button"
                  className="small"
                  aria-label={`${m.name}, 50 ms earlier`}
                  onClick={() => onChange((d) => m.set(d, Math.max(0, m.ms - NUDGE_MS)))}
                >
                  50 ms earlier
                </button>
                <button
                  type="button"
                  className="small"
                  aria-label={`${m.name}, 50 ms later`}
                  onClick={() => onChange((d) => m.set(d, m.ms + NUDGE_MS))}
                >
                  50 ms later
                </button>
                <button type="button" className="small" aria-label={`Remove the mark for ${m.name}`} onClick={() => onChange((d) => m.set(d, null))}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

/** What the marks say is playing, so a bad mark is easy to see. */
function whereNow(draft: Draft, nowMs: number, barCount: number): string {
  const nameOf = (id: string | undefined) => draft.sections.find((s) => s.id === id)?.name;
  if (!draft.tab) {
    const playing = recordingRanges(draft).findIndex((r) => r && nowMs >= r.startMs && nowMs < r.endMs);
    return playing === -1 ? 'Now: no part marked here' : `Now: ${nameOf(draft.playOrder[playing]!.sectionId)}`;
  }
  const exact = heardBarAt(draft.marks, nowMs);
  if (exact === null) return 'Mark two bars to see where you are.';
  // A tiny allowance, so a bar's own start isn't shown as the bar before.
  const bar = Math.floor(exact + 0.001);
  if (bar < 1) return 'Now: before bar 1';
  if (bar > barCount) return 'Now: after the last bar';
  const part = draft.playOrder.find((o) => o.heard && o.heard.start <= bar - 1 && o.heard.end >= bar - 1);
  return `Now: bar ${bar}${part ? `, ${nameOf(part.sectionId)}` : ''}`;
}
