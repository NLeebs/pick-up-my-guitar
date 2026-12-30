import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Pack } from '../pack/packFile';
import type { Song } from '../pack/schema';
import { chordPlayer } from '../players/chordPlayer';
import type { Player } from '../players/player';
import { recordingPlayer } from '../players/recordingPlayer';
import type { TabPlayer } from '../players/tabPlayer';
import { setState } from '../practice/progress';
import { MARKS_NEEDED } from '../song/material';
import { lineTimes, partAt, timelineOf } from '../song/timeline';
import { progressOf } from '../storage/practiceStore';
import { ChordSheet } from './ChordSheet';
import { ampText, Header } from './parts';
import { SpeedControl } from './SpeedControl';
import { usePlayer, usePlayerState } from './usePlayer';
import { dayNow, useSongs } from './useSongs';
import { useWakeLock } from './useWakeLock';

/** Closer than this to the start of a part, Back goes to the part before. */
const JUST_STARTED_MS = 2000;

/** Plays a whole song. `onDone` runs after the question at the end. */
export function PlayAlong(props: {
  song: Song;
  back: string;
  onDone(): void;
  /** Buttons for the top right. */
  children?: ReactNode;
}) {
  const { song, back, onDone, children } = props;
  const { settings, loadPack } = useSongs();
  const [asking, setAsking] = useState(false);
  const [speed, setSpeed] = useState(100);
  const [following, setFollowing] = useState(true);
  const [problem, setProblem] = useState('');
  const scroller = useRef<HTMLDivElement>(null);
  const tabHost = useRef<HTMLDivElement>(null);
  useWakeLock();

  const timeline = useMemo(() => timelineOf(song), [song]);
  const hasChords = song.playOrder.some((o) => o.chordPro?.trim());
  const showsTab = !hasChords && song.files.tab !== null;
  const hasRecording = song.files.recording !== null;
  /** Whether the words can follow along. */
  const isTimed = timeline.source === (hasRecording ? 'recording' : 'tempo');
  const lines = useMemo(
    () => song.playOrder.map((o, i) => {
      const part = timeline.parts[i];
      return part ? lineTimes(o.chordPro ?? '', part.endMs - part.startMs) : [];
    }),
    [song, timeline],
  );

  const player = usePlayer<Player>(async () => {
    if (!showsTab && !hasRecording) {
      if (timeline.source !== 'tempo') return null;
      const lengthMs = Math.max(...timeline.parts.map((p) => p?.endMs ?? 0));
      return () => chordPlayer({ tempo: song.tempo!, lengthMs });
    }
    let pack: Pack | null = null;
    try {
      pack = await loadPack(song.id);
    } catch {
      // Said below.
    }
    if (!pack) {
      setProblem("This song's files can't be opened. Add the song again.");
      return null;
    }
    const files = pack;
    if (!showsTab) {
      return () => recordingPlayer({ bytes: files.recording!, name: song.files.recording!, range: null, tempo: song.tempo });
    }
    const { tabPlayer } = await import('../players/tabPlayer');
    const withRecording = hasRecording && song.syncPoints.length >= MARKS_NEEDED;
    return () =>
      tabPlayer({ pack: files, occurrenceIndex: null, withRecording, host: tabHost.current!, scroller: scroller.current! });
  }, [song.id]);
  const tab = player && 'currentPart' in player ? (player as TabPlayer) : null;

  const ready = usePlayerState(player, (s) => s.ready);
  const playing = usePlayerState(player, (s) => s.playing);
  const countingIn = usePlayerState(player, (s) => s.countingIn);
  const ended = usePlayerState(player, (s) => s.loops > 0);
  const error = usePlayerState(player, (s) => s.error);
  /** The part and the line in it, as one plain value. */
  const place = usePlayerState(player, ({ positionMs }) => {
    if (tab) return String(tab.currentPart() ?? '');
    if (!isTimed) return '';
    const part = partAt(timeline, positionMs);
    if (part === null) return '';
    const ms = positionMs - timeline.parts[part]!.startMs;
    return `${part} ${lines[part]!.findLast((l) => l.startMs <= ms)?.line ?? ''}`;
  });
  const [partText, lineText] = place.split(' ');
  const part = partText ? Number(partText) : null;
  const line = lineText ? Number(lineText) : null;

  useEffect(() => player?.setSpeed(speed), [player, ready, speed]);
  useEffect(() => {
    player?.setLooping(false);
    player?.setCountIn(settings.countIn ? settings.clickVolume : 0);
  }, [player, ready, settings.countIn, settings.clickVolume]);
  useEffect(() => {
    if (ended) setAsking(true);
  }, [ended]);

  useEffect(() => {
    if (!following || showsTab || !scroller.current) return;
    const box = scroller.current;
    const now = box.querySelector<HTMLElement>('.line.on') ?? box.querySelector<HTMLElement>('[data-now]');
    if (now) box.scrollTo({ top: now.offsetTop - box.clientHeight * 0.25, behavior: 'smooth' });
  }, [place, following, showsTab]);

  function jump(index: number, toLine: number) {
    const start = timeline.parts[index]?.startMs;
    if (start === undefined) return;
    player?.seek(start + (lines[index]!.find((l) => l.line === toLine)?.startMs ?? 0));
    setFollowing(true);
  }

  function backOnePart() {
    if (!player || part === null) return;
    const from = player.getState().positionMs;
    if (tab) {
      tab.seekToPart(part);
      if (from - tab.getState().positionMs < JUST_STARTED_MS && part > 0) tab.seekToPart(part - 1);
      return;
    }
    const start = timeline.parts[part]!.startMs;
    const earlier = timeline.parts.filter((p) => p && p.startMs < start).map((p) => p!.startMs);
    player.seek(from - start < JUST_STARTED_MS && earlier.length > 0 ? Math.max(...earlier) : start);
    setFollowing(true);
  }

  function finish() {
    player?.pause();
    setAsking(true);
  }

  function keepPlaying() {
    // So that reaching the end again asks again.
    player?.resetLoops();
    setAsking(false);
  }

  const nameOf = (index: number) => song.sections.find((s) => s.id === song.playOrder[index]?.sectionId)?.name;
  const current = part ?? 0;
  const next = nameOf(current + 1);
  const amp = ampText(song.amp);
  const hint = hasRecording && !isTimed && !showsTab
    ? "The recording isn't marked, so scroll the words by hand."
    : !isTimed && !showsTab
      ? 'This song has no tempo, so scroll it by hand.'
      : timeline.source === 'tempo' && !showsTab
        ? 'Timing is estimated. Tap a line to jump to it.'
        : showsTab
          ? ''
          : 'Tap a line to jump to it.';

  return (
    <div className={asking ? 'play-along asking' : 'play-along'}>
      <Header
        title={(isTimed || showsTab) && nameOf(current) ? nameOf(current)! : song.title}
        note={isTimed || showsTab ? `${song.title}. Next: ${next ?? 'the end'}` : song.tuning.name}
        back={back}
      >
        {amp && <span className="soft">{amp}</span>}
        {children}
        <button type="button" onClick={finish}>
          Finish
        </button>
      </Header>
      {(problem || error) && (
        <p className="problem" role="alert">
          {problem || error}
        </p>
      )}
      <div
        className="music large"
        ref={scroller}
        onWheel={() => setFollowing(false)}
        onTouchMove={() => setFollowing(false)}
      >
        {showsTab ? (
          <div ref={tabHost} className="tab" />
        ) : (
          song.playOrder.map((o, i) => (
            <section key={i} aria-label={nameOf(i)} data-now={isTimed && i === part ? '' : undefined}>
              <h3>{nameOf(i)}</h3>
              <ChordSheet
                text={o.chordPro ?? ''}
                activeLine={i === part ? line : null}
                onLine={isTimed && timeline.parts[i] ? (toLine) => jump(i, toLine) : undefined}
              />
            </section>
          ))
        )}
      </div>
      <div className="dock">
        <div className="row">
          {player && (
            <>
              <button type="button" className="main play" disabled={!ready} onClick={() => (playing ? player.pause() : player.play())}>
                {countingIn ? 'Counting in' : playing ? 'Pause' : 'Play'}
              </button>
              {(isTimed || showsTab) && (
                <button type="button" onClick={backOnePart}>
                  Back one section
                </button>
              )}
              <SpeedControl speed={speed} onChange={setSpeed} />
            </>
          )}
          {!following && isTimed && !showsTab && (
            <button type="button" onClick={() => setFollowing(true)}>
              Follow
            </button>
          )}
          <p className="soft grow">{hint}</p>
        </div>
      </div>
      {/* Over the song, which stays as it was in case the owner goes back to it. */}
      {asking && (
        <div className="question">
          <Rough song={song} onBack={keepPlaying} onDone={onDone} />
        </div>
      )}
    </div>
  );
}

