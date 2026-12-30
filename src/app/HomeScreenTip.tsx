import { isDemo } from '../demo/demo';
import { homeScreenTip, isAppleTouch } from './homeScreen';
import { href } from './route';
import { dayNow, useSongs } from './useSongs';

/** Which tip to show on this device now, if any. */
export function useHomeScreenTip() {
  const { songs, settings, today } = useSongs();
  const ownSongs = songs.filter((song) => !isDemo(song.id)).length;
  return homeScreenTip({
    appleTouch: isAppleTouch(navigator),
    standalone: matchMedia('(display-mode: standalone)').matches,
    ownSongs,
    hasDemo: ownSongs < songs.length,
    hiddenOn: settings.homeScreenTipHidden,
    today,
  });
}

export function HomeScreenTip({ kind }: { kind: 'before-songs' | 'with-songs' }) {
  const { updateSettings } = useSongs();
  return (
    <section className="card tip" aria-label="Add this app to your home screen">
      <h2>Add this app to your home screen</h2>
      <p>
        Safari can clear songs from a site you haven't used for a week.{' '}
        {kind === 'before-songs'
          ? "Do this before adding songs. Songs added here won't be there."
          : "Your songs won't move across. Back up first, then add your song packs again there and restore the backup."}
      </p>
      <ol>
        <li>
          Tap <b>Share</b>.
        </li>
        <li>
          Tap <b>Add to Home Screen</b>, and leave <b>Open as Web App</b> on.
        </li>
        <li>Open the app from its new icon.</li>
      </ol>
      <div className="row">
        {kind === 'with-songs' && (
          <a className="button" href={href('backup')}>
            Back up
          </a>
        )}
        <button type="button" onClick={() => void updateSettings((s) => ({ ...s, homeScreenTipHidden: dayNow() }))}>
          Not now
        </button>
      </div>
    </section>
  );
}
