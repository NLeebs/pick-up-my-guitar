import { afterEach, expect, test, vi } from 'vitest';
import { requestPersistence } from './persistence';

afterEach(() => vi.unstubAllGlobals());

test.each([
  ['kept', { storage: { persist: async () => true } }],
  ['not-promised', { storage: { persist: async () => false } }],
  ['unsupported', {}],
])('reports %s', async (expected, navigator) => {
  vi.stubGlobal('navigator', navigator);
  expect(await requestPersistence()).toBe(expected);
});
