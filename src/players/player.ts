export interface PlayerState {
  ready: boolean;
  /** True during the count-in too. */
  playing: boolean;
  countingIn: boolean;
  /** At full speed: the place in the recording, or else from the start of what is played. */
  positionMs: number;
  /** Times round since the last play from stopped, seek or reset. */
  loops: number;
  error: string | null;
}

export interface Player {
  getState(): PlayerState;
  subscribe(listener: () => void): () => void;
  /** Call only from a tap: iPadOS blocks sound that isn't started by one. */
  play(): void;
  pause(): void;
  seek(ms: number): void;
  setSpeed(percent: number): void;
  setLooping(on: boolean): void;
  /** Volume from 1 to 40, or 0 for no metronome. */
  setClick(volume: number): void;
  /** Volume from 1 to 40, or 0 for no count-in. */
  setCountIn(volume: number): void;
  resetLoops(): void;
  destroy(): void;
}

export const IDLE: PlayerState = { ready: false, playing: false, countingIn: false, positionMs: 0, loops: 0, error: null };

/** Stands in when a player can't be made, so the reason is shown. */
export function brokenPlayer(error: string): Player {
  const nothing = () => {};
  const state = { ...IDLE, error };
  return {
    getState: () => state,
    subscribe: () => nothing,
    play: nothing,
    pause: nothing,
    seek: nothing,
    setSpeed: nothing,
    setLooping: nothing,
    setClick: nothing,
    setCountIn: nothing,
    resetLoops: nothing,
    destroy: nothing,
  };
}

export function createStore(initial: PlayerState = IDLE) {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set(change: Partial<PlayerState>) {
      const keys = Object.keys(change) as (keyof PlayerState)[];
      if (keys.every((key) => state[key] === change[key])) return;
      state = { ...state, ...change };
      for (const listener of [...listeners]) listener();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
