import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Pack } from '../pack/packFile';
import type { Song } from '../pack/schema';
import { chordPlayer } from '../players/chordPlayer';
import { lessonPlayer } from '../players/lessonPlayer';
import type { Player } from '../players/player';
import { recordingPlayer } from '../players/recordingPlayer';
import type { TabPlayer, TabSource } from '../players/tabPlayer';
import { rate, workingSpeed, type Progress, type Rating } from '../practice/progress';
import { chordNames } from '../song/chordPro';
import { materialOf, type View } from '../song/material';
import { estimatedLength, lineTimes } from '../song/timeline';
import { hasPracticed, progressOf, type SongRecord } from '../storage/practiceStore';
import { ChordDiagrams } from './ChordDiagram';
import { ChordSheet } from './ChordSheet';
import { ampText, capoText, dayText, DOUBLE_TAP_MS, Header } from './parts';
import { SpeedControl } from './SpeedControl';
import { usePlayer, usePlayerState } from './usePlayer';
import { dayNow, useSongs } from './useSongs';
import { useWakeLock } from './useWakeLock';

const LOOPS_PER_ROUND = 4;
const RATINGS: [Rating, string][] = [
  ['clean', 'Clean'],
  ['nearly', 'Nearly'],
  ['not-yet', 'Not yet'],
];
const VIEW_NAMES: Record<View, string> = { tab: 'Tab', chords: 'Chords', recording: 'Recording', lesson: 'Lesson' };
/** YouTube only plays at certain speeds. */
const LESSON_SPEEDS = [50, 75, 100];

