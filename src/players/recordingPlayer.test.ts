import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Clock } from './sounds';
import { recordingPlayer } from './recordingPlayer';

/** Behaves like an iPad that holds a file back until Play is tapped. */
class HeldAudio extends EventTarget {
  static last: HeldAudio;
  static refuse: string | null = null;
  currentTime = 0;
  duration = NaN;
  paused = true;
  plays = 0;
  constructor() {
    super();
    HeldAudio.last = this;
  }
  play() {
    this.plays++;
    if (HeldAudio.refuse) return Promise.reject(new DOMException('', HeldAudio.refuse));
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
  removeAttribute() {}
}

let interrupt = () => {};
const clock = { start() {}, onInterrupted: (then: () => void) => ((interrupt = then), () => {}) } as unknown as Clock;
const make = () =>
  recordingPlayer({ bytes: new Uint8Array(1), name: 'recording.mp3', range: { startMs: 5000, endMs: 9000 }, tempo: null, clock });

beforeEach(() => {
  HeldAudio.refuse = null;
  vi.stubGlobal('Audio', HeldAudio);
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
});
afterEach(() => vi.unstubAllGlobals());

test('Play works before the device has read the file, because the tap may be what loads it', () => {
  const player = make();
  expect(player.getState().ready).toBe(true);
  player.play();
  expect(HeldAudio.last.plays).toBe(1);
});

test('starts at the part, even when the device forgot the place it was given', () => {
  const player = make();
  HeldAudio.last.dispatchEvent(new Event('loadedmetadata'));
  HeldAudio.last.currentTime = 0;
  player.play();
  expect(HeldAudio.last.currentTime).toBe(5);
});

test('a start the device refuses can be tried again, and a file it cannot play says so', async () => {
  const player = make();
  HeldAudio.refuse = 'NotAllowedError';
  player.play();
  await Promise.resolve().then(() => {});
  expect(player.getState()).toMatchObject({ playing: false, ready: true, error: null });
  HeldAudio.refuse = 'NotSupportedError';
  player.play();
  await Promise.resolve().then(() => {});
  expect(player.getState().error).toMatch(/can't play/);
});

test('an interruption stops it', () => {
  const player = make();
  player.play();
  HeldAudio.last.dispatchEvent(new Event('playing'));
  expect(player.getState().playing).toBe(true);
  interrupt();
  expect(player.getState()).toMatchObject({ playing: false, countingIn: false });
  expect(HeldAudio.last.paused).toBe(true);
});

test('a refused start stops the count-in, so it cannot start the recording later', async () => {
  let now = 0;
  const ticks = new Set<() => void>();
  const counting = {
    ...clock,
    now: () => now,
    click() {},
    every: (tick: () => void) => (ticks.add(tick), () => void ticks.delete(tick)),
  } as Clock;
  const player = recordingPlayer({ bytes: new Uint8Array(1), name: 'recording.mp3', range: null, tempo: 120, clock: counting });
  player.setCountIn(20);
  HeldAudio.refuse = 'NotAllowedError';
  player.play();
  await Promise.resolve().then(() => {});
  expect(player.getState()).toMatchObject({ playing: false, countingIn: false });
  expect(ticks.size).toBe(0);
  HeldAudio.refuse = null;
  player.play();
  expect(ticks.size).toBe(1);
  player.pause();
  now = 60_000;
  for (const tick of ticks) tick();
  expect(HeldAudio.last.paused).toBe(true);
});
