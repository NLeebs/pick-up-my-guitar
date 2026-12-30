import { afterEach, beforeEach, expect, test, vi } from 'vitest';

/** Like YouTube's player: a seek takes a while to show in the time it reports. */
class SlowVideo {
  static last: SlowVideo;
  time = 0;
  seeks: number[] = [];
  events: { onReady(): void; onStateChange(event: { data: number }): void };
  constructor(_host: unknown, options: { events: SlowVideo['events'] }) {
    this.events = options.events;
    SlowVideo.last = this;
  }
  seekTo(seconds: number) {
    this.seeks.push(seconds);
  }
  getCurrentTime() {
    return this.time;
  }
  getAvailablePlaybackRates() {
    return [1];
  }
  setPlaybackRate() {}
  playVideo() {}
  pauseVideo() {}
  destroy() {}
}
const ENDED = 0;
const PLAYING = 1;

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  const page: { YT?: unknown; onYouTubeIframeAPIReady?: () => void } = {};
  const load = () => {
    page.YT = { Player: SlowVideo };
    page.onYouTubeIframeAPIReady!();
  };
  vi.stubGlobal('window', page);
  vi.stubGlobal('navigator', { onLine: true });
  vi.stubGlobal('document', { createElement: () => ({}), head: { append: load } });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function opened(endSec: number | null = null) {
  const { lessonPlayer } = await import('./lessonPlayer');
  const host = { append() {}, replaceChildren() {} } as unknown as HTMLElement;
  const player = lessonPlayer({ lesson: { videoId: 'abcdefghijk', startSec: 30, endSec }, host });
  await vi.advanceTimersByTimeAsync(0);
  return player;
}

async function playing(endSec: number | null) {
  const player = await opened(endSec);
  const video = SlowVideo.last;
  video.events.onReady();
  video.events.onStateChange({ data: PLAYING });
  const at = (seconds: number, forMs = 100) => {
    video.time = seconds;
    vi.advanceTimersByTime(forMs);
  };
  return { player, video, at };
}

test('one pass is one loop, however long the seek back takes', async () => {
  const { player, video, at } = await playing(45);
  at(44);
  at(45, 500);
  expect(player.getState().loops).toBe(1);
  expect(video.seeks).toEqual([30]);
  at(30);
  at(45, 300);
  expect(player.getState().loops).toBe(2);
});

test('a part that stops where the video does is counted once', async () => {
  const { player, video, at } = await playing(45);
  at(45);
  video.events.onStateChange({ data: ENDED });
  expect(player.getState().loops).toBe(1);
});

test('a lesson without an end counts each time the video ends', async () => {
  const { player, video, at } = await playing(null);
  for (const loops of [1, 2]) {
    at(50);
    video.events.onStateChange({ data: ENDED });
    expect(player.getState().loops).toBe(loops);
    video.events.onStateChange({ data: PLAYING });
    at(30);
  }
});

const OFFLINE = 'Lessons need an internet connection.';

test("says so when offline, even if YouTube's script was loaded before", async () => {
  await opened();
  vi.stubGlobal('navigator', { onLine: false });
  expect((await opened()).getState()).toMatchObject({ ready: false, error: OFFLINE });
});

test('says so when the video never loads, until it does', async () => {
  const player = await opened();
  expect(player.getState().error).toBeNull();
  await vi.advanceTimersByTimeAsync(15_000);
  expect(player.getState()).toMatchObject({ ready: false, error: OFFLINE });
  SlowVideo.last.events.onReady();
  expect(player.getState()).toMatchObject({ ready: true, error: null });
});

test('a lesson that loaded has no problem later', async () => {
  const { player } = await playing(null);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(player.getState()).toMatchObject({ ready: true, error: null });
});

test('opening a lesson again retries when only the first of YouTube\'s two scripts loaded', async () => {
  const page: { YT?: { loading: number; Player?: unknown }; onYouTubeIframeAPIReady?: () => void } = {};
  let secondLoads = false;
  vi.stubGlobal('window', page);
  vi.stubGlobal('document', {
    createElement: () => ({}),
    head: {
      // Like YouTube's first script, which asks for the second one only once.
      append() {
        page.YT ??= { loading: 0 };
        if (page.YT.loading) return;
        page.YT.loading = 1;
        if (!secondLoads) return;
        page.YT.Player = SlowVideo;
        page.onYouTubeIframeAPIReady!();
      },
    },
  });
  const first = await opened();
  await vi.advanceTimersByTimeAsync(15_000);
  expect(first.getState().error).toBe(OFFLINE);
  first.destroy();
  secondLoads = true;
  const second = await opened();
  SlowVideo.last.events.onReady();
  expect(second.getState()).toMatchObject({ ready: true, error: null });
});
