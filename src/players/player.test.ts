import { expect, test } from 'vitest';
import { createStore, IDLE } from './player';

test('tells listeners about each real change once', () => {
  const store = createStore();
  let calls = 0;
  const stop = store.subscribe(() => (calls += 1));
  store.set({ playing: true });
  store.set({ playing: true });
  expect(calls).toBe(1);
  expect(store.get()).toEqual({ ...IDLE, playing: true });
  stop();
  store.set({ playing: false });
  expect(calls).toBe(1);
});

test('the state stays the same object until something changes', () => {
  const store = createStore();
  const before = store.get();
  store.set({ loops: 0 });
  expect(store.get()).toBe(before);
});
