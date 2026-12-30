import { audioType, CANNOT_PLAY } from '../pack/audio';
import { createStore, type Player } from './player';
import { countIn, soundClock, type Clock } from './sounds';

const COUNT_IN_BEATS = 4;
const SLACK_MS = 100;

/** Plays a recording, or one part of it, without a tab. There is no metronome, because its beats aren't known. */
export function recordingPlayer(options: {
  bytes: Uint8Array;
  name: string;
  /** Null plays all of it. */
  range: { startMs: number; endMs: number } | null;
  /** Without one there is no count-in. */
  tempo: number | null;
  clock?: Clock;
}): Player {
  const { bytes, name, range, tempo, clock = soundClock } = options;
  const store = createStore();
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: audioType(name) }));
  const audio = new Audio();
  const startMs = range?.startMs ?? 0;
  let percent = 100;
  let looping = true;
  let countInVolume = 0;
  let stopCounting = () => {};
  let frame = 0;

  const endMs = () => Math.min(range?.endMs ?? Infinity, audio.duration * 1000 || Infinity);
  const nowMs = () => audio.currentTime * 1000;
  const applySpeed = () => {
    audio.preservesPitch = true;
    // Loading a file goes back to the default rate, so both are set.
    audio.defaultPlaybackRate = percent / 100;
    audio.playbackRate = percent / 100;
  };

  function seek(ms: number) {
    const to = Math.min(Math.max(ms, startMs), endMs());
    audio.currentTime = to / 1000;
    store.set({ positionMs: to });
  }

  function reachEnd() {
    store.set({ loops: store.get().loops + 1 });
    if (looping) {
      seek(startMs);
      if (audio.paused) start();
    } else {
      audio.pause();
      seek(startMs);
    }
  }

  /** Every frame, because the browser's own time event only comes about four times a second. */
  function watch() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(watch);
    if (audio.paused || audio.seeking) return;
    if (nowMs() >= endMs()) reachEnd();
    // The device may start a file from its beginning, whatever it was told before.
    else if (nowMs() < startMs - SLACK_MS) seek(startMs);
    else store.set({ positionMs: nowMs() });
  }

  function start() {
    audio.play().catch((error: unknown) => {
      // Pausing before it has begun isn't a failure.
      if (error instanceof DOMException && error.name === 'AbortError') return;
      // Refused for now, as when a call has the sound. Another tap may work.
      stopCounting();
      const isRefused = error instanceof DOMException && error.name === 'NotAllowedError';
      store.set({ playing: false, countingIn: false, error: isRefused ? null : CANNOT_PLAY });
    });
  }

  audio.addEventListener('loadedmetadata', () => {
    applySpeed();
    seek(store.get().positionMs);
  });
  audio.addEventListener('playing', () => {
    if (store.get().countingIn) return;
    store.set({ playing: true });
    watch();
  });
  // Also when the device pauses it, for a call or when headphones are pulled out.
  audio.addEventListener('pause', () => {
    if (store.get().countingIn) return;
    cancelAnimationFrame(frame);
    if (!audio.ended) store.set({ playing: false });
  });
  audio.addEventListener('ended', () => {
    if (!looping) store.set({ playing: false });
    reachEnd();
  });
  audio.addEventListener('error', () => {
    stopCounting();
    store.set({ ready: false, playing: false, countingIn: false, error: CANNOT_PLAY });
  });
  audio.preload = 'auto';
  audio.src = url;
  // Ready before the file is read, because an iPad may hold it back until the tap.
  store.set({ ready: true, positionMs: startMs });

  function pause() {
    stopCounting();
    store.set({ countingIn: false, playing: false });
    audio.pause();
  }
  const forget = clock.onInterrupted(pause);

  return {
    getState: store.get,
    subscribe: store.subscribe,
    play() {
      if (store.get().playing || !store.get().ready) return;
      clock.start();
      if (nowMs() < startMs - SLACK_MS || nowMs() >= endMs()) seek(store.get().positionMs);
      if (!tempo || countInVolume === 0) return start();
      // Started and stopped inside the tap, so the device lets it start by itself after the clicks.
      store.set({ playing: true, countingIn: true });
      start();
      audio.pause();
      const beatMs = 60_000 / tempo / (percent / 100);
      stopCounting = countIn(clock, { beatMs, beats: COUNT_IN_BEATS, volume: countInVolume }, () => {
        store.set({ countingIn: false });
        start();
      });
    },
    pause,
    seek,
    setSpeed(next) {
      percent = next;
      applySpeed();
    },
    setLooping(on) {
      looping = on;
    },
    setClick() {},
    setCountIn(volume) {
      countInVolume = volume;
    },
    resetLoops: () => store.set({ loops: 0 }),
    destroy() {
      stopCounting();
      forget();
      cancelAnimationFrame(frame);
      audio.pause();
      audio.removeAttribute('src');
      URL.revokeObjectURL(url);
    },
  };
}
