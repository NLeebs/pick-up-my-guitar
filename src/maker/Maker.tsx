import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChordShapes } from './ChordShapes';
import { AddMaterial } from './AddMaterial';
import { emptyDraft, isBlank, losesMarks, setRecording, setTab, type Draft } from './draft';
import { openDraftStore, type DraftStore } from './draftStore';
import { Step } from './fields';
import { kindOfFile, loadTab, PROBLEMS, recordingLength } from './files';
import './maker.css';
import { MarkRecording } from './MarkRecording';
import { checkDraft, exportPack, openPack } from './packDraft';
import { SectionList } from './SectionList';
import { SongDetails } from './SongDetails';
import { Export, ExportButton, Sound, Timing, type ExportState } from './SoundAndExport';
import { markersIn, readTab } from './tabMaterial';
import { TabParts, TrackPicker } from './TabParts';

const SAVED = 'Saved in this browser';
const FULL = 'This browser is out of space. Export now to keep your work.';
const NOT_SAVED = "This browser can't save your work. Export before you close this page.";

/** The draft, saved in the browser within half a second of any change. */
function useDraft() {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [status, setStatus] = useState('');
  const latest = useRef<Draft | null>(null);
  /** The last draft handed to the store, and the last one it confirmed. */
  const sent = useRef<Draft | null>(null);
  const kept = useRef<Draft | null>(null);
  const store = useRef<DraftStore | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const save = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const current = latest.current;
    if (!store.current || !current || current === sent.current) return;
    sent.current = current;
    try {
      const result = await store.current.save(current);
      if (result === 'saved') kept.current = current;
      else sent.current = null;
      setStatus(result === 'saved' ? SAVED : FULL);
    } catch {
      sent.current = null;
      setStatus(NOT_SAVED);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    let opened: DraftStore | null = null;
    (async () => {
      let loaded: Draft | null = null;
      try {
        opened = await openDraftStore();
        if (cancelled) return opened.close();
        loaded = await opened.load();
      } catch {
        if (!cancelled) setStatus(NOT_SAVED);
      }
      if (cancelled) return;
      store.current = opened;
      latest.current = loaded ?? emptyDraft();
      sent.current = kept.current = latest.current;
      setDraft(latest.current);
      if (loaded && !isBlank(loaded)) setStatus(SAVED);
    })();
    return () => {
      cancelled = true;
      const closing = store.current;
      // Closing waits for a save that has started.
      void save().finally(() => closing?.close());
      store.current = null;
    };
  }, [save]);

  useEffect(() => {
    const now = () => void save();
    // A page that is closing may not finish saving, so the browser asks before leaving with unsaved changes.
    const leaving = (event: BeforeUnloadEvent) => {
      if (latest.current === kept.current) return;
      void save();
      event.preventDefault();
    };
    document.addEventListener('visibilitychange', now);
    window.addEventListener('pagehide', now);
    window.addEventListener('beforeunload', leaving);
    return () => {
      document.removeEventListener('visibilitychange', now);
      window.removeEventListener('pagehide', now);
      window.removeEventListener('beforeunload', leaving);
    };
  }, [save]);

  const change = useCallback((update: (draft: Draft) => Draft) => {
    if (!latest.current) return;
    latest.current = update(latest.current);
    setDraft(latest.current);
    // Not restarted by later changes, or steady typing would never be saved.
    timer.current ??= setTimeout(() => void save(), 500);
  }, [save]);

  return { draft, change, latest, status };
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

export default function Maker() {
  const { draft, change, latest, status } = useDraft();
  if (!draft) return <p>Loading…</p>;
  return <Page draft={draft} change={change} latest={latest} status={status} />;
}

