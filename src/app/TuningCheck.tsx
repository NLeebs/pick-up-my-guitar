import type { Song } from '../pack/schema';
import { playTone } from '../players/sounds';
import { ampText, capoText, Header } from './parts';
import { href } from './route';

const PLACES = ['6, thickest', '5', '4', '3', '2', '1, thinnest'];

const sameStrings = (a: Song, b: Song) => a.tuning.strings.join() === b.tuning.strings.join();

/** Whether anything on the guitar must change before this song. */
export function needsSetup(song: Song, before: Song | null): boolean {
  return !before || !sameStrings(song, before) || song.capo !== before.capo;
}

export function TuningCheck({ song, before, onDone }: { song: Song; before: Song | null; onDone(): void }) {
  const amp = ampText(song.amp);
  const onlyCapo = before !== null && sameStrings(song, before);
  const title = !onlyCapo ? `Tune to ${song.tuning.name}` : song.capo ? capoText(song.capo) : 'Take the capo off';
  return (
    <>
      <Header title={title} note={`For ${song.title}`} back={href()} />
      <div className="body middle">
        {!onlyCapo && (
          <>
            {before !== null && before.capo > 0 && <p className="big">Take the capo off first.</p>}
            <p className="big">Tap a string to hear it.</p>
            <div className="strings">
              {song.tuning.strings.map((note, i) => (
                <button key={i} type="button" onClick={() => playTone(note)}>
                  {note.replace(/\d$/, '')}
                  <small>{PLACES[i]}</small>
                </button>
              ))}
            </div>
            {song.capo > 0 && <p className="big">Then put the capo on fret {song.capo}.</p>}
          </>
        )}
        {amp && (
          <p className="big">
            Amp: <b>{amp}</b>
          </p>
        )}
        <button type="button" className="main wide" onClick={onDone}>
          {onlyCapo ? 'Ready' : "I'm in tune"}
        </button>
      </div>
    </>
  );
}
