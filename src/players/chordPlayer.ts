import { createStore, IDLE, type Player } from './player';
import { AHEAD_MS, clickTimes, countIn, soundClock, type Clock } from './sounds';

const COUNT_IN_BEATS = 4;

/** Keeps time for chords that have no recording. */
export function chordPlayer(options: { tempo: number; lengthMs: number; clock?: Clock }): Player {
  const { tempo, lengthMs, clock = soundClock } = options;
  const store = createStore({ ...IDLE, ready: true });
  let speed = 1;
  let looping = true;
  let click = 0;
  let countInVolume = 0;
  let stopTicking = () => {};
  // Time runs from an anchor and isn't wrapped at the end, so nothing is lost when a loop starts again.
  let anchor = { real: 0, position: 0 };
  let clickedUpTo = 0;
  let loopsBefore = 0;

  const placeAt = (real: number) => anchor.position + (real - anchor.real) * speed;
  const realAt = (place: number) => anchor.real + (place - anchor.position) / speed;

  function scheduleClicks(upTo: number) {
    const end = looping ? upTo : Math.min(upTo, lengthMs);
    for (let round = Math.floor(clickedUpTo / lengthMs); round * lengthMs < end; round++) {
      const start = round * lengthMs;
      for (const beat of clickTimes(tempo, Math.max(clickedUpTo - start, 0), Math.min(end - start, lengthMs))) {
        if (click > 0) clock.click(realAt(start + beat), click);
      }
    }
    clickedUpTo = Math.max(clickedUpTo, end);
  }

  function tick() {
    const place = placeAt(clock.now());
    if (!looping && place >= lengthMs) {
      stopTicking();
      store.set({ playing: false, positionMs: 0, loops: store.get().loops + 1 });
      return;
    }
    scheduleClicks(place + AHEAD_MS * speed);
    store.set({ positionMs: place % lengthMs, loops: loopsBefore + Math.floor(place / lengthMs) });
  }

  /** Starts counting time again from the current place. */
  function reanchor(position = store.get().positionMs) {
    anchor = { real: clock.now(), position };
    clickedUpTo = position;
    loopsBefore = store.get().loops;
  }

  function begin() {
    store.set({ playing: true, countingIn: false });
    reanchor();
    stopTicking = clock.every(tick);
    tick();
  }

  function pause() {
    if (!store.get().playing) return;
    if (!store.get().countingIn) tick();
    stopTicking();
    store.set({ playing: false, countingIn: false });
  }

  const forget = clock.onInterrupted(pause);

  return {
    getState: store.get,
    subscribe: store.subscribe,
    play() {
      if (store.get().playing) return;
      clock.start();
      if (countInVolume === 0) return begin();
      store.set({ playing: true, countingIn: true });
      stopTicking = countIn(clock, { beatMs: 60_000 / tempo / speed, beats: COUNT_IN_BEATS, volume: countInVolume }, begin);
    },
    pause,
    seek(ms) {
      store.set({ positionMs: Math.min(Math.max(ms, 0), lengthMs) % lengthMs });
      reanchor();
    },
    setSpeed(percent) {
      const running = store.get().playing && !store.get().countingIn;
      if (running) tick();
      const alreadyClicked = clickedUpTo % lengthMs;
      speed = percent / 100;
      const wrapped = alreadyClicked < store.get().positionMs;
      reanchor();
      // Clicks already handed over aren't given twice.
      if (running) clickedUpTo = alreadyClicked + (wrapped ? lengthMs : 0);
    },
    setLooping(on) {
      if (store.get().playing && !store.get().countingIn) {
        tick();
        const { positionMs } = store.get();
        const ahead = clickedUpTo % lengthMs;
        reanchor();
        clickedUpTo = Math.max(ahead, positionMs);
      }
      looping = on;
    },
    setClick(volume) {
      click = volume;
    },
    setCountIn(volume) {
      countInVolume = volume;
    },
    resetLoops() {
      if (store.get().playing && !store.get().countingIn) loopsBefore -= store.get().loops;
      store.set({ loops: 0 });
    },
    destroy() {
      stopTicking();
      forget();
    },
  };
}
