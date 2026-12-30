import type { Section } from '../pack/schema';
import { createStore, type Player } from './player';

const OFFLINE = 'Lessons need an internet connection.';
const UNAVAILABLE = "YouTube can't play this lesson.";
const CHECK_MS = 100;
/** A video that can't load says nothing, so after this long it is taken as failed. */
const LOAD_MS = 15_000;

/** The parts of YouTube's own player used here. */
interface YouTubePlayer {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  setPlaybackRate(rate: number): void;
  getAvailablePlaybackRates(): number[];
  destroy(): void;
}
interface YouTubeApi {
  Player: new (
    host: HTMLElement,
    options: {
      host: string;
      videoId: string;
      width: string;
      height: string;
      playerVars: Record<string, number>;
      events: { onReady(): void; onStateChange(event: { data: number }): void; onError(): void };
    },
  ) => YouTubePlayer;
}
type YouTubeWindow = Window & { YT?: YouTubeApi; onYouTubeIframeAPIReady?: () => void };

const ENDED = 0;
const PLAYING = 1;
const PAUSED = 2;

let loading: Promise<YouTubeApi> | null = null;

/** Only runs when a lesson is opened. Nothing else in the app contacts another site. */
function loadYouTube(): Promise<YouTubeApi> {
  if (loading) return loading;
  const attempt = new Promise<YouTubeApi>((resolve, reject) => {
    const page = window as YouTubeWindow;
    // Left by an attempt that stopped halfway, it would keep YouTube's script from loading the rest.
    page.YT = undefined;
    // The script loads a second one, and nothing says so when that fails. The next lesson then tries again.
    const giveUp = setTimeout(() => {
      if (loading === attempt) loading = null;
    }, LOAD_MS);
    page.onYouTubeIframeAPIReady = () => {
      clearTimeout(giveUp);
      resolve(page.YT!);
    };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => {
      clearTimeout(giveUp);
      script.remove();
      reject(new Error(OFFLINE));
    };
    document.head.append(script);
  }).catch((error: unknown) => {
    // So it can be tried again once online.
    if (loading === attempt) loading = null;
    throw error;
  });
  loading = attempt;
  return attempt;
}

/** Repeats a lesson in YouTube's own visible player. */
export function lessonPlayer(options: { lesson: NonNullable<Section['lesson']>; host: HTMLElement }): Player {
  const { lesson, host } = options;
  const { startSec, endSec } = lesson;
  const store = createStore();
  /** Can only be told what to do once it is ready. */
  let video: YouTubePlayer | null = null;
  let created: YouTubePlayer | null = null;
  let percent = 100;
  let looping = true;
  let destroyed = false;
  /** From the end until the video is heard before it again, because a seek takes a moment to show. */
  let goingBack = false;
  let timer: ReturnType<typeof setInterval> | undefined;

  function applySpeed() {
    if (!video) return;
    const wanted = percent / 100;
    const rates = video.getAvailablePlaybackRates();
    const nearest = rates.reduce((best, rate) => (Math.abs(rate - wanted) < Math.abs(best - wanted) ? rate : best), 1);
    video.setPlaybackRate(nearest);
  }

  function reachEnd() {
    if (!goingBack) store.set({ loops: store.get().loops + 1 });
    goingBack = true;
    video?.seekTo(startSec, true);
    if (looping) video?.playVideo();
    else video?.pauseVideo();
  }

  function watch() {
    if (!video || !store.get().playing) return;
    const now = video.getCurrentTime();
    store.set({ positionMs: now * 1000 });
    if (endSec === null || now < endSec) goingBack = false;
    else if (!goingBack) reachEnd();
  }

  const waiting = setTimeout(() => store.set({ error: OFFLINE }), LOAD_MS);
  const fail = (error: string) => {
    clearTimeout(waiting);
    store.set({ ready: false, playing: false, error });
  };

  loadYouTube().then(
    (youTube) => {
      if (destroyed) return;
      // The script stays loaded, so it doesn't show whether there is still a connection.
      if (!navigator.onLine) return fail(OFFLINE);
      const place = document.createElement('div');
      host.append(place);
      created = new youTube.Player(place, {
        host: 'https://www.youtube-nocookie.com',
        videoId: lesson.videoId,
        width: '100%',
        height: '100%',
        playerVars: { start: startSec, playsinline: 1, rel: 0 },
        events: {
          onReady() {
            clearTimeout(waiting);
            video = created;
            applySpeed();
            timer = setInterval(watch, CHECK_MS);
            store.set({ ready: true, positionMs: startSec * 1000, error: null });
          },
          onStateChange({ data }) {
            // Others, such as loading, don't change whether it is meant to be playing.
            if ([ENDED, PLAYING, PAUSED].includes(data)) store.set({ playing: data === PLAYING });
            if (data === ENDED) reachEnd();
          },
          onError: () => fail(navigator.onLine ? UNAVAILABLE : OFFLINE),
        },
      });
    },
    () => fail(OFFLINE),
  );

  return {
    getState: store.get,
    subscribe: store.subscribe,
    play: () => video?.playVideo(),
    pause: () => video?.pauseVideo(),
    seek: (ms) => video?.seekTo(ms / 1000, true),
    setSpeed(next) {
      percent = next;
      applySpeed();
    },
    setLooping(on) {
      looping = on;
    },
    setClick() {},
    setCountIn() {},
    resetLoops: () => store.set({ loops: 0 }),
    destroy() {
      destroyed = true;
      clearInterval(timer);
      clearTimeout(waiting);
      created?.destroy();
      host.replaceChildren();
    },
  };
}
