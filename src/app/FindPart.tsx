import type { Song } from '../pack/schema';
import { setState } from '../practice/progress';
import { canPlayAlong } from '../practice/queue';
import { progressOf, type SongRecord } from '../storage/practiceStore';
import { ChordDiagrams } from './ChordDiagram';
import { Header } from './parts';
import { go, href } from './route';
import { SectionPractice } from './SectionPractice';
import { songChords } from './SongPage';
import { dayNow, useSongs } from './useSongs';

export function PickSong({ title, to }: { title: string; to: 'find' | 'play' }) {
  const { songs } = useSongs();
  const offered = to === 'play' ? songs.filter(canPlayAlong) : songs;
  return (
    <>
      <Header title={title} note="Which song?" back={href()} />
      <div className="body">
        {to === 'play' && songs.length > 0 && offered.length === 0 && <p>None of your songs can be played along yet.</p>}
        <nav className="tiles" aria-label="Songs">
          {offered.map((song) => (
            <a key={song.id} className="button" href={href(to, song.id)}>
              {song.title}
            </a>
          ))}
        </nav>
      </div>
    </>
  );
}

export function FindPart({ song }: { song: Song }) {
  const chords = songChords(song);
  return (
    <>
      <Header title={song.title} note="Which part?" back={href('find')} />
      <div className="body">
        <h2>Sections</h2>
        <nav className="tiles" aria-label="Sections">
          {song.sections.map((section) => (
            <a key={section.id} className="button" href={href('find', song.id, section.id)}>
              {section.name}
            </a>
          ))}
        </nav>
        {chords.length > 0 && (
          <section className="card" aria-label="Chords">
            <h2>Chords</h2>
            <ChordDiagrams names={chords} song={song} />
          </section>
        )}
      </div>
    </>
  );
}

export function LookUp({ song, record, sectionId }: { song: Song; record: SongRecord; sectionId: string }) {
  const { updateRecord } = useSongs();
  async function practice() {
    await updateRecord(song.id, (r) => ({
      ...r,
      sections: { ...r.sections, [sectionId]: setState(progressOf(r, sectionId), 'rusty', dayNow()) },
    }));
    go('song', song.id, 'practice', sectionId);
  }
  return (
    <SectionPractice song={song} record={record} sectionId={sectionId} mode="look-up" back={href('find', song.id)}>
      <button type="button" onClick={() => void practice()}>
        Practice this
      </button>
    </SectionPractice>
  );
}
