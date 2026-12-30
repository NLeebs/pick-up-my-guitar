import { isDemo } from '../demo/demo';
import type { Song } from '../pack/schema';
import { workingSpeed } from '../practice/progress';
import { currentSession, type Minutes, type QueueItem } from '../practice/queue';
import { backupIsDue } from '../storage/backup';
import { materialOf } from '../song/material';
import { progressOf } from '../storage/practiceStore';
import { AddSong } from './AddSong';
import { DemoNote, TryDemo } from './DemoCard';
import { HomeScreenTip, useHomeScreenTip } from './HomeScreenTip';
import { ampText, Header, StateTag } from './parts';
import { go, href } from './route';
import { queueSongs, useSongs, type AppData } from './useSongs';

const LENGTHS: Minutes[] = [10, 20, 30];

export function todaysSession(data: AppData) {
  const { settings, today } = data;
  return currentSession(settings.session, {
    songs: queueSongs(data),
    focusSongId: settings.focusSongId,
    minutes: settings.minutes,
    today,
  });
}

export function Today() {
  const data = useSongs();
  const { songs, records, settings, today, updateSettings } = data;
  const session = todaysSession(data);
  const [first, ...later] = session.items.slice(session.position);
  const tip = useHomeScreenTip();
  const waiting = songs.filter((song) => !records.has(song.id));

  async function start() {
    await updateSettings((s) => ({ ...s, session }));
    go('session');
  }

  if (songs.length === 0) {
    return (
      <>
        <Header title="Today" />
        <div className={tip ? 'body' : 'body middle'}>
          <p className="big">Keeps the tab, chords, tuning and sound for each song together, and says what to practice today.</p>
          {tip && <HomeScreenTip kind={tip} />}
          <TryDemo />
          <section className="card first" aria-label="First song">
            <div>
              <h2>Add your first song</h2>
              <p>
                Make a song pack on your computer, save it to iCloud Drive, then add it here. <a href={href('maker')}>Make a song pack</a>
              </p>
            </div>
            <AddSong isMain={false} />
          </section>
          <p>
            Have a backup? <a href={href('backup')}>Restore it</a>
          </p>
        </div>
      </>
    );
  }

  return (
    <>
      <Header title="Today">
        <span className="segments" role="group" aria-label="Session length">
          {LENGTHS.map((minutes) => (
            <button
              key={minutes}
              type="button"
              aria-pressed={minutes === settings.minutes}
              onClick={() => void updateSettings((s) => ({ ...s, minutes }))}
            >
              {minutes} min
            </button>
          ))}
        </span>
        <a className="button" href={href('library')}>
          Songs
        </a>
      </Header>
      <div className="body">
        {tip && <HomeScreenTip kind={tip} />}
        {songs.some((song) => isDemo(song.id)) && <DemoNote />}
        {waiting.length > 0 && (
          <p className="row">
            <span className="grow">
              {waiting.length === 1 ? `Have you played ${waiting[0]!.title} before?` : `${waiting.length} songs need one answer before you practice them.`}
            </span>
            <a className="button" href={href('song', waiting[0]!.id)}>
              Answer
            </a>
          </p>
        )}
        {first ? (
          <section className="card today" aria-label="First up">
            <FirstItem item={first} />
            <button type="button" className="main" onClick={() => void start()}>
              {session.position > 0 ? 'Carry on' : 'Start'}
            </button>
          </section>
        ) : (
          waiting.length === 0 && <p className="big">Nothing needs practice today. Play a song, or choose a focus song to learn.</p>
        )}
        {later.length > 0 && (
          <ol className="next" aria-label="Coming up">
            {later.map((item, i) => (
              <li key={i}>
                <span>{i === later.length - 1 && i > 0 ? 'Last' : i === 0 ? 'Next' : 'Then'}</span>
                <ItemName item={item} />
              </li>
            ))}
          </ol>
        )}
        <div className="two">
          <a className="button" href={href('find')}>
            I forgot a part
          </a>
          <a className="button" href={href('play')}>
            Just play a song
          </a>
        </div>
        {backupIsDue(settings, today) && (
          <p className="row">
            <span className="grow">It's been two weeks. Back up your practice history?</span>
            <a className="button" href={href('backup')}>
              Back up
            </a>
          </p>
        )}
      </div>
    </>
  );
}

export function useItem(item: QueueItem): { song: Song; section: Song['sections'][number] | null } {
  const { songs } = useSongs();
  const song = songs.find((s) => s.id === item.songId)!;
  return { song, section: item.kind === 'section' ? song.sections.find((s) => s.id === item.sectionId)! : null };
}

function FirstItem({ item }: { item: QueueItem }) {
  const { records } = useSongs();
  const { song, section } = useItem(item);
  const progress = section && progressOf(records.get(song.id)!, section.id);
  const amp = ampText(song.amp);
  return (
    <div>
      {progress && <StateTag state={progress.state} />}
      <h2>
        {song.title}
        <br />
        {section ? section.name : 'Play it through'}
      </h2>
      <dl>
        {progress && !materialOf(song, section!.id).selfRated && (
          <div>
            <dt>Speed</dt>
            <dd>{workingSpeed(progress)}%</dd>
          </div>
        )}
        <div>
          <dt>Tune to</dt>
          <dd>{song.tuning.name}</dd>
        </div>
        {amp && (
          <div>
            <dt>Amp</dt>
            <dd>{amp}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}

function ItemName({ item }: { item: QueueItem }) {
  const { records } = useSongs();
  const { song, section } = useItem(item);
  return (
    <>
      <b className="grow">
        {song.title}, {section ? section.name : 'play it through'}
      </b>
      {section && <StateTag state={progressOf(records.get(song.id)!, section.id).state} />}
    </>
  );
}