/** Practices one section, or only shows and plays it when looking up a forgotten part. */
export function SectionPractice(props: {
  song: Song;
  record: SongRecord;
  sectionId: string;
  mode: 'practice' | 'look-up';
  back: string;
  /** Buttons for the top right. */
  children?: ReactNode;
}) {
  const { song, record, sectionId, mode, back, children } = props;
  const { settings, updateSettings, loadPack } = useSongs();
  const section = song.sections.find((s) => s.id === sectionId)!;
  const material = useMemo(() => materialOf(song, sectionId), [song, sectionId]);
  const { occurrence, occurrenceIndex, loops, views, tabHasRecording } = material;

  const [view, setView] = useState<View | null>(views[0] ?? null);
  const [speed, setSpeed] = useState(() => workingSpeed(progressOf(record, sectionId)));
  const [lessonSpeed, setLessonSpeed] = useState(100);
  const [looping, setLooping] = useState(true);
  const [source, setSource] = useState<TabSource>(tabHasRecording ? 'recording' : 'tab');
  const [problem, setProblem] = useState('');
  const tabHost = useRef<HTMLDivElement>(null);
  const tabScroller = useRef<HTMLDivElement>(null);
  const lessonHost = useRef<HTMLDivElement>(null);
  useWakeLock();

  const lengthMs = occurrence && estimatedLength(occurrence, song.tempo);
  const main = usePlayer<Player>(async () => {
    if (loops === 'chords') return () => chordPlayer({ tempo: song.tempo!, lengthMs: lengthMs! });
    if (loops !== 'tab' && loops !== 'recording') return null;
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
    if (loops === 'recording') {
      return () =>
        recordingPlayer({ bytes: files.recording!, name: song.files.recording!, range: occurrence!.recording, tempo: song.tempo });
    }
    const { tabPlayer } = await import('../players/tabPlayer');
    return () =>
      tabPlayer({ pack: files, occurrenceIndex, withRecording: tabHasRecording, host: tabHost.current!, scroller: tabScroller.current! });
  }, [song.id, sectionId]);

  const showsLesson = view === 'lesson';
  const lesson = usePlayer(
    async () => (showsLesson && section.lesson ? () => lessonPlayer({ lesson: section.lesson!, host: lessonHost.current! }) : null),
    [showsLesson],
  );
  const player = showsLesson ? lesson : main;

  const ready = usePlayerState(player, (s) => s.ready);
  const playing = usePlayerState(player, (s) => s.playing);
  const countingIn = usePlayerState(player, (s) => s.countingIn);
  const round = usePlayerState(player, (s) => Math.min(s.loops, LOOPS_PER_ROUND));
  const error = usePlayerState(player, (s) => s.error);

  // Set again once ready, because a player can only take some of these then.
  useEffect(() => player?.setSpeed(showsLesson ? lessonSpeed : speed), [player, ready, showsLesson, lessonSpeed, speed]);
  useEffect(() => player?.setLooping(looping), [player, ready, looping]);
  useEffect(
    () => player?.setClick(settings.metronome ? settings.clickVolume : 0),
    [player, ready, settings.metronome, settings.clickVolume],
  );
  useEffect(
    () => player?.setCountIn(settings.countIn ? settings.clickVolume : 0),
    [player, ready, settings.countIn, settings.clickVolume],
  );
  useEffect(() => {
    if (player && 'setSource' in player) (player as TabPlayer).setSource(source);
  }, [player, ready, source]);

  function show(next: View) {
    player?.pause();
    setView(next);
  }

  const chordPro = occurrence?.chordPro ?? '';
  const amp = ampText(song.amp);
  const hasClicks = loops === 'tab' || loops === 'chords';
  const hasCountIn = hasClicks || (loops === 'recording' && song.tempo !== null);
  const toggle = (name: 'metronome' | 'countIn') => () => void updateSettings((s) => ({ ...s, [name]: !s[name] }));

  return (
    <>
      <Header title={section.name} note={song.title} back={back}>
        {children}
      </Header>
      <div className="info">
        <span>
          Tuning <b>{song.tuning.name}</b>
        </span>
        {song.capo > 0 && <b>{capoText(song.capo)}</b>}
        {amp && (
          <span>
            Amp <b>{amp}</b>
          </span>
        )}
        <span className="grow part-note">
          {section.notes && (
            <>
              Note <b>{section.notes}</b>
            </>
          )}
        </span>
        {views.length > 1 && (
          <span className="segments" role="group" aria-label="View">
            {views.map((v) => (
              <button key={v} type="button" aria-pressed={v === view} onClick={() => show(v)}>
                {VIEW_NAMES[v]}
              </button>
            ))}
          </span>
        )}
      </div>
      {(problem || error) && (
        <p className="problem" role="alert">
          {problem || error}
        </p>
      )}
      <div className="music layers">
        {/* Stays in place under the other views, because it can only be drawn while it has a size. */}
        <div className="scroll" ref={tabScroller}>
          {loops === 'tab' && <div ref={tabHost} className="tab" inert={view !== 'tab'} />}
        </div>
        {view === 'chords' && (
          <div className="over">
            <ChordDiagrams names={chordNames(chordPro)} song={song} />
            <FollowedChords
              text={chordPro}
              player={main}
              // The tab keeps bars, not milliseconds, so there it follows as a share of the whole.
              lengthMs={loops === 'recording' ? occurrence!.recording!.endMs - occurrence!.recording!.startMs : (lengthMs ?? 1)}
              fromMs={loops === 'recording' ? occurrence!.recording!.startMs : 0}
            />
          </div>
        )}
        {showsLesson && <div className="over lesson" ref={lessonHost} />}
        {view === 'recording' && <p className="empty">Play along with the recording.</p>}
        {view === null && <p className="empty">There is nothing to show for this section yet.</p>}
      </div>
      <div className="dock">
        {player && (
          <div className="row">
            <button type="button" className="main play" disabled={!ready} onClick={() => (playing ? player.pause() : player.play())}>
              {countingIn ? 'Counting in' : playing ? 'Pause' : 'Play'}
            </button>
            {showsLesson ? (
              <span className="segments" role="group" aria-label="Lesson speed">
                {LESSON_SPEEDS.map((s) => (
                  <button key={s} type="button" aria-pressed={s === lessonSpeed} onClick={() => setLessonSpeed(s)}>
                    {s}%
                  </button>
                ))}
              </span>
            ) : (
              <SpeedControl speed={speed} onChange={setSpeed} />
            )}
            <button type="button" aria-pressed={looping} onClick={() => setLooping(!looping)}>
              Loop
            </button>
            {!showsLesson && (
              <>
                {hasClicks && (
                  <button type="button" aria-pressed={settings.metronome} onClick={toggle('metronome')}>
                    Metronome
                  </button>
                )}
                {hasCountIn && (
                  <button type="button" aria-pressed={settings.countIn} onClick={toggle('countIn')}>
                    Count-in
                  </button>
                )}
                {hasCountIn && (settings.metronome || settings.countIn) && <ClickVolume />}
                {tabHasRecording && (
                  <span className="segments" role="group" aria-label="Sound">
                    <button type="button" aria-pressed={source === 'recording'} onClick={() => setSource('recording')}>
                      Recording
                    </button>
                    <button type="button" aria-pressed={source === 'tab'} onClick={() => setSource('tab')}>
                      Tab sound
                    </button>
                  </span>
                )}
              </>
            )}
          </div>
        )}
        {loops === 'chords' && !showsLesson && <p className="soft">Timing is estimated.</p>}
        {loops === 'tab' && song.files.recording && !tabHasRecording && (
          <p className="soft">The recording isn't marked, so it can't follow the tab. Mark it in the pack maker.</p>
        )}
        {mode === 'practice' && (
          <RatingRow
            {...{ song, record, sectionId, player, round }}
            speed={speed}
            // Watching a lesson at full speed doesn't mean the section was played that fast.
            played={material.selfRated ? null : showsLesson ? Math.min(lessonSpeed, speed) : speed}
            onSpeed={setSpeed}
            hasRounds={player !== null}
          />
        )}
      </div>
    </>
  );
}

