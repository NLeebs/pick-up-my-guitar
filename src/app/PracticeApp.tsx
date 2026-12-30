import type { Song } from '../pack/schema';
import './app.css';
import { Backup } from './Backup';
import { FindPart, LookUp, PickSong } from './FindPart';
import { Library } from './Library';
import { Header } from './parts';
import { PlayAlong } from './PlayAlong';
import { go, href, type Route } from './route';
import { SectionPractice } from './SectionPractice';
import { SessionRun } from './SessionRun';
import { AskPlayed, SongPage } from './SongPage';
import { Today } from './Today';
import { SongsProvider, useSongs } from './useSongs';

export function PracticeApp({ route }: { route: Route }) {
  return (
    <main className="app">
      <SongsProvider>
        <Page route={route} />
      </SongsProvider>
    </main>
  );
}

function Page({ route }: { route: Route }) {
  const { songs } = useSongs();
  switch (route.page) {
    case 'today':
      return <Today />;
    case 'library':
      return <Library />;
    case 'backup':
      return <Backup />;
    case 'session':
      return <SessionRun />;
    case 'find-song':
      return <PickSong title="I forgot a part" to="find" />;
    case 'play-song':
      return <PickSong title="Just play a song" to="play" />;
    case 'maker':
    case 'missing':
      return <Missing />;
    default: {
      const song = songs.find((s) => s.id === route.songId);
      return song ? <SongRoute key={song.id} route={route} song={song} /> : <Missing />;
    }
  }
}

function SongRoute({ route, song }: { route: Extract<Route, { songId: string }>; song: Song }) {
  const { records } = useSongs();
  const record = records.get(song.id);
  if (!record) return <AskPlayed song={song} />;
  switch (route.page) {
    case 'song':
      return <SongPage song={song} record={record} />;
    case 'find':
      return <FindPart song={song} />;
    case 'play':
      return <PlayAlong song={song} back={href()} onDone={() => go()} />;
    default: {
      const { sectionId } = route;
      if (!song.sections.some((s) => s.id === sectionId)) return <Missing />;
      return route.page === 'look-up' ? (
        <LookUp key={sectionId} song={song} record={record} sectionId={sectionId} />
      ) : (
        <SectionPractice key={sectionId} song={song} record={record} sectionId={sectionId} mode="practice" back={href('song', song.id)} />
      );
    }
  }
}

function Missing() {
  return (
    <>
      <Header title="That isn't here" />
      <div className="body middle">
        <p className="big">The song or section may have been removed.</p>
        <a className="button main wide" href={href()}>
          Go to Today
        </a>
      </div>
    </>
  );
}
