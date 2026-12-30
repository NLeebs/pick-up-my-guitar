import { useEffect, useRef, useState } from 'react';
import type { Song } from '../pack/schema';
import { MINUTES_PER_ITEM, type Session } from '../practice/queue';
import { progressOf } from '../storage/practiceStore';
import { DOUBLE_TAP_MS, Header } from './parts';
import { PlayAlong } from './PlayAlong';
import { goInstead, href } from './route';
import { SectionPractice } from './SectionPractice';
import { todaysSession } from './Today';
import { needsSetup, TuningCheck } from './TuningCheck';
import { useSongs } from './useSongs';

export function SessionRun() {
  const data = useSongs();
  const { songs, records, settings, today, updateSettings } = data;
  /** What the guitar is set up for now. */
  const [setUpFor, setSetUpFor] = useState<Song | null>(null);
  const [finished, setFinished] = useState<Session | null>(null);
  const lastMove = useRef(-Infinity);
  const saved = settings.session;
  // Left open overnight, or opened from an old link: Today has a new session.
  const isStale = !finished && (!saved || saved.day !== today || saved.position >= saved.items.length);
  const session = todaysSession(data);
  const item = session.items[session.position];
  const itemKey = item && `${session.position} ${item.songId} ${item.kind === 'section' ? item.sectionId : ''}`;

  const [isTimeUp, setTimeUp] = useState(false);
  useEffect(() => {
    setTimeUp(false);
    const timer = setTimeout(() => setTimeUp(true), MINUTES_PER_ITEM * 60_000);
    return () => clearTimeout(timer);
  }, [itemKey]);

  useEffect(() => {
    if (isStale || (!finished && !item)) goInstead();
  }, [isStale, finished, item]);

  if (finished) return <Finished session={finished} />;
  const song = item && songs.find((s) => s.id === item.songId);
  if (isStale || !item || !song) return null;

  async function moveOn() {
    // The next item's buttons are in the same place, so a second tap would skip it.
    if (performance.now() - lastMove.current < DOUBLE_TAP_MS) return;
    lastMove.current = performance.now();
    const next = { ...session, position: session.position + 1 };
    if (next.position >= next.items.length) setFinished(next);
    await updateSettings((s) => ({ ...s, session: next }));
  }

  if (needsSetup(song, setUpFor)) return <TuningCheck song={song} before={setUpFor} onDone={() => setSetUpFor(song)} />;

  const skip = (
    <>
      <span className="soft">
        {session.position + 1} of {session.items.length}
      </span>
      <button type="button" onClick={() => void moveOn()}>
        Skip
      </button>
    </>
  );
  const buttons = (
    <>
      {skip}
      <button type="button" className={isTimeUp ? 'main' : undefined} onClick={() => void moveOn()}>
        Next
      </button>
    </>
  );
  const record = records.get(song.id)!;
  return item.kind === 'section' ? (
    <SectionPractice key={itemKey} song={song} record={record} sectionId={item.sectionId} mode="practice" back={href()}>
      {buttons}
    </SectionPractice>
  ) : (
    <PlayAlong key={itemKey} song={song} back={href()} onDone={() => void moveOn()}>
      {skip}
    </PlayAlong>
  );
}

function Finished({ session }: { session: Session }) {
  const { songs, records } = useSongs();
  // Practice can run past midnight.
  const isDone = (day: string | null) => day !== null && day >= session.day;
  const done = session.items.flatMap((item) => {
    const song = songs.find((s) => s.id === item.songId);
    const record = records.get(item.songId);
    if (!song || !record) return [];
    if (item.kind === 'play-through') return isDone(record.lastPlayed) ? [`${song.title}, played through`] : [];
    const { lastPracticed } = progressOf(record, item.sectionId);
    return isDone(lastPracticed) ? [`${song.title}, ${song.sections.find((s) => s.id === item.sectionId)?.name}`] : [];
  });
  return (
    <>
      <Header title="That's today's practice" />
      <div className="body middle">
        {done.length > 0 && (
          <>
            <p className="big">You practiced:</p>
            <ul className="done">
              {done.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          </>
        )}
        <a className="button main wide" href={href()}>
          Done
        </a>
        <p className="soft">Want more? Today has another session ready.</p>
      </div>
    </>
  );
}
