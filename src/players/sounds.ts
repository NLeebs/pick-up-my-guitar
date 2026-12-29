import { midiOf } from '../song/chordShapes';

/** The sound clock, so clicks land on the beat however busy the screen is. */
export interface Clock {
  /** Must be called from a tap. */
  start(): void;
  now(): number;
  /** Runs often enough to schedule sound ahead. Returns a way to stop. */
  every(tick: () => void): () => void;
  click(atMs: number, volume: number): void;
  /** When the device takes the sound away, for a call say. */
  onInterrupted(then: () => void): () => void;
}

/** How far ahead clicks are handed to the device. */
export const AHEAD_MS = 100;
const TICK_MS = 25;
const LOUDEST = 40;

export function noteFrequency(note: string): number {
  return 440 * 2 ** ((midiOf(note) - midiOf('A4')) / 12);
}

/** Beats from `fromMs` up to, but not including, `toMs`. */
export function clickTimes(bpm: number, fromMs: number, toMs: number): number[] {
  const beatMs = 60_000 / bpm;
  const times: number[] = [];
  // The allowance keeps rounding from dropping a beat that is exactly at the start.
  for (let beat = Math.max(0, Math.ceil(fromMs / beatMs - 1e-6)); beat * beatMs < toMs - 1e-6; beat++) times.push(beat * beatMs);
  return times;
}

let context: AudioContext | null = null;
const audio = () => (context ??= new AudioContext());

/** Makes the silent switch leave our sound alone (Safari only). */
export function playThroughSilentSwitch() {
  const { audioSession } = navigator as Navigator & { audioSession?: { type: string } };
  if (audioSession) audioSession.type = 'playback';
}

export const soundClock: Clock = {
  start() {
    playThroughSilentSwitch();
    void audio().resume();
  },
  now: () => audio().currentTime * 1000,
  every(tick) {
    const timer = setInterval(tick, TICK_MS);
    return () => clearInterval(timer);
  },
  click(atMs, volume) {
    const at = Math.max(atMs / 1000, audio().currentTime);
    const wave = new OscillatorNode(audio(), { type: 'square', frequency: 1600 });
    const gain = new GainNode(audio(), { gain: 0 });
    gain.gain.setValueAtTime(Math.min(volume / LOUDEST, 1) * 0.6, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.04);
    wave.connect(gain).connect(audio().destination);
    wave.start(at);
    wave.stop(at + 0.05);
  },
  onInterrupted(then) {
    const check = () => audio().state !== 'running' && then();
    audio().addEventListener('statechange', check);
    return () => audio().removeEventListener('statechange', check);
  },
};

/** Plays a string's note. Harmonics carry it, because an iPad's speaker barely plays the low strings themselves. */
export function playTone(note: string) {
  soundClock.start();
  const at = audio().currentTime + 0.02;
  const out = new GainNode(audio(), { gain: 0 });
  out.gain.setValueAtTime(0, at);
  out.gain.linearRampToValueAtTime(0.5, at + 0.01);
  out.gain.exponentialRampToValueAtTime(0.0001, at + 3);
  out.connect(audio().destination);
  const harmonics = new Float32Array([0, 1, 0.7, 0.5, 0.35, 0.22, 0.14, 0.09]);
  const wave = new OscillatorNode(audio(), {
    frequency: noteFrequency(note),
    periodicWave: audio().createPeriodicWave(new Float32Array(harmonics.length), harmonics),
  });
  wave.connect(out);
  wave.start(at);
  wave.stop(at + 3);
}

/** Clicks before playing. `done` runs on the beat after the last click, not before. */
export function countIn(clock: Clock, options: { beatMs: number; beats: number; volume: number }, done: () => void): () => void {
  let next = 0;
  let from: number | null = null;
  const stop = clock.every(() => {
    // Waits for the device's sound to be running, which can take a moment after the first tap.
    from ??= clock.now() + AHEAD_MS;
    while (next < options.beats && from + next * options.beatMs <= clock.now() + AHEAD_MS) {
      clock.click(from + next * options.beatMs, options.volume);
      next += 1;
    }
    if (clock.now() >= from + options.beats * options.beatMs) {
      stop();
      done();
    }
  });
  return stop;
}
