import { beforeEach, expect, test } from 'vitest';
import { chordPlayer } from './chordPlayer';
import type { Clock } from './sounds';

let time: number;
let ticks: Set<() => void>;
let clicks: number[];
const clock: Clock = {
  now: () => time,
  every(tick) {
    ticks.add(tick);
    return () => ticks.delete(tick);
  },
  click: (atMs) => void clicks.push(Math.round(atMs)),
  start: () => {},
  onInterrupted: () => () => {},
};
/** Runs real time forward in 25 ms steps, as the browser would. */
function wait(ms: number) {
  for (let i = 0; i < ms / 25; i++) {
    time += 25;
    for (const tick of [...ticks]) tick();
  }
}
/** Two bars at 120: four seconds. */
const start = () => {
  const player = chordPlayer({ tempo: 120, lengthMs: 4000, clock });
  player.setCountIn(0);
  return player;
};

beforeEach(() => {
  time = 1000;
  ticks = new Set();
  clicks = [];
});

test('is ready at once, looping, and at the start', () => {
  expect(start().getState()).toEqual({ ready: true, playing: false, countingIn: false, positionMs: 0, loops: 0, error: null });
});

test('counts each time round', () => {
  const player = start();
  player.play();
  wait(3000);
  expect(player.getState()).toMatchObject({ playing: true, positionMs: 3000, loops: 0 });
  wait(6000);
  expect(player.getState()).toMatchObject({ positionMs: 1000, loops: 2 });
});

test('runs slower at a lower speed, and keeps its place when the speed changes', () => {
  const player = start();
  player.setSpeed(60);
  player.play();
  wait(1000);
  expect(player.getState().positionMs).toBeCloseTo(600);
  player.setSpeed(100);
  expect(player.getState().positionMs).toBeCloseTo(600);
  wait(1000);
  expect(player.getState().positionMs).toBeCloseTo(1600);
});

test('stops at the end and goes back to the start when not looping', () => {
  const player = start();
  player.setLooping(false);
  player.play();
  wait(5000);
  expect(player.getState()).toMatchObject({ playing: false, positionMs: 0, loops: 1 });
  expect(ticks.size).toBe(0);
});

test('pauses, seeks, and carries on from there', () => {
  const player = start();
  player.play();
  wait(1000);
  player.pause();
  wait(1000);
  expect(player.getState()).toMatchObject({ playing: false, positionMs: 1000 });
  player.seek(3000);
  player.play();
  wait(500);
  expect(player.getState().positionMs).toBe(3500);
});

test('clicks once on every beat, through a loop', () => {
  const player = start();
  player.setClick(25);
  player.play();
  wait(4900);
  expect(clicks.map((c) => c - 1000)).toEqual([0, 500, 1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500]);
});

test('clicks at the slower speed, and not at all when off', () => {
  const player = start();
  player.play();
  wait(1000);
  expect(clicks).toEqual([]);
  player.pause();
  player.seek(0);
  player.setSpeed(50);
  player.setClick(25);
  clicks = [];
  const from = time;
  player.play();
  wait(1800);
  expect(clicks.map((c) => c - from)).toEqual([0, 1000]);
});

test('counts four beats in at the current speed, then plays', () => {
  const player = start();
  player.setCountIn(25);
  player.setSpeed(50);
  player.play();
  expect(player.getState()).toMatchObject({ playing: true, countingIn: true });
  wait(4000);
  expect(player.getState().positionMs).toBe(0);
  expect(clicks).toHaveLength(4);
  expect(clicks[1]! - clicks[0]!).toBe(1000);
  wait(1000);
  expect(player.getState().countingIn).toBe(false);
  expect(player.getState().positionMs).toBeGreaterThan(300);
});

test('pausing during the count-in stops it', () => {
  const player = start();
  player.setCountIn(25);
  player.play();
  wait(500);
  player.pause();
  wait(5000);
  expect(player.getState()).toMatchObject({ playing: false, countingIn: false, positionMs: 0 });
});

test('an interruption leaves it paused', () => {
  let interrupt = () => {};
  const player = chordPlayer({ tempo: 120, lengthMs: 4000, clock: { ...clock, onInterrupted: (then) => ((interrupt = then), () => {}) } });
  player.setCountIn(0);
  player.play();
  wait(1000);
  interrupt();
  expect(player.getState()).toMatchObject({ playing: false, positionMs: 1000 });
});