function ClickVolume() {
  const { settings, updateSettings } = useSongs();
  return (
    <label className="volume">
      Click volume
      <input
        type="range"
        min={1}
        max={40}
        value={settings.clickVolume}
        onChange={(e) => {
          const clickVolume = e.target.valueAsNumber;
          void updateSettings((s) => ({ ...s, clickVolume }));
        }}
      />
    </label>
  );
}

function FollowedChords(props: { text: string; player: Player | null; lengthMs: number; fromMs: number }) {
  const { text, player, lengthMs, fromMs } = props;
  const lines = useMemo(() => lineTimes(text, lengthMs), [text, lengthMs]);
  /** The line and the piece in it, as one plain value. */
  const place = usePlayerState(player, (state) => {
    if (!player || (!state.playing && state.loops === 0)) return '';
    const ms = 'fraction' in player ? (player as TabPlayer).fraction() * lengthMs : state.positionMs - fromMs;
    const line = lines.findLast((l) => l.startMs <= ms);
    return line ? `${line.line} ${line.chords.findLast((c) => c.startMs <= ms)?.piece ?? ''}` : '';
  });
  const [line, piece] = place.split(' ');
  return <ChordSheet text={text} activeLine={line ? Number(line) : null} activePiece={piece ? Number(piece) : null} />;
}

function ratedText(rating: Rating, before: Progress, after: Progress, speed: number | null): string {
  if (after.state === 'solid' && after.due) return `Solid. Next review ${dayText(after.due)}.`;
  const name = RATINGS.find(([value]) => value === rating)![1];
  if (before.state === 'solid') return `${name}. Marked rusty.`;
  if (speed === null) return `${name}. Saved.`;
  const next = workingSpeed(after);
  if (next === speed) return `${name}. Staying at ${next}%.`;
  return next > speed ? `${name}. Up to ${next}%.` : `${name}. Down to ${next}%.`;
}

function RatingRow(props: {
  song: Song;
  sectionId: string;
  player: Player | null;
  /** Loops in this round, up to four. */
  round: number;
  hasRounds: boolean;
  /** What the section is set to, which a lesson doesn't follow. */
  speed: number;
  /** The speed to rate. Null when rated without one. */
  played: number | null;
  onSpeed(speed: number): void;
}) {
  const { song, sectionId, player, round, hasRounds, speed, played, onSpeed } = props;
  const { updateRecord, updateSettings } = useSongs();
  const [undo, setUndo] = useState<{ progress: Progress; speed: number } | null>(null);
  const [message, setMessage] = useState('');
  const lastTap = useRef(-Infinity);

  async function give(rating: Rating) {
    if (performance.now() - lastTap.current < DOUBLE_TAP_MS) return;
    lastTap.current = performance.now();
    const today = dayNow();
    let before: Progress | null = null;
    let after: Progress | null = null;
    const isSaved = await updateRecord(song.id, (record) => {
      before = progressOf(record, sectionId);
      after = rate(before, rating, { speed: played, today });
      return { ...record, sections: { ...record.sections, [sectionId]: after } };
    });
    if (!isSaved || !before || !after) return;
    void updateSettings((s) => hasPracticed(s, song.id, today));
    setUndo({ progress: before, speed });
    setMessage(ratedText(rating, before, after, played));
    if (played !== null) onSpeed(workingSpeed(after));
    player?.resetLoops();
  }

  async function takeBack() {
    if (!undo) return;
    const isSaved = await updateRecord(song.id, (record) => ({
      ...record,
      sections: { ...record.sections, [sectionId]: undo.progress },
    }));
    if (!isSaved) return;
    onSpeed(undo.speed);
    setUndo(null);
    setMessage('Taken back.');
  }

  return (
    <div className="rating">
      <p role="status">
        {message}
        {hasRounds && (
          <span className="dots" role="img" aria-label={`${round} of ${LOOPS_PER_ROUND} loops`}>
            {Array.from({ length: LOOPS_PER_ROUND }, (_, i) => (
              <i key={i} className={i < round ? 'on' : undefined} />
            ))}
          </span>
        )}
      </p>
      <div className={round >= LOOPS_PER_ROUND ? 'rate lit' : 'rate'}>
        {RATINGS.map(([value, name]) => (
          <button key={value} type="button" onClick={() => void give(value)}>
            {name}
          </button>
        ))}
        <button type="button" className="undo" disabled={!undo} onClick={() => void takeBack()}>
          Undo
        </button>
      </div>
    </div>
  );
}