function Page({ draft, change, latest, status }: ReturnType<typeof useDraft> & { draft: Draft }) {
  const [problems, setProblems] = useState<string[]>([]);
  const [exported, setExported] = useState<{ draft: Draft; message: string | null; problem: string | null } | null>(null);
  /** Packs opened so far. A pack of the same song has the same id. */
  const [opens, setOpens] = useState(0);
  const picker = useRef<HTMLInputElement>(null);

  const tabBytes = draft.tab?.bytes;
  const tab = useMemo(() => {
    try {
      return tabBytes ? loadTab(tabBytes) : null;
    } catch {
      return null;
    }
  }, [tabBytes]);

  async function readFile(file: File) {
    const kind = kindOfFile(file.name);
    if (kind === 'locked') throw new Error(PROBLEMS.locked);
    const bytes = new Uint8Array(await file.arrayBuffer());

    if (kind === 'pack') {
      const result = openPack(bytes, (packed) => loadTab(packed).played);
      if (!result.ok) throw new Error(result.message);
      let opened = result.draft;
      if (opened.recording) {
        // A pack doesn't hold the recording's length, so ask the audio itself.
        const durationMs = await recordingLength(opened.recording.name, opened.recording.bytes).catch(() => null);
        if (durationMs) opened = { ...opened, recording: { ...opened.recording, durationMs } };
      }
      if (!isBlank(latest.current!) && !window.confirm('Open this pack? It takes the place of the song you are working on. Export that song first to keep it.')) return;
      change(() => opened);
      setOpens((n) => n + 1);
    } else if (kind === 'recording') {
      const durationMs = await recordingLength(file.name, bytes);
      const recording = { name: file.name, bytes, durationMs };
      const question = "Replace the recording? The new one isn't the same length, so your marks will be removed.";
      if (losesMarks(latest.current!, recording) && !window.confirm(question)) return;
      change((d) => setRecording(d, recording));
    } else {
      const { score, tracks } = loadTab(bytes);
      const question = 'Replace the tab? Its part starts and the bars you marked will be replaced by what is in the new file.';
      if (latest.current!.tab && !window.confirm(question)) return;
      const trackIndex = tracks[0]!.index;
      change((d) => setTab(d, { name: file.name, bytes, trackIndex }, readTab(score, trackIndex, markersIn(score))));
    }
  }

  async function readFiles(files: File[]) {
    setProblems([]);
    // A pack replaces everything, so it goes first.
    const order = [...files].sort((a, b) => Number(kindOfFile(b.name) === 'pack') - Number(kindOfFile(a.name) === 'pack'));
    for (const file of order) {
      try {
        await readFile(file);
      } catch (error) {
        setProblems((before) => [...before, `${file.name}: ${messageOf(error)}`]);
      }
    }
  }

  function newSong() {
    if (!isBlank(draft) && !window.confirm('Start a new song? This one will be removed from this browser. Export it first to keep it.')) return;
    setProblems([]);
    change(emptyDraft);
  }

  function download() {
    try {
      const result = exportPack(draft, tab?.played ?? []);
      if (!result.ok) {
        setExported({ draft, message: null, problem: result.missing.join(' ') });
        return;
      }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([new Uint8Array(result.bytes)], { type: 'application/zip' }));
      link.download = result.fileName;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
      setExported({ draft, message: `Saved ${result.fileName}.`, problem: null });
    } catch (error) {
      setExported({ draft, message: null, problem: `Could not export: ${messageOf(error)}` });
    }
  }

  const { missing, warnings } = checkDraft(draft);
  // What the last export said stops being true once something changes.
  const last = exported?.draft === draft ? exported : null;
  const exporting: ExportState = { missing, message: last?.message ?? null, problem: last?.problem ?? null, onExport: download };
  const step = { draft, onChange: change };

  return (
    <div
      className="maker"
      // Otherwise a file dropped beside the drop area would open in place of this page.
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => e.preventDefault()}
    >
      <header className="top">
        <h1>Make a song pack</h1>
        <span className={status && status !== SAVED ? 'problem' : 'soft'} role="status">
          {status}
        </span>
        <button type="button" onClick={() => picker.current?.click()}>
          Open a pack
        </button>
        <input
          ref={picker}
          type="file"
          accept=".zip,application/zip"
          hidden
          onChange={(e) => {
            void readFiles([...(e.currentTarget.files ?? [])]);
            e.currentTarget.value = '';
          }}
        />
        <button type="button" onClick={newSong}>
          New song
        </button>
      </header>
      {/* A new song or pack starts every step afresh. */}
      <div className="page" key={`${draft.id} ${opens}`}>
        <main>
          <AddMaterial {...step} problems={problems} barCount={tab?.score.masterBars.length ?? 0} onFiles={(files) => void readFiles(files)}>
            {tab && <TrackPicker {...step} tab={tab} />}
          </AddMaterial>
          <Step number={2} title="Check the draft">
            <SongDetails {...step} />
            {tab && <TabParts {...step} tab={tab} />}
            <SectionList {...step} />
            <ChordShapes {...step} />
          </Step>
          <Timing {...step} />
          <MarkRecording {...step} barCount={tab?.played.length ?? 0} />
          <Sound {...step} />
          <Export {...exporting} />
        </main>
        <SidePanel draft={draft} warnings={warnings} exporting={exporting} />
      </div>
    </div>
  );
}

const FIELD_OF: Record<string, string> = { 'A title': 'maker-title', 'A tuning': 'maker-tuning' };

function goTo(missing: string) {
  const field = document.getElementById(FIELD_OF[missing] ?? 'maker-add');
  field?.scrollIntoView({ block: 'center' });
  field?.focus({ preventScroll: true });
}

function SidePanel({ draft, warnings, exporting }: { draft: Draft; warnings: string[]; exporting: ExportState }) {
  const { missing } = exporting;
  const later = [
    draft.tempo === null && 'Tempo',
    !draft.tab && 'Tab',
    !draft.recording && 'Recording',
    !draft.amp && 'Amp sound',
  ].filter((item) => item !== false);
  return (
    <aside className="side" aria-label="What is left to do">
      <h2>{missing.length > 0 ? 'Still missing' : 'Ready to export'}</h2>
      {missing.length > 0 && (
        <ul>
          {missing.map((item) => (
            <li key={item}>
              <button type="button" className="need" onClick={() => goTo(item)}>
                {item}
              </button>
            </li>
          ))}
        </ul>
      )}
      {warnings.length > 0 && (
        <>
          <h3>Worth checking</h3>
          {warnings.map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
        </>
      )}
      {later.length > 0 && (
        <>
          <h3>You can add later</h3>
          <ul>
            {later.map((item) => (
              <li key={item} className="soft">
                {item}
              </li>
            ))}
          </ul>
        </>
      )}
      <ExportButton {...exporting} />
    </aside>
  );
}
