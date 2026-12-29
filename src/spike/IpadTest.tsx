// Throwaway: delete after docs/ipad-test.md is decided.
import * as alphaTab from '@coderline/alphatab';
import { useCallback, useEffect, useRef, useState } from 'react';
import { packedName, readPack, writePack, type Pack } from '../pack/packFile';
import { SCHEMA_VERSION, type Song, type SyncPoint } from '../pack/schema';
import { requestPersistence } from '../storage/persistence';
import { openDatabase, type PracticeDatabase } from '../storage/database';
import { openSongStore, type SongStore, type SongSummary } from '../storage/songStore';
import { markingWarning, playedBars, syncPointFor, type PlayedBar } from '../tab/playedBars';

const SPEEDS = [0.5, 0.6, 0.8, 1];
const STANDARD_TUNING = { name: 'Standard', strings: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'] };

const STYLE = `
  .spike { font: 18px/1.5 system-ui, sans-serif; max-width: 1100px; margin: 0 auto; padding: 16px; }
  .spike section { border-top: 2px solid #999; margin-top: 24px; padding-top: 8px; }
  .spike button, .spike input, .spike select { font: inherit; min-height: 48px; margin: 4px 8px 4px 0; }
  .spike button { padding: 0 18px; }
  .spike button[aria-pressed='true'] { background: #1d4ed8; color: white; }
  .spike input[type='number'] { width: 90px; }
  .spike label { margin-right: 16px; }
  .spike audio { display: block; width: 100%; margin: 8px 0; }
  .spike [role='alert'] { color: #b91c1c; font-weight: 600; }
  .spike .tab { height: 60vh; overflow: auto; border: 1px solid #999; background: white; }
  .at-cursor-bar { background: rgba(255, 220, 0, 0.25); }
  .at-cursor-beat { background: #1d4ed8; width: 3px; }
  .at-selection div { background: rgba(29, 78, 216, 0.12); }
`;

const describe = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Makes the silent switch leave the tab sound alone (Safari only). */
function playThroughSilentSwitch() {
  const { audioSession } = navigator as Navigator & { audioSession?: { type: string } };
  if (audioSession) audioSession.type = 'playback';
}

function useObjectUrl(bytes: Uint8Array | null, type = '') {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!bytes) return;
    const created = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type }));
    setUrl(created);
    return () => {
      setUrl(null);
      URL.revokeObjectURL(created);
    };
  }, [bytes, type]);
  return url;
}

function audioType(name: string | null) {
  return name?.endsWith('.mp3') ? 'audio/mpeg' : name?.endsWith('.m4a') ? 'audio/mp4' : '';
}

export default function IpadTest() {
  const [store, setStore] = useState<SongStore | null>(null);
  const [songs, setSongs] = useState<SongSummary[]>([]);
  const [opened, setOpened] = useState<Pack | null>(null);
  const [persistence, setPersistence] = useState('checking');
  const [offlineReady, setOfflineReady] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    playThroughSilentSwitch();
    let current: PracticeDatabase | null = null;
    let cancelled = false;
    openDatabase().then(
      async (opening) => {
        if (cancelled) return opening.close();
        current = opening;
        const songStore = openSongStore(opening);
        setStore(songStore);
        setSongs(await songStore.list());
      },
      (e) => setError(describe(e)),
    );
    // Ready means the app has finished copying itself to this device.
    void navigator.serviceWorker?.ready.then(() => {
      if (!cancelled) setOfflineReady(true);
    });
    requestPersistence().then(setPersistence, (e) => setPersistence(describe(e)));
    return () => {
      cancelled = true;
      current?.close();
    };
  }, []);

  /** Returns what happened, as a message to show. */
  const save = useCallback(
    async (pack: Pack, replace: boolean): Promise<string> => {
      if (!store) return 'Storage is not open yet.';
      try {
        let result = await store.save(pack, { replace });
        if (result === 'exists') {
          if (!window.confirm(`"${pack.song.title}" is already saved. Replace it?`)) return 'Nothing was changed.';
          result = await store.save(pack, { replace: true });
        }
        if (result === 'storage-full') return 'Storage is full. Nothing was changed.';
        // Otherwise Practice would go on using the old marks.
        setOpened((open) => (open?.song.id === pack.song.id ? pack : open));
        setSongs(await store.list());
        return `Saved "${pack.song.title}".`;
      } catch (e) {
        return `Could not save: ${describe(e)}`;
      }
    },
    [store],
  );

  return (
    <main className="spike">
      <style>{STYLE}</style>
      <h1>iPad test</h1>
      {error && <p role="alert">{error}</p>}
      <MakePack onSave={(pack) => save(pack, true)} />
      <SavedSongs
        songs={songs}
        persistence={persistence}
        offlineReady={offlineReady}
        onAdd={(pack) => save(pack, false)}
        onOpen={async (id) => {
          try {
            setOpened((await store?.get(id)) ?? null);
            setError('');
          } catch (e) {
            setError(describe(e));
          }
        }}
      />
      {opened && <Practice key={`practice-${opened.song.id}`} pack={opened} />}
      {opened && <PlainPlayer key={`plain-${opened.song.id}`} pack={opened} />}
    </main>
  );
}

