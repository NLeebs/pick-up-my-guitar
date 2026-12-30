import { useEffect, useState, useSyncExternalStore, type DependencyList } from 'react';
import { brokenPlayer, IDLE, type Player, type PlayerState } from '../players/player';

/**
 * Makes a player and removes it again. `prepare` does any waiting and gives back what makes the player, or null for none.
 * It runs again when `deps` change.
 */
export function usePlayer<P extends Player>(prepare: () => Promise<(() => P) | null>, deps: DependencyList): P | null {
  const [player, setPlayer] = useState<P | null>(null);
  useEffect(() => {
    let cancelled = false;
    let made: P | null = null;
    prepare()
      .then((make) => {
        if (cancelled || !make) return;
        made = make();
        setPlayer(made);
      })
      .catch((error: unknown) => {
        console.error(error);
        // It has only what every player has, so check before using more.
        if (!cancelled) setPlayer(brokenPlayer("Sound can't start. Close the app and open it again.") as P);
      });
    // Nobody is listening once the iPad is locked or shows another app.
    const onHide = () => document.visibilityState === 'hidden' && made?.pause();
    document.addEventListener('visibilitychange', onHide);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onHide);
      made?.destroy();
      setPlayer(null);
    };
    // The caller says what the player depends on.
  }, deps);
  return player;
}

const nothing = () => () => {};

/** `select` should give a plain value, so the screen is only drawn again when that value changes. */
export function usePlayerState<T extends string | number | boolean | null>(player: Player | null, select: (state: PlayerState) => T): T {
  return useSyncExternalStore(player?.subscribe ?? nothing, () => select(player?.getState() ?? IDLE));
}