function Rough({ song, onBack, onDone }: { song: Song; onBack(): void; onDone(): void }) {
  const { updateRecord, updateSettings } = useSongs();
  const [rough, setRough] = useState<string[]>([]);

  async function save() {
    const today = dayNow();
    const isSaved = await updateRecord(song.id, (record) => ({
      ...record,
      lastPlayed: today,
      sections: {
        ...record.sections,
        ...Object.fromEntries(rough.map((id) => [id, setState(progressOf(record, id), 'rusty', today)])),
      },
    }));
    if (!isSaved) return;
    await updateSettings((s) => (s.firstUsed ? s : { ...s, firstUsed: today }));
    onDone();
  }

  return (
    <>
      <Header title="Which sections were rough?" note={song.title}>
        <button type="button" onClick={onBack}>
          Keep playing
        </button>
      </Header>
      <div className="body">
        <p className="big">They'll come back as warm-ups.</p>
        <div className="tiles">
          {song.sections.map(({ id, name }) => (
            <button
              key={id}
              type="button"
              aria-pressed={rough.includes(id)}
              onClick={() => setRough(rough.includes(id) ? rough.filter((r) => r !== id) : [...rough, id])}
            >
              {name}
            </button>
          ))}
        </div>
        <button type="button" className="main wide" onClick={() => void save()}>
          {rough.length > 0 ? 'Save' : 'None, all good'}
        </button>
      </div>
    </>
  );
}