// ---------------------------------------------------------------- Block A

interface PickedFile {
  name: string;
  bytes: Uint8Array;
}

async function readPicked(input: HTMLInputElement): Promise<PickedFile | null> {
  const file = input.files?.[0];
  return file ? { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) } : null;
}

function MakePack({ onSave }: { onSave(pack: Pack): Promise<string> }) {
  const [id, setId] = useState(() => crypto.randomUUID());
  const [tab, setTab] = useState<PickedFile | null>(null);
  const [score, setScore] = useState<alphaTab.model.Score | null>(null);
  const [played, setPlayed] = useState<PlayedBar[]>([]);
  const [trackIndex, setTrackIndex] = useState(0);
  const [recording, setRecording] = useState<PickedFile | null>(null);
  const [bar, setBar] = useState(1);
  const [syncPoints, setSyncPoints] = useState<SyncPoint[]>([]);
  const [message, setMessage] = useState('');
  const audio = useRef<HTMLAudioElement>(null);
  const url = useObjectUrl(recording?.bytes ?? null, audioType(recording?.name.toLowerCase() ?? null));

  function startOver() {
    setId(crypto.randomUUID());
    setSyncPoints([]);
    setBar(1);
    setMessage('');
  }

  async function pickTab(input: HTMLInputElement) {
    try {
      const file = await readPicked(input);
      if (!file) return;
      const loaded = alphaTab.importer.ScoreLoader.loadScoreFromBytes(file.bytes);
      const bars = playedBars(loaded);
      startOver();
      setTab(file);
      setScore(loaded);
      setPlayed(bars);
      setTrackIndex(0);
    } catch (e) {
      setMessage(`Could not read that tab: ${describe(e)}`);
    }
  }

  async function pickRecording(input: HTMLInputElement) {
    try {
      const file = await readPicked(input);
      if (!file) return;
      startOver();
      setRecording(file);
    } catch (e) {
      setMessage(`Could not read that recording: ${describe(e)}`);
    }
  }

  function markBar() {
    if (!audio.current) return;
    const point = syncPointFor(played, bar, audio.current.currentTime);
    if (!point) {
      setMessage(`Played through, this song has bars 1 to ${played.length}.`);
      return;
    }
    setSyncPoints([...syncPoints, point]);
    setBar(bar + 4);
    setMessage('');
  }

  /** Goes through the real pack code, so what is saved is what a pack file would hold. */
  function build(): { bytes: Uint8Array; pack: Pack } | null {
    if (!tab || !score) {
      setMessage('Pick a tab first.');
      return null;
    }
    const song: Song = {
      schemaVersion: SCHEMA_VERSION,
      id,
      title: score.title.trim() || tab.name,
      artist: score.artist.trim() || null,
      key: null,
      tempo: null,
      capo: 0,
      tuning: tuningOf(score.tracks[trackIndex]),
      amp: null,
      chordShapes: [],
      sections: [
        {
          id: 'whole-song',
          name: 'Whole song',
          kind: 'riff',
          difficulty: 1,
          notes: null,
          lesson: null,
          practiceOccurrence: null,
        },
      ],
      playOrder: [
        {
          sectionId: 'whole-song',
          bars: { start: 0, end: score.masterBars.length - 1 },
          recording: null,
          chordPro: null,
          lengthBars: null,
        },
      ],
      learningOrder: ['whole-song'],
      syncPoints: recording ? syncPoints : [],
      files: {
        tab: packedName('tab', tab.name),
        trackIndex,
        recording: recording && packedName('recording', recording.name),
      },
    };
    const bytes = writePack({ song, tab: tab.bytes, recording: recording?.bytes ?? null });
    const result = readPack(bytes);
    if (!result.ok) {
      setMessage(result.message);
      return null;
    }
    return { bytes, pack: result.pack };
  }

  async function saveToDevice() {
    const built = build();
    if (!built) return;
    const warning = recording && markingWarning(syncPoints);
    const result = await onSave(built.pack);
    setMessage(warning ? `${result} ${warning}` : result);
  }

  function download() {
    const built = build();
    if (!built) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([new Uint8Array(built.bytes)], { type: 'application/zip' }));
    link.download = `${built.pack.song.title}.zip`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  }

  return (
    <section>
      <h2>A. Make a test pack</h2>
      <p>
        <label>
          Tab <input type="file" onChange={(e) => void pickTab(e.currentTarget)} />
        </label>
        <label>
          Recording <input type="file" accept="audio/*,.mp3,.m4a" onChange={(e) => void pickRecording(e.currentTarget)} />
        </label>
      </p>
      {score && score.tracks.length > 1 && (
        <label>
          Guitar track{' '}
          <select value={trackIndex} onChange={(e) => setTrackIndex(Number(e.target.value))}>
            {score.tracks.map((track, i) => (
              <option key={i} value={i}>
                {i + 1}. {track.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {url && <audio ref={audio} controls src={url} />}
      <p>
        <label>
          Bar, counted as you hear it{' '}
          <input type="number" min={1} value={bar} onChange={(e) => setBar(Math.trunc(e.target.valueAsNumber) || 1)} />
        </label>
        <button onClick={markBar} disabled={!score || !recording}>
          Mark bar
        </button>
        <button onClick={() => setSyncPoints(syncPoints.slice(0, -1))} disabled={syncPoints.length === 0}>
          Undo mark
        </button>
      </p>
      {score && played.length > score.masterBars.length && (
        <p>This tab has repeats. Keep counting up through them: the page works out which written bar it is.</p>
      )}
      {syncPoints.length > 0 && (
        <p>
          Marked:{' '}
          {syncPoints.map((p) => `written bar ${p.barIndex + 1}${p.barOccurence ? ` (time ${p.barOccurence + 1})` : ''} at ${(p.millisecondOffset / 1000).toFixed(1)}s`).join(', ')}
        </p>
      )}
      <button onClick={() => void saveToDevice()} disabled={!tab}>
        Save to this device
      </button>
      <button onClick={download} disabled={!tab}>
        Download pack
      </button>
      {message && <p role="status">{message}</p>}
    </section>
  );
}

function tuningOf(track: alphaTab.model.Track | undefined): Song['tuning'] {
  const notes = track?.staves[0]?.tuning ?? [];
  if (notes.length !== 6) return STANDARD_TUNING;
  const names = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  // alphaTab lists strings high to low; packs list them low to high.
  const strings = [...notes].reverse().map((note) => `${names[note % 12]}${Math.floor(note / 12) - 1}`);
  return { name: track?.staves[0]?.tuningName || strings.join(' '), strings };
}

// ---------------------------------------------------------------- Block B

function SavedSongs(props: {
  songs: SongSummary[];
  persistence: string;
  offlineReady: boolean;
  onAdd(pack: Pack): Promise<string>;
  onOpen(id: string): Promise<void>;
}) {
  const [message, setMessage] = useState('');

  async function add(input: HTMLInputElement) {
    try {
      const file = await readPicked(input);
      input.value = '';
      if (!file) return;
      const result = readPack(file.bytes);
      setMessage(result.ok ? await props.onAdd(result.pack) : result.message);
    } catch (e) {
      setMessage(describe(e));
    }
  }

  return (
    <section>
      <h2>B. Saved songs</h2>
      <p>
        Will the browser keep them? <strong>{props.persistence}</strong>
      </p>
      <p>
        Ready for offline? <strong>{props.offlineReady ? 'yes' : 'not yet'}</strong>
      </p>
      <label>
        Add song <input type="file" accept=".zip,application/zip" onChange={(e) => void add(e.currentTarget)} />
      </label>
      {message && <p role="status">{message}</p>}
      {props.songs.length === 0 && <p>No songs saved yet.</p>}
      <ul>
        {props.songs.map((song) => (
          <li key={song.id}>
            {song.title} ({song.tuningName}) <button onClick={() => void props.onOpen(song.id)}>Open</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------- Block C

function Practice({ pack }: { pack: Pack }) {
  const host = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [api, setApi] = useState<alphaTab.AlphaTabApi | null>(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [metronome, setMetronome] = useState(false);
  // alphaTab's full volume, 1, is a click about 29 dB quieter than the tab's own notes.
  // On the iPad 20 was still a little low. Above about 20 the first beat of each bar clips, which only makes it harsher.
  const [clickVolume, setClickVolume] = useState(25);
  const [source, setSource] = useState<'recording' | 'tab'>(pack.recording ? 'recording' : 'tab');
  const [loop, setLoop] = useState(false);
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(4);
  const [error, setError] = useState('');
  const [loopError, setLoopError] = useState('');

  useEffect(() => {
    if (!pack.tab || !host.current || !scroller.current) return;
    const base = import.meta.env.BASE_URL;
    const created = new alphaTab.AlphaTabApi(host.current, {
      core: { fontDirectory: `${base}font/` },
      player: {
        playerMode: alphaTab.PlayerMode.EnabledBackingTrackWithSynthesizer,
        soundFont: `${base}soundfont/default.sf3`,
        scrollElement: scroller.current,
      },
    });
    const report = (e: unknown) => setError(describe(e));
    created.error.on(report);
    created.soundFontLoadFailed.on(report);
    created.playerReady.on(() => setReady(true));
    created.playerStateChanged.on((e) => setPlaying(e.state === alphaTab.synth.PlayerState.Playing));
    try {
      const score = alphaTab.importer.ScoreLoader.loadScoreFromBytes(pack.tab, created.settings);
      if (pack.recording) {
        score.backingTrack = new alphaTab.model.BackingTrack();
        score.backingTrack.rawAudioFile = pack.recording;
        score.applyFlatSyncPoints(pack.song.syncPoints);
      }
      created.renderScore(score, [pack.song.files.trackIndex]);
    } catch (e) {
      report(e);
    }
    setApi(created);
    return () => {
      setApi(null);
      setReady(false);
      setError('');
      created.destroy();
    };
  }, [pack]);

  useEffect(() => {
    if (api && ready) api.playbackSpeed = speed;
  }, [api, ready, speed]);

  useEffect(() => {
    if (api && ready) api.metronomeVolume = metronome ? clickVolume : 0;
  }, [api, ready, metronome, clickVolume]);

  useEffect(() => {
    if (!api?.score || !ready) return;
    // The synthesizer stays on with the recording, because the metronome needs it. Only the notes are muted.
    api.isMediaEnabled = source === 'recording';
    api.changeTrackMute(api.score.tracks, source === 'recording');
  }, [api, ready, source]);

  useEffect(() => {
    if (!api || !ready) return;
    api.isLooping = loop;
    // Playback order, so repeated bars appear more than once.
    const bars = api.tickCache?.masterBars ?? [];
    const first = bars.findIndex((b) => b.masterBar.index === from - 1);
    const last = bars.findIndex((b, i) => i >= first && b.masterBar.index === to - 1);
    const valid = loop && first >= 0 && last >= 0;
    api.playbackRange = valid ? { startTick: bars[first]!.start, endTick: bars[last]!.end } : null;
    setLoopError(loop && !valid ? `Can't loop bars ${from} to ${to}.` : '');
  }, [api, ready, loop, from, to]);

  if (!pack.tab) return null;
  return (
    <section>
      <h2>C. Practice: {pack.song.title}</h2>
      {error && <p role="alert">{error}</p>}
      {loopError && <p role="alert">{loopError}</p>}
      {pack.recording && <p>Bars marked: {pack.song.syncPoints.length}</p>}
      <div>
        <button onClick={() => api?.playPause()} disabled={!ready}>
          {playing ? 'Pause' : 'Play'}
        </button>
        <button onClick={() => api?.stop()} disabled={!ready}>
          Back to start
        </button>
        <SpeedButtons speed={speed} onChange={setSpeed} />
      </div>
      <div>
        <button aria-pressed={loop} onClick={() => setLoop(!loop)}>
          Loop
        </button>
        <label>
          from bar <input type="number" min={1} value={from} onChange={(e) => setFrom(e.target.valueAsNumber || 1)} />
        </label>
        <label>
          to bar <input type="number" min={1} value={to} onChange={(e) => setTo(e.target.valueAsNumber || 1)} />
        </label>
        <button aria-pressed={metronome} onClick={() => setMetronome(!metronome)}>
          Metronome
        </button>
        <label>
          Click volume: {clickVolume}{' '}
          <input
            type="range"
            min={1}
            max={40}
            value={clickVolume}
            onChange={(e) => setClickVolume(e.target.valueAsNumber)}
          />
        </label>
        <button aria-pressed={source === 'recording'} disabled={!pack.recording} onClick={() => setSource('recording')}>
          Recording
        </button>
        <button aria-pressed={source === 'tab'} onClick={() => setSource('tab')}>
          Tab sound
        </button>
      </div>
      <div className="tab" ref={scroller}>
        <div ref={host} />
      </div>
    </section>
  );
}

function SpeedButtons({ speed, onChange }: { speed: number; onChange(speed: number): void }) {
  return SPEEDS.map((s) => (
    <button key={s} aria-pressed={s === speed} onClick={() => onChange(s)}>
      {s * 100}%
    </button>
  ));
}

// ---------------------------------------------------------------- Block D

function PlainPlayer({ pack }: { pack: Pack }) {
  const audio = useRef<HTMLAudioElement>(null);
  const url = useObjectUrl(pack.recording, audioType(pack.song.files.recording));
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(false);
  const [from, setFrom] = useState(0);
  const [to, setTo] = useState(10);

  useEffect(() => {
    if (!audio.current) return;
    audio.current.preservesPitch = true;
    audio.current.defaultPlaybackRate = speed;
    audio.current.playbackRate = speed;
  }, [speed, url]);

  useEffect(() => {
    if (!loop || to <= from) return;
    let frame = 0;
    // Checked every frame, because the timeupdate event only comes about four times a second.
    const check = () => {
      const element = audio.current;
      if (element && !element.paused && (element.currentTime >= to || element.currentTime < from)) {
        element.currentTime = from;
      }
      frame = requestAnimationFrame(check);
    };
    frame = requestAnimationFrame(check);
    return () => cancelAnimationFrame(frame);
  }, [loop, from, to]);

  if (!url) return null;
  return (
    <section>
      <h2>D. Plain player: {pack.song.title}</h2>
      <audio ref={audio} controls src={url} />
      <SpeedButtons speed={speed} onChange={setSpeed} />
      <div>
        <button aria-pressed={loop} onClick={() => setLoop(!loop)}>
          Loop
        </button>
        <label>
          from second{' '}
          <input type="number" min={0} step={0.1} value={from} onChange={(e) => setFrom(e.target.valueAsNumber || 0)} />
        </label>
        <label>
          to second{' '}
          <input type="number" min={0} step={0.1} value={to} onChange={(e) => setTo(e.target.valueAsNumber || 0)} />
        </label>
      </div>
    </section>
  );
}
